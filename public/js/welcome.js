// 처음 켰을 때의 시작 화면. 세 걸음이고 언제든 건너뛸 수 있다. 설정에서 다시 연다.
import { $, h, icon, post, get, toast, PF, MINE } from './ui.js'; import { t } from './i18n.js'; import { SITES, connection, showConnection } from './connect.js';

/* ---------- 디자인 고르기. 설정과 함께 쓴다 ---------- */
export function designs(concept) {
  const all = [1, 2, 3].map(i => h('button', { class: `cpt cpt${i}`, onclick: () => { concept(i); draw(); } }, h('span', { class: 'mini', 'aria-hidden': 'true' }, h('i'), h('i'), h('i'), h('i')), h('b', { text: t(`design.${i}`) }), h('small', { text: t(`design.${i}.text`) })));
  const draw = () => all.forEach((b, i) => b.setAttribute('aria-pressed', String(+document.body.dataset.concept === i + 1)));
  draw(); return h('div', { class: 'concepts' }, all);
}

/* ---------- 모델이 없을 때. 설정과 함께 쓴다 ---------- */
export const PULL = [['translate', 'translategemma:4b'], ['reply', 'qwen3:4b']], PULL_GB = 6; // 둘을 합친 대략의 크기. README, tools/doctor.mjs와 같게 둔다
export const pullText = () => PULL.map(([, m]) => `ollama pull ${m}`).join('\n');
// 번역이나 답변에 쓸 모델이 하나라도 정해지지 않으면 참. 큰 모델뿐이어도 직접 골랐으면 있는 것으로 본다.
export function noModel(d) {
  if (!d) return false; const has = id => !!id && d.models.some(m => m.id === id);
  return !(d.auto.translate || has(d.model)) || !(d.auto.reply || has(d.one ? d.model : d.replyModel));
}
// 받을 모델과 용량, 복사할 명령. 받는 일은 사람이 한다. again: 다시 확인하기
export function pullHelp(d, again) {
  if (!noModel(d)) return null;
  const copy = async () => { try { await navigator.clipboard.writeText(pullText()); toast(t('pull.copied')); } catch { toast(t('pull.nocopy')); } };
  const check = async e => { const b = e.currentTarget; b.disabled = true; const now = await get('/api/models').catch(() => d); b.disabled = false; toast(t(noModel(now) ? 'pull.still' : 'pull.ready')); await again(now); };
  return h('div', { class: 'pull' }, h('p', { text: t('pull.text', { size: PULL_GB }) }),
    h('dl', {}, PULL.flatMap(([k, m]) => [h('dt', { text: t(`model.${k}`) }), h('dd', { text: m })])),
    h('pre', { dir: 'ltr', text: pullText() }),
    h('div', { class: 'inline' }, h('button', { class: 'primary', onclick: copy, text: t('pull.copy') }), h('button', { onclick: check, text: t('pull.check') }), h('a', { class: 'btn', href: 'https://ollama.com/download', target: '_blank', rel: 'noopener noreferrer', text: t('pull.ollama') })));
}

/* ---------- 세 걸음 ---------- */
let step = 1, name = null, chosen = null; // name: 적는 중인 방송 이름, chosen: 고른 플랫폼
export function startAt(n) { step = [1, 2, 3].includes(n) ? n : 1; name = chosen = null; }

function first(S, ui, next) {
  const lang = h('select', { onchange: () => post('/api/config', { view: { myLang: lang.value } }).then(r => { if (r.error) throw r; }).catch(() => { lang.value = S.view.myLang; toast(t('retry')); }) }, MINE.map(([value, text]) => h('option', { value, text }))); lang.value = S.view.myLang; // 고르면 화면 언어가 바로 바뀐다
  name ??= S.name || ''; const who = h('input', { placeholder: t('me.p.name'), maxlength: 200, autocomplete: 'off', oninput: () => { name = who.value; } }); who.value = name;
  return h('form', { class: 'wform', onsubmit: e => { e.preventDefault(); next(); } }, h('label', {}, h('span', { text: t('view.myLang') }), lang, h('small', { text: t('view.myLang.text') })), h('label', {}, h('span', { text: t('me.f.name') }), who), h('button', { hidden: true }));
}
async function keepFirst(S) {
  const r = await post('/api/config', { view: { myLang: $('#welcome select').value } }); if (r.error) throw r;
  if (name.trim() === (S.name || '')) return; // 이름만 바꾸고 내 정보의 다른 칸은 그대로 둔다
  const p = await get('/api/profile'), done = await post('/api/profile', { ...p, name: name.trim() }); if (!done.ok) throw done; S.name = name.trim();
}
function second(S) {
  chosen ??= new Set(S.channels || []); const conn = connection(S, chosen);
  const list = h('div', { class: 'tryq', role: 'group', 'aria-label': t('welcome.2.title') }, SITES.map(p => { const b = h('button', { onclick: () => { chosen.has(p) ? chosen.delete(p) : chosen.add(p); draw(); } }, icon(p), h('span', { text: PF[p] })); b.dataset.p = p; return b; }));
  const draw = () => { for (const b of list.children) b.setAttribute('aria-pressed', String(chosen.has(b.dataset.p))); conn.hidden = !chosen.size; showConnection(); };
  const q = new URLSearchParams(location.search).get('site'); if (q && S.demo) q.split(',').forEach(p => SITES.includes(p) && chosen.add(p)); // 화면 촬영용
  draw(); return h('div', {}, list, conn);
}
function third(S, ui) {
  const box = h('div', { 'aria-live': 'polite' });
  const draw = d => { const help = pullHelp(d, draw); box.replaceChildren(...(help ? [h('h3', { text: t('pull.title') }), help] : [])); };
  get('/api/models').then(draw).catch(() => {}); return h('div', {}, designs(ui.concept), box);
}
// ui: concept(디자인 바꾸기), finish(끝내고 방송 화면으로)
export function showWelcome(S, ui) {
  let busy = false;
  const go = async n => {
    if (busy) return; busy = true;
    try { if (step === 1 && n !== 1) await keepFirst(S); } catch { busy = false; return toast(t('retry')); }
    if (document.body.dataset.view !== 'welcome') return; // 저장하는 사이에 건너뛰었다
    if (n > 3) return ui.finish(); step = n; showWelcome(S, ui); $('#welcome h2').focus();
  };
  const body = [first, second, third][step - 1](S, ui, () => go(2));
  $('#welcome').replaceChildren(
    h('div', { class: 'wtop' }, h('nav', { class: 'seg', 'aria-label': t('welcome.name') }, [1, 2, 3].map(n => h('button', { 'aria-pressed': String(n === step), 'aria-current': n === step ? 'step' : null, onclick: () => go(n), text: `${n} ${t(`welcome.${n}`)}` }))), h('button', { class: 'btn', onclick: ui.finish, text: t('welcome.skip') })),
    h('div', { class: 'wbody' }, h('h2', { tabindex: -1, text: t(`welcome.${step}.title`) }), h('p', { class: 'hint', text: t(`welcome.${step}.text`) }), body),
    h('div', { class: 'wend' }, step > 1 && h('button', { class: 'btn', onclick: () => go(step - 1), text: t('welcome.back') }), h('button', { class: 'primary', onclick: () => go(step + 1), text: t(step === 3 ? 'welcome.done' : 'welcome.next') })));
}
