// 화면 문구. 코드에 한글이 남지 않았는지, 언어 파일끼리 빠진 것이 없는지, 서버가 내 언어로 말하는지 본다.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawn } from 'node:child_process'; import { once } from 'node:events';
import { FILES, words, uiLang, useLang, t, common } from '../public/js/i18n.js'; import { LG, PF, STORED } from '../public/js/ui.js'; import { parseAmount } from '../public/js/streak.js';
import { DB } from '../server/db.mjs'; import { insight } from '../server/insight.mjs'; import { seedHistory } from '../server/demo.mjs'; import { NONAME } from '../server/region.mjs'; import { normalize } from '../server/normalize.mjs'; import { MY } from '../server/mylang.mjs'; import { localize } from '../server/operator.mjs';

const ROOT = new URL('..', import.meta.url), PUB = new URL('public/', ROOT), HANGUL = /[\u1100-\u11ff\u3130-\u318f\uac00-\ud7a3]/;
const text = f => fs.readFileSync(new URL(f, ROOT), 'utf8'), book = Object.fromEntries(FILES.map(l => [l, JSON.parse(text(`public/lang/${l}.json`))])), keys = Object.keys(book.ko);
// 주석을 지운다. 글과 정규식 안의 //는 주석이 아니므로 앞뒤를 보고 가린다. '화면 촬영용' 줄은 예시라서 뺀다.
export const bare = (s, ext) => ext === '.html' ? s.replace(/<!--[\s\S]*?-->/g, '') : ext === '.css' ? s.replace(/\/\*[\s\S]*?\*\//g, '')
  : s.split('\n').filter(l => !/\/\/ 화면 촬영용/.test(l)).join('\n').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[\s;{})])\/\/ ?[^\n]*/g, '$1');
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(new URL(e.name + '/', d)) : [new URL(e.name, d)]);
const screens = walk(PUB).filter(f => /\.(js|html|css)$/.test(f.pathname));

test('화면 코드에 한글이 직접 남아 있지 않다', () => {
  assert.ok(screens.length > 15); const left = [];
  for (const f of screens) bare(fs.readFileSync(f, 'utf8'), path.extname(f.pathname)).split('\n').forEach(l => { const m = l.match(/.{0,30}[\u1100-\u11ff\u3130-\u318f\uac00-\ud7a3].{0,30}/); if (m) left.push(`${path.basename(f.pathname)}: ${m[0]}`); });
  assert.deepEqual(left, [], '화면 문구는 public/lang 에 넣는다');
});
test('한글 검사는 남은 문구를 실제로 잡아내고, 주석과 촬영용 예시는 넘긴다', () => {
  for (const s of ["x = '저장';", "toast('다시'); // 설명", 'a = `${n}번`;', "u = 'https://a.b'; y = '저장';"]) assert.match(bare(s, '.js'), HANGUL, s);
  for (const s of ['// 설명', 'x = 1; // 설명', '/* 설명\n 둘째 줄 */', "f('새벽 감자'); // 화면 촬영용", "u = 'https://a.b'; // 설명"]) assert.doesNotMatch(bare(s, '.js'), HANGUL, s);
  assert.match(bare("a::before{content:'보기'}/* 설명 */", '.css'), HANGUL); assert.match(bare('<b>보기</b>', '.html'), HANGUL);
});

