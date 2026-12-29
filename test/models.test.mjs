// 가짜 Ollama와 가짜 OpenAI 호환 서버로 모델 고르기를 시험한다. 진짜 모델은 부르지 않는다.
import test, { after, beforeEach } from 'node:test'; import assert from 'node:assert/strict';
import http from 'node:http'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawn } from 'node:child_process'; import { once } from 'node:events';
import { isLocal, listModels, autoPick, stripThink, current, notice, refresh, choose, overview } from '../server/models.mjs';
import { translate } from '../server/translate.mjs'; import { askAI } from '../server/ai.mjs'; import { bench } from '../server/bench.mjs';

const GB = 1e9, ANS = JSON.stringify({ answers: ['치킨이요! 먹을래요?'] });
let tags = [], lm = [], lmSizes = null, answer, calls = [], paths = [];
const serve = async f => { const s = http.createServer(async (q, r) => { let b = ''; for await (const d of q) b += d; paths.push(q.url); const [code, o, head] = await f(q.url, b && JSON.parse(b)); r.writeHead(code, { 'content-type': 'application/json', ...head }); r.end(JSON.stringify(o)); }); s.listen(0, '127.0.0.1'); await once(s, 'listening'); after(() => { s.closeAllConnections(); s.close(); }); return `http://127.0.0.1:${s.address().port}`; };
const run = async (server, body, names, wrap) => { calls.push({ server, ...body }); if (!names.includes(body.model)) return [404, { error: `model '${body.model}' not found` }]; const a = await answer(body); return Array.isArray(a) ? a : [200, wrap(a)]; };
const ollamaUrl = await serve((u, b) => u === '/api/tags' ? [200, { models: tags }] : u === '/api/chat' ? run('ollama', b, tags.map(x => x.name), c => ({ message: { content: c } })) : [404, {}]);
const openaiUrl = await serve((u, b) => u === '/v1/models' ? [200, { data: lm.map(id => ({ id })) }] : u === '/api/v1/models' && lmSizes ? [200, { models: lmSizes }] : u === '/v1/chat/completions' ? run('openai', b, lm, c => ({ choices: [{ message: { content: c } }] })) : [404, {}]) + '/v1';
const conf = (o = {}) => ({ ollamaUrl, openaiUrl, bannedWords: [], ...o }), M = (name, size, o = {}) => ({ name, size: size * GB, ...o });
const isReply = b => !!(b.format || b.response_format), ask = cfg => askAI(cfg, { name: 'a', text: 'Bang, lagi makan apa?', ko: '', lang: 'id', amount: '' }, { about: '한국 사람' }, [], 'native');
beforeEach(() => { tags = [M('translategemma:4b', 3.3), M('qwen3:4b', 2.5), M('gemma3:4b', 3.3)]; lm = []; lmSizes = null; calls = []; paths = []; answer = b => isReply(b) ? ANS : /Korean \(ko\) to/.test(b.messages?.[0].content) ? 'Ayam goreng! Mau?' : '안녕'; });

test('목록: 두 서버를 합치고 임베딩과 cloud 모델은 뺀다', async () => {
  tags.push(M('nomic-embed-text:latest', .3), M('bge-m3:latest', 1.2), M('multi:latest', .5, { details: { family: 'bert' } }), M('vec:1b', 1, { capabilities: ['embedding'] }), M('gpt-oss:120b-cloud', 0), M('far:latest', 0, { remote_host: 'https://ollama.com:443' }));
  lm = ['qwen/qwen3-8b', 'text-embedding-nomic-embed-text-v1.5', 'hidden']; lmSizes = [{ key: 'qwen/qwen3-8b', type: 'llm', size_bytes: 4.6 * GB }, { key: 'hidden', type: 'embedding' }];
  assert.deepEqual((await listModels(conf())).models.map(m => [m.id, m.name, m.size / GB]), [['translategemma:4b', 'translategemma:4b', 3.3], ['qwen3:4b', 'qwen3:4b', 2.5], ['gemma3:4b', 'gemma3:4b', 3.3], ['openai::qwen/qwen3-8b', 'qwen/qwen3-8b', 4.6]]);
  assert.ok(!paths.some(p => /pull|download/.test(p)));
});
test('목록: 한쪽 서버가 꺼져 있어도 다른 쪽은 나온다', async () => { lm = ['a']; assert.deepEqual((await listModels(conf({ ollamaUrl: 'http://127.0.0.1:1' }))).models.map(m => [m.id, m.size]), [['openai::a', 0]]); });

