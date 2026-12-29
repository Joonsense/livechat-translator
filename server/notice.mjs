// 틱톡이 채팅처럼 보내는 공유, 팔로우 안내. 정확히 이 문구일 때만 안내로 본다. 사람이 쓴 채팅은 가리지 않는다.
const LINES = new Set(['님이 라이브를 공유했습니다', '님이 라이브 크리에이터를 팔로우했습니다', '님이 호스트를 팔로우했습니다', 'shared the live', 'followed the live creator', 'followed the host']);
export const isNotice = m => m.kind === 'chat' && m.platform === 'tiktok' && LINES.has(String(m.text || '').trim().replace(/[.!]$/, ''));
