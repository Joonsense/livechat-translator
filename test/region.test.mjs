import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import vm from 'node:vm'; import { spawn } from 'node:child_process';
import { Tracker, toRows, similar, toChat, NONAME } from '../server/region.mjs';
import { regionText, reading } from '../public/js/region.js';
const sleep = ms => new Promise(r => setTimeout(r, ms));
// 줄들을 위에서부터 0.08 간격으로 놓은 화면 한 장
const shot = (lines, top = 0.05) => lines.map((text, i) => ({ text, x: 0.05, y: top + i * 0.08, w: 0.5, h: 0.05 }));
const play = (...frames) => { const t = new Tracker(); return frames.map(f => t.push(shot(f))); };
const A = 'mike: hello everyone', B = 'rizky: lagi makan apa', C = 'Анна: привет из Москвы', D = 'yuki: 今日は何を食べますか', E = '감자: 오늘 처음 왔어요', F = 'lena: where are you from', G = 'omar: مرحبا من السعودية';

test('구역: 처음 화면은 기준으로만 삼고, 그대로면 아무것도 내지 않는다', () => { assert.deepEqual(play([A, B], [A, B], [A, B]), [[], [], []]); });
test('구역: 아래에 붙은 줄만 새 줄이다', () => { assert.deepEqual(play([A], [A, B], [A, B, C, D]), [[], [B], [C, D]]); });
test('구역: 위로 밀려 올라간 줄을 다시 내지 않는다', () => { assert.deepEqual(play([A, B, C], [B, C, D], [C, D, E], [E, F, G]), [[], [D], [E], [F, G]]); });
test('구역: 한꺼번에 다 밀려나면 보이는 줄이 모두 새 줄이다', () => { assert.deepEqual(play([A, B], [E, F, G]), [[], [E, F, G]]); });
test('구역: 한두 글자를 다르게 읽어도 같은 줄이다', () => {
  assert.deepEqual(play([A, B, C], ['mike: hell0 everyone', 'rizky: lagi makan apa', 'Анна: привет из Mосквы'], ['rizky: Iagi makan apa', C, D]), [[], [], [D]]);
});
test('구역: 한 줄을 놓쳤다가 다시 읽어도 새 줄이 아니다', () => { assert.deepEqual(play([A, B, C], [A, C], [A, B, C], [B, C, D]), [[], [], [], [D]]); });
test('구역: 위로 거슬러 올려 본 지난 채팅은 새 줄이 아니다', () => {
  assert.deepEqual(play([C, D, E], [A, B, C], [C, D, E], [D, E, F]), [[], [], [], [F]]);
  assert.deepEqual(play([A, B, C], [B, C, D], [C, D, E], [A, B, C], [D, E, F]), [[], [D], [E], [], [F]]);
});
test('구역: 같은 글을 또 쓰면 새 줄이다', () => {
  assert.deepEqual(play([A, 'kim: ㅋㅋㅋ'], [A, 'kim: ㅋㅋㅋ', 'kim: ㅋㅋㅋ']), [[], ['kim: ㅋㅋㅋ']]);
  assert.deepEqual(play(['kim: ㅋㅋㅋ', B], [B, 'kim: ㅋㅋㅋ']), [[], ['kim: ㅋㅋㅋ']]);
});
test('구역: 흔한 짧은 글이 우연히 겹쳐도 새 줄을 놓치지 않는다', () => { assert.deepEqual(play(['ㅋㅋㅋ', A, B, C], [E, F, 'ㅋㅋㅋ', G]), [[], [E, F, 'ㅋㅋㅋ', G]]); });
test('구역: 숫자만 다른 글은 다른 줄이다', () => { assert.deepEqual(play([A, 'kim: 정답은 12'], [A, 'kim: 정답은 12', 'kim: 정답은 13']), [[], ['kim: 정답은 13']]); assert.ok(similar('정답은 12', '정답은 13') < 0.72); });
test('구역: 빈 화면이나 가려진 화면 뒤에도 옛 줄을 다시 내지 않는다', () => {
  assert.deepEqual(play([], [A, B], [], [A, B, C]), [[], [], [], [C]]);
  assert.deepEqual(play([A, B, C], ['파일 편집 보기', '문서 제목 없음'], [A, B, C], [B, C, D]).slice(2), [[], [D]]);
});
test('구역: 제자리에 붙은 제목과 입력칸은 채팅으로 내지 않는다', () => {
  const all = Array.from({ length: 14 }, (_, i) => `user${'abcdefghijklmn'[i]}: ${[A, B, C, D, E, F, G][i % 7].split(': ')[1]} ${'가나다라마바사아자차카타파하'[i].repeat(4)}`), t = new Tracker(), got = [];
  for (let i = 0; i + 4 <= all.length; i++) got.push(...t.push(shot(['실시간 채팅', ...all.slice(i, i + 4), '메시지 보내기'])));
  assert.deepEqual(got, all.slice(4));
});
test('구역: 끝에 걸려 잘린 줄은 다 보일 때까지 기다린다', () => {
  const t = new Tracker(), cut = { text: 'yuki: 今日は', x: 0.05, y: 0.96, w: 0.5, h: 0.04 };
  t.push(shot([A, B])); assert.deepEqual(t.push([...shot([A, B]), cut]), []); assert.deepEqual(t.push(shot([A, B, D])), [D]);
});
test('구역: 오래 흘러도 빠뜨리거나 겹쳐 내지 않는다', () => {
  const word = i => 'abcdefghijklmnopqrstuvwxyz'[i % 26] + 'bcdfghjklm'[Math.floor(i / 26) % 10], all = Array.from({ length: 400 }, (_, i) => `${word(i).repeat(3)}: ${word(i * 7 + 3).repeat(4)} ${word(i * 3 + 1).repeat(3)}`), t = new Tracker(), got = [];
  let end = 8; t.push(shot(all.slice(0, 8))); for (let k = 0; end < all.length; k++) { end = Math.min(all.length, end + k % 4); got.push(...t.push(shot(all.slice(end - 8, end)))); }
  assert.deepEqual(got, all.slice(8)); assert.ok(t.log.length <= 200);
});
test('구역: 같은 높이의 조각을 한 줄로 잇는다', () => {
  const p = (text, x, y) => ({ text, x, y, w: 0.2, h: 0.05 });
  assert.deepEqual(toRows([p('hello', 0.4, 0.105), p('다음 줄', 0.1, 0.2), p('mike:', 0.1, 0.1), p('...', 0.1, 0.4)]).map(r => r.text), ['mike: hello', '다음 줄']);
  assert.deepEqual(toRows([p('السعودية', 0.1, 0.1), p('مرحبا من', 0.5, 0.1)]).map(r => r.text), ['مرحبا من السعودية']);
});
test('구역: 줄에서 이름과 글을 나누고, 모르면 통째로 글로 둔다', () => {
  assert.deepEqual(toChat('mike: hello: world'), { type: 'region', chatname: 'mike', chatmessage: 'hello: world' });
  assert.deepEqual(toChat('오후 3:27 감자：안녕하세요'), { type: 'region', chatname: '감자', chatmessage: '안녕하세요' });
  for (const t of ['https://example.com/a', '지금 시간 12:30', 'what time is it now: later', '그냥 글']) assert.deepEqual(toChat(t), { type: 'region', chatname: NONAME, chatmessage: t });
  assert.equal(toChat('15:27'), null); assert.equal(toChat('  '), null);
});
test('구역: 비교 파일은 맥 도구가 그대로 읽을 수 있게 홀로 돈다', () => {
  const src = fs.readFileSync(new URL('../server/region.mjs', import.meta.url), 'utf8'); assert.doesNotMatch(src, /^import /m);
  const box = vm.createContext({}); vm.runInContext(src.replace(/^export /gm, '') + '\n;globalThis.region = { tracker: new Tracker(), toRows };', box); // region.swift 와 같은 방법
  box.region.tracker.push(shot([A])); assert.deepEqual([...box.region.tracker.push(shot([A, B]))], [B]);
});
test('구역: 상태를 할 일로 알려준다', () => {
  const s = (state, on = true) => ({ region: { on, state } });
  assert.match(regionText(s('permission'))[0], /시스템 설정.*화면 및 시스템 오디오 녹음/); assert.match(regionText(s('pick'))[0], /구역 고르기/); assert.match(regionText(s('build'))[0], /native\/build\.sh/); assert.match(regionText(s('off', false))[0], /꺼져/);
  assert.equal(reading(s('on')), true); assert.equal(reading(s('permission')), false); assert.equal(reading(undefined), false);
});

