// 설정 화면의 '채팅 연결'. 주소를 만들고 검사하는 부분은 서버와 테스트에서도 그대로 쓴다.
import { h, PF, icon, post, get, toast } from './ui.js'; import { t, clock, date, ago } from './i18n.js';

/* ---------- 채팅창 주소 ---------- */
// 칸 이름, 도움말, 틀렸을 때의 말은 언어 파일의 site.플랫폼.label, hint, bad에 있다.
const HEX = /^[0-9a-f]{32}$/i, VIDEO = /^[\w-]{10}[AEIMQUYcgkosw048]$/; // 유튜브 영상 ID의 마지막 글자는 이 16개뿐이다. 11글자 채널 이름을 걸러낸다
const afterAt = s => s.find(x => x.startsWith('@'))?.slice(1);
const SITE = {
  youtube: { hosts: ['youtube.com', 'youtu.be'], ok: v => VIDEO.test(v), url: v => `https://www.youtube.com/live_chat?is_popout=1&v=${encodeURIComponent(v)}`,
    from: (s, u) => u.searchParams.get('v') || (u.hostname.endsWith('youtu.be') ? s[0] : ['live', 'video', 'embed', 'shorts'].includes(s[0]) ? s[1] : '') },
  tiktok: { hosts: ['tiktok.com'], ok: v => /^[\w.]{2,24}$/.test(v) && !v.endsWith('.'), url: v => `https://www.tiktok.com/@${encodeURIComponent(v)}/live`, from: s => afterAt(s) },
  twitch: { hosts: ['twitch.tv'], ok: v => /^[a-z0-9]\w{2,24}$/i.test(v), url: v => `https://www.twitch.tv/popout/${encodeURIComponent(v)}/chat`, tidy: v => v.toLowerCase(),
    from: s => ['popout', 'moderator', 'u'].includes(s[0]) ? s[1] : ['videos', 'directory', 'settings', 'downloads'].includes(s[0]) ? '' : s[0] },
  chzzk: { hosts: ['chzzk.naver.com'], ok: v => HEX.test(v), url: v => `https://chzzk.naver.com/live/${encodeURIComponent(v)}/chat`, tidy: v => v.toLowerCase(), from: s => s.find(x => HEX.test(x)) },
  instagram: { hosts: ['instagram.com'], ok: v => /^[\w.]{1,30}$/.test(v), url: v => `https://www.instagram.com/${encodeURIComponent(v)}/live/`, from: s => s[0] },
  facebook: { hosts: ['facebook.com'], ok: v => /^[\w.-]+(\/[\w.-]+){0,3}$/.test(v) && !/\.\./.test(v), url: v => v.startsWith('watch/') ? `https://www.facebook.com/watch/live/?v=${encodeURIComponent(v.slice(6))}` : `https://www.facebook.com/${v}`,
    from: (s, u) => u.searchParams.get('v') ? 'watch/' + u.searchParams.get('v') : s.join('/') },
  x: { hosts: ['x.com', 'twitter.com'], ok: v => /^\w{1,15}$/.test(v), url: v => `https://x.com/${encodeURIComponent(v)}/livechat`, from: s => s[0] },
  kick: { hosts: ['kick.com'], ok: v => /^[\w-]{3,30}$/.test(v), url: v => `https://kick.com/popout/${encodeURIComponent(v)}/chat`, tidy: v => v.toLowerCase(), from: s => s[0] === 'popout' ? s[1] : s[0] },
  soop: { hosts: ['sooplive.co.kr', 'sooplive.com'], ok: v => /^[a-z0-9]{2,20}$/i.test(v), url: v => `https://play.sooplive.co.kr/${encodeURIComponent(v)}`, tidy: v => v.toLowerCase(), from: s => s[0] === 'station' ? s[1] : s[0] }
};
const MAIN = ['youtube', 'tiktok', 'twitch', 'chzzk']; // 처음부터 펼쳐 두는 곳. 나머지는 '다른 플랫폼'에 접어 둔다
export const SITES = Object.keys(SITE);
// 이름이나 주소를 받아 { value, url } 또는 { error }를 돌려준다. 빈 칸은 { value: '' }.
export function parseChannel(p, raw) {
  const site = SITE[p], s = String(raw ?? '').trim(), bad = () => ({ error: t(`site.${p}.bad`) }); if (!site) return { error: t('conn.unknown') }; if (!s) return { value: '' };
  let v = s;
  if (s.includes('/')) {
    let u; try { u = new URL(/^https?:\/\//i.test(s) ? s : 'https://' + s); } catch { return bad(); }
    if (!site.hosts.some(x => u.hostname === x || u.hostname.endsWith('.' + x))) return { error: t('conn.wrong', { name: PF[p] }) };
    v = site.from(u.pathname.split('/').filter(Boolean), u) || '';
  } else if (['tiktok', 'twitch', 'instagram', 'x', 'kick'].includes(p)) v = s.replace(/^@/, '');
  if (!site.ok(v)) return bad();
  if (site.tidy) v = site.tidy(v); return { value: v, url: site.url(v) };
}
// 저장할 채널 이름. 하나라도 틀리면 null.
export function cleanChannels(o) {
  if (!o || typeof o !== 'object') return null; const r = {};
  for (const p of SITES) { if (!(p in o)) continue; const c = parseChannel(p, o[p]); if (c.error) return null; r[p] = c.value; }
  return r;
}
// 세션 ID만 넣어도, 세션 ID가 든 주소를 통째로 넣어도 받는다.
export function parseSession(raw) { const s = String(raw ?? '').trim(), v = s.match(/[?&]session=([^&#\s]+)/)?.[1] ?? s; return /^[\w-]{1,80}$/.test(v) ? v : ''; }

/* ---------- 연결 상태 문구 ---------- */
export function seenText(ts, now = Date.now()) {
  if (!ts) return [t('seen.none'), '']; const min = Math.floor(Math.max(0, now - ts) / 60e3), today = new Date(ts).toDateString() === new Date(now).toDateString();
  return [today ? clock(ts) : `${date(ts)} ${clock(ts)}`, min < 1 ? t('seen.now') : min < 60 ? ago(min, 'minute') : min < 1440 ? ago(Math.floor(min / 60), 'hour') : ago(Math.floor(min / 1440), 'day')];
}
// 화면 위에 늘 보이는 마지막 채팅 시각. 중계만 연결된 채 채팅창이 닫혀도 알 수 있게, 5분 넘게 조용하면 창이 열려 있는지 묻는다.
export const QUIET = 5 * 60e3;
export function lastChat(seen, now = Date.now()) {
  const [p, ts] = Object.entries(seen || {}).sort((a, b) => b[1] - a[1])[0] || [];
  if (!ts) return { text: t('seen.isopen'), quiet: true };
  const quiet = now - ts >= QUIET, text = `${t('seen.last', { name: PF[p] || p })} ${seenText(ts, now)[1]}`;
  return { text: quiet ? [text, t('seen.isopen')].join(t('sep')) : text, quiet };
}
// 중계 서버는 틀린 세션 ID도 받아주므로, 채팅이 실제로 와야 연결됐다고 말한다.
export function verdict(s) {
  if (s.demo) return t('v.demo');
  if (s.ssn === 'connecting') return t('v.connecting');
  if (s.ssn === 'retrying') return t('v.retrying');
  if (s.ssn !== 'connected') return t('v.off');
  if (Math.max(0, ...Object.values(s.seen || {})) >= (s.since || 0)) return t('v.on');
  return t('v.quiet');
}

/* ---------- 화면 ---------- */
let saved = {}, live = null;
const keep = async (p, value) => { if ((saved[p] || '') === value) return; saved[p] = value; const r = await post('/api/config', { channels: { [p]: value } }).catch(() => ({ error: 'net' })); if (r.error) { delete saved[p]; toast(t('conn.badsave')); } live?.(); };

function field(p) {
  const note = h('p', { class: 'cnote', id: `note-${p}` });
  const input = h('input', { id: `ch-${p}`, autocomplete: 'off', spellcheck: 'false', autocapitalize: 'off', maxlength: 300, 'aria-describedby': `note-${p}` });
  const open = h('button', { type: 'button', 'aria-label': t('conn.open.of', { name: PF[p] }), text: t('conn.open'), onclick: () => { const c = parseChannel(p, input.value); if (c.url) window.open(c.url, '_blank', 'noopener,noreferrer,width=520,height=820'); } });
  const show = strict => {
    const c = parseChannel(p, input.value), bad = strict && !!c.error; open.disabled = !c.url; input.setAttribute('aria-invalid', String(bad));
    note.textContent = bad ? c.error : c.url || t(`site.${p}.hint`); note.title = c.url || ''; note.classList.toggle('bad', bad); return c;
  };
  input.addEventListener('input', () => show(false));
  input.addEventListener('change', () => { const c = show(true); if (c.error) return; input.value = c.value; keep(p, c.value); });
  const fill = () => { if (document.activeElement !== input && !input.value) input.value = saved[p] || ''; show(false); }; fill();
  return { fill, el: h('div', {}, h('label', { for: `ch-${p}` }, icon(p), t(`site.${p}.label`)), h('div', { class: 'inline' }, input, open), note) };
}

// only: 시작 화면에서 고른 플랫폼(Set). 있으면 그 플랫폼의 칸만 보인다. 고른 것이 바뀌면 showConnection()을 부른다.
export function connection(S, only) {
  const fields = SITES.map(field), says = h('p', { class: 'cstate', role: 'status' }), seen = h('div', { class: 'seen' });
  const sid = h('input', { type: 'password', autocomplete: 'off', spellcheck: 'false', maxlength: 500, 'aria-label': t('conn.id') });
  const join = h('form', { class: 'inline', onsubmit: async e => {
    e.preventDefault(); const v = parseSession(sid.value); if (!v) return toast(t(sid.value.trim() ? 'conn.id.bad' : 'conn.id.empty'));
    const r = await post('/api/config', { ssnSession: v }).catch(() => ({ error: 'net' })); if (r.error) return toast(t('retry'));
    sid.value = ''; showConnection(r); toast(t(r.demo ? 'conn.saveddemo' : 'conn.started'));
  } }, sid, h('button', { class: 'primary', text: t('conn.go') }));
  let last = S;
  live = (s = last) => {
    last = s; if (only) fields.forEach((f, i) => { f.el.hidden = !only.has(SITES[i]); }); sid.placeholder = t(s.hasSession ? 'conn.id.has' : 'conn.id.none');
    const text = verdict(s); if (says.textContent !== text) says.textContent = text; // 같은 문구를 다시 읽어 주지 않게 한다
    seen.replaceChildren(...SITES.filter(p => only ? only.has(p) : MAIN.includes(p) || saved[p] || s.seen?.[p]).map(p => { const ts = s.seen?.[p], [at, when] = seenText(ts); return h('div', { class: ts || saved[p] ? '' : 'off' }, icon(p), h('p', {}, h('span', { text: t('seen.last', { name: PF[p] }) }), h('b', { text: at }), h('small', { text: ts ? when : t(saved[p] ? 'seen.isopen' : 'seen.nochannel') }))); }));
  };
  live(S); get('/api/channels').then(c => { saved = { ...c, ...saved }; fields.forEach(f => f.fill()); live(); }).catch(() => toast(t('conn.unread')));
  const step = (n, more, ...kids) => h('li', {}, h('b', { text: t(`conn.${n}`) }), more && h('p', { text: t(`conn.${n}.text`) }), kids);
  const el = h('section', { id: only ? null : 'connect', class: 'conn' }, !only && h('h2', { text: t('conn.title') }), h('ol', { class: 'steps' },
    step(1, true, h('div', { class: 'inline' }, h('a', { class: 'btn', href: 'https://socialstream.ninja', target: '_blank', rel: 'noopener noreferrer', text: t('conn.1.go') }))),
    step(2, true, h('div', { class: 'chans' }, (only ? fields : fields.slice(0, 4)).map(f => f.el)), !only && h('details', { class: 'morep' }, h('summary', {}, t('conn.more'), h('span', {}, SITES.slice(4).map(icon))), h('div', { class: 'chans' }, fields.slice(4).map(f => f.el)))),
    step(3, true), step(4, true, join), step(5, false, says, seen)));
  const q = new URLSearchParams(location.search); if (q.get('at') === 'connect') setTimeout(() => el.scrollIntoView(q.has('end') ? false : true), 300); // 화면 촬영용
  if (q.has('fill')) setTimeout(() => ['https://youtu.be/dQw4w9WgXcQ', '@sample.live', '새벽 감자', '0123456789abcdef0123456789abcdef'].forEach((v, i) => { const e = el.querySelectorAll('.chans input')[i]; e.value = v; e.dispatchEvent(new Event('change')); }), 600); // 화면 촬영용
  return el;
}
// 새 상태가 올 때마다 부른다. 입력 중인 칸은 건드리지 않는다.
export function showConnection(s) { live?.(s); }
