// 방송 중에 쓰는 기록. 저장이 실패해도 던지지 않고, 못 쓴 것은 줄을 세웠다가 순서대로 다시 쓴다.
import fs from 'node:fs'; import path from 'node:path';
import { DB, parseAmount } from './db.mjs';

const KEEP = 7, MAX = 5000, ROUND = 300; // 남길 사본 수, 다시 쓰려고 들고 있을 최대 수, 한 번에 다시 쓸 수
const COPY = /^live-\d{4}-\d{2}-\d{2}\.db$/, pad = n => String(n).padStart(2, '0');
// 다시 해도 똑같이 실패하는 기록(값이 잘못된 경우). 이것 때문에 뒤의 기록이 막히지 않게 버린다.
const hopeless = e => e instanceof TypeError || [19, 20].includes(e?.errcode & 255) || /CONSTRAINT|MISMATCH/.test(e?.code || '');

// 오늘 사본이 없으면 만들고 최근 것만 남긴다. 다 만든 뒤에 이름을 바꾸므로 쓰다 만 사본이 남지 않는다.
export function backup(db, dir, now = new Date()) {
  const to = path.join(dir, 'backup'), file = path.join(to, `live-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.db`), tmp = file + '.tmp';
  if (fs.existsSync(file)) return false;
  fs.mkdirSync(to, { recursive: true, mode: 0o700 });
  try { fs.rmSync(tmp, { force: true }); db.run('VACUUM INTO ?', tmp); fs.chmodSync(tmp, 0o600); fs.renameSync(tmp, file); } catch (e) { fs.rmSync(tmp, { force: true }); throw e; }
  for (const f of fs.readdirSync(to).filter(f => COPY.test(f)).sort().slice(0, -KEEP)) fs.rmSync(path.join(to, f), { force: true });
  return true;
}

export class Store {
  constructor(dir, { onChange = () => {}, retryMs = 3000 } = {}) {
    this.dir = dir; this.onChange = onChange; this.retryMs = retryMs; this.wait = []; this.timer = null; this.memory = false; this.sum = new Map(); this.people = new Map(); this.at = null; this.hi = new Set(); this.hiAt = null;
    try { this.db = new DB(dir); } catch (e) { console.error('기록 파일을 열지 못했습니다. 이번에는 저장하지 않고 켭니다.', e.message); this.db = new DB(null); this.memory = true; }
    if (dir && !this.memory) try { backup(this.db, dir); } catch (e) { console.error('기록 사본을 만들지 못했습니다.', e.message); }
  }
  // ok: 저장됨, retrying: 못 쓴 기록이 있어 다시 쓰는 중, off: 파일을 열지 못해 저장하지 않음
  get state() { return this.memory ? 'off' : this.wait.length ? 'retrying' : 'ok'; }
  read(f, other) { try { return f(this.db); } catch { return other; } }
  write(f) {
    if (!this.wait.length) try { f(this.db); return true; } catch (e) { if (hopeless(e)) return false; console.error('기록을 저장하지 못했습니다. 다시 시도합니다.', e.message); }
    this.wait.push(f); if (this.wait.length > MAX) this.wait.shift(); if (this.wait.length === 1) this.onChange();
    this.later(this.retryMs); return false;
  }
  later(ms) { this.timer ||= setTimeout(() => { this.timer = null; this.flush(); }, ms); this.timer.unref?.(); }
  flush(max = ROUND) {
    for (let n = 0; this.wait.length; n++) {
      if (n >= max) return this.later(20);
      try { this.wait[0](this.db); } catch (e) { if (!hopeless(e)) return this.later(this.retryMs); }
      this.wait.shift(); if (!this.wait.length) { this.load(); this.onChange(); }
    }
  }