// 가짜 도구로 서버가 도구를 켜고 끄는 일을 확인한다. 진짜 화면은 찍지 않는다.
test('구역: 켰을 때만 도구가 돌고, 읽은 줄은 other 로 들어온다', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'region-')), port = 21000 + Math.floor(Math.random() * 19000), base = `http://127.0.0.1:${port}`, bin = path.join(dir, 'tool'), log = path.join(dir, 'log'), local = path.join(dir, 'c.json');
  fs.writeFileSync(bin, `#!${process.execPath}
const fs = require('fs'), [cmd, file] = process.argv.slice(2), dir = ${JSON.stringify(dir)}; fs.appendFileSync(${JSON.stringify(log)}, cmd + ' ' + process.pid + '\\n');
if (cmd === 'select') { fs.writeFileSync(file, '{}'); process.exit(0); }
if (fs.existsSync(dir + '/deny')) process.exit(3);
console.error('ready'); console.log('깨진 줄'); console.log(JSON.stringify({ text: 'mike: <b>hello</b>' })); console.log(JSON.stringify({ text: '이름 없는 줄' })); setInterval(() => {}, 1000);`, { mode: 0o755 });
  const env = { ...process.env, DEMO: '', TRANSLATOR: 'mock', PORT: port, CONFIG_LOCAL: local, DATA_DIR: path.join(dir, 'data'), REGION_BIN: bin };
  const get = u => fetch(base + u).then(r => r.json()), post = (u, b = {}) => fetch(base + u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }).then(r => r.json());
  const until = async f => { let s; for (let i = 0; i < 100; i++) { s = await get('/health'); if (f(s)) return s; await sleep(50); } assert.fail('상태가 바뀌지 않음 ' + JSON.stringify(s.region)); };
  const runs = () => fs.existsSync(log) ? fs.readFileSync(log, 'utf8').trim().split('\n').map(l => l.split(' ')) : [], alive = pid => { try { process.kill(+pid, 0); return true; } catch { return false; } };
  const gone = async pid => { for (let i = 0; i < 60 && alive(pid); i++) await sleep(50); return !alive(pid); };
  const p = spawn(process.execPath, ['server/index.mjs'], { env, stdio: 'ignore' });
  try {
    for (let i = 0; i < 80; i++) { try { await get('/health'); break; } catch { await sleep(50); } }
    assert.deepEqual((await get('/health')).region, { on: false, state: 'off', picked: false, picking: false }); assert.deepEqual(runs(), []);
    await post('/api/config', { concept: 2 }); assert.deepEqual(runs(), [], '다른 설정을 바꿔도 켜지지 않는다');
    assert.equal((await post('/api/config', { region: true })).region.state, 'pick'); assert.deepEqual(runs(), [], '구역이 없으면 읽지 않는다');
    assert.deepEqual(await post('/api/region/select'), { ok: true }); await until(s => s.region.state === 'on');
    let ms; for (let i = 0; i < 40; i++) { ms = await get('/api/messages'); if (ms.length > 1) break; await sleep(50); }
    assert.deepEqual(ms.map(m => [m.platform, m.name, m.text]), [['other', 'mike', 'hello'], ['other', NONAME, '이름 없는 줄']]); assert.deepEqual((await get('/health')).seen, {}, '채팅 연결 확인과 섞지 않는다');
    assert.equal(JSON.parse(fs.readFileSync(local, 'utf8')).region, true);
    const [, pid] = runs().at(-1); assert.equal((await post('/api/config', { region: false })).region.state, 'off'); assert.ok(await gone(pid), '끄면 도구도 끝난다');
    fs.writeFileSync(path.join(dir, 'deny'), ''); await post('/api/config', { region: true }); await until(s => s.region.state === 'permission'); const n = runs().length; await sleep(300); assert.equal(runs().length, n, '권한이 없으면 되풀이해 실행하지 않는다');
  } finally { const [, pid] = runs().at(-1) || []; await new Promise(r => { p.on('exit', r); p.kill(); }); if (pid && alive(pid)) process.kill(+pid); fs.rmSync(dir, { recursive: true, force: true }); }
});
