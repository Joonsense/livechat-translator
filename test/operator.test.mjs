// 운영자 접속. 진짜 서버를 띄우고, 권한을 넘는 요청이 실제로 거절되는지 확인한다.
import test from 'node:test'; import assert from 'node:assert/strict';
import fs from 'node:fs'; import http from 'node:http'; import net from 'node:net'; import os from 'node:os'; import path from 'node:path'; import { spawn } from 'node:child_process'; import { once } from 'node:events';
import { lanAddresses, newToken, validToken, seenByOperator } from '../server/operator.mjs';
import { accessText } from '../public/js/access.js';

const sleep = ms => new Promise(r => setTimeout(r, ms)), CWD = new URL('..', import.meta.url);
const until = async (f, what) => { for (let i = 0; i < 400; i++) { const r = await f(); if (r) return r; await sleep(20); } assert.fail('기다려도 끝나지 않음 ' + what); };
// Host와 Origin을 마음대로 적어 보내려고 fetch 대신 http를 쓴다.
const ask = (base, u, { method = 'GET', headers = {}, body } = {}) => new Promise((ok, no) => {
  const r = http.request(base + u, { method, agent: false, headers: { ...(body !== undefined && { 'content-type': 'application/json' }), ...headers } }, res => { let t = ''; res.setEncoding('utf8'); res.on('data', d => t += d); res.on('end', () => ok({ code: res.statusCode, headers: res.headers, text: t, get json() { return JSON.parse(t); } })); res.on('error', no); });
  r.on('error', no); r.end(body === undefined ? undefined : JSON.stringify(body));
});
const refused = base => ask(base, '/').then(() => false, e => e.code === 'ECONNREFUSED');
async function app(t, env = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'op-')), port = 21000 + Math.floor(Math.random() * 18000) , a = { dir, port, local: `http://127.0.0.1:${port}`, op: `http://127.0.0.1:${port + 1}`, conf: path.join(dir, 'c.json') };
  a.get = u => ask(a.local, u); a.post = (u, body = {}) => ask(a.local, u, { method: 'POST', body });
  a.start = async () => { a.p = spawn(process.execPath, ['server/index.mjs'], { cwd: CWD, env: { ...process.env, DEMO: '', TRANSLATOR: 'mock', PORT: port, CONFIG_LOCAL: a.conf, DATA_DIR: path.join(dir, 'data'), OPERATOR_HOST: '127.0.0.1', OPERATOR_PORT: port + 1, ...env }, stdio: 'ignore' }); await until(() => a.get('/health').then(r => r.code === 200, () => false), '서버 켜기'); };
  a.stop = async () => { if (a.p.exitCode === null && a.p.signalCode === null) { a.p.kill(); await once(a.p, 'exit'); } };
  a.on = async () => { const r = await a.post('/api/config', { operator: true }); assert.equal(r.json.operator.state, 'open'); const { link } = (await a.get('/api/operator')).json, res = await ask('', link); assert.equal(res.code, 200); return { link, res, cookie: res.headers['set-cookie'][0].split(';')[0] }; };
  a.chat = async (text, o = {}) => (await a.post('/api/ingest', { type: 'tiktok', chatname: 'mike', chatmessage: text, ...o })).json.id;
  t.after(async () => { await a.stop(); fs.rmSync(dir, { recursive: true, force: true }); }); await a.start(); return a;
}
// 이벤트를 계속 받는다
function watch(t, base, headers = {}) {
  const w = { got: [], ended: false }, r = http.get(base + '/api/events', { agent: false, headers }, res => { let b = ''; res.setEncoding('utf8'); res.on('data', d => { b += d; const all = b.split('\n\n'); b = all.pop(); for (const e of all) { const [, ev, data] = e.match(/^event: (.*)\ndata: (.*)$/s); w.got.push([ev, JSON.parse(data)]); } }); res.on('close', () => w.ended = true); res.on('error', () => {}); });
  r.on('error', () => w.ended = true); t.after(() => r.destroy()); return w;
}

