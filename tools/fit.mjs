// 사용법: node tools/fit.mjs [언어들=ko,en,ja,zh,es,id,ar] [찍을 화면들=es/1/1024x700/stats,...] [폴더=evidence]
// 언어를 하나나 둘씩 나눠 서너 개를 함께 돌리면 금방 끝난다. 예: ko,en 과 ja,zh 와 es,id 와 ar
// 예시 모드로 한 번만 띄워 언어, 디자인 3안, 두 크기, 화면 다섯 개를 차례로 돌며 잘리거나 두 줄이 된 단추와 넘친 글을 찾는다.
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import WebSocket from 'ws';
const [langs = 'ko,en,ja,zh,es,id,ar', shots = '', dir = 'evidence'] = process.argv.slice(2), want = new Set(shots.split(',').filter(Boolean)), SIZES = ['1440x900', '1024x700'], VIEWS = ['live', 'gift', 'stats', 'me', 'set'];
const chrome = [process.env.CHROME, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'].find(p => p && fs.existsSync(p));
if (!chrome) { console.error('Chrome이 없어 화면을 볼 수 없습니다'); process.exit(3); }
const wait = ms => new Promise(r => setTimeout(r, ms)), port = 21000 + Math.floor(Math.random() * 19000), url = `http://localhost:${port}`, tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fit-'));
const srv = spawn('node', ['server/index.mjs'], { env: { ...process.env, DEMO: '1', PORT: port, CONFIG_LOCAL: path.join(tmp, 'c.json') }, stdio: 'ignore' }); let c;
const finish = code => { c?.kill(); srv.kill(); process.exit(code); }; setTimeout(() => { console.error('시간 초과'); finish(1); }, 170000);

// 화면 안에서 돈다. 일부러 줄임표를 쓰는 이름과 채팅은 빼고 본다.
function look() {
  const out = [], seen = e => e.checkVisibility() && e.getClientRects().length, name = e => `${e.tagName.toLowerCase()}${e.id ? '#' + e.id : ''}${typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\s+/).join('.') : ''} "${e.textContent.trim().slice(0, 50)}"`;
  const lines = e => { const r = document.createRange(); r.selectNodeContents(e); return new Set([...r.getClientRects()].filter(x => x.width > 1).map(x => Math.round(x.bottom / 12))).size; };
  for (const e of document.querySelectorAll('nav button,.seg button,.inline button,.btn,.primary,#setsw,#jump,#status,.top h1,.ask1,thead th,time')) if (seen(e) && !e.querySelector('img') && lines(e) > 1) out.push('두 줄 ' + name(e));
  const skip = '.who b,.askwho b,.person,.tk-name,.note b,#gifts span,#feed,.lanebody,#feed *,#answers *,.askko,option,svg *,.mini *,.fx *,.pf';
  for (const e of document.querySelectorAll('body *')) { if (e.matches(skip) || !seen(e) || !e.textContent.trim()) continue;
    if (e.scrollWidth > e.clientWidth + 1 && e.clientWidth && getComputedStyle(e).display !== 'inline' && !['auto', 'scroll'].includes(getComputedStyle(e).overflowX)) { if (![...e.children].some(k => k.scrollWidth > k.clientWidth + 1 && k.clientWidth && !k.matches(skip))) out.push(`넘침 ${e.scrollWidth}>${e.clientWidth} ` + name(e)); }
    const r = e.getBoundingClientRect(); if ((r.right > innerWidth + 1 || r.left < -1) && !e.closest('#feed,#gifts,#sums')) out.push('화면 밖 ' + name(e)); }
  for (const row of document.querySelectorAll('.top,.pbar,.sbar,.screen li,.tbl li,.givers li,.log li,.phead,.inline')) { const k = [...row.children].filter(e => seen(e) && getComputedStyle(e).position !== 'absolute').map(e => [e, e.getBoundingClientRect()]).sort((a, b) => a[1].left - b[1].left); for (let i = 1; i < k.length; i++) if (k[i - 1][1].right > k[i][1].left + 1 && k[i - 1][1].bottom > k[i][1].top + 1 && k[i][1].bottom > k[i - 1][1].top + 1) out.push('겹침 ' + name(k[i - 1][0]) + ' / ' + name(k[i][0])); }
  const bar = document.querySelector('.pbar'); if (seen(bar) && bar.offsetHeight > 50 && document.body.dataset.concept !== '3') out.push( // 3안은 칸이 좁아 원래 두 줄이다
'바로 읽기 단추 줄이 두 줄');
  return [...new Set(out)];
}
try {
  for (let i = 0; ; i++) try { await fetch(url + '/health'); break; } catch (e) { if (i > 50) throw e; await wait(100); }
  c = spawn(chrome, ['--headless=new', '--disable-gpu', '--no-first-run', '--hide-scrollbars', `--user-data-dir=${tmp}`, '--remote-debugging-port=0', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const dbg = await new Promise((ok, no) => { let s = ''; c.stderr.on('data', d => { s += d; const m = s.match(/ws:\/\/127\.0\.0\.1:(\d+)\//); if (m) ok(m[1]); }); c.on('exit', () => no(new Error('Chrome이 바로 꺼짐'))); });
  let page; for (let i = 0; !page && i < 50; i++) { page = (await fetch(`http://127.0.0.1:${dbg}/json/list`).then(r => r.json())).find(x => x.type === 'page'); if (!page) await wait(100); }
  const ws = new WebSocket(page.webSocketDebuggerUrl), jobs = new Map(), errors = []; let id = 0; await new Promise((ok, no) => { ws.on('open', ok); ws.on('error', no); });
  ws.on('message', d => { const m = JSON.parse(d), j = jobs.get(m.id); if (j) { jobs.delete(m.id); m.error ? j[1](new Error(m.error.message)) : j[0](m.result); } if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); });
  const cmd = (method, params = {}) => new Promise((ok, no) => { jobs.set(++id, [ok, no]); ws.send(JSON.stringify({ id, method, params })); }), run = async s => { const r = await cmd('Runtime.evaluate', { expression: s, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description); return r.result.value; };
  const set = b => fetch(url + '/api/config', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) });
  await cmd('Runtime.enable'); await cmd('Page.navigate', { url }); await wait(1500);
  const found = new Map(); let n = 0;
  for (const l of langs.split(',')) {
    await set({ view: { myLang: l } }); for (let i = 0; i < 50 && await run('document.documentElement.lang + document.documentElement.dir') !== (['ko', 'en', 'ja', 'zh', 'es', 'id'].includes(l) ? l : 'en') + (l === 'ar' ? 'rtl' : 'ltr'); i++) await wait(50); await wait(500);
    for (const k of [1, 2, 3]) for (const v of VIEWS) {
      if (v === VIEWS[0]) await run(`document.querySelector('nav [data-view=set]').click(); document.querySelector('.cpt${k}').click();`); await run(`document.querySelector('nav [data-view=${v}]').click()`); await wait(['gift', 'stats', 'me', 'set'].includes(v) ? 140 : 60);
      for (const size of SIZES) {
        const [width, height] = size.split('x').map(Number); await cmd('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }); await wait(40); n++;
        for (const x of await run(`(${look})()`)) { const key = `${l} ${v} ${x}`; found.set(key, [...(found.get(key) || []), `${k}안 ${size}`]); }
        for (const w of want) { const [a, b, s, view, at] = w.split('/'); if (a !== l || +b !== k || s !== size || view !== v) continue; // 다섯째 자리는 끌어 내릴 곳의 선택자
          if (at) await run(`document.querySelector(${JSON.stringify(at)})?.scrollIntoView()`); await wait(at ? 150 : 0); const f = path.join(dir, `i18n-${l}-${v}${at ? '-' + at.replace(/\W/g, '') : ''}-${b}-${width}.png`); fs.writeFileSync(f, Buffer.from((await cmd('Page.captureScreenshot', { format: 'png' })).data, 'base64')); }
      }
    }
  }
  for (const [k, where] of found) console.log(k, '|', where.join(', ')); for (const e of new Set(errors)) console.log('오류', e);
  console.log(`${n}번 보고 ${found.size}가지, 화면 오류 ${errors.length}개`); finish(found.size || errors.length ? 1 : 0);
} catch (e) { console.error(e); finish(1); }
