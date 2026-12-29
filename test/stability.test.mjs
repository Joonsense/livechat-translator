// 4시간 방송을 버티는지 시험한다. 가짜 Social Stream Ninja 서버와 진짜 서버 프로세스를 띄운다.
import test from 'node:test'; import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawn } from 'node:child_process'; import { once } from 'node:events';
import WebSocket, { WebSocketServer } from 'ws';
import { startSSN } from '../server/ssn.mjs'; import { DB } from '../server/db.mjs'; import { Store, backup } from '../server/store.mjs'; import { Dupes } from '../server/dupes.mjs'; import { Translator } from '../server/translate.mjs'; import { normalize } from '../server/normalize.mjs';
import { Streaks } from '../public/js/streak.js'; import { Lane } from '../public/js/alerts.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, what = '', ms = 10000) => { const t0 = Date.now(); for (;;) { const r = await f(); if (r) return r; if (Date.now() - t0 > ms) assert.fail('기다려도 끝나지 않음 ' + what); await sleep(20); } };
const tmp = t => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'stab-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
const chat = (name, text, o = {}) => ({ type: 'tiktok', chatname: name, chatmessage: text, ...o });

// 가짜 Social Stream Ninja
async function relay(t, o = {}) {
  const s = new WebSocketServer({ port: 0, host: '127.0.0.1', ...o }); await once(s, 'listening'); const r = { url: `ws://127.0.0.1:${s.address().port}`, joins: [], all: s,
    raw: x => { for (const c of s.clients) if (c.readyState === 1) c.send(x); }, send: x => r.raw(JSON.stringify(x)), cut: () => { for (const c of s.clients) c.terminate(); } };
  s.on('connection', (c, q) => { r.joins.push(q.url); c.on('error', () => {}); }); t.after(() => { r.cut(); s.close(); }); return r;
}
// 진짜 서버. 껐다 켜도 같은 폴더와 포트를 쓴다.
async function app(t, env = {}, args = []) {
  const dir = tmp(t), port = 21000 + Math.floor(Math.random() * 19000), base = `http://127.0.0.1:${port}`, a = { dir, data: path.join(dir, 'data'), err: '' };
  a.get = u => fetch(base + u).then(r => r.json()); a.post = (u, b = {}) => fetch(base + u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }).then(r => r.json());
  a.start = async () => { a.p = spawn(process.execPath, [...args, 'server/index.mjs'], { cwd: new URL('..', import.meta.url), env: { ...process.env, DEMO: '', TRANSLATOR: 'mock', PORT: port, CONFIG_LOCAL: path.join(dir, 'c.json'), DATA_DIR: a.data, ...env }, stdio: ['ignore', 'ignore', 'pipe'] }); a.p.stderr.on('data', d => a.err += d); await until(() => a.get('/health').then(() => true, () => false), '서버 켜기'); };
  a.stop = async (how = 'SIGTERM') => { if (a.p.exitCode === null && a.p.signalCode === null) { a.p.kill(how); await once(a.p, 'exit'); } };
  // 화면처럼 이벤트를 계속 받는다
  a.watch = async () => { const got = [], stop = new AbortController(), res = await fetch(base + '/api/events', { signal: stop.signal }); (async () => { let b = ''; const d = new TextDecoder(); for await (const x of res.body) { b += d.decode(x, { stream: true }); const all = b.split('\n\n'); b = all.pop(); for (const e of all) { const [, ev, data] = e.match(/^event: (.*)\ndata: (.*)$/s); got.push([ev, JSON.parse(data)]); } } })().catch(() => {}); t.after(() => stop.abort()); return got; };
  t.after(() => a.stop()); return a;
}

