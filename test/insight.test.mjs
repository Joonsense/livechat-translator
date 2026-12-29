import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawn, execFileSync } from 'node:child_process';
import { DB } from '../server/db.mjs'; import { cpuSeconds } from '../server/region-tool.mjs'; import { insight, compare, viewer, gap } from '../server/insight.mjs';

const MIN = 60e3, DAY = 864e5, D0 = new Date(2026, 11, 1, 20, 0).getTime(); let seq = 0;
// 방송 하나를 넣는다. rows: [분, 이름, 언어, 주제, 글, 종류, 선물]
function cast(d, at, rows) {
  const b = d.newBroadcast(at), ids = [];
  for (const [min, name, lang, topic, text = 'x', kind = 'chat', amount = ''] of [...rows].sort((x, y) => x[0] - y[0])) { const id = `i${++seq}`, ts = at + min * MIN; d.ins.run(id, b, ts, 'tiktok', name, lang, kind, text, text, amount, amount ? parseFloat(amount) : null, amount ? 'coins' : '', topic); d.touch.run(ts, b); ids.push(id); }
  return { b, ids };
}
const many = (n, f) => Array.from({ length: n }, (_, i) => f(i)), hint = (d, k) => insight(d).hints.find(h => h.key === k);

test('힌트: 기록이 없거나 방송이 3번이 안 되면 전부 이르다고 쓴다', () => {
  const d = new DB(null); assert.deepEqual(insight(d).hints.map(h => h.status), Array(5).fill('early'));
  for (let i = 0; i < 2; i++) cast(d, D0 + i * DAY, [...many(200, j => [j / 3, 'u' + j % 9, 'id', 'eat', 'makan apa?']), [30, 'g', 'id', '', '', 'gift', '5 coins']]);
  const r = insight(d); assert.equal(r.broadcasts, 2); assert.equal(r.hints.length, 5);
  for (const h of r.hints) { assert.equal(h.status, 'early', h.key); assert.match(h.text, /아직 판단하기 이릅니다/); assert.match(h.basis, /방송 2번/); }
});
test('힌트: 해당 채팅은 19개면 이르고 20개면 판단한다', () => {
  for (const [n, want] of [[19, 'early'], [20, 'ok']]) { const d = new DB(null); for (let i = 0; i < 3; i++) cast(d, D0 + i * DAY, many(i ? 7 : n - 14, j => [j, 'u' + j, 'id', 'eat', 'makan apa?'])); assert.equal(hint(d, 'missed').status, want); assert.equal(hint(d, 'back').status, want); }
});
test('힌트: 시간대는 채팅 수가 아니라 방송한 시간으로 나눠 견준다', () => {
  const d = new DB(null); // 20시대는 매번 방송해 채팅이 더 많지만, 1시간당은 22시대가 많다
  for (let i = 0; i < 6; i++) cast(d, D0 + i * DAY, many(60, j => [j * .99, 'a' + j % 5, 'en', 'other']));
  for (let i = 0; i < 3; i++) cast(d, D0 + (10 + i) * DAY + 120 * MIN, many(100, j => [j * .59, 'a' + j % 5, 'en', 'other']));
  const h = hint(d, 'time'); assert.equal(h.status, 'ok'); assert.equal(h.data.hour, 22); assert.equal(h.data.broadcasts, 3); assert.equal(h.data.chats, 300); assert.match(h.text, /오후 10시대/); assert.match(h.basis, /300개/);
  const one = new DB(null); for (let i = 0; i < 3; i++) cast(one, D0 + i * DAY, many(50, j => [j, 'a', 'en', 'other'])); assert.equal(hint(one, 'time').status, 'flat', '견줄 시간대가 없으면 최고라고 하지 않는다');
});
test('힌트: 언어는 비율로 견주고, 우연과 구별되지 않으면 달라졌다고 하지 않는다', () => {
  const mix = (id, ru) => [...many(id, j => [j * .3, 'i' + j % 6, 'id', 'other']), ...many(ru, j => [j * .3, 'r' + j % 6, 'ru', 'other'])];
  const d = new DB(null); cast(d, D0, mix(50, 50)); cast(d, D0 + DAY, mix(30, 70)); cast(d, D0 + 2 * DAY, mix(140, 60)); cast(d, D0 + 3 * DAY, mix(0, 5)); // 마지막은 막 시작한 방송
  const h = hint(d, 'lang'); assert.equal(h.status, 'ok'); assert.equal(h.data.up.lang, 'id'); assert.equal(h.data.down.lang, 'ru'); assert.deepEqual([h.data.up.before, h.data.up.after], [30, 140]); assert.match(h.basis, /30%에서 70%/); assert.match(h.basis, /12월 2일과 12월 3일/);
  const e = new DB(null); for (const [i, x] of [[50, 50], [48, 52], [106, 94]].entries()) cast(e, D0 + i * DAY, mix(...x)); assert.equal(hint(e, 'lang').status, 'flat');
  assert.ok(gap(70, 100, 30, 100) > 2.6); assert.equal(gap(0, 0, 1, 2), 0);
});
test('힌트: 지나간 질문은 고른 답변이 없는 외국어 질문만 센다', () => {
  const d = new DB(null), all = []; for (let i = 0; i < 3; i++) all.push(cast(d, D0 + i * DAY, [...many(10, j => [j, 'u' + j, 'id', 'eat', 'makan apa?']), ...many(20, j => [j, 'k' + j, 'ko', 'from', '어디 살아요?']), ...many(15, j => [j, 'p' + j, 'en', 'private', 'how old are you?']), ...many(9, j => [j, 'n' + j, 'en', 'music', 'nice song'])]));
  const eat = d.all("SELECT id, b FROM messages WHERE topic='eat'").slice(0, 4); for (const m of [...eat, eat[0]]) d.run('INSERT INTO used(m,b,ts,ko) VALUES(?,?,?,?)', m.id, m.b, D0, 'x');
  const h = hint(d, 'missed'); assert.deepEqual(h.data, { topic: 'eat', questions: 30, missed: 26 }); assert.match(h.basis, /30개 가운데 26개/); assert.match(h.basis, /말로만 답한/);
});
test('힌트: 선물 직전 5분은 겹쳐도 한 번만 세고, 평소에도 많은 이야기는 고르지 않는다', () => {
  const day = (near, far) => [...many(10, j => [10 + j * .4, 'a', 'id', near]), ...many(30, j => [20 + j, 'a', 'id', far]), [15, 'g', 'id', '', '', 'gift', '5 coins'], [15.5, 'g', 'id', '', '', 'gift', '5 coins']];
  const d = new DB(null), e = new DB(null); for (let i = 0; i < 3; i++) { cast(d, D0 + i * DAY, day('music', 'eat')); cast(e, D0 + i * DAY, day('eat', 'eat')); }
  const h = hint(d, 'gift'); assert.equal(h.status, 'ok'); assert.deepEqual(h.data, { topic: 'music', near: 30, nearAll: 30, far: 0, farAll: 90, times: 3 }); assert.equal(hint(e, 'gift').status, 'flat');
});
test('힌트: 다시 온 비율에서 마지막 방송에 처음 온 사람은 뺀다', () => {
  const d = new DB(null), who = (p, n) => many(n, j => [j, p + j, 'id', 'other']);
  cast(d, D0, who('a', 8)); cast(d, D0 + DAY, who('a', 6)); cast(d, D0 + 2 * DAY, [...who('a', 4), ...who('new', 9)]);
  const h = hint(d, 'back'); assert.equal(h.status, 'ok'); assert.deepEqual([h.data.people, h.data.back], [8, 6]); assert.match(h.basis, /75%/);
});
test('힌트: 원인처럼 읽히는 말을 쓰지 않는다', async () => {
  const { seedHistory } = await import('../server/demo.mjs'); const d = new DB(null); seedHistory(d); const r = insight(d); assert.ok(r.hints.some(h => h.status === 'ok'));
  for (const h of r.hints) { assert.doesNotMatch(h.text + h.basis, /때문|덕분|효과|하면 .*(늘|많아)|NaN|undefined/); assert.match(h.basis, /\d/); }
});
test('비교와 시청자: 숫자가 맞고, 없는 것은 null 이다', () => {
  const d = new DB(null), x = cast(d, D0, [[0, 'a', 'id', 'eat', '<b>hi</b>'], [20, 'b', 'en', 'other']]), y = cast(d, D0 + DAY, [[0, 'a', 'id', 'eat', 'halo'], [1, 'a', 'id', '', '', 'gift', '5 coins'], [1.05, 'a', 'id', '', '', 'gift', '5 coins'], [9, 'a', 'id', '', '', 'gift', '5 coins']]);
  const c = compare(d, x.b, y.b); assert.deepEqual([c.a.chats, c.a.people, c.a.back, c.b.chats, c.b.back, c.b.gifts[0].sum], [2, 2, 0, 1, 1, 15]); assert.equal(c.a.per10, 1); assert.equal(c.b.per10, null); assert.equal(compare(d, x.b, 99), null);
  const v = viewer(d, 'tiktok', 'a'); assert.deepEqual([v.visits, v.chats, v.gifts, v.lang], [2, 2, 3, 'id']); assert.deepEqual(v.said.map(m => m.text), ['halo', '<b>hi</b>']); assert.deepEqual(v.given.map(g => g.n), [1, 2]); assert.equal(v.sums[0].sum, 15);
  assert.equal(viewer(d, 'twitch', 'a'), null, '플랫폼이 다르면 다른 사람이다');
});
test('채팅 5만 개여도 통계 화면에 필요한 것이 1초 안에 온다', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'insight-')), d = new DB(path.join(dir, 'data')), T = ['eat', 'from', 'how', 'greet', 'other', 'music'], L = ['id', 'en', 'ru', 'ar', 'ko', 'ja'];
  d.db.exec('BEGIN'); for (let b = 0; b < 50; b++) cast(d, D0 - (60 - b) * DAY, many(1000, i => { const u = (i * 7 + b * 13) % 900, g = i % 20 === 0; return [i * .12, 'u' + u, L[u % 6], g ? '' : T[(i >> 3) % 6], 'lagi makan apa?', g ? 'gift' : 'chat', g ? '5 coins' : '']; })); d.db.exec('COMMIT'); d.db.close();
  const port = 21000 + Math.floor(Math.random() * 19000), base = `http://127.0.0.1:${port}`, p = spawn('node', ['server/index.mjs'], { env: { ...process.env, DEMO: '', TRANSLATOR: 'mock', PORT: port, CONFIG_LOCAL: path.join(dir, 'c.json'), DATA_DIR: path.join(dir, 'data') }, stdio: 'ignore' }), get = u => fetch(base + u).then(r => r.json());
  try {
    for (let i = 0; i < 100; i++) { try { await get('/health'); break; } catch { await new Promise(r => setTimeout(r, 50)); } }
    // 컴퓨터가 다른 일로 바쁘면 차례를 기다린 시간까지 재진다. 1초를 넘기면 서버가 실제로 쓴 CPU 시간이 1초 안인지 본다. 그래도 5초는 넘지 않아야 한다.
    const used = () => { try { return cpuSeconds(execFileSync('ps', ['-o', 'time=', '-p', String(p.pid)], { encoding: 'utf8' })) * 1000 || NaN; } catch { return NaN; } };
    const time = async (what, us) => {
      const c0 = used(), t0 = performance.now(), r = await Promise.all(us.map(get)), ms = Math.round(performance.now() - t0), cpu = Math.round(used() - c0), says = `${what} ${ms}ms, 서버 CPU ${cpu}ms`;
      t.diagnostic(says); assert.ok(ms < 1000 || (cpu < 1000 && ms < 5000), says); return r;
    };
    const [s, bs, r] = await time('전체 통계', ['/api/stats?b=0', '/api/broadcasts', '/api/insight', '/api/compare?b=49&to=50']); assert.equal(s.total.chats + s.total.gifts, 50000); assert.equal(bs.filter(b => b.chats).length, 50); assert.equal(r.chats, 47500);
    await time('방송 하나', ['/api/stats?b=50', '/api/broadcasts', '/api/insight', '/api/compare?b=49&to=50']); const [v] = await time('시청자', ['/api/viewer?platform=tiktok&name=u7']); assert.ok(v.said.length); assert.equal((await fetch(base + '/api/viewer?platform=tiktok&name=nobody')).status, 404);
  } finally { await new Promise(r => { p.on('exit', r); p.kill(); }); fs.rmSync(dir, { recursive: true, force: true }); }
});
