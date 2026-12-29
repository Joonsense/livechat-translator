import { $, h, PF, LG, flag, icon, post, get, toast, sums, clock, amt, who, money } from './ui.js'; import { t, useLang, myNow, fixed } from './i18n.js';
import { tier, times, sumText, alerts, setSound, setAlert, NOTE } from './gifts.js'; import { Streaks, total } from './streak.js'; import { isQuestion } from './question.js';
import { showStats, openViewer } from './stats.js'; import { showGifts } from './book.js'; import { showMe, showSet, openTab } from './settings.js'; import { showWelcome, startAt } from './welcome.js'; import { showConnection, lastChat } from './connect.js'; import { showRegion, reading } from './region.js'; import { showAccess } from './access.js'; import { slots } from './slots.js';
const M = new Map(), hidden = new Set(), counts = {}; let sel = null, pinned = 0, mode = 'native', S = {}, set = 'ready', chosen = null, boot = true;
const streaks = new Streaks(), many = m => streaks.get(m.id)?.n || 1; // 연속 선물은 첫 선물 한 줄에 묶는다. M에는 그 첫 선물만 들어간다
const feed = $('#feed'), lanes = () => document.body.dataset.concept === '3';
const asked = new Set(); let only = false; // 손으로 번역을 누른 채팅, 건너뛴 채팅만 보는 중인지
const scroller = m => lanes() ? lane(m.lang).lastChild : feed, end = e => e.scrollHeight - e.scrollTop - e.clientHeight < 90;
// 채팅이 몰려도 화면이 밀리지 않게 한 묶음을 다 그린 뒤 스크롤과 숫자를 한 번만 맞춘다.
const marks = new Map(), keep = box => { if (!marks.has(box)) marks.set(box, low.has(box) || end(box)); }; let fresh = false;
// 위로 올려 읽는 중이면 보던 줄을 화면의 같은 높이에 붙들어 둔다. 옛 채팅이 지워지거나, 번역이 붙어 줄이 길어지거나, 위의 단추가 두 줄이 되어도 튀지 않는다.
const boxes = () => lanes() ? [...feed.querySelectorAll('.lanebody')] : [feed], up = b => !low.has(b) && !end(b);
function steady(f) {
  const seen = boxes().filter(up).map(b => { const top = b.getBoundingClientRect().top, rows = [...b.children], i = rows.findIndex(e => e.getBoundingClientRect().bottom > top + 1); return [b, rows.slice(Math.max(0, i), i + 8).map(e => [e.dataset.id, e.getBoundingClientRect().top])]; });
  f();
  for (const [b, rows] of seen) for (const [id, y] of rows) { const e = b.querySelector(`[data-id="${id}"]`); if (!e || e.hidden) continue; const d = e.getBoundingClientRect().top - y; if (Math.abs(d) > .5) { b.scrollTop += d; pos.set(b, b.scrollTop); } break; }
}
// 줄은 300개까지 둔다. 위로 올려 읽는 동안에는 읽던 줄이 지워지지 않게 더 들고 있는다. 고른 채팅은 늘 남긴다.
function trim() { const max = boxes().some(up) ? 1500 : 300; for (const k of [...M.keys()].slice(0, Math.max(0, M.size - max))) if (k !== sel) { M.delete(k); asked.delete(k); streaks.drop(k); feed.querySelector(`[data-id="${k}"]`)?.remove(); } }
function settle() { trim(); filters(); for (const [box, stick] of marks) if (stick) down(box); else if (fresh && !lanes()) $('#jump').hidden = false; marks.clear(); fresh = false; }
// 맨 아래를 보고 있었으면 답변 칸이 커져 채팅 칸이 줄어도 마지막 채팅이 가려지지 않게 한다.
const low = new WeakSet(), pos = new WeakMap(), down = box => { low.add(box); box.scrollTop = box.scrollHeight; pos.set(box, box.scrollTop); };
const notice = b => { if (end(b)) low.add(b); else if (b.scrollTop < (pos.get(b) || 0) - 1) low.delete(b); pos.set(b, b.scrollTop); }; // 사람이 위로 올렸을 때만 놓아준다
feed.addEventListener('scroll', ({ target: b }) => notice(b), true);
const hug = () => { for (const b of boxes()) if (low.has(b)) down(b); };
// 창 너비가 바뀌면 고른 채팅의 나라 줄이 화면 밖에 남지 않게 한다.
const aim = (l, behavior) => feed.scrollTo({ left: document.documentElement.dir === 'rtl' ? Math.min(0, l.offsetLeft - feed.offsetLeft - 28) : Math.max(0, l.offsetLeft + l.offsetWidth - feed.clientWidth - feed.offsetLeft + 28), behavior });
let wide = 0; new ResizeObserver(() => { hug(); fit(); reveal(); if (wide !== feed.clientWidth) { wide = feed.clientWidth; if (lanes() && M.has(sel)) aim(lane(M.get(sel).lang), 'auto'); } }).observe(feed); document.fonts.ready.then(hug);