test('외부 주소는 거절하고 부르지 않는다', async () => {
  for (const u of ['http://127.0.0.1:11434', 'http://localhost:1234/v1']) assert.ok(isLocal(u), u);
  for (const u of ['https://api.openai.com/v1', 'http://192.168.0.5:11434', 'http://0.0.0.0:1', 'http://127.0.0.1.evil.com', 'http://localhost@evil.com', 'http://user:pw@127.0.0.1', 'file:///etc/passwd', '', undefined]) assert.ok(!isLocal(u), String(u));
  const real = globalThis.fetch, seen = []; globalThis.fetch = (u, o) => { seen.push(String(u)); return real(u, o); };
  try {
    const cfg = conf({ ollamaUrl: 'http://192.168.0.5:11434', model: 'x' }); await assert.rejects(translate(cfg, 'hi', 'en')); await refresh(cfg);
    assert.match(notice(cfg), /이 컴퓨터가 아닌/); assert.ok(seen.length && seen.every(u => u.startsWith('http://127.0.0.1:')), seen.join());
  } finally { globalThis.fetch = real; }
});
test('로컬 서버가 바깥으로 넘기는 응답은 따라가지 않는다', async () => {
  const moved = await serve(() => [307, {}, { location: ollamaUrl + '/api/chat' }]); await assert.rejects(translate(conf({ ollamaUrl: moved, openaiUrl: moved + '/v1', model: 'qwen3:4b' }), 'hi', 'en')); assert.equal(calls.length, 0);
});

test('자동 선택: 순서대로, 8GB 이하의 작은 것', () => {
  const L = (...a) => a.map(([name, s]) => ({ id: name, name, size: s * GB })), pick = (l, r) => autoPick(l, r)?.name;
  const all = L(['llama3.2:3b', 2], ['qwen3:8b', 5.2], ['qwen3:4b', 2.5], ['gemma3:4b', 3.3], ['translategemma:12b', 8.1], ['translategemma:4b', 3.3]);
  assert.equal(pick(all, 'translate'), 'translategemma:4b'); assert.equal(pick(all, 'reply'), 'qwen3:4b');
  assert.equal(pick(L(['llama3.2:3b', 2], ['qwen3:4b', 2.5], ['translategemma:12b', 8.1]), 'translate'), 'qwen3:4b');
  assert.equal(pick(L(['translategemma:4b', 3.3], ['llama3.2:3b', 2], ['gemma3:4b', 3.3]), 'reply'), 'gemma3:4b');
  assert.equal(pick(L(['mistral:7b', 4], ['llama3.2:3b', 2]), 'translate'), 'llama3.2:3b'); assert.equal(pick(L(['qwen3:32b', 20]), 'reply'), undefined);
  assert.equal(pick(L(['qwen3-32b', 0], ['llama-3b', 0]), 'reply'), 'llama-3b');
});
test('고른 적이 없으면 자동으로 정해 부른다', async () => {
  const cfg = conf(); assert.equal(await translate(cfg, 'hi', 'en'), '안녕'); assert.equal((await ask(cfg)).length, 1);
  assert.deepEqual(calls.map(c => c.model), ['translategemma:4b', 'qwen3:4b', 'translategemma:4b']); assert.equal(notice(cfg), ''); assert.equal(paths.filter(p => p === '/api/tags').length, 1);
});

test('고르기: 바로 적용되고, 목록에 없는 모델은 받지 않는다', async () => {
  lm = ['qwen/qwen3-8b']; const cfg = conf();
  assert.deepEqual(await choose(cfg, { model: 'gemma3:4b', replyModel: 'openai::qwen/qwen3-8b' }), { model: 'gemma3:4b', replyModel: 'openai::qwen/qwen3-8b' });
  await translate(cfg, 'hi', 'en'); await ask(cfg); assert.deepEqual(calls.map(c => [c.server, c.model]), [['ollama', 'gemma3:4b'], ['openai', 'qwen/qwen3-8b'], ['ollama', 'gemma3:4b']]);
  for (const bad of ['없는모델', 5, null, {}]) assert.equal(await choose(cfg, { model: bad }), null); assert.equal(cfg.model, 'gemma3:4b');
});
test('하나로 둘 다: 같은 모델을 같은 num_ctx로 부른다', async () => {
  const cfg = conf(); await choose(cfg, { oneModel: true, model: 'gemma3:4b' }); await translate(cfg, 'hi', 'en'); await ask(cfg);
  assert.deepEqual(calls.map(c => c.model), ['gemma3:4b', 'gemma3:4b', 'gemma3:4b']); assert.ok(calls[0].options.num_ctx > 0); assert.equal(calls[0].options.num_ctx, calls[1].options.num_ctx);
  await choose(cfg, { model: '' }); assert.deepEqual((await overview(cfg)).auto, { translate: 'qwen3:4b', reply: 'qwen3:4b' });
});

