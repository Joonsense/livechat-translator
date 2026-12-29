import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawn } from 'node:child_process';
import { WebSocketServer } from 'ws';
import { parseChannel, cleanChannels, parseSession, seenText, verdict, lastChat } from '../public/js/connect.js';
const HEX = '0123456789abcdef0123456789abcdef', url = (p, v) => parseChannel(p, v).url, sleep = ms => new Promise(r => setTimeout(r, ms));
test('연결: 이름과 주소에서 채팅창 주소를 만든다', () => {
  for (const v of ['Mike_NYC', '@mike_nyc', 'https://www.twitch.tv/mike_nyc', 'twitch.tv/popout/mike_nyc/chat']) assert.equal(url('twitch', v), 'https://www.twitch.tv/popout/mike_nyc/chat');
  for (const v of [HEX, `https://chzzk.naver.com/live/${HEX}`, `chzzk.naver.com/${HEX}`]) assert.equal(url('chzzk', v), `https://chzzk.naver.com/live/${HEX}/chat`);
  for (const v of ['dQw4w9WgXcQ', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=3', 'https://youtu.be/dQw4w9WgXcQ', 'youtube.com/live/dQw4w9WgXcQ?si=x', 'https://studio.youtube.com/video/dQw4w9WgXcQ/livestreaming']) assert.equal(url('youtube', v), 'https://www.youtube.com/live_chat?is_popout=1&v=dQw4w9WgXcQ');
  for (const v of ['sample.live', '@sample.live', 'https://www.tiktok.com/@sample.live/live']) assert.equal(url('tiktok', v), 'https://www.tiktok.com/@sample.live/live');
});
test('연결: 틀린 값과 다른 사이트 주소는 받지 않는다', () => {
  const bad = [['twitch', 'a b'], ['twitch', '한글채널'], ['twitch', 'https://www.twitch.tv/videos/123456'], ['twitch', 'https://twitch.tv.evil.com/mike'], ['twitch', 'javascript:alert(1)//'], ['chzzk', '새벽감자'], ['youtube', 'SampleLive'], ['youtube', 'https://www.youtube.com/@sample/live'], ['tiktok', 'a"><img'], ['tiktok', 'https://www.twitch.tv/mike'], ['tiktok', 'x?y=1'], ['other', 'x']];
  for (const [p, v] of bad) { const r = parseChannel(p, v); assert.ok(r.error, `${p} ${v}`); assert.equal(r.url, undefined); }
  assert.deepEqual(parseChannel('twitch', '  '), { value: '' }); assert.equal(cleanChannels({ twitch: 'a b' }), null); assert.deepEqual(cleanChannels({ twitch: '', nope: 'x' }), { twitch: '' });
});
test('연결: 세션 ID는 주소로 붙여넣어도 꺼낸다', () => {
  assert.equal(parseSession(' abc-12_X '), 'abc-12_X'); assert.equal(parseSession('https://socialstream.ninja/dock.html?session=abc12&x=1'), 'abc12');
  assert.equal(parseSession('https://socialstream.ninja/'), ''); assert.equal(parseSession('a b'), '');
});
test('연결: 받은 시각과 상태를 말로 보여준다', () => {
  const now = new Date(2026, 11, 27, 15, 30).getTime(); assert.deepEqual(seenText(0), ['아직 없음', '']); assert.equal(seenText(now - 5000, now)[1], '방금'); assert.equal(seenText(now - 180e3, now)[1], '3분 전'); assert.match(seenText(now - 864e5, now)[0], /^12월 26일/);
  assert.match(verdict({ ssn: 'off' }), /세션 ID/); assert.match(verdict({ ssn: 'connected', since: 10, seen: { tiktok: 5 } }), /아직 받은 채팅이 없습니다/); assert.match(verdict({ ssn: 'connected', since: 10, seen: { tiktok: 11 } }), /들어오고/);
});
test('연결: 맨 위에 마지막 채팅 시각을 보이고, 오래 조용하면 채팅창을 확인하라고 한다', () => {
  const now = new Date(2026, 11, 27, 15, 30).getTime(), at = min => lastChat({ twitch: now - 99 * 60e3, tiktok: now - min * 60e3 }, now);
  assert.equal(at(0).quiet, false); assert.match(at(0).text, /마지막 채팅 방금$/); assert.match(at(4).text, /마지막 채팅 4분 전$/); assert.equal(at(4).quiet, false);
  assert.equal(at(5).quiet, true); assert.match(at(5).text, /5분 전, 채팅창이 열려 있나요\?$/); assert.deepEqual(lastChat({}, now), { text: '채팅창이 열려 있나요?', quiet: true });
});
test('연결: 채널은 로컬 설정에 남고, 중계로 온 채팅의 시각이 플랫폼마다 남는다', async () => {
  const relay = new WebSocketServer({ port: 0, host: '127.0.0.1' }); await new Promise(r => relay.on('listening', r)); let joined = '';
  relay.on('connection', (ws, req) => { joined = req.url; ws.send(JSON.stringify({ type: 'twitch', chatname: 'mike', chatmessage: 'hello' })); });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'conn-')), port = 21000 + Math.floor(Math.random() * 19000), base = `http://127.0.0.1:${port}`;
  const env = { ...process.env, DEMO: '', TRANSLATOR: 'mock', PORT: port, CONFIG_LOCAL: path.join(dir, 'c.json'), DATA_DIR: path.join(dir, 'data'), SSN_URL: `ws://127.0.0.1:${relay.address().port}` };
  const get = u => fetch(base + u).then(r => r.json()), post = b => fetch(base + '/api/config', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) });
  const start = async () => { const p = spawn('node', ['server/index.mjs'], { env, stdio: 'ignore' }); for (let i = 0; i < 80; i++) { try { await get('/health'); break; } catch { await sleep(50); } } return p; };
  const stop = p => new Promise(r => { p.on('exit', r); p.kill(); });
  let p = await start();
  try {
    assert.equal((await post({ channels: { twitch: 'https://www.twitch.tv/Mike_NYC' } })).status, 200); assert.equal((await post({ channels: { tiktok: '<b>' } })).status, 400); assert.equal((await post({ concept: 2 })).status, 200);
    assert.deepEqual(await get('/api/channels'), { twitch: 'mike_nyc' }); assert.deepEqual((await get('/health')).seen, {});
    const text = await (await post({ ssnSession: 'secret-1' })).text(); assert.ok(!text.includes('secret-1'), '세션 ID를 화면으로 돌려보내지 않는다');
    let s; for (let i = 0; i < 60 && !s?.seen.twitch; i++) { s = await get('/health'); await sleep(50); }
    assert.equal(joined, '/join/secret-1/4'); assert.equal(s.ssn, 'connected'); assert.ok(s.seen.twitch >= s.since); assert.equal(s.seen.tiktok, undefined);
    await stop(p); p = await start(); assert.deepEqual(await get('/api/channels'), { twitch: 'mike_nyc' }); assert.ok((await get('/health')).seen.twitch, '다시 켜도 마지막 시각이 남는다');
  } finally { await stop(p); for (const c of relay.clients) c.terminate(); relay.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});
