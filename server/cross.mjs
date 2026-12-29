// 연결로 받은 채팅과 화면에서 읽은 줄이 같은 것인지 가린다.
// 하나는 다른 쪽의 하나만 지운다. 그래서 같은 사람이 같은 말을 두 번 하면 두 번 다 남는다.
import { bare, similar, NONAME } from './region.mjs'; import { EMO } from './lang.mjs';

const SAME = 0.72, NAME = 0.6, PIECE = 6, ENOUGH = 0.7, KEEP = 300;
const LATE = 15e3; // 연결로 먼저 온 채팅이 화면에서 읽히기까지 기다려 줄 시간. 끊기고 20초 뒤에 읽는 새 글을 옛 채팅으로 잘못 지우지 않게 그보다 짧다
const RESENT = 60e3; // 화면에서 먼저 읽은 채팅이 다시 연결된 뒤 늦게 올 수 있는 시간
const plain = t => bare(String(t).replace(new RegExp(EMO, 'gu'), ' ')); // 이모지는 화면에서 글자로 읽히지 않는다
// a가 b의 어느 한 부분인지. 글자를 조금 잘못 읽은 것은 봐준다.
function within(a, b) {
  let row = new Array(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return Math.min(...row) <= a.length * 0.2;
}
// 읽은 글이 채팅 글을 몇 글자나 덮는지. 다르면 -1. 긴 글은 화면에서 여러 줄로 나뉘어 읽힌다.
function cover(read, text) {
  if (!read || !text) return read === text ? 0 : -1;
  if (similar(read, text) >= SAME) return text.length;
  return read.length >= PIECE && read.length < text.length && within(read, text) ? read.length : -1;
}
// chat: 연결로 온 채팅, line: 화면에서 읽은 줄. 이름만 있는 줄이면 'name', 다르면 -1, 같으면 덮은 글자 수
export function match(chat, line) {
  const { n, t } = chat;
  if (line.named && n && similar(line.n, n) >= NAME) { const c = cover(line.t, t); if (c >= 0) return c; }
  const all = line.named ? line.n + line.t : line.t;
  if (n && all.length >= n.length && similar(all.slice(0, n.length), n) >= NAME) {
    const rest = all.slice(n.length); if (!rest && t) return 'name';
    const c = cover(rest, t); if (c >= 0) return c;
  }
  if (line.named || !all || !t) return -1;
  // 이름 없이 글만 읽힌 줄. 다른 사람 이름이 앞에 붙은 줄에 속지 않게 첫머리와 길이도 본다.
  const c = cover(all, t);
  return c === t.length && (Math.abs(all.length - t.length) > Math.max(1, t.length * 0.1) || similar(all.slice(0, 3), t.slice(0, 3)) < NAME) ? -1 : c;
}
export class Cross {
  constructor() { this.chats = []; this.lines = []; }
  // 다른 쪽에서 이미 보여준 채팅이면 true
  has(m, screen, now = Date.now()) {
    const named = m.name !== NONAME, e = { at: now, platform: m.platform, named, n: named ? plain(m.name) : '', t: plain(m.text), name: true };
    e.left = e.t.length;
    const from = screen ? this.chats : this.lines, drop = x => from.splice(from.indexOf(x), 1);
    const near = from.filter(x => now - x.at < (screen ? LATE : RESENT) && (x.platform === e.platform || x.platform === 'other' || e.platform === 'other'));
    if (screen) for (const x of near) {
      const c = match(x, e); if (c === -1) continue;
      if (c === 'name') { if (!x.name) continue; x.name = false; return true; }
      x.left -= c; if (x.left <= x.t.length * (1 - ENOUGH)) drop(x);
      return true;
    } else if (m.kind === 'chat') { // 화면에서는 선물의 금액을 알 수 없으므로, 연결로 온 선물은 지우지 않는다
      const hits = near.map(x => [x, match(e, x)]).filter(([, c]) => c !== -1), whole = hits.find(([, c]) => c !== 'name' && c >= e.t.length * ENOUGH);
      if (whole) { drop(whole[0]); return true; }
      if (e.t && hits.reduce((s, [, c]) => s + (c === 'name' ? 0 : c), 0) >= e.t.length * ENOUGH) { for (const [x] of hits) drop(x); return true; }
    }
    const to = screen ? this.lines : this.chats; to.push(e); if (to.length > KEEP) to.shift();
    return false;
  }
}
