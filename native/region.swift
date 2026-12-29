// 화면 구역 읽기. 채팅창을 직접 읽을 수 없을 때만 쓰는 맥 전용 보조 도구다.
//   region select [좌표.json]        화면에서 드래그로 구역을 고르고 좌표를 저장한다
//   region watch  [좌표.json]        그 구역을 1초마다 읽어 새로 나타난 줄만 {"text":"..."} 로 한 줄씩 출력한다
//   region ocr 파일.png              이미지에서 읽은 줄을 모두 출력한다
//   region replay 1.png 2.png ...    이미지를 차례로 찍힌 화면으로 보고 watch 와 똑같이 처리한다 (시험용)
//   region langs                     이 맥에서 쓸 수 있는 언어를 출력한다
//   region check                     화면 기록 권한이 있는지만 확인한다
// 새 줄을 고르는 규칙은 server/region.mjs 한 곳에만 있다. 이 도구도 그 파일을 읽어 쓴다.
// 찍은 화면은 메모리에서만 다루고 파일로 남기지 않는다.
// 종료 번호: 0 정상, 1 실패, 2 사용법, 3 화면 기록 권한 없음, 4 고른 구역 없음, 5 취소
import AppKit
import ImageIO
import JavaScriptCore
import ScreenCaptureKit
import Vision

func note(_ s: String) { FileHandle.standardError.write((s + "\n").data(using: .utf8)!) }
func quit(_ code: Int32, _ s: String) -> Never { note(s); exit(code) }
func emit(_ text: String) {
  guard var d = try? JSONSerialization.data(withJSONObject: ["text": text], options: [.withoutEscapingSlashes]) else { return }
  d.append(10); FileHandle.standardOutput.write(d)
}
let root = (Bundle.main.executableURL ?? URL(fileURLWithPath: CommandLine.arguments[0])).resolvingSymlinksInPath().deletingLastPathComponent().deletingLastPathComponent()
let noPermission = "화면 기록 권한이 없습니다. 시스템 설정 > 개인정보 보호 및 보안 > 화면 및 시스템 오디오 녹음에서 이 프로그램을 실행한 앱(예: 터미널)을 켠 뒤, 그 앱을 완전히 껐다가 다시 여세요."

// MARK: 글자 읽기

struct Part { let text: String; let box: CGRect } // 왼쪽 위가 0, 오른쪽 아래가 1

let wanted = ["ko-KR", "en-US", "ja-JP", "zh-Hans", "zh-Hant", "ru-RU", "ar-SA", "id-ID", "es-ES", "th-TH", "vi-VT", "hi-IN"]
func newRequest() -> VNRecognizeTextRequest {
  let r = VNRecognizeTextRequest(); r.recognitionLevel = .accurate; return r
}
// 이 맥이 읽을 수 있는 언어 가운데 우리가 쓰는 것만. 지역 표기가 달라도 같은 언어면 넣는다.
let languages: [String] = {
  let have = (try? newRequest().supportedRecognitionLanguages()) ?? []
  var out: [String] = []
  for w in wanted {
    let found: String? = have.contains(w) ? w : w.hasPrefix("zh") ? nil : have.first { $0.split(separator: "-")[0] == w.split(separator: "-")[0] }
    if let f = found, !out.contains(f) { out.append(f) }
  }
  return out
}()
func read(_ image: CGImage) throws -> [Part] {
  let r = newRequest()
  if !languages.isEmpty { r.recognitionLanguages = languages }
  r.automaticallyDetectsLanguage = true
  r.usesLanguageCorrection = true
  try VNImageRequestHandler(cgImage: image, options: [:]).perform([r])
  return (r.results ?? []).compactMap { o in
    guard let t = o.topCandidates(1).first, t.confidence >= 0.3 else { return nil }
    let b = o.boundingBox
    return Part(text: t.string, box: CGRect(x: b.minX, y: 1 - b.maxY, width: b.width, height: b.height))
  }
}
func load(_ path: String) -> CGImage {
  guard let s = CGImageSourceCreateWithURL(URL(fileURLWithPath: path) as CFURL, nil), let i = CGImageSourceCreateImageAtIndex(s, 0, nil) else { quit(1, "이미지를 열 수 없습니다: \(path)") }
  return i
}

// MARK: 새 줄 고르기 (server/region.mjs)

final class Logic {
  let js = JSContext()!, tracker: JSValue
  init() {
    let url = ProcessInfo.processInfo.environment["REGION_JS"].map { URL(fileURLWithPath: $0) } ?? root.appendingPathComponent("server/region.mjs")
    guard let src = try? String(contentsOf: url, encoding: .utf8) else { quit(1, "비교 규칙 파일을 찾을 수 없습니다: \(url.path)") }
    js.exceptionHandler = { _, e in quit(1, "비교 규칙을 실행하지 못했습니다: \(e?.toString() ?? "")") }
    let plain = src.replacingOccurrences(of: "(?m)^export ", with: "", options: .regularExpression)
    js.evaluateScript(plain + "\n;globalThis.region = { tracker: new Tracker(), toRows };")
    tracker = js.evaluateScript("region.tracker")
  }
  private func plain(_ parts: [Part]) -> [[String: Any]] {
    parts.map { ["text": $0.text, "x": Double($0.box.minX), "y": Double($0.box.minY), "w": Double($0.box.width), "h": Double($0.box.height)] }
  }
  func fresh(_ parts: [Part]) -> [String] { tracker.invokeMethod("push", withArguments: [plain(parts)])?.toArray() as? [String] ?? [] }
  func rows(_ parts: [Part]) -> [String] {
    let v = js.evaluateScript("(p => region.toRows(p).map(r => r.text))")
    return v?.call(withArguments: [plain(parts)])?.toArray() as? [String] ?? []
  }
}

