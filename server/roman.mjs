// 내 언어가 한국어가 아닐 때 쓰는 로마자 발음. 일본어(가나), 중국어(병음), 러시아어, 한국어는 규칙으로 만들고, 원문이 로마자인 말은 원문을 그대로 쓴다.
import { HEARD } from './lang.mjs'; import { pinyin } from 'pinyin-pro';
import { split, tidy, numbers, particles, kanaText, zhNum, common, WA, CUT, EH } from './say.mjs';
import { LATIN, same } from './mylang.mjs';

/* ---------- 일본어 ---------- */
const RO = {}; for (const [ks, c] of [['あいうえお', ''], ['かきくけこ', 'k'], ['がぎぐげご', 'g'], ['さしすせそ', 's'], ['ざじずぜぞ', 'z'], ['たちつてと', 't'], ['だぢづでど', 'd'], ['なにぬねの', 'n'], ['はひふへほ', 'h'], ['ばびぶべぼ', 'b'], ['ぱぴぷぺぽ', 'p'], ['まみむめも', 'm'], ['らりるれろ', 'r']]) [...ks].forEach((k, i) => RO[k] = c + 'aiueo'[i]);
Object.assign(RO, { し: 'shi', じ: 'ji', ち: 'chi', つ: 'tsu', ぢ: 'ji', づ: 'zu', ふ: 'fu', や: 'ya', ゆ: 'yu', よ: 'yo', わ: 'wa', ゐ: 'i', ゑ: 'e', を: 'o', ゔ: 'vu', ゎ: 'wa' });
const SMALL = { ゃ: 'ya', ゅ: 'yu', ょ: 'yo', ぁ: 'a', ぃ: 'i', ぅ: 'u', ぇ: 'e', ぉ: 'o' }, LONG = { a: 'ā', i: 'ī', u: 'ū', e: 'ē', o: 'ō' };
function joined(last, s) { // 앞 소리에 작은 글자를 붙인다. 붙일 수 없으면 null
  const v = SMALL[s];
  if (v[0] === 'y') return /i$/.test(last) ? /(?:sh|ch|j)i$/.test(last) ? last.slice(0, -1) + v[1] : last.slice(0, -1) + v : null;
  if (last === 'u') return 'w' + v; if (/^(?:f|v|ts)u$/.test(last) || /^(?:sh|ch|j)i$/.test(last) || /^(?:te|de)$/.test(last) && v === 'i' || /^(?:to|do)$/.test(last) && v === 'u') return last.slice(0, -1) + v;
  return null;
}
function romaji(w) {
  const out = []; let twice = false, cut = false;
  const put = s => { if (twice) { s = s.startsWith('ch') ? 't' + s : /^[b-df-hj-np-tv-z]/.test(s) ? s[0] + s : s; twice = false; } out.push(s); }, stretch = () => { const l = out.at(-1), v = LONG[l?.at(-1)]; if (v) out[out.length - 1] = l.slice(0, -1) + v; };
  for (const c of particles(w)) {
    const last = out.at(-1) || '';
    if (c === CUT) { cut = true; continue; }
    if (c === WA) put('wa'); else if (c === EH) put('e'); else if (c === 'っ') twice = true; else if (c === 'ー') stretch();
    else if (c === 'ん') out.push('n');
    else if (SMALL[c]) { const j = joined(last, c); if (j) out[out.length - 1] = j; else put(SMALL[c]); }
    else if (!cut && (c === 'う' && /[ou]$/.test(last) || c === 'お' && /o$/.test(last))) stretch();
    else { if (last === 'n' && /[あいうえおやゆよ]/.test(c)) out.push("'"); put(RO[c] ?? c); }
    cut = false;
  }
  return out.join('');
}
// 조사 は와 を는 띄워 적고(kyō wa nani o), しい로 끝나는 말 뒤도 띄운다(oishii desu). 인사말은 한 낱말로 둔다.
const romanJa = (t, kana) => kanaText(t, kana).replace(/[ぁ-ゖー\u0001-\u0003]+/g, w => /^(?:こんにち|こんばん)[は\u0001]$/.test(w) ? romaji(w) : particles(w).split(/(?<=[^\u0001で])(?=\u0001)|(?<=.)(?=を)|(?<=.しい)(?=[^っんー])/).map(romaji).join(' '));

