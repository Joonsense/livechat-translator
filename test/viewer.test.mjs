// 시청자 한 줄 정보, 이름 읽기, 이름을 부르는 답변, 채팅이 몰릴 때의 자리.
import test from 'node:test'; import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawn } from 'node:child_process'; import { once } from 'node:events';
import { readName, callName, nameLang } from '../server/names.mjs'; import { suggest } from '../server/phrasebook.mjs'; import { safe } from '../server/ai.mjs'; import { Store } from '../server/store.mjs'; import { MY } from '../server/mylang.mjs'; import { NONAME } from '../server/region.mjs'; import { findChrome, openPage } from '../tools/browser.mjs';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, what, ms = 15000) => { const t0 = Date.now(); for (;;) { const r = await f(); if (r) return r; if (Date.now() - t0 > ms) assert.fail('기다려도 끝나지 않음: ' + what); await sleep(30); } };

/* ---------- 이름 ---------- */
test('이름을 내 언어로 소리 나는 대로 적는다', () => {
  for (const [name, lang, want] of [['putri.ayu', 'id', '뿌뜨리 아유'], ['putri.ayu', 'en', '뿌뜨리 아유'], ['PutriAyu', 'en', '뿌뜨리 아유'], ['rizky_jkt', 'id', '리즈끼'], ['dimas88', 'id', '디마스'], ['mike_nyc', 'en', '마이크'], ['José Luis', 'es', '호세 루이스'], ['Анна', 'ru', '안나'], ['さくら', 'ja', '사쿠라'], ['小林', 'zh', '샤오린']]) assert.equal(readName(name, lang)?.say, want, name);
  assert.equal(readName('Анна', 'ru', 'en').say, 'Anna'); assert.match(readName('새벽감자', 'ko', 'en').say, /^[A-Z][a-z]+$/);
});
test('규칙으로 읽을 수 없는 이름은 원래대로 둔다', () => {
  for (const [name, lang, my] of [['fahad_ksa', 'ar'], ['محمد', 'ar'], ['小林', 'ja'], ['xXx_99', 'en'], ['made in china', 'en'], ['새벽감자', 'ko'], ['putri.ayu', 'id', 'en'], ['😀', 'none'], ['', 'en']]) assert.equal(readName(name, lang, my), null, name);
  assert.deepEqual(callName('fahad_ksa', 'ar'), { text: 'fahad_ksa', say: 'fahad_ksa' }); assert.equal(nameLang('en', 'id'), 'id'); assert.equal(nameLang('ru', 'id'), 'ru'); assert.equal(nameLang('en', ''), 'en');
});
test('욕설이 든 이름과 이름이 아닌 아이디는 부르지 않는다', () => { for (const n of ['fuck_you', 'f.u.c.k', 'sh1thead', 'xXfuckXx', 'si kontol', '씨발놈', 'user8273645', '😀😀', '12345', 'www.spam.com', 'a'.repeat(60)]) assert.equal(callName(n, 'en'), null, n); });

/* ---------- 답변 ---------- */
test('다시 온 사람에게는 이름을 부르며 반기는 답변이 맨 앞이고, 답변은 그대로 3개다', () => {
  const m = { kind: 'chat', lang: 'id', text: 'lagi makan apa', ko: '', back: true }, call = callName('putri.ayu', 'id'), r = suggest(m, { call }), n = r.filter(x => x.mode === 'native');
  assert.deepEqual([n.length, r.length], [3, 6]); assert.deepEqual([n[0].hi, n[0].text, n[0].say, n[0].ko], [true, 'Putri Ayu! Senang kamu datang lagi!', '뿌뜨리 아유! 서낭 까무 다땅 라기!', '뿌뜨리 아유 님, 또 와줘서 반가워요!']);
  assert.match(n[1].text, /yang enak/, '물어본 것에 대한 답이 바로 뒤에 온다'); assert.equal(r.filter(x => x.hi).length, 2); assert.ok(!suggest(m).some(x => x.hi), '처음 온 사람에게는 내지 않는다');
  for (const my of MY) for (const lang of MY.filter(l => l !== my)) { const a = suggest({ ...m, lang, text: 'zzz' }, { my, call: callName('putri.ayu', 'id', my) }), b = a.filter(x => x.mode === 'native'); assert.equal(a.length, suggest({ ...m, lang, text: 'zzz' }, { my }).length, `${my} ${lang}`); if (!b.length) continue; /* 발음 규칙이 없어 준비된 답변도 없는 언어 */ assert.equal(b.length, 3, `${my} ${lang}`); assert.equal(new Set(b.map(x => x.text)).size, 3); assert.ok(b[0].hi && b[0].say && b[0].ko, `${my} ${lang}`); assert.equal(safe({}, a).length, a.length, `${my} ${lang}`); }
});
test('무례한 말, 개인정보 질문, 작별에는 반기지 않고, 검사에 걸린 이름은 빼고 낸다', () => {
  const call = callName('putri', 'id'); for (const text of ['you are stupid', 'how old are you?', 'bye']) assert.ok(!suggest({ kind: 'chat', lang: 'en', text, ko: '', back: true }, { call }).some(x => x.hi), text);
  const r = suggest({ kind: 'chat', lang: 'en', text: 'hello', ko: '', back: true }, { call, ok: x => safe({ bannedWords: ['putri'] }, [x]).length > 0 }); assert.equal(r.length, 6); assert.ok(!r.some(x => x.hi));
});

