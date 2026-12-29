// 채팅 옆에 적는 닉네임의 한글 소리. 부르는 답변에 쓰는 names.mjs와 달리 근사치도 적는다.
// 아랍어는 짧은 모음을 글자로 쓰지 않아 정확히 알 수 없다. 흔한 이름은 표에서 찾고, 나머지는 '아'를 넣어 읽는다.
import { readName, foul } from './names.mjs';

const table = s => Object.fromEntries(s.trim().split(/\s+/).map(x => x.split(':')));
const AR = table(`محمد:무함마드 احمد:아흐마드 محمود:마흐무드 علي:알리 عمر:오마르 عثمان:오스만 حسن:하산 حسين:후세인 خالد:칼리드 سلمان:살만 سلطان:술탄 سعد:사드 سعود:사우드 سعيد:사이드 فهد:파하드 فيصل:파이살 ناصر:나세르 نايف:나이프 نواف:나와프 بندر:반다르 تركي:투르키 ماجد:마지드 مشهور:마슈후르 راكان:라칸 ريان:라얀 يوسف:유수프 ابراهيم:이브라힘 اسماعيل:이스마일 مصطفي:무스타파 كريم:카림 طارق:타리크 زياد:지야드 وليد:왈리드 حمد:하마드 حمزه:함자 جابر:자비르 صالح:살리흐 عادل:아딜 عبد:압드 عبدالله:압둘라 عبدالعزيز:압둘아지즈 عبدالرحمن:압둘라흐만 الله:알라 اللهم:알라훔마 سبحان:수브한 فاطمه:파티마 فاطمة:파티마 عايشه:아이샤 عائشه:아이샤 مريم:마리암 نوره:누라 نوف:누프 ساره:사라 سارا:사라 ريم:림 هند:힌드 هنادي:하나디 هناء:하나 هاله:할라 هنا:하나 لولي:룰리 نجلاء:나즐라 نعمه:니마 وفاء:와파 وعد:와드 ياسمين:야스민 شيماء:샤이마 ريحانه:라이하나 نيفين:니빈 ايفانا:이바나 زهره:자흐라 زمرده:주무루다 سيد:사이드 عيسي:이사 دانيه:다니야 امنيه:움니야 اميره:아미라 الاء:알라 وتين:와틴 رورو:루루 ام:움 ابو:아부 بنت:빈트 بن:빈 جود:주드 نور:누르 ليلي:라일라 ليان:라얀 لين:린 منال:마날 مني:무나 مها:마하 ملك:말리크 سما:사마 سماح:사마 رعد:라드 حرب:하르브 هدوء:후두 الروح:알루흐 الليل:알라일 الشمري:알샴마리 العتيبي:알우타이비 القحطاني:알카흐타니 الحربي:알하르비 الدوسري:알도사리 المطيري:알무타이리 الغامدي:알감디 الزهراني:알자흐라니 نوفمبر:노벰베르 جنوبيه:자누비야 فلسطينيه:팔라스티니야 يمنيه:야마니야 الفراشه:알파라샤 طالبه:탈리바`);
const LA = table(`mohammad:무함마드 mohammed:무함마드 muhammad:무함마드 mohamed:무함마드 mohamad:무함마드 ahmad:아흐마드 ahmed:아흐메드 ahmd:아흐마드 mahmoud:마흐무드 mahmad:마흐마드 omar:오마르 ali:알리 hassan:하산 hussein:후세인 hussain:후사인 husain:후사인 hussei:후세이 khalid:칼리드 khaled:칼레드 abdulaziz:압둘아지즈 abdullah:압둘라 fahad:파하드 faisal:파이살 fatima:파티마 haidar:하이다르 ibraheem:이브라힘 ibrahim:이브라힘 sara:사라 sarah:사라 norah:노라 nora:노라 nor:누르 noor:누르 reem:림 rim:림 mavis:마비스 maryam:마리암 linda:린다 najla:나즐라
queen:퀸 king:킹 prince:프린스 princess:프린세스 soul:소울 moon:문 lonely:론리 travel:트래블 lover:러버 love:러브 life:라이프 baby:베이비 angel:엔젤 rose:로즈 star:스타 girl:걸 boy:보이 black:블랙 white:화이트 blue:블루 night:나이트 the:더 of:오브 my:마이 im:아임 mr:미스터 mrs:미세스 miss:미스 dr:닥터 eng:엔지니어 dopamine:도파민 unknown:언노운 happy:해피 cat:캣 dream:드림 live:라이브 bellingham:벨링엄 haymoon:헤이문 emu:에뮤`);

