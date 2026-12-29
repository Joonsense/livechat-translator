// 설정 내보내기와 가져오기, 처음 켰을 때의 언어.
// 여기에 적은 것만 오간다. 세션 ID, 운영자 토큰, 내 정보, 이 컴퓨터 화면에 묶인 구역 설정은 넣지 않는다.
import { MY } from './mylang.mjs';
const APP = 'live-chat', VERSION = 1, KEYS = ['channels', 'replyMode', 'concept', 'view', 'sound', 'model', 'replyModel', 'oneModel'];
const plain = o => !!o && typeof o === 'object' && !Array.isArray(o), pick = o => Object.fromEntries(KEYS.filter(k => Object.hasOwn(o, k) && o[k] !== undefined).map(k => [k, o[k]]));

export const exportSettings = cfg => ({ app: APP, version: VERSION, settings: pick(cfg) });
// 내보낸 파일이 아니면 null. 세션 ID나 토큰을 손으로 적어 넣은 파일이어도 그 값은 버린다.
export const importSettings = f => plain(f) && f.app === APP && f.version === VERSION && plain(f.settings) ? pick(f.settings) : null;

// 브라우저가 알려 준 언어 가운데 내 언어로 쓸 수 있는 첫 언어. 없으면 ''.
export function guessLang(header) {
  return String(header || '').split(',').map((s, i) => { const [tag, ...o] = s.trim().split(';'), q = o.map(x => x.trim().match(/^q=([\d.]+)$/)?.[1]).find(Boolean); return [tag.toLowerCase().split('-')[0], q === undefined ? 1 : Number(q), i]; })
    .filter(([l, q]) => q > 0 && MY.includes(l)).sort((a, b) => b[1] - a[1] || a[2] - b[2])[0]?.[0] || '';
}