/* ---------- 기록 ---------- */
const row = (id, ts, o = {}) => ({ id, ts, platform: 'tiktok', name: 'putri.ayu', lang: 'id', kind: 'chat', text: 'Halo', ko: '안녕', to: 'ko', amount: '', ...o }), T = 1e12, DAY = 864e5;
test('몇 번째 방송인지, 선물 합계, 지난번에 한 말을 기록에서 읽는다', () => {
  const s = new Store(null), gift = (id, ts, amount) => row(id, ts, { kind: 'gift', text: '', ko: '', amount }); s.add(row('1', T)); assert.equal(s.about(row('1', T)), null, '견줄 앞선 방송이 없으면 처음 왔다고 하지 않는다');
  s.add(row('2', T + 1, { text: 'Bang, lagi makan apa?', ko: '형, 지금 뭐 먹어요?' })); s.add(row('3', T + 2, { text: '😀', ko: '😀', lang: 'none' })); s.add(gift('4', T + 3, '50 coins')); s.add(row('5', T + DAY, { text: 'zzz' })); s.add(row('6', T + 2 * DAY));
  assert.deepEqual(s.about(row('6')), { visits: 3, sums: [{ sum: 50, unit: 'coins', n: 1 }], said: '안녕' }); assert.equal(s.usualLang(row('6')), 'id');
  const g = gift('7', T + 2 * DAY + 1, '30 coins'); s.add(g); assert.deepEqual(s.about(g, 'ko', true).sums, [{ sum: 80, unit: 'coins', n: 2 }]); assert.equal(s.about(row('8')).sums[0].sum, 80, '선물 뒤의 채팅에도 이어진다'); assert.equal(s.about(row('6'), 'en').said, 'zzz', '다른 언어로 옮긴 글이면 원문을 보인다');
  const fresh = row('9', T + 2 * DAY + 2, { name: 'budi' }); s.add(fresh); assert.deepEqual(s.about(fresh), { visits: 1, sums: [], said: '' });
  s.use(row('6'), { lang: 'id', text: 'x', ko: '뿌뜨리 아유 님, 또 와줘서 반가워요!', plain: '또 와줘서 반가워요!', by: 'ready', hi: true }, 'ko'); assert.ok(s.greeted(row('6'))); assert.ok(!s.greeted(fresh)); assert.deepEqual(s.past('ko'), ['또 와줘서 반가워요!'], '통계와 말투 참고에는 이름을 남기지 않는다'); s.hiAt = null; assert.ok(s.greeted(row('6')), '다시 켜도 기억한다');
  s.wipe(); s.add(row('10', T)); assert.equal(s.about(row('10', T)), null, '지운 기록은 남지 않는다'); s.close();
});

