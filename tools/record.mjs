// 사용법: node tools/record.mjs <출력.gif> [언어=en] [디자인=1] [폭x높이=1200x750]  예시 채팅으로 화면을 녹화한다. ffmpeg와 Chrome이 필요하다.
// Records the demo chat as a GIF. No account, chat log or real viewer is involved. Set TRANSLATOR=ollama to use the real local model.
import { spawn, spawnSync } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { openPage } from './browser.mjs';
const [out, my = 'en', concept = '1', size = '1200x750'] = process.argv.slice(2); if (!out) { console.error('출력 파일을 지정하세요'); process.exit(2); }
const wait = ms => new Promise(r => setTimeout(r, ms)), [width, height] = size.split('x').map(Number), port = 21000 + Math.floor(Math.random() * 19000), url = `http://localhost:${port}`;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'record-')), local = path.join(dir, 'config.json');
fs.writeFileSync(local, JSON.stringify({ concept: +concept, view: { myLang: my }, ...JSON.parse(process.env.SHOT_CONFIG || '{}') }));
const srv = spawn('node', ['server/index.mjs'], { env: { ...process.env, DEMO: '1', PORT: port, CONFIG_LOCAL: local }, stdio: 'ignore' }); let page, ok = false;
try {
  for (let i = 0; ; i++) { try { await fetch(url + '/health'); break; } catch (e) { if (i > 50) throw e; await wait(100); } }
  page = await openPage(url, { width, height }); await wait(1500);
  const key = (k, code) => page.run(`dispatchEvent(new KeyboardEvent('keydown', { key: ${JSON.stringify(k)}, code: ${JSON.stringify(code)}, bubbles: true }))`);
  const steps = [[3500, 'ArrowUp', 'ArrowUp'], [4600, 'ArrowUp', 'ArrowUp'], [6200, '1', 'Digit1'], [8200, 'ArrowUp', 'ArrowUp'], [9800, 'e', 'KeyE'], [11600, 'e', 'KeyE'], [12600, 'Escape', 'Escape']];
  const frames = [], t0 = Date.now();
  while (Date.now() - t0 < 16000) { const at = Date.now() - t0; while (steps.length && steps[0][0] <= at) await key(...steps.shift().slice(1)); const f = path.join(dir, `f${String(frames.length).padStart(4, '0')}.png`); await page.shot(f); frames.push([f, at]); await wait(Math.max(0, 125 - (Date.now() - t0 - at))); }
  fs.writeFileSync(path.join(dir, 'list.txt'), frames.map(([f, at], i) => `file '${f}'\nduration ${(((frames[i + 1]?.[1] ?? at + 1200) - at) / 1000).toFixed(3)}`).join('\n') + `\nfile '${frames.at(-1)[0]}'\n`);
  fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
  const r = spawnSync('ffmpeg', ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', path.join(dir, 'list.txt'), '-vf', 'fps=8,split[a][b];[a]palettegen=max_colors=160:stats_mode=diff[p];[b][p]paletteuse=dither=none:diff_mode=rectangle', out], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(r.stderr || r.error?.message); ok = true; console.log(`저장: ${out} ${(fs.statSync(out).size / 1048576).toFixed(1)}MB, ${frames.length}장, 화면 오류 ${page.errors.length}`);
} catch (e) { console.error('실패', e.message); } finally { await page?.close(); srv.kill(); fs.rmSync(dir, { recursive: true, force: true }); process.exit(ok ? 0 : 1); }
