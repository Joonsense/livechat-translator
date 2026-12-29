import { $, h, icon, amt } from './ui.js'; import { t, named } from './i18n.js';
import { parseAmount, total } from './streak.js'; import { Alerts } from './alerts.js';
export const NOTE = named(['member', 'follow'], k => t(`gift.${k}`));
// 유튜브 슈퍼챗은 금액 구간, 트위치 비트는 수량 구간에 따라 색이 달라진다.
export function tier(m) { const n = parseAmount(m.amount)[0] || 0, pick = (t) => t.filter(([v]) => n >= v).at(-1)[1];
  if (m.platform === 'youtube') return /^\s*(US)?\$/.test(m.amount) ? pick([[0, 'blue'], [2, 'cyan'], [5, 'green'], [10, 'yellow'], [20, 'orange'], [50, 'pink'], [100, 'red']]) : 'yellow';
  if (m.platform === 'twitch') return pick([[0, 'gray'], [100, 'purple'], [1000, 'green'], [5000, 'blue'], [10000, 'red']]); return ''; }
// '50 coins ×3'과 '모두 150 coins'
export const times = (m, n) => [h('span', { text: amt(m.amount) }), n > 1 && h('span', { class: 'times', text: `×${n}` })].filter(Boolean);
export const sumText = (m, n) => { const sum = n > 1 && total(m.amount, n); return sum ? t('gift.all', { sum }) : ''; };

let card, note;
const leave = e => { if (!e) return; e.classList.add('out'); setTimeout(() => e.remove(), 250); };
const fill = ({ m, n }) => { card.querySelector('.tk-amt').replaceChildren(...times(m, n)); const s = card.querySelector('.tk-sum'); s.textContent = sumText(m, n); s.hidden = !s.textContent; };
const big = {
  show(x) { const { m } = x;
    card = h('div', { class: `take g-${m.platform} t-${tier(m)}` }, h('div', { class: 'fx', 'aria-hidden': 'true' }, Array.from({ length: 16 }, (_, i) => h('i', { style: { '--i': i, '--x': (i * 61) % 100, '--d': (i * 37) % 10 } }))), h('div', { class: 'tk-id' }, icon(m.platform)), h('div', {}, h('p', { class: 'tk-name', text: m.name }), h('p', { class: 'tk-amt' }), h('p', { class: 'tk-sum' })));
    fill(x); $('#big').replaceChildren(card); beep([660, 880], .16); },
  update: fill, hide: () => leave(card)
};
const say = ({ m, n }) => m.kind === 'gift' ? times(m, n) : [h('span', { text: NOTE[m.kind] })];
const small = {
  show(x) { note = h('div', { class: 'note' }, icon(x.m.platform), h('b', { text: x.m.name }), h('p', {}, say(x))); $('#small').replaceChildren(note); beep([740], .08); },
  update: x => note.querySelector('p').replaceChildren(...say(x)), hide: () => leave(note)
};
const all = new Alerts(big, small); let how = 'big'; // 설정의 '선물 알림': 크게, 작게, 끄기
export const setAlert = v => { how = v || 'big'; if (how !== 'big') all.big.clear(); };
// 큰 알림은 채팅 목록 위에만 뜬다. 다른 화면을 보는 동안에는 글자를 가리지 않게 맨 윗줄에 작게 알린다.
export const alerts = { gift: (m, g) => how === 'big' && document.body.dataset.view === 'live' ? all.gift(m, g) : how !== 'off' && all.small.push({ key: g.id, m, n: g.n }), other: m => how !== 'off' && all.other(m), clear: () => all.clear() };

/* 알림음. 파일 없이 브라우저가 만든다. 브라우저는 화면을 한 번 누른 뒤에야 소리를 허락한다. */
let sound = false, ctx;
export function setSound(on, sample) { sound = on; if (on && sample) wake().then(() => beep([660, 880], .16)); }
const wake = async () => { ctx ||= new AudioContext(); if (ctx.state !== 'running') await ctx.resume().catch(() => {}); };
function beep(notes, vol) {
  if (!sound || ctx?.state !== 'running') return;
  notes.forEach((f, i) => { const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + i * .13; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .015); g.gain.exponentialRampToValueAtTime(.0001, t + .32); o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + .34); });
}
if (typeof addEventListener === 'function') for (const e of ['pointerdown', 'keydown']) addEventListener(e, () => { if (sound) wake(); });
