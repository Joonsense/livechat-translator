// 연결이 끊기면 화면 읽기로 잇기. 실제 화면은 찍지 않는다. 읽기 도구와 중계 서버는 가짜로 바꿔 끼운다.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawn } from 'node:child_process';
import { WebSocketServer } from 'ws';
import { startFallback } from '../server/fallback.mjs'; import { Cross } from '../server/cross.mjs'; import { cpuSeconds, startRegion } from '../server/region-tool.mjs';
import { NONAME } from '../server/region.mjs'; import { PLATFORMS } from '../server/normalize.mjs'; import { regionText, slots } from '../public/js/region.js'; import { PF } from '../public/js/ui.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
async function until(f, what, ms = 8000) { const end = Date.now() + ms; for (;;) { const v = await f(); if (v) return v; if (Date.now() > end) assert.fail(what); await sleep(30); } }
const fake = () => { const calls = []; return { calls, checks: 0, set(v) { calls.push(v); }, check() { this.checks++; } }; };

test('이어 읽기: 끊긴 지 20초가 넘어야 읽고, 다시 붙으면 바로 멈춘다', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] }); const region = fake(), f = startFallback({ region });
  f.set({ always: false, auto: true }); assert.deepEqual(region.calls, [false]); assert.equal(region.checks, 1, '권한은 미리 본다'); assert.equal(f.status, 'link');
  f.link('connecting'); f.link('connected'); t.mock.timers.tick(60000); assert.deepEqual(region.calls, [false]); assert.equal(f.status, 'ready');
  f.link('retrying'); t.mock.timers.tick(12000); f.link('connecting'); f.link('retrying'); t.mock.timers.tick(7999); assert.deepEqual(region.calls, [false]); assert.equal(f.status, 'lost');
  t.mock.timers.tick(1); assert.deepEqual(region.calls, [false, true], '다시 붙으려 애쓰는 동안에도 처음부터 이어 센다'); assert.equal(f.status, 'on');
  f.link('connecting'); assert.deepEqual(region.calls, [false, true]); f.link('connected'); assert.deepEqual(region.calls, [false, true, false]);
  f.link('retrying'); t.mock.timers.tick(19000); f.link('connected'); t.mock.timers.tick(60000); assert.deepEqual(region.calls, [false, true, false], '잠깐 끊긴 것은 넘어간다');
});
test('이어 읽기: 꺼 두면 끊겨도 읽지 않고, 늘 읽기는 연결과 상관없이 읽는다', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] }); const region = fake(), f = startFallback({ region });
  f.set({ always: false, auto: false }); f.link('retrying'); t.mock.timers.tick(60000); assert.deepEqual(region.calls, [false]); assert.equal(region.checks, 0);
  f.set({ always: false, auto: true }); assert.equal(region.calls.at(-1), true, '이미 오래 끊겼으면 켜자마자 읽는다');
  f.set({ always: true, auto: false }); f.link('connected'); assert.equal(region.calls.at(-1), true);
  f.link('off'); f.set({ always: false, auto: true }); t.mock.timers.tick(60000); assert.equal(region.calls.at(-1), false, '연결한 적이 없으면 끊긴 것이 아니다');
});

const chat = (name, text, o = {}) => ({ platform: 'youtube', kind: 'chat', name, text, ...o });
test('같은 채팅: 어느 쪽이 먼저 와도 한 번만 보인다', () => {
  for (const first of [false, true]) {
    const c = new Cross(); assert.equal(c.has(chat('Mike NYC', 'How do you eat kimchi every day?'), first, 0), false);
    assert.equal(c.has(chat('Mike NYC', 'How do you eat kimchl every day?'), !first, 1000), true, '한두 글자 잘못 읽은 것');
  }
  const pairs = [['mike', 'hello from texas 😀', NONAME, 'mike hello from texas'], ['민수', '오늘 방송 재밌어요', NONAME, '민수 오늘 방송 재밌어요'], ['mike', 'hello from texas', NONAME, 'hello from texas'], ['さくら', 'こんにちは', 'さくら', 'こんにちは']];
  for (const [n, t, sn, st] of pairs) { const c = new Cross(); c.has(chat(n, t), false, 0); assert.equal(c.has(chat(sn, st), true, 900), true, st); }
});
test('같은 채팅: 여러 줄로 나뉘어 읽힌 긴 글도 거른다', () => {
  const long = 'I have been watching your stream since last winter and it always makes my evening better', a = long.slice(0, 44), b = long.slice(44);
  const c = new Cross(); c.has(chat('mike', long), false, 0); assert.equal(c.has(chat(NONAME, 'mike ' + a), true, 1000), true); assert.equal(c.has(chat(NONAME, b), true, 1000), true);
  const d = new Cross(); assert.equal(d.has(chat(NONAME, 'mike ' + a), true, 0), false); assert.equal(d.has(chat(NONAME, b), true, 0), false); assert.equal(d.has(chat('mike', long), false, 5000), true);
});
test('다른 채팅은 지우지 않는다', () => {
  const see = (first, second, gap = 1000) => { const c = new Cross(); c.has(first, false, 0); return c.has(second, true, gap); };
  assert.equal(see(chat('mike', 'hello'), chat('sara', 'hello')), false, '다른 사람의 같은 말'); assert.equal(see(chat('mike', 'hello'), chat(NONAME, 'sara hello')), false);
  assert.equal(see(chat('mike', 'hello there'), chat('mike', 'good night all')), false); assert.equal(see(chat('mike', 'give me 100'), chat('mike', 'give me 200')), false, '숫자가 다르다');
  assert.equal(see(chat('mike', 'hello'), chat('mike', 'hello', { platform: 'tiktok' })), false, '다른 플랫폼'); assert.equal(see(chat('mike', 'hello'), chat('mike', 'hello', { platform: 'other' })), true, '플랫폼을 정하지 않은 구역');
  assert.equal(see(chat('mike', 'hello'), chat('mike', 'hello'), 20000), false, '끊긴 뒤에 새로 쓴 같은 말');
  const c = new Cross(); c.has(chat('mike', 'hello'), false, 0); assert.equal(c.has(chat('mike', 'hello'), true, 1000), true); assert.equal(c.has(chat('mike', 'hello'), true, 3000), false, '두 번 쓴 말은 두 번 보인다');
});
test('연결로 온 선물은 화면에서 먼저 읽었어도 남는다', () => {
  const c = new Cross(); c.has(chat('mike', 'sent Rose x5'), true, 0); assert.equal(c.has(chat('mike', 'sent Rose x5', { kind: 'gift' }), false, 1000), false);
});