// MARK: 바뀌었는지 보기

// 마지막으로 읽은 화면을 흑백으로 줄여 들고 있다가, 작은 칸 하나라도 달라졌을 때만 다시 읽는다.
final class Watcher {
  let logic = Logic()
  private var last: [UInt8] = [], size = (0, 0)
  private func shrink(_ image: CGImage) -> ([UInt8], (Int, Int)) {
    let k = min(1, 1000 / Double(max(image.width, image.height))), w = max(1, Int(Double(image.width) * k)), h = max(1, Int(Double(image.height) * k))
    var px = [UInt8](repeating: 0, count: w * h)
    px.withUnsafeMutableBytes { p in
      let c = CGContext(data: p.baseAddress, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w, space: CGColorSpaceCreateDeviceGray(), bitmapInfo: CGImageAlphaInfo.none.rawValue)
      c?.interpolationQuality = .low
      c?.draw(image, in: CGRect(x: 0, y: 0, width: w, height: h))
    }
    return (px, (w, h))
  }
  func changed(_ image: CGImage) -> Bool {
    let (px, s) = shrink(image)
    if size == s && !differs(px) { return false } // 조금씩 바뀌는 화면도 놓치지 않게, 마지막으로 읽은 화면하고만 견준다
    last = px; size = s; return true
  }
  private func differs(_ px: [UInt8]) -> Bool {
    if last.count != px.count { return true }
    let (w, h) = size, tile = 12
    for ty in stride(from: 0, to: h, by: tile) {
      for tx in stride(from: 0, to: w, by: tile) {
        var sum = 0, n = 0
        for y in ty..<min(h, ty + tile) { for x in tx..<min(w, tx + tile) { sum += abs(Int(px[y * w + x]) - Int(last[y * w + x])); n += 1 } }
        if sum > n * 4 { return true }
      }
    }
    return false
  }
  // 읽었으면 true, 화면이 그대로라 건너뛰었으면 false
  @discardableResult func step(_ image: CGImage) -> Bool {
    autoreleasepool {
      guard changed(image) else { return false }
      do { for t in logic.fresh(try read(image)) { emit(t) } } catch { last = []; note("글자를 읽지 못했습니다: \(error.localizedDescription)") }
      return true
    }
  }
}

// MARK: 구역

struct Region: Codable { var display: UInt32; var x: Double; var y: Double; var width: Double; var height: Double } // 화면 왼쪽 위부터 잰 점 단위

func regionFile(_ args: [String]) -> URL { args.first.map { URL(fileURLWithPath: $0) } ?? root.appendingPathComponent("data/region.json") }
func requirePermission() {
  if CGPreflightScreenCaptureAccess() { return }
  CGRequestScreenCaptureAccess() // 처음이면 맥이 허용할지 물어보는 창을 띄운다
  quit(3, noPermission)
}

func capture(_ r: Region) async throws -> CGImage {
  let content = try await SCShareableContent.excludingDesktopWindows(false, onScreenWindowsOnly: true)
  guard let d = content.displays.first(where: { $0.displayID == r.display }) else { quit(4, "구역을 골랐던 모니터가 없습니다. 구역을 다시 고르세요.") }
  let rect = CGRect(x: r.x, y: r.y, width: r.width, height: r.height).intersection(CGRect(x: 0, y: 0, width: d.width, height: d.height))
  guard rect.width >= 20, rect.height >= 20 else { quit(4, "고른 구역이 화면 밖에 있습니다. 구역을 다시 고르세요.") }
  let filter = SCContentFilter(display: d, excludingWindows: []), c = SCStreamConfiguration(), scale = Double(filter.pointPixelScale)
  c.sourceRect = rect; c.width = Int(rect.width * scale); c.height = Int(rect.height * scale); c.showsCursor = false
  return try await SCScreenshotManager.captureImage(contentFilter: filter, configuration: c)
}

