import test from 'node:test'; import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawn } from 'node:child_process'; import { once } from 'node:events';
import { Streaks, parseAmount, total } from '../public/js/streak.js'; import { Alerts } from '../public/js/alerts.js';
import { DB } from '../server/db.mjs'; import { Translator } from '../server/translate.mjs';

let seq = 0; const gift = (ts, o = {}) => ({ id: `g${++seq}`, ts, platform: 'tiktok', name: 'a', lang: 'none', kind: 'gift', text: '', ko: '', amount: '5 coins', ...o });
// 손으로 돌리는 시계와, 뜬 알림을 적어 두는 가짜 화면
function stage() {
  let now = 0, id = 0; const jobs = new Map(), log = [];
  const time = { now: () => now, set: (f, ms) => { jobs.set(++id, { f, at: now + ms }); return id; }, clear: t => jobs.delete(t) };
  const run = ms => { const end = now + ms; for (;;) { const [k, j] = [...jobs].filter(([, x]) => x.at <= end).sort((a, b) => a[1].at - b[1].at)[0] || []; if (!j) break; jobs.delete(k); now = j.at; j.f(); } now = end; };
  const view = w => ({ show: x => log.push([w, 'show', x.m.name, x.n]), update: x => log.push([w, 'update', x.m.name, x.n]), hide: () => log.push([w, 'hide']) });
  const a = new Alerts(view('big'), view('small'), time), s = new Streaks();
  return { a, log, run, send: o => { const m = gift(now, o); a.gift(m, s.add(m)); }, shown: w => log.filter(x => x[0] === w && x[1] === 'show').map(x => x[2]) };
}

test('같은 사람의 같은 선물만 짧은 시간 안에서 묶는다', () => {
  const s = new Streaks(), a = gift(0), n = o => s.add(gift(1000, o)).n;
  s.add(a); assert.equal(n({}), 2); assert.equal(n({ name: 'b' }), 1); assert.equal(n({ platform: 'twitch' }), 1); assert.equal(n({ amount: '10 coins' }), 1); assert.equal(n({ amount: '5 bits' }), 1); assert.equal(n({ text: '다른 말' }), 1);
  const g = s.add(gift(11000)); assert.deepEqual([g.id, g.n, g.ids.length], [a.id, 3, 3], '마지막 선물부터 다시 센다');
  assert.equal(s.add(a), g); assert.equal(g.n, 3, '같은 원본을 두 번 넣어도 한 번만 센다'); assert.equal(s.add(gift(21001)).n, 1);
});
test('숫자가 없는 선물도 횟수를 센다', () => { const s = new Streaks(); s.add(gift(0, { amount: '선물' })); assert.equal(s.add(gift(1, { amount: '선물' })).n, 2); assert.equal(s.add(gift(2, { amount: '장미' })).n, 1); assert.equal(total('선물', 2), ''); });
test('양 읽기와 합계', () => {
  for (const [t, r] of [['1,000 치즈', [1000, '치즈']], ['$1,234.50', [1234.5, '$']], ['5,00 €', [5, '€']], ['1.234,56 €', [1234.56, '€']], ['1 coin', [1, 'coins']], ['Rose x3', [3, 'Rose']], ['7', [7, '개']], ['$0.125', [.125, '$']]]) assert.deepEqual(parseAmount(t), r, t);
  assert.equal(total('$5.00', 3), '$15.00'); assert.equal(total('1,000 치즈', 12), '12,000 치즈'); assert.equal(total('$0.10', 3), '$0.30');
});
test('연속 선물은 큰 알림 하나의 수만 올리고, 혼자면 이어지는 동안 떠 있다', () => {
  const t = stage(); for (let i = 0; i < 6; i++) { t.send(); t.run(2000); }
  assert.deepEqual(t.shown('big'), ['a']); assert.deepEqual(t.log.filter(x => x[1] === 'update').map(x => x[3]), [2, 3, 4, 5, 6]); assert.ok(!t.log.some(x => x[1] === 'hide')); t.run(1500); assert.deepEqual(t.log.at(-1), ['big', 'hide']);
});
test('큰 알림이 내려간 뒤 이어진 선물은 작은 알림으로 수를 알린다', () => { const t = stage(); t.send(); t.run(6000); t.send(); assert.deepEqual(t.log.at(-1), ['small', 'show', 'a', 2]); assert.deepEqual(t.shown('big'), ['a']); });
test('한꺼번에 온 여러 사람의 선물을 차례로 모두 보여준다', () => {
  const t = stage(), names = Array.from({ length: 12 }, (_, i) => 'p' + i); for (const name of names) t.send({ name }); t.send({ name: 'p5' });
  for (let i = 0; i < 60; i++) { t.send({ name: 'p0' }); t.run(1000); } // 한 사람이 계속 보내도 뒤가 막히지 않는다
  assert.deepEqual(t.shown('big'), names); assert.deepEqual(t.log.find(x => x[0] === 'big' && x[2] === 'p5'), ['big', 'show', 'p5', 2]);
  const big = t.log.filter(x => x[0] === 'big' && x[1] !== 'update').map(x => x[1]); assert.ok(big.every((x, i) => x === (i % 2 ? 'hide' : 'show')), '한 번에 하나씩');
});
test('구독과 팔로우는 작은 알림으로만 뜬다', () => { const t = stage(); for (const kind of ['member', 'follow']) t.a.other({ kind, platform: 'twitch', name: kind }); t.run(9000); assert.deepEqual(t.shown('small'), ['member', 'follow']); assert.deepEqual(t.shown('big'), []); });
test('DB: 원본을 모두 남기고, 단위나 플랫폼이 다르면 따로 더한다', () => {
  const d = new DB(null), t = 1e12; for (let i = 0; i < 20; i++) d.add(gift(t + i)); d.add(gift(t, { amount: '10 coins' })); d.add(gift(t, { amount: '3 Rose' })); d.add(gift(t, { platform: 'twitch', amount: '5 coins' })); d.add(gift(t, { amount: '선물' }));
  assert.deepEqual(d.giftSums().map(x => [x.platform, x.unit, x.sum, x.n]), [['tiktok', 'coins', 110, 21], ['tiktok', '', null, 1], ['tiktok', 'Rose', 3, 1], ['twitch', 'coins', 5, 1]]); assert.equal(d.stats(0).total.gifts, 24);
  d.newBroadcast(); assert.deepEqual(d.giftSums(), []);
});
test('같은 글이 줄 서 있으면 번역은 한 번만 부른다', async () => {
  let n = 0, left = 5, ok; const done = new Promise(r => ok = r), tr = new Translator({}, () => --left || ok()); tr.call = async () => { n++; await new Promise(r => setTimeout(r, 5)); return '번역'; };
  for (let i = 0; i < 5; i++) tr.push(gift(i, { text: 'Love from Jakarta' })); await done; assert.equal(n, 1);
});