test('운영자: 처음에는 꺼져 있고 이 컴퓨터에만 열린다', async t => {
  const a = await app(t); assert.deepEqual((await a.get('/health')).json.operator, { on: false, state: 'off', viewers: 0 }); assert.deepEqual((await a.get('/api/operator')).json, { on: false, link: '' });
  assert.ok(await refused(a.op)); for (const ip of lanAddresses()) assert.ok(await refused(`http://${ip}:${a.port}`), '와이파이 주소로 열려 있지 않다');
});

test('운영자: 링크로 들어오면 쿠키로 바뀌고 주소에서 토큰이 지워진다', async t => {
  const a = await app(t), { link, res, cookie } = await a.on(), token = new URL(link).searchParams.get('token');
  assert.ok(Buffer.from(token, 'base64url').length >= 32); const set = res.headers['set-cookie'][0]; assert.match(set, /; HttpOnly/); assert.match(set, /; SameSite=Strict/);
  assert.ok(!set.includes(token) && !res.text.includes(token)); assert.match(res.text, /http-equiv="refresh" content="0;url=\/"/); assert.equal(res.headers['referrer-policy'], 'no-referrer');
  assert.match((await ask(a.op, '/', { headers: { cookie } })).text, /operator\.js/);
  for (const headers of [{}, { cookie: 'op=' }, { cookie: 'op=' + token }, { cookie: cookie.slice(0, -1) }]) for (const u of ['/', '/api/messages', '/api/events', '/health', '/js/operator.js']) assert.equal((await ask(a.op, u, { headers })).code, 401, u);
  for (const x of ['/join', '/join?token=', '/join?token=' + newToken()]) { const r = await ask(a.op, x); assert.equal(r.code, 401); assert.equal(r.headers['set-cookie'], undefined); }
  assert.ok(!(await a.get('/health')).text.includes(token), '상태에 토큰을 싣지 않는다'); assert.equal(fs.statSync(a.conf).mode & 0o777, 0o600);
});

test('운영자: 보기와 표시 말고는 모두 거절되고 아무것도 바뀌지 않는다', async t => {
  const a = await app(t), id = await a.chat('hello'); await a.post('/api/profile', { name: '비밀이름', faq: '비밀답' }); await a.post('/api/config', { ssnSession: '', concept: 1 });
  const { cookie } = await a.on(), before = [await a.get('/api/profile'), await a.get('/api/channels'), await a.get('/api/broadcasts')].map(r => r.text), conf = fs.readFileSync(a.conf, 'utf8');
  const posts = { '/api/ingest': { type: 'tiktok', chatname: 'x', chatmessage: '끼워 넣기' }, '/api/config': { concept: 3, ssnSession: 'stolen', operator: false }, '/api/profile': { name: 'x' }, '/api/wipe': { confirm: '삭제' }, '/api/broadcast': {}, '/api/suggest': { id }, '/api/used': { id, text: 'x' }, '/api/translate': { id }, '/api/try': { text: 'hi' }, '/api/bench': {}, '/api/region/select': {}, '/api/operator': {}, '/api/messages': {}, '/api/events': {} };
  for (const [u, body] of Object.entries(posts)) { const r = await ask(a.op, u, { method: 'POST', body, headers: { cookie, origin: a.op } }); assert.equal(r.code, 403, u); assert.equal(r.json.error, 'operator'); }
  for (const u of ['/health', '/api/profile', '/api/stats', '/api/broadcasts', '/api/insight', '/api/compare?b=1&to=1', '/api/viewer?platform=tiktok&name=mike', '/api/channels', '/api/models', '/api/operator', '/api/export.csv', '/api/config', '/api/mark', '/index.html', '/js/app.js', '/js/settings.js', '/%2e%2e/config.local.json', '/css/..%2f..%2fconfig.json', '//api/profile']) { const r = await ask(a.op, u, { headers: { cookie } }); assert.ok([403, 404].includes(r.code), `${u} ${r.code}`); assert.ok(!/비밀|hello/.test(r.text), u); }
  for (const method of ['PUT', 'DELETE', 'PATCH', 'OPTIONS']) assert.equal((await ask(a.op, '/api/messages', { method, headers: { cookie } })).code, 403, method);
  assert.deepEqual([await a.get('/api/profile'), await a.get('/api/channels'), await a.get('/api/broadcasts')].map(r => r.text), before); assert.equal(fs.readFileSync(a.conf, 'utf8'), conf);
  assert.deepEqual((await a.get('/api/messages')).json.map(m => m.text), ['hello']); assert.equal((await a.get('/health')).json.hasSession, false);
});

