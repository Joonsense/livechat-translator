import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import http from 'node:http'; import { spawn } from 'node:child_process';
import { exportSettings, importSettings, guessLang } from '../server/settings.mjs';
import { noModel, pullText, PULL } from '../public/js/welcome.js';
import { openPage, findChrome } from '../tools/browser.mjs';
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function until(f, what, n = 100) { for (let i = 0; i < n; i++) { if (await f()) return; await sleep(60); } assert.fail(`${what}: 기다려도 되지 않음`); }

// 모델이 하나도 없는 Ollama. 내려받기를 부르면 pulled에 남는다.
async function emptyOllama(t) {
  const o = { asked: [] }, s = http.createServer((q, r) => { o.asked.push(q.url); r.writeHead(200, { 'content-type': 'application/json' }); r.end('{"models":[]}'); }); await new Promise(r => s.listen(0, '127.0.0.1', r)); t.after(() => { s.closeAllConnections(); s.close(); });
  o.url = `http://127.0.0.1:${s.address().port}`; return o;
}
// 빈 폴더에서 시작하는 서버. local: 미리 있는 config.local.json, profile: 미리 있는 내 정보
async function fresh(t, { local, profile } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'welcome-')), port = 21000 + Math.floor(Math.random() * 19000), a = { base: `http://127.0.0.1:${port}`, local: path.join(dir, 'c.json') }, data = path.join(dir, 'data');
  if (local) fs.writeFileSync(a.local, JSON.stringify(local)); if (profile) { fs.mkdirSync(data); fs.writeFileSync(path.join(data, 'profile.json'), JSON.stringify(profile)); }
  const env = { ...process.env, DEMO: '', TRANSLATOR: 'mock', PORT: port, CONFIG_LOCAL: a.local, DATA_DIR: data }; let p;
  a.get = u => fetch(a.base + u).then(r => r.json()); a.post = (u, b) => fetch(a.base + u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) });
  a.start = async () => { p = spawn('node', ['server/index.mjs'], { env, stdio: 'ignore' }); await until(() => a.get('/health').then(() => true, () => false), '서버 켜기'); };
  a.stop = () => new Promise(r => { if (!p || p.exitCode !== null) return r(); p.on('exit', r); p.kill(); }); a.again = async () => { await a.stop(); await a.start(); };
  a.saved = () => JSON.parse(fs.readFileSync(a.local, 'utf8'));
  t.after(async () => { await a.stop(); fs.rmSync(dir, { recursive: true, force: true }); }); await a.start(); return a;
}

test('시작 화면: 브라우저 언어 가운데 쓸 수 있는 첫 언어를 고른다', () => {
  assert.equal(guessLang('en-US,en;q=0.9,ko;q=0.8'), 'en'); assert.equal(guessLang('xx,ja;q=0.5,es-MX;q=0.9'), 'es'); assert.equal(guessLang('ko;q=0,id'), 'id'); for (const v of [undefined, '', '*', 'xx', ';;,']) assert.equal(guessLang(v), '');
});
test('설정 옮기기: 정한 것만 내보내고, 내보낸 파일만 받는다', () => {
  const cfg = { ssnSession: 'secret-1', operator: 'token-1', welcome: true, region: true, areas: [1], ollamaUrl: 'http://x', channels: { twitch: 'mike' }, concept: 2, view: { myLang: 'en' }, sound: true };
  const out = exportSettings(cfg); assert.deepEqual(out.settings, { channels: { twitch: 'mike' }, concept: 2, view: { myLang: 'en' }, sound: true });
  assert.deepEqual(importSettings(JSON.parse(JSON.stringify(out))), out.settings); assert.deepEqual(importSettings({ ...out, settings: { ...cfg } }), out.settings, '손으로 적은 비밀은 버린다');
  for (const bad of [null, [], 'x', {}, { ...out, app: 'x' }, { ...out, version: 2 }, { ...out, settings: null }, { ...out, settings: [] }]) assert.equal(importSettings(bad), null);
});
test('모델 안내: 번역이나 답변에 쓸 모델이 없을 때만 나온다', () => {
  const d = (auto, more) => ({ models: [{ id: 'ollama:big' }], model: '', replyModel: '', one: false, auto: { translate: '', reply: '', ...auto }, ...more });
  assert.ok(noModel(d({}))); assert.ok(noModel(d({ translate: 'a' }))); assert.ok(noModel(d({ reply: 'a' }))); assert.ok(!noModel(d({ translate: 'a', reply: 'b' })));
  assert.ok(!noModel(d({}, { model: 'ollama:big', one: true })), '큰 모델이라도 직접 골랐으면 있는 것이다'); assert.ok(noModel(d({}, { model: 'ollama:gone', replyModel: 'ollama:gone' })), '지운 모델은 없는 것이다'); assert.ok(!noModel(null));
  assert.equal(pullText(), PULL.map(([, m]) => `ollama pull ${m}`).join('\n')); const readme = fs.readFileSync('README.md', 'utf8'); for (const line of pullText().split('\n')) assert.ok(readme.includes(line), `README와 다름: ${line}`);
});

