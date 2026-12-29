// 사용법: node tools/doctor.mjs  켜는 데 필요한 것을 점검하고, 안 된 것마다 고치는 방법을 알려준다. 아무것도 바꾸지 않는다.
// 더블클릭 실행(tools/launch.mjs)도 여기 있는 점검을 그대로 쓴다.
import fs from 'node:fs'; import net from 'node:net'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { listModels, autoPick, isLocal } from '../server/models.mjs'; import { verdict } from '../public/js/connect.js';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return {}; } };
export const config = () => ({ ...read(path.join(ROOT, 'config.json')), ...read(process.env.CONFIG_LOCAL || path.join(ROOT, 'config.local.json')) });
const first = Number(process.env.PORT) || 0;
export const PORTS = first ? [first, first + 1, first + 2] : [4871, 21871, 21872]; // 첫 자리를 다른 프로그램이 쓰면 다음 자리로 간다

/* ---------- Ollama ---------- */
export const ollamaUrl = cfg => String(cfg.ollamaUrl || 'http://127.0.0.1:11434').replace(/\/+$/, '');
export function findOllama() {
  const dirs = [...(process.env.PATH || '').split(path.delimiter), '/opt/homebrew/bin', '/usr/local/bin', ...['/', os.homedir()].map(d => path.join(d, 'Applications/Ollama.app/Contents/Resources'))];
  return dirs.filter(Boolean).map(d => path.join(d, 'ollama')).find(f => { try { fs.accessSync(f, fs.constants.X_OK); return fs.statSync(f).isFile(); } catch { return false; } }) || '';
}
export async function ollamaOn(cfg) {
  const u = ollamaUrl(cfg); if (!isLocal(u)) return false;
  try { return (await fetch(u + '/api/version', { redirect: 'error', signal: AbortSignal.timeout(2000) })).ok; } catch { return false; }
}

/* ---------- 포트 ---------- */
const canListen = port => new Promise(ok => { const s = net.createServer(); s.once('error', () => ok(false)); s.listen(port, '127.0.0.1', () => s.close(() => ok(true))); });
// free: 비어 있음, ours: 이 프로그램이 실제 모드로 켜져 있음, demo: 예시 모드로 켜져 있음, other: 다른 프로그램이 씀
export async function look(port) {
  try {
    const h = await (await fetch(`http://127.0.0.1:${port}/health`, { redirect: 'error', signal: AbortSignal.timeout(3000) })).json();
    if (h?.ok === true && 'ssn' in h && 'hasSession' in h) return { port, is: h.demo || h.translator === 'demo' ? 'demo' : 'ours', health: h };
  } catch { /* 아래에서 비어 있는지 본다 */ }
  return { port, is: await canListen(port) ? 'free' : 'other' };
}
export const scan = () => Promise.all(PORTS.map(look));

