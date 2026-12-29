// 설정 화면의 '화면 구역 읽기'. 늘 읽거나, 채팅 연결이 끊겼을 때만 읽는 맥 전용 보조 기능이다.
import { h, post, toast, icon, PF } from './ui.js'; import { t } from './i18n.js';
export const reading = s => s?.region?.on === true && s.region.state === 'on';
const STATES = ['starting', 'on', 'pick', 'permission', 'build', 'mac', 'retrying'], FAILS = ['build', 'mac', 'demo', 'busy', 'cancel'];
// 상태를 [문구, 사람이 봐야 하는지]로 바꾼다.
export function regionText(s) {
  const r = s?.region || {}, f = s?.screen || {}; if (r.picking) return [t('region.picking'), false];
  if (s?.demo) return [t('region.demo'), false];
  if (!r.on && f.fallback) return f.need ? [t(`region.s.${f.need}`), true] : [t(`region.f.${['ready', 'lost'].includes(f.state) ? f.state : 'link'}`), f.state === 'link']; // 끊기기 전에 할 일을 미리 알린다
  if (!r.on) return [t(r.picked ? 'region.off.picked' : 'region.off'), false];
  return [t(`region.s.${STATES.includes(r.state) ? r.state : 'starting'}`), ['pick', 'permission', 'build', 'mac', 'retrying'].includes(r.state)];
}
// 보여줄 구역 자리. 고른 구역 전부와, 자리가 남았으면 새로 고를 빈자리 하나.
export function slots(areas = []) { const free = areas.findIndex(a => !a.picked); return areas.map((a, i) => i).filter(i => areas[i].picked || i === free); }
let live = null;
export function regionSection(S) {
  let s = S, drawn = ''; const says = h('p', { role: 'status' }), cpu = h('p', { class: 'hint' }), list = h('ul', { class: 'areas' });
  const save = async b => { const r = await post('/api/config', b).catch(() => ({ error: 'net' })); r.error ? toast(t('retry')) : live(r); return !r.error; };
  const toggle = (key, id, on) => {
    const name = `region.${id}`, buttons = [false, true].map(v => h('button', { text: t(v ? 'on' : 'off'), onclick: () => save({ [key]: v }) })); // 막혔을 때 켜기를 다시 누르면 다시 시도한다
    const el = h('li', {}, h('div', {}, h('b', { text: t(name) }), h('small', { text: t(`region.${id}.text`) })), h('div', { class: 'seg', role: 'group', 'aria-label': t(name) }, ...buttons));
    return { el, draw: () => buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(on() === (i === 1)))) };
  };
  const always = toggle('region', 'always',() => s.region?.on === true && !s.screen?.fallback), auto = toggle('fallback', 'auto',() => s.screen?.fallback === true);
  const ask = async (what, slot, done, fail) => { const r = await post(`/api/region/${what}`, { slot }).catch(() => ({})); toast(r.ok ? t(done) : FAILS.includes(r.error) ? t(`region.e.${r.error}`) : t(fail)); };
  const row = i => {
    const a = s.screen.areas[i], busy = !!s.region?.picking, sel = h('select', { 'aria-label': t('region.pf', { n: i + 1 }) }, ...Object.keys(PF).map(value => h('option', { value, text: PF[value] }))); sel.value = a.platform;
    sel.onchange = async () => { if (!await save({ areas: s.screen.areas.map((x, j) => j === i ? sel.value : x.platform) })) sel.value = a.platform; else list.querySelector(`[data-slot="${i}"] select`)?.focus({ preventScroll: true }); };
    const buttons = [h('button', { text: t(a.picked ? 'region.again' : 'region.choose'), onclick: () => ask('select', i, 'region.done', 'region.fail') })];
    if (a.picked) buttons.push(h('button', { text: t('region.remove'), onclick: () => ask('remove', i, 'region.removed', 'retry') }));
    for (const b of buttons) b.disabled = busy;
    const li = h('li', {}, h('label', {}, icon(a.platform), sel), h('div', { class: 'inline' }, ...buttons)); li.dataset.slot = i; return li;
  };
  const show = x => {
    s = x; always.draw(); auto.draw();
    const areas = s.screen?.areas || [], look = JSON.stringify([s.region?.picking, areas.map(a => [a.platform, a.picked])]);
    if (look !== drawn) { drawn = look; list.replaceChildren(...slots(areas).map(row)); } // 고르는 중인 목록이 닫히지 않게 바뀐 때만 다시 그린다
    const [text, bad] = regionText(s); says.className = bad ? 'warn' : 'hint'; if (says.textContent !== text) says.textContent = text; // 같은 문구를 다시 읽어 주지 않게 한다
    cpu.textContent = s.screen?.cpu == null ? t('region.cpu.none') : t('region.cpu', { n: s.screen.cpu });
  };
  const el = h('section', { class: 'screen region' }, h('h2', { text: t('region.title') }), h('p', { text: t('region.text') }), h('ul', {}, always.el, auto.el), list, says, h('p', { class: 'hint', text: t('region.note') }), cpu);
  const q = new URLSearchParams(location.search), shot = S.demo && q.get('region'); // 화면 촬영용. 예시 모드에서만 상태를 흉내 낸다
  live = shot ? () => show({ region: { on: shot !== 'off', state: shot, picked: true }, screen: { fallback: q.has('fallback'), state: q.get('fallback'), need: '', cpu: null, areas: ['youtube', 'tiktok', 'chzzk', 'other'].map((platform, i) => ({ platform, picked: i < (q.get('areas') ?? 2) })) } }) : show;
  if (q.get('at') === 'region') setTimeout(() => el.scrollIntoView(), 500); // 화면 촬영용
  live(S); return el;
}
export function showRegion(s) { live?.(s); }