/* ---------- 중국어 ---------- */
const seg = new Intl.Segmenter('zh', { granularity: 'word' });
function romanZh(text) {
  const t = numbers(text.normalize('NFKC'), zhNum), cuts = new Set([...seg.segment(t)].map(s => s.index)); let out = '', at = 0, was = false, prev = '';
  for (const x of pinyin(t, { toneType: 'symbol', type: 'all' })) { const alone = /[你我他她很再太]/.test(prev) && !/[好们]/.test(x.origin); prev = x.origin; if ((cuts.has(at) || alone) && (x.isZh || was) && /[\p{L}\p{M}\p{N}]$/u.test(out) && /[\p{L}\p{N}]/u.test(x.origin)) out += ' '; out += x.isZh ? x.pinyin : x.origin; at += x.origin.length; was = x.isZh; }
  return out.replace(/,(?=[^\s\d])/g, ', ');
}

/* ---------- 러시아어 ---------- */
const RU = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya' };
function ruWord(w) {
  const s = w.toLowerCase().replace(/^(ни)?что(?=$|бы|-)/, '$1што').replace(/конечн/, 'конешн').replace(/здравств/, 'здраств').replace(/солнц/, 'сонц').replace(/сердц/, 'серц').replace(/ться$|тся$/, 'ца').replace(/^(сегодня)$/, 'севодня');
  const a = [.../^(?:много|немного|дорого|строго)$/.test(s) ? s : s.replace(/([ое])го$/, '$1во')]; let out = '';
  a.forEach((c, i) => { const p = a[i - 1]; out += c === 'е' && (!p || 'аеёиоуыэюяьъ'.includes(p)) ? 'ye' : c === 'ё' && p && 'жшчщ'.includes(p) ? 'o' : c === 'й' && 'иы'.includes(p || ' ') ? '' : c === 'и' && p === 'ь' ? 'yi' : RU[c] ?? c; });
  return /^\p{Lu}/u.test(w) ? out[0].toUpperCase() + out.slice(1) : out;
}
const romanRu = t => t.normalize('NFD').replace(/\u0301/g, '').normalize('NFC').replace(/[а-яё]+/gi, ruWord);

/* ---------- 한국어 ---------- */
// 국어의 로마자 표기법. 이어지는 소리(받침이 넘어가고 콧소리가 되는 것)까지 적는다.
const ON = { ㄱ: 'g', ㄲ: 'kk', ㄴ: 'n', ㄷ: 'd', ㄸ: 'tt', ㄹ: 'r', ㅁ: 'm', ㅂ: 'b', ㅃ: 'pp', ㅅ: 's', ㅆ: 'ss', ㅇ: '', ㅈ: 'j', ㅉ: 'jj', ㅊ: 'ch', ㅋ: 'k', ㅌ: 't', ㅍ: 'p', ㅎ: 'h' };
const NUC = Object.fromEntries('ㅏa ㅐae ㅑya ㅒyae ㅓeo ㅔe ㅕyeo ㅖye ㅗo ㅘwa ㅙwae ㅚoe ㅛyo ㅜu ㅝwo ㅞwe ㅟwi ㅠyu ㅡeu ㅢui ㅣi'.split(' ').map(x => [x[0], x.slice(1)]));
const TWO = { ㄳ: 'ㄱㅅ', ㄵ: 'ㄴㅈ', ㄶ: 'ㄴㅎ', ㄺ: 'ㄹㄱ', ㄻ: 'ㄹㅁ', ㄼ: 'ㄹㅂ', ㄽ: 'ㄹㅅ', ㄾ: 'ㄹㅌ', ㄿ: 'ㄹㅍ', ㅀ: 'ㄹㅎ', ㅄ: 'ㅂㅅ' };
const STOP = {}; for (const [k, zs] of Object.entries({ ㄱ: 'ㄱㄲㅋㄳㄺ', ㄴ: 'ㄴㄵㄶ', ㄷ: 'ㄷㅌㅅㅆㅈㅊㅎ', ㄹ: 'ㄹㄼㄽㄾㅀ', ㅁ: 'ㅁㄻ', ㅂ: 'ㅂㅍㄿㅄ', ㅇ: 'ㅇ' })) for (const z of zs) STOP[z] = k;
const END = { ㄱ: 'k', ㄴ: 'n', ㄷ: 't', ㄹ: 'l', ㅁ: 'm', ㅂ: 'p', ㅇ: 'ng' }, PUFF = { ㄱ: 'ㅋ', ㄷ: 'ㅌ', ㅅ: 'ㅌ', ㅂ: 'ㅍ', ㅈ: 'ㅊ' }, NOSE = { ㄱ: 'ㅇ', ㄷ: 'ㄴ', ㅂ: 'ㅁ' };
function koWord(w) {
  const a = [...w].map(split); let out = '';
  a.forEach((x, i) => {
    let [c, v, z] = x; const n = a[i + 1], after = out.endsWith('l') && c === 'ㄹ'; out += (after ? 'l' : ON[c]) + NUC[v]; if (!z) return;
    const [r, b] = TWO[z] || ['', z]; // b: 뒤로 넘어갈 받침, r: 남는 받침
    if (n) {
      if (n[0] === 'ㅇ' && z !== 'ㅇ') { if (b === 'ㅎ') { n[0] = r || 'ㅇ'; z = ''; } else { n[0] = 'ㄷㅌ'.includes(b) && n[1] === 'ㅣ' ? { ㄷ: 'ㅈ', ㅌ: 'ㅊ' }[b] : b; z = r; } }
      else if (n[0] === 'ㅎ' && PUFF[b]) { n[0] = PUFF[b]; z = r; }
      else if (b === 'ㅎ' && 'ㄱㄷㅈㅅ'.includes(n[0])) { n[0] = n[0] === 'ㅅ' ? 'ㅆ' : PUFF[n[0]]; z = r; }
    }
    let e = STOP[z]; if (!e) return;
    if (n && 'ㄴㅁ'.includes(n[0])) { if (NOSE[e]) e = NOSE[e]; else if (e === 'ㄹ' && n[0] === 'ㄴ') n[0] = 'ㄹ'; }
    else if (n?.[0] === 'ㄹ') { if (e === 'ㄴ') e = 'ㄹ'; else if (e !== 'ㄹ') { n[0] = 'ㄴ'; e = NOSE[e] || e; } }
    out += END[e];
  });
  return out;
}
const romanKo = t => t.replace(/[가-힣]+/g, koWord).replace(/ㅋ+/g, x => 'k'.repeat(x.length)).replace(/ㅎ+/g, x => 'h'.repeat(x.length)).replace(/[ㄱ-ㅣ]/g, '');