/* ---------- 채팅 ---------- */
function lane(l) { const k = LG[l] ? l : 'none'; let e = feed.querySelector(`.lane[data-l="${k}"]`); if (!e) { e = h('section', { class: 'lane', 'data-l': k }, h('h2', {}, flag(k, 'big'), h('span', { text: LG[k]?.[0] || t('lane.other') })), h('div', { class: 'lanebody' })); feed.append(e); } return e; }
const nick = m => (S.view?.myLang || 'ko') === 'ko' && m.nick && m.nick !== m.name ? m.nick : ''; // 닉네임의 한글 소리(근사치)
function row(m) {
  if (m.notice) return h('article', { class: 'msg tiny', 'data-id': m.id, 'data-p': m.platform, hidden: hidden.has(m.platform) }, h('p', { dir: 'auto' }, h('bdi', { text: who(m.name) }), nick(m) && h('span', { class: 'nick', text: nick(m) }), h('span', { text: m.text })));
  const g = m.kind === 'gift', same = !m.ko || m.ko === m.text, wait = ['pending', 'failed', 'skipped'].includes(m.status) && t(`st.${m.status}`);
  const note = NOTE[m.kind], sum = g && sumText(m, many(m));
  return h('article', { class: ['msg', m.kind, g ? `g-${m.platform} t-${tier(m)}` : '', m.answered ? 'answered' : '', left(m) ? 'skipped' : '', asked.has(m.id) ? 'asked' : '', sel === m.id ? 'on' : ''].join(' '), 'data-id': m.id, 'data-p': m.platform, tabindex: 0, hidden: hidden.has(m.platform), onclick: () => pick(m.id, true) },
    icon(m.platform),
    h('div', { class: 'body' }, h('p', { class: 'who' }, h('b', { dir: 'auto', text: who(m.name) }), nick(m) && h('span', { class: 'nick', text: nick(m) }), LG[m.lang] && h('span', { class: 'lng' }, flag(m.lang), h('span', { text: LG[m.lang][0] })), m.back && h('span', { class: 'old', text: t('msg.back') }), m.answered ? h('span', { class: 'did', text: t('msg.done') }) : m.wanted && h('span', { class: 'did want', text: t('msg.wanted') }), h('time', { text: clock(m.ts) })),
      g && h('p', { class: 'amt' }, times(m, many(m))), sum && h('p', { class: 'sum', text: sum }), note && h('p', { class: 'amt', text: note }),
      m.text && h('p', { class: 'ko', dir: 'auto', text: m.ko || m.text }), m.text && !same && h('p', { class: 'src', dir: 'auto', text: m.text }), m.text && !m.ko && wait && (m.status === 'pending' ? h('p', { class: 'src', text: wait }) : h('button', { class: 'again', onclick: e => { e.stopPropagation(); again(m.id); }, text: wait }))));
}
const left = m => m.status === 'skipped' && !!m.text && !m.ko; // 채팅이 몰려 번역하지 못한 채팅
function again(id) { asked.add(id); post('/api/translate', { id }).catch(() => toast(t('again.fail'))); } // 고른 채팅은 그대로 두고 이 채팅만 번역한다
function put(m, live = true) {
  if (S.demo === false && P.get('off') === 'new' && S.translator === 'demo') return; // 화면 촬영용
  know(m);
  if (m.kind === 'gift') { const known = streaks.has(m.id), g = streaks.add(m); if (g.id !== m.id) { if (!known) more(M.get(g.id), g, live); return; } }
  const old = feed.querySelector(`[data-id="${m.id}"]`), prev = M.get(m.id); M.set(m.id, m); const box = scroller(m); keep(box);
  if (old) old.replaceWith(row(m)); else { box.append(row(m)); fresh = true; counts[m.platform] = (counts[m.platform] || 0) + 1;
    if (m.kind === 'gift') { gift(m); if (live && !boot) alerts.gift(m, streaks.get(m.id)); } else if (NOTE[m.kind] && live && !boot) alerts.other(m); }
  call(m, live); if (!m.replies.length) return;
  if (sel === m.id) { const first = !prev?.replies.length; if (first) { set = ai(m).length ? 'ai' : 'ready'; } else if (chosen == null && ai(m).length && !ai(prev).length && Date.now() - pickedAt < 4000) set = 'ai'; say(); } else if (!left(m) && !asked.has(m.id) && wants(m)) next = m.id; // 번역만 부탁한 채팅으로 넘어가 읽던 답변을 치우지 않는다
}
// 운영자가 '이 채팅 읽어줘'로 표시한 채팅. 지금 읽고 있는 답변이 끝나면 하나씩 바로 읽기에 띄운다.
let calls = [], ring = 0; const heard = new Map(); // heard: 이미 받은 표시의 시각
const calling = m => !!m.wanted && !m.answered && heard.get(m.id) !== m.wanted;
function call(m, live) {
  if (!calling(m)) return; heard.set(m.id, m.wanted); if (!live && Date.now() - m.wanted > 60000) return; // 화면을 새로 열었을 때 오래된 표시는 다시 띄우지 않는다
  calls = [...calls.filter(x => x !== m.id), m.id]; if (Date.now() <= pinned) toast(t('call.soon'));
}
function called() {
  clearTimeout(ring); calls = calls.filter(id => { const m = M.get(id); return m?.wanted && !m.answered; }); if (!calls.length || document.body.dataset.view !== 'live') return;
  if (Date.now() > pinned) pick(calls[0], true); if (calls.length) ring = setTimeout(called, Math.max(0, pinned - Date.now()) + 50);
}
// 새 채팅을 저절로 고른다. 몰려올 때는 읽을 틈이 있게 1초에 한 번만 바꾼다.
let next = null, moved = 0, turn = 0;
const wants = m => { if (m.notice) return false; const f = S.view?.follow || 'all'; return f === 'all' || f === 'ask' && (m.kind === 'gift' || isQuestion(m.text, m.lang)) || !M.has(sel); }; // 설정의 '새 채팅으로 넘어가기'
function follow() {
  clearTimeout(turn); if (!next) return; if (Date.now() <= pinned) { next = null; return; }
  const ms = moved + 1000 - Date.now(); if (ms > 0) { turn = setTimeout(follow, ms); return; }
  const id = next; next = null; moved = Date.now(); pick(id, false);
}
// 이어서 온 같은 선물. 첫 선물 m의 줄과 떠 있는 알림의 수만 올린다.
function more(m, g, live) {
  keep(scroller(m)); feed.querySelector(`[data-id="${m.id}"]`)?.replaceWith(row(m));
  counts[m.platform] = (counts[m.platform] || 0) + 1; gift(m); if (sel === m.id) $('#ask .askamt')?.replaceChildren(...times(m, g.n)); if (live && !boot) alerts.gift(m, g);
}
function gift(m) { const n = many(m); $('#gifts .hint')?.remove(); $(`#gifts [data-g="${m.id}"]`)?.remove(); $('#gifts').prepend(h('li', { 'data-g': m.id }, icon(m.platform), h('span', { text: who(m.name) }), h('b', { text: n > 1 ? total(m.amount, n) || `${amt(m.amount)} ×${n}` : amt(m.amount) }))); while ($('#gifts').children.length > 60) $('#gifts').lastChild.remove(); }
function empty() { feed.replaceChildren(); $('#gifts').replaceChildren(h('li', { class: 'hint', text: t('gift.empty') })); for (const k in counts) delete counts[k]; filters(); }
// 채팅 줄만 다시 그린다. 선물 목록과 숫자에는 줄이 사라진 옛 채팅도 들어 있으므로 그대로 둔다.
function redraw() { feed.replaceChildren(); for (const m of M.values()) scroller(m).append(row(m)); filters(); for (const b of lanes() ? feed.querySelectorAll('.lanebody') : [feed]) down(b); say(); }
let chips, skipn;
function filters() {
  if (!chips) { // 단추는 한 번만 만들고 숫자만 바꾼다. 채팅이 몰릴 때도 누른 것이 빗나가지 않는다
    chips = Object.keys(PF).map(p => [p, h('button', { onclick: () => { hidden.has(p) ? hidden.delete(p) : hidden.add(p); feed.querySelectorAll(`[data-p=${p}]`).forEach(x => x.hidden = hidden.has(p)); filters(); } }, icon(p), h('span'))]);
    skipn = h('button', { class: 'skipn', onclick: () => { only = !only; asked.clear(); redraw(); } }); $('#filters').replaceChildren(...chips.map(x => x[1]), skipn);
  }
  const used = Object.keys(PF).filter(p => counts[p] || S.channels?.includes(p)), show = new Set(used.length ? used : ['tiktok', 'youtube', 'twitch', 'chzzk']); // 쓰는 플랫폼만 보여준다
  for (const [p, b] of chips) { b.hidden = !show.has(p); b.setAttribute('aria-pressed', String(!hidden.has(p))); b.title = t(hidden.has(p) ? 'filter.show' : 'filter.hide', { name: PF[p] }); b.lastChild.textContent = counts[p] || 0; }
  let n = 0; for (const m of M.values()) if (left(m)) n++;
  skipn.hidden = !n && !only; skipn.textContent = only ? t('skip.all') : t('skip.n', { n }); skipn.setAttribute('aria-pressed', String(only)); feed.classList.toggle('skips', only);
}

