// 이 컴퓨터의 모델 서버(Ollama, LM Studio 같은 OpenAI 호환 서버)를 찾고 부른다. 번역과 답변은 모두 여기를 거친다.
// 모델을 내려받는 호출은 만들지 않는다.
import { words } from '../public/js/i18n.js';
const OLLAMA = 'http://127.0.0.1:11434', OPENAI = 'http://127.0.0.1:1234/v1', LIMIT = 8e9;
const NUM_CTX = 4096; // 두 일에 같은 모델을 쓸 때 메모리에 두 번 올라가지 않도록 하나로 둔다.
const PRE = 'openai::'; // OpenAI 호환 서버의 모델은 이 말을 앞에 붙여 저장한다. 붙지 않은 이름은 Ollama 모델이다.
const ref = id => id.startsWith(PRE) ? { id, name: id.slice(PRE.length), server: 'openai' } : { id, name: id, server: 'ollama' };

export function isLocal(url) {
  try { const u = new URL(url); return /^https?:$/.test(u.protocol) && ['127.0.0.1', 'localhost'].includes(u.hostname) && !u.username && !u.password; } catch { return false; }
}
function base(cfg, server) {
  const u = String(server === 'openai' ? cfg.openaiUrl || OPENAI : cfg.ollamaUrl || OLLAMA).replace(/\/+$/, '');
  if (!isLocal(u)) throw Object.assign(new Error('이 컴퓨터 주소만 쓸 수 있습니다'), { outside: true });
  return u;
}
async function getJson(url) {
  const r = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(3000) });
  if (!r.ok) throw new Error('list ' + r.status);
  return r.json();
}

/* ---------- 목록 ---------- */
const EMBED = /embed|minilm|rerank|(^|[/_-])(bge|gte|e5)[-_]/i;
const usable = m => !EMBED.test(m.name) && !/embed/i.test(m.type || '') && !/bert/i.test(m.family || '') && !(m.caps?.length && !m.caps.includes('completion'));
async function ollamaList(cfg) {
  const { models } = await getJson(base(cfg, 'ollama') + '/api/tags');
  // cloud 모델은 목록에는 보여도 채팅을 바깥 서버로 보내므로 뺀다.
  return (models || []).map(x => ({ ...x, name: x.name || x.model })).filter(x => x.name && !x.remote_host && !x.remote_model && !/[:-]cloud$/.test(x.name))
    .map(x => ({ ...ref(x.name), size: x.size || 0, family: x.details?.family, caps: x.capabilities }));
}
async function openaiList(cfg) {
  const u = base(cfg, 'openai'), data = (await getJson(u + '/models')).data || [];
  // 저장 용량은 OpenAI 형식에 없어 LM Studio 전용 목록에서 가져온다. 없으면 모르는 채로 둔다.
  const more = new Map(); if (data.length) try { for (const x of (await getJson(new URL('/api/v1/models', u))).models || []) more.set(x.key, x); } catch { /* 용량 모름 */ }
  return data.filter(x => x.id).map(x => ({ ...ref(PRE + x.id), size: more.get(x.id)?.size_bytes || x.meta?.size || 0, type: more.get(x.id)?.type || x.type }));
}
export async function listModels(cfg) {
  const r = await Promise.allSettled([ollamaList(cfg), openaiList(cfg)]);
  return { at: Date.now(), models: r.flatMap(x => x.value || []).filter(usable).map(({ id, name, server, size }) => ({ id, name, server, size })), outside: r.some(x => x.reason?.outside) };
}

/* ---------- 고르기 ---------- */
export const isTG = name => /translategemma/i.test(name);
const RANK = { translate: [isTG, n => /qwen/i.test(n)], reply: [n => /qwen/i.test(n), n => /gemma/i.test(n) && !isTG(n)] };
const rank = (role, n) => { const i = RANK[role].findIndex(f => f(n)); return i < 0 ? 9 : i; };
// 용량을 모르면 이름에 적힌 크기(예: 70b)로 큰 모델을 거른다.
const fits = m => m.size ? m.size <= LIMIT : !(Number(m.name.match(/(\d+(?:\.\d+)?)b(?![a-z])/i)?.[1]) > 12);
export const autoPick = (models, role) => models.filter(fits).sort((a, b) => rank(role, a.name) - rank(role, b.name) || (a.size || 1e15) - (b.size || 1e15))[0] || null;

