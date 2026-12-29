import { $, h, PF, LG, flag, icon, get, num, money, sums, amt, who, bold } from './ui.js'; import { t, parts, pct, clock, day, short } from './i18n.js'; import { total } from './streak.js';
let sel = 0; const NS = 'http://www.w3.org/2000/svg', sv = (n, a, x) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); if (x != null) e.textContent = x; return e; };
const full = ts => `${day(ts)} ${clock(ts)}`, join = (...a) => a.filter(Boolean).join(t('gap')); // join: 문장을 잇는다. 띄어 쓰지 않는 언어도 있다
const tip = (e, text) => { const b = $('#tip'); b.hidden = !text; if (!text) return; b.textContent = text; b.style.left = Math.min(innerWidth - b.offsetWidth - 12, e.clientX + 14) + 'px'; b.style.top = e.clientY - 40 + 'px'; };
const panel = (title, c, ...k) => h('section', { class: 'panel ' + c }, h('h2', { text: title }), ...k), none = text => h('p', { class: 'hint', text });
function bars(rows, lab, val) { if (!rows.length) return none(t('stats.none')); const mx = Math.max(...rows.map(r => r.n)); return h('ul', { class: 'bars' }, rows.map(r => h('li', { onmousemove: e => tip(e, val ? val(r) : t('stats.times', { n: r.n })), onmouseleave: e => tip(e) }, h('span', { class: 'lab' }, lab(r)), h('span', { class: 'track' }, h('i', { style: { width: Math.max(1, r.n / mx * 100) + '%' } })), h('b', { text: num(r.n) })))); }
function chart(line, one) {
  const p = line.points; if (p.length < 2) return none(t('stats.line.few'));
  const W = 1000, H = 230, L = 40, B = 30, T = 16, mx = Math.max(4, ...p.map(x => x.n)), st = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2500, 5000, 1e4, 5e4].find(x => x * 4 >= mx) || Math.ceil(mx / 4), top = st * 4, X = i => L + i / (p.length - 1) * (W - L - 16), Y = n => T + (1 - n / top) * (H - T - B), s = sv('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': t('stats.line.label') });
  for (let i = 0; i <= 4; i++) { s.append(sv('line', { x1: L, x2: W - 16, y1: Y(i * st), y2: Y(i * st), class: 'rule' }), sv('text', { x: L - 10, y: Y(i * st) + 5, 'text-anchor': 'end' }, i * st)); }
  const d = p.map((x, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(x.n).toFixed(1)}`).join(''); s.append(sv('path', { d: d + `L${X(p.length - 1)} ${Y(0)}L${X(0)} ${Y(0)}Z`, class: 'area' }), sv('path', { d, class: 'line' }));
  const n = p.length <= 8 ? p.length : 6; for (let k = 0; k < n; k++) { const i = Math.round(k * (p.length - 1) / (n - 1)); s.append(sv('text', { x: X(i), y: H - 6, 'text-anchor': k === 0 ? 'start' : k === n - 1 ? 'end' : 'middle' }, one ? clock(p[i].t) : short(p[i].t))); }
  const v = sv('line', { y1: T, y2: H - B, class: 'cross', visibility: 'hidden' }), c = sv('circle', { r: 5, class: 'dot', visibility: 'hidden' }); s.append(v, c);
  s.onmousemove = e => { const r = s.getBoundingClientRect(), i = Math.max(0, Math.min(p.length - 1, Math.round(((e.clientX - r.left) / r.width * W - L) / (W - L - 16) * (p.length - 1)))); v.setAttribute('x1', X(i)); v.setAttribute('x2', X(i)); c.setAttribute('cx', X(i)); c.setAttribute('cy', Y(p[i].n)); v.setAttribute('visibility', 'visible'); c.setAttribute('visibility', 'visible'); tip(e, t('stats.line.tip', { when: one ? clock(p[i].t) : day(p[i].t), n: p[i].n })); }; s.onmouseleave = e => { v.setAttribute('visibility', 'hidden'); c.setAttribute('visibility', 'hidden'); tip(e); }; return s;
}
const person = g => h('button', { class: 'person', onclick: () => showViewer(g.platform, g.name), text: who(g.name) }); // 누르면 그 사람의 기록으로 간다

/* ---------- 다음 방송에 써먹을 것 ---------- */
const hints = r => panel(t('hints.title'), 'wide hints', h('p', { class: 'hint', text: t('hints.from', { b: r.broadcasts, n: r.chats }) }),
  h('ul', {}, r.hints.map(x => h('li', { class: x.status }, h('span', { class: 'what', text: x.label }), h('div', {}, h('p', { class: 'say1' }, x.lang && flag(x.lang), h('b', { text: x.text })), h('p', { class: 'hint', text: x.basis }))))));

/* ---------- 방송 두 개 비교 ---------- */
let pair = []; // 고른 두 방송. 왼쪽, 오른쪽
function versus(bs) {
  const on = bs.filter(b => b.chats); if (on.length < 2) return panel(t('cmp.title'), 'wide cmp', none(t('cmp.few')));
  if (!pair.every(id => on.some(b => b.id === id)) || pair.length < 2) { const big = on.filter(b => b.chats >= 20), [y, x] = big.length > 1 ? big : on; pair = [x.id, y.id]; } // 막 시작한 방송은 처음에 고르지 않는다
  const out = h('div', { class: 'grid' }), pick = (i, label) => h('select', { 'aria-label': label, onchange: e => { pair[i] = +e.target.value; draw(); } }, on.map(b => h('option', { value: b.id, selected: b.id === pair[i], text: full(b.started) })));
  let turn = 0; async function draw() {
    const my = ++turn, r = await get(`/api/compare?b=${pair[0]}&to=${pair[1]}`); if (my !== turn) return; if (!r.a) return out.replaceChildren(none(t('cmp.gone')));
    const { a, b } = r, same = day(a.started) === day(b.started), head = x => same ? clock(x.started) : short(x.started);
    const table = (title, rows) => h('table', {}, h('thead', {}, h('tr', {}, h('th', { scope: 'col', text: title }), h('th', { scope: 'col', text: head(a) }), h('th', { scope: 'col', text: head(b) }))), h('tbody', {}, rows.map(([l, ...v]) => h('tr', {}, h('th', { scope: 'row' }, h('span', { class: 'lab' }, l)), v.map(c => h('td', {}, Array.isArray(c) ? [h('b', { text: c[0] }), h('small', { text: c[1] })] : h('b', { text: c })))))));
    const parted = (k, lab) => { const sum = x => x[k].reduce((n, y) => n + y.n, 0), n = (x, key) => x[k].find(y => y.k === key)?.n || 0, A = sum(a), B = sum(b), cell = (x, all) => [pct(x, all), t('cmp.n', { n: x })]; return [...new Set([...b[k], ...a[k]].map(y => y.k))].map(key => ({ key, a: n(a, key), b: n(b, key) })).sort((x, y) => y.a + y.b - x.a - x.b).slice(0, 7).map(x => [lab(x.key), cell(x.a, A), cell(x.b, B)]); };
    const both = (key, f) => [[t(key)], f(a), f(b)], names = Object.fromEntries([...a.topics, ...b.topics].map(x => [x.k, x.label])), units = [...new Map([...a.gifts, ...b.gifts].map(g => [g.platform + '/' + g.unit, g])).values()];
    const got = (x, u) => { const g = x.gifts.find(g => g.platform === u.platform && g.unit === u.unit); return g ? money(g.sum, g.unit) || t('stats.times', { n: g.n }) : t('cmp.none'); }, people = n => t('cmp.n.people', { n });
    out.replaceChildren(table(t('cmp.all'), [both('cmp.chats', x => num(x.chats)), both('cmp.per10', x => x.per10 == null ? t('cmp.none') : num(Math.round(x.per10))), both('cmp.people', x => people(x.people)), both('cmp.back', x => people(x.back)), both('cmp.minutes', x => t('cmp.n.minutes', { n: x.minutes })), both('cmp.gifts', x => t('cmp.n', { n: x.gifts.reduce((n, g) => n + g.n, 0) })), ...units.map(u => [[icon(u.platform), t('gift.sums')], got(a, u), got(b, u)])]),
      table(t('stats.lang'), parted('langs', k => [flag(k), LG[k]?.[0] || k])), table(t('stats.topic'), parted('topics', k => [names[k]])));
  }
  draw(); return panel(t('cmp.title'), 'wide cmp', h('div', { class: 'two' }, pick(0, t('cmp.left')), h('span', { class: 'hint', text: t('cmp.and') }), pick(1, t('cmp.right'))), out);
}

/* ---------- 시청자 한 사람 ---------- */
async function showViewer(platform, name) {
  const box = $('#stats'), y = box.scrollTop, v = await get(`/api/viewer?platform=${encodeURIComponent(platform)}&name=${encodeURIComponent(name)}`);
  const back = h('button', { class: 'btn', onclick: async () => { await showStats(); box.scrollTop = y; }, text: t('who.back') }), when = ts => `${short(ts)} ${clock(ts)}`;
  if (!v.name) { box.replaceChildren(h('div', { class: 'sbar who1' }, back), h('p', { class: 'lead', text: t('who.gone') })); return back.focus(); }
  const amount = g => g.n > 1 ? total(g.amount, g.n) || `${amt(g.amount)} ×${g.n}` : amt(g.amount);
  box.replaceChildren(h('div', { class: 'sbar who1' }, back, flag(v.lang), icon(v.platform), h('span', { class: 'demo', text: [PF[v.platform], LG[v.lang]?.[0]].filter(Boolean).join(t('sep')) })),
    h('p', { class: 'lead' }, h('b', { dir: 'auto', text: who(v.name) }), h('br'), join(t('who.visits', { visits: v.visits, n: v.chats }), v.gifts ? t('who.gifts', { n: v.gifts }) : t('who.nogifts')), h('small', { text: t('who.seen', { first: day(v.first), last: day(v.last) }) })),
    h('div', { class: 'grid' }, panel(t('who.said'), 'said', v.said.length ? h('ol', {}, v.said.map(m => h('li', {}, h('time', { text: when(m.ts) }), h('div', {}, h('p', { dir: 'auto', text: m.ko || m.text }), m.ko && m.ko !== m.text && h('p', { class: 'src', dir: 'auto', text: m.text }))))) : none(t('who.said.none')), v.chats > v.said.length && none(t('who.said.more', { n: v.said.length }))),
      panel(t('who.given'), 'given', v.sums.length ? sums(v.sums) : '', v.given.length ? h('ol', {}, v.given.map(g => h('li', {}, h('time', { text: when(g.ts) }), h('b', { text: amount(g) })))) : none(t('who.given.none')))));
  box.scrollTop = 0; back.focus({ preventScroll: true });
}

export const openViewer = showViewer;
const Q = new URLSearchParams(location.search); let shot = Q.has('who') || Q.has('see'); // 화면 촬영용. who=플랫폼/이름, see=hints 또는 cmp
export async function showStats() {
  const [s, bs, tips] = await Promise.all([get('/api/stats?b=' + sel), get('/api/broadcasts'), get('/api/insight')]), all = s.langs.reduce((a, x) => a + x.n, 0), top = s.langs.find(x => x.k !== s.my), { people, chats, back } = s.total;
  const dd = h('select', { 'aria-label': t('cast.pick'), onchange: e => { sel = +e.target.value; showStats(); } }, h('option', { value: 0, text: t('cast.all') }), bs.filter(b => b.chats).map(b => h('option', { value: b.id, selected: b.id === sel, text: full(b.started) }))), of = r => t('stats.timespeople', { n: r.n, people: r.people });
  $('#stats').replaceChildren(h('div', { class: 'sbar' }, dd, s.demo && h('span', { class: 'demo', text: t('cast.demo') }), h('a', { class: 'btn', href: '/api/export.csv?b=' + sel, download: 'live-chat.csv', text: t('cast.csv') })),
    people ? h('p', { class: 'lead' }, bold(parts('stats.lead', { people, n: chats })), t('gap'), join(back && t(sel ? 'stats.back.one' : 'stats.back.all', { n: back }), top && t('stats.top', { lang: LG[top.k]?.[0], p: pct(top.n, all) }))) : h('p', { class: 'lead', text: t('stats.empty') }),
    h('div', { class: 'grid' }, panel(sel ? t('stats.line.one', { n: s.line.unit }) : t('stats.line.all'), 'wide', chart(s.line, !!sel)), hints(tips),
      panel(t('stats.lang'), 'a', bars(s.langs, r => [flag(r.k), LG[r.k]?.[0] || r.k], of)), panel(t('stats.topic'), 'b', bars(s.topics, r => [r.label])), panel(t('stats.platform'), 'c', bars(s.platforms, r => [icon(r.k), PF[r.k]], of)),
      panel(t('stats.givers'), 'd', s.gifts.length ? sums(s.gifts) : '', s.givers.length ? h('ol', { class: 'tbl' }, s.givers.map(g => h('li', {}, icon(g.platform), person(g), h('small', { text: t('stats.times', { n: g.n }) }), h('b', { text: money(g.sum, g.unit) })))) : none(t('stats.givers.none'))),
      panel(t('stats.regulars'), 'e', s.regulars.length ? h('ol', { class: 'tbl' }, s.regulars.map(g => h('li', {}, flag(g.lang), person(g), h('small', { text: t('stats.visits', { n: g.visits }) }), h('b', { text: t('stats.said', { n: g.n }) })))) : none(t('stats.regulars.none'))),
      panel(t('stats.used'), 'f', s.used.length ? h('ol', { class: 'tbl' }, s.used.map(g => h('li', {}, h('span', { text: g.ko }), h('b', { text: t('stats.times', { n: g.n }) })))) : none(t('stats.used.none'))), versus(bs)));
  if (shot) { shot = false; const [p, ...n] = (Q.get('who') || '').split('/'); if (n.length) showViewer(p, n.join('/')); else setTimeout(() => $(Q.get('see') === 'cmp' ? '.cmp' : '.hints').scrollIntoView(), 1000); }
}
