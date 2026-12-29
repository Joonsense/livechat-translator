// 채팅의 언어를 어림한다. 짧고 섞인 글이라 틀릴 수 있고, 틀려도 번역은 translate.mjs에서 다시 확인한다.
export const LANGS = { ko: ['한국어', 'Korean'], en: ['영어', 'English'], id: ['인도네시아어', 'Indonesian'], ru: ['러시아어', 'Russian'], ar: ['아랍어', 'Arabic'], zh: ['중국어', 'Chinese'], ja: ['일본어', 'Japanese'], es: ['스페인어', 'Spanish'], th: ['태국어', 'Thai'], hi: ['힌디어', 'Hindi'], vi: ['베트남어', 'Vietnamese'], pt: ['포르투갈어', 'Portuguese'], fr: ['프랑스어', 'French'], de: ['독일어', 'German'], tl: ['필리핀어', 'Filipino'], ms: ['말레이어', 'Malay'], tr: ['터키어', 'Turkish'] };
// 채팅에서 알아보지만 '내 언어'로는 고를 수 없는 언어
export const HEARD = ['tl', 'ms', 'tr'];
// 낱말 수가 같으면 앞의 언어로 본다. tl에는 비사야어 낱말도 함께 둔다. 다른 언어와 겹치는 낱말은 넣지 않는다.
const W = {
  tl: 'ang mga po opo naman ako ikaw ko mo sa na ng nga ba hindi wala meron mayroon salamat kumusta kamusta musta maganda ganda gwapo pogi kain kumain kumakain pagkain kaon kaen kutsara penge pahingi sarap masarap lami lamia uy pilipins pilipinas pinoy pinay gamita gamitin pag lagi pasuma kabasa unsa unsay maayong dili nako nimo imo imong bisaya kuya mahal kita ingat paano saan bakit ano anong kailan talaga lang din rin dito diyan yung ito iyan gutom kanin ulam tayo kayo sila natin namin ninyo magandang gabi umaga hapon taga',
  ms: 'awak saye sedap korang kitorang khabar tengok cakap camne camna macamana mcm xde takde nape kejap jom hensem comel sembang terbaik ape',
  tr: 'merhaba selam selamlar nasılsın nasilsin naber teşekkürler tesekkurler çok cok güzel guzel için icin evet hayır hayir nerede neredesin neden nasıl nasil yok afiyet olsun canım canim çekti cekti türkiye turkiye türkçe turkce kardeşim kardesim seviyorum yemek yiyorsun günaydın gunaydin iyi geceler kore koreli',
  id: 'aku kamu apa lagi dari mana makan bang kak halo yang tidak gak nggak ini itu saya kapan sudah udah selamat pagi malam terima kasih bagus banget dong orang lu gue enak bisa ada ga gk yg bgt gw lg gmn dmn makasih mantap mantul semangat aja sih nih deh kok kalo kalau sama mau suka juga jangan belum abang kakak salam keren cantik ganteng anjay gila kita siapa kenapa gimana berapa dimana udh sdh tdk jg wkwk',
  es: 'hola que como estas gracias por favor donde eres de el la los muy bien amigo buenas noches dias comes comiendo quiero saludos desde estoy soy una pero tambien chao vemos manana gusta gustan',
  en: 'the you are what where from hello hi how is this do eat eating your love nice good bro i my korea please why when can thanks thank u r ur im its it was so that and to of in on at we they he she not dont just like game stream omg lol gg wow with for my any too now yes much many been has have had did does got get make see look looks there his her our about would could should really never always first time today people',
  vi: 'chào bạn xin tôi là và em anh ơi mình không',
  pt: 'você voce vocês vc vcs oi olá obrigado obrigada valeu bom boa dia noite tarde tudo bem muito não nao sim quero gosto brasil aqui mano cara legal beijo beijos abraço saudade saudades amei linda lindo é são está tá eu meu minha seu sua com uma para pra por que quem onde qual quando como de da em na um os as mais também tambem jogo jogar comendo falar fala portugal',
  fr: 'bonjour salut bonsoir coucou merci je tu il elle nous vous est es suis sont le la les un une des du de et ou où qui que quoi pourquoi quand avec pour dans sur très tres bien beau belle aime manges mange français oui ça moi toi mon ma ton ta ce cette pas trop fais fait viens frère mec comment',
  de: 'hallo guten tag morgen abend danke bitte ich du er sie wir ihr ist bist bin sind das der den dem ein eine einen und oder nicht kein ja nein wie wo woher warum wann wer kommst komme aus mit für auf von zu im gut sehr schön geil krass lecker isst essen habe hab hast heute spielst liebe grüße deutschland mein dein dich mich auch noch schon mal wieder was'
};
const SETS = Object.entries(W).map(([k, v]) => [k, new Set(v.split(' '))]);

