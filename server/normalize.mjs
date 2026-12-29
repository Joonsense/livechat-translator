// Social Stream Ninja 등에서 온 원본을 하나의 모양으로 정리한다. 채팅 글은 전부 신뢰할 수 없는 입력이다.
import { randomUUID } from 'node:crypto';

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
export function toText(v, max = 500) {
  return String(v ?? '')
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, '')
    .replace(/<img\b[^>]*\balt=["']([^"']*)["'][^>]*>/gi, ' $1 ')
    .replace(/<(?=[a-z/!])[^>]*>/gi, ' ')
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
      if (e[0] !== '#') return ENT[e.toLowerCase()] ?? m;
      const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '';
    })
    .replace(/[\u0000-\u0008\u000b-\u001f\u202a-\u202e\u2066-\u2069]/g, '')
    .replace(/\s+/g, ' ').trim().slice(0, max);
}
const PLATFORM = { youtube: 'youtube', youtubeshorts: 'youtube', tiktok: 'tiktok', twitch: 'twitch', chzzk: 'chzzk', instagram: 'instagram', instagramlive: 'instagram', facebook: 'facebook', x: 'x', twitter: 'x', kick: 'kick', soop: 'soop', sooplive: 'soop', afreecatv: 'soop', rumble: 'rumble', discord: 'discord' };
export const PLATFORMS = [...new Set(Object.values(PLATFORM)), 'other'];
const NOISE = /^(joined|join|entered|liked|like|likes|viewer_update|viewer_updates|follower_update|stream_online|stream_offline|reaction)$/i;

export function normalize(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const event = typeof raw.event === 'string' ? raw.event : '';
  if (NOISE.test(event)) return null;
  const name = toText(raw.chatname, 80);
  const text = toText(raw.chatmessage);
  const amount = toText(raw.hasDonation, 80);
  if (!name || (!text && !amount && !event)) return null;
  let kind = 'chat';
  if (amount || /gift|donat|cheer|superchat|supersticker|bits/i.test(event)) kind = 'gift';
  else if (/sub|member/i.test(event)) kind = 'member';
  else if (/follow/i.test(event)) kind = 'follow';
  const avatar = /^https:\/\//.test(raw.chatimg || '') ? String(raw.chatimg).slice(0, 1000) : '';
  return {
    id: randomUUID(), ts: Date.now(), platform: PLATFORM[String(raw.type || '').toLowerCase()] || 'other',
    name, avatar, text, kind, amount: amount || (kind === 'gift' ? '선물' : ''),
    lang: '', ko: '', status: 'pending', replies: []
  };
}