test('운영자: 채팅은 보이지만 준비된 답변과 내 정보는 보내지 않는다', async t => {
  const a = await app(t); await a.post('/api/profile', { name: '비밀이름' }); const { cookie } = await a.on(), w = watch(t, a.op, { cookie }); await until(() => w.got.length, '연결');
  await until(async () => (await a.get('/health')).json.operator.viewers === 1, '접속 수');
  await a.chat('where are you from bro?'); await until(() => w.got.some(([e, m]) => e === 'patch' && m.ko), '번역');
  const [m] = (await ask(a.op, '/api/messages', { headers: { cookie } })).json; assert.equal(m.text, 'where are you from bro?'); assert.equal(m.replies, undefined); assert.ok((await a.get('/api/messages')).json[0].replies.length);
  for (const [e, d] of w.got) { assert.ok(['message', 'patch', 'state', 'reset'].includes(e)); assert.equal(d.replies, undefined); if (e === 'state') assert.deepEqual(Object.keys(d), ['concept', 'lang', 'live']); } assert.ok(!JSON.stringify(w.got).includes('비밀이름'));
  assert.equal(seenByOperator({ id: 1, replies: [1], avatar: 'x', back: true }).replies, undefined);
});

test('운영자: 이 채팅 읽어줘는 스트리머 화면에 전해지고 거둘 수 있다', async t => {
  const a = await app(t), id = await a.chat('hello'), { cookie } = await a.on(), w = watch(t, a.local); await until(() => w.got.length, '연결');
  const mark = (body, headers = {}) => ask(a.op, '/api/mark', { method: 'POST', body, headers: { cookie, ...headers } }), wanted = async () => (await a.get('/api/messages')).json.find(m => m.id === id).wanted;
  assert.equal((await mark({ id: 'nope' })).code, 404); assert.equal((await mark({})).code, 404); assert.equal((await mark(null)).code, 404);
  assert.equal((await mark({ id }, { cookie: '' })).code, 401); assert.equal((await mark({ id }, { origin: 'http://evil.example' })).code, 403); assert.equal((await mark({ id }, { origin: 'null' })).code, 403); assert.equal((await mark({ id }, { 'content-type': 'text/plain' })).code, 403); assert.equal(await wanted(), undefined);
  assert.equal((await mark({ id }, { origin: a.op })).code, 200); const at = await wanted(); assert.ok(at > 0); await until(() => w.got.some(([e, m]) => e === 'patch' && m.id === id && m.wanted === at), '표시 전달');
  await mark({ id }); assert.equal(await wanted(), at, '두 번 눌러도 한 번만 띄운다'); await mark({ id, on: false }); assert.equal(await wanted(), undefined);
  const g = { chatname: 'putri', chatmessage: '', hasDonation: '5 coins' }, first = await a.chat('', g), next = await a.chat('', { ...g, id: 2 }); if (next) { await mark({ id: next }); assert.ok((await a.get('/api/messages')).json.find(m => m.id === first).wanted, '연속 선물은 첫 줄에 표시한다'); }
});

test('운영자: 끄면 옛 링크와 쿠키, 보던 화면이 바로 끊긴다', async t => {
  const a = await app(t), old = await a.on(), w = watch(t, a.op, { cookie: old.cookie }); await until(() => w.got.length, '연결');
  const r = await a.post('/api/config', { operator: false }); assert.deepEqual(r.json.operator, { on: false, state: 'off', viewers: 0 }); await until(() => w.ended, '화면 끊기'); assert.ok(await refused(a.op)); assert.equal(JSON.parse(fs.readFileSync(a.conf, 'utf8')).operator, '');
  const now = await a.on(); assert.notEqual(now.link, old.link); assert.equal((await ask('', old.link)).code, 401); assert.equal((await ask(a.op, '/api/messages', { headers: { cookie: old.cookie } })).code, 401); assert.equal((await ask(a.op, '/api/messages', { headers: { cookie: now.cookie } })).code, 200);
  await a.post('/api/config', { concept: 2 }); assert.equal((await a.get('/api/operator')).json.link, now.link, '다른 설정을 바꿔도 링크는 그대로');
  await a.stop(); await a.start(); await until(async () => (await a.get('/health')).json.operator.state === 'open', '다시 열기'); assert.equal((await ask(a.op, '/api/messages', { headers: { cookie: now.cookie } })).code, 200, '프로그램을 다시 켜도 이어서 본다');
});

