// 모델을 부르기 전에 채팅을 다듬는다. 뻔한 웃음과 감탄은 작은 사전으로 바로 끝내고, 이름과 이모지는 떼어 두었다가 번역 뒤에 다시 붙인다.
import { EMO, detect, laughLang, mentions, plainWords, vague } from './lang.mjs'; import { LAUGHS, quick } from './mylang.mjs';

/* ---------- 바로 끝내는 말 ---------- */
// 뜻이 하나로 정해지는 짧은 말만 넣는다. 띄어쓰기가 든 말은 _ 로 잇는다. 왼쪽 말은 mylang.mjs가 내 언어로 바꿔 보여준다.
const D = {
  '좋은 게임이었어요': 'gg ggs ggwp',
  '와': '와 우와 wow woah whoa waw wah вау ого واو 哇 哇塞 わあ わお guau',
  '세상에': '헐 세상에 omg oh_my_god oh_my_gosh astaga боже ya_allah يا_الله 我的天 天啊 天哪 dios_mio dios_mío',
  '대박': '대박 쩐다 poggers pogchamp pog anjay anjir 牛 牛逼 厉害 太厉害了 すごい すげえ すげー 凄い やばい increible increíble',
  '나이스': '나이스 nice nice_one ナイス найс',
  '멋져요': '멋져요 멋있어요 멋있다 cool so_cool awesome amazing keren keren_banget круто класс رائع 帅 太帅了 かっこいい',
  '좋아요': '좋아요 좋다 mantap mantul bagus bagus_banget super супер отлично ممتاز 好棒 太棒了 いいね genial',
  '귀여워요': '귀여워요 귀여워 귀엽다 cute so_cute lucu_banget 可爱 好可爱 可愛い かわいい',
  '예뻐요': '예뻐요 예쁘다 이쁘다 beautiful cantik cantik_banget красиво جميل 漂亮 好漂亮 hermosa',
  '안녕하세요': '안녕하세요 안녕 하이 ㅎㅇ oi olá bonjour salut hallo xin_chào สวัสดี สวัสดีครับ สวัสดีค่ะ नमस्ते hi hello hey hai halo hallo привет здравствуйте مرحبا السلام_عليكم 你好 大家好 こんにちは こんばんは hola',
  '고마워요': '고마워요 감사합니다 감사해요 고맙습니다 ㄱㅅ obrigado obrigada merci danke cảm_ơn ขอบคุณ ขอบคุณครับ ขอบคุณค่ะ धन्यवाद thanks thank_you ty thx tysm makasih terima_kasih спасибо спс شكرا 谢谢 ありがとう gracias',
  '힘내요': '화이팅 파이팅 힘내세요 힘내요 semangat 加油 頑張れ 頑張って がんばれ がんばって animo ánimo',
  '흑흑': 'ㅠㅠ ㅜㅜ huhu hiks 呜呜 呜呜呜 ぴえん',
  '수고하셨어요': '수고하셨습니다 수고하셨어요 수고했어요 おつ 乙 お疲れ お疲れ様 お疲れ様です おつかれ',
  '처음 왔어요': '처음_왔어요 初見 初見です',
  '아싸': '아싸 yay yey ура やった yeay'
};
const DICT = new Map(Object.entries(D).flatMap(([ko, ws]) => ws.split(' ').map(w => [plainWords(w.replaceAll('_', ' ')), ko])));
const squeeze = (s, n) => s.replace(/(\p{L})\1+/gu, (r, c) => c.repeat(Math.min(r.length, n)));
// 사전에 있으면 내 언어(my)로 옮긴 말을, 없으면 ''를 돌려준다. 물음표가 붙으면 뜻이 달라져 모델에 맡긴다.
export function instant(t, my = 'ko') {
  const s = plainWords(t); if (!s) return '';
  const ws = s.split(' '); if (ws.every(laughLang)) return LAUGHS[my];
  if (/[?？؟]/.test(t)) return '';
  for (const k of [s, new Set(ws).size === 1 ? ws[0] : '']) for (const v of [k, squeeze(k, 2), squeeze(k, 1)]) if (v.length > 1 || v === k) { const ko = DICT.get(v); if (ko) return quick(ko, my) + (/[!！]/.test(t) ? '!' : ''); }
  return '';
}

