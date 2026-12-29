// 채팅이 질문인지 원문만 보고 가린다. 물음표를 빼고 쓰는 사람이 많아 언어마다 묻는 말도 본다. 서버와 화면이 함께 쓴다.
import { common } from './i18n.js';
const word = s => new RegExp(`(?<![\\p{L}\\p{M}])(?:${s})(?![\\p{L}\\p{M}])`, 'iu'), first = s => new RegExp(`^(?:@\\S+\\s+)?(?:${s})(?![\\p{L}\\p{M}])`, 'iu');
const ASK = {
  ko: new RegExp(common.asking.ko),
  en: first("what(?! an? )(?:'?s)?|where|when(?='?s| is| are| do| will)|who(?='?s| is| are)|why|which|how (?:are|is|old|much|many|long|do|did|was|about|come)|(?:are|do|did|can|could|will|have|would) (?:you|u|we)|is (?:it|this|that|he|she)"),
  id: word('apa|apakah|siapa|kapan|kenapa|mengapa|gimana|gmn|bagaimana|berapa|dimana|dmn|mana'),
  ru: first('что|чё|где|когда|почему|зачем|кто|как(?! (?:красиво|мило|круто|здорово))|сколько|откуда|куда|какой|какая|какое|какие|чем'),
  ar: word('ماذا|متى|أين|اين|وين|كيف|هل|لماذا|ليش|كم|وش|شو|مين'),
  zh: /吗|什么|怎么|哪[里儿个国]|几[岁点个]|谁|多少|为什么|是不是|有没有|呢[。！!~]*$/,
  ja: /(?:です|ます|でした|ました|ません|でしょう|ない|たい)(?:か|の)[。！!〜~ｗw]*$|(?:何|なに|いつ|どこ|誰|だれ|なぜ|なんで|どう(?!も|ぞ))(?!か)/,
  es: /(?<!\p{L})(?:qué(?! (?:lind|buen|gua|risa|chid|rico|bien|gracios))|cómo|dónde|cuándo|cuál|quién|cuánt[oa]s?)(?!\p{L})|^(?:de donde|donde|cuando|cual|quien|cuant[oa]s?|como (?:estas|te|se))(?!\p{L})/iu,
  pt: first('o que|qual|quando|onde|de onde|como (?:voc[êe]|vc|voc|se|vai)|quem|por ?qu[eê]|quant[oa]s?|(?:voc[êe]|vc) (?:fala|gosta|mora|é|tem|vai|joga|come)'),
  fr: /^(?:quoi|quel(?:le)?s?|où|quand|comment|pourquoi|qui|combien|est-ce|d['’]où)(?!\p{L})|(?<!\p{L})(?:quoi|d['’]où|où)[.!\s]*$/iu,
  de: first('was|wo|woher|wann|warum|wieso|wer|wie(?! (?:süß|schön|geil|cool))|welche[rs]?|(?:bist|hast|kannst|spielst|isst|kommst|magst|sprichst) du'),
  vi: /(?<!\p{L})(?:gì|đâu|sao|bao giờ|khi nào|mấy (?:giờ|tuổi)|bao nhiêu|phải không|không)[.!\s]*$|^(?:ai|tại sao|vì sao|khi nào|bao giờ)(?!\p{L})/iu,
  th: /ไหม|มั้ย|อะไร|ที่ไหน|จากไหน|เมื่อไหร่|เมื่อไร|ทำไม|ยังไง|อย่างไร|ใคร|กี่|เท่าไ/,
  hi: word('क्या|कहाँ|कहां|कब|क्यों|कैसे|कैसा|कौन|कितने|कितना|कितनी')
};
export const isQuestion = (text, lang) => /[?？؟]/.test(text) || !!ASK[lang]?.test(String(text).normalize('NFC').trim());
