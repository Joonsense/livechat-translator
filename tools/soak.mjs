// 사용법: node tools/soak.mjs [결과.txt=evidence/stability.txt]  가짜 중계 서버로 채팅을 쏟아부어 실제 화면이 버티는지 잰다.
// 1분 몫(1,800개)을 여러 번 넣고 화면의 메모리와 멈춘 시간을 적은 뒤, 새로고침과 건너뛴 채팅 누르기까지 확인하고 화면을 찍는다.
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import WebSocket, { WebSocketServer } from 'ws'; import { DB } from '../server/db.mjs';
const out = process.argv[2] || 'evidence/stability.txt', shots = path.dirname(out), N = 1800, ROUNDS = 6;
const chrome = [process.env.CHROME, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'].find(p => p && fs.existsSync(p));
if (!chrome) { console.error('Chrome이 없어 화면을 재지 못했습니다'); process.exit(3); }
const wait = ms => new Promise(r => setTimeout(r, ms)), port = 21000 + Math.floor(Math.random() * 19000), url = `http://127.0.0.1:${port}`, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'soak-')), lines = []; let bad = 0;
const say = s => { lines.push(s); console.log(s); }, check = (ok, s) => { if (!ok) bad++; say(`${ok ? '통과' : '실패'}  ${s}`); };
const relay = new WebSocketServer({ port: 0, host: '127.0.0.1' }); await new Promise(r => relay.on('listening', r)); const send = x => { for (const c of relay.clients) c.send(JSON.stringify(x)); };
const local = path.join(dir, 'c.json'); fs.writeFileSync(local, JSON.stringify({ ssnSession: 'soak' }));
const srv = spawn(process.execPath, ['server/index.mjs'], { env: { ...process.env, DEMO: '', TRANSLATOR: 'mock', PORT: port, CONFIG_LOCAL: local, DATA_DIR: path.join(dir, 'data'), SSN_URL: `ws://127.0.0.1:${relay.address().port}` }, stdio: 'ignore' }); let c;
const finish = code => { c?.kill(); srv.kill(); setTimeout(() => { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); process.exit(code); }, 500); };
setTimeout(() => { console.error('시간 초과'); finish(1); }, 120000).unref();
try {
  const get = u => fetch(url + u).then(r => r.json()), until = async (f, what) => { for (let i = 0; i < 400; i++) { try { const r = await f(); if (r) return r; } catch {} await wait(50); } throw new Error('기다려도 끝나지 않음: ' + what); };
  await until(async () => (await get('/health')).ssn === 'connected', '연결');
  c = spawn(chrome, ['--headless=new', '--disable-gpu', '--no-first-run', '--hide-scrollbars', `--user-data-dir=${path.join(dir, 'chrome')}`, '--remote-debugging-port=0', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const dbg = await new Promise((ok, no) => { let s = ''; c.stderr.on('data', d => { s += d; const m = s.match(/ws:\/\/127\.0\.0\.1:(\d+)\//); if (m) ok(m[1]); }); c.on('exit', () => no(new Error('Chrome이 바로 꺼짐'))); });
  const page = await until(async () => (await fetch(`http://127.0.0.1:${dbg}/json/list`).then(r => r.json())).find(x => x.type === 'page'), '화면');
  const ws = new WebSocket(page.webSocketDebuggerUrl), jobs = new Map(); let id = 0; await new Promise((ok, no) => { ws.on('open', ok); ws.on('error', no); });
  const errors = []; ws.on('message', d => { const m = JSON.parse(d), j = jobs.get(m.id); if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); if (j) { jobs.delete(m.id); m.error ? j[1](new Error(m.error.message)) : j[0](m.result); } });
  const cmd = (method, params = {}) => new Promise((ok, no) => { jobs.set(++id, [ok, no]); ws.send(JSON.stringify({ id, method, params })); }), js = async s => (await cmd('Runtime.evaluate', { expression: s, returnByValue: true, awaitPromise: true })).result.value;
  const size = (w, h) => cmd('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false }), shot = async f => fs.writeFileSync(path.join(shots, f), Buffer.from((await cmd('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
  await cmd('Runtime.enable'); await size(1440, 900); const open = async (q = '') => { await cmd('Page.navigate', { url: url + '/' + q }); await until(() => js("document.readyState === 'complete' && !!document.querySelector('#status').textContent"), '화면 열기'); await wait(700); };
  await open('?concept=1');

  say(`채팅 ${N}개(초당 30개의 1분 몫)를 한꺼번에 ${ROUNDS}번 넣음`);
  const mem = []; let worst = 0, slow = 0; const last = "document.querySelector('#feed')?.innerText.includes";
  await js("window.gap = 0; { let t = performance.now(); const f = () => { const n = performance.now(); gap = Math.max(gap, n - t); t = n; requestAnimationFrame(f); }; requestAnimationFrame(f); } 1");
  for (let k = 0; k < ROUNDS; k++) {
    const t0 = Date.now(); for (let i = 0; i < N; i++) send(i % 20 ? { type: ['tiktok', 'youtube', 'twitch', 'chzzk'][i % 4], chatname: `user${i % 40}`, chatmessage: `round ${k} number ${i} hello friend` } : { type: 'tiktok', chatname: `giver${i % 7}`, chatmessage: '', hasDonation: '5 coins' });
    await until(() => js(`${last}('round ${k} number ${N - 1} ')`), '마지막 채팅이 화면에 나옴'); slow = Math.max(slow, Date.now() - t0); await until(async () => !(await get('/health')).queue, '번역 줄 비우기'); await wait(200);
    worst = Math.max(worst, await js('const g = gap; gap = 0; g').catch(() => 0) || 0); await cmd('HeapProfiler.collectGarbage'); const m = await cmd('Runtime.getHeapUsage'), nodes = await js("document.querySelectorAll('*').length"); mem.push(m.usedSize / 1e6);
    say(`  ${k + 1}번째  화면 메모리 ${mem.at(-1).toFixed(1)}MB  화면 요소 ${nodes}개`);
  }
  check(slow < 5000, `마지막 채팅이 화면에 나올 때까지 가장 길게 ${slow}ms`); check(worst > 0 && worst < 1500, `화면이 멈춘 시간 가장 길게 ${Math.round(worst)}ms`); check(mem.at(-1) - mem[1] < 4, `화면 메모리 2번째 ${mem[1].toFixed(1)}MB, 마지막 ${mem.at(-1).toFixed(1)}MB`);
  const rows = "document.querySelectorAll('.msg').length"; check(await js(rows) === 300, '화면에는 최근 300줄만 둔다');

  // 새 방송에서 알맞게 밀리게 한다
  await fetch(url + '/api/broadcast', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }); await wait(500);
  const T = [['tiktok', 'rizky_jkt', 'Bang, kapan makan lagi'], ['youtube', 'Анна', 'Привет, что ты готовишь сегодня'], ['tiktok', 'fahad_ksa', 'مرحبا من جدة يا صديقي'], ['twitch', 'mike_nyc', 'that chicken looks amazing'], ['youtube', '小林', '你今天吃什么好吃的'], ['youtube', 'さくら', '今日のごはんは何ですか']];
  send({ type: 'tiktok', chatname: 'putri.ayu', chatmessage: 'Love from Jakarta', hasDonation: '50 coins' }); send(Array.from({ length: 66 }, (_, i) => { const [type, chatname, chatmessage] = T[i % 6]; return { type, chatname, chatmessage: `${chatmessage} ${i + 1}` }; }));
  await until(async () => { const h = await get('/health'); return !h.queue && (await get('/api/messages')).every(m => m.status !== 'pending'); }, '번역 끝'); await wait(300);
  const texts = "JSON.stringify([...document.querySelectorAll('.msg')].map(e => e.dataset.id + e.querySelector('.ko')?.textContent))", gifts = "document.querySelector('#gifts').innerText";
  const before = [await js(texts), await js(gifts)]; await open('?concept=1'); check(await js(texts) === before[0] && await js(gifts) === before[1] && before[1].includes('putri.ayu'), '새로고침해도 채팅과 선물이 그대로다');
  await js("document.querySelector('nav [data-view=stats]').click()"); await js("document.querySelector('nav [data-view=live]').click()"); check(await js(gifts) === before[1], '통계를 보고 와도 선물이 그대로다');
  for (const n of [1, 2, 3]) for (const [w, h] of [[1440, 900], [1024, 700]]) { await size(w, h); await open(`?concept=${n}`); await js("document.querySelector('.skipn').click()"); await wait(300); await shot(`skip-${n}-${w}.png`); if (n === 1) { await js("document.querySelector('.skipn').click()"); await wait(300); await shot(`skip-all-${w}.png`); } }
  await size(1440, 900); await open('?concept=1'); const count = "+document.querySelector('.skipn').textContent.replace(/\\D/g, '')", n = await js(count), sel = await js("document.querySelector('.msg.on')?.dataset.id"), id1 = await js("const b = document.querySelector('.msg.skipped .again'); const i = b.closest('.msg').dataset.id; b.click(); i");
  await until(() => js(`!!document.querySelector('[data-id="${id1}"] .src') && !document.querySelector('[data-id="${id1}"] .again')`), '누른 채팅 번역'); await wait(300);
  check(n > 0 && await js(count) === n - 1, `건너뛴 채팅 ${n}개 가운데 누른 하나만 번역된다`); check(await js("document.querySelector('.msg.on')?.dataset.id") === sel, '읽던 채팅은 그대로 골라져 있다');
  await js("document.querySelector('#feed').scrollTop = 200"); await wait(200); send({ type: 'twitch', chatname: 'lena_v', chatmessage: 'scroll check message' }); await until(() => js(`${last}('scroll check message')`), '새 채팅'); await wait(200);
  check(await js("document.querySelector('#feed').scrollTop < 400 && !document.querySelector('#jump').hidden"), '위로 올려 지난 채팅을 볼 때는 끌어내리지 않는다');
  // 다른 프로그램이 기록 파일을 잡고 있어 쓸 수 없는 상태
  const lock = new DB(path.join(dir, 'data')); lock.db.exec('BEGIN IMMEDIATE'); send({ type: 'twitch', chatname: 'mike_nyc', chatmessage: 'can you still see this chat' });
  await until(() => js(`${last}('can you still see this chat')`), '저장이 안 돼도 채팅이 나옴'); await until(() => js("document.querySelector('#status').textContent.includes('기록 저장 안 됨')"), '알림'); check(true, '저장이 안 돼도 채팅이 나오고 위쪽에 알린다');
  await size(1024, 700); for (const n of [1, 2, 3]) { await open(`?concept=${n}`); check(await js("[...(document.body.dataset.concept === '3' ? document.querySelectorAll('.lanebody') : [document.querySelector('#feed')])].every(e => e.scrollHeight - e.scrollTop - e.clientHeight < 3)"), `디자인 ${n}에서 마지막 채팅이 가려지지 않는다`); await shot(`nosave-${n}-1024.png`); } lock.db.exec('ROLLBACK'); lock.close();
  await until(() => js("!document.querySelector('#status').textContent.includes('기록 저장 안 됨')"), '알림이 사라짐'); check(true, '다시 쓸 수 있게 되면 알림이 사라진다');
  check(!errors.length,`화면 오류 ${errors.length}개 ${errors[0] || ''}`); say(`node ${process.version}, ${process.platform} ${process.arch}, 번역은 가짜 번역기로 잼`);
  fs.writeFileSync(out, lines.join('\n') + '\n'); finish(bad ? 1 : 0);
} catch (e) { console.error('실패', e.message); finish(1); }
