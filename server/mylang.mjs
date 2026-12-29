// 스트리머의 언어. 번역 결과, 답변의 뜻, 발음 표기가 모두 이 언어를 따른다. 설정의 view.myLang에 있고 기본은 한국어다.
// API와 DB의 ko 칸은 이름만 그대로 두고 '내 언어 번역'이라는 뜻으로 쓴다.
import { HEARD, LANGS } from './lang.mjs';
import { COUNTRIES, countryName } from '../public/js/country.js';

export const MY = Object.keys(LANGS).filter(l => !HEARD.includes(l)), HOME = 'KR';
export const myLang = cfg => MY.includes(cfg?.view?.myLang) ? cfg.view.myLang : 'ko';
export const LATIN = ['en', 'id', 'es', 'vi', 'pt', 'fr', 'de']; // 원문이 이미 로마자인 언어
// 모델에게 알려 줄 이름과 코드
export const target = l => ({ zh: ['Simplified Chinese', 'zh-Hans'], pt: ['Brazilian Portuguese', 'pt-BR'] }[l] || [LANGS[l][1], l]);

/* ---------- 글자로 언어 확인 ---------- */
const OWN = { ko: /[가-힣ㄱ-ㅎㅏ-ㅣ]/u, ru: /\p{Script=Cyrillic}/u, ar: /\p{Script=Arabic}/u, zh: /\p{Script=Han}/u, ja: /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u, th: /\p{Script=Thai}/u, hi: /\p{Script=Devanagari}/u };
const KANA = /[\p{Script=Hiragana}\p{Script=Katakana}]/gu, OTHER = /[\p{Script=Hangul}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Cyrillic}\p{Script=Arabic}\p{Script=Thai}\p{Script=Devanagari}]/gu;
const count = (t, r) => (t.match(r) || []).length;
// 그 언어의 글자로 쓰였는지. 로마자끼리는 글자로 가릴 수 없어 다른 글자가 더 많지 않은지만 본다.
export function written(lang, t) {
  if (!OWN[lang]) return count(t, /\p{Script=Latin}/gu) > count(t, OTHER);
  return OWN[lang].test(t) && !(lang === 'zh' && count(t, KANA) * 2 > count(t, /\p{Script=Han}/gu));
}
// 뜻을 적은 칸에 다른 나라 글자가 섞이지 않았는지
export function pure(lang, t) {
  const rest = t.replace(OTHER, c => OWN[lang]?.test(c) || lang === 'ko' && /\p{Script=Han}/u.test(c) ? '' : '\u0001');
  return written(lang, t) && !rest.includes('\u0001');
}
export const same = (a, b) => { const f = s => s.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, ''); return f(a) === f(b); };

