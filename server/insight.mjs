// 쌓인 DB만 보고 규칙으로 '다음 방송에 써먹을 것'을 계산한다. 모델은 쓰지 않는다.
// 있었던 일을 숫자와 함께 적을 뿐, 왜 그랬는지는 말하지 않는다. 표본이 적거나 차이가 우연과 구별되지 않으면 그렇다고 쓴다.
// 문장은 언어 파일의 hint.* 에 있다. 규칙마다 받는 w는 내 언어로 말하는 도구다.
import { topicName } from './db.mjs'; import { LANGS } from './lang.mjs'; import { Streaks } from '../public/js/streak.js'; import { words } from '../public/js/i18n.js';

export const MIN_B = 3, MIN_N = 20; // 방송 3번, 해당 채팅 20개부터 판단한다
const BEFORE = 5 * 60e3, SLOT = 15 * 60e3; // 선물 직전 5분, 시간대는 15분씩 센다
const SURE = 2.6; // 두 비율의 차이가 이만큼(표준오차의 배수) 벌어져야 다르다고 본다
const SKIP = new Set(['', 'other', 'rude', 'private', 'love']); // 다음 방송의 이야깃거리로 권하지 않을 주제

const langName = (w, k) => w.t(`lang.${k}`), topic = (w, k) => topicName(k, w.lang);
const slot = (w, h) => { const at = x => w.t(x % 24 < 12 ? 'hour.am' : 'hour.pm', { h: x % 24, h12: x % 12 || 12 }); return w.t('hint.slot', { a: at(h), b: at(h + 1) }); }; // 한 시간짜리 시간대의 이름
const dates = (w, a, b) => w.date(a) === w.date(b) ? [`${w.date(a)} ${w.clock(a)}`, `${w.date(b)} ${w.clock(b)}`] : [w.date(a), w.date(b)];
export function gap(n1, all1, n0, all0) { // 두 비율이 얼마나 뚜렷이 다른가. 양수면 앞쪽이 크다
  if (!all1 || !all0) return 0; const p = (n1 + n0) / (all1 + all0), se = Math.sqrt(p * (1 - p) * (1 / all1 + 1 / all0)); return se ? (n1 / all1 - n0 / all0) / se : 0;
}
const early = (w, b, n, why = '') => ({ status: 'early', text: w.t('hint.early'), basis: [why || w.t('hint.early.now', { b, n }), w.t('hint.early.need', { b: MIN_B, n: MIN_N })].join(w.t('gap')), data: { broadcasts: b, chats: n } });
const short = (b, n) => b < MIN_B || n < MIN_N;

/* ---------- 채팅이 많은 때 ---------- */
// 자주 방송한 시간대가 저절로 1등이 되지 않도록, 방송한 시간으로 나누어 비교한다.
function busiest(db, casts, w) {
  const H = Array.from({ length: 24 }, (_, h) => ({ h, n: 0, ms: 0, b: 0 }));
  for (const x of db.all(`SELECT CAST(ts/${SLOT} AS INTEGER) s, COUNT(*) n FROM messages WHERE kind='chat' GROUP BY s`)) H[new Date(x.s * SLOT).getHours()].n += x.n;
  for (const c of casts) {
    const mine = new Set(); for (let t = Math.floor(c.a / SLOT) * SLOT; t <= c.z; t += SLOT) { const h = new Date(t).getHours(); H[h].ms += Math.min(c.z, t + SLOT) - Math.max(c.a, t); mine.add(h); }
    for (const h of mine) H[h].b++;
  }
  const on = H.filter(x => x.n && x.ms >= 30 * 60e3), rate = x => x.n / x.ms * 3600e3, best = on.filter(x => !short(x.b, x.n)).sort((a, b) => rate(b) - rate(a))[0];
  if (!best) { const m = H.reduce((a, b) => b.n > a.n ? b : a); return early(w, Math.min(casts.length, m.b), m.n); }
  const rest = on.filter(x => x !== best).reduce((a, x) => ({ n: a.n + x.n, ms: a.ms + x.ms }), { n: 0, ms: 0 }), data = { hour: best.h, chats: best.n, broadcasts: best.b, perHour: rate(best), others: rest.ms ? rate(rest) : null };
  const v = { slot: slot(w, best.h), rate: Math.round(rate(best)), b: best.b, n: best.n };
  if (!rest.ms) return { status: 'flat', text: w.t('hint.time.only'), basis: w.t('hint.time.only.basis', v), data };
  const basis = w.t('hint.time.basis', { ...v, others: Math.round(rate(rest)) });
  return rate(best) >= rate(rest) * 1.2 ? { status: 'ok', text: w.t('hint.time.ok', v), basis, data } : { status: 'flat', text: w.t('hint.time.flat'), basis, data };
}