/* ---------- 지금 답하려는 사람 ---------- */
// 사람마다 마지막으로 받은 기록. 옛 채팅을 읽는 중에 그 사람이 선물을 보내도 합계가 바로 오른다.
const people = new Map(), key = m => m.platform + '\n' + m.name, given = a => a.sums.reduce((n, g) => n + g.n, 0);
function know(m) {
  const a = m.about, old = people.get(key(m)); if (!a || old && given(a) < given(old)) return; // 늦게 온 옛 채팅의 기록으로 되돌리지 않는다
  people.delete(key(m)); people.set(key(m), a); if (people.size > 2000) people.delete(people.keys().next().value); const s = M.get(sel); if (s && key(s) === key(m)) $('#ask .about')?.replaceWith(about(s));
}
// 기록이 있는 것만 적는다. 적을 것이 없어도 줄은 남겨 답변이 밀리지 않게 한다.
function about(m) {
  const a = people.get(key(m)) || m.about, sum = a?.sums.map(g => money(g.sum, g.unit) || t('gift.times', { n: g.n })).join(t('sep'));
  return h('p', { class: 'about' }, a?.visits > 0 && h('b', { text: a.visits > 1 ? t('about.visits', { n: a.visits }) : t('about.first') }), sum && h('span', { class: 'sent', text: t('about.gifts', { sum }) }), a?.said && h('span', { class: 'last', dir: 'auto', title: a.said, text: t('about.said', { text: a.said }) }));
}

