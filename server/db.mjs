// 채팅·선물·고른 답변을 이 컴퓨터의 SQLite 파일에만 쌓는다.
import fs from 'node:fs'; import path from 'node:path';
import { intentOf } from './phrasebook.mjs'; import { isQuestion } from '../public/js/question.js'; import { parseAmount } from '../public/js/streak.js';
let Open; try { const { DatabaseSync } = await import('node:sqlite'); Open = f => new DatabaseSync(f); } catch { const B = (await import('better-sqlite3')).default; Open = f => new B(f); }
import { words } from '../public/js/i18n.js';
export const topicName = (k, my) => { const w = words(my), key = `topic.${k}`; return w.has(key) ? w.t(key) : k; }; // 주제 이름은 내 언어로 적는다
export { parseAmount };
export class DB {
  constructor(dir) {
    if (dir) fs.mkdirSync(dir, { recursive: true, mode: 0o700 }); this.db = Open(dir ? path.join(dir, 'live.db') : ':memory:');
    this.db.exec(`PRAGMA busy_timeout=2000; PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; PRAGMA foreign_keys=ON;
      CREATE TABLE IF NOT EXISTS broadcasts(id INTEGER PRIMARY KEY, started INTEGER NOT NULL, last INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS messages(id TEXT PRIMARY KEY, b INTEGER NOT NULL REFERENCES broadcasts(id) ON DELETE CASCADE, ts INTEGER, platform TEXT, name TEXT, lang TEXT, kind TEXT, text TEXT, ko TEXT, amount TEXT, num REAL, unit TEXT, topic TEXT);
      CREATE TABLE IF NOT EXISTS used(id INTEGER PRIMARY KEY, m TEXT, b INTEGER REFERENCES broadcasts(id) ON DELETE CASCADE, ts INTEGER, lang TEXT, text TEXT, ko TEXT, source TEXT);
      CREATE INDEX IF NOT EXISTS i1 ON messages(b, ts); CREATE INDEX IF NOT EXISTS i2 ON messages(platform, name); PRAGMA busy_timeout=100;`); // 켤 때만 오래 기다리고, 방송 중에는 화면이 멈추지 않게 바로 포기한다
    // tolang: ko 칸을 어떤 언어로 옮겼는지. 이 칸이 없던 파일의 기록은 모두 한국어로 번역한 것이다.
    for (const t of ['messages', 'used']) if (!this.db.prepare(`PRAGMA table_info(${t})`).all().some(c => c.name === 'tolang')) this.db.exec(`ALTER TABLE ${t} ADD COLUMN tolang TEXT NOT NULL DEFAULT 'ko'`);
    this.db.function('is_question', (text, lang) => isQuestion(text || '', lang) ? 1 : 0);
    this.country = undefined; // 내 정보의 사는 나라. 주제를 고를 때 쓴다
    this.made = new Map(); const p = s => this.db.prepare(s), cols = 'id,b,ts,platform,name,lang,kind,text,ko,amount,num,unit,topic';
    this.ins = p(`INSERT OR IGNORE INTO messages(${cols}) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`); this.put = p(`INSERT OR IGNORE INTO messages(${cols},tolang) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`); this.upd = p('UPDATE messages SET lang=?, ko=?, topic=?, tolang=? WHERE id=?'); this.touch = p('UPDATE broadcasts SET last=? WHERE id=?'); this.b = null;
  }
  sql(s) { let p = this.made.get(s); if (!p) { if (this.made.size > 100) this.made.clear(); this.made.set(s, p = this.db.prepare(s)); } return p; } // 같은 문장은 한 번만 준비한다
  all(s, ...a) { return this.sql(s).all(...a); } get(s, ...a) { return this.sql(s).get(...a); } run(s, ...a) { return this.sql(s).run(...a); } close() { this.db.close(); }
  newBroadcast(ts = Date.now()) { this.b = Number(this.run('INSERT INTO broadcasts(started,last) VALUES(?,?)', ts, ts).lastInsertRowid); return this.b; }
  current(ts) { // 1시간 넘게 조용했으면 새 방송으로 본다
    const l = this.get('SELECT * FROM broadcasts ORDER BY id DESC LIMIT 1'); if (!l || ts - l.last > 3600e3) return this.newBroadcast(ts); return this.b = l.id; }
  add(m) { const b = this.current(m.ts), [n, u] = m.kind === 'gift' ? parseAmount(m.amount) : [null, '']; this.put.run(m.id, b, m.ts, m.platform, m.name, m.lang, m.kind, m.text, m.ko, m.amount, n, u, '', m.to || 'ko'); this.touch.run(m.ts, b); }
  // 바로 읽기에 한 줄로 보여줄 시청자 기록. 앞선 방송의 것은 방송 중에 바뀌지 않으므로 before로 따로 읽어 들고 있는다.
  before(m) {
    const w = 'platform=? AND name=? AND b<?', A = [m.platform, m.name, this.b], said = this.get(`SELECT text, ko, tolang FROM messages WHERE ${w} AND kind='chat' AND text<>'' AND lang<>'none' AND topic<>'rude' ORDER BY ts DESC, rowid DESC LIMIT 1`, ...A);
    return { visits: this.get(`SELECT COUNT(DISTINCT b) n FROM messages WHERE ${w}`, ...A).n, said: said || null, lang: this.all(`SELECT lang k FROM messages WHERE ${w} AND lang NOT IN ('none','','en') GROUP BY lang ORDER BY COUNT(*) DESC LIMIT 1`, ...A)[0]?.k || '', known: !!this.get('SELECT 1 FROM broadcasts b WHERE b.id<? AND EXISTS(SELECT 1 FROM messages m WHERE m.b=b.id) LIMIT 1', this.b) }; // known: 견줄 앞선 방송이 있는지
  }
  given(m) { return this.all("SELECT unit, SUM(num) sum, COUNT(*) n FROM messages WHERE platform=? AND name=? AND kind='gift' GROUP BY unit ORDER BY n DESC, unit", m.platform, m.name); } // 지금까지 보낸 선물 합계
  greeted() { return this.all("SELECT DISTINCT m.platform, m.name FROM used u JOIN messages m ON m.id=u.m WHERE u.b=? AND u.source='hi'", this.b); } // 이번 방송에서 이름을 불러 반긴 사람
  translated(m) { this.upd.run(m.lang, m.ko, m.kind === 'gift' ? '' : intentOf(m, this.country), m.to || 'ko', m.id); }
  use(m, r, my = 'ko') { this.run('INSERT INTO used(m,b,ts,lang,text,ko,source,tolang) VALUES(?,?,?,?,?,?,?,?)', m.id, this.current(Date.now()), Date.now(), r.lang, r.text, r.plain || r.ko, r.hi ? 'hi' : r.by, my); }
  past(my = 'ko') { return this.all('SELECT ko FROM used WHERE tolang=? GROUP BY ko ORDER BY MAX(ts) DESC LIMIT 12', my).map(x => x.ko); } // 뜻이 내 언어로 적힌 것만
  broadcasts() { return this.all('SELECT b.id, b.started, b.last, (SELECT COUNT(*) FROM messages m WHERE m.b=b.id) chats FROM broadcasts b ORDER BY b.id DESC LIMIT 200'); }
  // 이번 방송의 최근 채팅과 선물. 채팅이 많아도 앞서 온 선물이 밀려나지 않게 따로 센다.
  recent(n = 500, now = Date.now()) {
    let b; try { b = this.current(now); } catch { const l = this.get('SELECT * FROM broadcasts ORDER BY id DESC LIMIT 1'); if (!l || now - l.last > 3600e3) return []; b = this.b = l.id; } // 쓸 수 없어도 읽어서 보여준다
    const some = w => this.all(`SELECT rowid r, id, ts, platform, name, lang, kind, text, ko, tolang "to", amount FROM messages WHERE b=? AND kind${w}'gift' ORDER BY ts DESC, rowid DESC LIMIT ?`, b, n), done = new Set(this.all('SELECT DISTINCT m FROM used WHERE b=?', b).map(x => x.m));
    return [...some('<>'), ...some('=')].sort((x, y) => x.ts - y.ts || x.r - y.r).map(({ r, ...m }) => done.has(m.id) ? { ...m, answered: true } : m);
  }
  giftSums() { return this.all("SELECT platform, unit, SUM(num) sum, COUNT(*) n FROM messages WHERE b=? AND kind='gift' GROUP BY platform, unit ORDER BY n DESC, platform, unit", this.b); } // 이번 방송의 선물 합계
  lastSeen() { return Object.fromEntries(this.all('SELECT platform, MAX(ts) ts FROM messages GROUP BY platform').map(x => [x.platform, x.ts])); } // 플랫폼마다 마지막 채팅 시각
  stats(b, my = 'ko') {
    const W = b ? 'b=?' : '1=1', A = b ? [b] : [], q = s => this.all(s.replaceAll('$W', W), ...A), one = s => this.get(s.replaceAll('$W', W), ...A);
    const span = one('SELECT MIN(ts) a, MAX(ts) z FROM messages WHERE $W'), step = b ? Math.max(60e3, Math.ceil(((span.z || 0) - (span.a || 0)) / 60 / 60e3) * 60e3) : 0;
    const prior = b ? 'EXISTS(SELECT 1 FROM messages p WHERE p.platform=messages.platform AND p.name=messages.name AND p.b<messages.b)' : 'EXISTS(SELECT 1 FROM messages p WHERE p.platform=messages.platform AND p.name=messages.name AND p.b<>messages.b)';
    return {
      total: { chats: one("SELECT COUNT(*) n FROM messages WHERE $W AND kind='chat'").n, people: one("SELECT COUNT(DISTINCT platform||'/'||name) n FROM messages WHERE $W").n, back: one(`SELECT COUNT(DISTINCT platform||'/'||name) n FROM messages WHERE $W AND ${prior}`).n, gifts: one("SELECT COUNT(*) n FROM messages WHERE $W AND kind='gift'").n, minutes: b ? Math.round(((span.z || 0) - (span.a || 0)) / 60e3) : 0, broadcasts: this.get('SELECT COUNT(DISTINCT b) n FROM messages').n },
      langs: q("SELECT lang k, COUNT(*) n, COUNT(DISTINCT platform||'/'||name) people FROM messages WHERE $W AND lang NOT IN ('none','') GROUP BY lang ORDER BY n DESC"),
      platforms: q("SELECT platform k, COUNT(*) n, COUNT(DISTINCT name) people FROM messages WHERE $W GROUP BY platform ORDER BY n DESC"),
      topics: q("SELECT topic k, COUNT(*) n FROM messages WHERE $W AND kind='chat' AND topic<>'' GROUP BY topic ORDER BY n DESC").map(x => ({ ...x, label: topicName(x.k, my) })),
      gifts: q("SELECT platform, unit, SUM(num) sum, COUNT(*) n FROM messages WHERE $W AND kind='gift' GROUP BY platform, unit ORDER BY n DESC"),
      givers: q("SELECT name, platform, unit, SUM(num) sum, COUNT(*) n FROM messages WHERE $W AND kind='gift' GROUP BY platform, name, unit ORDER BY n DESC, sum DESC LIMIT 8"),
      regulars: q("SELECT name, platform, MAX(lang) lang, COUNT(*) n, COUNT(DISTINCT b) visits FROM messages WHERE $W GROUP BY platform, name ORDER BY visits DESC, n DESC LIMIT 8"),
      used: q('SELECT ko, COUNT(*) n FROM used WHERE $W GROUP BY ko ORDER BY n DESC LIMIT 6'),
      line: b ? (() => { const r = this.all('SELECT CAST((ts-?)/? AS INTEGER) i, COUNT(*) n FROM messages WHERE b=? GROUP BY i', span.a || 0, step, b), n = span.z ? Math.floor((span.z - span.a) / step) + 1 : 0, o = Array.from({ length: n }, (_, i) => ({ t: span.a + i * step, n: 0 })); for (const x of r) if (o[x.i]) o[x.i].n = x.n; return { unit: step / 60e3, points: o }; })()
        : { unit: 'broadcast', points: this.all('SELECT b.started t, COUNT(m.id) n FROM broadcasts b LEFT JOIN messages m ON m.b=b.id GROUP BY b.id ORDER BY b.id').slice(-60) }
    };
  }
  // 후원 화면. 사람마다 플랫폼과 단위를 나눠 더하고, 받은 순서도 그대로 보여준다.
  giftBook(b) {
    const w = b ? 'AND b=?' : '', a = b ? [b] : [], G = "FROM messages WHERE kind='gift' " + w;
    const rows = this.all(`SELECT platform, name, unit, SUM(num) sum, COUNT(*) n, COUNT(DISTINCT b) visits, MAX(ts) last, MIN(ts) first ${G} GROUP BY platform, name, unit ORDER BY n DESC, sum DESC`, ...a), who = new Map();
    for (const r of rows) { const k = r.platform + '/' + r.name, x = who.get(k) || { platform: r.platform, name: r.name, n: 0, visits: 0, last: 0, first: Infinity, sums: [] }; x.n += r.n; x.visits = Math.max(x.visits, r.visits); x.last = Math.max(x.last, r.last); x.first = Math.min(x.first, r.first); x.sums.push({ sum: r.sum, unit: r.unit, n: r.n }); who.set(k, x); }
    return { total: this.get(`SELECT COUNT(*) n ${G}`, ...a).n, people: who.size, sums: this.all(`SELECT platform, unit, SUM(num) sum, COUNT(*) n ${G} GROUP BY platform, unit ORDER BY n DESC, platform, unit`, ...a),
      givers: [...who.values()].sort((x, y) => y.n - x.n || y.last - x.last).slice(0, 300), list: this.all(`SELECT ts, platform, name, lang, amount, text, ko ${G} ORDER BY ts DESC, rowid DESC LIMIT 500`, ...a) };
  }
  csv(b, gifts, my = 'ko') { const c = v => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replaceAll('"', '""') + '"'; }; const r = this.all(`SELECT b,ts,platform,name,lang,kind,text,ko,num,unit,topic,tolang FROM messages WHERE 1=1 ${b ? 'AND b=?' : ''} ${gifts ? "AND kind='gift'" : ''} ORDER BY ts`, ...(b ? [b] : [])); return `\ufeff${words(my).t('csv.head')}\n` + r.map(x => [x.b, new Date(x.ts).toISOString(), x.platform, x.name, x.lang, x.kind, x.text, x.ko, x.num, x.unit, x.topic && topicName(x.topic, my), x.tolang].map(c).join(',')).join('\n'); }
  wipe() { this.db.exec('DELETE FROM used; DELETE FROM messages; DELETE FROM broadcasts; VACUUM;'); this.b = null; }
}