/* 한글 조립: 자음 c, 모음 v를 차례로 받아 글자로 묶는다 */
const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ', JUNG = 'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ', JONG = { ㄴ: 4, ㄹ: 8, ㅁ: 16, ㅇ: 21 };
const Y = { a: 'ㅑ', e: 'ㅖ', i: 'ㅣ', o: 'ㅛ', u: 'ㅠ' }, W = { a: 'ㅘ', e: 'ㅞ', i: 'ㅟ', o: 'ㅝ', u: 'ㅜ' }, P = { a: 'ㅏ', e: 'ㅔ', i: 'ㅣ', o: 'ㅗ', u: 'ㅜ' };
const K = { b: 'ㅂ', d: 'ㄷ', f: 'ㅍ', g: 'ㄱ', h: 'ㅎ', j: 'ㅈ', k: 'ㅋ', l: 'ㄹ', m: 'ㅁ', n: 'ㄴ', p: 'ㅍ', r: 'ㄹ', s: 'ㅅ', t: 'ㅌ', v: 'ㅂ', z: 'ㅈ', S: 'ㅅ', C: 'ㅊ' }; // S는 sh, C는 ch
function build(s) {
  const out = [], put = (c, v, z = 0) => out.push([CHO.indexOf(c), JUNG.indexOf(v), z]);
  for (let i = 0; i < s.length; i++) {
    const c = s[i], n = s[i + 1], p = out.at(-1), open = p && !p[2] && !p[3];
    if (P[c]) { put('ㅇ', P[c]); continue; }
    if (c === 'y' || c === 'w') { if (P[n]) { put('ㅇ', (c === 'y' ? Y : W)[n]); i++; } else put('ㅇ', c === 'y' ? 'ㅣ' : 'ㅜ'); continue; }
    if (P[n]) { if (c === 'l' && open) p[2] = JONG.ㄹ; put(K[c], c === 'S' ? Y[n] : P[n]); i++; continue; }
    if (c === n) { if (JONG[K[c]] && open && c !== 'r') p[2] = JONG[K[c]]; continue; } // 겹자음
    if (open && 'lmn'.includes(c)) { p[2] = JONG[K[c]]; continue; }
    put(K[c], 'SCj'.includes(c) ? 'ㅣ' : 'ㅡ'); out.at(-1)[3] = true;
  }
  return out.map(([c, v, z]) => String.fromCharCode(0xac00 + (c * 21 + v) * 28 + z)).join('');
}