async function server(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'viewer-')), port = 21000 + Math.floor(Math.random() * 19000), base = `http://127.0.0.1:${port}`;
  const p = spawn(process.execPath, ['server/index.mjs'], { cwd: new URL('..', import.meta.url), env: { ...process.env, DEMO: '', TRANSLATOR: 'mock', PORT: port, CONFIG_LOCAL: path.join(dir, 'c.json'), DATA_DIR: path.join(dir, 'data') }, stdio: 'ignore' });
  t.after(async () => { if (p.exitCode === null && p.signalCode === null) { p.kill(); await once(p, 'exit'); } fs.rmSync(dir, { recursive: true, force: true }); });
  const get = u => fetch(base + u).then(r => r.json()), post = (u, b = {}) => fetch(base + u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }).then(r => r.json()), send = (chatname, chatmessage, o = {}) => post('/api/ingest', { type: 'tiktok', chatname, chatmessage, ...o });
  await until(() => get('/health').then(() => true, () => false), '서버 켜기'); return { base, get, post, send, one: async id => until(async () => { const m = (await get('/api/messages')).find(x => x.id === id); return m?.status === 'done' && m; }, '번역') };
}
test('서버: 다시 온 사람을 알아보고, 한 번 이름을 불러 준 뒤에는 되풀이하지 않는다', async t => {
  const a = await server(t); await a.send('putri.ayu', 'Love from Jakarta', { hasDonation: '50 coins' }); await a.one((await a.send('putri.ayu', 'Bang, lagi makan apa?')).id); await a.post('/api/broadcast');
  const m = await a.one((await a.send('putri.ayu', 'hello bro')).id), hi = m.replies[0]; assert.deepEqual([m.sound, m.about], ['뿌뜨리 아유', { visits: 2, sums: [{ sum: 50, unit: 'coins', n: 1 }], said: '형, 지금 뭐 먹어요?' }]); assert.ok(hi.hi); assert.match(hi.say, /^뿌뜨리 아유! /);
  const x = await a.one((await a.send('budi', 'where are you from bro?')).id); assert.equal(x.about.visits, 1); assert.ok(!x.replies.some(r => r.hi)); const z = await a.one((await a.send(NONAME, 'hello there')).id); assert.deepEqual([z.about, z.back, z.sound], [null, false, '']);
  assert.equal((await a.post('/api/used', { id: m.id, text: hi.text })).ok, true); const again = await a.one((await a.send('putri.ayu', 'what are you eating?')).id); assert.ok(!again.replies.some(r => r.hi)); assert.equal(again.replies.length, 6);
});

