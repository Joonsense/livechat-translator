// 사람이 미리 적어 둔 답변. 원문|한글 발음|가나 읽기(일본어 한자가 있을 때만). 발음은 근사치다. 말 순서: en, id, ru, ar, zh, ja, es
import { HEARD } from './lang.mjs'; import { NEAR } from './near.mjs'; import { say } from './say.mjs'; import { roman } from './roman.mjs'; import { HOME, MY, placeName } from './mylang.mjs'; import { countryName } from '../public/js/country.js';
import { MORE_LANGS, MORE, AR_ROMAN, PLACE, PLACE_KANA, KANA_NAME, HANGUL_NAME, HANGUL_PLACE } from './meanings.mjs'; import { ALSO, KOREA, TRIP, whole } from './intents.mjs';
const L = ['en', 'id', 'ru', 'ar', 'zh', 'ja', 'es'];
const R = {
  greet: ['안녕하세요! 와줘서 고마워요', "Hi! Thanks for coming!|하이! 땡스 포 커밍!", 'Halo! Makasih sudah datang!|할로! 마까시 수다 다땅!', 'Привет! Спасибо, что пришли!|쁘리벳! 스빠씨바, 슈또 쁘리슐리!', 'أهلاً! شكراً لحضورك|아흘란! 슈크란 리후두릭!', '你好！谢谢你来！|니하오! 씨에씨에 니 라이!', 'こんにちは！来てくれてありがとう！|콘니치와! 키테쿠레테 아리가토!|こんにちは！きてくれて ありがとう！', '¡Hola! ¡Gracias por venir!|올라! 그라시아스 뽀르 베니르!'],
  from: ['저는 한국에서 왔어요', "I'm from Korea!|아임 프롬 코리아!", 'Aku dari Korea!|아꾸 다리 꼬레아!', 'Я из Кореи!|야 이스 까레이!', 'أنا من كوريا|아나 민 쿠리야!', '我来自韩国！|워 라이쯔 한궈!', '韓国から来ました！|칸코쿠카라 키마시타!|かんこくから きました！', '¡Soy de Corea!|쏘이 데 꼬레아!'],
  askfrom: ['어디에서 보고 있어요?', 'Where are you watching from?|웨어 아 유 워칭 프롬?', 'Kamu nonton dari mana?|까무 논똔 다리 마나?', 'Откуда вы смотрите?|앗꾸다 븨 스모뜨리쩨?', 'من أين تشاهدني؟|민 아이나 투샤히두니?', '你在哪里看？|니 짜이 나리 칸?', 'どこから見てますか？|도코카라 미테마스카?|どこから みてますか？', '¿Desde dónde me ves?|데스데 돈데 메 베스?'],
  eat: ['맛있는 거 먹고 있어요. 먹을래요?', "Something yummy! Want some?|썸띵 여미! 원 썸?", 'Lagi makan yang enak! Mau?|라기 마깐 양 에낙! 마우?', 'Ем вкусняшку! Хотите?|옘 프꾸스냐슈꾸! 하찌쩨?', 'آكل شيئاً لذيذاً|아쿨루 샤이안 라디단!', '在吃好吃的！你要吗？|짜이 츠 하오츠더! 니 야오 마?', 'おいしいもの食べてます！食べる？|오이시이 모노 타베테마스! 타베루?|おいしい もの たべてます！たべる？', '¡Algo muy rico! ¿Quieres?|알고 무이 리꼬! 끼에레스?'],
  askeat: ['당신은 밥 먹었어요?', 'Did you eat?|디쥬 잇?', 'Kamu sudah makan?|까무 수다 마깐?', 'А вы поели?|아 븨 빠옐리?', 'هل أكلت؟|할 아칼타?', '你吃了吗？|니 츨러 마?', 'ご飯食べましたか？|고한 타베마시타카?|ごはん たべましたか？', '¿Ya comiste?|야 꼬미스떼?'],
  how: ['아주 좋아요! 당신은요?', "I'm great! And you?|아임 그레잇! 앤 유?", 'Baik banget! Kamu?|바익 방엇! 까무?', 'Отлично! А у вас?|아뜰리츠나! 아 우 바스?', 'بخير! وأنت؟|비카이르! 와 안타?', '我很好！你呢？|워 헌 하오! 니 너?', '元気です！あなたは？|겡키데스! 아나타와?|げんきです！あなたは？', '¡Muy bien! ¿Y tú?|무이 비엔! 이 뚜?'],
  gift: ['선물 정말 고마워요!', 'Thank you so much for the gift!|땡큐 쏘 머치 포 더 기프트!', 'Makasih banyak hadiahnya!|마까시 바냑 하디아냐!', 'Большое спасибо за подарок!|발쇼예 스빠씨바 자 빠다락!', 'شكراً جزيلاً على الهدية|슈크란 자질란 알랄 하디야!', '非常感谢你的礼物！|페이창 간씨에 니더 리우!', 'プレゼント、本当にありがとう！|푸레젠토, 혼토니 아리가토!|プレゼント、ほんとうに ありがとう！', '¡Muchas gracias por el regalo!|무차스 그라시아스 뽀르 엘 레갈로!'],
  best: ['당신이 최고예요!', "You're the best!|유어 더 베스트!", 'Kamu yang terbaik!|까무 양 떠르바익!', 'Вы лучшие!|븨 루츠쉬예!', 'أنت الأفضل|안타 알 아프달!', '你最棒！|니 쭈이 빵!', '最高です！|사이코데스!|さいこうです！', '¡Eres lo máximo!|에레스 로 막시모!'],
  thanks: ['고마워요!', 'Thank you!|땡큐!', 'Makasih!|마까시!', 'Спасибо!|스빠씨바!', 'شكراً|슈크란!', '谢谢！|씨에씨에!', 'ありがとう！|아리가토!', '¡Gracias!|그라시아스!'],
  again: ['또 놀러 와요!', 'Come back anytime!|컴 백 애니타임!', 'Datang lagi ya!|다땅 라기 야!', 'Приходите ещё!|쁘리하지쩨 이쑈!', 'تعال مرة أخرى|타알 마라 우크라!', '下次再来！|샤츠 짜이 라이!', 'また来てね！|마타 키테네!|また きてね！', '¡Vuelve pronto!|부엘베 쁘론또!'],
  slow: ['미안해요, 천천히 다시 말해줄래요?', 'Sorry, one more time, please?|쏘리, 원 모어 타임, 플리즈?', 'Maaf, bisa ulangi?|마앞, 비사 울랑이?', 'Извините, ещё раз?|이즈비니쩨, 이쑈 라스?', 'عفواً، مرة أخرى؟|아프완, 마라 우크라?', '不好意思，再说一遍？|뿌하오이쓰, 짜이 슈어 이볜?', 'すみません、もう一度？|스미마센, 모이치도?|すみません、もういちど？', 'Perdón, ¿otra vez?|뻬르돈, 오뜨라 베스?'],
  back: ['또 와줘서 반가워요!', 'Welcome back! Good to see you!|웰컴 백! 굿 투 씨 유!', 'Senang kamu datang lagi!|서낭 까무 다땅 라기!', 'Здорово, что вы снова здесь!|즈도라바, 슈또 븨 스노바 즈제시!', 'أهلاً بعودتك!|아흘란 비아우다틱!', '欢迎回来！|환잉 후이라이!', 'また来てくれてうれしい！|마타 키테쿠레테 우레시이!|また きてくれて うれしい！', '¡Qué bueno verte otra vez!|께 부에노 베르떼 오뜨라 베스!'],
  follow: ['팔로우 고마워요!', 'Thanks for the follow!|땡스 포 더 팔로우!', 'Makasih sudah follow!|마까시 수다 팔로우!', 'Спасибо за подписку!|스빠씨바 자 빳삐스꾸!', 'شكراً على المتابعة!|슈크란 알랄 무타바아!', '谢谢你的关注！|씨에씨에 니더 관주!', 'フォローありがとう！|포로 아리가토!|ふぉろー ありがとう！', '¡Gracias por seguirme!|그라시아스 뽀르 쎄기르메!'],
  askwhen: ['몇 시가 보기 편해요?', 'What time is good for you?|왓 타임 이즈 굿 포 유?', 'Kamu bisa jam berapa?|까무 비사 잠 버라빠?', 'Когда вам удобно?|까그다 밤 우도브나?', 'متى يناسبك؟|마타 유나시북?', '你几点方便？|니 지뎬 팡볜?', '何時がいいですか？|난지가 이이데스카?|なんじが いいですか？', '¿Qué hora te va bien?|께 오라 떼 바 비엔?'],
  followme: ['팔로우하고 또 봐요!', 'Follow me and see you soon!|팔로우 미 앤 씨 유 순!', 'Follow ya, sampai ketemu lagi!|팔로우 야, 삼빠이 꺼떠무 라기!', 'Подпишитесь, до встречи!|빳삐쉬쩨시, 다 프스뜨레치!', 'تابعني ونلتقي قريباً!|타비으니 와 날타키 카리반!', '关注我，下次见！|관주 워, 샤츠 젠!', 'フォローして、また会おうね！|포로시테, 마타 아오네!|ふぉろーして、また あおうね！', '¡Sígueme y nos vemos pronto!|씨게메 이 노스 베모스 쁘론또!'],
  happy: ['덕분에 기분이 좋아요!', 'Aw, you made my day!|오, 유 메이드 마이 데이!', 'Kamu bikin aku senang!|까무 비낀 아꾸 서낭!', 'Мне очень приятно!|므네 오첸 쁘리야뜨나!', 'أسعدت يومي!|아스아드타 야우미!', '你让我好开心！|니 랑 워 하오 카이신!', 'うれしくて元気が出ます！|우레시쿠테 겡키가 데마스!|うれしくて げんきが でます！', '¡Me alegraste el día!|메 알레그라스떼 엘 디아!'],
  polite: ['우리 예쁜 말만 해요!', "Let's keep it nice, okay?|렛츠 킵 잇 나이스, 오케이?", 'Yuk, kita sopan ya!|육, 끼따 소빤 야!', 'Давайте по-доброму!|다바이쩨 빠 도브라무!', 'لنتحدث بلطف!|리나타핫다스 빌루트프!', '我们说好听的吧！|워먼 슈어 하오팅더 바!', 'やさしい言葉でお願いね！|야사시이 코토바데 오네가이네!|やさしい ことばで おねがいね！', '¡Con buena onda, por favor!|꼰 부에나 온다, 뽀르 파보르!'],
  calm: ['괜찮아요, 즐겁게 놀아요!', "It's okay, let's have fun!|잇츠 오케이, 렛츠 해브 펀!", 'Santai aja, kita seru-seruan!|산따이 아자, 끼따 서루 서루안!', 'Ничего, давайте веселиться!|니체보, 다바이쩨 베쎌리차!', 'لا بأس، لنستمتع!|라 바으스, 리나스탐티으!', '没关系，开心玩吧！|메이관시, 카이신 완 바!', '大丈夫、楽しくいこう！|다이조부, 타노시쿠 이코!|だいじょうぶ、たのしく いこう！', 'No pasa nada, ¡a divertirnos!|노 빠사 나다, 아 디베르띠르노스!'],
  secret: ['그건 비밀이에요, 미안해요!', "Sorry, that's a secret!|쏘리, 댓츠 어 시크릿!", 'Maaf, itu rahasia!|마앞, 이뚜 라하시아!', 'Извините, это секрет!|이즈비니쩨, 에따 쎄끄렛!', 'عذراً، هذا سر!|우드란, 하다 씨르!', '不好意思，这是秘密！|뿌하오이쓰, 저스 미미!', 'ごめんね、それは秘密！|고멘네, 소레와 히미츠!|ごめんね、それは ひみつ！', 'Perdón, ¡es un secreto!|뻬르돈, 에스 운 쎄끄레또!'],
  change: ['우리 다른 이야기 해요!', "Let's talk about something else!|렛츠 토크 어바웃 썸띵 엘스!", 'Kita ngobrol yang lain, yuk!|끼따 오브롤 양 라인, 육!', 'Давайте о другом!|다바이쩨 아 드루곰!', 'لنتحدث عن شيء آخر!|리나타핫다스 안 샤이 아카르!', '我们聊别的吧！|워먼 랴오 비에더 바!', '別の話をしよう！|베츠노 하나시오 시요!|べつの はなしを しよう！', '¡Hablemos de otra cosa!|아블레모스 데 오뜨라 꼬사!'],
  sweet: ['다정한 말 고마워요!', "That's so sweet, thank you!|댓츠 쏘 스윗, 땡큐!", 'Kamu manis banget, makasih!|까무 마니스 방엇, 마까시!', 'Как мило, спасибо!|깍 밀라, 스빠씨바!', 'كلامك جميل، شكراً!|칼라묵 자밀, 슈크란!', '你真贴心，谢谢！|니 전 티에신, 씨에씨에!', 'やさしいね、ありがとう！|야사시이네, 아리가토!', '¡Qué lindo, gracias!|께 린도, 그라시아스!'],
  little: ['조금만 할 줄 알아요!', 'Just a little bit!|저스트 어 리틀 빗!', 'Cuma bisa sedikit!|쭈마 비사 서디낏!', 'Только чуть-чуть!|똘까 추찌 추찌!', 'قليلاً فقط!|칼릴란 파캇!', '只会一点点！|즈 후이 이뎬뎬!', '少しだけ！|스코시다케!|すこしだけ！', '¡Solo un poquito!|쏠로 운 뽀끼또!'],
  teach: ['한마디 가르쳐 줄래요?', 'Can you teach me a word?|캔 유 티치 미 어 워드?', 'Ajari aku satu kata, dong!|아자리 아꾸 사뚜 까따, 동!', 'Научите меня одному слову!|나우치쩨 메냐 아드나무 슬로부!', 'علمني كلمة!|알림니 칼리마!', '教我一句吧！|자오 워 이쥐 바!', '一言教えて！|히토코토 오시에테!|ひとこと おしえて！', '¿Me enseñas una palabra?|메 엔세냐스 우나 빨라브라?'],
  visit: ['한국에 꼭 놀러 와요!', 'You should visit Korea!|유 슈드 비짓 코리아!', 'Ayo main ke Korea!|아요 마인 꺼 꼬레아!', 'Приезжайте в Корею!|쁘리예즈자이쩨 프 까레유!', 'زوروا كوريا!|주루 쿠리야!', '一定要来韩国玩！|이딩 야오 라이 한궈 완!', '韓国に遊びに来てね！|칸코쿠니 아소비니 키테네!|かんこくに あそびに きてね！', '¡Ven a visitar Corea!|벤 아 비시따르 꼬레아!'],
  askkorea: ['한국에서 뭐 보고 싶어요?', 'What do you want to see in Korea?|왓 두 유 원트 투 씨 인 코리아?', 'Mau lihat apa di Korea?|마우 리핫 아빠 디 꼬레아?', 'Что хотите увидеть в Корее?|슈또 하찌쩨 우비제찌 프 까레예?', 'ماذا تريد أن ترى في كوريا؟|마다 투리드 안 타라 피 쿠리야?', '你想在韩国看什么？|니 샹 짜이 한궈 칸 선머?', '韓国で何が見たい？|칸코쿠데 나니가 미타이?|かんこくで なにが みたい？', '¿Qué quieres ver en Corea?|께 끼에레스 베르 엔 꼬레아?'],
  cheer: ['응원 고마워요, 힘낼게요!', "Thanks! I'll do my best!|땡스! 아일 두 마이 베스트!", 'Makasih! Aku tambah semangat!|마까시! 아꾸 땀바 서망앗!', 'Спасибо! Буду стараться!|스빠씨바! 부두 스따라차!', 'شكراً! سأبذل جهدي!|슈크란! 사압둘 주흐디!', '谢谢！我会加油的！|씨에씨에! 워 후이 자요우더!', 'ありがとう！がんばります！|아리가토! 간바리마스!', '¡Gracias! ¡Daré lo mejor!|그라시아스! 다레 로 메호르!'],
  laugh: ['하하, 너무 웃겨요!', "Haha, that's so funny!|하하, 댓츠 쏘 퍼니!", 'Haha, lucu banget!|하하, 루쭈 방엇!', 'Хаха, очень смешно!|하하, 오첸 스메슈노!', 'ههه، مضحك جداً!|하하하, 무드힉 짓단!', '哈哈，太好笑了！|하하, 타이 하오샤오러!', 'あはは、おもしろい！|아하하, 오모시로이!', 'Jaja, ¡qué gracioso!|하하, 께 그라시오소!'],
  askmusic: ['무슨 노래 좋아해요?', 'What music do you like?|왓 뮤직 두 유 라이크?', 'Kamu suka lagu apa?|까무 수까 라구 아빠?', 'Какую музыку вы любите?|까꾸유 무즤꾸 븨 류비쩨?', 'ما الأغنية التي تحبها؟|말 우그니야 알라티 투힙부하?', '你喜欢什么歌？|니 시환 선머 거?', 'どんな歌が好き？|돈나 우타가 스키?|どんな うたが すき？', '¿Qué música te gusta?|께 무시까 떼 구스따?'],
  welcome: ['천만에요!', "You're welcome!|유어 웰컴!", 'Sama-sama!|사마 사마!', 'Пожалуйста!|빠잘루이스따!', 'عفواً!|아프완!', '不客气！|뿌커치!', 'どういたしまして！|도이타시마시테!', '¡De nada!|데 나다!']
};
export const PHRASES = Object.fromEntries(Object.entries(R).map(([k, [ko, ...v]]) => [k, { ko, ...Object.fromEntries(v.map((s, i) => [L[i], s.split('|')])) }]));
// 위에서부터 먼저 맞는 상황을 쓴다. 조심해서 답할 것(무례한 말, 개인정보)이 먼저다.
const RULES = [
  ['rude', /바보|멍청|못생|꺼져|닥쳐|씨발|병신|개새끼|stupid|idiot|\bugly\b|shut up|fuck (you|off)|bodoh|goblok|tolol|jelek|дурак|тупой|урод|заткнись|غبي|قبيح|اخرس|笨蛋|傻|丑|闭嘴|バカ|ばか|馬鹿|ブス|死ね|\b(feo|fea|tont[oa])\b|est[uú]pid|c[aá]llate/iu],
  ['private', /주소|전화번호|연락처|카톡|몇 살|나이가|본명|연봉|\baddress\b|phone number|whats ?app|how old are you|real name|where do you live|berapa umur|umur( ?mu| kamu| berapa)|alamat|nomor (hp|wa|telepon)|сколько (тебе|вам) лет|номер телефона|адрес|كم عمرك|رقم (هاتف|جوال)|عنوانك|几岁|多大了|电话|住址|地址|微信|何歳|いくつですか|住所|電話番号|本名|cu[aá]ntos a[nñ]os|n[uú]mero de tel|tu direcci[oó]n/iu],
  ['love', /결혼|사귀|여자 ?친구|남자 ?친구|marry me|boyfriend|girlfriend|\bnikah|\bpacar|замуж|женись|تتزوج|结婚|男朋友|女朋友|結婚|彼女|彼氏|\bnovi[oa]\b|c[aá]sate/iu],
  ['when', /언제[^?]*(방송|라이브|스트리밍|켜)|방송[^?]*(언제|몇 시)|몇 시[^?]*(방송|라이브|켜)|(when|what time)[^?]*(\blive\b|stream)|(kapan|jam berapa)[^?]*(live|stream|siaran)|когда[^?]*(стрим|эфир)|متى[^؟]*(بث|لايف)|(什么时候|几点)[^？]*播|(いつ|何時)[^？]*(配信|ライブ)|(cu[aá]ndo|qu[eé] hora)[^?]*(directo|stream|transmit|en vivo)/iu],
  ['music', /노래|음악|신청곡|\bsongs?\b|\bmusic\b|\bsing\b|\blagu\b|\bmusik|nyanyi|песн|музык|спой|أغنية|اغنية|موسيقى|唱|音乐|首歌|音楽|歌|canci[oó]n|m[uú]sica|\bcanta/iu],
  ['lang', /(한국어|영어)[^?]{0,3} ?(할|하세요|해요)|말할 줄|(do|can) (you|u) speak|speak (english|korean|russian|spanish|arabic|chinese|japanese|indonesian)|bisa (bahasa|ngomong)|говори(те|шь) (по|на)|تتكلم|تتحدث|会说|会讲|話せ|しゃべれ|\bhablas?\b/iu],
  ['visit', /한국(에|으로)? ?(꼭 )?(가고 싶|가 ?보고|놀러|여행)|(go|come|travel|trip|been) to korea|visit(ing)? korea|(ke|liburan di) korea|в корею|(أزور|زيارة|السفر إلى) كوريا|去韩国|韓国(に|へ)(行|旅行)|韓国旅行|(ir|viajar) a corea|visitar corea/iu],
  ['follow', /팔로우했|구독했|(just|i) (followed|subscribed)|followed you|(sudah|udah) follow|подписал|تابعتك|关注了|フォローし(た|まし)|te (sigo|segu[ií])/iu],
  ['back', /또 왔|다시 왔|돌아왔|\bi'?m back\b|back again|(balik|datang|dateng) lagi|(снова|опять) (здесь|тут|с вами|я)|вернул(ся|ась)|رجعت|我又来|又来了|我回来|回来了|また来(た|まし)|戻って(きた|来た|きまし)|ただいま|he vuelto|\bvolv[ií](?!\p{L})|de vuelta/iu],
  ['eat', /먹|드시|드세|밥|\beat|makan|吃|食べ|comiendo|comes/i], ['from', /어디 (사람|출신|나라)|어디서 (왔|오셨)|where.*from|dari mana|откуда|من أين|哪里人|哪国|どこの国|de d[oó]nde/i],
  ['how', /잘 지내|어떻게 지내|기분|how are|apa kabar|как дела|كيف حالك|你好吗|元気|c[oó]mo est/i], ['bye', /안녕히|잘 자|갈게|\bbye\b|good night|dadah|(?<!\p{L})пока(?!\p{L})|再见|またね|adi[oó]s/iu],
  ['greet', /안녕|인사|처음|\bhi\b|\bhey\b|hello|halo|привет|مرحبا|你好(?![帅美漂可厉棒])|こんにちは|hola/i],
  ['cheer', /화이팅|파이팅|힘내|응원|\bfighting\b|good luck|keep it up|you got this|semangat|удачи|держи(сь|тесь)|بالتوفيق|加油|頑張|がんば|[aá]nimo|suerte/iu],
  ['thanks', /고마워|고맙|감사|\bthank|\bthx\b|makasi|terima ?kasih|спасибо|شكر|谢谢|ありがと|gracias/iu],
  ['praise', /사랑|최고|좋아|멋|맛있어 보|love|nice|looks? so good|bagus|keren/i],
  ['laugh', /ㅋㅋ|ㅎㅎ|하하|웃겨|웃기|\blo+l\b|\blmao\b|haha|wkwk|хаха|ахах|ههه|哈哈|笑|ｗｗ|w{2,}$|jaja/iu]
];
const names = new Map(); // 나라마다 여러 언어로 적은 이름. 러시아어는 끝이 바뀌므로 앞부분만 견준다
// 내가 사는 나라에 오고 싶다는 말인지
function visits(text, country) {
  if (!country) return false;
  if (country === HOME) return RULES.find(([k]) => k === 'visit')[1].test(text) || KOREA.test(text);
  if (!names.has(country)) names.set(country, MY.map(l => { const n = countryName(country, l).toLowerCase(); return l === 'ru' && n.length > 4 ? n.slice(0, -1) : n; }));
  const t = text.toLowerCase(); return TRIP.test(t) && names.get(country).some(n => n.length > 3 || /[^a-z]/.test(n) ? t.includes(n) : whole(n).test(t));
}
// 상황 20가지. 상황마다 서로 다른 방향의 답변 3개.
const SETS = {
  eat: ['eat', 'askeat', 'askfrom'], from: ['from', 'askfrom', 'thanks'], how: ['how', 'askfrom', 'thanks'], bye: ['again', 'thanks', 'best'], greet: ['greet', 'askfrom', 'how'], praise: ['happy', 'best', 'askfrom'], gift: ['gift', 'best', 'again'], other: ['thanks', 'askfrom', 'slow'],
  back: ['back', 'how', 'thanks'], follow: ['follow', 'best', 'askfrom'], when: ['askwhen', 'followme', 'again'], rude: ['polite', 'calm', 'change'], private: ['secret', 'change', 'calm'], love: ['sweet', 'change', 'best'], lang: ['little', 'teach', 'slow'], visit: ['visit', 'askkorea', 'thanks'], music: ['askmusic', 'askfrom', 'thanks'], cheer: ['cheer', 'best', 'thanks'], thanks: ['welcome', 'best', 'again'], laugh: ['laugh', 'best', 'askfrom']
};
export const SITUATIONS = Object.keys(SETS);
// 원문을 먼저 보고 고른다. 원문으로 알 수 없을 때만 번역 결과를 거든다. 그래서 내 언어를 바꿔도 같은 채팅은 같은 상황이 된다.
export function intentOf(m, country = HOME) {
  if (m.kind === 'gift' || m.kind === 'follow') return m.kind;
  const find = t => t && RULES.find(([k, r]) => k === 'visit' ? visits(t, country) : r.test(t) || ALSO[k]?.test(t))?.[0], k = find(m.text) || find(m.ko) || 'other';
  return k === 'greet' && m.back ? 'back' : k; // 지난 방송에 왔던 사람의 인사
}

/* ---------- 답변 만들기 ---------- */
const LOCAL = ['from', 'visit', 'askkorea']; // 사는 나라에 따라 달라지는 답변
// 답변 k를 lang으로 적은 것. hand는 사람이 적은 한글 발음. 사는 나라를 비워 두었으면 나라가 든 답변은 없다.
export function phrase(k, lang, country = HOME) {
  if (LOCAL.includes(k) && country !== HOME) {
    if (!country) return null; if (!PLACE[k][lang]) return null; const x = placeName(country, lang), h = HANGUL_NAME[lang]?.[country];
    return { text: PLACE[k][lang](x), kana: lang === 'ja' ? PLACE_KANA[k](KANA_NAME[x] || x) : '', hand: h ? HANGUL_PLACE[lang][k](h) : '' };
  }
  if (lang === 'ko') return { text: PHRASES[k].ko }; if (NEAR[lang]) { const [text, hand] = NEAR[lang][k].split('|'); return { text, hand }; } const i = MORE_LANGS.indexOf(lang); if (i >= 0) return { text: MORE[k][i] };
  const p = PHRASES[k][lang]; return p ? { text: p[0], hand: p[1], kana: p[2] } : null;
}
const made = new Map(); // 같은 답변은 채팅마다 새로 만들지 않는다. 채팅이 몰려와도 밀리지 않게 하려는 것이다
function make(...how) {
  const key = how.join('|'); let r = made.get(key); if (r === undefined) { if (made.size > 5000) made.clear(); made.set(key, r = Object.freeze(build(...how))); } return r;
}
function build(k, lang, mode, my, country) {
  const p = phrase(k, lang, country); if (!p) return null;
  const spoken = my === 'ko' ? p.hand || say(lang, p.text, p.kana) : lang === 'ar' ? (LOCAL.includes(k) && country !== HOME ? '' : AR_ROMAN[k]) : roman(lang, p.text, p.kana);
  return spoken ? { mode, lang, text: p.text, say: spoken, ko: phrase(k, my, country).text, by: 'ready' } : null; // 읽을 수 없는 답변은 내지 않는다
}
const SPARE = ['askfrom', 'best', 'again', 'thanks']; // 낼 수 없는 답변이 있을 때 채우는 말
function three(ks, ...how) { const out = []; for (const k of [...ks, ...SPARE.filter(k => !ks.includes(k))]) { const r = out.length < 3 && make(k, ...how); if (r) out.push(r); } return out.length === 3 ? out : []; }
/* ---------- 이름을 부르며 반기기 ---------- */
// call은 { text, say }. 이름 뒤에 '또 와줘서 반가워요'를 붙인다. plain은 통계와 말투 참고에 남길, 이름을 뺀 뜻이다.
function hello(call, lang, mode, my, country) {
  const r = make('back', lang, mode, my, country); if (!r) return null; const ja = lang === 'ja';
  return { ...r, text: ja ? `${call.text}さん！${r.text}` : `${call.text}! ${r.text}`, say: `${call.say}${ja ? my === 'ko' ? '상' : '-san' : ''}! ${r.say}`, ko: my === 'ko' ? `${call.say} 님, ${r.ko}` : my === 'ja' ? `${call.say}さん！${r.ko}` : `${call.say}! ${r.ko}`, plain: r.ko, hi: true };
}
const COLD = ['rude', 'private', 'bye']; // 반기는 말이 어울리지 않는 상황
// 상대 언어 3개 + 쉬운 영어 3개. 내 언어로 온 채팅은 그냥 말하면 되므로 답변을 띄우지 않는다.
// call을 주면 다시 온 사람이다. 이름을 부르는 답변을 맨 앞에 낸다. ok는 이름이 든 답변을 내도 되는지 보는 검사다.
export function suggest(m, { my = 'ko', country = HOME, call = null, ok = () => true } = {}) {
  if (m.lang === my || (m.lang === 'none' && !['gift', 'follow', 'member'].includes(m.kind))) return [];
  const intent = intentOf(m, country), ks = SETS[m.kind === 'member' && !m.text ? 'bye' : intent]; // 글 없는 구독 알림에는 감사 인사
  const set = (lang, mode) => {
    const hi = call && !COLD.includes(intent) && hello(call, lang, mode, my, country); if (!hi || !ok(hi)) return three(ks, lang, mode, my, country);
    return [hi, ...three(ks.filter(k => k !== 'back'), lang, mode, my, country).slice(0, 2)];
  };
  return [...(MY.includes(m.lang) || HEARD.includes(m.lang) ? set(m.lang, 'native') : []), ...set('en', 'easy')];
}
