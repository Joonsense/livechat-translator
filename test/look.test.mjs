// 설정의 '화면'에서 보기와 숨기기를 누르면 채팅 줄에 실제로 나타나고 사라지는지, 좁은 칸에서도 잘리지 않는지 본다.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawn } from 'node:child_process'; import { once } from 'node:events'; import { findChrome, openPage } from '../tools/browser.mjs';
const sleep = ms => new Promise(r => setTimeout(r, ms)), chrome = findChrome();
const until = async (f, what) => { for (const t0 = Date.now(); Date.now() - t0 < 15000; await sleep(50)) if (await f()) return; assert.fail('기다려도 끝나지 않음: ' + what); };
// 화면 안에서 돈다. 고르지 않은 채팅 한 줄에서 무엇이 보이는지 잰다.
function look(name) {
  const e = [...document.querySelectorAll('#feed .msg.chat:not(.on)')].find(x => x.querySelector('.who b').textContent === name); if (!e) return null;
  const box = s => { const r = e.querySelector(s)?.getBoundingClientRect(); return r?.width > 1 && r.height > 1 ? r : null; }, who = box('.who'), flag = box('.lng .flag'), time = box('time'), src = box('.src'), ko = box('.ko');
  const hit = (a, b) => !!a && !!b && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
  return { time: !!time, src: !!src, flag: !!flag, lang: !!box('.lng span:last-child'), cut: !!flag && flag.right > who.right + 1, over: hit(time, src) || hit(time, ko) };
}
test("설정의 '화면'이 디자인 3안의 채팅 줄에 그대로 먹는다", { skip: !chrome && '크롬이 없어 건너뜀', timeout: 60000 }, async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'look-')), port = 21000 + Math.floor(Math.random() * 19000), base = `http://127.0.0.1:${port}`;
  const p = spawn(process.execPath, ['server/index.mjs'], { cwd: new URL('..', import.meta.url), env: { ...process.env, DEMO: '', TRANSLATOR: 'mock', PORT: port, CONFIG_LOCAL: path.join(dir, 'c.json'), DATA_DIR: path.join(dir, 'data') }, stdio: 'ignore' });
  t.after(async () => { if (p.exitCode === null && p.signalCode === null) { p.kill(); await once(p, 'exit'); } fs.rmSync(dir, { recursive: true, force: true }); });
  const post = (u, b) => fetch(base + u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }).then(r => r.json());
  await until(() => fetch(base + '/health').then(() => true, () => false), '서버 켜기'); await post('/api/config', { welcome: false });
  for (const [chatname, chatmessage] of [['putri.ayu', 'Bang, lagi makan apa?'], ['Анна', 'Привет из Москвы! Как дела?'], ['budi', 'Halo bang, apa kabar?']]) await post('/api/ingest', { type: 'tiktok', chatname, chatmessage });
  await until(async () => (await fetch(base + '/api/messages').then(r => r.json())).every(m => m.status === 'done'), '번역');
  const pages = await Promise.all([1, 2, 3].map(async k => { const g = await openPage(`${base}/?concept=${k}`, { chrome }); t.after(g.close); return g; }));
  const see = async (g, want, at) => { let r; await until(async () => { r = await g.run(`(${look})('Анна')`); return r && Object.entries(want).every(([k, v]) => r[k] === v); }, at + ' ' + JSON.stringify(want)).catch(e => { e.message += ' 실제: ' + JSON.stringify(r); throw e; }); };
  for (const my of ['ko', 'en']) for (const [w, h] of [[1440, 900], [1024, 700]]) {
    await post('/api/config', { view: { myLang: my } }); for (const g of pages) await g.size(w, h);
    for (const off of ['', 'time', 'src', 'flag', 'lang']) {
      await post('/api/config', { view: { time: off !== 'time', src: off !== 'src', flag: off !== 'flag', lang: off !== 'lang' } });
      await Promise.all(pages.map((g, i) => see(g, { time: off !== 'time', src: off !== 'src', ...(i < 2 && { flag: off !== 'flag', lang: off !== 'lang' }) /* 3안은 나라별 칸의 머리에 있다 */, cut: false, over: false }, `${i + 1}안 ${my} ${w}x${h} ${off || '모두 보기'}`)));
    }
  }
  // 큰 선물 알림은 채팅 목록 위에만 뜬다. 떠 있는 채로 다른 화면으로 가도, 다른 화면에서 새로 와도 글자를 가리지 않는다.
  const all = f => Promise.all(pages.map(f)), gift = n => post('/api/ingest', { type: 'tiktok', chatname: n, chatmessage: '', hasDonation: '500 coins' }), big = `!!document.querySelector('#big .take')?.getClientRects().length`;
  await sleep(1000); // 화면은 열린 직후 잠깐 알림을 막는다. 지난 선물이 다시 울리지 않게 하려는 것이다
  await gift('first'); await all(g => until(() => g.run(big), '방송 화면의 큰 알림'));
  // 고른 선물 줄도 선물 색을 유지해 흰 글자가 읽힌다
  await all(async g => { await g.run(`document.querySelector('#feed .msg.gift').click()`); await until(() => g.run(`(e => !!e && getComputedStyle(e).backgroundColor === 'rgb(0, 0, 0)')(document.querySelector('#feed .msg.gift.on'))`), '고른 선물의 바탕색'); }); await all(g => g.run(`document.querySelector('nav [data-view=stats]').click()`)); await all(async g => assert.equal(await g.run(big), false));
  await gift('second'); await all(g => until(() => g.run(`document.querySelector('#small').textContent.includes('second')`), '다른 화면의 작은 알림')); await all(async g => assert.equal(await g.run(big), false));
  for (const g of pages) assert.deepEqual(g.errors, []);
});
