// 시청자 이름을 내 언어로 소리 내어 읽을 수 있게 적는다. putri.ayu → 뿌뜨리 아유
// 규칙으로 읽을 수 있을 때만 적고, 자신이 없으면 빈 글자를 돌려준다. 그때 화면은 이름을 원래대로 둔다.
import { say, RULED } from './say.mjs'; import { roman } from './roman.mjs';

// 로마자 이름은 글자만 보고 어느 나라 소리인지 알 수 없다. 영어로 채팅해도 이 이름이 들어 있으면 인도네시아어로 읽는다.
const ID_NAMES = new Set('adi adit aditya agung agus ahmad amel andika anggi anisa annisa arif aulia ayu bagas bagus bambang bayu budi bunga cahya citra dedi dewi dian dika dimas dinda eka fajar farhan fauzan fitri galih gilang hendra ika ilham indah indra intan irfan joko kadek ketut lestari maulana nabila nanda nur nurul oka pratama putra putri rahma rahmat ratna reza ridwan rizal rizki rizky sari sinta siti sri surya syifa taufik tika tri utami wahyu wati wayan widya wulan yanti yoga yudi yuni yusuf'.split(' '));
// 여러 나라에서 쓰는 이름. 소리가 글자와 달라 적어 둔다.
const KNOWN = Object.fromEntries('adam애덤 alex알렉스 alice앨리스 amy에이미 andrew앤드루 anna안나 anthony앤서니 ben벤 bob밥 brian브라이언 charlie찰리 chris크리스 daniel대니얼 dave데이브 david데이비드 emily에밀리 emma에마 eric에릭 frank프랭크 george조지 grace그레이스 henry헨리 jack잭 jackson잭슨 jake제이크 james제임스 jane제인 jason제이슨 jennifer제니퍼 jenny제니 jessica제시카 jim짐 john존 johnny조니 joseph조지프 josh조시 julia줄리아 justin저스틴 kate케이트 kevin케빈 kim킴 laura로라 lena레나 leo레오 lily릴리 lisa리사 lucas루카스 lucy루시 luke루크 maria마리아 mark마크 mary메리 matt맷 max맥스 michael마이클 mike마이크 nick닉 olivia올리비아 paul폴 peter피터 rachel레이철 robert로버트 ryan라이언 sam샘 sarah세라 sophia소피아 steve스티브 thomas토머스 tom톰 tony토니 will윌 william윌리엄 arif아리프 dedi데디 desi데시 dewi데위 eka에까 hendra헨드라 reza레자 yusuf유수프'.split(' ').map(x => { const [, k, v] = x.match(/^([a-z]+)(.+)$/); return [k, v]; }));

// 욕설은 이름 속에 붙여 써도 부르지 않는다. 숫자로 바꿔 적은 것도 본다. 멀쩡한 이름이 걸리면 이름만 빼고 반긴다.
const FOUL = /fuck|shit(?!a)|bitch|cunt|nigg|fagg?ot|dick|cock|penis|pussy|whore|slut|porn|hitler|nazi|rapist|kontol|memek|ngentot|bangsat|jancok|puta(?!r)|хуй|пизд|шлюх|씨발|시발|병신|개새|보지|자지|섹스/i;
const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', $: 's', '@': 'a' };
export const foul = n => { const t = n.normalize('NFKC').toLowerCase(), f = s => FOUL.test(s.replace(/[^\p{L}]/gu, '')); return f(t) || f(t.replace(/[013457$@]/g, c => LEET[c])); };

const vowel = w => /[aeiou]/.test(w), cap = w => w[0].toUpperCase() + w.slice(1);
// 점, 밑줄, 숫자, 이모지, 중간의 대문자에서 낱말을 끊는다.
const split = n => n.normalize('NFC').replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2').split(/[^\p{L}\p{M}]+/u).filter(Boolean);
const sayable = w => w.length > 1 && w.length < 15 && vowel(w) && !/[bcdfghjklmnpqrstvwxyz]{4}|[aeiou]{4}|[qx]/.test(w);