test('CPU 시간은 분과 시간을 초로 바꿔 읽는다', () => { assert.equal(cpuSeconds('  0:01.50\n'), 1.5); assert.equal(cpuSeconds('2:03.25'), 123.25); assert.equal(cpuSeconds('1:00:00'), 3600); assert.equal(cpuSeconds(''), null); });
test('읽는 도구가 쓴 CPU를 직접 잰다', { skip: process.platform === 'win32' }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cpu-')), bin = path.join(dir, 'region'), file = path.join(dir, 'a.json'); fs.writeFileSync(file, '{}');
  fs.writeFileSync(bin, `#!${process.execPath}\nconsole.error('ready'); setInterval(() => { const end = Date.now() + 50; while (Date.now() < end); }, 100);`, { mode: 0o755 }); // 절반쯤 바쁜 가짜 도구
  const r = startRegion({ bin, custom: true, files: [file, path.join(dir, 'b.json')], onChat() {}, onState() {}, every: 1000 });
  try { assert.equal(r.cpu, null, '재기 전에는 숫자를 보이지 않는다'); r.set(true); const n = await until(() => r.cpu, 'CPU 재기', 15000); assert.ok(n > 10 && n < 100, `${n}%`); } finally { r.set(false); fs.rmSync(dir, { recursive: true, force: true }); }
});
test('설정: 할 일을 상태마다 알리고, 구역은 고른 것과 빈자리 하나만 보인다', () => {
  const s = (state, need = '') => ({ region: { on: false, state: 'off', picked: true }, screen: { fallback: true, state, need } });
  assert.match(regionText(s('ready'))[0], /끊기면/); assert.match(regionText(s('lost'))[0], /끊겼습니다/); assert.deepEqual([regionText(s('link'))[1], regionText(s('ready'))[1]], [true, false]);
  assert.match(regionText(s('ready', 'permission'))[0], /권한/); assert.match(regionText(s('ready', 'pick'))[0], /구역 고르기/);
  const a = n => Array.from({ length: 4 }, (_, i) => ({ picked: i < n })); assert.deepEqual([slots(a(0)), slots(a(2)), slots(a(4))], [[0], [0, 1, 2], [0, 1, 2, 3]]);
  assert.deepEqual(Object.keys(PF).sort(), [...PLATFORMS].sort(), '화면과 서버의 플랫폼 목록이 같다');
});

