import test from 'node:test'; import assert from 'node:assert/strict';
import { say, sounds, readKana, needsKana, RULED } from '../server/say.mjs';
import { PHRASES, SITUATIONS, suggest, intentOf } from '../server/phrasebook.mjs';
import { clean } from '../server/ai.mjs';

// 사람이 적어 둔 발음과 규칙이 만든 발음을 비교한다. 중국어는 띄어쓰기 자리만 다를 수 있다.
const NAME = { id: '인도네시아어', es: '스페인어', ru: '러시아어', ja: '일본어', zh: '중국어' };
for (const lang of RULED.filter(l => NAME[l])) test(`${NAME[lang]}: 준비된 문장의 발음이 사람이 적은 것과 같다`, () => {
  const all = Object.values(PHRASES).map(p => p[lang]), flat = s => lang === 'zh' ? s.replace(/ /g, '') : s; assert.ok(all.length >= 5);
  for (const [text, hand, kana] of all) assert.equal(flat(say(lang, text, kana)), flat(hand), text);
});

// 준비된 문장에 없는 말
const MORE = {
  id: [['Ayam goreng! Mau?', '아얌 고렝! 마우?'], ['Selamat malam semuanya!', '설라맛 말람 서무아냐!'], ['Terima kasih, kak!', '떠리마 까시, 깍!'], ['Aku suka nasi goreng banget', '아꾸 수까 나시 고렝 방엇'], ['MAKASIHHHH!', '마까시!']],
  es: [['¡Buenas noches, amigos!', '부에나스 노체스, 아미고스!'], ['Me gusta el pollo frito', '메 구스따 엘 뽀요 프리또'], ['¿Cómo estás hoy?', '꼬모 에스따스 오이?'], ['Guerra y paz, señor', '게라 이 빠스, 쎄뇨르'], ['Estoy comiendo jamón', '에스또이 꼬미엔도 하몬']],
  ru: [['Я ем курицу!', '야 옘 꾸리추!'], ['Доброе утро!', '도브라예 우뜨라!'], ['До свидания!', '다 스비다니야!'], ['Сегодня хорошо', '쎄보드냐 하라쇼'], ['Что вы любите?', '슈또 븨 류비쩨?']],
  ja: [['チキンを食べてます！', '치킨오 타베테마스!', 'チキンを たべてます！'], ['今日は何を食べた？', '쿄와 나니오 타베타?', 'きょうは なにを たべた？'], ['ラーメン大好き！', '라멘 다이스키!', 'らーめん だいすき！'], ['東京へ行きたい', '토쿄에 이키타이', 'とうきょうへ いきたい'], ['こんばんは', '콘반와'], ['チキンとゲーム！', '치킨토 게무!']],
  zh: [['我在吃炸鸡！', '워 짜이 츠 짜지!'], ['晚上好！', '완상 하오!'], ['银行在哪里？', '인항 짜이 나리?'], ['女朋友', '뉘펑요우'], ['我不知道', '워 뿌즈다오']]
};
for (const [lang, a] of Object.entries(MORE)) test(`${NAME[lang]}: 처음 보는 문장도 규칙대로 읽는다`, () => { for (const [t, want, kana] of a) assert.equal(say(lang, t, kana), want, t); });

test('일본어 한자는 맞는 가나가 있을 때만 읽는다', () => {
  assert.ok(needsKana('寿司が好き')); assert.ok(!needsKana('すしがすき'));
  assert.equal(say('ja', '寿司が好き'), ''); assert.equal(say('ja', '寿司が好き', 'sushi ga suki'), ''); assert.equal(say('ja', '寿司が好き', '寿司がすき'), '');
  assert.equal(readKana('寿司が好き', 'らーめんを たべた'), null); assert.equal(say('ja', '寿司が好き', 'すしが すき'), '스시가 스키');
});
test('규칙이 없는 언어와 빈 글은 빈 글자', () => { assert.equal(say('en', 'Hello'), ''); assert.equal(say('ar', 'مرحبا'), ''); for (const l of RULED) { assert.equal(say(l, ''), ''); assert.equal(say(l, '!!! 😀'), ''); } });
test('한글로 적었을 때 비속어가 되는 소리는 바꿔 적는다', () => { for (const [l, t] of [['zh', '炸鸡'], ['zh', '我最喜欢炸鸡！'], ['ja', 'ぼじ'], ['ja', 'しばる'], ['ru', 'божий']]) assert.doesNotMatch(say(l, t), /자\s?지|보\s?지|[시씨]\s?발|병\s?신/, t); });
test('숫자는그 나라 말로 읽는다', () => { assert.equal(say('id', '3'), '띠가'); assert.equal(say('es', '2'), '도스'); assert.equal(say('zh', '3'), '싼'); });