/* ---------- 연결 ---------- */
test('연결: 잘린 JSON과 이상한 값은 넘기고, 배열과 묶음은 하나씩 받는다', async t => {
  const r = await relay(t), got = [], states = [], s = startSSN(x => { if (x.bad) throw new Error('깨진 채팅'); got.push(x.n); }, x => states.push(x), r.url); t.after(() => s.connect('')); t.mock.method(console, 'error', () => {});
  s.connect('방 1'); await until(() => states.at(-1) === 'connected' && r.joins.length); assert.equal(r.joins[0], `/join/${encodeURIComponent('방 1')}/4`);
  for (const x of ['{"n":1,"chatmess', '', 'null', '3', '"글"', '[]', '{}}']) r.raw(x);
  r.raw(Buffer.from('{"n":1}')); r.send([{ n: 2 }, null, 'x', { bad: 1 }, { n: 3 }]); r.send({ contents: { n: 4 } }); r.send([{ contents: { n: 5 } }, [{ n: 6 }]]); r.send({ contents: [{ n: 7 }] }); r.send({ n: 8 });
  await until(() => got.includes(8)); assert.deepEqual(got.filter(Boolean), [1, 2, 3, 4, 5, 6, 7, 8]); assert.equal(r.joins.length, 1, '이상한 글 때문에 끊지 않는다');
});
test('연결: 끊기면 저절로 다시 붙고, 끄면 다시 붙지 않는다', async t => {
  const r = await relay(t), got = [], states = [], s = startSSN(x => got.push(x.n), x => states.push(x), r.url, { retry: 20 }); t.after(() => s.connect(''));
  s.connect('a'); for (let i = 1; i <= 3; i++) { await until(() => r.joins.length === i && states.at(-1) === 'connected'); r.send({ n: i }); await until(() => got.length === i); r.cut(); await until(() => states.at(-1) !== 'connected'); }
  assert.deepEqual(states.slice(0, 5), ['connecting', 'connected', 'retrying', 'connecting', 'connected']); await until(() => states.at(-1) === 'connected'); s.connect(''); assert.equal(states.at(-1), 'off'); const n = r.joins.length; await sleep(150); assert.deepEqual([r.joins.length, states.at(-1)], [n, 'off']);
});
test('연결: 서버가 없거나 주소가 틀려도 죽지 않고, 간격을 늘려 가며 다시 해 본다', async t => {
  for (const url of ['ws://127.0.0.1:1', '주소 아님']) { const at = [], s = startSSN(() => {}, x => x === 'connecting' && at.push(Date.now()), url, { retry: 30 }); s.connect('a'); await until(() => at.length === 4); s.connect(''); assert.ok(at[3] - at[2] > at[1] - at[0] + 30, url); }
});
test('연결: 겉으로는 붙어 있는데 조용히 죽은 연결을 알아채고 다시 붙는다', async t => {
  const r = await relay(t, { autoPong: false }), states = []; let alive = true; r.all.on('connection', c => c.on('ping', () => alive && c.pong()));
  const s = startSSN(() => {}, x => states.push(x), r.url, { retry: 20, ping: 60 }); t.after(() => s.connect('')); s.connect('a');
  await sleep(400); assert.equal(r.joins.length, 1, '대답하는 동안은 끊지 않는다'); alive = false; await until(() => states.includes('retrying')); alive = true; await until(() => r.joins.length >= 2 && states.at(-1) === 'connected');
});
test('연결: 한꺼번에 몰려와도 순서대로 나눠 처리해 다른 일이 사이에 돌아간다', async t => {
  const r = await relay(t), got = []; let turns = 0; const s = startSSN(x => { const t0 = performance.now(); while (performance.now() - t0 < 2); got.push(x.n); }, () => {}, r.url); t.after(() => s.connect(''));
  s.connect('a'); await until(() => r.joins.length); const all = Array.from({ length: 200 }, (_, n) => ({ n })); r.send(all.slice(0, 100)); for (const x of all.slice(100)) r.send(x);
  await until(() => got.length); while (got.length < 200) { turns++; await new Promise(ok => setImmediate(ok)); }
  assert.deepEqual(got, all.map(x => x.n)); assert.ok(turns >= 5, `사이에 ${turns}번`);
});
test('중복: 같은 번호로 다시 온 채팅과 선물만 거르고, 연속 선물은 지킨다', () => {
  const d = new Dupes(), T = 1e12, has = (raw, at) => d.has(raw, normalize(raw), T + at), hi = chat('a', 'hi there'), gift = chat('a', '', { hasDonation: '5 coins' });
  assert.deepEqual([has(hi, 0), has(hi, 1000), has(hi, 1600)], [false, true, false], '번호가 없으면 1.5초');
  assert.deepEqual([has(gift, 0), has(gift, 1), has(gift, 2)], [false, false, false], '번호 없는 선물은 모두 받는다');
  assert.deepEqual([has({ ...gift, id: 7 }, 0), has({ ...gift, id: 7 }, 1)], [false, false], '번호가 늘 같은 플랫폼이면 믿지 않는다');
  assert.deepEqual([has({ ...gift, id: 8 }, 2), has({ ...gift, id: 9 }, 3), has({ ...gift, id: 8 }, 60e3), has({ ...hi, id: 10 }, 5000), has({ ...hi, id: 10 }, 60e3)], [false, false, true, false, true]);
  for (let i = 0; i < 5000; i++) has(chat('u' + i, 'x', { id: 100 + i }), i); assert.ok(d.text.size <= 1000 && d.ids.size <= 1000);
});
test('서버: 끊겼다 다시 붙어도 채팅이 이어지고, 되풀이해 온 것은 한 번만 남는다', async t => {
  const r = await relay(t), a = await app(t, { SSN_URL: r.url }); await a.start(); await a.post('/api/config', { ssnSession: 's1' }); await until(async () => (await a.get('/health')).ssn === 'connected');
  const one = [chat('kim', 'first message', { id: 1 }), chat('lee', '', { id: 2, hasDonation: '5 coins' }), chat('lee', '', { id: 3, hasDonation: '5 coins' })];
  r.raw('{"chatname":"잘린'); r.send(one); await until(async () => (await a.get('/api/messages')).length === 3); r.cut(); await until(async () => (await a.get('/health')).ssn !== 'connected'); await until(async () => (await a.get('/health')).ssn === 'connected', '다시 연결');
  r.send([...one, chat('park', 'after reconnect', { id: 4 })]); await until(async () => (await a.get('/api/messages')).some(m => m.name === 'park'));
  assert.deepEqual((await a.get('/api/messages')).map(m => m.name), ['kim', 'lee', 'lee', 'park']); assert.deepEqual((await a.get('/health')).gifts.map(x => [x.sum, x.n]), [[10, 2]]);
});