const mem = new WeakMap();
const st = cfg => { if (!mem.has(cfg)) mem.set(cfg, { list: null, wait: null, noThink: new Set() }); return mem.get(cfg); };
export function refresh(cfg) { const s = st(cfg); return s.wait ||= listModels(cfg).then(l => s.list = l).finally(() => { s.wait = null; }); }
const chosen = (cfg, role) => (cfg.oneModel || role === 'translate' ? cfg.model : cfg.replyModel) || '';
const has = (list, id) => list.models.some(m => m.id === id);
const auto = (cfg, role) => autoPick(st(cfg).list?.models || [], cfg.oneModel ? 'reply' : role);
// 지금 쓰는 모델. 고른 것이 있으면 그것, 없거나 사라졌으면 자동. 목록을 아직 읽지 않았으면 고른 것만 안다.
export function current(cfg, role) {
  const id = chosen(cfg, role), { list } = st(cfg);
  if (id && !list) return ref(id);
  return id && list.models.find(m => m.id === id) || auto(cfg, role);
}
async function resolve(cfg, role) {
  const s = st(cfg), id = chosen(cfg, role);
  // 고른 모델을 잘 쓰고 있으면 목록을 다시 읽지 않는다. 자동이거나 사라진 상태면 가끔 다시 본다.
  const settled = id && (!s.list || has(s.list, id));
  if (!settled && (!s.list || Date.now() - s.list.at > (s.list.models.length ? 60000 : cfg.retryMs || 5000))) await refresh(cfg);
  const m = current(cfg, role); if (!m) throw new Error('no model');
  return m;
}
export function notice(cfg) {
  const { list } = st(cfg); if (!list) return '';
  const out = [], tr = current(cfg, 'translate'), r = current(cfg, 'reply'), { t } = words(cfg.view?.myLang || 'ko');
  if (list.outside) out.push(t('notice.outside'));
  if (!list.models.length) out.push(t('notice.none'));
  else if (!tr || !r) out.push(t('notice.big'));
  else for (const [id, now, what] of cfg.oneModel ? [[cfg.model, tr, 'both']] : [[cfg.model, tr, 'translate'], [cfg.replyModel, r, 'reply']])
    if (id && !has(list, id)) out.push(t(`notice.gone.${what}`, { name: ref(id).name, now: now.name }));
  return out.join(t('gap'));
}
// 설정 화면에 보일 내용
export async function overview(cfg) {
  const { models } = await refresh(cfg);
  return { models, model: cfg.model || '', replyModel: cfg.replyModel || '', one: !!cfg.oneModel, auto: { translate: auto(cfg, 'translate')?.name || '', reply: auto(cfg, 'reply')?.name || '' }, notice: notice(cfg) };
}
// 고른 값을 cfg에 바로 반영하고 저장할 값을 돌려준다. 목록에 없는 모델이 섞이면 아무것도 바꾸지 않고 null.
export async function choose(cfg, b) {
  const next = {};
  for (const k of ['model', 'replyModel']) if (k in b) next[k] = b[k];
  if (typeof b.oneModel === 'boolean') next.oneModel = b.oneModel;
  const ids = [next.model, next.replyModel].filter(x => x !== undefined && x !== '');
  if (ids.length) { const list = await refresh(cfg); if (!ids.every(id => has(list, id) || id === cfg.model || id === cfg.replyModel)) return null; }
  return Object.assign(cfg, next) && next;
}

/* ---------- 부르기 ---------- */
export const stripThink = s => String(s ?? '').replace(/<think(?:ing)?>[\s\S]*?<\/think(?:ing)?>/gi, '').replace(/^[\s\S]*<\/think(?:ing)?>/i, '').replace(/<think(?:ing)?>[\s\S]*$/i, '').trim();

