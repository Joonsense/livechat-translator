// 알림 순서. 큰 알림(선물)과 작은 알림(구독, 팔로우)이 각자 한 줄로 서서 하나씩 뜬다. DOM 없이 둔다.
const clock = { now: () => Date.now(), set: (f, ms) => setTimeout(f, ms), clear: t => clearTimeout(t) };
export class Lane {
  constructor(view, { long, short, linger, max = 40, out = 260, time = clock }) { Object.assign(this, { view, long, short, linger, max, out, time }); this.q = []; this.on = null; this.leaving = false; }
  has(key) { return (this.on?.key === key && !this.leaving) || this.q.some(x => x.key === key); }
  push(x) {
    if (this.on?.key === x.key && !this.leaving) { this.on = x; this.last = this.time.now(); this.view.update(x); return this.arm(); }
    const i = this.q.findIndex(y => y.key === x.key); if (i >= 0) { this.q[i] = x; return; }
    this.q.push(x); if (this.q.length > this.max) this.q.shift(); // 끝없이 밀리면 오래된 알림부터 넘긴다. 선물 목록에는 남는다
    this.on ? this.arm() : this.next();
  }
  next() { this.leaving = false; this.on = this.q.shift() || null; if (!this.on) return; this.start = this.last = this.time.now(); this.view.show(this.on); this.arm(); }
  // 혼자 떠 있으면 수가 오를 때마다 조금 더 머문다. 기다리는 사람이 있으면 정한 시간에 넘기고, 많이 밀리면 더 빨리 넘긴다.
  arm() {
    if (!this.on || this.leaving) return; const n = this.q.length, end = n ? this.start + (n > 3 ? this.short : this.long) : Math.max(this.start + this.long, this.last + this.linger);
    this.time.clear(this.t); this.t = this.time.set(() => this.close(), Math.max(0, end - this.time.now()));
  }
  close() { this.leaving = true; this.view.hide(); this.t = this.time.set(() => this.next(), this.out); }
  clear() { this.q = []; if (this.on && !this.leaving) { this.time.clear(this.t); this.close(); } }
}
export class Alerts {
  constructor(big, small, time) { this.big = new Lane(big, { long: 4200, short: 1800, linger: 3000, time }); this.small = new Lane(small, { long: 3000, short: 1200, linger: 2000, time }); this.seen = new Set(); }
  // 큰 알림은 묶음마다 한 번. 이미 지나간 묶음에 선물이 더 오면 작은 알림으로 늘어난 수만 알린다.
  gift(m, g) {
    const x = { key: g.id, m, n: g.n }; if (this.seen.has(g.id) && !this.big.has(g.id)) return this.small.push(x);
    this.seen.add(g.id); if (this.seen.size > 500) this.seen.delete(this.seen.values().next().value); this.big.push(x);
  }
  other(m) { this.small.push({ key: [m.kind, m.platform, m.name].join('\u0001'), m, n: 1 }); }
  clear() { this.big.clear(); this.small.clear(); this.seen.clear(); }
}