/* ---------- 줄임말 풀기 ---------- */
const A = {
  ko: 'ㅇㅇ=응 ㄴㄴ=아니요 ㅇㅈ=인정 ㄹㅇ=진짜 ㅈㅅ=죄송합니다 ㄱㄱ=가자 ㅇㄷ=어디 ㅎㅇ=안녕 ㄱㅅ=고마워요',
  id: 'yg=yang bgt=banget gmn=gimana dmn=di_mana gw=aku gue=aku gua=aku lu=kamu lo=kamu ga=tidak gk=tidak gak=tidak ngga=tidak nggak=tidak tdk=tidak lg=lagi mkn=makan krn=karena udh=sudah sdh=sudah blm=belum jg=juga tp=tapi bs=bisa dr=dari sm=sama org=orang knp=kenapa skrg=sekarang',
  en: 'u=you r=are ur=your pls=please plz=please wyd=what_are_you_doing wya=where_are_you wru=where_are_you hru=how_are_you idk=I_don\'t_know ngl=not_gonna_lie tbh=to_be_honest brb=be_right_back ily=I_love_you gn=good_night gm=good_morning bc=because rn=right_now fr=for_real',
  ru: 'спс=спасибо прив=привет чё=что че=что чо=что щас=сейчас пж=пожалуйста норм=нормально ку=привет',
  es: 'q=que xq=porque pq=porque tmb=también bn=bien tqm=te_quiero_mucho'
};
const ABBR = Object.fromEntries(Object.entries(A).map(([l, s]) => [l, new Map(s.split(' ').map(x => { const [k, v] = x.split('='); return [k, v.replaceAll('_', ' ')]; }))]));
// 늘여 쓴 글자와 되풀이한 말을 줄이고 줄임말을 푼다. 이름, 주소, 숫자는 그대로 둔다.
export function tidyUp(t, lang) {
  const abbr = ABBR[lang];
  return t.split(' ').map(w => /^@|:\/\/|^www\./i.test(w) ? w
    : squeeze(w, 2).replace(/([!?！？؟。.…~〜ー])\1{2,}/g, '$1$1').replace(/^[\p{L}\p{M}']+/u, x => abbr?.get(x.toLowerCase()) ?? x)).join(' ')
    .replace(/(?<!\S)(\S*\p{L}\S*)(?: \1){3,}(?!\S)/giu, '$1 $1 $1');
}

/* ---------- 떼어 두기 ---------- */
const HEAD = new RegExp(`^(?:\\s|${EMO})+`, 'iu'), TAIL = new RegExp(`(?:\\s|${EMO})+$`, 'iu');
const SURE = w => /[a-zа-я]/i.test(w) && /^(?:lo+l|lmf?a+o|xd|rofl|кек|лол|ржу|kek|lul)/i.test(w) ? '' : laughLang(w); // lol은 게임 이름일 수 있어 문장 끝에서는 떼지 않는다
const BARE = /[\d_.]/; // @ 없이 부른 이름은 숫자나 밑줄이 든 것만 이름으로 본다. 'Hello' 같은 이름이 인사를 가리지 않게 한다.
// 앞뒤의 이름, 이모지, 웃음을 떼어 낸다. body가 비면 번역할 말이 없는 글이다.
function split(text, names, lang, LAUGH) {
  let pre = '', body = text, post = '';
  const bare = names.filter(n => BARE.test(n) && n.length > 2).map(n => n.toLowerCase());
  const head = n => { pre += body.slice(0, n); body = body.slice(n); }, tail = i => { post = body.slice(i) + post; body = body.slice(0, i); };
  for (let was = null; was !== body && body;) {
    was = body; let m;
    if (m = body.match(HEAD)) head(m[0].length);
    if (m = body.match(TAIL)) tail(m.index);
    const at = mentions(body, names);
    if (at[0]?.[0] === 0) { head(at[0][1]); if (m = body.match(/^[,:，：、]/)) head(1); continue; }
    if (at.length && at.at(-1)[1] === body.length) { tail(at.at(-1)[0]); continue; }
    const low = body.toLowerCase(), a = bare.find(n => low.startsWith(n) && /^[\s,:]/.test(low.slice(n.length))), z = bare.find(n => low.endsWith(n) && /\s/.test(low.at(-n.length - 1) || ''));
    if (a) { head(a.length); if (/^[,:]/.test(body)) head(1); continue; }
    if (z) { tail(body.length - z.length); continue; }
    if (instant(body)) break;
    const words = body.split(' '), laugh = w => { const p = plainWords(w); return p && !p.includes(' ') && SURE(p); };
    if (words.length > 1 && laugh(words.at(-1))) { body = words.slice(0, -1).join(' '); post = ' ' + LAUGH + post; continue; }
    if (words.length > 1 && laugh(words[0])) { body = words.slice(1).join(' '); pre += LAUGH + ' '; continue; }
    // 일본어 웃음은 글 끝에 붙여 쓴다.
    if (lang === 'ja' && (m = body.match(/(?<=[^\sa-zａ-ｚ])[wWｗＷ]+$|(?<=[\p{Script=Hiragana}\p{Script=Katakana}ー。、！？!?])(?:草+|笑+)$|[(（]笑[)）]$/u)) && m.index) { body = body.slice(0, m.index); post = ' ' + LAUGH + post; }
    if (lang === 'ko' && (m = body.match(/(?<=[^\sㄱ-ㅎ])[ㅋㅎ]{2,}$/)) && m.index) { body = body.slice(0, m.index); post = ' ' + LAUGH + post; }
  }
  return { pre, body, post };
}
// 채팅 하나를 번역할 준비를 한다. ko가 있으면 모델이 필요 없다. 없으면 body만 번역해 wrap으로 되돌린다.
// my는 내 언어. 내 언어로 온 글은 번역하지 않는다. from이 ''이면 어느 나라 말인지 확실하지 않아 모델이 알아보게 한다.
export function prepare(text, names = [], my = 'ko') {
  const lang = detect(text, names), unsure = lang === 'en' && vague(text);
  if (lang === 'none' || lang === my && !unsure) return { lang, ko: text };
  const { pre, body, post } = split(text, names, lang, LAUGHS[my]), wrap = ko => pre + ko + post;
  if (!/[\p{L}\p{N}]/u.test(body)) return { lang, ko: text };
  const now = instant(body, my); if (now) return { lang, ko: wrap(now) };
  // 글 가운데 부른 이름이 번역에서 사라지면 앞에 붙여 누구에게 한 말인지 남긴다.
  const inside = mentions(body, names).map(([a, b]) => body.slice(a, b));
  return { lang, from: unsure ? '' : lang, body: tidyUp(body, lang), wrap: ko => wrap([...inside.filter(n => !ko.toLowerCase().includes(n.toLowerCase())), ko].join(' ')) };
}
