import { say } from './say.mjs';
export const DEMO_PROFILE = { name: 'SampleLive', about: '음식, 기술, 일상을 나누는 한국 사람', today: '치킨 먹으면서 수다', likes: '치킨, 게임', tone: '다정하고 장난기 있게, 짧게', faq: '어디 살아요? → 한국에 살아요', avoid: '집 주소, 나이, 정치 이야기' };
const S = [
  ['tiktok', 'rizky_jkt', 'Bang, lagi makan apa?'], ['twitch', 'mike_nyc', 'where are you from bro?'], ['youtube', 'Анна', 'Привет из Москвы! Как дела?'], ['chzzk', '새벽감자', '안녕하세요 오늘 처음 왔어요'],
  ['tiktok', 'fahad_ksa', 'مرحبا من السعودية'], ['youtube', '小林', '你好，你在吃什么？'], ['youtube', 'さくら', 'こんにちは！初めて見ました'], ['tiktok', 'putri.ayu', 'Love from Jakarta', '50 coins'], ['twitch', 'lena_v', 'This looks so good'], ['tiktok', 'dimas88', 'Bang, lagi makan apa?']
];
const G = [['chzzk', '치즈왕', '화이팅입니다!', '1,000 치즈'], ['youtube', 'Maria L', 'This looks so good', '$5.00'], ['twitch', 'mike_nyc', 'This looks so good', '300 bits'], ['tiktok', 'putri.ayu', 'Love from Jakarta', '50 coins', '', 4], ['twitch', 'lena_v', '', '', 'new_follower'], ['youtube', 'Анна', '', '', 'new_subscriber']];
export function startDemo(ingest) { // 다섯째 칸은 구독·팔로우, 여섯째 칸은 이어서 보내는 횟수
  let i = 0, g = 0; const put = ([type, chatname, chatmessage, hasDonation = '', event = '', n = 1]) => { ingest({ type, chatname, chatmessage, hasDonation, event }); if (n > 1) setTimeout(() => put([type, chatname, chatmessage, hasDonation, event, n - 1]), 700); };
  S.forEach((x, k) => setTimeout(() => put(x), 50 * k)); setInterval(() => ++i % 4 ? put(S[i % S.length]) : put(G[g++ % G.length]), 4500);
}
export function seedHistory(db) { // 통계 화면을 미리 보기 위한 예시. 실제 DB에는 절대 넣지 않는다.
  let s = 7; const R = () => (s = s * 16807 % 2147483647) / 2147483647, P = ['tiktok', 'tiktok', 'tiktok', 'youtube', 'youtube', 'twitch', 'chzzk'], LG = ['id', 'id', 'id', 'en', 'en', 'ru', 'ar', 'zh', 'ja', 'ko'], T = { id: ['Bang, lagi makan apa?', '형, 지금 뭐 먹어요?'], en: ['where are you from bro?', '형 어디 사람이에요?'], ru: ['Привет', '안녕하세요'], ar: ['مرحبا', '안녕하세요'], zh: ['你在吃什么？', '뭐 먹고 있어요?'], ja: ['こんにちは', '안녕하세요'], ko: ['오늘 재밌네요', '오늘 재밌네요'] }, U = { tiktok: 'coins', youtube: '$', twitch: 'bits', chzzk: '치즈' };
  for (let d = 6; d > 0; d--) { const t0 = Date.now() - d * 864e5; db.newBroadcast(t0); const n = 50 + Math.floor(R() * 60) + (6 - d) * 18, b = db.b;
    for (let i = 0; i < n; i++) { const u = Math.floor(R() ** 1.6 * 46), pl = P[u % P.length], la = pl === 'chzzk' ? 'ko' : LG[u % 9], [text, ko] = T[la], ts = t0 + Math.floor(R() * 75) * 60e3 + i, gift = R() < .06, m = { id: `demo-${d}-${i}`, ts, platform: pl, name: ({ id: 'putri', en: 'mike', ru: 'anna', ar: 'fahad', zh: 'xiaolin', ja: 'sakura', ko: '감자' })[la] + '_' + u, lang: la, kind: gift ? 'gift' : 'chat', text, ko, amount: gift ? String([1, 5, 10, 50][Math.floor(R() * 4)]) + ' ' + U[pl] : '' };
      db.b = b; const [num, unit] = gift ? [parseFloat(m.amount), U[pl]] : [null, '']; db.ins.run(m.id, b, ts, m.platform, m.name, m.lang, m.kind, text, ko, m.amount, num, unit, ''); db.translated(m); db.touch.run(Math.max(ts, t0 + 74 * 60e3), b); } 
    const ids = t => db.all("SELECT id FROM messages WHERE b=? AND kind='chat' AND topic=? ORDER BY ts", b, t).map(x => x.id), asked = { '맛있는 거 먹고 있어요. 먹을래요?': ids('eat'), '저는 한국에서 왔어요': ids('from') }; // 고른 답변을 실제 질문에 잇는다
    for (const k of ['맛있는 거 먹고 있어요. 먹을래요?', '저는 한국에서 왔어요', '선물 정말 고마워요!']) for (let j = 0; j < 2 + R() * 6; j++) db.run('INSERT INTO used(m,b,ts,lang,text,ko,source) VALUES(?,?,?,?,?,?,?)', asked[k]?.[j] || 'x', b, t0, 'en', 'x', k, 'ready'); }
}
const A = { 'Bang, lagi makan apa?': [['id', 'Ayam goreng! Mau?', '아얌 고렝! 마우?', '치킨이요! 먹을래요?'], ['id', 'Ayam Korea! Kamu makan apa?', '아얌 꼬레아! 까무 마깐 아빠?', '한국 치킨! 당신은 뭐 먹어요?'], ['id', 'Rahasia! Tapi enak banget!', '라하시아! 따삐 에낙 방엇!', '비밀! 근데 엄청 맛있어요']],
  '你最喜欢吃什么？': [['zh', '我最喜欢炸鸡！', '', '치킨을 제일 좋아해요!'], ['zh', '炸鸡！你呢？', '', '치킨이요! 당신은요?'], ['zh', '炸鸡是我的朋友！', '', '치킨은 내 친구예요!']],
  'Where do you live?': [['en', 'I live in Korea!', '아이 리브 인 코리아!', '한국에 살아요!'], ['en', 'In Korea! How about you?', '인 코리아! 하우 어바웃 유?', '한국이요! 당신은요?'], ['en', 'Near the fried chicken!', '니어 더 프라이드 치킨!', '치킨 옆에 살아요!']],
  'Сколько тебе лет?': [['ru', 'Это секрет!', '', '비밀이에요!'], ['ru', 'Секрет! А вам?', '', '비밀! 당신은요?'], ['ru', 'Спросите курицу!', '', '치킨한테 물어봐요!']],
  'متى البث القادم؟': [['ar', 'لا أعرف بعد!', '라 아으리프 바아드!', '아직 몰라요!'], ['ar', 'متى يناسبك؟', '마타 유나시북?', '언제가 편해요?'], ['ar', 'بعد الدجاج!', '바아다 앗다자즈!', '치킨 먹고 나서요!']],
  '韓国のおすすめは何ですか？': [['ja', 'チキンがおすすめ！', 'チキンが おすすめ！', '치킨을 추천해요!'], ['ja', 'チキン！食べたことある？', 'チキン！たべた こと ある？', '치킨! 먹어 본 적 있어요?'], ['ja', 'チキンとゲーム！', '', '치킨이랑 게임!']] };
// 셋째 칸은 한글 발음. 규칙으로 읽는 말은 비워 두고, 일본어 한자가 있으면 가나를 적는다.
// 뜻을 한국어로만 적어 두어서 내 언어가 한국어일 때만 쓴다. 다른 언어에서는 준비된 답변이 나온다.
export const demoAI = (m, mode, my = 'ko') => mode === 'native' && my === 'ko' ? (A[m.text] || []).map(([lang, text, s, ko]) => ({ mode, lang, text, say: say(lang, text, s) || s, ko, by: 'ai' })) : [];