/* ---------- 모델 없이 바로 옮기는 말 ---------- */
export const LAUGHS = { ko: 'ㅋㅋㅋ', en: 'haha', ja: '笑', zh: '哈哈哈', es: 'jajaja', id: 'wkwk', ru: 'ахаха', ar: 'ههههه', pt: 'kkkk', fr: 'haha', de: 'haha', vi: 'haha', th: '555', hi: 'हाहा' };
const COLS = ['en', 'ja', 'zh', 'es', 'id', 'ru', 'ar', 'pt', 'fr', 'de', 'vi', 'th', 'hi'];
const QUICK = Object.fromEntries(Object.entries({
  '좋은 게임이었어요': 'Good game|ナイスゲーム|打得好|Buena partida|Game bagus|Хорошая игра|لعبة جيدة|Bom jogo|Bien joué|Gutes Spiel|Chơi hay lắm|เล่นดีมาก|बढ़िया गेम',
  '와': 'Wow|わあ|哇|Guau|Wah|Вау|واو|Uau|Waouh|Wow|Ồ|ว้าว|वाह',
  '세상에': 'Oh my gosh|うそでしょ|天啊|Dios mío|Astaga|Боже мой|يا إلهي|Meu Deus|Oh mon Dieu|Oh mein Gott|Trời ơi|โอ้โห|हे भगवान',
  '대박': 'Amazing|すごい|太厉害了|Increíble|Luar biasa|Потрясающе|مذهل|Incrível|Incroyable|Wahnsinn|Đỉnh quá|สุดยอด|ज़बरदस्त',
  '나이스': 'Nice|ナイス|漂亮|Bien hecho|Mantap|Класс|أحسنت|Boa|Bien joué|Stark|Hay lắm|เยี่ยม|बहुत बढ़िया',
  '멋져요': 'So cool|かっこいい|太帅了|Qué genial|Keren|Круто|رائع|Que legal|Trop cool|Echt cool|Ngầu quá|เท่มาก|शानदार',
  '좋아요': 'Great|いいね|真棒|Muy bien|Bagus|Отлично|ممتاز|Muito bom|Super|Super|Tốt lắm|ดีมาก|बहुत अच्छा',
  '귀여워요': 'So cute|かわいい|好可爱|Qué lindo|Lucu banget|Как мило|لطيف جداً|Que fofo|Trop mignon|Wie süß|Dễ thương quá|น่ารักมาก|कितना प्यारा',
  '예뻐요': 'Beautiful|きれい|好漂亮|Qué bonito|Cantik|Красиво|جميل|Que lindo|Très beau|Wunderschön|Đẹp quá|สวยมาก|बहुत सुंदर',
  '안녕하세요': 'Hello|こんにちは|你好|Hola|Halo|Привет|مرحباً|Olá|Bonjour|Hallo|Xin chào|สวัสดี|नमस्ते',
  '고마워요': 'Thank you|ありがとう|谢谢|Gracias|Makasih|Спасибо|شكراً|Obrigado|Merci|Danke|Cảm ơn|ขอบคุณ|धन्यवाद',
  '힘내요': 'You got this|がんばって|加油|Ánimo|Semangat|Держись|بالتوفيق|Força|Courage|Du schaffst das|Cố lên|สู้ๆ|हिम्मत रखो',
  '흑흑': 'Sob sob|しくしく|呜呜|Snif snif|Hiks|Хнык-хнык|أبكي|Snif snif|Snif snif|Schnief|Hu hu|ฮือๆ|रोना आ रहा है',
  '수고하셨어요': 'Good work today|お疲れさま|辛苦了|Buen trabajo|Kerja bagus|Хорошо поработали|أحسنت العمل|Bom trabalho|Bon travail|Gute Arbeit|Bạn vất vả rồi|เหนื่อยหน่อยนะ|अच्छा काम किया',
  '처음 왔어요': 'First time here|初見です|第一次来|Es mi primera vez aquí|Baru pertama kali ke sini|Я тут впервые|أول مرة هنا|Primeira vez aqui|Première fois ici|Zum ersten Mal hier|Lần đầu mình đến đây|เพิ่งมาครั้งแรก|पहली बार यहाँ',
  '아싸': 'Yay|やった|太好了|Yupi|Asyik|Ура|يا سلام|Eba|Youpi|Juhu|Hoan hô|เย้|हुर्रे'
}).map(([ko, s]) => [ko, { ko, ...Object.fromEntries(s.split('|').map((x, i) => [COLS[i], x])) }]));
export const QUICK_KEYS = Object.keys(QUICK), quick = (key, my) => QUICK[key]?.[my] || '';

/* ---------- 사는 나라 ---------- */
// 적은 적이 없으면 기본값, 비워 두었으면 ''. 코드 말고 나라 이름으로 들어와도 알아본다.
export function cleanCountry(v) {
  if (v === undefined || v === null) return HOME;
  const s = String(v).trim(), up = s.toUpperCase(); if (!s) return ''; if (COUNTRIES.includes(up)) return up;
  if (/^(한국|korea|south korea)$/i.test(s)) return HOME;
  return COUNTRIES.find(c => MY.some(l => countryName(c, l).toLowerCase() === s.toLowerCase())) || '';
}
const THE = new Set(['US', 'GB', 'NL', 'PH', 'AE', 'DO', 'MV']), JA = { US: 'アメリカ', GB: 'イギリス' };
export const placeName = (code, lang) => lang === 'ko' && code === HOME ? '한국' : lang === 'ja' && JA[code] || (lang === 'en' && THE.has(code) ? 'the ' : '') + countryName(code, lang);
