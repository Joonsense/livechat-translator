import { t, num, named, common, clock } from './i18n.js'; export { num, clock };
export const $ = s => document.querySelector(s);
export function h(tag, props = {}, ...kids) { const e = document.createElement(tag); for (const [k, v] of Object.entries(props || {})) { if (v == null || v === false) continue; if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'text') e.textContent = v; else if (k === 'style') for (const [a, b] of Object.entries(v)) e.style.setProperty(a, b); else e.setAttribute(k, v === true ? '' : v); } e.append(...kids.flat().filter(x => x != null && x !== false)); return e; }
export const PF = named(['tiktok', 'youtube', 'twitch', 'chzzk', 'instagram', 'facebook', 'x', 'kick', 'soop', 'rumble', 'discord', 'other'], p => t(`pf.${p}`));
const FLAG = { ko: 'kr', en: 'us', id: 'id', ru: 'ru', ar: 'sa', zh: 'cn', ja: 'jp', es: 'es', th: 'th', hi: 'in', vi: 'vn', pt: 'br', fr: 'fr', de: 'de', tl: 'ph', ms: 'my', tr: 'tr' };
export const LG = named(Object.keys(FLAG), l => [t(`lang.${l}`), FLAG[l]]); // [화면 언어로 적은 이름, 국기]
// 내 언어로 고를 수 있는 언어. 그 언어를 쓰는 사람이 알아보게 제 이름으로 적는다.
export const MINE = Object.entries(common.names);
// 서버가 기록에 이 글자 그대로 남겨 둔 말. 보여줄 때만 화면 언어로 바꾼다.
export const STORED = { gift: '\uc120\ubb3c', noname: '\ud654\uba74 \ucc44\ud305', piece: '\uac1c' }; // 양을 모르는 선물, 화면에서 읽어 이름을 모르는 사람, 단위가 없는 양
export const amt = a => a === STORED.gift ? t('gift.word') : a, who = n => n === STORED.noname ? t('noname') : n;
export const bold = list => list.map(([s, b]) => b ? h('b', { text: s }) : s); // parts()로 나눈 글을 그린다
export const flag = (l, c = '') => LG[l] ? h('img', { class: 'flag ' + c, src: `/flags/${LG[l][1]}.svg`, alt: '' }) : h('span', { class: 'flag noflag ' + c });
// 플랫폼 공식 아이콘. 치지직과 SOOP 로고는 넣지 않았고, 없는 것은 이름 첫 글자로 보인다.
export function icon(p) { const s = h('span', { class: `pf pf-${p}`, role: 'img', 'aria-label': PF[p] || p }); if (p === 'other') { s.textContent = '+'; return s; } const i = h('img', { src: `/brand/${p}.${['chzzk', 'soop'].includes(p) ? 'png' : 'svg'}`, alt: '' }); i.onerror = () => { i.remove(); s.textContent = (PF[p] || '?')[0]; }; s.append(i); return s; }
export const post = (u, b = {}) => fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }).then(r => r.json());
export const get = u => fetch(u).then(r => r.json());
let tt; export function toast(t) { const e = $('#toast'); e.textContent = t; e.hidden = false; clearTimeout(tt); tt = setTimeout(() => e.hidden = true, 2600); }
export const money = (n, u) => n == null ? '' : /\p{Sc}$/u.test(u) ? u + num(n) : `${num(n)} ${u === STORED.piece ? t('unit.piece') : u}`;
// 선물 합계. 플랫폼과 단위가 다르면 더하지 않고 따로 보여준다.
export const sums = list => h('ul', { class: 'sums', 'aria-label': t('gift.sums') }, list.map(g => h('li', {}, icon(g.platform), h('b', { text: money(g.sum, g.unit) || t('gift.times', { n: g.n }) }))));
