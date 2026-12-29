import { loadMine, blend } from './mine.mjs';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalize, toText, PLATFORMS } from './normalize.mjs';
import { startFallback } from './fallback.mjs'; import { Cross } from './cross.mjs';
import { Translator } from './translate.mjs';
import { suggest } from './phrasebook.mjs';
import { startSSN } from './ssn.mjs';
import { startRegion } from './region-tool.mjs'; import { NONAME } from './region.mjs'; import { callName, nameLang } from './names.mjs';
import { startDemo, seedHistory, demoAI, DEMO_PROFILE } from './demo.mjs';
import { Store } from './store.mjs';
import { Dupes } from './dupes.mjs';
import { insight, compare, viewer } from './insight.mjs';
import { askAI, hasProfile, safe, FIELDS } from './ai.mjs';
import { detect } from './lang.mjs';
import { chat as callModel, overview, choose, notice } from './models.mjs';
import { bench } from './bench.mjs';
import { startOperator, newToken, validToken, localize } from './operator.mjs';
import { MY, cleanCountry, myLang } from './mylang.mjs';
import { isQuestion } from '../public/js/question.js';
import { Streaks } from '../public/js/streak.js';
import { cleanChannels } from '../public/js/connect.js';
import { exportSettings, importSettings, guessLang } from './settings.mjs';
import { isNotice } from './notice.mjs'; import { nickSound } from './nick.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LOCAL = process.env.CONFIG_LOCAL || path.join(ROOT, 'config.local.json');
const read = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return {}; } };
const cfg = { ...read(path.join(ROOT, 'config.json')), ...read(LOCAL) };
if (process.env.DEMO || process.env.TRANSLATOR) cfg.translator = process.env.TRANSLATOR || 'mock';
// 사는 나라는 보낸 적이 없으면 전에 적은 것을 그대로 둔다. 비워서 보낸 것과 다르다.
const toProfile = b => ({ ...Object.fromEntries(Object.keys(FIELDS).map(k => [k, String(b[k] ?? '').slice(0, 3000)])), country: 'country' in b ? cleanCountry(b.country ?? '') : profile.country });
const PORT = Number(process.env.PORT || 4871);
const DEMO = !!process.env.DEMO, DATA = process.env.DATA_DIR || path.join(ROOT, 'data'), PF = path.join(DATA, 'profile.json');
const store = new Store(DEMO ? null : DATA, { onChange: () => send('state', status()) }), db = store.db; let profile = DEMO ? { ...DEMO_PROFILE } : read(PF);
// 처음 켠 사람에게만 시작 화면을 띄운다. 채팅 기록이 있거나, 설정이나 내 정보를 저장한 적이 있으면 쓰던 사람이다. 시작 화면을 하다가 껐으면(welcome이 true로 남음) 다음에 다시 띄운다.
const used = DEMO || store.memory || !!store.read(d => d.get('SELECT 1 FROM messages LIMIT 1'), true);
cfg.welcome = !used && (cfg.welcome === true || !fs.existsSync(LOCAL) && !fs.existsSync(PF));
if (DEMO) { seedHistory(db); db.newBroadcast(); }
const msgs = [], byId = new Map(), clients = new Set(), dupes = new Dupes(), cross = new Cross(), streaks = new Streaks();
const state = { ssn: 'off', demo: !!process.env.DEMO, since: Date.now(), seen: DEMO ? {} : store.read(d => d.lastSeen(), {}) }; // seen: 플랫폼마다 마지막 채팅을 받은 시각, since: 지금 세션으로 연결을 시작한 시각
cfg.channels = cleanChannels(cfg.channels) || {};
// 화면 설정. 정해 둔 값만 받는다.
const VIEW = { myLang: MY, dark: ['light', 'dark', 'auto'], size: ['s', 'm', 'l'], follow: ['all', 'ask', 'off'], alert: ['big', 'small', 'off'], time: [true, false], src: [true, false], flag: [true, false], lang: [true, false] };
const toView = (v, old) => Object.fromEntries(Object.entries(VIEW).map(([k, ok]) => [k, ok.includes(v?.[k]) ? v[k] : old[k]]));
cfg.view = toView(cfg.view, { myLang: 'ko', dark: 'light', size: 'm', follow: 'all', alert: 'big', time: true, src: true, flag: true, lang: true });
// 읽을 화면 구역마다 정한 플랫폼. 구역은 네 개까지다.
const AREAS = 4, toAreas = (v, old = []) => Array.from({ length: AREAS }, (_, i) => PLATFORMS.includes(v?.[i]) ? v[i] : old[i] || 'other');
cfg.areas = toAreas(cfg.areas);

