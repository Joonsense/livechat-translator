// 라이브채팅.command 가 부른다. 실제 모드 서버를 켜고 브라우저를 연다. 이미 켜져 있으면 화면만 연다.
import { spawn } from 'node:child_process';
import { isLocal } from '../server/models.mjs';
import { ROOT, config, scan, look, findOllama, ollamaOn, ollamaUrl, checkNode, checkParts, checkOllama, checkModel, checkSession, line } from './doctor.mjs';

const wait = ms => new Promise(r => setTimeout(r, ms)), say = t => console.log(t), stop = t => { say(t); process.exit(1); };
const cfg = config(); process.removeAllListeners('warning');

function openScreen(port) {
  const url = `http://localhost:${port}`, sorry = () => say(`브라우저를 열지 못했습니다. 직접 ${url} 를 여세요.`);
  spawn('open', [url], { stdio: 'ignore' }).on('error', sorry).on('exit', code => { if (code) sorry(); });
}
// Ollama 앱을 열면 로그인 항목에 스스로 등록될 수 있어, 안에 든 서버만 켠다. 다른 프로그램도 쓸 수 있으니 이 창을 닫아도 끄지 않는다.
async function startOllama() {
  const bin = findOllama(); if (!bin || !isLocal(ollamaUrl(cfg)) || await ollamaOn(cfg)) return;
  let failed = false; const p = spawn(bin, ['serve'], { detached: true, stdio: 'ignore', env: { ...process.env, OLLAMA_HOST: new URL(ollamaUrl(cfg)).host } });
  p.on('error', () => { failed = true; }); p.on('exit', () => { failed = true; }); p.unref();
  for (let i = 0; i < 60 && !failed; i++) { if (await ollamaOn(cfg)) return say('번역에 쓰는 Ollama를 켰습니다.'); await wait(250); }
  if (!await ollamaOn(cfg)) say('Ollama를 켜지 못했습니다. 채팅 원문은 그대로 나옵니다.');
}
async function advise(port) {
  const { health } = await look(port), left = [await checkOllama(cfg), await checkModel(cfg), checkSession(cfg, health)].filter(c => !c.ok);
  if (left.length) say(`\n${left.map(c => line({ ...c, fix: c.fix.replace('라이브채팅.command 를 더블클릭하면 함께 켜집니다', '이 창을 닫고 다시 켜 보세요') })).join('\n')}`);
}

for (const c of [await checkNode(), await checkParts()]) if (!c.ok) stop(line(c));
const seen = await scan(), ours = seen.find(x => x.is === 'ours');
if (ours) {
  openScreen(ours.port); say(`이미 켜져 있어 화면만 열었습니다. http://localhost:${ours.port}`);
  await startOllama(); await advise(ours.port); say('\n이 창은 닫아도 됩니다. 처음 켤 때 열린 창은 닫지 마세요.');
} else {
  const free = seen.find(x => x.is === 'free'); if (!free) stop('쓸 수 있는 자리가 없어 켜지 못했습니다. 맥을 다시 시동한 뒤 켜 보세요.');
  say('라이브 채팅을 켜는 중입니다.');
  const { DEMO, TRANSLATOR, ...env } = process.env; // 실제 모드로만 켠다
  const srv = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', 'server/index.mjs'], { cwd: ROOT, env: { ...env, PORT: String(free.port) }, stdio: ['ignore', 'ignore', 'inherit'] });
  let ready = false, ending = false, gone = false;
  for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => { ending = true; srv.kill('SIGTERM'); }); // 창을 닫으면 서버도 기록을 정리하고 꺼진다
  srv.on('exit', async () => {
    gone = true; if (ending) process.exit(0); if (ready) stop('\n라이브 채팅이 꺼졌습니다. 라이브채팅.command 를 다시 더블클릭하세요.');
    if ((await look(free.port)).is === 'ours') { openScreen(free.port); say('이미 켜져 있어 화면만 열었습니다.'); process.exit(0); } // 거의 동시에 두 번 누른 경우
    stop('켜지 못했습니다. 바로 위에 나온 글을 확인하세요.');
  });
  const ollama = startOllama();
  for (let i = 0; i < 80 && !ready && !gone; i++) { ready = (await look(free.port)).is === 'ours'; if (!ready) await wait(250); }
  if (gone) await new Promise(() => {}); // 위에서 까닭을 알리고 끝낸다
  if (!ready) { ending = true; srv.kill(); stop('20초가 지나도 켜지지 않았습니다. 다시 더블클릭해 보세요.'); }
  openScreen(free.port); say(`켜졌습니다. http://localhost:${free.port}\n방송이 끝날 때까지 이 창을 닫지 마세요. 닫으면 채팅도 꺼집니다.`);
  await ollama; await advise(free.port);
}
