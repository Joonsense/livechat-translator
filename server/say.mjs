// 외국어 문장을 규칙으로 한글 발음으로 바꾼다. 작은 모델이 쓴 발음은 틀리기 쉬워 규칙이 되는 언어는 이것을 쓴다.
// 표기는 phrasebook.mjs에 사람이 적어 둔 발음의 버릇(된소리, 띄어쓰기)을 따른다. 발음은 근사치다.
import { pinyin } from 'pinyin-pro';

/* ---------- 한글 조립 ---------- */
const CHO = [...'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'], JUNG = [...'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ'], JONG = ['', ...'ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ'];
const PLAIN = { ㅑ: 'ㅏ', ㅕ: 'ㅓ', ㅖ: 'ㅔ', ㅛ: 'ㅗ', ㅠ: 'ㅜ' };
const block = (c, v, z = '') => { if ('ㅈㅉㅊ'.includes(c)) v = PLAIN[v] || v; return String.fromCharCode(0xac00 + (CHO.indexOf(c) * 21 + JUNG.indexOf(v)) * 28 + JONG.indexOf(z)); };
export const split = ch => { const n = ch.charCodeAt(0) - 0xac00; return n >= 0 && n < 11172 ? [CHO[Math.floor(n / 588)], JUNG[Math.floor(n % 588 / 28)], JONG[n % 28]] : null; };
const addJong = (s, z) => { const p = split(s.at(-1) || ''); return p && !p[2] ? s.slice(0, -1) + block(p[0], p[1], z) : null; };

