// 운영자 화면. 채팅을 보고 '이 채팅 읽어줘'만 표시한다.
import { $, h, LG, flag, icon, post, get, toast, clock, who } from './ui.js'; import { t, useLang, myNow } from './i18n.js'; import { tier, times, sumText, NOTE } from './gifts.js'; import { Streaks } from './streak.js';
const M = new Map(), streaks = new Streaks(), box = $('#list'), end = () => box.scrollHeight - box.scrollTop - box.clientHeight < 90, down = () => { box.scrollTop = box.scrollHeight; };
const many = m => streaks.get(m.id)?.n || 1, line = id => box.querySelector(`[data-id="${id}"]`);
function row(m) {
  const g = m.kind === 'gift', sum = g && sumText(m, many(m)), note = NOTE[m.kind], on = !!m.wanted;
  return h('article', { class: ['msg', m.kind, g ? `g-${m.platform} t-${tier(m)}` : '', m.answered ? 'answered' : ''].join(' '), 'data-id': m.id },
    icon(m.platform),
    h('div', { class: 'body' }, h('p', { class: 'who' }, h('b', { text: who(m.name) }), LG[m.lang] && h('span', { class: 'lng' }, flag(m.lang), h('span', { text: LG[m.lang][0] })), h('time', { text: clock(m.ts) })),
      g && h('p', { class: 'amt' }, times(m, many(m))), sum && h('p', { class: 'sum', text: sum }), note && h('p', { class: 'amt', text: note }),
      m.text && h('p', { class: 'ko', dir: 'auto', text: m.ko || m.text }), m.text && m.ko && m.ko !== m.text && h('p', { class: 'src', dir: 'auto', text: m.text })),
    m.answered ? h('p', { class: 'ask1', text: t('msg.done') }) : h('button', { class: 'ask1', 'aria-pressed': String(on), title: on && t('op.undo'), onclick: () => mark(m.id, !on), text: t(on ? 'op.asked' : 'op.ask') }));
}
async function mark(id, on) { const r = await post('/api/mark', { id, on }).catch(() => ({})); if (!r.ok) toast(t('op.fail')); }
function draw(m) { const old = line(m.id), had = old?.contains(document.activeElement), e = row(m); if (old) old.replaceWith(e); else box.append(e); if (had) e.querySelector('button')?.focus(); }
function put(m) {
  if (m.kind === 'gift') { const g = streaks.add(m); if (g.id !== m.id) { const first = M.get(g.id); if (first) draw(first); return; } } // 연속 선물은 첫 선물 한 줄에 묶는다
  M.set(m.id, m); draw(m); if (M.size > 300) { const k = M.keys().next().value; M.delete(k); streaks.drop(k); line(k)?.remove(); }
}
let inbox = [], loading = true;
function take(m, isNew) {
  if (loading) { inbox.push([m, isNew]); return; } if (isNew ? M.has(m.id) || streaks.has(m.id) : !M.has(m.id)) return;
  const stick = end(); put(m); $('#none').hidden = true; if (stick) down(); else if (isNew) $('#jump').hidden = false;
}
const clear = () => { M.clear(); streaks.clear(); box.replaceChildren(); $('#none').hidden = false; $('#jump').hidden = true; };
const tell = (text, good) => { $('#status').className = good ? 'good' : 'bad'; $('#status').textContent = text; };
const es = new EventSource('/api/events'), J = f => e => e.data && f(JSON.parse(e.data));
es.addEventListener('message', J(m => take(m, true))); es.addEventListener('patch', J(m => take(m, false))); es.addEventListener('reset', () => { inbox = []; clear(); });
// 화면 언어는 스트리머의 내 언어를 따른다. 바뀌면 줄을 새 언어로 다시 그린다.
es.addEventListener('state', J(async s => {
  document.body.dataset.concept = s.concept || 1;
  if (s.lang && s.lang !== myNow()) { try { if (!await useLang(s.lang)) return; } catch (e) { console.error(e); } const stick = end(); for (const m of M.values()) draw(m); if (stick) down(); }
  tell(t(s.live ? 'op.live' : 'op.wait'), s.live);
}));
es.onerror = () => tell(t('op.lost'), false);
// 처음 열 때도, 끊겼다 다시 붙을 때도 이번 방송을 처음부터 다시 그린다.
es.onopen = async () => {
  loading = true; try { const a = await get('/api/messages'); clear(); for (const m of a) put(m); $('#none').hidden = M.size > 0; down(); } catch (e) { console.error(e); }
  loading = false; for (const x of inbox.splice(0)) take(...x);
};
box.addEventListener('scroll', () => { if (end()) $('#jump').hidden = true; }); $('#jump').onclick = down; document.fonts.ready.then(down);
