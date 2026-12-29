// 사용법: node tools/shot.mjs <출력.png> [경로=/] [폭x높이=1440x900]  예시 모드로 서버를 띄워 화면을 찍는다.
// SHOT_CONFIG에 JSON을 주면 그 설정으로 띄운다. 예: SHOT_CONFIG='{"ollamaUrl":"http://127.0.0.1:21001"}'
// 넷째 자리에 JSON 파일을 주면 그 채팅을 at(밀리초)에 맞춰 넣고 찍는다. 예: tools/scenes/gifts.json
//   post를 적으면 채팅 대신 그 주소로 보낸다. 예: tools/scenes/viewer.json 의 새 방송 시작
// SHOT_OPERATOR=page는 운영자 화면, mark는 운영자가 채팅 하나를 표시한 뒤의 스트리머 화면, on은 운영자 접속만 켠 화면을 찍는다.
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import WebSocket from 'ws';
const [out, route = '/', size = '1440x900', play] = process.argv.slice(2); if (!out) { console.error('출력 파일을 지정하세요'); process.exit(2); }
const scene = play ? JSON.parse(fs.readFileSync(play, 'utf8')) : [];
const chrome = [process.env.CHROME, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'].find(p => p && fs.existsSync(p));
if (!chrome) { console.error('Chrome이 없어 화면을 찍지 못했습니다'); process.exit(3); }
const wait = ms => new Promise(r => setTimeout(r, ms)), [width, height] = size.split('x').map(Number), port = 21000 + Math.floor(Math.random() * 19000), url = `http://localhost:${port}`;
const local = path.join(os.tmpdir(), `shot-${port}.json`), prof = fs.mkdtempSync(path.join(os.tmpdir(), 'shot-')); if (process.env.SHOT_CONFIG) fs.writeFileSync(local, process.env.SHOT_CONFIG);
const op = process.env.SHOT_OPERATOR, token = 'x'.repeat(43), opUrl = `http://127.0.0.1:${port + 1}`; if (op) fs.writeFileSync(local, JSON.stringify({ ...JSON.parse(process.env.SHOT_CONFIG || '{}'), operator: token, concept: Number(route.match(/concept=([123])/)?.[1]) || 1 }));
fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true }); fs.rmSync(out, { force: true });
const srv = spawn('node', ['server/index.mjs'], { env: { ...process.env, DEMO: '1', PORT: port, CONFIG_LOCAL: local, OPERATOR_HOST: '127.0.0.1', OPERATOR_PORT: port + 1 }, stdio: 'ignore' }); let c;
const finish = (ok, why = '') => { c?.kill(); srv.kill(); console.log(ok ? `저장: ${out}` : `실패 ${why}`); process.exit(ok ? 0 : 1); };
setTimeout(() => finish(false, '시간 초과'), 30000);
try {
  for (let i = 0; ; i++) { try { await fetch(url + '/health'); break; } catch (e) { if (i > 50) throw e; await wait(100); } }
  c = spawn(chrome, ['--headless=new', '--disable-gpu', '--no-first-run', '--hide-scrollbars', ...(process.getuid?.() === 0 ? ['--no-sandbox'] : []), `--user-data-dir=${prof}`, '--remote-debugging-port=0', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const dbg = await new Promise((ok, no) => { let s = ''; c.stderr.on('data', d => { s += d; const m = s.match(/ws:\/\/127\.0\.0\.1:(\d+)\//); if (m) ok(m[1]); }); c.on('exit', () => no(new Error('Chrome이 바로 꺼짐'))); });
  let page; for (let i = 0; !page && i < 50; i++) { page = (await fetch(`http://127.0.0.1:${dbg}/json/list`).then(r => r.json())).find(x => x.type === 'page'); if (!page) await wait(100); }
  const ws = new WebSocket(page.webSocketDebuggerUrl), jobs = new Map(); let id = 0; await new Promise((ok, no) => { ws.on('open', ok); ws.on('error', no); });
  ws.on('message', d => { const m = JSON.parse(d), j = jobs.get(m.id); if (j) { jobs.delete(m.id); m.error ? j[1](new Error(m.error.message)) : j[0](m.result); } });
  const cmd = (method, params = {}) => new Promise((ok, no) => { jobs.set(++id, [ok, no]); ws.send(JSON.stringify({ id, method, params })); });
  await cmd('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }); await cmd('Page.navigate', { url: op === 'page' ? `${opUrl}/join?token=${token}` : url + route });
  const t0 = Date.now(); for (const { at = 0, post = '/api/ingest', ...raw } of scene) { await wait(Math.max(0, t0 + at - Date.now())); await fetch(url + post, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(raw) }); }
  if (op === 'page' || op === 'mark') { // 셋째 채팅을 표시한다
    await wait(Math.max(0, t0 + 2200 - Date.now())); const cookie = (await fetch(`${opUrl}/join?token=${token}`)).headers.get('set-cookie').split(';')[0], { id } = (await fetch(opUrl + '/api/messages', { headers: { cookie } }).then(r => r.json()))[2];
    await fetch(opUrl + '/api/mark', { method: 'POST', headers: { cookie, 'content-type': 'application/json' }, body: JSON.stringify({ id }) });
  }
  await wait(Math.max(0, t0 + 4000 - Date.now())); // 예시 채팅이 들어오고 답변이 골라질 때까지
  fs.writeFileSync(out, Buffer.from((await cmd('Page.captureScreenshot', { format: 'png' })).data, 'base64')); finish(true);
} catch (e) { finish(false, e.message); }
