// 사용법: node tools/check.mjs            가짜 모델로 방송 중에 생길 수 있는 상황을 동시에 돌린다(1분 남짓)
//         node tools/check.mjs real [분=10]  이 컴퓨터의 Ollama로 번역 시간과 첫 답변 시간을 잰다
// 결과는 evidence/check.txt 에 두 부분으로 남는다. 서버는 21000 이상의 포트와 임시 폴더로만 띄운다.
import { spawn } from 'node:child_process'; import { once } from 'node:events'; import http from 'node:http'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import WebSocket, { WebSocketServer } from 'ws';
import { DB } from '../server/db.mjs'; import { findChrome, openPage } from './browser.mjs';
const ROOT = path.resolve(import.meta.dirname, '..'), PARTS = path.join(ROOT, '.build', 'check'), OUT = path.join(ROOT, 'evidence', 'check.txt'), wait = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, what, ms = 30000) => { for (const t0 = Date.now(); Date.now() - t0 < ms; await wait(50)) { try { const r = await f(); if (r) return r; } catch {} } throw new Error('기다려도 끝나지 않음: ' + what); };
const pick = (a, p) => { const s = a.filter(Number.isFinite).sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.ceil(s.length * p) - 1)] : NaN; }, sec = ms => Number.isFinite(ms) ? (ms / 1000).toFixed(2) + '초' : '없음', both = a => `가운데값 ${sec(pick(a, .5))}, 95% ${sec(pick(a, .95))}, 최대 ${sec(pick(a, 1))} (${a.filter(Number.isFinite).length}개)`;
const trash = []; const later = f => trash.push(f);
const PROFILE = { about: '한국에서 혼자 앱을 만드는 사람', likes: '치킨, 조용한 음악', tone: '짧고 편한 존댓말' };