const KEEP_ALIVE = '2h'; // 방송 중에 모델이 메모리에서 내려가면 다시 올리느라 몇 초가 더 걸린다
// 나오는 대로 읽는다. 한 줄에 JSON 하나(Ollama)와 'data:' 줄(OpenAI 호환)을 모두 받고, 한 번에 온 보통 JSON도 받는다.
async function readStream(r, onText) {
  const d = new TextDecoder(); let buf = '', all = '', full = '', got = false;
  const piece = line => { const s = line.replace(/^data:\s*/, '').trim(); if (!s || s === '[DONE]') return; let j; try { j = JSON.parse(s); } catch { return; } if (j.error) throw new Error('stream'); const c = j.message?.content ?? j.choices?.[0]?.delta?.content ?? j.choices?.[0]?.message?.content; if (typeof c === 'string') { got = true; if (c) { full += c; onText(stripThink(full)); } } };
  for await (const c of r.body) { const t = d.decode(c, { stream: true }); all += t; buf += t; let i; while ((i = buf.indexOf('\n')) >= 0) { piece(buf.slice(0, i)); buf = buf.slice(i + 1); } }
  piece(buf); if (!got) piece(all.replace(/\n/g, ' ')); return full;
}

// quiet: 생각하는 과정을 끄는 설정을 함께 보낸다.
function request(m, o, quiet) {
  const messages = o.messages(m.name);
  if (m.server === 'ollama') return ['/api/chat', { model: m.name, stream: !!o.onText, ...(quiet && { think: false }), keep_alive: o.keepAlive || KEEP_ALIVE, ...(o.schema && { format: o.schema }), options: { temperature: o.temperature, num_ctx: NUM_CTX, num_predict: o.maxTokens }, messages }];
  if (quiet && /qwen-?3(?![.\d])/i.test(m.name)) messages[0] = { ...messages[0], content: messages[0].content + '\n/no_think' };
  return ['/chat/completions', { model: m.name, stream: !!o.onText, ...(quiet && { reasoning_effort: 'none', chat_template_kwargs: { enable_thinking: false } }), temperature: o.temperature, max_tokens: o.maxTokens, ...(o.schema && { response_format: { type: 'json_schema', json_schema: { name: 'answers', strict: true, schema: o.schema } } }), messages }];
}
async function callModel(cfg, m, o) {
  const url = base(cfg, m.server), { noThink } = st(cfg), limit = AbortSignal.timeout(o.timeoutMs || 20000), signal = o.signal ? AbortSignal.any([limit, o.signal]) : limit;
  for (let quiet = !isTG(m.name) && !noThink.has(m.id); ; quiet = false) {
    const [path, body] = request(m, o, quiet); let r;
    try { r = await fetch(url + path, { method: 'POST', redirect: 'error', headers: { 'content-type': 'application/json' }, signal, body: JSON.stringify(body) }); }
    catch (e) { if (e instanceof TypeError) e.gone = true; throw e; } // 연결이 안 됨. 시간 초과는 여기에 들지 않는다.
    if (r.ok) {
      const j = o.onText ? null : await r.json(), out = stripThink(o.onText ? await readStream(r, o.onText) : m.server === 'ollama' ? j.message?.content : j.choices?.[0]?.message?.content);
      if (!out) throw new Error('empty');
      return out;
    }
    const why = await r.text(), gone = r.status === 404 || /model.{0,200}(not found|does not exist|not_found)/is.test(why);
    if (quiet && !gone && ([400, 422].includes(r.status) || /think|reasoning/i.test(why))) { noThink.add(m.id); continue; }
    throw Object.assign(new Error(`${m.server} ${r.status}`), { gone });
  }
}
// role은 translate 또는 reply. 모델이 사라졌으면 목록을 다시 읽고 다른 모델로 이어서 부른다.
export async function chat(cfg, role, o) {
  const tried = new Set();
  for (let last; ;) {
    const m = await resolve(cfg, role).catch(e => { throw last || e; }); if (tried.has(m.id)) throw last;
    try { return await callModel(cfg, m, o); } catch (e) { if (!e.gone) throw e; last = e; tried.add(m.id); await refresh(cfg); }
  }
}