/* ---------- 늘거나 준 언어 ---------- */
// 방송 길이가 다르므로 횟수가 아니라 비율로 비교한다. 막 시작한 방송처럼 채팅이 20개가 안 되는 방송은 건너뛴다.
function langShift(db, casts, w) {
  const two = casts.filter(c => c.n >= MIN_N).slice(-2); if (two.length < 2) return early(w, casts.length, Math.max(0, ...casts.map(c => c.n)), two.length || casts.length < MIN_B ? '' : w.t('hint.lang.few', { n: MIN_N }));
  const [old, now] = two, L = {}, all = { [old.id]: 0, [now.id]: 0 };
  for (const x of db.all("SELECT b, lang k, COUNT(*) n, COUNT(DISTINCT platform||'/'||name) people FROM messages WHERE b IN (?,?) AND kind='chat' AND lang NOT IN ('none','') GROUP BY b, lang", old.id, now.id)) { (L[x.k] ||= { k: x.k, [old.id]: { n: 0, people: 0 }, [now.id]: { n: 0, people: 0 } })[x.b] = x; all[x.b] += x.n; }
  const rows = Object.values(L).map(x => ({ lang: x.k, before: x[old.id].n, after: x[now.id].n, peopleBefore: x[old.id].people, peopleAfter: x[now.id].people, z: gap(x[now.id].n, all[now.id], x[old.id].n, all[old.id]) }));
  const most = Math.max(0, ...rows.map(r => r.before + r.after)); if (short(casts.length, most)) return early(w, casts.length, most);
  const sure = rows.filter(r => r.before + r.after >= MIN_N && Math.abs(r.z) >= SURE).sort((a, b) => b.z - a.z), up = sure[0]?.z > 0 ? sure[0] : null, down = sure.at(-1)?.z < 0 ? sure.at(-1) : null;
  const [d0, d1] = dates(w, old.started, now.started), data = { from: old.id, to: now.id, up, down };
  const line = r => w.t('hint.lang.line', { lang: langName(w, r.lang), p0: w.pct(r.before, all[old.id]), p1: w.pct(r.after, all[now.id]), n0: r.before, n1: r.after, w0: r.peopleBefore, w1: r.peopleAfter });
  if (!up && !down) return { status: 'flat', text: w.t('hint.lang.flat'), basis: w.t('hint.lang.flat.basis', { d0, n0: all[old.id], d1, n1: all[now.id] }), data };
  return { status: 'ok', lang: (up || down).lang, text: w.t(up && down ? 'hint.lang.both' : up ? 'hint.lang.up' : 'hint.lang.down', { up: up && langName(w, up.lang), down: down && langName(w, down.lang) }), basis: [w.t('hint.lang.basis', { d0, d1 }), ...[up, down].filter(Boolean).map(line)].join(w.t('gap')), data };
}