// 소리 하나: 모음 { v: 'ㅏ' }, 자음 { c: 초성, z: 받침(없으면 ''), a: 홀로 설 때의 모음, stop: 막히는 소리 }
function assemble(t) {
  const out = []; // [초성, 중성, 받침, 홀로 선 자음인지]
  for (let i = 0; i < t.length; i++) {
    const x = t[i], n = t[i + 1], p = out.at(-1);
    if (x.v) { out.push(['ㅇ', x.v, '']); continue; }
    if (n?.v) { if (x.c === 'ㄹ' && x.z && p && !p[2]) p[2] = 'ㄹ'; out.push([x.c, n.v, '']); i++; continue; }
    if (x.z && p && !p[2] && !(x.stop && (p[3] || n?.flow))) { p[2] = x.z; continue; }
    if (x.drop) continue;
    out.push([x.c, x.a || 'ㅡ', '', true]);
  }
  return out.map(([c, v, z]) => block(c, v, z)).join('');
}
const C = (c, z = '', o = {}) => ({ c, z, ...o }), V = v => ({ v });
const squeeze = w => w.replace(/(.)\1{2,}/gu, '$1'); // makasihhhh
// 낱말만 바꾸고 문장부호와 띄어쓰기는 그대로 둔다.
const words = (t, re, f) => t.replace(re, w => f(squeeze(w.toLowerCase())) || w);
export const tidy = s => s.normalize('NFC').replace(/[¿¡]/g, '').replace(/[！]/g, '!').replace(/[？]/g, '?').replace(/[，、]/g, ', ').replace(/[。．]/g, '. ').replace(/[～〜]/g, '~').replace(/([!?])(?=[^\s!?.,~)"'」』”’])/g, '$1 ').replace(/\s+([!?.,])/g, '$1').replace(/\s+/g, ' ').trim();
// 0~99만 그 나라 말로 읽는다. 더 큰 수와 소수, 시각은 숫자로 남긴다.
export const numbers = (t, f) => t.replace(/(?<![\d.,:])\d{1,2}(?![\d:]|[.,]\d)/g, d => f(+d));
const tens = (n, one, ten, join) => n < one.length ? one[n] : ten[Math.floor(n / 10)] + (n % 10 ? join + one[n % 10] : '');

/* ---------- 인도네시아어 ---------- */
// e는 대개 '어'로 약하게 읽는다. '에'로 읽는 말만 é로 적어 둔다.
const ID_E = new Map('énak koréa korés goréng bébék mérah oké ok soré karé kéren besok:bésok bésok béda jelék pendék nénék kakék céwék capék tempé:témpé bolé boléh saté kué éh hé ayé kafé hébat séhat héran indonésia amérika éropa bélanda télévisi média vidéo kaméra gamé:géim gim idé énergi ékonomi ékspresi éksperimen és ésok léwat mérék rémpong résép réstoran ramé ramén mié sépéda sépak séhari:sehari bénsin bébas pésta péndék génjot béngkél désa désémber:désember novémber séptémber:séptember témbak ténang:tenang téman:teman lébar léléh lélé mémang:memang ngérti:ngerti pédé pédas:pedas séksi séri sérius kécéwa:kecéwa dompét bakmi karét monyét kaét:kait jaket:jakét jakét hotél tokék oréo stréaming:strim strés téknologi téh tés éksis favorit:favorit konsér konténer kontén komén komentar:koméntar dé réaksi réla réwel géng gédé cépét:cepet nét internét météor mérék népal vénus kré donét péka pélé méja kémarin:kemarin hém fréé:fri'.split(' ').map(x => { const [k, v = k] = x.split(':'); return [k.replaceAll('é', 'e'), v]; }));
const ID_SUF = /(nya|ku|mu|lah|kah|an|in)$/;
const ID_C = { b: C('ㅂ', 'ㅂ', { stop: 1 }), c: C('ㅉ', '', { a: 'ㅣ' }), d: C('ㄷ', 'ㅅ', { stop: 1 }), f: C('ㅍ', 'ㅍ', { stop: 1 }), g: C('ㄱ', 'ㄱ', { stop: 1 }), h: C('ㅎ', '', { drop: 1 }), j: C('ㅈ', '', { a: 'ㅣ' }), k: C('ㄲ', 'ㄱ', { stop: 1 }), l: C('ㄹ', 'ㄹ', { flow: 1 }), m: C('ㅁ', 'ㅁ'), n: C('ㄴ', 'ㄴ'), p: C('ㅃ', 'ㅂ', { stop: 1 }), q: C('ㄲ', 'ㄱ', { stop: 1 }), r: C('ㄹ', '', { flow: 1 }), s: C('ㅅ'), t: C('ㄸ', 'ㅅ', { stop: 1 }), v: C('ㅍ', 'ㅍ', { stop: 1 }), z: C('ㅈ') };
const ID_V = { a: 'ㅏ', i: 'ㅣ', u: 'ㅜ', o: 'ㅗ', e: 'ㅓ', é: 'ㅔ' }, YV = { a: 'ㅑ', i: 'ㅣ', u: 'ㅠ', o: 'ㅛ', e: 'ㅕ', é: 'ㅖ' }, WV = { a: 'ㅘ', i: 'ㅟ', u: 'ㅜ', o: 'ㅝ', e: 'ㅝ', é: 'ㅞ' };
const ID_FIX = { bang: '방', live: '라이브', streaming: '스트리밍', game: '게임', chat: '챗', follow: '팔로우', subscribe: '서브스크라이브', ke: '꺼', yg: '양', gk: '각', ga: '가', tdk: '띠닥', dgn: '등안', makasi: '마까시', thanks: '땡스', kpop: '케이팝' };
function idWord(w) {
  if (ID_FIX[w]) return ID_FIX[w];
  let s = ID_E.get(w); if (!s) { const m = w.match(ID_SUF), b = m && ID_E.get(w.slice(0, m.index)); s = b ? b + m[0] : w.replace(/e$/, 'é'); }
  s = s.replace(/^ng(?=[^aiueoé])/, '\u0001').replace(/x/g, 'ks');
  const t = [];
  for (let i = 0; i < s.length; i++) {
    const c = s[i], d = s.slice(i, i + 2), v = s[i + 1];
    if (c === '\u0001') { t.push(C('ㅇ')); continue; }
    if (d === 'ng') { i++; if (t.length) t.push({ c: 'ㅇ', z: 'ㅇ', ng: 1 }); else t.push(C('ㅇ')); continue; }
    if ((d === 'ny' || d === 'sy') && YV[s[i + 2]]) { t.push(C(c === 'n' ? 'ㄴ' : 'ㅅ'), V(YV[s[i + 2]])); i += 2; continue; }
    if (d === 'kh') { t.push(C('ㅋ', 'ㄱ', { stop: 1 })); i++; continue; }
    if (c === 'y' && YV[v]) { t.push(V(YV[v])); i++; continue; }
    if (c === 'w' && WV[v]) { t.push(V(WV[v])); i++; continue; }
    if (ID_V[c]) t.push(V(ID_V[c])); else if (c === 'y') t.push(V('ㅣ')); else if (c === 'w') t.push(V('ㅜ')); else if (ID_C[c]) t.push(ID_C[c]);
  }
  // ng는 뒤에 모음이 와도 앞 글자의 받침으로 남는다(ulangi 울랑이).
  let out = '', part = []; for (const x of t) { if (x.ng) { const a = assemble(part), z = addJong(a, 'ㅇ'); out += z ?? a + '응'; part = []; } else part.push(x); } return out + assemble(part);
}
const ID1 = ['nol', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh', 'sebelas'];
const idNum = n => n < 12 ? ID1[n] : n < 20 ? ID1[n - 10] + ' belas' : ID1[Math.floor(n / 10)] + ' puluh' + (n % 10 ? ' ' + ID1[n % 10] : '');
const sayId = t => words(numbers(t.normalize('NFD').replace(/\p{M}/gu, ''), idNum), /[a-z]+/gi, idWord).replace(/(?<=[가-힣])-(?=[가-힣])/g, ' ');

/* ---------- 스페인어 ---------- */
const ES_V = { a: 'ㅏ', e: 'ㅔ', i: 'ㅣ', o: 'ㅗ', u: 'ㅜ' };
const ES_C = { b: C('ㅂ', 'ㅂ', { stop: 1 }), v: C('ㅂ', 'ㅂ', { stop: 1 }), d: C('ㄷ', 'ㅅ', { stop: 1 }), f: C('ㅍ'), g: C('ㄱ', 'ㄱ', { stop: 1 }), j: C('ㅎ', '', { drop: 1 }), k: C('ㄲ', 'ㄱ', { stop: 1 }), l: C('ㄹ', 'ㄹ', { flow: 1 }), m: C('ㅁ', 'ㅁ'), n: C('ㄴ', 'ㄴ'), p: C('ㅃ', 'ㅂ', { stop: 1 }), r: C('ㄹ', '', { flow: 1 }), s: C('ㅅ'), t: C('ㄸ', 'ㅅ', { stop: 1 }), z: C('ㅅ') };
const ES_FIX = { y: '이', méxico: '메히꼬', mexico: '메히꼬', mexicano: '메히까노', mexicana: '메히까나', live: '라이브', stream: '스트림', streaming: '스트리밍', game: '게임', chat: '챗', kpop: '케이팝' };
function esWord(w) {
  if (ES_FIX[w]) return ES_FIX[w];
  const s = w.replace(/ñ/g, '\u0001').replace(/ü/g, '\u0002').normalize('NFD').replace(/\p{M}/gu, '').replace(/ch/g, '\u0003').replace(/ll(?=[aeiou])/g, 'y').replace(/rr/g, 'r').replace(/h/g, '').replace(/qu(?=[ei])/g, 'k').replace(/gu(?=[ei])/g, '\u0004').replace(/g(?=[ei])/g, 'j').replace(/\u0004/g, 'g').replace(/\u0002/g, 'u').replace(/c(?=[ei])/g, 'z').replace(/[cq]/g, 'k').replace(/^x/, 's').replace(/x/g, 'ks');
  const t = [];
  for (let i = 0; i < s.length; i++) {
    const c = s[i], v = s[i + 1];
    if (c === '\u0001') { if (YV[v]) { t.push(C('ㄴ'), V({ ...YV, e: 'ㅖ' }[v])); i++; } else t.push(C('ㄴ', 'ㄴ')); }
    else if (c === '\u0003') t.push(C('ㅊ', '', { a: 'ㅣ' }));
    else if (c === 'y') { if (ES_V[v]) { t.push(V({ ...YV, e: 'ㅖ' }[v])); i++; } else t.push(V('ㅣ')); }
    else if (c === 'w' && ES_V[v]) { t.push(V({ ...WV, e: 'ㅞ' }[v])); i++; }
    else if (ES_V[c]) t.push(V(ES_V[c]));
    else if (c === 's' && !i && ES_V[v]) t.push(C('ㅆ'));
    else if (ES_C[c]) t.push(ES_C[c]);
  }
  return assemble(t);
}
const ES1 = 'cero uno dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciséis diecisiete dieciocho diecinueve veinte veintiuno veintidós veintitrés veinticuatro veinticinco veintiséis veintisiete veintiocho veintinueve'.split(' '), ES10 = ['', '', '', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'];
const sayEs = t => words(numbers(t.normalize('NFC'), n => tens(n, ES1, ES10, ' y ')), /\p{Script=Latin}+/gu, esWord);

/* ---------- 러시아어 ---------- */
// 강세 없는 o는 '아'로 읽는다. 강세는 글자에 없으므로 방송에서 자주 쓰는 말은 적어 두고(대문자가 강세), 모르는 말은 o를 그대로 읽는다.
const RU_S = new Map('спасИбо пожАлуйста привЕт здрАвствуйте здрАвствуй хорошО плОхо отлИчно большОе большОй большАя большИе подАрок подАрки подАрков откУда отсЮда кудА когдА тогдА всегдА никогдА иногдА сегОдня зАвтра вчерА смотрИте смотрИ смотрЮ смОтрите смОтришь смОтрят смотрЕть хотИте хочУ хОчешь хОчет хотЯт хотЕть хотИм поЕли поЕл поЕла поЕсть поЕм приходИте приходИ приходИть пришлИ пришЁл пришлА корЕя корЕи корЕе корЕю корЕец корЕйский корЕйская корЕйская корЕйскую корЕйски россИя россИи москвА москвЫ москвЕ вкУсно вкУсная вкУсный онА онО онИ егО моЯ моЁ мой моИ моЕй твоЯ твоЁ твоИ такОй такАя такОе какОй какАя какОе какИе какИх котОрый котОрая котОрые потОм потомУ поэтому:поЭтому почемУ зачЕм мОжно мОжет мОжете мОжешь могУ нУжно нАдо дОма домОй гОрод гОрода гОроде говорЮ говорИте говорИшь говорИт говорИть поговорИм поговорИть скажИте скажИ понимАю понимАете пОнял понялА понЯтно люблЮ лЮбите лЮбишь любОвь любИмый любИмая красИво красИвая красИвый интерЕсно интерЕсный весЁлый вЕсело смешнО повторИте повторИ ещЁ мнОго немнОго мАло óчень:Очень Очень тОже тОлько скОро скОлько скОлькими нОвый нОвая нОвое нОвости молодЕц молодцЫ дорогОй дорогАя дорогИе друзьЯ друг подрУга подпИска подпИску подпИсчик подписАться подписАлись подпИсывайтесь подпишИтесь подпишИсь стрим трансляция:трансляция пОмощь помогИте помОчь просмОтр прОсто прОсите простИте простИ извинИте извинИ кОнечно конЕчно секрЕт рабОта рабОтаю рабОтаете погОда холоднО хОлодно жАрко теплО вопрОс вопрОсы отвЕт отвЕчу гОлос гОлоден голОдный голоднА готОвлю готОвить готОво кОфе молокО водА рЫба кУрица кУрицу еды:едЫ едА едУ онлАйн видео:вИдео кинО музЫка:мУзыка мУзыка мУзыку пЕсня пЕсню игрА игрАю игрАть игрАем добрО дОбрый дОброе добрОй дОброй нОчи нОчь Утро вЕчер вЕчера до скОрого свидАния покА порА рОдина родИтели языкЕ язЫк немнОжко хорОший хорОшая хорОшее хорОшего хорОшие хорОшо:хорошО познакОмиться знакОмы знакОмиться другОй другАя другОе другИе однА одИн однО однАжды рАдость рОзовый зОлото золотОй золотАя осторОжно отдыхАю отдыхАйте отдохнИте обожАю обязАтельно остАньтесь оставАйтесь остАться снОва спокОйной спокОйно главное:глАвное нормАльно норм сообщЕние приЯтно приЯтного аппетИта попрОбуйте попрОбую попрОбовать острОе Остро Острое Острый зовУт стОит стОлько хорошенько:хорошЕнько поддЕржку поддЕржка поддЕржите здОрово удОбно дОброму другОм одномУ слОву пОдпись подождИте подождИ минУту минУточку расскажИте расскажИ рассказАть покажУ покажИте поЙте открОю открЫто отсЮда ничегО чегО комУ когО кто никтО никОму:никомУ никомУ гдЕ-то чтО-то звОнко звУк звУка телефОн рАно позднО:пОздно пОздно прОшлый прОтив осталОсь остАлось пользУюсь:пОльзуюсь пОльзуюсь переводчик:перевОдчик перевОдчик перевОдчиком говОрят:говорЯт говорЯт бОльше бОльшой хОлод сОлнце сЕрдце словА слОво слОва дорОга дОрого дорогО'.split(' ').map(x => { const [k, v = k] = x.split(':'); return [k.toLowerCase(), v]; }));
const RU_V = { а: 'ㅏ', о: 'ㅗ', у: 'ㅜ', э: 'ㅔ', и: 'ㅣ', ы: 'ㅢ', е: 'ㅔ', ё: 'ㅛ', ю: 'ㅠ', я: 'ㅑ' }, RU_Y = { е: 'ㅖ', ё: 'ㅛ', ю: 'ㅠ', я: 'ㅑ' }, HUSH = { а: 'ㅑ', о: 'ㅛ', у: 'ㅠ', е: 'ㅖ', ё: 'ㅛ', и: 'ㅟ', ы: 'ㅟ', э: 'ㅖ', ю: 'ㅠ', я: 'ㅑ' };
const RU_C = { б: C('ㅂ', '', { flow: 1 }), в: C('ㅂ', '', { flow: 1 }), г: C('ㄱ', '', { flow: 1 }), д: C('ㄷ', '', { flow: 1 }), ж: C('ㅈ'), з: C('ㅈ'), к: C('ㄲ', 'ㄱ', { stop: 1 }), л: C('ㄹ', 'ㄹ', { flow: 1 }), м: C('ㅁ', 'ㅁ'), н: C('ㄴ', 'ㄴ', { flow: 1 }), п: C('ㅃ', 'ㅂ', { stop: 1 }), р: C('ㄹ', '', { flow: 1 }), с: C('ㅅ'), т: C('ㄸ', 'ㅅ', { stop: 1 }), ф: C('ㅍ'), х: C('ㅎ'), ц: C('ㅊ'), ч: C('ㅊ'), ш: C('ㅅ', '', { a: 'ㅠ' }), щ: C('ㅅ', '', { a: 'ㅣ' }) };
const CLITIC = new Set(['о', 'по', 'до', 'во', 'со', 'от', 'об', 'под']); // 뒷말에 붙어 강세를 잃는 전치사
const DEV = { б: 'п', в: 'ф', г: 'к', д: 'т', ж: 'ш', з: 'с' }, VOICELESS = 'пфктшсхцчщ';
function ruWord(w, next = '') {
  let s = RU_S.get(w) || w; const known = s !== w;
  const vowels = [...w].filter(c => RU_V[c]).length;
  if (!known && w.includes('ё')) s = w.replace('ё', 'Ё'); // ё는 늘 강세를 받는다
  else if (!known && vowels === 1 && !CLITIC.has(w)) s = w.replace(/[аоуэиыеюя]/, c => c.toUpperCase());
  const sure = s !== w || CLITIC.has(w);
  s = s.replace(/^([чЧ])т([оО])(?=$|бы|-)/, 'шт$2').replace(/здрАв/, 'здрА').replace(/онЕчн/, 'онЕшн').replace(/олнц/, 'онц').replace(/ердц/, 'ерц').replace(/^сч/, 'щ').replace(/ться$|тся$/, 'ца');
  if (!/^(мнОго|немнОго|дОрого|дорогО|стрОго)$/.test(s)) s = s.replace(/([оОеЕ])г([оО])(?=$|дня$)/, '$1в$2');
  // 소리 바뀜: 끝소리와 무성음 앞에서는 무성음이 된다
  const a = [...s]; const hard = i => { let j = i + 1; while (a[j] === 'ь' || a[j] === 'ъ') j++; return a[j] ? a[j].toLowerCase() : next; };
  for (let i = a.length - 1; i >= 0; i--) if (DEV[a[i]]) { const n = hard(i), last = !a.slice(i + 1).some(c => !'ьъ'.includes(c)); if (last ? (w.length === 1 ? VOICELESS.includes(next || ' ') : true) : VOICELESS.includes(n)) a[i] = DEV[a[i]]; }
  const t = [];
  for (let i = 0; i < a.length; i++) {
    const low = a[i].toLowerCase(), stressed = a[i] !== low, prev = a[i - 1]?.toLowerCase();
    if (RU_V[low]) {
      const o = low === 'о' && !stressed && (sure || i === a.length - 1) ? 'а' : low;
      if (!prev || RU_V[prev] || 'ьъй'.includes(prev)) t.push(V(low === 'е' && !prev && !stressed && sure ? 'ㅣ' : RU_Y[o] || RU_V[o]));
      else if ('шщ'.includes(prev)) t.push(V(prev === 'щ' && low === 'и' ? 'ㅣ' : HUSH[o])); else t.push(V(RU_V[o]));
      continue;
    }
    if (low === 'й') { const n = a[i + 1]?.toLowerCase(); if (!prev && RU_V[n]) { t.push(V({ о: 'ㅛ', а: 'ㅑ', у: 'ㅠ', е: 'ㅖ' }[n] || RU_V[n])); i++; } else t.push(V('ㅣ')); continue; }
    if ('ьъ'.includes(low) || !RU_C[low]) continue;
    const n = a[i + 1]?.toLowerCase(), soft = 'еёиюяь'.includes(n || ' ');
    if (low === 'т' && soft) t.push(C('ㅉ', '', { a: 'ㅣ' })); else if (low === 'д' && soft) t.push(C('ㅈ', '', { a: 'ㅣ' }));
    else if ((low === 'с' || low === 'щ') && RU_V[n]) t.push(C('ㅆ'));
    else if (low === 'с' && n === 'ь') t.push(C('ㅅ', '', { a: 'ㅣ' }));
    else if (low === n && RU_C[low]) continue; // 겹자음
    else t.push(RU_C[low]);
  }
  return assemble(t);
}
const RU1 = 'ноль один два три четыре пять шесть семь восемь девять десять одиннадцать двенадцать тринадцать четырнадцать пятнадцать шестнадцать семнадцать восемнадцать девятнадцать'.split(' '), RU10 = ['', '', 'двадцать', 'тридцать', 'сорок', 'пятьдесят', 'шестьдесят', 'семьдесят', 'восемьдесят', 'девяносто'];
const sayRu = t => { const s = numbers(t.normalize('NFD').replace(/\u0301/g, '').normalize('NFC'), n => tens(n, RU1, RU10, ' ')); return s.replace(/[а-яё]+/gi, (w, i) => ruWord(squeeze(w.toLowerCase()), s.slice(i + w.length).match(/^\s+([а-яё])/i)?.[1].toLowerCase()) || w).replace(/(?<=[가-힣])-(?=[가-힣])/g, ' '); };

/* ---------- 일본어 ---------- */
const KANA = {}; for (const [k, v] of ['あいうえお아이우에오', 'かきくけこ카키쿠케코', 'がぎぐげご가기구게고', 'さしすせそ사시스세소', 'ざじずぜぞ자지즈제조', 'たちつてと타치츠테토', 'だぢづでど다지즈데도', 'なにぬねの나니누네노', 'はひふへほ하히후헤호', 'ばびぶべぼ바비부베보', 'ぱぴぷぺぽ파피푸페포', 'まみむめも마미무메모', 'やゆよ야유요', 'らりるれろ라리루레로', 'わゐゑを와이에오', 'ゔ부', 'ぁぃぅぇぉ아이우에오', 'ゃゅょ야유요', 'ゎ와'].flatMap(r => { const n = r.length / 2; return [...r.slice(0, n)].map((k, i) => [k, r[n + i]]); })) KANA[k] = v;
const SMALL = { ゃ: 'ㅑ', ゅ: 'ㅠ', ょ: 'ㅛ', ぁ: 'ㅏ', ぃ: 'ㅣ', ぅ: 'ㅜ', ぇ: 'ㅔ', ぉ: 'ㅗ' };
const hira = t => t.normalize('NFKC').replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 96));
const KANJI = /[\u3400-\u9fff々〆]/, LETTER = /[\p{L}\p{N}ー々]/u;
export const WA = '\u0001', CUT = '\u0002', EH = '\u0003'; // 조사 は, 소리를 잇지 않는 자리, 조사 へ
// 모델이 준 가나 읽기가 원문과 맞는지 확인하고, 원문에서만 보이는 정보(조사, 낱말 경계)를 표시한다. 안 맞으면 null.
export function readKana(text, kana) {
  const src = [...text.normalize('NFKC')].filter(c => LETTER.test(c)).join(''), read = hira(kana || '');
  if (KANJI.test(read)) return null;
  const runs = src.match(/[\u3400-\u9fff々〆]+|[ぁ-ゖー]+|[ァ-ヺー]+|[^\u3400-\u9fff々〆ぁ-ヺー]+/gu) || [], kinds = runs.map(r => KANJI.test(r) ? 'k' : /^[ぁ-ゖ]/.test(r) ? 'h' : /^[ァ-ヺー]/.test(r) ? 't' : 'x');
  if (kinds.filter(k => k === 'k' || k === 'x').length > 12) return null;
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), letters = [], at = [];
  [...read].forEach((c, i) => { if (LETTER.test(c)) { letters.push(c); at.push(i); } });
  // 조사 は/へ/を를 소리대로 わ/え/お로 적어 주는 모델도 있어 받아 준다.
  const lit = r => esc(hira(r)).replace(/は/g, '[はわ]').replace(/へ/g, '[へえ]').replace(/を/g, '[をお]');
  const m = letters.join('').match(new RegExp('^' + runs.map((r, i) => kinds[i] === 'k' ? `([ぁ-ゖー]{1,${r.length * 5}}?)` : kinds[i] === 'x' ? `(${esc(r.toLowerCase())}|[ぁ-ゖーa-z0-9]{1,${r.length * 5 + 3}}?)` : `(${lit(r)})`).join('') + '$', 'i'));
  if (!m) return null;
  const spaced = /\S\s+\S/.test(kana.trim()), out = [...read]; let p = 0;
  runs.forEach((r, i) => {
    const s = p; p += m[i + 1].length; const a = at[s];
    if (kinds[i] === 'h' && i && kinds[i - 1] !== 'h') {
      if (/^は/.test(r)) out[a] = WA + (r.length > 1 && !/^はい/.test(r) ? ' ' : ''); else if (/^へ/.test(r)) out[a] = EH + ' '; else if (/^[うお]/.test(r)) out[a] = CUT + out[a];
    } else if ('kt'.includes(kinds[i]) && !spaced && i && kinds[i - 1] === 'h' && !/^[おごう]$|もう$/.test(runs[i - 1])) out[a] = ' ' + out[a];
  });
  return out.join('');
}
// 조사로 쓰인 は와 へ를 표시한다.
export function particles(w) {
  if (!w.includes(WA)) w = w.length > 1 ? w.replace(/(?<!は)は$/, WA) : w;
  w = w.replace(/^(わたし|ぼく|おれ|あなた|きょう|あした|なまえ|これ|それ|ここ|こんにち|こんばん)は/, '$1' + WA).replace(/^では(?!な$)/, 'で' + WA).replace(/(.)では(?=な)/, '$1で' + WA).replace(/^おもう/, 'おも' + CUT + 'う');
  return w.length > 2 ? w.replace(/へ$/, EH) : w;
}
function kanaWord(w) {
  w = particles(w); let out = '';
  for (const c of w) {
    const p = split(out.at(-1) || '');
    if (c === WA) out += '와'; else if (c === EH) out += '에'; else if (c === CUT) out += CUT; else if (c === 'ー') continue;
    else if (c === 'っ') out = addJong(out, 'ㅅ') ?? out; else if (c === 'ん') out = addJong(out, 'ㄴ') ?? out + '응';
    else if (SMALL[c] && p && !p[2] && p[1] !== 'ㅏ') { let [k, v] = p, n = SMALL[c]; if (v === 'ㅜ' && k === 'ㅎ') k = 'ㅍ'; if (k === 'ㅇ' && v === 'ㅜ') n = { ㅣ: 'ㅟ', ㅔ: 'ㅞ', ㅗ: 'ㅝ' }[n] || n; if (n === 'ㅔ' && k === 'ㅅ') n = 'ㅖ'; out = out.slice(0, -1) + block(k, n); }
    else if (c === 'う' && p && !p[2] && ['ㅗ', 'ㅛ', 'ㅜ', 'ㅠ'].includes(p[1])) continue; // 긴소리
    else if (c === 'お' && p && !p[2] && ['ㅗ', 'ㅛ'].includes(p[1])) continue;
    else out += KANA[c] ?? c;
  }
  return out.replaceAll(CUT, '').replace('겐키', '겡키');
}
const JA1 = ['ゼロ', 'いち', 'に', 'さん', 'よん', 'ご', 'ろく', 'なな', 'はち', 'きゅう', 'じゅう'], jaNum = n => n <= 10 ? JA1[n] : (n < 20 ? '' : JA1[Math.floor(n / 10)]) + 'じゅう' + (n % 10 ? JA1[n % 10] : '');
// 한자를 가나로 바꾼 글. 읽을 수 없는 한자가 있으면 빈 글자.
export function kanaText(text, kana) {
  let r = kana ? readKana(text, kana) : null; if (!r) { if (KANJI.test(text)) return ''; r = readKana(text, text) || text.normalize('NFKC'); }
  return hira(numbers(r, jaNum));
}
const sayJa = (text, kana) => kanaText(text, kana).replace(/[ぁ-ゖー\u0001-\u0003]+/g, kanaWord);

/* ---------- 중국어 ---------- */
const ZH_I = { zh: 'ㅈ', ch: 'ㅊ', sh: 'ㅅ', b: 'ㅃ', p: 'ㅍ', m: 'ㅁ', f: 'ㅍ', d: 'ㄷ', t: 'ㅌ', n: 'ㄴ', l: 'ㄹ', g: 'ㄱ', k: 'ㅋ', h: 'ㅎ', j: 'ㅈ', q: 'ㅊ', x: 'ㅅ', r: 'ㄹ', z: 'ㅉ', c: 'ㅊ', s: 'ㅆ' };
// 운모: 첫 글자의 중성, 받침, 뒤에 붙는 글자
const ZH_F = { a: 'ㅏ', o: 'ㅗ', e: 'ㅓ', ai: 'ㅏ,,이', ei: 'ㅔ,,이', ao: 'ㅏ,,오', ou: 'ㅓ,,우', an: 'ㅏ,ㄴ', en: 'ㅓ,ㄴ', ang: 'ㅏ,ㅇ', eng: 'ㅓ,ㅇ', ong: 'ㅜ,ㅇ', i: 'ㅣ', ia: 'ㅑ', ie: 'ㅣ,,에', iao: 'ㅑ,,오', iu: 'ㅣ,,우', ian: 'ㅖ,ㄴ', iang: 'ㅑ,ㅇ', in: 'ㅣ,ㄴ', ing: 'ㅣ,ㅇ', iong: 'ㅠ,ㅇ', u: 'ㅜ', ua: 'ㅘ', uo: 'ㅝ', uai: 'ㅘ,,이', ui: 'ㅜ,,이', uan: 'ㅘ,ㄴ', un: 'ㅜ,ㄴ', uang: 'ㅘ,ㅇ', v: 'ㅟ', ve: 'ㅞ', van: 'ㅟ,,안', vn: 'ㅟ,ㄴ' };
const ZH_0 = { a: '아', o: '오', e: '어', ai: '아이', ei: '에이', ao: '아오', ou: '어우', an: '안', en: '언', ang: '앙', er: '얼', yi: '이', ya: '야', yao: '야오', ye: '예', you: '요우', yan: '옌', yang: '양', yin: '인', ying: '잉', yong: '용', yo: '요', yu: '위', yue: '웨', yuan: '위안', yun: '윈', wu: '우', wa: '와', wo: '워', wai: '와이', wei: '웨이', wan: '완', wen: '원', wang: '왕', weng: '웡', shuo: '슈어', xie: '씨에', ng: '응', n: '은', m: '음', hm: '흠' };
export function zhSyllable(p) {
  if (ZH_0[p]) return ZH_0[p];
  const m = p.match(/^(zh|ch|sh|[bpmfdtnlgkhjqxrzcs])(.+)$/); if (!m) return ''; let [, i, f] = m, c = ZH_I[i];
  if (/^(zh|ch|sh|r|z|c|s)$/.test(i) && f === 'i') return block(c, 'ㅡ');
  if ('jqx'.includes(i)) f = f.replace(/^u/, 'v'); f = f.replace(/^ü/, 'v').replace(/^ue$/, 've');
  if (i === 'b' && f[0] === 'i') c = 'ㅂ';
  if (!ZH_F[f]) return ''; const [v, z = '', tail = ''] = ZH_F[f].split(','); return block(c, v, z) + tail;
}
const ZH1 = [...'零一二三四五六七八九十']; export const zhNum = n => n <= 10 ? ZH1[n] : (n < 20 ? '' : ZH1[Math.floor(n / 10)]) + '十' + (n % 10 ? ZH1[n % 10] : '');
const seg = new Intl.Segmenter('zh', { granularity: 'word' });
function sayZh(text) {
  const t = numbers(text.normalize('NFKC'), zhNum), cuts = new Set([...seg.segment(t)].map(s => s.index)); let out = '', at = 0, bad = false, prev = '';
  for (const x of pinyin(t, { toneType: 'none', type: 'all' })) {
    if (x.isZh) { const s = x.origin === '吧' ? '바' : zhSyllable(x.pinyin.replace(/\s/g, '')); if (!s) bad = true;
      const p = split(out.at(-1) || ''), tail = /^[啊呀的了哦啦嘛们]$/.test(x.origin), alone = /^[吗呢吧]$/.test(x.origin) || /[你我他她们很再太]/.test(prev) && prev + x.origin !== '你好';
      if ((cuts.has(at) || alone) && p && !tail) out += ' '; else if (x.origin === '了' && p?.[1] === 'ㅡ' && !p[2]) out = addJong(out, 'ㄹ');
      out += s;
    } else out += x.origin; at += x.origin.length; prev = x.origin;
  }
  return bad ? '' : out.replace(/,(?=[^\s\d])/g, ', ');
}

/* ---------- 바깥에서 쓰는 것 ---------- */
const sayTl = t => sayId(t.replace(/\bmga\b/gi, 'manga').replace(/\bng\b/gi, 'nang')); // 필리핀어와 말레이어는 글자대로 읽어 인도네시아어 규칙으로 어림한다
const F = { id: sayId, ms: sayId, tl: sayTl, es: sayEs, ru: sayRu, ja: sayJa, zh: sayZh };
export const RULED = Object.keys(F);
export const needsKana = t => KANJI.test(t);
// 외국어로는 멀쩡해도 한글로 적으면 비속어가 되는 소리를 비슷한 된소리로 바꾼다(예: 炸鸡 치킨).
export const soften = s => s.replace(/자(\s?)지/g, '짜$1지').replace(/보(\s?)지/g, '뽀$1지').replace(/([시씨])(\s?)발/g, '$1$2빨').replace(/병(\s?)신/g, '삥$1신').replace(/좆/g, '좃');
// 규칙으로 읽을 수 없으면 빈 글자를 돌려준다(예: 읽기가 없는 일본어 한자).
export function say(lang, text, kana = '') { const f = F[lang]; if (!f || !text?.trim()) return ''; const s = soften(tidy(f(String(text).slice(0, 300), String(kana || '').slice(0, 600)) || '')); return /[가-힣]/.test(s) ? s : ''; }


/* ---------- 모델이 적은 발음 검사 ---------- */
// 작은 모델은 발음 자리에 한국어 뜻을 적곤 한다. 원문과 한글의 자음 차례를 견줘 소리를 적은 것인지 본다. 비슷한 소리는 한 무리로 친다.
const GROUP = { p: 'ㅂㅃㅍ', t: 'ㄷㄸㅌ', k: 'ㄱㄲㅋ', s: 'ㅅㅆㅈㅉㅊ', l: 'ㄹ', m: 'ㅁ', n: 'ㄴ' }, OF = Object.fromEntries(Object.entries(GROUP).flatMap(([g, cs]) => [...cs].map(c => [c, g])));
const AR = { p: 'بف', t: 'تطدضذظ', k: 'كقغخ', s: 'جسصشزث', l: 'لر', m: 'م', n: 'نًٌٍ' }, AR_OF = Object.fromEntries(Object.entries(AR).flatMap(([g, cs]) => [...cs].map(c => [c, g])));
const EN = { b: 'p', p: 'p', f: 'p', v: 'p', t: 't', d: 't', k: 'k', g: 'k', c: 'k', q: 'k', s: 's', z: 's', j: 's', l: 'l', r: 'l', m: 'm', n: 'n' };
const once = s => s.replace(/(.)\1+/g, '$1');
const heard = t => once([...t].map(ch => { const p = split(ch); return p ? (OF[p[0]] || '') + (p[2] === 'ㅇ' ? 'n' : 'ㅅㅆㅈㅊ'.includes(p[2] || '-') ? 't' : OF[p[2]] || '') : ''; }).join(''));
const enWord = w => [...w.replace(/^kn/, 'n').replace(/^wr/, 'r').replace(/gh/g, '').replace(/tion/g, 'sn').replace(/ph/g, 'f').replace(/t?ch|sh|dge/g, 's').replace(/ck/g, 'k').replace(/c(?=[eiy])/g, 's').replace(/x/g, 'ks').replace(/alk/g, 'ak').replace(/oul/g, 'u').replace(/ng(?=$|s$)/g, 'n').replace(/mb$/, 'm').replace(/(?<=..)e$/, '').replace(/r(?![aeiouy])/g, '')].map(c => EN[c] || '').join('');
const written = { en: t => once((t.toLowerCase().replace(/['’]/g, '').match(/[a-z]+/g) || []).map(enWord).join('')), ar: t => once([...t.normalize('NFC').replace(/(^|[^\u0621-\u064a])ال(?=[تثدذرزسشصضطظن])/g, '$1')].map(c => AR_OF[c] || '').join('')), ja: t => heard((t.match(/[ぁ-ゖァ-ヺー]+/g) || []).map(x => sayJa(x)).join('')) };
export function common(a, b) { let row = Array(b.length + 1).fill(0); for (const x of a) { const next = [0]; for (let j = 0; j < b.length; j++) next.push(x === b[j] ? row[j] + 1 : Math.max(row[j + 1], next[j])); row = next; } return row[b.length]; }
const pairs = s => { const a = s.replace(/[^가-힣]/g, ''); return new Set([...a].slice(1).map((c, i) => a[i] + c)); };
export function sounds(lang, text, spoken, ko) {
  if (!/[가-힣]/.test(spoken) || /[^\P{L}가-힣]|[{}[\]<>]/u.test(spoken)) return false; // 한글이 아닌 글자나 JSON 조각이 섞임
  const a = written[lang]?.(text) || '', b = heard(spoken), n = common(a, b), part = lang === 'ja' && KANJI.test(text); // part: 한자의 소리는 몰라 가나 부분만 견준다
  const x = pairs(spoken), y = pairs(ko), like = spoken === ko || x.size > 0 && [...x].filter(p => y.has(p)).length * 2 >= (x.size + y.size) * .5;
  if (like) return a.length > 0 && !part && 2 * n >= (a.length + b.length) * .9; // 뜻과 비슷한 글이면 'Chicken! 치킨!'처럼 소리까지 거의 같아야 한다
  return a.length < 3 || (part ? n >= a.length * .8 : 2 * n >= (a.length + b.length) * .7);
}
