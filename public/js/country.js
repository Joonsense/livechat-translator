// 내 정보의 '사는 나라'에서 고를 수 있는 나라. 이름은 브라우저와 Node에 들어 있는 나라 이름표에서 가져온다. 서버와 화면이 함께 쓴다.
export const COUNTRIES = ('KR US JP CN TW HK ID VN TH PH MY SG IN PK BD LK NP MM KH LA MN KZ UZ KG TJ TM AZ GE AM RU UA BY PL CZ SK HU RO BG MD RS HR SI BA ME MK AL GR CY TR ' +
  'DE AT CH FR BE NL LU GB IE IS NO SE DK FI EE LV LT ES PT IT MT SA AE QA KW BH OM YE JO LB SY IQ IR IL PS EG LY TN DZ MA SD ET KE TZ UG RW NG GH CI SN CM CD AO MZ ZM ZW BW NA ZA MG MU ' +
  'CA MX GT BZ HN SV NI CR PA CU DO HT JM TT PR CO VE EC PE BO CL AR UY PY BR AU NZ PG FJ BN TL MV BT AF MO').split(' ');
const made = new Map();
export function countryName(code, lang) {
  if (!made.has(lang)) made.set(lang, new Intl.DisplayNames([{ zh: 'zh-Hans', pt: 'pt-BR' }[lang] || lang], { type: 'region', style: 'short' }));
  return made.get(lang).of(code);
}