func watch(_ file: URL) -> Never {
  guard let d = try? Data(contentsOf: file), let r = try? JSONDecoder().decode(Region.self, from: d) else { quit(4, "고른 구역이 없습니다. 먼저 region select 로 구역을 고르세요.") }
  requirePermission()
  let parent = getppid()
  Task.detached {
    let w = Watcher(); var fails = 0, ready = false
    while true {
      if getppid() != parent { exit(0) } // 번역기가 꺼지면 같이 끝난다
      let start = Date()
      do { let i = try await capture(r); fails = 0; if !ready { ready = true; note("ready") }; w.step(i) }
      catch {
        if !CGPreflightScreenCaptureAccess() || (error as NSError).code == SCStreamError.Code.userDeclined.rawValue { quit(3, noPermission) }
        fails += 1; if fails >= 5 { quit(1, "화면을 찍지 못했습니다: \(error.localizedDescription)") }
      }
      try? await Task.sleep(nanoseconds: UInt64(max(0.1, 1 - Date().timeIntervalSince(start)) * 1e9))
    }
  }
  dispatchMain()
}

// MARK: 드래그로 고르기

final class PickWindow: NSWindow { override var canBecomeKey: Bool { true } }
final class PickView: NSView {
  var from: NSPoint?, box = NSRect.zero, done: (NSRect) -> Void = { _ in }
  override var isFlipped: Bool { true }
  override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }
  override func resetCursorRects() { addCursorRect(bounds, cursor: .crosshair) }
  override func mouseDown(with e: NSEvent) { from = convert(e.locationInWindow, from: nil); box = .zero; needsDisplay = true }
  override func mouseDragged(with e: NSEvent) {
    guard let a = from else { return }; let b = convert(e.locationInWindow, from: nil)
    box = NSRect(x: min(a.x, b.x), y: min(a.y, b.y), width: abs(a.x - b.x), height: abs(a.y - b.y)).intersection(bounds); needsDisplay = true
  }
  override func mouseUp(with e: NSEvent) { from = nil; if box.width >= 40, box.height >= 20 { done(box) } else { box = .zero; needsDisplay = true } }
  override func draw(_ dirty: NSRect) {
    NSColor.black.withAlphaComponent(0.45).setFill(); bounds.fill()
    if box.width > 0 { NSColor.clear.setFill(); box.fill(using: .copy); NSColor.white.setStroke(); let p = NSBezierPath(rect: box); p.lineWidth = 2; p.stroke(); return }
    let s = NSAttributedString(string: "채팅 글이 보이는 곳을 드래그하세요. 취소하려면 Esc를 누르세요.", attributes: [.font: NSFont.systemFont(ofSize: 26, weight: .bold), .foregroundColor: NSColor.white])
    s.draw(at: NSPoint(x: (bounds.width - s.size().width) / 2, y: bounds.height / 2 - 20))
  }
}

@MainActor func select(_ file: URL) -> Never {
  let app = NSApplication.shared; app.setActivationPolicy(.accessory)
  var windows: [NSWindow] = []
  for s in NSScreen.screens {
    let w = PickWindow(contentRect: s.frame, styleMask: .borderless, backing: .buffered, defer: false), v = PickView(frame: NSRect(origin: .zero, size: s.frame.size))
    w.setFrame(s.frame, display: false); w.isOpaque = false; w.backgroundColor = .clear; w.level = .screenSaver; w.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary]
    v.done = { b in
      let id = (s.deviceDescription[NSDeviceDescriptionKey("NSScreenNumber")] as? NSNumber)?.uint32Value ?? CGMainDisplayID()
      let r = Region(display: id, x: b.minX.rounded(), y: b.minY.rounded(), width: b.width.rounded(), height: b.height.rounded())
      do {
        try FileManager.default.createDirectory(at: file.deletingLastPathComponent(), withIntermediateDirectories: true)
        let d = try JSONEncoder().encode(r); try d.write(to: file, options: .atomic); print(String(decoding: d, as: UTF8.self)); exit(0)
      } catch { quit(1, "좌표를 저장하지 못했습니다: \(error.localizedDescription)") }
    }
    w.contentView = v; w.makeKeyAndOrderFront(nil); windows.append(w)
  }
  NSEvent.addLocalMonitorForEvents(matching: .keyDown) { e in if e.keyCode == 53 { quit(5, "취소했습니다.") }; return nil }
  app.activate(ignoringOtherApps: true)
  withExtendedLifetime(windows) { app.run() }
  exit(5)
}

// MARK: 시작

let args = Array(CommandLine.arguments.dropFirst()), rest = Array(args.dropFirst())
switch args.first {
case "select":
  let file = regionFile(rest)
  MainActor.assumeIsolated { select(file) }
case "watch": watch(regionFile(rest))
case "ocr" where rest.count == 1:
  let image = load(rest[0])
  do { for t in Logic().rows(try read(image)) { emit(t) } } catch { quit(1, "글자를 읽지 못했습니다: \(error.localizedDescription)") }
case "replay" where !rest.isEmpty:
  let w = Watcher(); for p in rest { note(w.step(load(p)) ? "읽음 \(p)" : "그대로라 건너뜀 \(p)") }
case "langs": print(languages.joined(separator: " "))
case "check":
  if CGPreflightScreenCaptureAccess() { print("화면 기록 권한이 있습니다.") } else { quit(3, noPermission) }
default: quit(2, "사용법: region select [좌표.json] | watch [좌표.json] | ocr 파일.png | replay 파일.png ... | langs | check")
}
