// 화면에서 읽은 글자 가운데 새 채팅만 골라낸다. native/region.swift 도 이 파일을 그대로 읽어 쓰므로
// import 를 넣지 않고, 노드에만 있는 기능도 쓰지 않는다. 도구를 켜고 끄는 일은 region-tool.mjs 가 한다.

/* ---------- 글 비교 ---------- */
export const bare = t => String(t ?? '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '');
const digits = t => t.replace(/\P{N}+/gu, ' ').trim();
function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); row = next; }
  return row[b.length];
}
// 0(전혀 다름)부터 1(같음)까지. 같은 줄도 찍을 때마다 한두 글자씩 다르게 읽힌다. 숫자가 다르면 같은 줄로 확신하지 않는다.
export function similar(x, y) {
  const a = bare(x), b = bare(y); if (a === b) return 1;
  const long = Math.max(a.length, b.length); if (Math.min(a.length, b.length) / long < 0.5) return 0;
  const s = 1 - distance(a, b) / long; return digits(a) === digits(b) ? s : Math.min(s, 0.6);
}

/* ---------- 조각을 줄로 ---------- */
// 이름과 글이 따로 읽힌 조각을 같은 높이끼리 한 줄로 잇는다. 좌표는 왼쪽 위가 0, 오른쪽 아래가 1이다.
export function toRows(parts) {
  const rows = [];
  for (const p of [...parts].sort((a, b) => a.y + a.h / 2 - b.y - b.h / 2)) {
    const r = rows.at(-1), over = r ? Math.min(r.y + r.h, p.y + p.h) - Math.max(r.y, p.y) : 0;
    if (r && over > Math.min(r.h, p.h) * 0.5) { r.parts.push(p); const end = Math.max(r.y + r.h, p.y + p.h); r.y = Math.min(r.y, p.y); r.h = end - r.y; } else rows.push({ y: p.y, h: p.h, parts: [p] });
  }
  return rows.map(({ y, h, parts: a }) => {
    const rtl = a.every(p => /[\u0590-\u08ff]/.test(p.text)); a.sort((p, q) => rtl ? q.x - p.x : p.x - q.x);
    return { y, h, text: a.map(p => p.text).join(' ').replace(/\s+/g, ' ').trim() };
  }).filter(r => /[\p{L}\p{N}]/u.test(r.text));
}

/* ---------- 새 줄 찾기 ---------- */
const SAME = 0.72, MAYBE = 0.5, GAP = 0.25, KEEP = 200;
// 지금까지 본 줄(log)의 어디쯤이 지금 화면(now)인지 맞춰 [log 자리, now 자리] 짝을 돌려준다.
// log 앞쪽은 위로 밀려 올라간 줄, now 뒤쪽은 새 줄이라 비어도 된다. 나머지가 어긋나면 점수를 깎아, 흔한 짧은 글 하나가 우연히 겹친 것에 속지 않는다.
function align(log, now) {
  const n = log.length, m = now.length, H = [Array.from({ length: m + 1 }, (_, j) => -GAP * j)], from = [[]]; let best = 0, at = null;
  for (let i = 1; i <= n; i++) {
    H.push([0]); from.push([]);
    for (let j = 1; j <= m; j++) {
      let s = -GAP * j, f = '';
      if (H[i - 1][j] - GAP > s) { s = H[i - 1][j] - GAP; f = 'log'; }
      if (H[i][j - 1] - GAP > s) { s = H[i][j - 1] - GAP; f = 'now'; }
      const k = similar(log[i - 1], now[j - 1]), w = k >= SAME ? H[i - 1][j - 1] + k * (0.5 + Math.min(12, bare(now[j - 1]).length) / 12) : -Infinity;
      if (w >= s) { s = w; f = 'both'; }
      H[i].push(s); from[i][j] = f;
    }
  }
  for (let i = n; i > 0; i--) for (let j = 1; j <= m; j++) { const s = H[i][j] - Math.min(1, GAP * (n - i)); if (from[i][j] === 'both' && s > best + 1e-9) { best = s; at = [i, j]; } }
  const pairs = []; if (!at) return pairs;
  for (let [i, j] = at; i > 0 && j > 0 && from[i][j];) { const f = from[i][j]; if (f === 'both') pairs.unshift([--i, --j]); else if (f === 'log') i--; else j--; }
  return pairs;
}

// 화면을 읽을 때마다 push 하면 새로 나타난 줄만 돌려준다. 처음 화면은 기준으로만 삼는다.
export class Tracker {
  constructor() { this.log = []; this.before = []; this.still = new Map(); this.started = false; }
  push(parts) {
    const rows = this.moving(toRows(parts)).filter(r => r.y > 0.001 && r.y + r.h < 0.999), now = rows.map(r => r.text); // 구역 끝에 걸려 잘린 줄은 다 보일 때까지 기다린다
    if (!now.length) return [];
    if (!this.started) { this.started = true; this.log = now; return []; }
    const pairs = align(this.log, now), fresh = [];
    if (!pairs.length) { fresh.push(...now); this.log.push(...now); } else {
      const out = this.log.slice(0, pairs[0][0]);
      // 겹치는 첫 줄보다 위에 있는 모르는 줄은 지난 채팅이다. 기억만 해 둔다.
      for (const t of now.slice(0, pairs[0][1])) if (!out.slice(-3).some(x => similar(x, t) >= MAYBE)) out.push(t);
      pairs.forEach(([i, j], k) => {
        const [ni, nj] = pairs[k + 1] || [this.log.length, now.length], known = this.log.slice(i + 1, ni), left = [...known]; out.push(this.log[i], ...known);
        for (const t of now.slice(j + 1, nj)) { const old = left.findIndex(x => similar(x, t) >= MAYBE); if (old >= 0) left.splice(0, old + 1); else { fresh.push(t); out.push(t); } } // 같은 자리의 비슷한 줄은 잘못 읽힌 옛 줄이다
      });
      this.log = out;
    }
    this.log = this.log.slice(-KEEP); return fresh;
  }
  // 채팅이 흘러도 제자리에 있는 줄(제목, 입력칸)을 찾아 뺀다.
  moving(rows) {
    const id = r => bare(r.text), stay = rows.filter(r => this.before.some(b => id(b) === id(r) && Math.abs(b.y - r.y) < 0.008)), next = new Map();
    const flowed = rows.length > 1 && rows.length - stay.length >= rows.length / 2;
    for (const r of stay) next.set(id(r), (this.still.get(id(r)) || 0) + (flowed ? 1 : 0));
    this.still = next; this.before = rows; return rows.filter(r => !(stay.includes(r) && next.get(id(r)) >= 3));
  }
}

/* ---------- 줄을 채팅으로 ---------- */
const CLOCK = /^\[?(?:(?:오전|오후)\s*)?\d{1,2}:\d{2}(?::\d{2})?(?:\s*[ap]\.?m\.?)?\]?(?=\s|$)\s*/i;
export const NONAME = '화면 채팅'; // 이름을 가려낼 수 없는 줄에 붙인다
export function toChat(line) {
  const t = String(line ?? '').trim().replace(CLOCK, ''); if (!t) return null;
  const m = t.match(/^([^:：]{1,30}?)\s*[:：](?!\/\/)\s*(\S.*)$/u), name = m?.[1].trim();
  const ok = name && /\p{L}/u.test(name) && name.split(/\s+/).length <= 3 && !/[?!？！]/.test(name) && !/\d$/.test(name + (/^\d/.test(m[2]) ? '' : ' '));
  return { type: 'region', chatname: ok ? name : NONAME, chatmessage: ok ? m[2] : t };
}
