import { $, h, post, get, toast, flag, MINE } from './ui.js'; import { t, uiNow, fixed, num, common } from './i18n.js'; import { COUNTRIES, countryName } from './country.js'; import { setSound } from './gifts.js'; import { connection } from './connect.js'; import { regionSection } from './region.js'; import { accessSection } from './access.js'; import { designs, pullHelp } from './welcome.js';
const F = [['name', 1], ['country', 0], ['today', 1], ['about', 3], ['likes', 2], ['tone', 2], ['faq', 5], ['avoid', 2]]; // [칸, 줄 수]. 0은 목록에서 고른다
// 어디서 왔는지 묻는 채팅의 답에 쓴다. 적지 않으면 나라를 말하는 답변은 나오지 않는다.
const places = () => h('select', { name: 'country' }, h('option', { value: '', text: t('me.nowhere') }), COUNTRIES.map(c => [c, countryName(c, uiNow())]).sort((a, b) => a[1].localeCompare(b[1], uiNow())).map(([value, text]) => h('option', { value, text })));
let mine = 'ko'; // 지금 고른 내 언어
export async function showMe(S) {
  mine = S?.view?.myLang || 'ko'; const p = { country: 'KR', ...await get('/api/profile') }, form = h('form', { onsubmit: async e => { e.preventDefault(); await post('/api/profile', Object.fromEntries(new FormData(form))); toast(t('me.saved')); } }, F.map(([k, r]) => { const i = !r ? places() : r === 1 ? h('input', { name: k, placeholder: t(`me.p.${k}`), maxlength: 200 }) : h('textarea', { name: k, placeholder: t(`me.p.${k}`), rows: r, maxlength: 3000 }); i.value = p[k] || ''; return h('label', { class: 'f-' + k }, h('span', { text: t(`me.f.${k}`) }), i); }), h('button', { class: 'primary', text: t('me.save') }));
  $('#me').replaceChildren(h('div', { class: 'intro' }, h('h2', { text: t('me.title') }), h('p', { text: t('me.intro1') }), h('p', { text: t('me.intro2') }), tryout(form)), form);
}
// 예시 질문을 눌러 답변을 미리 본다. 지금 칸에 적힌 내용으로 만들고, 저장이나 통계 기록은 하지 않는다.
const Q = Object.entries(common.ask), WHY = ['profile', 'busy', 'ai'];
function tryout(form) {
  const out = h('div', { class: 'tryout', 'aria-live': 'polite' }), hint = text => out.replaceChildren(h('p', { class: 'hint', text }));
  const run = async (i, b) => {
    const [l, text] = q[i], ko = mine === uiNow() ? t(`try.q.${l}`) : ''; for (const x of list.children) { x.disabled = true; x.setAttribute('aria-pressed', String(x === b)); } hint(t('try.making')); // 화면 언어가 내 언어와 다르면 뜻을 보내지 않는다
    const r = await post('/api/try', { text, ko, profile: Object.fromEntries(new FormData(form)) }).catch(() => ({ error: 'ai' })); for (const x of list.children) x.disabled = false;
    if (!r.answers?.length) return hint(t(WHY.includes(r.error) ? `try.e.${r.error}` : 'try.none'));
    out.replaceChildren(h('ol', {}, r.answers.map(a => h('li', {}, h('p', { class: 'say', text: a.say }), a.text !== a.say && h('p', { class: 'orig', dir: 'auto', text: a.text }), a.ko !== a.say && h('p', { class: 'mean', dir: 'auto', text: a.ko })))));
  };
  const q = Q.filter(x => x[0] !== mine), list = h('div', { class: 'tryq' }, q.map(([l, text], i) => h('button', { type: 'button', 'aria-pressed': 'false', title: text, onclick: e => run(i, e.currentTarget) }, flag(l), h('span', { text: t(`try.q.${l}`) }))));
  const n = new URLSearchParams(location.search).get('try'); if (n && q[n - 1]) setTimeout(() => list.children[n - 1].click(), 300); // 화면 촬영용
  return h('section', { class: 'try' }, h('h3', { text: t('try.title') }), h('p', { text: t('try.intro') }), list, out);
}
const gb = n => n ? (n / 1e9 < 1 ? `${num(Math.round(n / 1e6))}MB` : `${fixed(n / 1e9)}GB`) : t('model.nosize'), sec = ms => t('speed.sec', { s: fixed(ms / 1000) });
// 번역과 답변에 쓸 모델을 고른다. 누르는 즉시 저장되고 다음 채팅부터 쓴다.
function models() {
  const box = h('div', { class: 'models' }, h('p', { class: 'hint', text: t('model.finding') })), out = h('div', { class: 'speed', 'aria-live': 'polite' });
  const save = async b => { const r = await post('/api/config', b).catch(() => ({ error: 'net' })); toast(t(r.error ? 'model.badsave' : 'model.saved')); out.replaceChildren(); await draw(); };
  const say = text => out.replaceChildren(h('p', { class: 'hint', text }));
  const measure = async e => {
    const b = e.currentTarget; b.disabled = true; say(t('speed.wait'));
    const r = await post('/api/bench').catch(() => ({ error: 'model' })); b.disabled = false;
    if (r.error) return say(t(r.error === 'busy' ? 'speed.busy' : 'speed.fail'));
    out.replaceChildren(h('dl', {}, [[t('speed.first'), sec(r.translate.first), r.translate.model], [t('speed.rest'), sec(r.translate.rest), r.translate.model], [t('speed.reply'), sec(r.reply.ms), r.reply.model]].flatMap(([k, v, m]) => [h('dt', { text: k }), h('dd', {}, h('b', { text: v }), h('span', { text: m }))])), h('p', { class: 'hint', text: t('speed.note') }));
  };
  const draw = async () => {
    const d = await get('/api/models').catch(() => null); if (!d) return box.replaceChildren(h('p', { class: 'hint', text: t('model.unread') }));
    const twice = new Set(d.models.map(m => m.name).filter((n, i, a) => a.indexOf(n) !== i));
    const sel = (label, value, auto, key) => {
      const s = h('select', { onchange: () => save(d.one ? { model: s.value, replyModel: s.value } : { [key]: s.value }) }, h('option', { value: '', text: auto ? t('model.autonow', { name: auto, size: gb(d.models.find(m => m.name === auto)?.size) }) : t('model.auto') }), value && !d.models.some(m => m.id === value) && h('option', { value, text: t('model.gone', { name: value.replace(/^openai::/, '') }) }), d.models.map(m => h('option', { value: m.id, text: `${m.name}${twice.has(m.name) ? (m.server === 'ollama' ? ' (Ollama)' : ' (LM Studio)') : ''}${t('sep')}${gb(m.size)}` })));
      s.value = value; return h('label', {}, h('span', { text: label }), s);
    };
    const one = v => h('button', { 'aria-pressed': String(d.one === v), onclick: () => d.one !== v && save(v ? { oneModel: true, model: d.model, replyModel: d.model } : { oneModel: false }), text: t(v ? 'model.one' : 'model.two') });
    box.replaceChildren(...[h('div', { class: 'seg', role: 'group', 'aria-label': t('model.how') }, one(false), one(true)),
      h('div', { class: 'pickm' }, d.one ? sel(t('model.both'), d.model, d.auto.translate) : [sel(t('model.translate'), d.model, d.auto.translate, 'model'), sel(t('model.reply'), d.replyModel, d.auto.reply, 'replyModel')]),
      d.notice && h('p', { class: 'warn', role: 'status', text: d.notice }), pullHelp(d, draw), d.models.length > 0 && h('div', { class: 'inline' }, h('button', { onclick: measure, text: t('speed.go') })), out].filter(Boolean));
    const at = new URLSearchParams(location.search).get('at'); if (at && !['connect', 'region', 'operator', 'view', 'log'].includes(at) && box.isConnected) { box.parentElement.scrollIntoView(); if (at === 'speed') box.querySelector('.inline button')?.click(); } // 화면 촬영용
  };
  draw(); return h('section', {}, h('h2', { text: t('model.title') }), h('p', { text: t('model.text') }), box);
}
// 알림음은 처음에 꺼져 있다. 켜면 바로 한 번 들려준다.
function screen(S) {
  const on = [[true, 'view.show'], [false, 'view.hide']], some = (k, vs) => vs.map(v => [v, `view.${k}.${v}`]); // [이름, 설명이 있는지, 고를 것]
  const V = [['myLang', 1], ['dark', 1, some('dark', ['light', 'dark', 'auto'])], ['size', 1, some('size', ['s', 'm', 'l'])], ['follow', 1, some('follow', ['all', 'ask', 'off'])], ['alert', 1, some('alert', ['big', 'small', 'off'])], ['time', 0, on], ['src', 1, on], ['flag', 1, on], ['lang', 0, on]];
  const v = { ...S.view }, note = h('p', { class: 'hint', text: t('view.roman') });
  const row = ([k, more, o]) => {
    const many = !o, name = t(`view.${k}`), seg = many ? h('select', { 'aria-label': name, onchange: () => set(seg.value) }, MINE.map(([value, text]) => h('option', { value, text }))) : h('div', { class: 'seg', role: 'group', 'aria-label': name }); // 고를 것이 많으면 목록으로 연다
    const draw = () => { if (many) { seg.value = v[k]; note.hidden = v[k] === 'ko'; } else seg.replaceChildren(...o.map(([x, key]) => h('button', { 'aria-pressed': String(v[k] === x), text: t(key), onclick: () => set(x) }))); };
    const set = async x => { const old = v[k]; if (old === x) return; v[k] = x; draw(); const r = await post('/api/config', { view: { [k]: x } }).catch(() => ({ error: 1 })); if (r.error) { v[k] = old; draw(); toast(t('retry')); } };
    draw(); return h('li', {}, h('div', {}, h('b', { text: name }), !!more && h('small', { text: t(`view.${k}.text`) }), k === 'myLang' && note), seg);
  };
  const el = h('section', { class: 'screen' }, h('h2', { text: t('view.title') }), h('ul', {}, V.map(row)));
  if (new URLSearchParams(location.search).get('at') === 'view') setTimeout(() => el.scrollIntoView(), 500); // 화면 촬영용
  return el;
}
function bell(S) {
  const seg = h('div', { class: 'seg', role: 'group', 'aria-label': t('bell.title') }), draw = () => seg.replaceChildren(...[false, true].map(v => h('button', { 'aria-pressed': String(!!S.sound === v), text: t(v ? 'on' : 'off'), onclick: async () => {
    if (!!S.sound === v) return; const old = S.sound; S.sound = v; setSound(v, true); draw();
    await post('/api/config', { sound: v }).catch(() => { S.sound = old; setSound(old); draw(); toast(t('retry')); });
  } })));
  if (new URLSearchParams(location.search).get('at') === 'bell') setTimeout(() => seg.lastChild.click(), 300); // 화면 촬영용
  draw(); return h('section', { class: 'bell' }, h('h2', { text: t('bell.title') }), h('p', { text: t('bell.text') }), seg);
}
// 설정 옮기기. 세션 ID와 운영자 링크는 서버가 내보내지 않고, 파일에 적혀 있어도 받지 않는다.
function moving(applied) {
  const bad = () => toast(t('move.bad')), file = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: async () => {
    const f = file.files[0]; file.value = ''; if (!f) return; let b; try { if (f.size > 9e4) return bad(); b = JSON.parse(await f.text()); } catch { return bad(); }
    const r = await post('/api/settings', b).catch(() => ({ error: 'net' })); if (r.error) return r.error === 'net' ? toast(t('retry')) : bad();
    applied(r); toast(t(r.noModel ? 'move.nomodel' : 'move.done'));
  } });
  return h('section', {}, h('h2', { text: t('move.title') }), h('p', { text: t('move.text') }), h('div', { class: 'inline' }, h('a', { class: 'btn', href: '/api/settings.json', download: 'live-chat-settings.json', text: t('move.out') }), h('button', { onclick: () => file.click(), text: t('move.in') }), file));
}
// 왼쪽 목차. 한 번에 하나만 보이고, 고른 곳은 설정을 다시 열어도 그대로다. 안 보이는 것도 그려 두어 상태가 계속 맞는다.
const TABS = ['view', 'connect', 'model', 'bell', 'operator', 'log'], AT = { design: 'view', keys: 'view', region: 'connect', speed: 'model' };
let tab = null;
export function openTab(id) {
  if (tab !== id) $('#set').scrollTop = 0; tab = id; for (const b of document.querySelectorAll('.toc button')) b.setAttribute('aria-current', b.dataset.tab === id ? 'page' : 'false');
  for (const p of document.querySelectorAll('#set .tab')) p.hidden = p.dataset.tab !== id;
}
// ui: concept(디자인 바꾸기), welcome(시작 화면 열기), applied(가져온 설정을 화면에 맞추기)
export function showSet(S, ui) {
  const wipe = h('button', { class: 'danger', text: t('log.wipe'), onclick: async () => {
    if (wipe.dataset.sure) { await post('/api/wipe', { confirm: 'wipe' }); wipe.textContent = t('log.wipe'); delete wipe.dataset.sure; }
    else { wipe.dataset.sure = 1; wipe.textContent = t('log.sure'); setTimeout(() => { delete wipe.dataset.sure; wipe.textContent = t('log.wipe'); }, 5000); }
  } }), log = h('section', {}, h('h2', { text: t('log.title') }), h('p', { text: t('log.text') }), h('div', { class: 'inline' }, h('button', { onclick: () => post('/api/broadcast'), text: t('log.new') }), wipe));
  const keys = h('section', {}, h('h2', { text: t('keys.title') }), h('dl', { class: 'keys' }, [['1 2 3', 'pick'], ['↑ ↓', 'move'], ['E', 'lang'], ['M', 'set'], ['Esc', 'latest']].flatMap(([k, d]) => [h('dt', {}, h('kbd', { text: k })), h('dd', { text: t(`keys.${d}`) })])));
  const again = h('section', {}, h('h2', { text: t('welcome.name') }), h('div', { class: 'inline' }, h('button', { onclick: ui.welcome, text: t('welcome.again') })));
  const kids = { view: [h('section', {}, h('h2', { text: t('design.title') }), designs(ui.concept)), screen(S), keys, again], connect: [connection(S), regionSection(S)], model: [models()], bell: [bell(S)], operator: [accessSection(S)], log: [log, moving(ui.applied)] };
  $('#set').replaceChildren(h('nav', { class: 'toc', 'aria-label': t('toc.label') }, TABS.map(id => h('button', { 'data-tab': id, onclick: () => openTab(id), text: t(`toc.${id}`) }))), h('div', {}, TABS.map(id => h('div', { class: 'tab', 'data-tab': id }, kids[id]))));
  const at = new URLSearchParams(location.search).get('at'), to = AT[at] || at; openTab(tab || (TABS.includes(to) ? to : 'view')); // at은 화면 촬영용
  if (new URLSearchParams(location.search).get('at') === 'log') setTimeout(() => { log.scrollIntoView(); wipe.click(); }, 500); // 화면 촬영용. 한 번만 눌러 확인 문구까지만 띄운다
}
