// phrasebook.mjs의 상황 규칙에 더하는 말. 번역 결과에 기대지 않고 원문만으로 상황과 주제를 고르기 위한 것이다.
export const whole = s => new RegExp(`(?<!\\p{L})(?:${s})(?!\\p{L})`, 'iu');
export const ALSO = {
  rude: /burr[oa](?!\p{L})|cala a boca|ta gueule|\bmoche\b|\bdumm\b|hässlich|halt (die klappe|'?s maul)|xấu xí|im đi|(?<!\p{L})ngu(?!\p{L})|โง่|น่าเกลียด|หุบปาก|बेवकूफ|बदसूरत|चुप रह/iu,
  private: /quantos anos|onde voc[êe] mora|endereço|telefone|nome verdadeiro|quel âge|(ton|votre) adresse|numéro|tu habites|vrai nom|wie alt|wo wohnst|handynummer|telefonnummer|echter name|(bao nhiêu|mấy) tuổi|địa chỉ|số điện thoại|อายุเท่า|กี่ขวบ|ที่อยู่|เบอร์โทร|उम्र|कितने साल|फोन नंबर|फ़ोन नंबर|कहाँ रहते|어디 ?(에 )?(살|사세)|住哪|どこに住/iu,
  love: /casa comigo|namorad[oa]|épouse|\bcop(ain|ine)\b|heirate|einen freund|eine freundin|verheiratet|cưới|bạn (trai|gái)|người yêu|แต่งงาน|มีแฟน|शादी|गर्लफ्रेंड|बॉयफ्रेंड/iu,
  when: /(quando|que horas)[^?]*(live|stream|transmiss)|(quand|quelle heure)[^?]*(live|stream|direct)|(wann|uhr)[^?]*(live|stream)|(khi nào|mấy giờ|bao giờ)[^?]*(live|stream)|(live|stream)[^?]*(khi nào|mấy giờ|bao giờ)|(เมื่อไหร่|กี่โมง)[^?]*(ไลฟ์|สตรีม)|(ไลฟ์|สตรีม)[^?]*(เมื่อไหร่|กี่โมง)|(कब|कितने बजे)[^?]*(लाइव|स्ट्रीम)|(लाइव|स्ट्रीम)[^?]*(कब|कितने बजे)/iu,
  music: /\bcant(a|ar|e)\b|chanson|musique|\bchante|\blied\b|\bmusik|bài hát|(?<!\p{L})(hát|nhạc)(?!\p{L})|เพลง|ร้อง|गाना (गा|सुन)|गाओ|संगीत/iu,
  lang: /(voc[êe]|vc) fala|fala (português|inglês|coreano)|tu parles|parlez|sprichst du|sprechen sie|(nói|biết)( được)? tiếng|พูด(ภาษา|อังกฤษ|ไทย|เกาหลี)|(हिंदी|हिन्दी|अंग्रेज़ी|कोरियन) (आती|बोल)/iu,
  follow: /(acabei de|já) (te )?segui|me inscrevi|je te suis|je me suis abonné|gefolgt|abonniert|(đã|vừa) (theo dõi|follow)|(ติดตาม|ฟอลโลว์)แล้ว|(फॉलो|फ़ॉलो) (किया|कर (लिया|दिया))/iu,
  back: /\bvoltei\b|estou de volta|de retour|je suis revenu|wieder da|bin zurück|(quay|trở) lại rồi|กลับมาแล้ว|มาอีกแล้ว|वापस आ|फिर (से )?आ (गया|गई)/iu,
  eat: /\bcomendo\b|\bmang(es?|er|ez)\b|\b(isst|essen)\b|(?<!\p{L})ăn(?!\p{L})|تاكل|تأكل|أكل|(?<!\p{L})(ешь|едите|ест|кушаешь|кушаете)(?!\p{L})|กิน|खा (रह|लि)|खाना/iu,
  from: /de onde|d['’]où (tu )?(viens|vien|es)|tu viens d|woher|từ đâu|nước nào|người nước|มาจากไหน|ประเทศ(อะไร|ไหน)|कहाँ से|कहां से|किस देश|من وين|出身/iu,
  how: /tudo bem|como vai|como voc[êe] est|comment (ça va|vas|allez)|ça va|wie geht|khỏe không|thế nào|สบายดี|เป็นไง|कैसे (हो|हैं)|क्या हाल|как (ты|вы)(?!\p{L})/iu,
  bye: /\btchau\b|até (logo|mais)|au revoir|bonne nuit|à bientôt|tschüss|gute nacht|auf wiedersehen|tạm biệt|ngủ ngon|บาย|ลาก่อน|ฝันดี|अलविदा|शुभ रात्रि|до свидания|مع السلامة|晚安|おやすみ/iu,
  greet: /\boi\b|olá|bom dia|boa (noite|tarde)|bonjour|\bsalut\b|bonsoir|coucou|hallo|guten (tag|morgen|abend)|\b(servus|moin)\b|(?<!\p{L})chào(?!\p{L})|สวัสดี|หวัดดี|नमस्ते|नमस्कार|السلام عليكم|здравствуй|こんばんは|初見|第一次来/iu,
  cheer: /boa sorte|(?<!\p{L})força(?!\p{L})|courage|bonne chance|\ballez\b|viel (glück|erfolg)|cố lên|สู้ๆ|शुभकामना/iu,
  thanks: /obrigad|\bvaleu\b|\bmerci\b|\bdanke|cảm ơn|ขอบคุณ|धन्यवाद|शुक्रिया/iu,
  praise: /beautiful|\bcute\b|handsome|awesome|amazing|красив|крут|молодец|люблю|جميل|رائع|أحب|漂亮|好看|可爱|帅|喜欢|厉害|爱你|かわいい|可愛い|かっこいい|美味しそう|素敵|最高|好き|guap[oa]|\blind[oa]|hermos|genial|encanta|te amo|\b(amei|adoro)\b|j['’](adore|aime)|\b(beau|belle|magnifique)\b|génial|\b(schön|toll|geil|liebe)\b|đẹp|(?<!\p{L})yêu(?!\p{L})|tuyệt|dễ thương|น่ารัก|สวย|หล่อ|เก่ง|รัก|ชอบ|अच्छ|सुंदर|प्यार|मस्त/iu,
  laugh: /k{3,}|(rs){2,}|\b(mdr|ptdr)\b|555|हाहा|ฮ่า|\b(hi){2,}|(xi){2,}/iu
};
// 한국에 오고 싶다는 말(phrasebook의 규칙에 없는 언어)
export const KOREA = /(coreia|corée|nach korea|korea besuchen)|(đi|đến|du lịch) hàn quốc|(ไป|เที่ยว)เกาหลี|कोरिया (जाना|घूम|आना)/iu;
// 다른 나라에 살 때 나라 이름과 함께 찾는 말
export const TRIP = /\b(go|going|come|coming|visit|visiting|travel|trip|been)\b|가고|가 ?보|놀러|여행|\b(ke|liburan)\b|(?<!\p{L})(в|поех\p{L}*|приех\p{L}*|посетить)(?!\p{L})|زيار|أزور|سافر|السفر|去|旅|行き|行っ|遊びに|\b(ir|viajar|visitar|conhecer|aller|voyage|visiter|reise|reisen|besuchen|nach)\b|(?<!\p{L})(đi|đến|du lịch)(?!\p{L})|ไป|เที่ยว|जाना|घूम|यात्रा/iu;