/* ---------- 몰려올 때 ---------- */
async function heap(a) { // 쓰레기를 치운 뒤 실제로 쓰는 메모리
  const url = (await until(() => a.err.match(/ws:\/\/\S+/)))[0], ws = new WebSocket(url); await once(ws, 'open'); let id = 0;
  const cmd = method => new Promise(ok => { const n = ++id, f = d => { const m = JSON.parse(d); if (m.id === n) { ws.off('message', f); ok(m.result); } }; ws.on('message', f); ws.send(JSON.stringify({ id: n, method })); });
  await cmd('HeapProfiler.collectGarbage'); const { usedSize } = await cmd('Runtime.getHeapUsage'); ws.close(); return usedSize / 1e6;
}
test('초당 30개 1분 몫을 한꺼번에 받아도 빠뜨리지 않고, 밀리지 않고, 메모리가 계속 늘지 않는다', { timeout: 120000 }, async t => {
  const r = await relay(t), a = await app(t, { SSN_URL: r.url }, ['--inspect=127.0.0.1:0']); await a.start(); const got = await a.watch(); await a.post('/api/config', { ssnSession: 's1' }); await until(async () => (await a.get('/health')).ssn === 'connected');
  const N = 1800, used = []; let slow = 0, took = 0, total = 0;
  for (let k = 0; k < 8; k++) {
    const t0 = Date.now(); for (let i = 0; i < N; i++) r.send(i % 20 ? chat(`u${i % 40}`, `round ${k} number ${i} what is this?`.slice(0, i % 3 ? 99 : -1)) : chat(`g${i % 7}`, '', { hasDonation: '5 coins' })); total += N;
    while (got.filter(x => x[0] === 'message').length < total) { const q = Date.now(); await a.get('/health'); slow = Math.max(slow, Date.now() - q); if (Date.now() - t0 > 20000) assert.fail('1분 몫을 20초 안에 처리하지 못함'); await sleep(10); }
    took = Math.max(took, Date.now() - t0); got.length = total = 0; used.push(await heap(a));
  }
  t.diagnostic(`1분 몫 처리 최대 ${took}ms, 그동안 응답 최대 ${slow}ms, 메모리 ${used.map(x => x.toFixed(1)).join(' ')}MB`);
  assert.ok(took < 10000, `처리 ${took}ms`); assert.ok(slow < 1000, `응답 ${slow}ms`); assert.ok(used.at(-1) - used[2] < 4, '메모리 ' + used.map(x => x.toFixed(1)));
  const ms = await a.get('/api/messages'), h = await a.get('/health'); assert.equal(ms.filter(m => m.kind !== 'gift').length, 500); assert.equal(ms.filter(m => m.kind === 'gift').length, 500); assert.ok(h.queue <= 41, '번역 줄 ' + h.queue);
  assert.equal(h.gifts[0].n, 90 * 8); assert.equal((await a.get('/api/stats')).total.chats, 1710 * 8, 'DB에는 모두 남는다'); assert.equal(h.saving, 'ok');
});
test('몇 시간 이어지는 연속 선물과 끝없이 밀리는 알림도 쌓이지 않는다', () => {
  const s = new Streaks(); let g; for (let i = 0; i < 5000; i++) g = s.add({ id: 'g' + i, ts: i * 1000, platform: 'tiktok', name: 'a', text: '', amount: '1 coins' }); assert.deepEqual([g.n, g.id, g.ids[0]], [5000, 'g0', 'g0']); assert.ok(s.of.size <= 1000 && s.has('g0') && s.has('g4999'));
  const l = new Lane({ show() {}, update() {}, hide() {} }, { long: 1, short: 1, linger: 1, time: { now: () => 0, set: () => 0, clear() {} } }); for (let i = 0; i < 500; i++) l.push({ key: i }); assert.deepEqual([l.q.length, l.q.at(-1).key], [40, 499]);
});

