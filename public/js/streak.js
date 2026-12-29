// 선물 양 읽기와 연속 선물 묶기. 서버와 화면이 같은 규칙을 쓰도록 DOM 없이 둔다.
const PIECE = '\uac1c'; // 단위가 없는 양에 붙이는 말. 기록에 이 글자로 쌓여 있어 그대로 두고, 보여줄 때만 화면 언어로 바꾼다
export const GAP = 10e3; // 마지막 선물에서 이 시간 안에 같은 선물이 또 오면 한 묶음

// 글에서 숫자를 찾아 { raw: 적힌 그대로, value, digits: 소수 자릿수 }
function number(t) {
  const raw = t.match(/\d(?:[\d.,]*\d)?/)?.[0]; if (!raw) return null;
  const tail = raw.match(/[.,](\d{1,2})$/) || raw.match(/^\d+\.(\d+)$/); // 1,000.50과 5,00을 모두 읽는다
  const whole = (tail ? raw.slice(0, -tail[0].length) || raw.slice(0, raw.lastIndexOf('.')) : raw).replace(/[.,]/g, '');
  return { raw, value: Number(tail ? `${whole}.${tail[1]}` : whole), digits: tail ? tail[1].length : 0 };
}
export function parseAmount(s) {
  const t = String(s || ''), n = number(t); if (!n) return [null, ''];
  const unit = t.replace(n.raw, '').trim().replace(/^[x×]\s+|\s+[x×]$/i, '');
  return [n.value, unit.replace(/^coins?$/i, 'coins').replace(/^bits?$/i, 'bits') || PIECE];
}
// 같은 선물 n번의 합계를 원래 적힌 모양대로. 숫자가 없으면 더할 수 없으므로 빈 글자.
export function total(amount, n) {
  const t = String(amount || ''), x = number(t); if (!x) return '';
  return t.replace(x.raw, () => (x.value * n).toLocaleString('en-US', { minimumFractionDigits: x.digits, maximumFractionDigits: x.digits }));
}

// 묶음은 { id: 첫 선물의 id, n: 횟수, ids: 원본 id 전부 }. 원본 메시지는 바꾸지 않는다.
export class Streaks {
  constructor(gap = GAP) { this.gap = gap; this.clear(); }
  clear() { this.last = new Map(); this.of = new Map(); }
  has(id) { return this.of.has(id); }
  get(id) { return this.of.get(id); }
  add(m) {
    let g = this.of.get(m.id); if (g) return g;
    const key = JSON.stringify([m.platform, m.name, m.text, ...(number(m.amount) ? parseAmount(m.amount) : [m.amount])]), old = this.last.get(key);
    if (old && m.ts >= old.first - this.gap && m.ts <= old.last + this.gap) { g = old; g.n++; g.ids.push(m.id); if (g.ids.length > 1000) this.of.delete(g.ids.splice(1, 1)[0]); /* 몇 시간 이어져도 늘지 않게 */ g.first = Math.min(g.first, m.ts); g.last = Math.max(g.last, m.ts); }
    else { g = { id: m.id, key, n: 1, ids: [m.id], first: m.ts, last: m.ts }; if (!old || m.ts > old.last) { this.last.delete(key); this.last.set(key, g); } }
    this.of.set(m.id, g); return g;
  }
  drop(id) { const g = this.of.get(id); if (!g) return; for (const x of g.ids) this.of.delete(x); if (this.last.get(g.key) === g) this.last.delete(g.key); }
}