/* ---------- 바로 읽기 ---------- */
// 답변 칸의 높이는 정해져 있다. 넘치는 답변은 칸을 늘리지 않고 글자를 줄인다.
function fit() {
  for (const e of $('#answers').querySelectorAll('.ans[aria-pressed=false]')) {
    e.classList.remove('tight'); const s = getComputedStyle(e), room = e.clientHeight - parseFloat(s.paddingTop) - parseFloat(s.paddingBottom), over = () => { const a = [...e.children].map(x => x.getBoundingClientRect()).filter(r => r.height); return Math.max(...a.map(r => r.bottom)) - Math.min(...a.map(r => r.top)) > room + 1; };
    if (over()) e.classList.add('long'); if (over()) e.classList.add('tight');
  }
}
const room = s => [...s].reduce((n, c) => n + (/[\u1100-\u11ff\u3040-\u9fff\uac00-\ud7af]/.test(c) ? 1 : .55), 0); // 로마자는 한글보다 좁다
const ai = m => m.replies.filter(r => r.mode === mode && r.by === 'ai'), ready = m => { const a = m.replies.filter(r => r.mode === mode && r.by !== 'ai'); return a.length ? a : m.replies.filter(r => r.mode === 'easy' && r.by !== 'ai'); };
let frozen = null, pickedAt = 0; // 답변을 고른 뒤에는 새 답변이 와도 읽던 글이 바뀌지 않게 붙들어 둔다
const list = m => chosen != null && frozen ? frozen : set === 'ai' && ai(m).length ? slots(ready(m), ai(m)) : ready(m); // 맞춤 답변이 모자라면 준비된 답변으로 채워 1, 2, 3을 늘 쓸 수 있게 한다. 이름을 부르며 반기는 답변(hi)은 늘 맨 앞이다
function pick(id, hand) { const m = M.get(id); if (!m) return; calls = calls.filter(x => x !== id); if (hand) { pinned = Date.now() + 20000; if (['failed', 'skipped'].includes(m.status)) again(id); post('/api/suggest', { id }); } sel = id; chosen = null; pickedAt = Date.now(); if (!hand && lanes() && !boxes().some(up)) aim(lane(m.lang), 'smooth'); set = ai(m).length ? 'ai' : 'ready'; const e = feed.querySelector(`[data-id="${id}"]`); steady(() => { feed.querySelectorAll('.on').forEach(x => x.classList.remove('on')); e?.classList.add('on'); }); if (hand) e?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); else hug(); say(); $('.prompt').scrollTop = 0; } // 고른 채팅은 접힌 글이 펴져 길어진다
const cut = () => !S.demo && !reading(S) && ['off', 'retrying'].includes(S.ssn), golink = () => { view('set'); openTab('connect'); }; // 채팅이 끊겼을 때 연결 화면으로 바로 간다
function link() { $('#golink').hidden = !cut() || !M.has(sel) || document.body.dataset.view !== 'live'; } // 고른 채팅이 없으면 가운데 큰 버튼이 대신 나온다
function say() {
  link();
  document.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
  const m = M.get(sel), sw = $('#setsw'); sw.hidden = true;
  if (!m) { $('#ask').replaceChildren(h('p', { class: 'askko', text: t('wait.title') })); $('#answers').replaceChildren(h('div', { class: 'start' }, h('p', { class: 'hint', text: t(S.ssn === 'retrying' ? 'wait.retry' : S.hasSession || S.demo || reading(S) ? 'wait.ready' : 'wait.connect') }), cut() && h('button', { class: 'primary go', onclick: golink, text: t('connect.go') }))); return; }
  $('#ask').replaceChildren(h('p', { class: 'askwho' }, icon(m.platform), h('b', { text: who(m.name) }), (nick(m) || m.sound) && h('span', { class: 'sound', text: nick(m) || m.sound }), LG[m.lang] && h('span', { class: 'lng' }, flag(m.lang), h('span', { text: LG[m.lang][0] })), m.kind === 'gift' && h('span', { class: 'askamt' }, times(m, many(m))), m.wanted && !m.answered && h('span', { class: 'want', text: t('ask.wanted') })), about(m), h('p', { class: 'askko', dir: 'auto', text: m.ko || m.text || NOTE[m.kind] || t('ask.gift') }));
  if (ai(m).length && ready(m).length) { sw.hidden = false; sw.textContent = t(set === 'ai' ? 'read.ready' : 'read.mine'); sw.onclick = () => { set = set === 'ai' ? 'ready' : 'ai'; chosen = null; pinned = Date.now() + 20000; say(); }; }
  const a = list(m); $('#answers').className = chosen != null ? 'picked' : '';
  $('#answers').replaceChildren(...(a.length ? a.map((r, i) => h('button', { class: room(r.say) > 28 ? 'ans long' : 'ans', 'aria-pressed': String(chosen === i), onclick: () => choose(i) }, h('kbd', { text: i + 1 }), r.ko !== r.say && h('span', { class: 'mean', dir: 'auto', text: r.ko }), h('span', { class: 'say', text: r.say }), r.text !== r.say && h('span', { class: 'orig', dir: 'auto', text: r.text }))) : [h('p', { class: 'hint', text: m.lang === (S.view?.myLang || 'ko') ? t('ans.same', { lang: LG[m.lang][0] }) : t('ans.none') })]));
  fit(); reveal();
}
function reveal() { $('.ans[aria-pressed=true]')?.scrollIntoView({ block: 'nearest' }); } // 고른 답변은 늘 보이게 한다
function choose(i) { const m = M.get(sel), r = m && list(m)[i]; if (!r) return; if (chosen === i) { chosen = null; return say(); } frozen = list(m); chosen = i; pinned = Date.now() + 15000; say(); post('/api/used', { id: m.id, text: r.text }); }
function setMode(x) { mode = x; chosen = null; const m = M.get(sel); if (m) set = ai(m).length ? 'ai' : 'ready'; say(); post('/api/config', { replyMode: x }).then(() => sel && post('/api/suggest', { id: sel })); }