/* ---------- 건너뛴 채팅 ---------- */
test('밀리면 오래된 일반 채팅부터 건너뛰고, 누른 채팅은 맨 앞에서 번역하며 다시 건너뛰지 않는다', async () => {
  const calls = [], hold = []; const tr = new Translator({}, () => {}); tr.call = t => { calls.push(t); return new Promise(ok => hold.push(() => ok('번역 ' + t))); };
  const mk = (i, text, kind = 'chat') => ({ id: 'm' + i, ts: i, name: '', kind, text, ko: '', status: 'pending' }), word = i => `chat ${'abcdefghij'[i / 10 | 0]}${'abcdefghij'[i % 10]} friend`, ms = Array.from({ length: 60 }, (_, i) => mk(i, word(i))); for (const m of ms) tr.push(m);
  const gone = ms.filter(m => m.status === 'skipped'); assert.deepEqual(gone.map(m => m.id), ms.slice(1, 20).map(m => m.id)); assert.equal(tr.q.length, 40);
  gone[3].status = 'pending'; tr.push(gone[3], true); assert.equal(tr.q[0].m, gone[3]); for (let i = 0; i < 80; i++) tr.push(mk(100 + i, `is this question ${word(i)}?`)); assert.equal(tr.q[0].m, gone[3], '질문이 몰려도 남는다'); assert.ok(tr.q.length <= 41, '질문만 와도 줄이 끝없이 길어지지 않는다');
  hold.shift()(); await until(() => calls.length === 2); assert.equal(calls[1], gone[3].text); hold.shift()(); await until(() => gone[3].status === 'done'); assert.ok(gone.every(m => m === gone[3] || m.status === 'skipped'), '누른 것만 번역한다'); tr.forget(); hold.shift()?.();
});
test('서버: 건너뛴 채팅이 화면에 전해지고, 누르면 그 채팅만 번역된다', async t => {
  const r = await relay(t), a = await app(t, { SSN_URL: r.url }); await a.start(); const got = await a.watch(); await a.post('/api/config', { ssnSession: 's1' }); await until(async () => (await a.get('/health')).ssn === 'connected');
  r.send(Array.from({ length: 200 }, (_, i) => chat('u' + i, `hello everyone number ${i}`))); await until(async () => { const h = await a.get('/health'), m = await a.get('/api/messages'); return !h.queue && m.length === 200 && m.every(x => x.status !== 'pending'); });
  const before = (await a.get('/api/messages')).filter(m => m.status === 'skipped'); assert.ok(before.length > 50); assert.ok(before.every(m => got.some(([e, x]) => e === 'patch' && x.id === m.id && x.status === 'skipped')));
  await a.post('/api/translate', { id: before[5].id }); await until(async () => (await a.get('/api/messages')).find(m => m.id === before[5].id).status === 'done'); const after = (await a.get('/api/messages')).filter(m => m.status === 'skipped'); assert.equal(after.length, before.length - 1);
  assert.deepEqual(got.filter(([e, x]) => e === 'patch' && x.id === before[5].id).map(x => x[1].status), ['skipped', 'pending', 'done']);
});

