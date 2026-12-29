// 설정 화면의 '운영자 접속'. 링크는 비밀번호와 같아서 화면에 띄우지 않고 복사만 한다.
import { h, post, get, toast } from './ui.js'; import { t } from './i18n.js';
// 상태를 [문구, 사람이 봐야 하는지]로 바꾼다.
export function accessText(o) {
  if (!o?.on) return [t('access.off'), false];
  if (o.state === 'open') return [o.viewers ? t('access.viewers', { n: o.viewers }) : t('access.open'), false];
  if (o.state === 'nolan') return [t('access.nolan'), true];
  return [t('access.retrying'), true];
}
let live = null;
export function accessSection(S) {
  const seg = h('div', { class: 'seg', role: 'group', 'aria-label': t('access.title') }), says = h('p', { role: 'status' });
  const set = async v => { const r = await post('/api/config', { operator: v }).catch(() => ({ error: 'net' })); r.error ? toast(t('retry')) : live(r); };
  const buttons = [false, true].map(v => h('button', { text: t(v ? 'on' : 'off'), onclick: () => set(v) })); seg.append(...buttons);
  const copy = h('button', { text: t('access.copy'), onclick: async () => { try { const { link } = await get('/api/operator'); await navigator.clipboard.writeText(link); toast(t('access.copied')); } catch { toast(t('access.nocopy')); } } });
  const line = h('div', { class: 'inline' }, copy);
  live = s => {
    const o = s.operator; buttons.forEach((b, i) => b.setAttribute('aria-pressed', String((o?.on === true) === (i === 1)))); line.hidden = o?.state !== 'open';
    const [text, bad] = accessText(o); says.className = bad ? 'warn' : 'hint'; if (says.textContent !== text) says.textContent = text; // 같은 문구를 다시 읽어 주지 않게 한다
  };
  const el = h('section', { class: 'bell region' }, h('h2', { text: t('access.title') }), h('p', { text: t('access.text') }), seg, line, says);
  if (new URLSearchParams(location.search).get('at') === 'operator') setTimeout(() => el.scrollIntoView(), 500); // 화면 촬영용
  live(S); return el;
}
export function showAccess(s) { live?.(s); }