function latin(words, lang) { // 한글로 적을 때만 쓴다
  const ws = words.map(w => w.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')).map((w, i) => [w, words[i]]).filter(([w]) => w.length > 1 && (vowel(w) || KNOWN[w])); // jkt, nyc, 한 글자짜리는 부르지 않는다
  const by = ['id', 'es'].includes(lang) ? lang : ws.some(([w]) => ID_NAMES.has(w)) ? 'id' : '', out = [];
  for (const [w, raw] of ws) { const s = KNOWN[w] || (by && sayable(w) ? say(by, by === 'es' ? raw : w) : ''); if (!s) return null; out.push([cap(raw), s]); }
  return out.length ? out : null;
}
const NOT_NAME = /^@?(?:user|guest|viewer|player|anon\w*)[\W_]*\d+$/i; // 이름을 정하지 않은 아이디
// { text: 답변에 넣어 부를 이름, say: 내 언어로 적은 소리 }. 읽을 수 없으면 null
export function readName(name, lang, my = 'ko') {
  const words = split(String(name || '')), all = words.join(''); if (!all || NOT_NAME.test(String(name).trim()) || all.length > 24 || words.length > 4) return null;
  const only = r => r.test(all), done = a => a?.length ? { text: a.map(x => x[0]).join(' '), say: a.map(x => x[1]).join(' ') } : null;
  const heard = (l, w) => l === 'ru' && /^анна$/i.test(w) ? '안나' : say(l, w); // 겹자음은 규칙이 하나로 줄인다
  const read = l => { const a = words.map(w => [w, my === 'ko' ? heard(l, w) : roman(l, w)]); return a.every(x => x[1]) ? done(a.map(([w, s]) => [w, my === 'ko' ? s : cap(s)])) : null; };
  if (only(/^[\p{Script=Latin}\p{M}]+$/u)) return my === 'ko' ? done(latin(words, lang)) : null; // 로마자 발음을 쓰는 언어에서는 이름이 이미 읽을 수 있는 글자다
  if (only(/^[가-힣]+$/)) return my === 'ko' ? null : read('ko');
  if (only(/^[а-яё]+$/i)) return my === 'ru' ? null : read('ru');
  if (only(/^[ぁ-ゖァ-ヺー]+$/)) return my === 'ja' ? null : read('ja');
  if (only(/^\p{Script=Han}+$/u) && lang === 'zh') return my === 'zh' ? null : read('zh'); // 일본 이름의 한자는 읽는 법을 알 수 없다
  return null;
}
// 반기는 답변에서 부를 이름. 읽을 수 없는 이름은 원래대로 부르고, 이름이라고 하기 어려운 아이디와 욕설은 부르지 않는다.
const made = new Map(); // 같은 사람이 채팅할 때마다 새로 읽지 않는다
export function callName(name, lang, my = 'ko') {
  const k = [my, lang, name].join('\n'); let r = made.get(k); if (r === undefined) { if (made.size > 3000) made.clear(); made.set(k, r = call(name, lang, my)); } return r;
}
function call(name, lang, my) {
  const n = String(name || '').trim().replace(/^@/, ''); if (!n || foul(n)) return null; const r = readName(n, lang, my); if (r) return foul(r.say) ? null : r;
  return n.length <= 20 && (n.match(/\p{L}/gu) || []).length > 1 && !NOT_NAME.test(n) && !/\d{5}/.test(n) && !/https?:|www\.|\.(?:com|net)\b/i.test(n) ? { text: n, say: n } : null;
}
// 이름을 읽을 언어. 이번 채팅이 영어여도 평소에 쓰는 말이 있으면 그 말로 읽는다.
export const nameLang = (now, usual) => RULED.includes(now) ? now : usual || now;
