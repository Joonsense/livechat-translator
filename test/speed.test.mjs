// 맞춤 답변이 다 만들어지기 전에 첫 답변부터 보이는지, 새 채팅의 번역이 먼저인지 본다.
import test from 'node:test'; import assert from 'node:assert/strict'; import http from 'node:http'; import { spawn } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { askAI } from '../server/ai.mjs'; import { refresh } from '../server/models.mjs';
const wait = ms => new Promise(r => setTimeout(r, ms)), KO = ['한국 사람이에요.', '저는 한국에서 앱을 만들고 있어요. 혼자 하니까 느리지만 하나씩 끝낼 때마다 정말 뿌듯해요. 어떤 앱을 자주 쓰세요?', '어느 나라에서 보고 있어요?', '솔직히 채팅이 제일 재밌어요.'];
function fake(gap) {
  const s = { cut: 0, calls: [] }, EN = { [KO[0]]: "I'm Korean.", [KO[1]]: 'I make apps in Korea.', [KO[2]]: 'Which country are you watching from?', [KO[3]]: 'Honestly, chat is the most fun.' };
  s.srv = http.createServer((q, r) => { let b = ''; q.on('data', d => b += d).on('end', async () => {
    if (q.url === '/api/tags') return r.end(JSON.stringify({ models: [{ name: 'translategemma:4b', size: 3e9, details: {} }, { name: 'gemma3:4b', size: 3e9, details: {} }] }));
    const j = JSON.parse(b), last = j.messages.at(-1).content; s.calls.push(j);
    if (!j.stream) { const k = KO.find(k => last.endsWith(k)); return r.end(JSON.stringify({ message: { content: k ? EN[k] : j.options.num_predict === 1 ? 'o' : '어디 사람이에요?' } })); }
    let gone = false; r.on('close', () => { if (!r.writableEnded) { gone = true; s.cut++; } }); r.write(JSON.stringify({ message: { content: '{"answers":[' } }) + '\n');
    for (const [i, k] of KO.entries()) { await wait(gap); if (gone) return; r.write(JSON.stringify({ message: { content: (i ? ',' : '') + JSON.stringify(k) } }) + '\n'); }
    r.end(JSON.stringify({ message: { content: ']}' }, done: true }) + '\n'); }); });
  return new Promise(ok => s.srv.listen(0, '127.0.0.1', () => { s.url = `http://127.0.0.1:${s.srv.address().port}`; ok(s); }));
}
const P = { about: '한국에서 혼자 앱을 만드는 사람' };
test('첫 답변이 나머지를 기다리지 않는다', async () => {
  const f = await fake(150), cfg = { ollamaUrl: f.url, openaiUrl: 'http://127.0.0.1:9/v1' }; await refresh(cfg); const seen = [], t = Date.now();
  const a = await askAI(cfg, { name: 'a', text: 'where are you from?', ko: '어디 사람이에요?', lang: 'en', amount: '' }, P, [], 'native', 5000, { onPart: x => seen.push([Date.now() - t, x.map(y => y.text)]) });
  assert.deepEqual(seen.map(x => x[1].length), [1, 2, 3]); assert.ok(seen[0][0] < 400, `첫 답변 ${seen[0][0]}ms`); assert.deepEqual(seen[0][1], ["I'm Korean."]); assert.equal(a.length, 3); assert.ok(a.every(x => x.by === 'ai' && x.mode === 'native')); f.srv.close();
});
test('새 채팅이 오면 답변을 잠깐 멈추고 번역부터 하고, 멈춘 답변은 다시 만든다', async () => {
  const f = await fake(500), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lcv-')), port = 21000 + Math.floor(Math.random() * 9000), base = `http://127.0.0.1:${port}`;
  fs.writeFileSync(path.join(dir, 'c.json'), JSON.stringify({ ollamaUrl: f.url, openaiUrl: 'http://127.0.0.1:9/v1' })); fs.writeFileSync(path.join(dir, 'profile.json'), JSON.stringify(P));
  const srv = spawn('node', ['server/index.mjs'], { env: { ...process.env, PORT: port, DATA_DIR: dir, CONFIG_LOCAL: path.join(dir, 'c.json'), DEMO: '', TRANSLATOR: '' }, stdio: 'ignore' });
  try {
    for (let i = 0; i < 60; i++) { if (await fetch(base + '/health').then(r => r.ok, () => false)) break; await wait(100); }
    const put = t => fetch(base + '/api/ingest', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'tiktok', chatname: 'a' + t.length, chatmessage: t }) }), list = () => fetch(base + '/api/messages').then(r => r.json()), ai = m => m.replies.filter(r => r.by === 'ai').length;
    await put('where are you from bro?'); await wait(450); await put('this stream looks really fun today'); await wait(200); assert.equal((await list())[1].status, 'done'); assert.equal(f.cut, 1);
    let m; for (let i = 0; i < 60; i++) { [m] = await list(); if (ai(m) === 3) break; await wait(100); } assert.equal(ai(m), 3); assert.equal(f.cut, 1, '한 번만 멈춘다');
  } finally { srv.kill(); f.srv.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});