const send = (event, data) => { const s = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`; for (const c of clients) if (c.writableLength > 4e6) { clients.delete(c); c.destroy(); } else c.write(s); operator.send(event, data); }; // 받아 가지 못하는 화면은 끊는다. 화면이 스스로 다시 붙어 새로 받는다
// 선물이 쏟아질 때 상태는 묶어서 보낸다.
let soon = null, told = 0; const tell = () => { soon ||= setTimeout(() => { soon = null; told = Date.now(); send('state', status()); }, Math.max(0, told + 250 - Date.now())); };
// 설정과 내 정보 저장. 다 쓴 뒤에 이름을 바꾸므로 디스크가 차도 전에 저장한 것이 깨지지 않는다. 못 쓰면 들고 있다가 다시 쓴다.
const unsaved = new Map(); let saver = null;
function put(f, o) { fs.mkdirSync(path.dirname(f), { recursive: true }); const tmp = f + '.tmp'; try { fs.writeFileSync(tmp, JSON.stringify(o, null, 2), { mode: 0o600 }); fs.renameSync(tmp, f); } catch (e) { try { fs.rmSync(tmp, { force: true }); } catch {} throw e; } }
function save(f, o) { try { put(f, o); unsaved.delete(f); } catch (e) { console.error('설정을 저장하지 못했습니다. 다시 시도합니다.', e.message); unsaved.set(f, o); saver ||= setTimeout(retrySave, 3000); saver.unref?.(); } }
function retrySave() { saver = null; for (const [f, o] of [...unsaved]) save(f, o); if (!unsaved.size) send('state', status()); }
const mine = DEMO ? null : loadMine(path.join(DATA, 'answers.json'));
// 준비된 답변을 고르고, 이름을 내 언어로 읽는 소리(sound)도 함께 적는다. 다시 온 사람에게는 이번 방송에서 한 번 불러 줄 때까지 이름을 부르는 답변을 먼저 낸다.
function ready(m) {
  const my = myLang(cfg), who = m.name === NONAME ? null : callName(m.name, nameLang(m.lang, store.usualLang(m)), my); m.sound = who && who.say !== who.text ? who.say : '';
  return safe(cfg, blend(mine, m, suggest(m, { my, country: cleanCountry(profile.country), call: m.back && who && !store.greeted(m) ? who : null, ok: r => safe(cfg, [r]).length > 0 }), { my, country: cleanCountry(profile.country) }));
}
const about = (m, live) => { m.about = m.name === NONAME ? null : store.about(m, myLang(cfg), live); }; // 화면에서 읽어 이름을 모르는 줄에는 기록을 붙이지 않는다
const again = new Set(); // again: 내 언어를 바꿔 다시 번역하는 채팅
const tr = new Translator(cfg, m => { const old = again.delete(m.id); m.replies = ready(m); if (m.status === 'done') store.translated(m); if (byId.has(m.id)) { send('patch', m); if (!old && m.status === 'done' && (m.kind === 'gift' ? streaks.get(m.id)?.id === m.id : isQuestion(m.text, m.lang))) wantAI(m); } }); // 연속 선물은 첫 선물에만 맞춤 답변을 만든다
// 내 언어나 사는 나라가 바뀌면 준비된 답변을 새로 고르고, 옛 언어로 만든 맞춤 답변은 치운다.
function renew() { store.db.country = cleanCountry(profile.country); for (const m of msgs) { if (isNotice(m)) continue; about(m); m.replies = m.replies.length || m.status === 'done' ? ready(m) : m.replies; send('patch', m); } }
function switchLang() { again.clear(); for (const m of msgs) if (m.status === 'done' && !isNotice(m)) again.add(m.id); renew(); tr.switchLang(msgs.filter(m => !isNotice(m))); for (const x of aiq.splice(0)) x.done?.({ error: 'busy' }); }
store.db.country = cleanCountry(profile.country);

// 맞춤 답변은 번역이 다 끝난 뒤 한 번에 하나씩. 스트리머가 직접 고른 채팅이 먼저다.
const aiq = []; let aiBusy = false;
function wantAI(m, first) {
  if (!m || m.lang === myLang(cfg) || m.lang === 'none' || !hasProfile(profile)) return; const mode = cfg.replyMode;
  if (job?.m === m && job.mode === mode && !job.done) { job.first ||= first; return; }
  if (m.replies.some(r => r.by === 'ai' && r.mode === mode)) return;
  const i = aiq.findIndex(x => x.m === m && x.mode === mode); if (i >= 0 && !first) return; const x = i >= 0 ? aiq.splice(i, 1)[0] : { m, mode }; // 줄 서 있던 채팅을 직접 고르면 맨 앞으로 옮긴다
  if (first) { x.first = true; aiq.unshift(x); yieldAI(); } else aiq.push(x); trimAI(); runAI();
}
let job = null; // 지금 만들고 있는 답변
// 새 채팅이 오면 번역이 먼저다. 아직 하나도 못 보여준 답변은 한 번만 멈추고 뒤에 다시 만든다. 직접 고른 채팅은 멈추지 않는다.
function yieldAI() { if (job && !job.first && !job.done && !job.shown && !job.again) { job.again = true; job.ctl.abort(); } }
// 밀리면 저절로 만들던 것 가운데 오래된 것부터 버린다. 화면은 새 채팅으로 넘어가 있다. 직접 고른 채팅만 남았으면 먼저 고른 것을 버린다.
const trimAI = () => { if (aiq.length <= 5) return; const i = aiq.findIndex(x => !x.first && !x.done); aiq.splice(i < 0 ? aiq.length - 1 : i, 1)[0].done?.({ error: 'busy' }); };
// 내 정보 화면의 시험. 채팅 목록과 기록에 넣지 않고 답변만 돌려준다.
let trying = false;
async function tryAI(b) {
  const text = toText(b.text, 200), lang = detect(text), p = b.profile && typeof b.profile === 'object' ? toProfile(b.profile) : profile;
  if (!text || lang === myLang(cfg) || lang === 'none') return { error: 'text' }; if (!hasProfile(p)) return { error: 'profile' }; if (trying) return { error: 'busy' };
  trying = true;
  try { return await new Promise(done => { aiq.unshift({ m: { name: '시청자', text, ko: toText(b.ko, 200), lang, amount: '' }, mode: 'native', profile: p, done }); trimAI(); runAI(); }); } finally { trying = false; }
}
const AI_WAIT = 8000; // 번역이 계속 밀려 있어도 이만큼 기다렸으면 답변을 하나 만든다
async function runAI() {
  if (aiBusy) return; aiBusy = true; let since = Date.now();
  while (aiq.length) { const x = aiq[0]; if (!x.done && !byId.has(x.m.id)) { aiq.shift(); continue; } // 지난 방송이나 화면에서 밀려난 채팅
    if (!x.first && !x.done && (tr.busy || tr.q.length) && Date.now() - since < AI_WAIT) { await new Promise(r => setTimeout(r, 150)); continue; }
    if (tr.busy || tr.q.length) x.again = true; // 기다린 끝에 시작한 답변은 다음 채팅이 와도 멈추지 않는다. 멈추면 또 처음부터 기다려야 한다
    aiq.shift(); const { m, mode, profile: p = profile, done } = x, my = myLang(cfg); job = x; x.ctl = new AbortController(); x.shown = false;
    const off = () => x.ctl.signal.aborted, show = (a, whole) => { a = safe(cfg, a); if (done || !a.length || my !== myLang(cfg) || off() && !whole) return; x.shown = true; m.replies = [...m.replies.filter(r => !(r.by === 'ai' && r.mode === mode)), ...a]; if (byId.has(m.id)) send('patch', m); };
    try { const a = safe(cfg, tr.mock ? demoAI(m, mode, my) : await askAI(cfg, m, p, store.past(my), mode, undefined, { onPart: show, signal: x.ctl.signal })); if (off() && !a.length) throw new Error('멈춤'); if (done) done({ answers: a }); else if (a.length && my === myLang(cfg)) { // 만드는 사이에 내 언어를 바꿨으면 버린다
 show(a, true); } state.ai = 'ok'; } catch { if (off()) { x.first ? aiq.unshift(x) : aiq.push(x); trimAI(); } else { state.ai = 'down'; done?.({ error: 'ai' }); } } job = null; since = Date.now(); }
  aiBusy = false;
}

// 속도 재기. 실제 채팅이 밀려 있으면 재지 않는다. 예시 채팅은 모델을 쓰지 않으므로 상관없다.
let timing = null;
const crowded = () => !tr.mock && (tr.busy || tr.q.length > 0 || aiBusy || aiq.length > 0);
const runBench = () => timing ||= bench(cfg, profile, crowded).finally(() => { timing = null; send('state', status()); }); // 두 번 누르면 같은 결과를 함께 받는다

export function ingest(raw, linked = true) { // linked: 연결한 채팅창에서 온 글. 화면에서 읽은 줄은 연결 확인에 쓰지 않는다
  const m = normalize(raw); if (!m) return null;
  if (linked) { const first = !(state.seen[m.platform] >= state.since); state.seen[m.platform] = m.ts; if (first) send('state', status()); } // 연결 뒤 첫 채팅은 연결 화면에 바로 알린다
  if (dupes.has(raw, m) || cross.has(m, !linked)) return null; // 연결과 화면에서 같은 채팅이 두 번 나오지 않게 한다
  cfg.welcome = false; m.lang = detect(m.text); m.to = myLang(cfg); const quiet = m.notice = isNotice(m); if (quiet) m.status = 'done'; if (m.name !== NONAME) m.nick = nickSound(m.name, m.lang); if (store.add(m)) fresh(); // 오래 조용하다가 새 방송으로 넘어가면 화면도 새로 시작한다
  m.back = m.name !== NONAME && store.seenBefore(m); about(m, true); hold(m); if (m.kind === 'gift') streaks.add(m); send('message', m); if (m.kind === 'gift') tell(); if (!quiet) { tr.push(m); if (tr.busy) yieldAI(); } return m;
}
// 화면에 다시 보여 줄 것. 채팅과 선물을 따로 세어, 채팅이 몰려도 앞서 온 선물이 남는다.
const LIMIT = 500, held = { chat: 0, gift: 0 };
function hold(m) {
  const kind = m.kind === 'gift' ? 'gift' : 'chat'; msgs.push(m); byId.set(m.id, m);
  if (++held[kind] > LIMIT) { const [{ id }] = msgs.splice(msgs.findIndex(x => (x.kind === 'gift') === (kind === 'gift')), 1); held[kind]--; byId.delete(id); streaks.drop(id); }
}
function fresh() { tr.forget(); if (job && !job.done) job.ctl.abort(); msgs.length = held.chat = held.gift = 0; byId.clear(); streaks.clear(); send('reset', {}); }
// 채팅이 연결되면 모델을 미리 메모리에 올려, 첫 채팅이 몇 초씩 늦지 않게 한다.
let warmed = 0;
function warmUp() { if (tr.mock || Date.now() - warmed < 36e5) return; warmed = Date.now(); for (const role of ['translate', 'reply']) callModel(cfg, role, { temperature: 0, maxTokens: 1, timeoutMs: 60000, messages: () => [{ role: 'user', content: 'hi' }] }).catch(() => { warmed = 0; }); }
const ssn = startSSN(ingest, s => { if (s === 'connected') warmUp(); state.ssn = s; fallback.link(s); });
const region = startRegion({ bin: process.env.REGION_BIN || path.join(ROOT, '.build', 'region'), custom: !!process.env.REGION_BIN, files: Array.from({ length: AREAS }, (_, i) => path.join(DATA, i ? `region-${i + 1}.json` : 'region.json')), onChat: (m, i) => ingest({ ...m, type: cfg.areas[i] }, false), onState: () => send('state', status()) });
const fallback = startFallback({ region, onState: () => send('state', status()), wait: Number(process.env.FALLBACK_MS) || 20000 }); // FALLBACK_MS는 시험용이다
const readScreen = () => { if (!DEMO) fallback.set({ always: cfg.region === true, auto: cfg.fallback === true }); };
const status = () => ({ ...state, welcome: cfg.welcome, region: region.status, screen: { fallback: cfg.fallback === true, state: fallback.status, need: region.need, cpu: region.cpu, areas: region.areas.map((a, i) => ({ platform: cfg.areas[i], ...a })) }, operator: operator.status, translator: tr.mock ? 'demo' : tr.ok === false ? 'down' : tr.ok ? 'ok' : 'idle', lastMs: tr.lastMs, queue: tr.q.length, hasSession: !!cfg.ssnSession, replyMode: cfg.replyMode, concept: cfg.concept, name: profile.name || '', profile: hasProfile(profile), modelNotice: notice(cfg), sound: cfg.sound === true, view: cfg.view, channels: Object.keys(cfg.channels).filter(k => cfg.channels[k]), gifts: store.gifts(), saving: store.state === 'ok' && unsaved.size ? 'retrying' : store.state });
const json = (res, code, o) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(o)); };
const body = req => new Promise((ok, no) => { let b = ''; req.setEncoding('utf8'); req.on('data', d => { b += d; if (b.length > 1e5) { no(new Error('too big')); req.destroy(); } }); req.on('end', () => { try { ok(JSON.parse(b)); } catch (e) { no(e); } }); });
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.woff2': 'font/woff2' };

// 운영자의 '이 채팅 읽어줘'. 표시한 시각을 채팅에 적어 보내면 스트리머 화면이 바로 읽기에 띄운다.
function mark(id, on) {
  let m = byId.get(id); if (!m) return false; if (m.kind === 'gift') m = byId.get(streaks.get(id)?.id) || m; // 연속 선물은 첫 선물 한 줄로 보인다
  if (on ? m.wanted || m.answered : !m.wanted) return true;
  if (on) m.wanted = Date.now(); else delete m.wanted; send('patch', m); return true;
}
// 운영자 접속은 기본이 꺼짐이고, 켰을 때만 와이파이 주소에 따로 연다. OPERATOR_HOST와 OPERATOR_PORT는 시험용이다.
const operator = startOperator({ port: Number(process.env.OPERATOR_PORT || PORT), host: process.env.OPERATOR_HOST || '', pub: path.join(ROOT, 'public'), list: () => msgs, mark, body, onState: () => send('state', status()),
  state: () => ({ concept: cfg.concept, lang: myLang(cfg), live: DEMO || state.ssn === 'connected' || region.status.state === 'on' }) });

// 받은 설정을 반영하고 저장한다. 설정 화면과 설정 가져오기가 함께 쓴다. 틀린 값이 있으면 [400, 이유]를 돌려준다.
async function configure(b) {
  const channels = 'channels' in b ? cleanChannels(b.channels) : {}; if (!channels) return [400, { error: 'channel' }];
  let models = {};
  if ('model' in b || 'replyModel' in b || 'oneModel' in b) { models = await choose(cfg, b); if (!models) return [400, { error: 'model' }]; tr.reset(); send('state', status()); }
  if (typeof b.ssnSession === 'string' && /^[\w-]{0,80}$/.test(b.ssnSession)) cfg.ssnSession = b.ssnSession;
  cfg.channels = { ...cfg.channels, ...channels };
  if (['native', 'easy'].includes(b.replyMode)) cfg.replyMode = b.replyMode;
  if ([1, 2, 3].includes(b.concept)) cfg.concept = b.concept;
  if (b.welcome === false) cfg.welcome = false;
  if (b.view && typeof b.view === 'object') { const was = myLang(cfg); cfg.view = toView(b.view, cfg.view); send('state', status()); if (myLang(cfg) !== was) switchLang(); }
  if (Array.isArray(b.areas)) { cfg.areas = toAreas(b.areas, cfg.areas); send('state', status()); }
  if (typeof b.region === 'boolean' || typeof b.fallback === 'boolean') { // 늘 읽기와 끊겼을 때만 읽기는 하나만 켜진다
    if (typeof b.region === 'boolean') { cfg.region = b.region; if (b.region) cfg.fallback = false; }
    if (typeof b.fallback === 'boolean') { cfg.fallback = b.fallback; if (b.fallback) cfg.region = false; }
    readScreen(); send('state', status());
  }
  if (typeof b.sound === 'boolean') { cfg.sound = b.sound; send('state', status()); }
  if (typeof b.operator === 'boolean' && b.operator !== operator.status.on) await operator.set(b.operator ? newToken() : ''); // 켤 때마다 새 링크
  save(LOCAL, { ...(unsaved.get(LOCAL) || read(LOCAL)), ssnSession: cfg.ssnSession, channels: cfg.channels, replyMode: cfg.replyMode, concept: cfg.concept, view: cfg.view, sound: cfg.sound === true, region: cfg.region === true, fallback: cfg.fallback === true, areas: cfg.areas, operator: operator.token, welcome: cfg.welcome, ...models });
  if (!process.env.DEMO && 'ssnSession' in b) { state.since = Date.now(); ssn.connect(cfg.ssnSession); } return [200, status()];
}
// 이 컴퓨터에 없는 모델은 빼고 나머지를 가져온다. noModel로 알린다.
async function bring(f) {
  const b = importSettings(f); if (!b) return [400, { error: 'file' }];
  const [code, r] = await configure(b); if (r.error !== 'model') return [code, r];
  const { model, replyModel, oneModel, ...rest } = b, [c, r2] = await configure(rest); return [c, { ...r2, noModel: true }];
}

const server = http.createServer(async (req, res) => {
  try {
    const host = (req.headers.host || '').replace(/:\d+$/, ''), u = new URL(req.url, 'http://x');
    if (!['127.0.0.1', 'localhost'].includes(host)) return json(res, 403, { error: 'host' });
    res.setHeader('content-security-policy', "default-src 'self'; img-src 'self' https: data:; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-ancestors 'self'");
    res.setHeader('cache-control', 'no-store');
    if (u.pathname === '/health') return json(res, 200, { ok: true, ...status() });
    if (u.pathname === '/api/messages') return json(res, 200, msgs);
    if (u.pathname === '/api/events') { res.writeHead(200, { 'content-type': 'text/event-stream' }); res.write(`event: state\ndata: ${JSON.stringify(status())}\n\n`); clients.add(res); req.on('close', () => clients.delete(res)); return; }
    const bq = Number(u.searchParams.get('b')) || 0;
    if (req.method === 'GET' && u.pathname === '/api/stats') return json(res, 200, { demo: DEMO, my: myLang(cfg), ...db.stats(bq, myLang(cfg)) });
    if (req.method === 'GET' && u.pathname === '/api/broadcasts') return json(res, 200, db.broadcasts());
    if (req.method === 'GET' && u.pathname === '/api/gifts') return json(res, 200, { demo: DEMO, ...db.giftBook(bq) });
    if (req.method === 'GET' && u.pathname === '/api/gifts.csv') { res.writeHead(200, { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': 'attachment; filename="live-gifts.csv"' }); return res.end(db.csv(bq, true, myLang(cfg))); }
    if (req.method === 'GET' && u.pathname === '/api/insight') return json(res, 200, insight(db, myLang(cfg)));
    if (req.method === 'GET' && u.pathname === '/api/compare') { const r = compare(db, bq, Number(u.searchParams.get('to')) || 0, myLang(cfg)); return json(res, r ? 200 : 404, r || {}); }
    if (req.method === 'GET' && u.pathname === '/api/viewer') { const r = viewer(db, u.searchParams.get('platform') || '', u.searchParams.get('name') || ''); return json(res, r ? 200 : 404, r || {}); }
    if (req.method === 'GET' && u.pathname === '/api/profile') return json(res, 200, profile);
    if (req.method === 'GET' && u.pathname === '/api/channels') return json(res, 200, cfg.channels);
    if (req.method === 'GET' && u.pathname === '/api/operator') return json(res, 200, { on: operator.status.on, link: operator.link });
    if (req.method === 'GET' && u.pathname === '/api/models') return json(res, 200, await overview(cfg));
    if (req.method === 'GET' && u.pathname === '/api/export.csv') { res.writeHead(200, { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': 'attachment; filename="live-chat.csv"' }); return res.end(db.csv(bq, false, myLang(cfg))); }
    if (req.method === 'GET' && u.pathname === '/api/settings.json') { res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'content-disposition': 'attachment; filename="live-chat-settings.json"' }); return res.end(JSON.stringify(exportSettings(cfg), null, 2)); }
    if (req.method === 'POST') {
      const o = req.headers.origin; // 다른 웹사이트가 몰래 보내는 요청 차단
      if ((o && o !== `http://${req.headers.host}`) || !/^application\/json/.test(req.headers['content-type'] || '')) return json(res, 403, { error: 'origin' });
      const b = await body(req);
      if (u.pathname === '/api/ingest') { const m = ingest(b); return json(res, 200, { ok: true, id: m?.id || null }); }
      if (u.pathname === '/api/config') return json(res, ...await configure(b));
      if (u.pathname === '/api/settings') return json(res, ...await bring(b));
      if (u.pathname === '/api/profile') {
        const was = cleanCountry(profile.country); profile = toProfile(b);
        if (!DEMO) save(PF, profile);
        for (const m of msgs) m.replies = m.replies.filter(r => r.by !== 'ai'); if (cleanCountry(profile.country) !== was) renew(); send('state', status()); return json(res, 200, { ok: true });
      }
      if (u.pathname === '/api/region/select') return json(res, 200, DEMO ? { error: 'demo' } : await region.select(b.slot));
      if (u.pathname === '/api/region/remove') return json(res, 200, DEMO ? { error: 'demo' } : region.remove(b.slot));
      if (u.pathname === '/api/bench') return json(res, 200, await runBench());
      if (u.pathname === '/api/try') return json(res, 200, await tryAI(b));
      if (u.pathname === '/api/suggest') { wantAI(byId.get(b.id), true); return json(res, 200, { ok: true }); }
      if (u.pathname === '/api/used') { const m = byId.get(b.id), r = m?.replies.find(r => r.text === b.text); if (r) { store.use(m, r, myLang(cfg)); m.answered = true; send('patch', m); } return json(res, 200, { ok: !!r }); }
      if (u.pathname === '/api/translate') { const m = byId.get(b.id); if (m && ['failed', 'skipped'].includes(m.status)) { m.status = 'pending'; send('patch', m); tr.push(m, true); } return json(res, 200, { ok: true }); }
      if (u.pathname === '/api/broadcast') { store.newBroadcast(); fresh(); send('state', status()); return json(res, 200, { ok: true }); }
      if (u.pathname === '/api/wipe' && ['wipe', '삭제'].includes(b.confirm)) { store.wipe(); state.seen = {}; fresh(); send('state', status()); return json(res, 200, { ok: true }); }
      return json(res, 404, {});
    }
    const pub = path.join(ROOT, 'public'), f = path.normalize(path.join(pub, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname)));
    if (!f.startsWith(pub + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) return json(res, 404, {});
    if (cfg.welcome && f === path.join(pub, 'index.html') && !fs.existsSync(LOCAL)) cfg.view.myLang = guessLang(req.headers['accept-language']) || myLang(cfg); // 처음 켠 사람은 브라우저의 언어로 시작한다
    if (path.extname(f) === '.html') { const s = localize(f, myLang(cfg)); res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return res.end(s); }
    res.writeHead(200, { 'content-type': (MIME[path.extname(f)] || 'application/octet-stream') + (/\.(png|woff2)$/.test(f) ? '' : '; charset=utf-8') }); fs.createReadStream(f).on('error', () => res.destroy()).pipe(res);
  } catch { if (!res.headersSent) json(res, 400, { error: 'bad request' }); }
});
server.on('error', e => { console.error(e.code === 'EADDRINUSE' ? `이미 켜져 있습니다. http://localhost:${PORT} 를 열어 주세요` : e.message); process.exit(1); });
server.listen(PORT, '127.0.0.1', () => { console.log(`http://localhost:${PORT}`); if (validToken(cfg.operator)) operator.set(cfg.operator); });
// 방송 중에는 예상 못 한 오류 하나로 꺼지지 않는다.
for (const e of ['uncaughtException', 'unhandledRejection']) process.on(e, x => console.error('오류를 넘기고 계속합니다.', x));
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => { for (const [f, o] of unsaved) try { put(f, o); } catch {} store.close(); process.exit(0); });
setInterval(() => send('state', status()), 5000).unref();
if (!DEMO) for (const r of store.recent()) { const m = { ...r, avatar: '', status: r.ko || !r.text ? 'done' : 'skipped', back: r.name !== NONAME && store.seenBefore(r), replies: [] }; about(m); m.notice = isNotice(m); if (m.notice) m.status = 'done'; else m.replies = ready(m); if (m.name !== NONAME) m.nick = nickSound(m.name, m.lang); hold(m); if (m.kind === 'gift') streaks.add(m); }
if (cfg.region === true || cfg.fallback === true) readScreen();
if (process.env.DEMO) startDemo(ingest); else if (cfg.ssnSession) ssn.connect(cfg.ssnSession);