/* ---------- 가짜 모델. 진짜처럼 모델마다 한 번에 하나씩 처리한다 ---------- */
// 부를 때마다 다른 답을 낸다. 같은 답이 되풀이되면 앱이 뒤로 미루므로 첫 답변 시간이 실제와 달라진다.
const A = '조용한 신나는 새로운 오래된 재밌는 편안한 따뜻한 시원한 화려한 소박한 엉뚱한'.split(' '), B = '노래 영화 게임 산책 여행 그림 사진 바다 이야기 만화 연극 춤 정원'.split(' '); let said = 0;
const answers = () => { const x = `${A[said % 11]} ${B[said++ % 13]}`; return [`저는 ${x} 정말 좋아해요.`, `저는 ${x} 쪽이 제일 끌려요. 혼자 있을 때도 자꾸 생각나고, 같이 얘기하면 더 재밌거든요. 여러분은 어떤 걸 고르세요?`, `혹시 ${x} 좋아하세요?`, `솔직히 ${x} 하나면 충분해요.`]; };
async function model(o) {
  const s = { tr: 600, piece: 700, held: false, ...o }, lines = new Map(); let free = [];
  const work = (name, r, f) => { const p = (lines.get(name) || Promise.resolve()).then(async () => { while (s.held) await new Promise(ok => free.push(ok)); if (!r.destroyed) await f(); }).catch(() => {}); lines.set(name, p); };
  s.hold = on => { s.held = on; if (!on) { for (const f of free) f(); free = []; } };
  const srv = http.createServer((q, r) => { let b = ''; q.on('data', d => b += d).on('end', () => {
    if (q.url === '/api/tags') return r.end(JSON.stringify({ models: [{ name: 'translategemma:4b', size: 3e9, details: {} }, { name: 'gemma3:4b', size: 3e9, details: {} }] }));
    const j = JSON.parse(b), last = j.messages.at(-1).content, end = c => r.end(JSON.stringify({ message: { content: c } }));
    work(j.model, r, async () => {
      if (!j.stream) { await wait(j.options.num_predict === 1 ? 1 : s.tr); return end(/Korean \(ko\) to/.test(last) ? 'I really like that, how about you?' : '번역한 말이에요'); }
      r.write(JSON.stringify({ message: { content: '{"answers":[' } }) + '\n');
      for (const [i, k] of answers().entries()) { await wait(s.piece); if (r.destroyed) return; r.write(JSON.stringify({ message: { content: (i ? ',' : '') + JSON.stringify(k) } }) + '\n'); }
      r.end(JSON.stringify({ message: { content: ']}' }, done: true }) + '\n');
    }); }); });
  const open = p => new Promise(ok => srv.listen(p, '127.0.0.1', ok)); await open(0); const { port } = srv.address(); s.url = `http://127.0.0.1:${port}`;
  s.down = () => new Promise(ok => { srv.close(ok); srv.closeAllConnections(); }); s.up = () => open(port); later(() => { srv.closeAllConnections(); srv.close(); }); return s;
}
async function relay() { // 가짜 채팅 중계
  const s = new WebSocketServer({ port: 0, host: '127.0.0.1' }); await once(s, 'listening'); s.on('connection', c => c.on('error', () => {})); later(() => { for (const c of s.clients) c.terminate(); s.close(); });
  return { url: `ws://127.0.0.1:${s.address().port}`, send: x => { let n = 0; for (const c of s.clients) if (c.readyState === 1) { c.send(JSON.stringify(x)); n++; } return n; }, cut: () => { for (const c of s.clients) c.terminate(); } };
}
const ports = new Set(), port = () => { for (;;) { const p = 21000 + Math.floor(Math.random() * 19000); if (!ports.has(p)) { ports.add(p); return p; } } };
async function app(url, { ssn, args = [] } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'check-')), p = port(), base = `http://127.0.0.1:${p}`, a = { dir, base, data: path.join(dir, 'data'), err: '', seen: new Map(), slow: 0 };
  fs.mkdirSync(a.data); fs.writeFileSync(path.join(a.data, 'profile.json'), JSON.stringify(PROFILE)); fs.writeFileSync(path.join(dir, 'c.json'), JSON.stringify({ ...(url && { ollamaUrl: url }), openaiUrl: 'http://127.0.0.1:9/v1', ssnSession: ssn ? 'check' : '', welcome: false }));
  a.get = u => fetch(base + u).then(r => r.json()); a.post = (u, b = {}) => fetch(base + u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }).then(r => r.json());
  a.start = async () => { a.p = spawn(process.execPath, [...args, 'server/index.mjs'], { cwd: ROOT, env: { ...process.env, DEMO: '', TRANSLATOR: '', PORT: p, CONFIG_LOCAL: path.join(dir, 'c.json'), DATA_DIR: a.data, SSN_URL: ssn || 'ws://127.0.0.1:9' }, stdio: ['ignore', 'ignore', 'pipe'] }); a.p.stderr.on('data', d => a.err += d); await until(() => a.get('/health'), '서버 켜기'); if (ssn) await until(async () => (await a.get('/health')).ssn === 'connected', '연결'); await new Promise(ok => a.watch(ok)); };
  a.stop = async (how = 'SIGTERM') => { a.cut?.abort(); if (a.p.exitCode === null && a.p.signalCode === null) { a.p.kill(how); await once(a.p, 'exit'); } };
  // 화면처럼 이벤트를 받아 채팅마다 언제 보였고 번역됐고 첫 답변이 나왔는지 적는다
  a.watch = async ready => { a.cut = new AbortController(); try { const res = await fetch(base + '/api/events', { signal: a.cut.signal }), d = new TextDecoder(); let b = ''; ready(); for await (const x of res.body) { b += d.decode(x, { stream: true }); const all = b.split('\n\n'); b = all.pop(); for (const e of all) { const m = e.match(/^event: (message|patch)\ndata: (.*)$/s); if (m) note(JSON.parse(m[2])); } } } catch {} };
  const note = m => { const now = Date.now(), x = a.seen.get(m.id) || { at: m.ts, shown: now - m.ts, text: m.text, kind: m.kind }; a.seen.set(m.id, x); x.status = m.status; if (m.status === 'done') x.done ??= now - m.ts; if (m.replies.some(r => r.by === 'ai')) { x.first ??= now - m.ts; x.firstAt ??= now; } };
  a.list = () => [...a.seen.values()]; a.beat = setInterval(async () => { const t = Date.now(); try { await a.get('/health'); a.slow = Math.max(a.slow, Date.now() - t); } catch {} }, 250);
  later(async () => { clearInterval(a.beat); await a.stop('SIGKILL'); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); }); await a.start(); return a;
}
async function heap(a) { // 쓰레기를 치운 뒤 실제로 쓰는 메모리(MB)
  const ws = new WebSocket((await until(() => a.err.match(/ws:\/\/\S+/), '메모리 재기'))[0]); await once(ws, 'open'); let id = 0; const cmd = method => new Promise(ok => { const n = ++id, f = d => { const m = JSON.parse(d); if (m.id === n) { ws.off('message', f); ok(m.result); } }; ws.on('message', f); ws.send(JSON.stringify({ id: n, method })); });
  await cmd('HeapProfiler.collectGarbage'); const { usedSize } = await cmd('Runtime.getHeapUsage'); ws.close(); return usedSize / 1e6;
}
const W = 'apple river window garden yellow mountain coffee silver planet summer winter bridge candle forest hammer island jacket kitchen ladder market needle ocean pencil rocket shadow ticket violin wagon zebra bottle'.split(' '), word = i => `${W[i % 30]} ${W[(i / 30 | 0) % 30]} ${W[(i / 900 | 0) % 30]}`;
const chat = (i, ask = i % 4 === 0) => ({ type: ['tiktok', 'youtube', 'twitch', 'chzzk'][i % 4], chatname: 'viewer' + i % 15, chatmessage: ask ? `where is the ${word(i)}?` : `the ${word(i)} looks nice` }), gift = i => ({ type: 'tiktok', chatname: 'giver' + i % 5, chatmessage: '', hasDonation: '5 coins' });
const flow = async (n, ms, f) => { const t0 = Date.now(); for (let i = 0; i < n; i++) { await wait(Math.max(0, t0 + i * ms - Date.now())); await f(i); } };
const settle = (a, n, ms) => until(async () => { const h = await a.get('/health'); return a.seen.size >= n && !h.queue && a.list().every(x => x.status !== 'pending'); }, '번역 끝', ms);