/* ---------- 화면 전환 ---------- */
function look(v = {}) { const d = document.body.dataset, dark = v.dark === 'dark' || v.dark === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches; d.dark = dark ? '1' : '0'; d.size = v.size || 'm'; for (const k of ['time', 'src', 'flag', 'lang']) d[k] = v[k] === false ? '0' : '1'; setAlert(v.alert); hug(); }
export function concept(n, save = true) { document.body.dataset.concept = n; if (save) post('/api/config', { concept: n }); redraw(); }
// 설정과 시작 화면이 부르는 일
const ui = { concept, welcome: () => { startAt(1); view('welcome'); }, finish: () => { post('/api/config', { welcome: false }).catch(() => {}); view('live'); }, applied: r => { mode = r.replyMode || mode; concept(r.concept || 1, false); status(r); view('set'); } };
function view(v) { document.body.dataset.view = v; for (const x of ['live', 'gift', 'stats', 'me', 'set', 'welcome']) $('#' + x).hidden = x !== v; document.querySelectorAll('nav [data-view]').forEach(b => b.setAttribute('aria-current', b.dataset.view === v ? 'page' : 'false')); if (v === 'stats') showStats(); if (v === 'gift') showGifts((p, n) => { view('stats'); openViewer(p, n); }); if (v === 'me') showMe(S); if (v === 'set') showSet(S, ui); if (v === 'welcome') showWelcome(S, ui); if (v === 'live') { redraw(); called(); } link(); history.replaceState(0, '', ['live', 'welcome'].includes(v) ? location.pathname + location.search : '#' + v); }
// 화면 언어는 내 언어를 따른다. 바뀌면 이미 그려 둔 것도 새 언어로 다시 그리고, 보던 자리와 고른 것은 그대로 둔다.
let speaking = null, latest = null; // 읽고 있는 언어, 마지막으로 받은 상태
async function speak(my) {
  speaking = my; try { if (!await useLang(my)) return; } catch (e) { console.error(e); speaking = null; return; }
  speaking = null; const v = document.body.dataset.view, box = $('#' + v), y = box.scrollTop, on = document.activeElement?.matches?.('.screen select, #welcome select');
  chips = null; $('#setsw').textContent = ''; const none = $('#gifts .hint'); if (none) none.textContent = t('gift.empty'); S = { ...S, gifts: null }; status(latest); redraw(); view(v); box.scrollTop = y; if (on) $(`#${v} select`)?.focus({ preventScroll: true });
}
function status(s) {
  latest = s; if (s.view.myLang !== myNow()) { if (speaking !== s.view.myLang) speak(s.view.myLang); if (S.translator) return; }
  if (s.demo && P.has('off')) s = { ...s, demo: false, ssn: 'off', hasSession: false, ...(P.get('off') === 'new' && { seen: {} }) }; // 화면 촬영용. 예시 모드에서만 연결 전 화면을 흉내 낸다
  const f = !S.translator; if (s.modelNotice && s.modelNotice !== S.modelNotice && !['set', 'welcome'].includes(document.body.dataset.view)) toast(s.modelNotice); if (JSON.stringify(s.gifts) !== JSON.stringify(S.gifts)) $('#sums').replaceChildren(...(s.gifts?.length ? [sums(s.gifts)] : [])); setSound(!!s.sound); look(s.view); const moved = s.ssn !== S.ssn || s.hasSession !== S.hasSession || reading(s) !== reading(S); S = s; showConnection(s); showRegion(s); showAccess(s); if (f) { mode = s.replyMode || mode; const q = +new URLSearchParams(location.search).get('concept'); concept(q >= 1 && q <= 3 ? q : s.concept || 1, false); if (s.welcome || s.demo && P.has('welcome')) { startAt(+P.get('welcome')); view('welcome'); } if (document.body.dataset.view === 'set') showSet(S, ui); if (document.body.dataset.view === 'me') showMe(S); }
  if (moved && !M.has(sel)) say(); link();
  bar(s); }