/* ---------- 채팅이 몰릴 때 ---------- */
// 화면 안에서 돈다. 매 프레임 단추와 답변의 자리, 읽던 줄의 높이를 잰다.
function meter() {
  const box = e => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(n => Math.round(n * 10) / 10).join(' '); }, S = window.meter = { first: null, moved: [], frames: 0, chats: new Set(), line: null, jumps: [] };
  const look = () => {
    const a = [...document.querySelectorAll('#answers .ans')], now = [...document.querySelectorAll('[data-mode]'), ...a].map(box).join(' | '); S.frames++;
    S.chats.add(document.querySelector('.askwho')?.textContent + document.querySelector('.askko')?.textContent);
    if (a.length === 3) { S.first ??= now; if (now !== S.first && S.moved.length < 5) S.moved.push(now); } else if (S.first && S.moved.length < 5) S.moved.push(`답변 ${a.length}개`);
    for (const e of a) { const r = e.getBoundingClientRect(), s = e.querySelector('.say').getBoundingClientRect(); if (r.bottom > innerHeight + 1 || s.bottom > r.bottom + 1 || s.top < r.top - 1) S.moved.length < 5 && S.moved.push('답변이 잘림 ' + e.textContent); }
    if (S.line) { const e = document.querySelector(`#feed [data-id="${S.line.id}"]`), y = e ? e.getBoundingClientRect().top : null; if (y === null || Math.abs(y - S.line.y) > 1.5) S.jumps.length < 5 && S.jumps.push(`${S.line.y} -> ${y}`); }
    requestAnimationFrame(look);
  }; look();
}
// 위로 올려 옛 채팅을 읽기 시작한다
async function readUp() {
  const b = [...document.querySelectorAll('.lanebody'), document.querySelector('#feed')].filter(e => e.scrollHeight > e.clientHeight + 400).sort((x, y) => y.scrollHeight - x.scrollHeight)[0]; if (!b) return false;
  b.scrollTop -= 330; await new Promise(r => setTimeout(r, 200)); const top = b.getBoundingClientRect().top, e = [...b.children].find(x => x.getBoundingClientRect().top >= top); window.meter.line = { id: e.dataset.id, y: e.getBoundingClientRect().top }; return true;
}
const TALK = [['tiktok', 'putri.ayu', 'Bang, lagi makan apa?'], ['youtube', 'Анна', 'Привет из Москвы! Как дела?'], ['twitch', 'mike_nyc', 'where are you from bro? I have been watching this stream for a very long time and I really love the way you talk about food every single day'], ['tiktok', 'fahad_ksa', 'مرحبا من السعودية'], ['youtube', '小林', '你好，你在吃什么？'], ['youtube', 'さくら', 'こんにちは！初めて見ました'], ['chzzk', '새벽감자', '안녕하세요 오늘 처음 왔어요'], ['twitch', 'a_very_long_viewer_name_that_never_ends_2026', 'This looks so good'], ['kick', 'José Luis', '¿Qué estás comiendo amigo?'], ['instagram', 'dimas88', 'bye'], ['tiktok', 'lena_v', 'nice']];
const chrome = findChrome();
test('초당 10개씩 1분: 언어 단추와 답변 3개의 좌표가 변하지 않고, 읽던 줄이 튀지 않는다', { skip: !chrome && '크롬이 없어 건너뜀', timeout: 110000 }, async t => {
  const a = await server(t), SEC = Number(process.env.FLOOD_SEC) || 60, sizes = (process.env.FLOOD_SIZES || '1440x900,1024x700,1024x700').split(',').map(s => s.split('x').map(Number)); // 다른 크기로 재려면 FLOOD_SIZES
  for (const [type, n, x] of TALK) await a.send(n, x, { type }); await a.send('putri.ayu', '', { hasDonation: '1,250 coins' }); await a.post('/api/broadcast'); await a.send('putri.ayu', 'Halo bang, apa kabar?');
  const pages = await Promise.all([1, 2, 3].map(async k => { const p = await openPage(`${a.base}/?concept=${k}`, { width: sizes[k - 1][0], height: sizes[k - 1][1], chrome }); t.after(p.close); return p; }));
  for (const p of pages) { await until(() => p.run("document.fonts.status === 'loaded' && document.querySelectorAll('#answers .ans').length === 3"), '첫 답변'); await sleep(300); await p.run(`(${meter})()`); }
  const t0 = Date.now(); let sent = 0; const reading = new Set();
  while (sent < SEC * 10) {
    await sleep(Math.max(0, t0 + sent * 100 - Date.now())); const [type, n, x] = TALK[sent % TALK.length], who = sent % 3 ? n : n + sent;
    await a.send(who, `${x} ${sent}`, { type, ...(sent % 13 === 5 && { chatmessage: '', hasDonation: `${sent} coins` }), ...(sent % 47 === 9 && { chatmessage: '', event: 'new_follower' }) }); sent++;
    if (sent % 10 === 0 && sent >= SEC * 2) for (const p of pages) if (!reading.has(p) && await p.run(`(${readUp})()`)) reading.add(p);
  }
  const took = (Date.now() - t0) / 1000; await sleep(1500); assert.ok(took < SEC * 1.2, `초당 10개를 지키지 못함 ${took}초`);
  for (const [i, p] of pages.entries()) {
    const r = await p.run('({ ...window.meter, chats: window.meter.chats.size })'), at = `${i + 1}안 ${sizes[i].join('x')}`; t.diagnostic(`${at}: ${r.frames}번 재는 동안 바로 읽기의 채팅 ${r.chats}개`);
    assert.ok(r.first && r.frames > SEC * 5, at + ' 재지 못함'); assert.ok(r.chats > SEC / 6, at + ' 바로 읽기가 바뀌지 않음'); assert.deepEqual(r.moved, [], `${at} 자리가 움직임. 처음: ${r.first}`); assert.ok(reading.has(p), at + ' 읽던 줄을 재지 못함'); assert.deepEqual(r.jumps, [], at + ' 읽던 줄이 튐'); assert.deepEqual(p.errors, [], at + ' 화면 오류');
  }
});