test('서버: 원본마다 id를 돌려주고 모두 남기며, 알림음은 켜야 켜진다', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gift-')), port = 30000 + Math.floor(Math.random() * 9000), u = `http://127.0.0.1:${port}`; let srv;
  const stop = async () => { if (srv.exitCode === null && srv.signalCode === null) { srv.kill(); await once(srv, 'exit'); } };
  const start = async () => { srv = spawn(process.execPath, ['server/index.mjs'], { cwd: new URL('..', import.meta.url), env: { ...process.env, DEMO: '', TRANSLATOR: 'mock', PORT: port, CONFIG_LOCAL: path.join(dir, 'c.json'), DATA_DIR: path.join(dir, 'data') } }); for (let i = 0; i < 50; i++) { try { await fetch(u + '/health'); break; } catch { await new Promise(r => setTimeout(r, 100)); } } };
  t.after(async () => { await stop(); fs.rmSync(dir, { recursive: true, force: true }); });
  const get = p => fetch(u + p).then(r => r.json()), post = (p, b) => fetch(u + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }).then(r => r.json());
  await start(); assert.equal((await get('/health')).sound, false);
  const raw = { type: 'tiktok', chatname: 'putri', chatmessage: 'Love from Jakarta', hasDonation: '50 coins' }, ids = (await Promise.all(Array.from({ length: 10 }, () => post('/api/ingest', raw)))).map(r => r.id);
  ids.push((await post('/api/ingest', { ...raw, hasDonation: '3 Rose' })).id); assert.equal(new Set(ids.filter(Boolean)).size, 11);
  await post('/api/ingest', { type: 'twitch', chatname: 'lena', event: 'new_follower' });
  const check = async () => { const m = await get('/api/messages'); for (const id of ids) assert.equal(m.find(x => x.id === id)?.kind, 'gift'); assert.equal(m.find(x => x.name === 'lena').kind, 'follow'); assert.deepEqual((await get('/health')).gifts.map(x => [x.unit, x.sum, x.n]), [['coins', 500, 10], ['Rose', 3, 1]]); };
  await check(); assert.equal((await post('/api/config', { sound: true })).sound, true); assert.equal((await post('/api/config', { concept: 2 })).sound, true);
  await stop(); await start(); await check(); assert.equal((await get('/health')).sound, true, '다시 켜도 설정이 남는다');
});
