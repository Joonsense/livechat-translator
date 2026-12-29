// 화면 언어. 문구는 모두 public/lang 의 파일에 있고, 서버와 화면이 함께 쓴다.
// 화면 언어는 '내 언어'를 따른다. 파일이 없는 언어는 영어로 보인다.
//   {이름}            값을 넣는다. 숫자는 그 언어의 모양으로 적는다
//   {n:# vote|# votes} 하나일 때와 여럿일 때가 다른 언어에서 쓴다. #은 그 숫자
//   *굵게*             bold()로 그릴 때만 쓴다
export const FILES = ['ko', 'en', 'ja', 'zh', 'es', 'id'], RTL = ['ar'];
const TAG = { ko: 'ko-KR', en: 'en-US', ja: 'ja-JP', zh: 'zh-CN', es: 'es', id: 'id-ID' };
const screen = typeof document !== 'undefined', made = new Map();
const read = screen ? f => fetch(`/lang/${f}.json`).then(r => { if (!r.ok) throw new Error('lang ' + r.status); return r.json(); })
  : await import('node:fs').then(fs => f => JSON.parse(fs.readFileSync(new URL(`../lang/${f}.json`, import.meta.url), 'utf8')));

export function speaker(lang, book) {
  const tag = TAG[lang], plural = new Intl.PluralRules(tag), kept = new Map();
  const nf = (o, k = JSON.stringify(o)) => kept.get(k) || kept.set(k, new Intl.NumberFormat(tag, o)).get(k), df = (o, k = 'd' + JSON.stringify(o)) => kept.get(k) || kept.set(k, new Intl.DateTimeFormat(tag, o)).get(k);
  const num = n => nf({ maximumFractionDigits: 2 }).format(Number(n || 0));
  const put = (s, v = {}) => s.replace(/\{(\w+)(?::([^{}]*))?\}/g, (_, k, forms) => {
    const x = v[k]; if (!forms) return typeof x === 'number' ? num(x) : x ?? '';
    const [one, other] = forms.split('|'); return (plural.select(x) === 'one' ? one : other).replace('#', () => num(x));
  });
  return {
    lang, tag, num, has: k => k in book, t: (k, v) => k in book ? put(book[k], v) : k,
    parts: (k, v) => (book[k] ?? k).split('*').map((s, i) => [put(s, v), i % 2 === 1]), // [글, 굵게]
    pct: (n, all) => nf({ style: 'percent', maximumFractionDigits: 0 }).format(all ? n / all : 0),
    fixed: (n, d = 1) => nf({ minimumFractionDigits: d, maximumFractionDigits: d }).format(n),
    clock: ts => df(lang === 'en' ? { hour: 'numeric', minute: '2-digit' } : { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(ts),
    date: ts => df({ month: 'short', day: 'numeric' }).format(ts), short: ts => df({ month: 'numeric', day: 'numeric' }).format(ts), day: ts => df({ month: 'short', day: 'numeric', weekday: 'short' }).format(ts),
    ago: (n, unit) => new Intl.RelativeTimeFormat(tag).format(-n, unit)
  };
}
export const uiLang = my => FILES.includes(my) ? my : 'en', words = my => made.get(uiLang(my)); // words: 이미 읽은 언어
export const common = await read('common'); // 언어와 상관없이 늘 같은 말
if (!screen) for (const f of FILES) made.set(f, speaker(f, read(f))); // 서버는 처음에 모두 읽어 둔다

let now = words('ko'), my = 'ko';
export const myNow = () => my, uiNow = () => now.lang;
export const t = (k, v) => now.t(k, v), parts = (k, v) => now.parts(k, v), num = n => now.num(n), pct = (n, all) => now.pct(n, all), fixed = (n, d) => now.fixed(n, d);
export const clock = x => now.clock(x), date = x => now.date(x), short = x => now.short(x), day = x => now.day(x), ago = (n, u) => now.ago(n, u);
// 이름표. 읽을 때마다 지금 언어로 나온다.
export const named = (keys, f) => Object.defineProperties({}, Object.fromEntries(keys.map(k => [k, { enumerable: true, get: () => f(k) }])));

// HTML에 적어 둔 자리를 채운다. data-t는 글, data-t-label은 읽어 주는 이름, data-t-w는 자리를 잡아 둘 글.
function paint() {
  for (const e of document.querySelectorAll('[data-t]')) e.textContent = t(e.dataset.t);
  for (const e of document.querySelectorAll('[data-t-label]')) e.setAttribute('aria-label', t(e.dataset.tLabel));
  for (const e of document.querySelectorAll('[data-t-w]')) e.dataset.w = e.dataset.tW.split(' ').map(k => t(k)).join('\n'); // 한 줄에 하나씩. 가장 긴 글만큼 자리를 잡는다
}
let turn = 0;
// 화면 언어를 바꾼다. 읽는 사이에 다시 바뀌면 나중 것만 쓴다. 쓰게 되면 true.
export async function useLang(to) {
  const mine = ++turn, l = uiLang(to); if (!made.has(l)) { const b = await read(l); made.set(l, speaker(l, b)); } if (mine !== turn) return false;
  now = made.get(l); my = to; if (screen) { const d = document.documentElement; d.lang = l; d.dir = RTL.includes(to) ? 'rtl' : 'ltr'; paint(); } return true;
}
if (screen) await useLang(document.documentElement.dataset.my || 'ko'); // 서버가 HTML에 내 언어를 적어 보낸다