/* ---------- 이어 보기 ---------- */
test('새로고침해도, 서버를 다시 켜도 이번 방송의 채팅과 선물이 이어진다', async t => {
  const a = await app(t); await a.start(); const send = b => a.post('/api/ingest', b);
  await send(chat('putri', 'Love from Jakarta', { hasDonation: '50 coins' })); await send(chat('lena', '', { type: 'twitch', hasDonation: '300 bits' })); const q = (await send(chat('budi', 'Bang, lagi makan apa?'))).id;
  await until(async () => (await a.get('/api/messages')).every(m => m.status === 'done')); const ans = (await a.get('/api/messages')).find(m => m.id === q).replies[0]; await a.post('/api/used', { id: q, text: ans.text });
  for (let i = 0; i < 510; i++) await send(chat('u' + i, `안녕 ${i}`)); const pick = ms => ms.map(m => [m.id, m.name, m.kind, m.amount, m.ko, m.status, m.replies.length]);
  const one = await a.get('/api/messages'); assert.deepEqual(one.slice(0, 2).map(m => [m.name, m.amount]), [['putri', '50 coins'], ['lena', '300 bits']], '채팅 500개가 지나도 선물은 남는다'); assert.equal(one.length, 502); assert.deepEqual(await a.get('/api/messages'), one);
  const gifts = (await a.get('/health')).gifts; for (const how of ['SIGTERM', 'SIGKILL']) { await a.stop(how); await a.start(); assert.deepEqual(pick(await a.get('/api/messages')), pick(one), how); assert.deepEqual((await a.get('/health')).gifts, gifts); }
  await a.post('/api/broadcast'); assert.deepEqual(await a.get('/api/messages'), []); await send(chat('new', '새 방송')); await a.stop(); await a.start(); assert.deepEqual((await a.get('/api/messages')).map(m => m.name), ['new'], '새 방송을 눌렀으면 지난 방송은 나오지 않는다');
});
test('답한 채팅 표시는 이어지고, 1시간 넘게 조용했으면 지난 방송은 나오지 않는다', () => {
  const d = new DB(null), now = Date.now(), m = (id, ts) => ({ id, ts, platform: 'tiktok', name: 'a', lang: 'en', kind: 'chat', text: 'hi', ko: '안녕', amount: '' }); d.add(m('1', now - 1000)); d.add(m('2', now - 1000)); d.use(m('2', now), { lang: 'en', text: 'x', ko: 'y', by: 'ready' });
  assert.deepEqual(d.recent().map(x => [x.id, !!x.answered]), [['1', false], ['2', true]]); assert.deepEqual(d.recent(500, now + 3700e3), []);
});
test('켜 둔 채 1시간 넘게 조용하다가 채팅이 오면 새 방송으로 넘어간 것을 알린다', () => {
  const s = new Store(null), m = (id, ts, o = {}) => ({ id, ts, platform: 'tiktok', name: 'a', lang: 'en', kind: 'gift', text: '', ko: '', amount: '5 coins', ...o }), T = 1e12;
  assert.deepEqual([s.add(m('1', T)), s.add(m('2', T + 60e3))], [false, false]); assert.deepEqual(s.gifts().map(x => [x.sum, x.n]), [[10, 2]]); assert.equal(s.add(m('3', T + 9e6)), true); assert.deepEqual(s.gifts().map(x => [x.sum, x.n]), [[5, 1]]); s.close();
});

