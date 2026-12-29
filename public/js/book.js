// 후원 화면. 누가 무엇을 얼마나 줬는지 지금까지 전부, 또는 방송 하나만 본다.
import { $, h, PF, icon, get, money, clock, amt, bold } from './ui.js'; import { t, parts, day, short } from './i18n.js';
let sel = 0, find = '';
const amount = g => money(g.sum, g.unit) || t('gift.times', { n: g.n });
export async function showGifts(open) {
  const [s, bs] = await Promise.all([get('/api/gifts?b=' + sel), get('/api/broadcasts')]);
  const dd = h('select', { 'aria-label': t('cast.pick'), onchange: e => { sel = +e.target.value; showGifts(open); } }, h('option', { value: 0, text: t('cast.all') }), bs.filter(b => b.chats).map(b => h('option', { value: b.id, selected: b.id === sel, text: `${day(b.started)} ${clock(b.started)}` })));
  const top = h('div', { class: 'sbar' }, dd, s.demo && h('span', { class: 'demo', text: t('cast.demo') }), h('a', { class: 'btn', href: '/api/gifts.csv?b=' + sel, download: 'live-gifts.csv', text: t('cast.csv') }));
  if (!s.total) return $('#gift').replaceChildren(top, h('p', { class: 'lead', text: t(sel ? 'book.empty.one' : 'book.empty') }));
  const people = h('ol', { class: 'givers' }), draw = () => { const f = find.trim().toLowerCase(), a = s.givers.filter(g => !f || g.name.toLowerCase().includes(f)); people.replaceChildren(...(a.length ? a.map(g => h('li', {}, icon(g.platform), h('button', { class: 'person', dir: 'auto', onclick: () => open(g.platform, g.name), text: g.name }), h('small', { text: t('book.giver', { n: g.n, date: short(g.last) }) }), h('div', { class: 'sumsof' }, g.sums.map(x => h('b', { text: amount(x) }))))) : [h('li', { class: 'hint', text: t('book.nofind') })])); };
  const q = h('input', { type: 'search', placeholder: t('book.find'), 'aria-label': t('book.find'), oninput: e => { find = e.target.value; draw(); } }); q.value = find; draw();
  let last = ''; const list = h('ol', { class: 'log' }, s.list.flatMap(g => { const d = day(g.ts), head = d !== last && h('li', { class: 'day', text: last = d }); return [head, h('li', {}, h('time', { text: clock(g.ts) }), icon(g.platform), h('div', {}, h('p', {}, h('b', { dir: 'auto', text: g.name })), (g.ko || g.text) && h('p', { class: 'src', dir: 'auto', text: g.ko || g.text })), h('b', { class: 'amt1', text: amt(g.amount) }))].filter(Boolean); }));
  $('#gift').replaceChildren(top, h('p', { class: 'lead' }, bold(parts('book.lead', { people: s.people, n: s.total }))),
    h('ul', { class: 'totals' }, s.sums.map(g => h('li', {}, icon(g.platform), h('b', { text: amount(g) }), h('small', { text: t('book.sum', { name: PF[g.platform], n: g.n }) })))),
    h('div', { class: 'book' }, h('section', { class: 'panel' }, h('div', { class: 'phead' }, h('h2', { text: t('book.who') }), q), people), h('section', { class: 'panel' }, h('h2', { text: t('book.order') }), list)));
}
