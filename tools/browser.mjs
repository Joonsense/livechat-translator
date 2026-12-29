// 이 컴퓨터의 크롬을 화면 없이 띄워 페이지를 열고, 그 안에서 코드를 돌리거나 사진을 찍는다. 시험에서 쓴다.
import { spawn } from 'node:child_process'; import { once } from 'node:events'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import WebSocket from 'ws';
const wait = ms => new Promise(r => setTimeout(r, ms));
export const findChrome = () => [process.env.CHROME, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(p => p && fs.existsSync(p));
export async function openPage(url, { width = 1440, height = 900, chrome = findChrome() } = {}) {
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'page-')), c = spawn(chrome, ['--headless=new', '--disable-gpu', '--no-first-run', '--hide-scrollbars', ...(process.getuid?.() === 0 ? ['--no-sandbox'] : []), `--user-data-dir=${prof}`, '--remote-debugging-port=0', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  let sock; const close = async () => { sock?.terminate(); if (c.exitCode === null && c.signalCode === null) { const gone = once(c, 'exit'), hard = setTimeout(() => c.kill('SIGKILL'), 3000); c.kill(); await gone; clearTimeout(hard); } c.stderr.destroy(); /* 늦게 꺼지는 자식 프로세스가 붙들고 있으면 시험이 끝나지 않는다 */ fs.rmSync(prof, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); };
  try {
    const dbg = await new Promise((ok, no) => { let s = ''; c.stderr.on('data', d => { s += d; const m = s.match(/ws:\/\/127\.0\.0\.1:(\d+)\//); if (m) ok(m[1]); }); c.on('error', no); c.on('exit', () => no(new Error('Chrome이 바로 꺼짐'))); setTimeout(() => no(new Error('Chrome이 켜지지 않음')), 20000).unref(); });
    let page; for (let i = 0; !page && i < 50; i++) { page = (await fetch(`http://127.0.0.1:${dbg}/json/list`).then(r => r.json())).find(x => x.type === 'page'); if (!page) await wait(100); }
    const ws = sock = new WebSocket(page.webSocketDebuggerUrl), jobs = new Map(), errors = []; let id = 0; await once(ws, 'open'); ws.on('error', () => {});
    ws.on('message', d => { const m = JSON.parse(d), j = jobs.get(m.id); if (j) { jobs.delete(m.id); m.error ? j[1](new Error(m.error.message)) : j[0](m.result); } if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map(a => a.description || a.value).join(' ')); });
    const cmd = (method, params = {}) => new Promise((ok, no) => { const n = ++id, late = setTimeout(() => { jobs.delete(n); no(new Error(`화면이 10초 동안 답하지 않음: ${method} ${String(params.expression || '').slice(0, 60)}`)); }, 10000); jobs.set(n, [r => { clearTimeout(late); ok(r); }, e => { clearTimeout(late); no(e); }]); ws.send(JSON.stringify({ id, method, params })); });
    const run = async s => { const r = await cmd('Runtime.evaluate', { expression: s, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
    const size = (width, height) => cmd('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    await cmd('Runtime.enable'); await cmd('Page.enable'); await size(width, height); await cmd('Page.navigate', { url });
    return { run, cmd, size, errors, close, shot: async f => fs.writeFileSync(f, Buffer.from((await cmd('Page.captureScreenshot', { format: 'png' })).data, 'base64')) };
  } catch (e) { await close(); throw e; }
}