  /* ---------- 채팅과 선물 ---------- */
  // 1시간 넘게 조용해서 새 방송으로 넘어갔으면 true
  add(m) {
    const was = this.db.b, saved = this.write(d => d.add(m)), rolled = saved && was != null && this.db.b !== was;
    if (rolled || saved && was == null) this.load(); else if (m.kind === 'gift') this.count(m);
    return rolled;
  }
  translated(m) { this.write(d => d.translated(m)); }
  use(m, r, my) { if (r.hi) { this.greeted(m); this.hi.add(m.platform + '\n' + m.name); } this.write(d => d.use(m, r, my)); }
  newBroadcast() { const ts = Date.now(); this.sum.clear(); this.write(d => d.newBroadcast(ts)); }
  // '되돌릴 수 없습니다'라고 알리고 지우는 것이므로 사본도 함께 지운다.
  wipe() {
    this.db.wipe(); this.wait = []; this.sum.clear(); this.people.clear(); this.hi.clear(); this.at = this.hiAt = null; // 지운 뒤에는 방송 번호가 다시 1부터 시작한다
    const to = this.dir && path.join(this.dir, 'backup'); if (to && fs.existsSync(to)) for (const f of fs.readdirSync(to)) if (COPY.test(f.replace(/\.tmp$/, ''))) fs.rmSync(path.join(to, f), { force: true });
  }
  recent() { const r = this.read(d => d.recent(), []); this.load(); return r; }
  // 앞선 방송의 기록. 채팅마다 DB를 훑으면 방송이 길어질수록 느려지므로 사람마다 한 번만 읽어 들고 있다가, 방송이 바뀌면 다시 읽는다. 읽지 못하면 null
  person(m) {
    if (this.db.b == null) return null; if (this.at !== this.db.b) { this.at = this.db.b; this.people.clear(); }
    const k = m.platform + '\n' + m.name; let x = this.people.get(k);
    if (!x) { const p = this.read(d => d.before(m), null); if (!p) return null; if (this.people.size >= 3000) this.people.delete(this.people.keys().next().value); this.people.set(k, x = { ...p, sums: null }); }
    return x;
  }
  seenBefore(m) { return this.person(m)?.visits > 0; }
  // 시청자 한 줄 정보. 선물 합계는 선물이 오면 다시 읽는다.
  about(m, my = 'ko', live = false) {
    const x = this.memory ? null : this.person(m); if (!x) return null;
    if (!x.sums || live && m.kind === 'gift') x.sums = this.read(d => d.given(m), null) || x.sums || [];
    const s = x.said, first = !x.visits; if (first && !x.known && !x.sums.length) return null;
    return { visits: first && !x.known ? 0 : x.visits + 1, sums: x.sums.map(g => ({ sum: g.sum, unit: g.unit, n: g.n })), said: s ? s.ko && s.tolang === my ? s.ko : s.text : '' }; // visits 0: 앞선 기록이 없어 처음인지 알 수 없다
  }
  usualLang(m) { return this.people.get(m.platform + '\n' + m.name)?.lang || ''; }
  greeted(m) { if (this.hiAt !== this.db.b) { this.hiAt = this.db.b; this.hi = new Set(this.read(d => d.greeted(), []).map(x => x.platform + '\n' + x.name)); } return this.hi.has(m.platform + '\n' + m.name); }
  past(my) { return this.read(d => d.past(my), []); }

  /* ---------- 이번 방송의 선물 합계 ---------- */
  // 상태를 보낼 때마다 DB를 훑지 않도록 들고 있는다. 아직 저장하지 못한 선물도 들어 있다.
  load() { const r = this.read(d => d.giftSums(), null); if (r) this.sum = new Map(r.map(x => [x.platform + '\n' + x.unit, x])); }
  count(m) {
    const [n, unit] = parseAmount(m.amount), k = m.platform + '\n' + unit, x = this.sum.get(k) || { platform: m.platform, unit, sum: null, n: 0 };
    x.n++; if (n != null) x.sum = (x.sum || 0) + n; this.sum.set(k, x);
  }
  gifts() { const by = (a, b) => a < b ? -1 : a > b ? 1 : 0; return [...this.sum.values()].sort((a, b) => b.n - a.n || by(a.platform, b.platform) || by(a.unit, b.unit)); }
  close() { this.flush(Infinity); clearTimeout(this.timer); try { this.db.close(); } catch {} }
}