/* ---------- 지나간 질문 ---------- */
// 답했는지는 화면에서 고른 답변으로만 안다. 내 언어로 온 채팅에는 고를 답변이 뜨지 않으므로 세지 않는다. 질문인지는 번역이 아니라 원문으로 가린다.
function missed(db, casts, w) {
  const rows = db.all(`SELECT topic k, COUNT(*) n, SUM(id NOT IN (SELECT m FROM used WHERE m IS NOT NULL)) miss FROM messages WHERE kind='chat' AND lang NOT IN ('none','') AND lang<>tolang AND is_question(text, lang) GROUP BY topic`).filter(x => !SKIP.has(x.k)).sort((a, b) => b.miss - a.miss || b.n - a.n);
  const top = rows.find(x => x.n >= MIN_N), most = Math.max(0, ...rows.map(x => x.n)); if (!top || casts.length < MIN_B) return early(w, casts.length, most);
  const data = { topic: top.k, questions: top.n, missed: top.miss }, v = { topic: topic(w, top.k), n: top.n, miss: top.miss }, basis = w.t('hint.missed.basis', v);
  return top.miss ? { status: 'ok', text: w.t('hint.missed.ok', v), basis, data } : { status: 'flat', text: w.t('hint.missed.flat'), basis, data };
}

/* ---------- 선물 직전에 하던 이야기 ---------- */
// 선물이 여러 번 겹쳐도 채팅 하나는 한 번만 센다. 평소에도 많은 이야기와 헷갈리지 않도록 나머지 시간과 비교한다.
function beforeGifts(db, casts, w) {
  const G = new Map(); let times = 0; for (const x of db.all("SELECT b, ts FROM messages WHERE kind='gift' ORDER BY b, ts")) { const a = G.get(x.b); if (!a) { G.set(x.b, [x.ts]); times++; } else { if (x.ts - a.at(-1) > BEFORE) times++; a.push(x.ts); } }
  const T = {}; let near = 0, far = 0, b, g, i;
  if (times) for (const x of db.all("SELECT b, ts, topic k FROM messages WHERE kind='chat' AND topic<>'' ORDER BY b, ts")) {
    if (x.b !== b) { b = x.b; g = G.get(b) || []; i = 0; } while (i < g.length && g[i] < x.ts) i++;
    const hit = i < g.length && g[i] - x.ts <= BEFORE, t = T[x.k] ||= { k: x.k, near: 0, far: 0 }; if (hit) { t.near++; near++; } else { t.far++; far++; }
  }
  const rows = Object.values(T).filter(x => !SKIP.has(x.k)).sort((a, b) => b.near - a.near), most = rows[0]; if (short(casts.length, most?.near || 0)) return early(w, casts.length, most?.near || 0);
  if (times < 3) return early(w, casts.length, most.near, w.t('hint.gift.few', { n: times }));
  const pick = rows.filter(x => x.near >= MIN_N && gap(x.near, near, x.far, far) >= SURE)[0], x = pick || most, data = { topic: x.k, near: x.near, nearAll: near, far: x.far, farAll: far, times };
  const v = { topic: topic(w, x.k), times, near, n: x.near, p: w.pct(x.near, near), q: w.pct(x.far, far) }, basis = w.t(far ? 'hint.gift.basis' : 'hint.gift.basis.only', v);
  return pick ? { status: 'ok', text: w.t('hint.gift.ok', v), basis, data } : { status: 'flat', text: w.t('hint.gift.flat'), basis, data };
}