test('생각한 내용은 걷어낸다', () => {
  for (const [a, b] of [['<think>음...</think>\n안녕', '안녕'], ['<think></think>안녕', '안녕'], ['생각 중</think>안녕', '안녕'], ['<think>끝나지 않음', ''], ['<THINKING>a\nb</THINKING> 안녕 <think>c</think>', '안녕'], ['안녕 <3', '안녕 <3'], [undefined, '']]) assert.equal(stripThink(a), b);
});
test('생각을 끄고 부르며, 생각만 온 응답은 실패로 본다', async () => {
  const cfg = conf({ model: 'qwen3:4b' }); answer = () => '<think>인사네</think>안녕'; assert.equal(await translate(cfg, 'hi', 'en'), '안녕'); assert.equal(calls[0].think, false);
  answer = () => '<think>인사네'; await assert.rejects(translate(cfg, 'hi', 'en'));
  lm = ['qwen/qwen3-8b']; answer = () => '<think></think>안녕'; calls = []; assert.equal(await translate(conf({ model: 'openai::qwen/qwen3-8b' }), 'hi', 'en'), '안녕'); assert.equal(calls[0].chat_template_kwargs.enable_thinking, false);
});
test('생각 끄기를 모르는 모델은 그 설정 없이 한 번 더 부르고, 다음부터는 바로 부른다', async () => {
  const cfg = conf({ model: 'gemma3:4b' }); answer = b => 'think' in b ? [400, { error: '"gemma3:4b" does not support thinking' }] : '안녕';
  assert.equal(await translate(cfg, 'hi', 'en'), '안녕'); assert.deepEqual(calls.map(c => c.think), [false, undefined]); await translate(cfg, 'hi', 'en'); assert.equal(calls.length, 3);
  answer = () => [400, { error: 'bad' }]; calls = []; await assert.rejects(translate(conf({ model: 'qwen3:4b' }), 'hi', 'en')); assert.equal(calls.length, 2);
});
test('번역 문구: translategemma는 전용, 그 밖은 번역만 출력하라는 지시', async () => {
  await translate(conf({ model: 'translategemma:4b' }), 'hello', 'en'); await translate(conf({ model: 'qwen3:4b' }), 'hello', 'en');
  assert.equal(calls[0].messages.length, 1); assert.match(calls[0].messages[0].content, /professional English \(en\) to Korean/); assert.match(calls[1].messages[0].content, /한국어 번역만 출력/); assert.deepEqual(calls[1].messages[1], { role: 'user', content: 'hello' });
});

test('고른 모델이 사라지면 다른 모델로 넘어가 알리고, 돌아오면 다시 쓴다', async () => {
  const cfg = conf({ model: 'gemma3:4b' }); await translate(cfg, 'hi', 'en'); assert.equal(notice(cfg), '');
  const saved = tags; tags = tags.filter(x => x.name !== 'gemma3:4b'); assert.equal(await translate(cfg, 'hi', 'en'), '안녕'); assert.equal(calls.at(-1).model, 'translategemma:4b');
  assert.match(notice(cfg), /찾지 못했습니다\(gemma3:4b\).*translategemma:4b/); assert.equal(cfg.model, 'gemma3:4b');
  tags = saved; await refresh(cfg); assert.equal(current(cfg, 'translate').name, 'gemma3:4b'); assert.equal(notice(cfg), '');
});
test('Ollama가 꺼지면 다른 서버의 모델로 넘어간다', async () => { lm = ['qwen/qwen3-8b']; const cfg = conf({ ollamaUrl: 'http://127.0.0.1:1', model: 'gemma3:4b' }); assert.equal(await translate(cfg, 'hi', 'en'), '안녕'); assert.equal(calls[0].server, 'openai'); });
test('쓸 모델이 없으면 실패로 끝내고 알린다', async () => { tags = []; const cfg = conf(); await assert.rejects(translate(cfg, 'hi', 'en')); await assert.rejects(ask(cfg)); assert.equal(calls.length, 0); assert.match(notice(cfg), /쓸 수 있는 모델이 없습니다/); });