/* ---------- 바깥에서 쓰는 것 ---------- */
const F = { ja: romanJa, zh: romanZh, ru: romanRu, ko: romanKo };
export const ROMAN_RULED = [...Object.keys(F), ...LATIN];
// 규칙이 없는 언어(아랍어, 태국어, 힌디어)와 읽을 수 없는 한자는 빈 글자를 돌려준다.
export function roman(lang, text, kana = '') {
  const t = String(text || '').trim().slice(0, 300); if (LATIN.includes(lang) || HEARD.includes(lang)) return t; if (!F[lang] || !t) return '';
  const s = tidy(F[lang](t, String(kana || '').slice(0, 600)) || ''); return /\p{Script=Latin}/u.test(s) ? s : '';
}

// 모델이 적은 로마자가 뜻이 아니라 소리인지 본다. 아랍어는 자음 차례까지 견준다.
const AR = {}; for (const [g, cs] of Object.entries({ p: 'بف', t: 'تطدضذظثة', k: 'كقغخ', s: 'جسصشز', l: 'لر', m: 'م', n: 'ن' })) for (const c of cs) AR[c] = g;
const LA = { b: 'p', p: 'p', f: 'p', v: 'p', t: 't', d: 't', k: 'k', g: 'k', q: 'k', s: 's', z: 's', j: 's', c: 's', l: 'l', r: 'l', m: 'm', n: 'n' }, once = s => s.replace(/(.)\1+/g, '$1');
const bones = s => once([...s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[sc]h/g, 's').replace(/[kg]h/g, 'k').replace(/[td]h/g, 't')].map(c => LA[c] || '').join(''));
export function soundsRoman(lang, text, spoken, meaning) {
  if (!/\p{Script=Latin}/u.test(spoken) || /[^\P{L}\p{Script=Latin}ʼʿʾ]|[{}[\]<>]/u.test(spoken) || same(spoken, meaning)) return false;
  const ws = s => s.toLowerCase().match(/[\p{L}\p{M}]+/gu) || [], y = new Set(ws(meaning)), x = ws(spoken); if (x.filter(w => w.length > 2 && y.has(w)).length * 2 >= x.length) return false;
  if (lang !== 'ar') return true;
  const a = once([...text.normalize('NFC')].map(c => AR[c] || '').join('')), b = bones(spoken); return a.length < 3 || 2 * common(a, b) >= (a.length + b.length) * .65;
}