test('서버: 끊기면 구역마다 읽고, 정한 플랫폼으로 보여주고, 다시 붙으면 멈춘다', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fall-')), data = path.join(dir, 'data'), bin = path.join(dir, 'region'), runs = path.join(dir, 'runs'), port = 21000 + Math.floor(Math.random() * 19000), base = `http://127.0.0.1:${port}`;
  // 가짜 도구. 구역 파일에 적힌 줄을 읽은 척하고 계속 돈다. 켜질 때와 꺼질 때를 적어 둔다.
  fs.writeFileSync(bin, `#!${process.execPath}
const fs = require('fs'), [, , cmd, file] = process.argv, log = s => fs.appendFileSync(${JSON.stringify(runs)}, s + '\\n');
if (cmd === 'select') { fs.writeFileSync(file, '["mike: picked line"]'); process.exit(0); }
if (cmd === 'check') { log('check'); process.exit(0); }
log('start ' + require('path').basename(file)); process.on('SIGTERM', () => { log('stop ' + require('path').basename(file)); process.exit(0); });
console.error('ready'); for (const text of JSON.parse(fs.readFileSync(file, 'utf8'))) console.log(JSON.stringify({ text })); setInterval(() => {}, 1000);
`, { mode: 0o755 });
  fs.mkdirSync(data); fs.writeFileSync(path.join(data, 'region.json'), JSON.stringify(['mike: hello from texas', 'anna: brand new line'])); fs.writeFileSync(path.join(data, 'region-2.json'), JSON.stringify(['sara: good evening']));
  const log = () => fs.existsSync(runs) ? fs.readFileSync(runs, 'utf8').trim().split('\n') : [], started = () => log().filter(l => l.startsWith('start')).length, stopped = () => log().filter(l => l.startsWith('stop')).length;
  let relay, relayPort = 0; const up = async () => { relay = new WebSocketServer({ port: relayPort, host: '127.0.0.1' }); await new Promise(r => relay.on('listening', r)); relayPort = relay.address().port; }, down = () => { for (const c of relay.clients) c.terminate(); return new Promise(r => relay.close(r)); };
  await up(); relay.on('connection', ws => ws.send(JSON.stringify({ type: 'youtube', chatname: 'mike', chatmessage: 'hello from texas' })));
  const p = spawn(process.execPath, ['server/index.mjs'], { cwd: new URL('..', import.meta.url), stdio: 'ignore', env: { ...process.env, DEMO: '', TRANSLATOR: 'mock', PORT: port, CONFIG_LOCAL: path.join(dir, 'c.json'), DATA_DIR: data, REGION_BIN: bin, SSN_URL: `ws://127.0.0.1:${relayPort}`, FALLBACK_MS: '700' } });
  const get = u => fetch(base + u).then(r => r.json()), post = (u, b) => fetch(base + u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }).then(r => r.json());
  try {
    await until(() => get('/health').then(() => true, () => false), '서버 켜기');
    let s = await get('/health'); assert.equal(s.screen.fallback, false, '기본은 꺼짐'); assert.equal(s.screen.areas.length, 4); assert.deepEqual(s.screen.areas.map(a => a.platform), Array(4).fill('other'));
    s = await post('/api/config', { areas: ['youtube', 'tiktok', 'nope', 'x', 'kick'] }); assert.deepEqual(s.screen.areas.map(a => a.platform), ['youtube', 'tiktok', 'other', 'x'], '모르는 플랫폼은 받지 않고, 네 개까지다');
    s = await post('/api/config', { fallback: true, region: true }); assert.deepEqual([s.screen.fallback, s.region.on], [true, false], '둘 다 켜지지 않는다');
    await post('/api/config', { ssnSession: 'room' }); await until(async () => (await get('/api/messages')).length === 1, '연결로 온 채팅'); await sleep(900);
    assert.equal(started(), 0, '연결돼 있으면 읽지 않는다'); assert.equal((await get('/health')).screen.state, 'ready');
    await down(); await until(async () => (await get('/health')).ssn !== 'connected', '끊김'); assert.equal(started(), 0, '끊기자마자 읽지는 않는다');
    await until(async () => (await get('/api/messages')).length === 3, '끊긴 뒤 화면에서 읽은 채팅');
    const list = await get('/api/messages'); assert.deepEqual(list.map(m => [m.platform, m.name]).sort(), [['tiktok', 'sara'], ['youtube', 'anna'], ['youtube', 'mike']], '연결로 받은 mike 채팅은 다시 나오지 않는다');
    s = await get('/health'); assert.deepEqual([s.screen.state, s.region.state, started()], ['on', 'on', 2]); assert.equal(s.seen.tiktok, undefined, '화면에서 읽은 것은 연결된 것으로 보지 않는다');
    await up(); await until(async () => (await get('/health')).ssn === 'connected', '다시 연결', 20000); await until(() => stopped() === 2, '다시 붙으면 멈춘다'); s = await get('/health'); assert.deepEqual([s.region.on, s.screen.state], [false, 'ready']);
    assert.deepEqual(await post('/api/region/select', { slot: 2 }), { ok: true }); assert.equal((await get('/health')).screen.areas[2].picked, true); assert.equal(started(), 2, '고르기만 해서는 읽지 않는다');
    for (const slot of [4, -1, 'length', '__proto__']) assert.deepEqual([await post('/api/region/select', { slot }), await post('/api/region/remove', { slot })], [{ error: 'slot' }, { error: 'slot' }]);
    assert.deepEqual(await post('/api/region/remove', { slot: 2 }), { ok: true }); assert.equal(fs.existsSync(path.join(data, 'region-3.json')), false); assert.equal(fs.existsSync(path.join(data, 'region.json')), true);
    const saved = JSON.parse(fs.readFileSync(path.join(dir, 'c.json'), 'utf8')); assert.deepEqual([saved.fallback, saved.region, saved.areas], [true, false, ['youtube', 'tiktok', 'other', 'x']]);
  } finally { if (p.exitCode === null) { p.kill(); await new Promise(r => p.on('exit', r)); } await down().catch(() => {}); fs.rmSync(dir, { recursive: true, force: true }); }
});