// 맨 위 상태 표시. 새 채팅이 오거나 시간이 지나면 이것만 다시 그린다.
const lastAt = {}; // 화면을 연 뒤 플랫폼마다 마지막으로 채팅을 받은 시각
function bar(s = S) {
  $('#name').textContent = s.name || t('app.title'); const c = s.demo ? t('stat.demo') : s.ssn !== 'connected' && reading(s) ? t('stat.region') : ['off', 'connecting', 'connected', 'retrying'].includes(s.ssn) && t(`stat.${s.ssn}`), tr = s.translator === 'down' ? t('stat.down') : s.translator === 'ok' && t('stat.speed', { s: fixed(s.lastMs / 1000) });
  const w = ['retrying', 'off'].includes(s.saving) && t(`save.${s.saving}`);
  const l = !s.demo && s.ssn === 'connected' && !reading(s) && lastChat(Object.fromEntries([...new Set([...Object.keys(s.seen || {}), ...Object.keys(lastAt)])].map(p => [p, Math.max(s.seen?.[p] || 0, lastAt[p] || 0)])));
  const good = !w && (s.demo || (s.ssn === 'connected' || reading(s)) && s.translator !== 'down'), text = [c, l && l.text, tr, w && t('stat.unsaved'), s.modelNotice && t('stat.model')].filter(Boolean).join(t('sep'));
  $('#status').className = good ? l?.quiet ? 'quiet' : 'good' : 'bad'; if ($('#status').textContent !== text) $('#status').textContent = text; $('#status').title = [w, s.modelNotice].filter(Boolean).join(t('gap')); }