test('운영자: 주소 이름과 보낸 곳이 다르면 양쪽 모두 거절한다', async t => {
  const a = await app(t), { cookie, link } = await a.on();
  for (const host of ['evil.example', `localhost:${a.port + 1}`, `127.0.0.1:${a.port}`, '127.0.0.1']) { assert.equal((await ask(a.op, '/api/messages', { headers: { cookie, host } })).code, 403, host); assert.equal((await ask(a.op, link.slice(a.op.length), { headers: { host } })).code, 403, host); }
  assert.equal((await ask(a.local, '/health', { headers: { host: 'evil.example' } })).code, 403); assert.equal((await ask(a.local, '/health', { headers: { host: `192.168.0.2:${a.port}` } })).code, 403);
  assert.equal((await ask(a.local, '/api/config', { method: 'POST', body: { operator: false }, headers: { origin: a.op } })).code, 403, '운영자 화면에서 스트리머 쪽으로 보내지 못한다'); assert.equal((await a.get('/health')).json.operator.on, true);
});

test('운영자: 자리가 차 있으면 다시 시도하고 스트리머 화면은 그대로 돈다', async t => {
  const a = await app(t), block = net.createServer(); block.listen(a.port + 1, '127.0.0.1'); await once(block, 'listening');
  const r = await a.post('/api/config', { operator: true }); assert.equal(r.json.operator.state, 'retrying'); assert.equal((await a.get('/api/operator')).json.link, '');
  await new Promise(r => block.close(r)); await until(async () => (await a.get('/health')).json.operator.state === 'open', '다시 시도');
});

test('운영자: 켜면 실제 와이파이 주소로 열린다', { skip: !lanAddresses().length && '연결된 와이파이나 유선이 없음' }, async t => {
  const a = await app(t, { OPERATOR_HOST: '', OPERATOR_PORT: '' }), { link, cookie } = await a.on(), { hostname, origin, port } = new URL(link);
  assert.ok(lanAddresses().includes(hostname)); assert.equal(+port, a.port); assert.equal((await ask(origin, '/api/messages', { headers: { cookie } })).code, 200); assert.equal((await ask(origin, '/api/profile', { headers: { cookie } })).code, 403);
  assert.equal((await ask(origin, '/api/profile', { headers: { cookie, host: `127.0.0.1:${port}` } })).code, 403, '주소 이름을 속여도 스트리머 권한이 생기지 않는다'); await a.post('/api/config', { operator: false }); assert.ok(await refused(origin));
});

test('운영자: 와이파이와 유선의 사설 주소만 쓴다', () => {
  const v4 = (address, internal = false) => [{ family: 'IPv4', address, internal }];
  assert.deepEqual(lanAddresses({ lo0: v4('127.0.0.1', true), utun3: v4('10.8.0.2'), bridge100: v4('192.168.64.1'), en5: v4('169.254.1.1'), en1: v4('203.0.113.9'), en0: [{ family: 'IPv6', address: 'fe80::1' }, ...v4('192.168.0.8')] }), ['192.168.0.8']);
  for (const x of ['', 'short', null, true, 'a'.repeat(42), 'a b'.repeat(20)]) assert.equal(validToken(x), false); assert.ok(validToken(newToken())); assert.notEqual(newToken(), newToken());
  assert.match(accessText({ on: false })[0], /꺼져/); assert.match(accessText({ on: true, state: 'open', viewers: 2 })[0], /2개/); assert.equal(accessText({ on: true, state: 'nolan' })[1], true);
});