test('시작 화면: 처음 켠 사람에게만 뜨고, 끝내거나 채팅이 오면 다시 뜨지 않는다', async t => {
  const a = await fresh(t); assert.equal((await a.get('/health')).welcome, true);
  await a.again(); assert.equal((await a.get('/health')).welcome, true, '아무것도 안 하고 껐다 켜도 뜬다');
  await a.post('/api/config', { concept: 2 }); await a.again(); assert.equal((await a.get('/health')).welcome, true, '하다가 껐으면 다시 뜬다');
  await a.post('/api/config', { welcome: false }); assert.equal((await a.get('/health')).welcome, false); await a.again(); assert.equal((await a.get('/health')).welcome, false);
  const [b, c, d] = await Promise.all([fresh(t), fresh(t, { local: { concept: 2 } }), fresh(t, { profile: { name: 'mike' } })]);
  assert.equal((await b.post('/api/ingest', { type: 'twitch', chatname: 'mike', chatmessage: 'hello' })).ok, true); assert.equal((await b.get('/health')).welcome, false); await b.again(); assert.equal((await b.get('/health')).welcome, false, '기록이 있으면 뜨지 않는다');
  assert.equal((await c.get('/health')).welcome, false, '설정이 있으면 뜨지 않는다'); assert.equal((await d.get('/health')).welcome, false, '내 정보가 있으면 뜨지 않는다');
});
test('설정 옮기기: 비밀은 나가지 않고, 틀린 파일은 아무것도 바꾸지 않는다', async t => {
  const o = await emptyOllama(t), a = await fresh(t, { local: { ssnSession: '', operator: '', ollamaUrl: o.url, channels: { twitch: 'mike' }, concept: 3, sound: true, view: { myLang: 'en' } } }), b = await fresh(t, { local: { ollamaUrl: o.url, operator: '' } });
  await a.post('/api/config', { ssnSession: 'secret-1' }); await a.post('/api/profile', { name: 'my-name' });
  const r = await fetch(a.base + '/api/settings.json'), text = await r.text(), file = JSON.parse(text); assert.match(r.headers.get('content-disposition'), /attachment/);
  for (const s of ['secret-1', 'ssnSession', 'operator', 'my-name', 'ollamaUrl']) assert.ok(!text.includes(s), `내보내면 안 되는 값: ${s}`); assert.equal(a.saved().ssnSession, 'secret-1');
  const before = JSON.stringify(b.get ? await b.get('/api/settings.json') : 0);
  for (const bad of [{}, { ...file, app: 'x' }, { ...file, settings: { ...file.settings, channels: { twitch: 'a b' } } }, { ...file, settings: { ...file.settings, channels: null } }]) assert.equal((await b.post('/api/settings', bad)).status, 400);
  assert.equal(JSON.stringify(await b.get('/api/settings.json')), before);
  const ok = await b.post('/api/settings', { ...file, settings: { ...file.settings, model: 'ollama:not-here', ssnSession: 'evil', operator: 'evil' } }); assert.equal(ok.status, 200); const s = await ok.json();
  assert.equal(s.noModel, true, '없는 모델은 빼고 알린다'); assert.equal(s.concept, 3); assert.equal(s.sound, true); assert.equal(s.view.myLang, 'en'); assert.deepEqual(await b.get('/api/channels'), { twitch: 'mike' }); assert.ok(!fs.readFileSync(b.local, 'utf8').includes('evil'));
  assert.ok(!(await (await b.post('/api/settings', file)).json()).noModel, '모델을 고르지 않은 파일은 그대로 들어온다');
});