setInterval(() => { if (S.translator && es.readyState === 1) bar(); }, 10000);
document.querySelectorAll('nav [data-view]').forEach(b => b.onclick = () => view(b.dataset.view)); document.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => setMode(b.dataset.mode));
$('#golink').onclick = golink; $('#jump').onclick = () => { feed.scrollTop = feed.scrollHeight; }; feed.onscroll = () => { if (end(feed)) $('#jump').hidden = true; };
addEventListener('keydown', e => { if (e.metaKey || e.ctrlKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || document.body.dataset.view !== 'live') return;
  if (/^Digit[1-3]$|^Numpad[1-3]$/.test(e.code)) { e.preventDefault(); choose(+e.code.slice(-1) - 1); } else if (e.code === 'KeyE') setMode(mode === 'native' ? 'easy' : 'native'); else if (e.code === 'KeyM') $('#setsw').click(); else if (e.key === 'Escape') { pinned = 0; if (calls.length) return called(); const l = [...M.values()].filter(m => m.replies.length).at(-1); if (l) pick(l.id, false); }
  else if (e.key === 'Enter' && e.target.dataset?.id) pick(e.target.dataset.id, true); else if (/^Arrow(Up|Down)$/.test(e.key)) { e.preventDefault(); const a = [...M.values()].filter(m => m.replies.length && !hidden.has(m.platform)), i = a.findIndex(m => m.id === sel), n = a[i + (e.key === 'ArrowUp' ? -1 : 1)]; if (n) pick(n.id, true); } });
