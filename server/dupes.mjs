// 같은 채팅이 두 번 온 것인지 가린다. 연속 선물은 내용이 똑같으므로 함부로 거르지 않는다.
const SOON = 1500, LONG = 10 * 60e3, MAX = 1000;
const put = (map, k, v) => { map.delete(k); map.set(k, v); if (map.size > MAX) map.delete(map.keys().next().value); };
export class Dupes {
  constructor() { this.text = new Map(); this.ids = new Map(); this.first = new Map(); this.trust = new Set(); }
  has(raw, m, now = Date.now()) {
    const key = [m.platform, m.name, m.kind, m.text, m.amount].join('\u0001'), id = ['string', 'number'].includes(typeof raw.id) && raw.id ? String(raw.id).slice(0, 200) : '';
    let same = false;
    if (id) { // 번호까지 같으면 다시 연결된 뒤 되풀이해 온 것이다. 번호가 채팅마다 바뀌는 플랫폼에서만 믿는다.
      const p = m.platform; if (!this.first.has(p)) this.first.set(p, id); else if (this.first.get(p) !== id) this.trust.add(p);
      const k = id + '\u0001' + key; same = this.trust.has(p) && now - (this.ids.get(k) ?? -Infinity) < LONG; if (!same) put(this.ids, k, now);
    }
    if (m.kind === 'chat' && now - (this.text.get(key) ?? -Infinity) < SOON) same = true;
    if (!same) put(this.text, key, now);
    return same;
  }
}