/* 아랍 글자 */
const LET = { ب: 'b', ت: 't', ث: 's', ج: 'j', ح: 'h', خ: 'k', د: 'd', ذ: 'd', ر: 'r', ز: 'z', س: 's', ش: 'S', ص: 's', ض: 'd', ط: 't', ظ: 'z', غ: 'g', ف: 'f', ق: 'k', ك: 'k', ل: 'l', م: 'm', ن: 'n', ه: 'h', پ: 'p', چ: 'C', ڤ: 'v', گ: 'g', ژ: 'j' };
const plain = w => w.replace(/[أإآٱ]/g, 'ا').replace(/[ىی]/g, 'ي').replace(/ک/g, 'ك').replace(/ة/g, 'ه').replace(/ڤ/g, 'ف').replace(/(.)\1{2,}/gu, '$1');
function arabic(w) {
  const k = plain(w); if (AR[k]) return AR[k]; if (/^ال.{2,}/.test(k) && AR[k.slice(2)]) return '알' + AR[k.slice(2)];
  let s = ''; const cs = [...w.replace(/(.)\1{2,}/gu, '$1').replace(/ک/g, 'ك').replace(/ی/g, 'ي')], al = cs.length > 3 && /^[اأ]ل/.test(w), vow = () => /[aeiou]$/.test(s);
  if (al) cs.splice(0, 2); if (cs.length === 1) return '';
  cs.forEach((c, i) => {
    const n = cs[i + 1], last = i === cs.length - 1;
    if ('اأآىٱ'.includes(c)) { if (!s.endsWith('a')) s += i || !'وي'.includes(n) || !n ? 'a' : ''; }
    else if (c === 'إ') s += 'i'; else if (c === 'ة' || c === 'ه' && last && i > 1) { if (!s.endsWith('a')) s += 'a'; }
    else if (c === 'و' || c === 'ي') { const [g, v] = c === 'و' ? 'wu' : 'yi'; s += !i && cs.length > 1 || 'اآةىأ'.includes(n || '-') ? (g === 'y' && s && !vow() ? 'i' : '') + g : v; }
    else if (c === 'ع') { if (!vow() && !'اوي'.includes(n || '-')) s += 'a'; }
    else if (LET[c]) s += LET[c]; // ء, ئ, ؤ는 소리 없이 넘긴다
  });
  // 자음이 이어지면 '아'를 넣는다. 모음 뒤의 자음 하나는 받침 자리로 둔다.
  let r = ''; for (let i = 0; i < s.length; i++) { const c = s[i], n = s[i + 1]; r += c; if (/[aeiou]/.test(c) || !n || /[aeiou]/.test(n)) continue; if (!/[aeiou]$/.test(r.slice(0, -1))) r += 'a'; }
  if (r.length === 1 || !/[aeiou]/.test(r)) return ''; return (al ? '알' : '') + build(r);
}
function latin(w) {
  const k = w.toLowerCase(); if (LA[k]) return LA[k]; if (k.length < 2 || k.length > 15 || !/[aeiouy]/.test(k) || /[^aeiouy]{4}/.test(k.replace(/sh|ch|kh|th|gh|ph/g, 'x'))) return '';
  const al = /^al(?=[^aeiou]{1,2}[aeiou])/.test(k) && k.length > 5; let s = al ? k.slice(2) : k;
  s = s.replace(/(.)\1{2,}/g, '$1$1').replace(/sh/g, 'S').replace(/ch/g, 'C').replace(/kh|ck/g, 'k').replace(/gh/g, 'g').replace(/th/g, 't').replace(/ph/g, 'f').replace(/c(?=[eiy])/g, 's').replace(/[cq]/g, 'k').replace(/ku(?=[aeio])/g, 'kw').replace(/x/g, 'ks')
    .replace(/ee/g, 'i').replace(/oo|ou/g, 'u').replace(/([aeiou])\1/g, '$1').replace(/([aeiou])h$/, '$1').replace(/y(?![aeiou])/g, 'i').replace(/ii/g, 'i');
  return (al ? '알' : '') + build(s);
}
const made = new Map();
export function nickSound(name, lang = '') {
  const k = lang + '\n' + name; let r = made.get(k); if (r === undefined) { if (made.size > 3000) made.clear(); made.set(k, r = sound(String(name || ''), lang)); } return r;
}
function sound(name, lang) {
  if (!name || foul(name)) return ''; const known = readName(name, lang); if (known) return foul(known.say) ? '' : known.say;
  // 꾸민 글자를 보통 글자로 풀고, 늘임표와 모음 부호와 그림을 걷어낸다.
  const s = name.normalize('NFKC').replace(/ـ/g, '').normalize('NFD').replace(/(?<=[اوي])[\u0653-\u0655]/g, '').normalize('NFC').normalize('NFKD').replace(/\p{M}/gu, '').replace(/[^\p{Script=Arabic}A-Za-z\s_.\-|]/gu, x => /\p{L}|\p{N}/u.test(x) ? x : ' ');
  if (/^@?(?:user|guest|viewer|player|anon\w*)[\W_]*\d+$/i.test(s.trim())) return '';
  const ws = s.replace(/([a-z])([A-Z][a-z])/g, '$1 $2').match(/\p{Script=Arabic}+|[A-Za-z]+/gu) || [], out = ws.slice(0, 4).map(w => /[A-Za-z]/.test(w) ? latin(w) : arabic(w)).filter(Boolean).join(' ');
  return foul(out) ? '' : out;
}
