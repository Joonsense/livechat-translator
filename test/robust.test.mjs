// 견고함 점검에서 찾은 결함. 가짜 모델 서버와 진짜 서버 프로세스로 되풀이되지 않는지 본다.
import { describe, it as test } from 'node:test'; import assert from 'node:assert/strict'; import http from 'node:http'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawn } from 'node:child_process'; import { once } from 'node:events'; import { WebSocketServer } from 'ws';
import { startSSN } from '../server/ssn.mjs'; import { Translator } from '../server/translate.mjs'; import { slots } from '../public/js/slots.js';
const wait = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, what, ms = 8000) => { for (const t0 = Date.now(); Date.now() - t0 < ms; await wait(30)) { const r = await f(); if (r) return r; } assert.fail('기다려도 끝나지 않음: ' + what); };
const KO = ['한국 사람이에요.', '저는 한국에서 앱을 만들고 있어요. 혼자 하니까 느리지만 하나씩 끝낼 때마다 정말 뿌듯해요. 어떤 앱을 자주 쓰세요?', '어느 나라에서 보고 있어요?', '솔직히 채팅이 제일 재밌어요.'];
const EN = ["I'm Korean.", 'I make apps in Korea.', 'Which country are you watching from?', 'Honestly, chat is the most fun.'];

// 가짜 모델. slow: 번역에 걸리는 시간, gap: 답변 하나를 쓰는 시간
async function model(t, o) {
  const s = { slow: 20, gap: 30, asked: [], ...o };
  const srv = http.createServer((q, r) => { let b = ''; q.on('data', d => b += d).on('end', async () => {
    if (q.url === '/api/tags') return r.end(JSON.stringify({ models: [{ name: 'translategemma:4b', size: 3e9, details: {} }, { name: 'gemma3:4b', size: 3e9, details: {} }] }));
    const j = JSON.parse(b), last = j.messages.at(-1).content, end = c => r.end(JSON.stringify({ message: { content: c } }));
    if (!j.format) { const i = KO.findIndex(k => last.endsWith(k)); if (i >= 0) return end(EN[i]); await wait(s.slow); return end(j.options.num_predict === 1 ? 'o' : /into English/.test(last) ? 'Where are you from?' : '어디 사람이에요?'); }
    if (j.format.properties.answers.minItems !== 4 && !j.format.properties.answers.items.required) { await wait(s.gap); return end(JSON.stringify({ answers: JSON.parse(last).map(k => EN[KO.indexOf(k)] || 'Yes.') })); } // 쉬운 영어로 옮기기
    s.asked.push(last);
    if (!j.stream) { await wait(s.gap * 4); return end(JSON.stringify({ answers: j.format.properties.answers.items.required ? EN.slice(0, 3).map((x, i) => ({ text: ['Soy de Corea.', 'Hago aplicaciones.', '¿De dónde eres?'][i], english: x })) : KO })); }
    r.write(JSON.stringify({ message: { content: '{"answers":[' } }) + '\n');
    for (const [i, k] of KO.entries()) { await wait(s.gap); if (r.destroyed) return; r.write(JSON.stringify({ message: { content: (i ? ',' : '') + JSON.stringify(k) } }) + '\n'); }
    r.end(JSON.stringify({ message: { content: ']}' }, done: true }) + '\n'); }); });
  srv.listen(0, '127.0.0.1'); await once(srv, 'listening'); t.after(() => { srv.closeAllConnections(); srv.close(); }); s.url = `http://127.0.0.1:${srv.address().port}`; return s;
}
async function app(t, m, conf = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'robust-')), port = 21000 + Math.floor(Math.random() * 19000), base = `http://127.0.0.1:${port}`, set = path.join(dir, 'set'), a = { dir, set, local: path.join(set, 'c.json') };
  fs.mkdirSync(set); fs.mkdirSync(path.join(dir, 'data')); fs.writeFileSync(a.local, JSON.stringify({ ollamaUrl: m.url, openaiUrl: 'http://127.0.0.1:9/v1', ...conf })); fs.writeFileSync(path.join(dir, 'data', 'profile.json'), JSON.stringify({ about: '한국에서 혼자 앱을 만드는 사람' }));
  const p = spawn(process.execPath, ['server/index.mjs'], { cwd: new URL('..', import.meta.url), env: { ...process.env, DEMO: '', TRANSLATOR: '', PORT: port, CONFIG_LOCAL: a.local, DATA_DIR: path.join(dir, 'data'), SSN_URL: 'ws://127.0.0.1:9' }, stdio: 'ignore' });
  t.after(async () => { if (p.exitCode === null && p.signalCode === null) { p.kill(); await once(p, 'exit'); } fs.chmodSync(set, 0o700); fs.rmSync(dir, { recursive: true, force: true }); });
  a.get = u => fetch(base + u).then(r => r.json()); a.post = (u, b = {}) => fetch(base + u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) });
  a.chat = async (name, text) => (await (await a.post('/api/ingest', { type: 'tiktok', chatname: name, chatmessage: text })).json()).id;
  a.ai = async id => (await a.get('/api/messages')).find(m => m.id === id)?.replies.filter(r => r.by === 'ai').length || 0;
  await until(() => a.get('/health').then(() => true, () => false), '서버 켜기'); return a;
}
const WORDS = 'apple river window garden yellow mountain coffee silver planet summer winter bridge candle forest hammer island jacket kitchen ladder market needle ocean pencil rocket shadow ticket violin wagon zebra bottle'.split(' ');
// 번역이 한순간도 비지 않게 채팅을 계속 보낸다
function flood(a, t, ms, text = i => `${WORDS[i % 30]} ${WORDS[(i / 30 | 0) % 30]} looks nice`) { let i = 0; const x = setInterval(() => a.chat('u' + i, text(i++)).catch(() => {}), ms); t.after(() => clearInterval(x)); return () => clearInterval(x); }

