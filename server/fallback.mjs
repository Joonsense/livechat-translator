// 화면을 언제 읽을지 정한다. 늘 읽거나(always), 채팅 연결이 끊겼을 때만 읽는다(auto).
export function startFallback({ region, onState = () => {}, wait = 20000 }) {
  let always = false, auto = false, link = 'off', timer = null, lost = false, want = false;
  function apply(again = false) { const w = auto ? lost : always; if (w !== want || again) { want = w; region.set(w); } onState(); }
  const settle = () => { clearTimeout(timer); timer = null; lost = false; };
  return {
    // off: 끔, link: 연결한 적이 없어 끊길 것도 없음, ready: 연결돼 있어 읽지 않음, lost: 끊겨서 세는 중, on: 읽음
    get status() { return !auto ? 'off' : want ? 'on' : link === 'connected' ? 'ready' : link === 'off' ? 'link' : 'lost'; },
    // 다시 붙으려고 애쓰는 동안 connecting 과 retrying 이 오가도 처음 끊긴 때부터 센다. 꺼 두었을 때도 세어, 끊긴 뒤에 켜도 바로 읽는다.
    link(s) {
      link = s;
      if (s === 'connected' || s === 'off') settle();
      else if (!timer && !lost) { timer = setTimeout(() => { timer = null; lost = true; apply(); }, wait); timer.unref?.(); }
      apply();
    },
    // 둘 다 켜라고 하면 끊겼을 때만 읽는다. 켜기를 다시 누르면 막힌 도구를 다시 실행해 본다.
    set(o) { always = o.always && !o.auto; auto = o.auto; apply(true); if (auto && !want) region.check(); }
  };
}