/* ---------- 상황 ---------- */
const CASES = {
  async '두 시간 방송 분량(분당 23개, 2,760개)을 45초에 압축, 모델 시간도 같은 비율로 줄임'(say, ok) {
    const N = 2760, m = await model({ tr: 4, piece: 5 }), r = await relay(), a = await app(m.url, { ssn: r.url, args: ['--inspect=127.0.0.1:0'] }), mem = []; await wait(300);
    for (let k = 0; k < 4; k++) { await flow(N / 4, 45000 / N, i => { const n = k * N / 4 + i; r.send(n % 23 === 7 ? gift(n) : chat(n)); }); mem.push(await heap(a)); }
    await settle(a, N); await wait(1000); mem.push(await heap(a)); const st = await a.get('/api/stats'), l = a.list(), gifts = l.filter(x => x.kind === 'gift').length, skip = l.filter(x => x.status !== 'done').length;
    ok(a.seen.size === N, `화면에 온 채팅과 선물 ${a.seen.size}/${N}`); ok(st.total.chats + st.total.gifts === N, `기록에 남은 것 ${st.total.chats + st.total.gifts}/${N} (선물 ${gifts}개)`); ok(skip === 0, `번역하지 못한 채팅 ${skip}개`);
    ok(mem.at(-1) - mem[1] < 5, `서버 메모리 30분째 ${mem[0].toFixed(1)}MB, 1시간째 ${mem[1].toFixed(1)}MB, 두 시간 뒤 ${mem.at(-1).toFixed(1)}MB`); ok(a.slow < 500, `그동안 서버 응답 최대 ${a.slow}ms`);
  },
  async '1분에 23개가 몰림(번역 0.6초, 답변 하나에 0.7초로 가정)'(say, ok) {
    const m = await model(), a = await app(m.url); await flow(23, 60000 / 23, i => a.post('/api/ingest', chat(i))); await wait(7000); const l = a.list(), q = l.filter(x => x.text.startsWith('where'));
    ok(l.every(x => x.status === 'done') && pick(l.map(x => x.done), .95) < 3000, `번역 ${both(l.map(x => x.done))}`); ok(q.every(x => x.first), `질문 ${q.length}개 가운데 맞춤 답변이 나온 것 ${q.filter(x => x.first).length}개, 첫 답변 ${both(q.map(x => x.first))}`);
  },
  async '초당 30개가 10초 동안 몰림(300개)'(say, ok) {
    const m = await model(), a = await app(m.url); let id, at, got; await flow(300, 1000 / 30, async i => { const r = await a.post('/api/ingest', chat(i, i % 10 === 0)); if (i === 150) { id = r.id; at = Date.now(); a.post('/api/suggest', { id }); } }); const end = Date.now();
    got = await until(() => a.seen.get(id)?.firstAt, '고른 채팅의 답변'); await settle(a, 300, 60000); const l = a.list(), skip = l.filter(x => x.status === 'skipped').length;
    ok(l.length === 300 && pick(l.map(x => x.shown), 1) < 500, `화면에 나온 채팅 ${l.length}/300, 나오기까지 최대 ${pick(l.map(x => x.shown), 1)}ms`); ok(got - at < 8000, `몰리는 중에 직접 고른 채팅의 첫 답변 ${sec(got - at)}`); say(`몰림이 끝난 뒤 번역 줄이 빌 때까지 ${sec(Date.now() - end)}, 번역한 것 ${300 - skip}개, 건너뛴 것 ${skip}개(눌러서 번역할 수 있음)`);
  },
  async '번역이 쉬지 못하게 새 채팅이 계속 옴(1초마다 하나, 번역 1.2초)'(say, ok) {
    const m = await model({ tr: 1200 }), a = await app(m.url), t0 = Date.now(); let id, at; await flow(50, 1000, async i => { const r = await a.post('/api/ingest', chat(i)); if (i === 30) { id = r.id; at = Date.now(); a.post('/api/suggest', { id }); } });
    const f = a.list().filter(x => x.firstAt).map(x => x.firstAt).sort((x, y) => x - y), gap = Math.max(...f.map((x, i) => x - (f[i - 1] || t0))); ok(f.length >= 3 && gap < 25000, `50초 동안 맞춤 답변이 나온 채팅 ${f.length}개, 답변이 나오지 않은 가장 긴 시간 ${sec(gap)}`); const p = a.seen.get(id)?.firstAt; ok(p - at < 10000, `직접 고른 채팅의 첫 답변 ${sec(p - at)}`);
  },
  async '모델이 25초 동안 멈췄다가 풀림(2초마다 채팅)'(say, ok) {
    const m = await model(), a = await app(m.url); let freed; setTimeout(() => m.hold(true), 5000); setTimeout(() => { m.hold(false); freed = Date.now(); }, 30000); let down = false; await flow(20, 2000, async i => { await a.post('/api/ingest', chat(i)); down ||= (await a.get('/health')).translator === 'down'; });
    await until(() => a.list().every(x => x.status === 'done'), '모두 번역', 40000).catch(() => {}); const l = a.list(), first = Math.min(...l.filter(x => x.at + x.done > freed).map(x => x.at + x.done)) - freed; ok(pick(l.map(x => x.shown), 1) < 500, `멈춘 동안에도 원문은 최대 ${pick(l.map(x => x.shown), 1)}ms 안에 나옴`); ok(down, '번역기가 멈췄다고 알림'); ok(l.every(x => x.status === 'done'), `풀린 뒤 첫 번역 ${sec(first)}, 끝까지 번역된 것 ${l.filter(x => x.status === 'done').length}/20`);
  },
  async '모델 프로그램이 15초 동안 꺼졌다 켜짐(2초마다 채팅)'(say, ok) {
    const m = await model(), a = await app(m.url); let back; setTimeout(() => m.down(), 5000); setTimeout(async () => { await m.up(); back = Date.now(); }, 20000); await flow(20, 2000, i => a.post('/api/ingest', chat(i)));
    await until(() => a.seen.size === 20 && a.list().every(x => x.status === 'done'), '모두 번역'); const l = a.list(); ok(true, `다시 켜진 뒤 첫 번역 ${sec(Math.min(...l.filter(x => x.at + x.done > back).map(x => x.at + x.done)) - back)}, 끝까지 번역된 것 20/20`);
  },
  async '번역이 5초씩 늦음(1분에 23개)'(say, ok) {
    const m = await model({ tr: 5000 }), a = await app(m.url); await flow(23, 60000 / 23, i => a.post('/api/ingest', chat(i))); const l = a.list(), h = await a.get('/health'); ok(pick(l.map(x => x.shown), 1) < 500, `원문은 최대 ${pick(l.map(x => x.shown), 1)}ms 안에 나옴`);
    say(`1분 뒤 번역된 것 ${l.filter(x => x.done).length}/23, 걸린 시간 ${both(l.map(x => x.done))}, 줄 서 있는 것 ${h.queue}개`); const f = l.filter(x => x.first); ok(f.length > 0, `그래도 맞춤 답변이 나온 채팅 ${f.length}개`);
  },
  async '채팅 연결이 세 번 끊겼다 붙음(0.5초마다 채팅, 붙을 때마다 앞의 5개가 되풀이해 옴)'(say, ok) {
    const m = await model({ tr: 100 }), r = await relay(), a = await app(m.url, { ssn: r.url }), sent = [], back = []; let lost = 0, cut = 0; await wait(300);
    await flow(80, 500, async i => { const c = { ...chat(i, false), id: 1000 + i }; if ([20, 40, 60].includes(i)) { r.cut(); cut = Date.now(); } if (cut) { if ((await a.get('/health')).ssn === 'connected' && r.send(sent.slice(-5))) { back.push(Date.now() - cut); cut = 0; } } if (r.send(c)) sent.push(c); else lost++; });
    await wait(1000); const n = (await a.get('/api/messages')).length; ok(back.length === 3, `다시 붙기까지 최대 ${sec(Math.max(...back))}`); ok(n === sent.length, `보낸 ${sent.length}개가 한 번씩만 나옴(화면 ${n}개)`); say(`끊긴 사이에 와서 받지 못한 채팅 ${lost}개`);
  },
  async '서버를 강제로 끄고 다시 켬, 이어서 정상으로 끄고 다시 켬'(say, ok) {
    const m = await model({ tr: 300 }), a = await app(m.url); await flow(20, 50, i => a.post('/api/ingest', i % 5 ? chat(i) : gift(i))); await wait(1000); const ids = (await a.get('/api/messages')).map(x => x.id).join();
    for (const [how, name] of [['SIGKILL', '강제로'], ['SIGTERM', '정상으로']]) { await a.stop(how); const t = Date.now(); await a.start(); const l = await a.get('/api/messages'), h = await a.get('/health'); ok(l.map(x => x.id).join() === ids && h.gifts[0]?.n === 4, `${name} 끈 뒤 ${sec(Date.now() - t)} 만에 켜짐, 채팅 ${l.length}/20, 선물 합계 ${h.gifts[0]?.n}/4`); if (how === 'SIGKILL') say(`번역하던 중이라 눌러야 번역되는 채팅 ${l.filter(x => x.status === 'skipped').length}개`); }
    const { id } = await a.post('/api/ingest', chat(99)); await until(async () => (await a.get('/api/messages')).find(x => x.id === id).status === 'done', '다시 켠 뒤 번역'); ok(true, '다시 켠 뒤에도 새 채팅이 번역됨');
  },
  async '디스크 기록이 10초 동안 실패(초당 10개)'(say, ok) {
    const m = await model({ tr: 20 }), a = await app(m.url), lock = new DB(a.data); await a.post('/api/ingest', chat(0)); await wait(300); lock.db.exec('BEGIN IMMEDIATE'); let told = false; await flow(100, 100, async i => { await a.post('/api/ingest', chat(i + 1)); told ||= (await a.get('/health')).saving === 'retrying'; });
    const before = lock.stats(0).total.chats; lock.db.exec('ROLLBACK'); const t = Date.now(); await until(async () => (await a.get('/health')).saving === 'ok', '밀린 기록 저장'); await settle(a, 101); await wait(300); const n = lock.stats(0).total.chats; lock.close();
    ok(told, '저장하지 못하고 있다고 알림'); ok(pick(a.list().map(x => x.shown), 1) < 1000, `그동안에도 채팅은 최대 ${pick(a.list().map(x => x.shown), 1)}ms 안에 나옴`); ok(before === 1 && n === 101, `풀린 뒤 ${sec(Date.now() - t)} 안에 ${n}/101개 저장`);
  },
  async '실제 화면: 고른 답변이 새 채팅과 새 답변에도 그대로인지'(say, ok) {
    const chrome = findChrome(); if (!chrome) return say('크롬이 없어 재지 못함'); const m = await model({ tr: 200, piece: 1200 }), a = await app(m.url), g = await openPage(a.base + '/?concept=1', { chrome }); later(g.close); await wait(1200);
    const see = () => g.run(`JSON.stringify([...document.querySelectorAll('#answers .ans')].map(e => e.querySelector('.say').textContent))`).then(JSON.parse), key = n => g.run(`dispatchEvent(new KeyboardEvent('keydown', { code: 'Digit${n}' }))`);
    await a.post('/api/ingest', chat(0)); await until(async () => (await see()).length === 3, '준비된 답변'); const s0 = await see(); await until(async () => (await see())[0] !== s0[0], '첫 맞춤 답변'); const s1 = await see(); ok(s1[1] === s0[1] && s1[2] === s0[2], '첫 맞춤 답변이 와도 2번과 3번은 제자리');
    await key(1); const s2 = await see(); await flow(20, 300, i => a.post('/api/ingest', chat(i + 1))); await until(() => a.list()[0]?.first, '답변'); await wait(1500); ok(JSON.stringify(await see()) === JSON.stringify(s2) && await g.run(`document.querySelector('.ans[aria-pressed=true] kbd').textContent`) === '1', '고른 뒤 채팅 20개와 새 답변이 와도 글과 자리가 그대로');
    for (const n of [1, 2, 3]) for (const [w, h] of [[1440, 900], [1024, 700]]) { await g.size(w, h); await g.cmd('Page.navigate', { url: `${a.base}/?concept=${n}&pick=1` }); await wait(1900); await g.shot(path.join(PARTS, `screen-${n}-${w}.png`)); } ok(!g.errors.length, `화면 오류 ${g.errors.length}개 ${g.errors[0] || ''}`);
  }
};

