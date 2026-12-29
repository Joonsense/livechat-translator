// 더블클릭 실행과 점검. 브라우저(open)와 Ollama는 가짜로 바꿔 넣고, 이 컴퓨터의 진짜 기록과 설정은 건드리지 않는다.
import test from 'node:test'; import assert from 'node:assert/strict';
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import http from 'node:http'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { checkSession, checkPort, line } from '../tools/doctor.mjs';
const ROOT = fileURLToPath(new URL('..', import.meta.url)), COMMAND = path.join(ROOT, '라이브채팅.command'), timeout = 30000;
const until = async (f, what) => { for (let i = 0; i < 100; i++) { if (await f()) return; await new Promise(r => setTimeout(r, 100)); } throw new Error('기다려도 안 됨: ' + what()); };

function setup(t, { ollama = false } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'launch-')), bin = path.join(dir, 'bin'), port = 21000 + Math.floor(Math.random() * 19000), opened = path.join(dir, 'opened'), pid = path.join(dir, 'pid'), started = path.join(dir, 'started'), all = [];
  fs.mkdirSync(bin); fs.symlinkSync(process.execPath, path.join(bin, 'node'));
  const put = (name, s) => fs.writeFileSync(path.join(bin, name), s, { mode: 0o755 });
  put('open', `#!/bin/sh\necho "$1" >> "${opened}"\n`);
  if (ollama) put('ollama', `#!${process.execPath}\nconst fs = require('fs'), [h, p] = process.env.OLLAMA_HOST.split(':'); fs.writeFileSync(${JSON.stringify(pid)}, String(process.pid)); fs.appendFileSync(${JSON.stringify(started)}, process.argv[2] + '\\n');
require('http').createServer((q, r) => r.end(JSON.stringify(q.url === '/api/tags' ? { models: [{ name: 'translategemma:4b', size: 3.3e9 }, { name: 'qwen3:4b', size: 2.5e9 }] } : { version: '0' }))).listen(p, h);\n`);
  fs.writeFileSync(path.join(dir, 'c.json'), JSON.stringify({ ollamaUrl: `http://127.0.0.1:${port + 5}`, openaiUrl: `http://127.0.0.1:${port + 6}/v1` }));
  const env = { ...process.env, PATH: `${bin}:/usr/bin:/bin`, HOME: dir, PORT: String(port), CONFIG_LOCAL: path.join(dir, 'c.json'), DATA_DIR: path.join(dir, 'data'), DEMO: '1' }; // DEMO가 남아 있어도 실제 모드로 켜야 한다
  const run = (cmd, args = []) => { const p = spawn(cmd, args, { env, cwd: dir, detached: true, stdio: ['ignore', 'pipe', 'pipe'] }), r = { p, out: '' }; for (const s of [p.stdout, p.stderr]) s.on('data', d => r.out += d); r.done = new Promise(ok => p.on('close', ok)); all.push(r); return r; };
  const close = async r => { try { process.kill(-r.p.pid, 'SIGHUP'); } catch { /* 이미 끝남 */ } await r.done; }; // 터미널 창을 닫을 때처럼 묶음 전체에 알린다
  t.after(async () => { for (const r of all) await close(r); try { process.kill(Number(fs.readFileSync(pid, 'utf8'))); } catch { /* 켜지 않음 */ } fs.rmSync(dir, { recursive: true, force: true }); });
  const text = f => { try { return fs.readFileSync(f, 'utf8').trim().split('\n'); } catch { return []; } };
  const health = (n = port) => fetch(`http://127.0.0.1:${n}/health`).then(r => r.json()).catch(() => null);
  return { port, run, close, health, started: () => text(started), launch: () => run(process.execPath, [path.join(ROOT, 'tools/launch.mjs')]), doctor: () => run(process.execPath, [path.join(ROOT, 'tools/doctor.mjs')]),
    says: (r, s) => until(() => r.out.includes(s), () => `${s}\n${r.out}`), off: () => until(async () => !await health(), () => '끄기'),
    screens: async (n, at = port) => { await until(() => text(opened).length >= n, () => '화면 열기'); assert.deepEqual(text(opened), Array(n).fill(`http://localhost:${at}`)); } };
}

test('실행 파일: 더블클릭할 수 있는 권한이 있고 맨 앞줄이 셸이다', () => {
  assert.ok(fs.statSync(COMMAND).mode & 0o100); assert.match(fs.readFileSync(COMMAND, 'utf8'), /^#!\/bin\/zsh\n/);
});
test('켜기: 실제 모드로 켜고 Ollama와 브라우저를 연다. 다시 누르면 화면만 연다. 끄면 서버도 꺼진다', { timeout }, async t => {
  const a = setup(t, { ollama: true }), one = a.launch(); await a.says(one, '세션 ID:'); await a.screens(1);
  const h = await a.health(); assert.equal(h.demo, false); assert.notEqual(h.translator, 'demo'); assert.deepEqual(a.started(), ['serve']);
  assert.match(one.out, /Ollama를 켰습니다/); assert.doesNotMatch(one.out, /확인 {2}(Ollama|모델)/);
  const two = a.launch(); assert.equal(await two.done, 0); assert.match(two.out, /이미 켜져 있어/); await a.screens(2); assert.equal(a.started().length, 1);
  assert.equal((await a.health()).since, h.since); // 처음 켠 서버 그대로다
  const doc = a.doctor(); assert.equal(await doc.done, 1); assert.match(doc.out, /정상 {2}Ollama/); assert.match(doc.out, /번역 translategemma:4b, 답변 qwen3:4b/); assert.match(doc.out, /확인 {2}세션 ID/); assert.match(doc.out, new RegExp(`정상 {2}포트: 켜져 있음.*${a.port}`)); assert.doesNotMatch(doc.out, /Warning/);
  await a.close(one); await a.off();
});
test('포트: 다른 프로그램이 쓰고 있으면 그대로 두고 다음 자리로 켜고, 다음에도 그 자리를 찾는다', { timeout }, async t => {
  const a = setup(t), s = http.createServer((q, r) => r.end('hello')); await new Promise(r => s.listen(a.port, '127.0.0.1', r)); t.after(() => { s.close(); s.closeAllConnections(); });
  const one = a.launch(); await a.says(one, '켜졌습니다'); assert.equal((await a.health(a.port + 1)).demo, false); await a.screens(1, a.port + 1);
  const two = a.launch(); assert.equal(await two.done, 0); await a.screens(2, a.port + 1);
});
test('점검: 세션 ID 값은 찍지 않고, 고칠 것은 한 줄에 방법까지 적는다', () => {
  const c = checkSession({ ssnSession: 'secret-1' }); assert.ok(c.ok); assert.doesNotMatch(line(c), /secret/);
  for (const x of [checkSession({}), checkSession({}, { hasSession: true, ssn: 'retrying' }), checkPort([{ port: 1, is: 'other' }])]) { assert.equal(x.ok, false); assert.ok(x.fix); assert.doesNotMatch(line(x), /\n/); }
  assert.match(checkPort([{ port: 1, is: 'demo' }, { port: 2, is: 'free' }]).text, /예시 모드.*2번/);
});
test('더블클릭 파일: 다른 폴더에서 불러도 켜지고, 창을 닫으면 꺼진다', { timeout, skip: process.platform !== 'darwin' && '맥 전용' }, async t => {
  const a = setup(t), one = a.run(COMMAND); await a.says(one, '켜졌습니다'); assert.equal((await a.health()).demo, false); await a.screens(1);
  await a.close(one); await a.off();
});