/* ---------- 점검 ---------- */
const good = (name, text) => ({ name, ok: true, text }), bad = (name, text, fix) => ({ name, ok: false, text, fix });
export async function checkNode() {
  for (const m of ['node:sqlite', 'better-sqlite3']) try { await import(m); return good('Node', `${process.version} 사용 중`); } catch { /* 다음 것을 본다 */ }
  return bad('Node', `${process.version} 에서는 기록을 저장할 수 없습니다`, 'https://nodejs.org 에서 LTS 버전을 받아 설치하세요');
}
export async function checkParts() {
  for (const m of ['ws', 'pinyin-pro']) try { await import(m); } catch { return bad('부품', '실행에 필요한 부품이 없습니다', '터미널에서 이 폴더로 간 뒤 npm install 을 실행하세요'); }
  return good('부품', '모두 있음');
}
export async function checkOllama(cfg) {
  if (!isLocal(ollamaUrl(cfg))) return bad('Ollama', '설정된 주소가 이 컴퓨터가 아닙니다', 'config.local.json 의 ollamaUrl 을 지우세요');
  if (await ollamaOn(cfg)) return good('Ollama', '켜져 있음');
  return findOllama() ? bad('Ollama', '설치돼 있지만 꺼져 있습니다', '라이브채팅.command 를 더블클릭하면 함께 켜집니다') : bad('Ollama', '설치된 것을 찾지 못했습니다', 'https://ollama.com/download 에서 받아 설치하세요. 무료입니다');
}
export async function checkModel(cfg) {
  const { models } = await listModels(cfg);
  if (!models.length) return bad('모델', '쓸 수 있는 모델이 없습니다', 'Ollama를 켠 뒤 터미널에서 ollama pull translategemma:4b 와 ollama pull qwen3:4b 를 실행하세요. 합쳐서 약 6GB를 내려받습니다');
  const pick = (role, id) => models.find(m => m.id === id) || autoPick(models, role), t = pick(cfg.oneModel ? 'reply' : 'translate', cfg.model), r = cfg.oneModel ? t : pick('reply', cfg.replyModel);
  if (!t || !r) return bad('모델', '8GB보다 큰 모델만 있습니다', '화면의 설정에서 모델을 직접 고르거나, 터미널에서 ollama pull qwen3:4b 를 실행하세요');
  const lost = [cfg.model, !cfg.oneModel && cfg.replyModel].filter(id => id && !models.some(m => m.id === id));
  if (lost.length) return bad('모델', `고른 모델을 찾지 못해 다른 모델을 씁니다 (${lost.join(', ').replaceAll('openai::', '')})`, '화면의 설정에서 모델을 다시 고르세요');
  return good('모델', t === r ? `번역과 답변 ${t.name}` : `번역 ${t.name}, 답변 ${r.name}`);
}
// 세션 ID는 비밀번호와 같아서 값은 절대 찍지 않는다.
export function checkSession(cfg, health) {
  if (!(health ? health.hasSession : cfg.ssnSession)) return bad('세션 ID', '아직 넣지 않았습니다', '화면의 설정에서 채팅 연결의 4번에 붙여넣으세요');
  if (!health) return good('세션 ID', '저장돼 있음. 맞는 값인지는 켠 뒤 채팅이 들어와야 알 수 있습니다');
  return health.ssn === 'retrying' ? bad('세션 ID', '저장돼 있지만 중계 서버에 연결하지 못했습니다', '인터넷 연결을 확인하세요. 저절로 다시 연결합니다') : good('세션 ID', `저장돼 있음. ${verdict(health)}`);
}
export function checkPort(seen) {
  const ours = seen.find(x => x.is === 'ours'), free = seen.find(x => x.is === 'free');
  if (ours) return good('포트', `켜져 있음. http://localhost:${ours.port} 를 여세요`);
  if (!free) return bad('포트', `${seen.map(x => x.port).join(', ')}번을 모두 다른 프로그램이 쓰고 있습니다`, '맥을 다시 시동한 뒤 켜 보세요');
  if (free === seen[0]) return good('포트', `${free.port}번이 비어 있음. 지금은 꺼져 있습니다`);
  return good('포트', `${seen[0].port}번은 ${seen[0].is === 'demo' ? '예시 모드가' : '다른 프로그램이'} 쓰고 있어 ${free.port}번으로 켭니다`);
}
export const line = c => `${c.ok ? '정상' : '확인'}  ${c.name}: ${c.text}${c.ok ? '' : `. ${c.fix}`}`;

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.removeAllListeners('warning'); // Node의 영어 경고가 점검 결과에 섞이지 않게 한다
  const cfg = config(), seen = await scan(), health = seen.find(x => x.is === 'ours')?.health;
  const all = [await checkNode(), await checkParts(), await checkOllama(cfg), await checkModel(cfg), checkSession(cfg, health), checkPort(seen)], n = all.filter(c => !c.ok).length;
  for (const c of all) console.log(line(c)); console.log(n ? `\n확인할 것이 ${n}개 있습니다.` : '\n모두 정상입니다.'); process.exitCode = n ? 1 : 0;
}