/* ---------- 진짜 모델 ---------- */
const FOOD = ['nasi goreng', 'sate', 'mie ayam', 'pizza', 'ramen', 'sushi', 'kebab', 'tacos', 'burger', 'curry'], CITY = ['Jakarta', 'Moscow', 'Riyadh', 'London', 'Tokyo', 'Bandung', 'Dubai', 'Kazan', 'Osaka', 'Toronto'];
const LINES = [ // 앞의 것이 질문이다
  ['Bang, udah pernah coba {f} belum?', 'where are you from bro? i am in {c}', 'Ты любишь {f}?', 'هل تحب {f}؟', '你喜欢吃{f}吗？', '{f}は好きですか？', 'do you like {f} or not?', 'kapan mau ke {c} bang?'],
  ['Halo bang, aku nonton dari {c}', 'Привет из города {c}, классный стрим', 'مساء الخير من {c}', '我在{c}看你的直播，很有意思', '{c}から見てます、楽しいです', 'greetings from {c}, love the stream', 'aku lagi makan {f} sambil nonton', 'just finished my {f}, so good', 'suaranya jernih banget hari ini, salam dari {c}', 'the stream looks great on my phone here in {c}', 'сегодня холодно в {c}, пью чай', 'I ordered {f} because of you haha']
];
async function real(minutes) {
  const url = 'http://127.0.0.1:11434', say = []; let names; try { names = (await fetch(url + '/api/tags', { signal: AbortSignal.timeout(3000) }).then(r => r.json())).models.map(x => x.name); } catch { return ['Ollama가 꺼져 있어 재지 못함']; }
  const a = await app(url), auto = (await a.get('/api/models')).auto, sent = []; await a.post('/api/ingest', { type: 'tiktok', chatname: 'warm', chatmessage: 'hello, is this stream live now?' }); await until(() => a.list()[0]?.first, '모델 올리기', 120000).catch(() => {}); a.seen.clear();
  for (let k = 0, i = 0; k < minutes; k++) { const n = k === minutes >> 1 ? 23 : 12; await flow(n, 60000 / n, async () => { const ask = i % 3 === 0, L = LINES[ask ? 0 : 1], t = L[(ask ? i / 3 : i) % L.length | 0].replace('{f}', FOOD[(i * 7 + (i / 10 | 0)) % 10]).replace('{c}', CITY[(i * 3 + (i / 10 | 0)) % 10]); sent.push([(await a.post('/api/ingest', { type: 'tiktok', chatname: 'v' + i % 15, chatmessage: t })).id, ask, n === 23]); i++; }); await wait(Math.min(60000 / n, 5000)); }
  await wait(20000); const rows = sent.map(([id, ask, busy]) => ({ ...a.seen.get(id), ask, busy })), q = rows.filter(x => x.ask), kinds = {}; for (const x of rows) kinds[x.status] = (kinds[x.status] || 0) + 1;
  say.push(`잰 때 ${new Date().toLocaleString('ko-KR')}, ${minutes}분, 채팅 ${rows.length}개(평소 1분에 12개, 가운데 1분은 23개), 셋에 하나는 질문`, `번역 모델 ${auto.translate}, 답변 모델 ${auto.reply}`, `번역까지 ${both(rows.map(x => x.done))}`, `  23개가 몰린 1분만 ${both(rows.filter(x => x.busy).map(x => x.done))}`, `질문 뒤 첫 맞춤 답변까지 ${both(q.map(x => x.first))}`, `  23개가 몰린 1분만 ${both(q.filter(x => x.busy).map(x => x.first))}`, `질문 ${q.length}개 가운데 맞춤 답변이 나온 것 ${q.filter(x => x.first).length}개`, `끝난 상태 ${Object.entries(kinds).map(([k, n]) => `${{ done: '번역됨', failed: '실패', skipped: '건너뜀', pending: '기다림' }[k] || k} ${n}개`).join(', ')}`, `이 컴퓨터에서 다른 프로그램도 함께 돌고 있었음. 부하 ${os.loadavg().map(x => x.toFixed(1)).join(' ')}, 코어 ${os.cpus().length}개`);
  return say;
}