/* ---------- 언어가 아닌 것 ---------- */
// 이모지와 플랫폼 이모티콘 글자(:smile: {:d_47:} [laughing])
export const EMO = String.raw`(?:\p{Extended_Pictographic}|\p{Regional_Indicator}|\p{Emoji_Modifier}|[\u200d\ufe0f\u20e3]|:[a-z][\w+-]*:|\{:[^{}\s]{1,40}:\}|\[[a-z]{2,20}\])`;
const EMOS = new RegExp(EMO, 'giu'), URLS = /https?:\/\/\S+|\bwww\.\S+/gi;
const NOSPACE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u; // 띄어 쓰지 않는 글자
const HANDLE = /(?<![\p{L}\p{N}_.])@[\p{L}\p{N}_][\p{L}\p{M}\p{N}_.-]*/gu;
// 글 속 @이름의 자리들. 띄어 쓰지 않는 언어는 이름 뒤에 글이 바로 붙는다. 아는 시청자 이름이면 거기서 끊고, 모르면 통째로 이름이라고 단정하지 않는다.
export function mentions(t, names = []) {
  const low = t.toLowerCase(), out = [];
  for (const { 0: s, index: i } of t.matchAll(HANDLE)) {
    const name = names.filter(n => n && low.startsWith(n.toLowerCase(), i + 1) && (NOSPACE.test(n.at(-1)) || !/[\p{Script=Latin}\p{N}_]/u.test(t[i + 1 + n.length] || ''))).sort((a, b) => b.length - a.length)[0];
    if (name) out.push([i, i + 1 + name.length]);
    else if (!NOSPACE.test(s) || /\p{L}/u.test(t.slice(0, i) + t.slice(i + s.length))) out.push([i, i + s.length]);
  }
  return out;
}