test('속도 재기: 번역 5번과 답변 1번, 채팅이 밀려 있으면 재지 않는다', async () => {
  const cfg = conf(); let n = 0; answer = async b => { if (!n++) await new Promise(r => setTimeout(r, 150)); return isReply(b) ? ANS : '안녕'; };
  const r = await bench(cfg, {}); assert.equal(calls.length, 7); assert.equal(calls.filter(isReply).length, 1); assert.ok(r.translate.first >= 140 && r.translate.rest < r.translate.first); assert.deepEqual([r.translate.model, r.reply.model], ['translategemma:4b', 'qwen3:4b']);
  calls = []; assert.deepEqual(await bench(cfg, {}, () => true), { error: 'busy' }); assert.equal(calls.length, 0);
  assert.deepEqual(await bench(cfg, {}, () => calls.length >= 2), { error: 'busy' }); assert.equal(calls.length, 2);
  tags = []; assert.deepEqual(await bench(conf(), {}), { error: 'model' });
});

test('서버: 고르면 저장되고 바로 쓰이며, 모델이 없어도 원문과 기본 답변은 나온다', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'models-')), local = path.join(dir, 'c.json'), port = 21000 + Math.floor(Math.random() * 9000), u = `http://127.0.0.1:${port}`;
  fs.writeFileSync(local, JSON.stringify({ ollamaUrl, openaiUrl }));
  const srv = spawn(process.execPath, ['server/index.mjs'], { cwd: new URL('..', import.meta.url), env: { ...process.env, DEMO: '', TRANSLATOR: '', PORT: port, CONFIG_LOCAL: local, DATA_DIR: path.join(dir, 'data') } });
  t.after(async () => { if (srv.exitCode === null) { srv.kill(); await once(srv, 'exit'); } fs.rmSync(dir, { recursive: true, force: true }); });
  for (let i = 0; i < 50; i++) { try { await fetch(u + '/health'); break; } catch { await new Promise(r => setTimeout(r, 100)); } }
  const get = p => fetch(u + p).then(r => r.json()), send = (p, b) => fetch(u + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) });
  const settle = async text => { await send('/api/ingest', { type: 'tiktok', chatname: 'a', chatmessage: text }); for (let i = 0; i < 50; i++) { const m = (await get('/api/messages')).find(m => m.text === text); if (m?.status !== 'pending') return m; await new Promise(r => setTimeout(r, 50)); } };
  let v = await get('/api/models'); assert.deepEqual([v.model, v.replyModel, v.one, v.auto.translate, v.models.length], ['', '', false, 'translategemma:4b', 3]);
  assert.equal((await settle('hello bro')).ko, '안녕'); assert.equal(calls.at(-1).model, 'translategemma:4b');
  assert.equal((await send('/api/config', { model: 'gemma3:4b' })).status, 200); assert.equal((await send('/api/config', { model: '없음' })).status, 400);
  await settle('hello my friend'); assert.equal(calls.at(-1).model, 'gemma3:4b'); assert.deepEqual([JSON.parse(fs.readFileSync(local)).model, JSON.parse(fs.readFileSync(local)).ollamaUrl], ['gemma3:4b', ollamaUrl]);
  answer = () => new Promise(r => setTimeout(() => r('안녕'), 400)); send('/api/ingest', { type: 'tiktok', chatname: 'a', chatmessage: 'slow one' }); await new Promise(r => setTimeout(r, 100)); assert.deepEqual(await (await send('/api/bench', {})).json(), { error: 'busy' });
  await new Promise(r => setTimeout(r, 600)); answer = b => isReply(b) ? ANS : /Korean \(ko\) to/.test(b.messages?.[0].content) ? 'Ayam goreng! Mau?' : '안녕'; const s = await (await send('/api/bench', {})).json(); assert.equal(s.translate.model, 'gemma3:4b'); assert.equal((await get('/api/messages')).length, 3);
  tags = []; const m = await settle('where are you from'); assert.equal(m.status, 'failed'); assert.equal(m.text, 'where are you from'); assert.ok(m.replies.length >= 3); assert.match((await get('/health')).modelNotice, /쓸 수 있는 모델이 없습니다/);
});