const chrome = findChrome();
test('시작 화면: 세 걸음을 끝까지 가고, 설정에서 다시 연다', { skip: !chrome && '크롬이 없어 건너뜀', timeout: 90000 }, async t => {
  const o = await emptyOllama(t), a = await fresh(t, { local: { welcome: true, ollamaUrl: o.url } }), p = await openPage(a.base + '/', { width: 1024, height: 700, chrome }); t.after(p.close);
  const has = (js, what) => until(() => p.run(js), what), click = s => p.run(`document.querySelector(${JSON.stringify(s)}).click()`), step = n => has(`document.querySelectorAll('.wtop .seg button')[${n - 1}]?.getAttribute('aria-current') === 'step'`, `${n}걸음`);
  const shown = () => p.run(`[...document.querySelectorAll('#welcome .chans input')].filter(e => e.offsetParent).length`);
  await step(1); assert.equal(await p.run(`getComputedStyle(document.querySelector('.top nav')).visibility`), 'hidden');
  await p.run(`(() => { const i = document.querySelector('.wform input'); i.value = 'Mike Live'; i.dispatchEvent(new Event('input')); const s = document.querySelector('.wform select'); s.value = 'en'; s.dispatchEvent(new Event('change')); })()`);
  await has(`document.documentElement.lang === 'en' && document.querySelector('.wend .primary')?.textContent === 'Next'`, '화면 언어'); assert.equal(await p.run(`document.querySelector('.wform input').value`), 'Mike Live', '언어를 바꿔도 적던 이름이 남는다');
  await click('.wend .primary'); await step(2); assert.equal((await a.get('/api/profile')).name, 'Mike Live'); assert.equal(await shown(), 0, '고르기 전에는 칸이 없다');
  await click('#welcome [data-p=twitch]'); assert.equal(await shown(), 1); await p.run(`document.querySelector('#welcome .chans > :not([hidden]) input').value = 'mike'`);
  await click('#welcome [data-p=kick]'); assert.equal(await shown(), 2); await click('#welcome [data-p=kick]'); assert.equal(await shown(), 1); assert.equal(await p.run(`[...document.querySelectorAll('#welcome .chans input')].find(e => e.offsetParent).value`), 'mike', '적던 글이 남는다');
  await click('.wend .primary'); await step(3); await has(`!!document.querySelector('#welcome .pull')`, '모델 안내'); assert.match(await p.run(`document.querySelector('.pull').textContent`), /6GB/); assert.equal(await p.run(`document.querySelector('.pull pre').textContent`), pullText());
  await click('#welcome .cpt3'); await has(`document.body.dataset.concept === '3'`, '디자인'); await until(() => a.saved().concept === 3, '디자인 저장');
  await click('.wend .primary'); await has(`document.body.dataset.view === 'live'`, '방송 화면'); await until(() => a.saved().welcome === false, '끝냄 저장');
  await p.run('location.reload()'); await sleep(300); await has(`document.body?.dataset.view === 'live' && document.body.dataset.concept === '3'`, '다시 열기'); await sleep(300); assert.equal(await p.run(`document.querySelector('#welcome').hidden`), true);
  await click('nav [data-view=set]'); await has(`document.querySelectorAll('.toc button').length === 6`, '설정 목차');
  for (const id of ['connect', 'model', 'bell', 'operator', 'log', 'view']) { await click(`.toc [data-tab=${id}]`); assert.deepEqual(await p.run(`[...document.querySelectorAll('#set .tab')].filter(e => e.offsetParent).map(e => e.dataset.tab)`), [id]); assert.equal(await p.run(`document.querySelector('.toc [aria-current=page]').dataset.tab`), id); }
  await p.run(`[...document.querySelectorAll('#set .tab[data-tab=view] section')].at(-1).querySelector('button').click()`); await step(1); await click('.wtop > .btn'); await has(`document.body.dataset.view === 'live'`, '건너뛰기');
  await click('nav [data-view=set]'); await click('.toc [data-tab=log]'); const pickFile = s => p.run(`(() => { const d = new DataTransfer(); d.items.add(new File([${JSON.stringify(s)}], 's.json')); const i = document.querySelector('#set input[type=file]'); i.files = d.files; i.dispatchEvent(new Event('change')); })()`);
  await pickFile('{}'); await has(`/Couldn’t import/.test(document.querySelector('#toast').textContent)`, '틀린 파일 알림'); assert.equal(a.saved().concept, 3);
  await pickFile(JSON.stringify({ app: 'live-chat', version: 1, settings: { concept: 2, view: { myLang: 'ja' }, channels: { kick: 'mike' } } })); await has(`document.body.dataset.concept === '2' && document.documentElement.lang === 'ja' && document.querySelector('.toc [aria-current=page]').dataset.tab === 'log'`, '가져온 설정'); assert.equal(a.saved().channels.kick, 'mike');
  assert.ok(!o.asked.some(u => /pull/.test(u)), '모델을 저절로 받지 않는다'); assert.deepEqual(p.errors, []);
});