test('상황은 20가지, 언어마다 답변 3개', () => {
  assert.equal(SITUATIONS.length, 20);
  const eg = { eat: 'lagi makan apa', from: 'where are you from', how: 'apa kabar', bye: 'bye', greet: 'halo', praise: 'keren', other: 'abc', back: "I'm back!", when: 'when is the next stream?', rude: 'you are stupid', private: 'how old are you?', love: 'marry me', lang: 'do you speak english?', visit: 'I want to go to Korea', music: 'sing a song please', cheer: 'semangat!', thanks: 'thank you', laugh: 'wkwkwk' };
  for (const k of SITUATIONS) {
    const m = lang => ({ kind: ['gift', 'follow'].includes(k) ? k : 'chat', lang, text: eg[k] || '', ko: '' }); assert.equal(intentOf(m('id')), k);
    for (const lang of ['en', 'id', 'ru', 'ar', 'zh', 'ja', 'es']) { const r = suggest(m(lang)); for (const mode of ['native', 'easy']) { const a = r.filter(x => x.mode === mode); assert.equal(a.length, 3, k + lang); assert.equal(new Set(a.map(x => x.text)).size, 3, k + lang); assert.ok(a.every(x => x.text && x.ko && /[가-힣]/.test(x.say)), k + lang); } }
  }
});
test('한국어 뜻과 여러 언어 원문으로 상황을 고른다', () => {
  for (const [text, ko, want] of [['', '방송 언제 해요?', 'when'], ['', '나 또 왔어요', 'back'], ['Сколько тебе лет?', '', 'private'], ['電話番号教えて', '', 'private'], ['你什么时候直播？', '', 'when'], ['Пока!', '', 'bye'], ['покажи еду', '', 'other'], ['tonto', '', 'rude'], ['唱首歌吧', '', 'music'], ['加油！', '', 'cheer'], ['Love from Jakarta', '자카르타에서 사랑을 보내요', 'praise'], ['', '언제 먹어요?', 'eat']]) assert.equal(intentOf({ kind: 'chat', text, ko }), want, text || ko);
  assert.equal(intentOf({ kind: 'chat', text: 'Halo!', ko: '안녕하세요', back: true }), 'back');
});
test('글 없는 팔로우와 구독 알림에도 감사 인사를 띄운다', () => { for (const kind of ['follow', 'member']) assert.equal(suggest({ kind, lang: 'none', text: '', ko: '' }).length, 3); assert.equal(suggest({ kind: 'chat', lang: 'none', text: '😀', ko: '😀' }).length, 0); });
test('준비된 문장은 금지어 검사에 걸리지 않는다', () => { for (const { ko, ...ls } of Object.values(PHRASES)) for (const [text, s] of Object.values(ls)) assert.ok(clean({}, text) && clean({}, s) && clean({}, ko), text); });

test('발음 자리에 뜻을 적은 답은 걸러내고, 사람이 적은 발음은 통과시킨다', () => {
  for (const [k, p] of Object.entries(PHRASES)) for (const l of ['en', 'ar', 'ja']) { const [text, hand] = p[l]; assert.ok(sounds(l, text, hand, p.ko), `${k} ${l} ${hand}`); assert.ok(!sounds(l, text, p.ko, p.ko), `${k} ${l} ${p.ko}`); }
  // 실제 모델(gemma3:4b)이 내놓은 답
  for (const [l, text, s, ko, want] of [['en', 'I live in Korea!', '한국에 살아요.', '한국에 살아요.', false], ['en', "Let's chat while eating chicken!", '치킨 먹으면서 얘기해요.', '치킨 먹으면서 얘기해요.', false], ['en', 'Where do you live? I live in Korea.', '웨어 두 유 리브? 아이 리브 인 코리아.', '어디 살아요?', true], ['en', "I'm sorry, I never say bad words.", '아이msorry, 아이 네버 세이 바드 워즈.', '미안해요', false], ['en', 'Chicken!', '치킨!', '치킨!', true], ['ar', 'هل نواصل الحديث مع تناول الدجاج؟', '치킨 먹고 얘기 더 할까요?', '치킨 먹고 얘기 더 할까요?', false], ['ja', 'おいしいチキンを食べてるのに、話が面白いね！', '맛있는 치킨 먹으면서 이야기가 재밌네!', '음, 치킨 먹으면서 얘기하는 거 너무 재밌죠?', false]]) assert.equal(sounds(l, text, s, ko), want, s);
});