/* ---------- 웃음 ---------- */
const LAUGH = [
  ['id', /^(?:(?:w+k+){2,}w*|(?:a?w+o+k+){2,}|(?:x+i+){2,}x*)$/],
  ['ja', /^(?:w{2,}|草+w*|笑+|爆笑|は{3,}|あ+は{2,}|ふ{2,}|(?:わろた|ワロタ)w*|くさ)$/],
  ['zh', /^(?:哈{2,}|嘿{2,}|嘻{2,}|呵{2,}|笑死(?:我了?)?|23{3,})$/],
  ['ru', /^(?:а*(?:х+[аеиоэ]+){2,}х*|(?:а+х+){2,}а*|х[аеы]х|лол|кек|ржу)$/],
  ['ar', /^(?:ه{2,}|(?:ه+ا+){2,}ه*|خ{3,})$/],
  ['es', /^a*(?:j+[aei]+){2,}j*$/],
  ['pt', /^(?:k{3,}|(?:rs){2,}s?)$/],
  ['fr', /^(?:mdr+|ptdr+)$/],
  ['ko', /^(?:[\u110f\u1112]+|하{2,}|크{2,}|푸하+)$/], // ㅋㅋ ㅎㅎ (plainWords를 거친 모양)
  ['en', /^(?:[ab]*(?:h+[ae]+){2,}h*|a+h+a+h+|(?:h+i+){2,}h*|h{3,}|lo+l(?:o+l+)*z?|lmf?a+o+|rofl|xd+|kekw?|lulw?|omegalul)$/]
];
// 낱말 하나가 웃음이면 그 언어를, 아니면 ''를 돌려준다.
export const laughLang = w => LAUGH.find(([, r]) => r.test(w))?.[0] || '';
export const plainWords = t => t.normalize('NFKC').toLowerCase().replace(/[\u064b-\u0652\u0640'’`]/g, '').replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();

/* ---------- 감지 ---------- */
const count = (t, r) => (t.match(r) || []).length;
const short = w => w.replace(/(.)\1+$/u, '$1'); // hiii, lagii처럼 끝을 늘인 낱말
const guess = words => SETS.map(([k, s]) => [k, words.filter(w => s.has(w) || short(w).length > 2 && s.has(short(w))).length]).reduce((a, b) => b[1] > a[1] ? b : a, ['en', 0]);
export function detect(text, names = []) {
  let t = String(text ?? '').replace(URLS, ' ');
  for (const [a, b] of mentions(t, names).reverse()) t = t.slice(0, a) + ' ' + t.slice(b);
  t = t.replace(EMOS, ' ');
  const laughs = plainWords(t).split(' ').filter(Boolean).map(laughLang);
  if (laughs.length && laughs.every(Boolean)) return laughs[0];
  if (!/\p{L}/u.test(t)) return 'none';
  const latin = t.toLowerCase().match(/\p{Script=Latin}[\p{Script=Latin}\p{M}]*/gu) || [], [lang, hits] = guess(latin);
  const kana = count(t, /[\u3041-\u3096\u30a1-\u30fa]/g), han = count(t, /[\u4e00-\u9fff々]/g);
  // 글자 종류마다 대략 몇 낱말인지 센다.
  const ko = count(t, /[가-힣ㄱ-ㅎㅏ-ㅣ]+/g), n = { cjk: (kana + han) / 2, ar: count(t, /[\u0600-\u06ff]+/g), ru: count(t, /[\u0400-\u04ff]+/g), th: count(t, /[\u0e00-\u0e7f]/g) / 4, hi: count(t, /[\u0900-\u097f]+/g) };
  const [top, size] = Object.entries(n).reduce((a, b) => b[1] > a[1] ? b : a, ['', 0]);
  // 한글이 있으면 한국어로 본다. 외국어 문장에 한국어 낱말 몇 개를 섞은 글만 외국어로 넘긴다. 상표나 게임 이름이 섞인 한국어는 건드리지 않는다.
  if (ko && !(size > ko) && !(latin.length > ko && hits >= 2)) return 'ko';
  if (size && size * 1.5 >= latin.length) {
    if (top !== 'cjk') return top;
    return kana || /[々気実込読対応楽歳戦円図広変歩売桜]|^(?:最高|神|初見|乙|可愛|了解|大丈夫)$/u.test(t.trim()) ? 'ja' : 'zh';
  }
  if (/[ăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệịỉĩọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i.test(t)) return 'vi';
  if (/[ışğİ]/i.test(t)) return 'tr';
  if (/[ñ¿¡]/i.test(t)) return 'es';
  if (/[ãõ]/i.test(t) && lang !== 'vi') return 'pt';
  if (/ß/.test(t) || !hits && /[äöü]/i.test(t) && !/ç/i.test(t)) return 'de';
  if (!hits && /[œêèàùîûëï]/i.test(t)) return 'fr';
  return lang;
}
// 로마자 글인데 아는 낱말이 하나도 없어 영어라고 어림만 한 글. 다른 나라 말을 영어로 읽거나 그냥 넘기지 않으려고 본다.
export function vague(text) { const w = String(text).toLowerCase().match(/\p{Script=Latin}[\p{Script=Latin}\p{M}]*/gu) || []; return w.length > 2 && !guess(w)[1]; }