/* ---------- 돌리기 ---------- */
fs.mkdirSync(PARTS, { recursive: true }); let code = 0; const t0 = Date.now(), isReal = process.argv[2] === 'real', out = [];
if (isReal) out.push('실제 모델(Ollama)', ...await real(Number(process.argv[3]) || 10));
else {
  const only = process.argv[2], res = await Promise.all(Object.entries(CASES).filter(([k]) => !only || k.includes(only)).map(async ([name, f]) => { const l = [name]; try { await f(s => l.push('  참고  ' + s), (good, s) => { if (!good) code = 1; l.push(`  ${good ? '통과' : '실패'}  ${s}`); }); } catch (e) { code = 1; l.push('  실패  ' + e.message); } return l.join('\n'); }));
  out.push('가짜 모델로 돌린 상황', `잰 때 ${new Date().toLocaleString('ko-KR')}, 모두 ${sec(Date.now() - t0)}, node ${process.version}, ${process.platform} ${process.arch}, 부하 ${os.loadavg()[0].toFixed(1)}`, '', ...res);
}
for (const f of trash.reverse()) try { await f(); } catch {}
fs.writeFileSync(path.join(PARTS, isReal ? 'real.txt' : 'fake.txt'), out.join('\n') + '\n'); console.log(out.join('\n'));
const part = (f, none) => { try { return fs.readFileSync(path.join(PARTS, f), 'utf8'); } catch { return none; } }; if (isReal || !process.argv[2]) fs.writeFileSync(OUT, part('fake.txt', '가짜 모델 상황은 아직 돌리지 않음\n') + '\n' + part('real.txt', '실제 모델은 아직 재지 않음\n'));
process.exit(code);