/* ---------- 저장이 안 될 때 ---------- */
test('DB에 쓸 수 없어도 화면은 계속 나오고, 풀리면 밀린 기록을 순서대로 저장한다', async t => {
  const a = await app(t); await a.start(); const got = await a.watch(), send = b => a.post('/api/ingest', b); await send(chat('kim', '잠기기 전'));
  const lock = new DB(a.data); lock.db.exec('BEGIN IMMEDIATE'); let open = true; t.after(() => { if (open) lock.db.exec('ROLLBACK'); lock.close(); });
  const t0 = Date.now(), ids = []; for (let i = 0; i < 30; i++) ids.push((await send(i % 3 ? chat('u' + i, `hello friend number ${i}`) : chat('g' + i, '', { hasDonation: '5 coins' }))).id); assert.ok(ids.every(Boolean)); assert.ok(Date.now() - t0 < 2500, '기다리느라 멈추지 않는다');
  await until(() => ids.every(id => got.some(([e, x]) => e === 'message' && x.id === id)), '화면에 나옴'); await until(async () => (await a.get('/api/messages')).every(m => m.status === 'done'), '번역도 이어짐');
  let h = await a.get('/health'); assert.equal(h.saving, 'retrying'); assert.deepEqual(h.gifts.map(x => [x.sum, x.n]), [[50, 10]], '저장 전이라도 합계에 넣는다'); assert.ok(got.some(([e, x]) => e === 'state' && x.saving === 'retrying')); assert.equal(lock.stats(0).total.chats, 1);
  await a.post('/api/broadcast'); await send(chat('new', '새 방송 첫 채팅')); lock.db.exec('ROLLBACK'); open = false; await until(async () => (await a.get('/health')).saving === 'ok', '밀린 기록 저장');
  const bs = lock.broadcasts(); assert.deepEqual(bs.map(b => b.chats), [1, 31], '방송이 바뀐 자리까지 그대로'); assert.equal(lock.get("SELECT COUNT(*) n FROM messages WHERE ko=''").n, 10, '번역도 저장된다(글 없는 선물 10개만 비어 있음)'); assert.deepEqual((await a.get('/health')).gifts, []);
});
test('기록 파일을 열 수 없어도 켜지고, 저장되지 않는다고 알린다', async t => {
  const a = await app(t); fs.mkdirSync(path.join(a.data, 'live.db'), { recursive: true }); await a.start(); assert.equal((await a.get('/health')).saving, 'off'); const { id } = await a.post('/api/ingest', chat('kim', '안녕하세요')); assert.deepEqual((await a.get('/api/messages')).map(m => m.id), [id]); assert.ok(fs.statSync(path.join(a.data, 'live.db')).isDirectory(), '원래 있던 것은 건드리지 않는다');
});
test('못 쓴 기록은 5천 개까지만 들고 있고, 잘못된 기록 하나가 뒤를 막지 않는다', async t => {
  t.mock.method(console, 'error', () => {}); const s = new Store(null, { retryMs: 10 }); let broken = true, wrote = 0; const real = s.db; s.db = { ...real, b: null }; const op = () => { if (broken) throw new Error('disk full'); wrote++; };
  for (let i = 0; i < 6000; i++) s.write(op); assert.equal(s.wait.length, 5000); s.wait[2] = () => { throw Object.assign(new Error('UNIQUE'), { errcode: 1555 }); }; s.db = real; broken = false; await until(() => s.state === 'ok'); assert.equal(wrote, 4999); s.close();
});

/* ---------- 사본 ---------- */
test('사본: 하루에 하나, 최근 7개만 남기고 다른 파일은 건드리지 않는다', t => {
  const dir = tmp(t), d = new DB(dir), to = path.join(dir, 'backup'), day = n => new Date(2026, 11, n, 20), list = () => fs.readdirSync(to).sort(); d.add({ id: '1', ts: Date.now(), platform: 'tiktok', name: 'a', lang: 'en', kind: 'chat', text: 'hi', ko: '', amount: '' });
  assert.equal(backup(d, dir, day(1)), true); assert.equal(backup(d, dir, day(1)), false); fs.writeFileSync(path.join(to, '내 메모.txt'), 'x'); for (let n = 2; n <= 10; n++) backup(d, dir, day(n));
  assert.deepEqual(list(), [...Array.from({ length: 7 }, (_, i) => `live-2026-12-${String(i + 4).padStart(2, '0')}.db`), '내 메모.txt']); d.close();
  const back = tmp(t); fs.copyFileSync(path.join(to, 'live-2026-12-10.db'), path.join(back, 'live.db')); const c = new DB(back); assert.equal(c.stats(0).total.chats, 1, '사본으로 되돌릴 수 있다'); c.close();
});
test('사본: 켤 때 저절로 만들고, 기록을 모두 지우면 사본도 지운다', async t => {
  const a = await app(t); await a.start(); await a.post('/api/ingest', chat('kim', '어제 채팅')); await a.stop(); const to = path.join(a.data, 'backup'), [today] = fs.readdirSync(to); assert.match(today, /^live-\d{4}-\d\d-\d\d\.db$/);
  fs.rmSync(path.join(to, today)); await a.start(); assert.deepEqual(fs.readdirSync(to), [today]); await a.stop(); await a.start(); assert.equal(fs.readdirSync(to).length, 1);
  await a.post('/api/wipe', { confirm: '삭제' }); assert.deepEqual(fs.readdirSync(to), []); assert.deepEqual(await a.get('/api/messages'), []);
});