/* ---------- 다시 오는 사람 ---------- */
// 마지막 방송에 처음 온 사람은 아직 다시 올 기회가 없었으므로 뺀다.
function returning(db, casts, w) {
  const P = new Map(), last = casts.at(-1)?.id, L = {};
  for (const x of db.all('SELECT platform, name, lang, COUNT(*) n, MIN(b) f, MAX(b) l FROM messages GROUP BY platform, name, lang')) { const k = x.platform + '/' + x.name, p = P.get(k) || { f: x.f, l: x.l, n: 0, lang: '' }; p.f = Math.min(p.f, x.f); p.l = Math.max(p.l, x.l); if (LANGS[x.lang] && x.n > p.n) { p.n = x.n; p.lang = x.lang; } P.set(k, p); }
  for (const x of db.all("SELECT lang k, COUNT(*) n FROM messages WHERE kind='chat' GROUP BY lang")) if (LANGS[x.k]) L[x.k] = { k: x.k, chats: x.n, people: 0, back: 0 };
  let people = 0, back = 0; for (const p of P.values()) { const l = L[p.lang]; if (!l || p.f === last) continue; const r = p.l > p.f; l.people++; people++; if (r) { l.back++; back++; } }
  const rows = Object.values(L).sort((a, b) => b.back - a.back || b.chats - a.chats), top = rows.find(x => x.chats >= MIN_N); if (!top || casts.length < MIN_B) return early(w, casts.length, Math.max(0, ...rows.map(x => x.chats)));
  if (top.back < 3) return early(w, casts.length, top.chats, w.t('hint.back.few', { n: top.back }));
  return { status: 'ok', lang: top.k, text: w.t('hint.back.ok', { lang: langName(w, top.k) }), basis: w.t('hint.back.basis', { people: top.people, n: top.back, p: w.pct(top.back, top.people), q: w.pct(back, people) }), data: { lang: top.k, people: top.people, back: top.back, chats: top.chats, allPeople: people, allBack: back } };
}

const RULES = [['time', busiest], ['lang', langShift], ['missed', missed], ['gift', beforeGifts], ['back', returning]];
export function insight(db, my = 'ko') {
  const w = words(my), casts = db.all("SELECT b.id, b.started, MIN(b.started, MIN(m.ts)) a, MAX(m.ts) z, SUM(m.kind='chat') n FROM broadcasts b JOIN messages m ON m.b=b.id GROUP BY b.id ORDER BY b.id").filter(c => c.n);
  return { broadcasts: casts.length, chats: casts.reduce((a, c) => a + c.n, 0), hints: RULES.map(([key, f]) => ({ key, label: w.t(`hint.${key}`), ...f(db, casts, w) })) };
}

/* ---------- 방송 두 개 비교 ---------- */
export function compare(db, a, b, my = 'ko') {
  const one = id => { const c = db.get('SELECT id, started FROM broadcasts WHERE id=?', id); if (!c) return null; const { total: t, langs, topics, gifts } = db.stats(id, my); return { ...c, ...t, per10: t.minutes >= 10 ? t.chats / t.minutes * 10 : null, langs, topics, gifts }; };
  const x = one(a), y = one(b); return x && y ? { a: x, b: y } : null;
}

/* ---------- 시청자 한 사람 ---------- */
export function viewer(db, platform, name) {
  const w = 'platform=? AND name=?', A = [platform, name], t = db.get(`SELECT COUNT(*) n, SUM(kind='chat') chats, SUM(kind='gift') gifts, COUNT(DISTINCT b) visits, MIN(ts) first, MAX(ts) last FROM messages WHERE ${w}`, ...A); if (!t.n) return null;
  const lang = db.all(`SELECT lang k FROM messages WHERE ${w} GROUP BY lang ORDER BY COUNT(*) DESC`, ...A).find(x => LANGS[x.k])?.k || 'none', s = new Streaks(), G = new Map();
  for (const m of db.all(`SELECT * FROM (SELECT id, ts, platform, name, text, ko, amount FROM messages WHERE ${w} AND kind='gift' ORDER BY ts DESC LIMIT 500) ORDER BY ts`, ...A)) { const g = s.add(m); if (g.id === m.id) G.set(m.id, { ts: m.ts, text: m.text, ko: m.ko, amount: m.amount, n: 1 }); else G.get(g.id).n = g.n; }
  return { platform, name, lang, chats: t.chats, gifts: t.gifts, visits: t.visits, first: t.first, last: t.last,
    sums: db.all(`SELECT platform, unit, SUM(num) sum, COUNT(*) n FROM messages WHERE ${w} AND kind='gift' GROUP BY unit ORDER BY n DESC`, ...A),
    said: db.all(`SELECT ts, b, lang, text, ko FROM messages WHERE ${w} AND kind='chat' ORDER BY ts DESC LIMIT 200`, ...A), given: [...G.values()].reverse().slice(0, 100) };
}