// 받은 채팅을 모았다가 한 번에 그린다. 지난 채팅을 불러오는 동안 온 것은 그 뒤에 붙인다.
let inbox = [], due = 0, loading = true;
const take = (m, isNew) => { inbox.push([m, isNew]); due ||= setTimeout(flush, 40); };
function flush() {
  clearTimeout(due); due = 0; if (loading) return;
  boxes().forEach(notice); // 방금 위로 올린 것을 브라우저가 아직 알려 주지 않았을 수 있다. 먼저 보지 않으면 맨 아래로 도로 끌려간다
  steady(() => { for (const [m, isNew] of inbox.splice(0)) if (isNew ? !M.has(m.id) : M.has(m.id) || streaks.has(m.id) || calling(m)) try { const back = !isNew && !M.has(m.id) && !streaks.has(m.id); if (back) counts[m.platform]--; put(m, !back); } catch (e) { console.error(e); } // 화면에서 이미 밀려난 채팅의 늦은 번역은 버린다. back: 밀려났지만 운영자가 표시해 다시 부른 채팅
  settle(); }); called(); follow();
}
const clear = () => { M.clear(); people.clear(); streaks.clear(); asked.clear(); next = null; empty(); };
const es = new EventSource('/api/events'), J = f => e => e.data && f(JSON.parse(e.data)); es.addEventListener('message', J(m => { take(m, true); lastAt[m.platform] = Math.max(lastAt[m.platform] || 0, m.ts || 0); if (S.translator) bar(); })); es.addEventListener('patch', J(m => take(m, false))); es.addEventListener('state', J(status)); es.addEventListener('reset', () => { inbox = []; only = false; for (const p in lastAt) delete lastAt[p]; clear(); alerts.clear(); sel = null; say(); toast(t('reset.done')); });
es.onerror = () => { $('#status').className = 'bad'; $('#status').textContent = t('app.down'); };
// 처음 열 때도, 끊겼다 다시 붙을 때도 서버가 가진 이번 방송을 처음부터 순서대로 다시 그린다.
es.onopen = async () => { loading = true; try { const a = await get('/api/messages'); clear(); for (const m of a) put(m, false); } catch (e) { console.error(e); } if (!M.has(sel)) { sel = null; say(); } loading = false; flush(); setTimeout(() => boot = false, 600); };
empty(); say(); view(['gift', 'stats', 'me', 'set'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'live');
const P = new URLSearchParams(location.search); if (P.has('my')) setTimeout(() => S.demo && post('/api/config', { view: { myLang: P.get('my') } }), 400); // 화면 촬영용. 예시 모드에서만 내 언어를 바꾼다
if (P.has('pick')) setTimeout(() => { const m = [...M.values()].find(m => ai(m).length || m.replies.length); if (m) { pick(m.id, true); if (P.get('pick') !== '0') choose(+P.get('pick') - 1); } }, 1200); // 화면 촬영용