// 자리 표시({n}, {n:..|..}의 이름)만 뽑는다
const slots = s => [...new Set([...s.matchAll(/\{(\w+)/g)].map(m => m[1]))].sort();
test('언어 파일: 열쇠와 자리 표시가 모두 같고 빈 문구가 없다', () => {
  for (const l of FILES) {
    assert.deepEqual(Object.keys(book[l]).filter(k => !(k in book.ko)), [], l + ' 남는 열쇠'); assert.deepEqual(keys.filter(k => !(k in book[l])), [], l + ' 빠진 열쇠');
    for (const k of keys) {
      const s = book[l][k]; if (k !== 'gap') assert.ok(s.trim(), `${l} ${k} 비어 있음`); assert.equal((s.match(/\*/g) || []).length, (book.ko[k].match(/\*/g) || []).length, `${l} ${k} 굵게`);
      if (!/^(hint\.slot|hour\.)/.test(k)) assert.deepEqual(slots(s), slots(book.ko[k]), `${l} ${k} 자리 표시`); if (l !== 'ko') assert.doesNotMatch(s, HANGUL, `${l} ${k}`); assert.doesNotMatch(s, /·/, `${l} ${k}`);
      for (const [, forms] of s.matchAll(/\{\w+:([^{}]*)\}/g)) assert.equal(forms.split('|').length, 2, `${l} ${k}`);
    }
    assert.equal(book[l]['csv.head'].split(',').length, 12, l);
  }
});
test('코드가 부르는 열쇠는 모두 있고, 쓰지 않는 열쇠는 없다', () => {
  const code = [...screens.filter(f => /\.(js|html)$/.test(f.pathname)), ...walk(new URL('server/', ROOT))].map(f => fs.readFileSync(f, 'utf8')).join('\n');
  // 열쇠처럼 생긴 글자는 모두 쓰인 것으로 보고, 이름을 이어 붙이는 `앞.${...}.뒤`는 모양으로 맞춘다
  const said = new Set([...code.matchAll(/['"`]([a-z][\w]*(?:\.[\w]+)*)['"`]/g)].map(m => m[1])), made = [...code.matchAll(/`([a-z][\w.]*\.(?:\$\{[^`}]*\}[\w.]*)+)`/g)].map(m => new RegExp('^' + m[1].replaceAll('.', '\\.').replace(/\$\{[^}]*\}/g, '\\w+') + '$'));
  const called = [...code.matchAll(/\bt\('([^']+)'/g), ...code.matchAll(/data-t(?:-label|-w)?="([^"]+)"/g), ...code.matchAll(/\bparts\('([^']+)'/g)].flatMap(m => m[1].split(' ')); called.forEach(k => said.add(k));
  assert.ok(called.length > 100); assert.deepEqual(called.filter(k => !(k in book.ko)), []); assert.deepEqual(keys.filter(k => !said.has(k) && !made.some(r => r.test(k))), []);
});
test('표에 있는 이름은 언어마다 모두 있다', () => {
  for (const l of FILES) { for (const x of MY) assert.ok(book[l][`lang.${x}`], `${l} ${x}`); for (const p of Object.keys(PF)) assert.ok(book[l][`pf.${p}`], `${l} ${p}`); for (const x of Object.keys(common.ask)) assert.ok(book[l][`try.q.${x}`], `${l} ${x}`); }
  assert.deepEqual(Object.keys(common.names).sort(), [...MY].sort());
  assert.equal(STORED.noname, NONAME); assert.equal(STORED.piece, parseAmount('7')[1]); assert.equal(STORED.gift, normalize({ type: 'tiktok', chatname: 'a', chatmessage: '', event: 'gift' })?.amount ?? STORED.gift);
});

test('숫자, 날짜, 하나와 여럿을 그 언어의 모양으로 적는다', () => {
  const at = new Date(2026, 11, 26, 20, 5).getTime(), w = l => words(l);
  assert.equal(w('en').t('book.giver', { n: 1, date: 'x' }), '1 gift, last x'); assert.equal(w('en').t('book.giver', { n: 1234, date: 'x' }), '1,234 gifts, last x'); assert.match(w('es').t('gift.times', { n: 12345 }), /^12\.345 regalos$/); assert.equal(w('es').t('gift.times', { n: 1 }), '1 regalo');
  assert.equal(w('ko').clock(at), '20:05'); assert.match(w('en').clock(at), /^8:05\sPM$/); assert.equal(w('id').clock(at), '20.05'); assert.match(w('ko').day(at), /^12월 26일/); assert.match(w('en').day(at), /Dec 26/); assert.match(w('ja').date(at), /12月26日/); assert.match(w('id').date(at), /26 Des/);
  assert.equal(w('ko').clock(new Date(2026, 0, 1, 0, 5).getTime()), '00:05'); assert.equal(w('id').fixed(1.25, 1).includes(','), true); assert.equal(w('ko').pct(1, 4), '25%'); assert.equal(w('ko').pct(0, 0), '0%');
  assert.deepEqual(w('ko').parts('book.lead', { people: 1234, n: 5 }).filter(([s]) => s), [['1,234명', true], ['이 선물을 5번 보냈어요.', false]]); assert.equal(w('ko').t('book.sum', { name: '$& *a*', n: 1 }), '$& *a* 1번', '이름에 든 기호는 그대로 둔다');
});
test('화면 언어는 내 언어를 따르고, 파일이 없으면 영어다', async () => {
  assert.equal(uiLang('ja'), 'ja'); for (const l of ['ru', 'ar', 'vi', 'xx']) assert.equal(uiLang(l), 'en'); assert.equal(t('nav.set'), '설정');
  try { await useLang('ar'); assert.equal(t('nav.set'), 'Settings'); assert.equal(LG.id[0], 'Indonesian'); assert.equal(PF.youtube, 'YouTube'); await useLang('ja'); assert.equal(LG.id[0], 'インドネシア語'); } finally { await useLang('ko'); } assert.equal(LG.id[0], '인도네시아어');
  for (const f of ['index.html', 'operator.html']) { const at = new URL(f, PUB).pathname; assert.match(localize(at, 'ar'), /<html lang="en" dir="rtl" data-my="ar">/); assert.match(localize(at, 'es'), /<html lang="es" dir="ltr" data-my="es">/); }
});
test('통계 힌트와 CSV도 내 언어로 나온다', () => {
  const d = new DB(null); seedHistory(d);
  for (const l of FILES) {
    const r = insight(d, l), all = r.hints.flatMap(h => [h.label, h.text, h.basis]); assert.deepEqual(r.hints.map(h => h.data), insight(d).hints.map(h => h.data), '숫자는 언어와 상관없이 같다');
    for (const s of all) { assert.ok(s); assert.doesNotMatch(s, /undefined|NaN|[{}]|hint\./, `${l} ${s}`); if (l !== 'ko') assert.doesNotMatch(s, HANGUL, `${l} ${s}`); }
    const head = d.csv(0, false, l).split('\n')[0]; assert.equal(head, '\ufeff' + book[l]['csv.head']); if (l !== 'ko') for (const x of d.stats(0, l).topics) assert.doesNotMatch(x.label, HANGUL);
  }
  assert.ok(insight(d, 'ar').hints[0].label === book.en['hint.time']); d.close();
});

test('서버: 내 언어를 바꾸면 화면, 힌트, CSV, 운영자 안내가 함께 바뀐다', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'i18n-')), port = 21000 + Math.floor(Math.random() * 18000), base = `http://127.0.0.1:${port}`, op = `http://127.0.0.1:${port + 1}`;
  const p = spawn(process.execPath, ['server/index.mjs'], { cwd: ROOT, env: { ...process.env, DEMO: '1', PORT: port, CONFIG_LOCAL: path.join(dir, 'c.json'), DATA_DIR: path.join(dir, 'data'), OPERATOR_HOST: '127.0.0.1', OPERATOR_PORT: port + 1 }, stdio: 'ignore' });
  t.after(async () => { if (p.exitCode === null) { p.kill(); await once(p, 'exit'); } fs.rmSync(dir, { recursive: true, force: true }); });
  for (let i = 0; i < 200; i++) try { await fetch(base + '/health'); break; } catch { await new Promise(r => setTimeout(r, 50)); }
  const get = (u, headers) => fetch(u.startsWith('http') ? u : base + u, { headers }).then(r => r.text()), set = b => fetch(base + '/api/config', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }).then(r => r.json());
  assert.match(await get('/'), /<html lang="ko" dir="ltr" data-my="ko">/); await set({ operator: true, view: { myLang: 'es' } });
  assert.match(await get('/'), /<html lang="es" dir="ltr" data-my="es">/); assert.deepEqual(JSON.parse(await get('/lang/es.json')), book.es); assert.equal(JSON.parse(await get('/api/insight')).hints[0].label, book.es['hint.time']);
  for (const f of ['export', 'gifts']) assert.ok((await get(`/api/${f}.csv`)).replace('\ufeff', '').startsWith(book.es['csv.head']), f); assert.doesNotMatch(await get('/api/compare?b=1&to=2'), /"label":"[^"]*[가-힣]/);
  assert.match(await get(op + '/'), new RegExp(book.es['join.need'])); const { link } = JSON.parse(await get('/api/operator')), res = await fetch(link), cookie = res.headers.get('set-cookie').split(';')[0]; assert.match(await res.text(), new RegExp(book.es['join.go']));
  assert.match(await get(op + '/', { cookie }), /<html lang="es"/); assert.deepEqual(JSON.parse(await get(op + '/lang/es.json', { cookie })), book.es); assert.equal((await fetch(op + '/lang/es.json')).status, 401, '링크 없이는 아무것도 주지 않는다');
  await set({ view: { myLang: 'ar' } }); assert.match(await get('/'), /<html lang="en" dir="rtl" data-my="ar">/); assert.match(await get(op + '/', { cookie }), /dir="rtl"/);
});