describe('견고함', { concurrency: 4 }, () => { // 서버마다 포트와 폴더가 달라 함께 돌려도 된다
test('번역이 계속 밀려 있어도 직접 고른 채팅의 답변은 바로 만든다', async t => {
  const m = await model(t, { slow: 400 }), a = await app(t, m), id = await a.chat('kim', 'i am new here today'); flood(a, t, 100); await until(async () => (await a.get('/health')).queue > 3, '밀림');
  await a.post('/api/suggest', { id }); await until(() => a.ai(id), '고른 채팅의 답변', 4000); assert.ok((await a.get('/health')).queue > 0, '아직 밀려 있다');
});
test('번역이 끝없이 밀려도 저절로 만드는 답변이 영원히 밀리지 않는다', { timeout: 40000 }, async t => {
  const m = await model(t, { slow: 400, gap: 200 }), a = await app(t, m); flood(a, t, 100, i => `where is the ${WORDS[i % 30]} ${WORDS[(i / 30 | 0) % 30]}?`);
  await until(async () => (await a.get('/api/messages')).some(x => x.replies.some(r => r.by === 'ai')), '답변 하나', 14000); // 기다린 끝에 시작한 답변은 다음 채팅이 와도 멈추지 않는다
});
test('줄 서 있던 채팅을 직접 고르면 맨 앞으로 온다', async t => {
  const m = await model(t, { gap: 300 }), a = await app(t, m), ids = []; for (const w of WORDS.slice(0, 5)) ids.push(await a.chat('u' + w, `where is the ${w}?`));
  await until(() => m.asked.length === 1, '첫 답변 시작'); await wait(150); await a.post('/api/suggest', { id: ids[4] }); await until(() => a.ai(ids[4]), '고른 답변'); assert.equal(await a.ai(ids[2]), 0, '먼저 줄 선 것보다 앞선다');
});
for (const [name, conf] of [['쉬운 영어로 답할 때', { replyMode: 'easy' }], ['내 언어가 한국어가 아닐 때', { view: { myLang: 'en' } }]])
  test(`${name}도 새 채팅 때문에 멈춘 답변을 잃어버리지 않는다`, async t => {
    const m = await model(t, { gap: 250, slow: 100 }), a = await app(t, m, conf), id = await a.chat('kim', '¿de dónde eres amigo?'); await until(() => m.asked.length === 1, '답변 시작'); await wait(name[0] === '쉬' ? 1100 : 300);
    await a.chat('lee', 'esta transmisión es muy divertida'); await until(() => a.ai(id), '멈췄던 답변');
  });
test('새 방송을 시작하면 지난 방송의 답변은 더 만들지 않는다', async t => {
  const m = await model(t, { gap: 200 }), a = await app(t, m); for (const w of WORDS.slice(0, 5)) await a.chat('u' + w, `where is the ${w}?`); await until(() => m.asked.length === 1, '첫 답변 시작');
  await a.post('/api/broadcast'); const id = await a.chat('new', 'where are you from bro?'); await until(() => a.ai(id), '새 방송의 답변'); assert.equal(m.asked.length, 2, '지난 방송의 채팅에는 모델을 쓰지 않는다');
});
test('채팅 하나를 보여 주다 오류가 나도 다음 채팅의 번역은 이어진다', async t => {
  t.mock.method(console, 'error', () => {}); const done = [], tr = new Translator({}, m => { if (m.id === 1) throw new Error('깨짐'); done.push(m.id); }); tr.call = async x => { await wait(5); return '번역 ' + x; };
  for (const id of [1, 2, 3]) tr.push({ id, name: '', kind: 'chat', text: `hello ${WORDS[id]} friend`, ko: '', status: 'pending' }); await until(() => done.length === 2, '나머지 번역', 2000); assert.equal(tr.busy, false);
});
test('연결을 바꾼 뒤 옛 연결이 늦게 닫혀도, 새 연결이 조용히 죽으면 알아챈다', async t => {
  const s = new WebSocketServer({ port: 0, host: '127.0.0.1', autoPong: false }), socks = [], states = []; await once(s, 'listening'); let alive = true; s.on('connection', (c, q) => { socks.push(q.socket); c.on('error', () => {}); c.on('ping', () => alive && c.pong()); });
  const x = startSSN(() => {}, v => states.push(v), `ws://127.0.0.1:${s.address().port}`, { retry: 20, ping: 60 }); t.after(() => { x.connect(''); for (const c of s.clients) c.terminate(); s.close(); });
  x.connect('a'); await until(() => states.at(-1) === 'connected', '첫 연결'); socks[0].pause(); x.connect('b'); await until(() => socks.length === 2 && states.at(-1) === 'connected', '새 연결');
  socks[0].destroy(); await wait(200); alive = false; await until(() => states.includes('retrying'), '죽은 연결을 알아챔', 1500);
});
test('설정을 저장할 수 없어도 채팅은 연결되고, 옛 설정이 깨지지 않으며, 풀리면 저장한다', { skip: process.getuid?.() === 0 && '관리자 계정은 쓰기가 막히지 않는다' }, async t => {
  const m = await model(t), a = await app(t, m); fs.chmodSync(a.local, 0o400); fs.chmodSync(a.set, 0o500); const before = fs.readFileSync(a.local, 'utf8');
  assert.equal((await a.post('/api/config', { ssnSession: 'abc', concept: 2 })).status, 200); const h = await a.get('/health'); assert.ok(['connecting', 'retrying'].includes(h.ssn), h.ssn); assert.deepEqual([h.concept, h.saving], [2, 'retrying']); assert.equal(fs.readFileSync(a.local, 'utf8'), before);
  fs.chmodSync(a.set, 0o700); await until(async () => (await a.get('/health')).saving === 'ok', '밀린 설정 저장'); const c = JSON.parse(fs.readFileSync(a.local, 'utf8')); assert.deepEqual([c.ssnSession, c.concept, c.ollamaUrl], ['abc', 2, m.url]); assert.equal(fs.statSync(a.local).mode & 0o777, 0o600); assert.deepEqual(fs.readdirSync(a.set), ['c.json']);
});
test('맞춤 답변이 하나씩 와도 아직 바뀌지 않은 답변은 제자리에 있다', () => {
  const R = ['r1', 'r2', 'r3'].map(text => ({ text })), A = ['a1', 'a2', 'a3'].map(text => ({ text })), see = (r, a) => slots(r, a).map(x => x.text);
  assert.deepEqual([see(R, []), see(R, A.slice(0, 1)), see(R, A.slice(0, 2)), see(R, A)], [['r1', 'r2', 'r3'], ['a1', 'r2', 'r3'], ['a1', 'a2', 'r3'], ['a1', 'a2', 'a3']]);
  const hi = [{ text: 'hi', hi: true }, ...R.slice(1)]; assert.deepEqual([see(hi, A.slice(0, 1)), see(hi, A)], [['hi', 'a1', 'r3'], ['hi', 'a1', 'a2']]); assert.deepEqual(see([], A), ['a1', 'a2', 'a3']);
});
});
