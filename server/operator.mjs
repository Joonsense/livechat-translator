// 운영자 접속. 스트리머 화면(127.0.0.1)과 서버를 따로 띄워, 이 서버로 들어온 요청은 무엇이든 운영자 권한만 갖는다.
// 여기 적힌 길만 열려 있고 나머지는 모두 거절한다.
import http from 'node:http'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { randomBytes, createHmac, createHash, timingSafeEqual } from 'node:crypto';
import { words, uiLang, RTL } from '../public/js/i18n.js';
// 화면이 처음부터 내 언어로 뜨도록 HTML에 적어 보낸다. my는 정해 둔 언어 값만 들어온다.
export const htmlAttrs = my => `lang="${uiLang(my)}" dir="${RTL.includes(my) ? 'rtl' : 'ltr'}" data-my="${my}"`;
export const localize = (file, my) => fs.readFileSync(file, 'utf8').replace('<html lang="ko" data-my="ko">', `<html ${htmlAttrs(my)}>`);

export const newToken = () => randomBytes(32).toString('base64url');
export const validToken = t => typeof t === 'string' && /^[\w-]{43,100}$/.test(t);
const PRIVATE = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/, CARD = /^(en|eth|wl)/i; // 와이파이와 유선만. VPN이나 가상 컴퓨터 쪽으로는 열지 않는다
export const lanAddresses = (all = os.networkInterfaces()) => Object.entries(all).filter(([n]) => CARD.test(n)).flatMap(([, a]) => a || []).filter(a => a.family === 'IPv4' && !a.internal && PRIVATE.test(a.address)).map(a => a.address);
const hash = v => createHash('sha256').update(String(v)).digest(), same = (a, b) => timingSafeEqual(hash(a), hash(b));
const pass = token => createHmac('sha256', token).update('operator cookie').digest('base64url'); // 쿠키가 새어도 링크를 알 수 없고, 토큰이 바뀌면 함께 무효가 된다
const cookie = req => (req.headers.cookie || '').split(';').map(x => x.trim()).find(x => x.startsWith('op='))?.slice(3) || '';
// 운영자에게 보낼 것만 고른다. 준비된 답변은 '내 정보'로 만들기도 하므로 빼고 보낸다.
const SHOWN = ['id', 'ts', 'platform', 'name', 'text', 'kind', 'amount', 'lang', 'ko', 'status', 'answered', 'wanted'];
export const seenByOperator = m => Object.fromEntries(SHOWN.filter(k => m[k] !== undefined).map(k => [k, m[k]]));

const FILES = /^\/(?:(?:css|fonts|flags|brand)\/[\w-]+\.(?:css|woff2|svg|png)|js\/(?:operator|ui|i18n|gifts|streak|alerts)\.js|lang\/[a-z]+\.json)$/;
const TYPE = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json; charset=utf-8' };
const page = (key, my, head = '') => `<!doctype html><html ${htmlAttrs(my)}><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${words(my).t('app.title')}</title>${head}</head><body style="font:600 18px/1.6 sans-serif;padding:32px;word-break:${['ja', 'zh'].includes(my) ? 'normal' : 'keep-all'}"><bdi>${words(my).t(key)}</bdi></body></html>`;

export function startOperator({ port, pub, list, state, mark, body, onState, host = '', every = 5000 }) {
  let token = '', server = null, address = '', status = 'off', job = Promise.resolve(); const viewers = new Set();
  const find = () => { if (host) return host; const a = lanAddresses(); return a.includes(address) ? address : a[0] || ''; };
  const say = s => { if (s !== status) { status = s; onState(); } };
  const json = (res, code, o) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(o)); };
  const html = (res, code, s, more = {}) => { res.writeHead(code, { 'content-type': TYPE['.html'], ...more }); res.end(s); };
  const file = (res, f) => fs.stat(f, (e, s) => { if (e || !s.isFile()) return json(res, 404, {}); res.writeHead(200, { 'content-type': TYPE[path.extname(f)] }); fs.createReadStream(f).on('error', () => res.destroy()).pipe(res); });
  const allowed = req => !!token && same(cookie(req), pass(token));

  async function handle(req, res) {
    try {
      if (req.headers.host !== `${address}:${port}`) return json(res, 403, { error: 'host' });
      const u = new URL(req.url, 'http://x'), get = req.method === 'GET';
      res.setHeader('content-security-policy', "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-ancestors 'none'");
      res.setHeader('cache-control', 'no-store'); res.setHeader('x-content-type-options', 'nosniff');
      if (get && u.pathname === '/join') {
        if (!token || !same(u.searchParams.get('token') || '', token)) return html(res, 401, page('join.bad', state().lang));
        // 다른 사이트에서 누른 링크를 302로 넘기면 SameSite=Strict 쿠키가 빠진다. 이 페이지가 스스로 옮겨 가면 쿠키가 실리고 주소의 토큰도 지워진다.
        return html(res, 200, page('join.go', state().lang, '<meta http-equiv="refresh" content="0;url=/">'), { 'set-cookie': `op=${pass(token)}; HttpOnly; SameSite=Strict; Path=/`, 'referrer-policy': 'no-referrer' });
      }
      if (!allowed(req)) return u.pathname === '/' ? html(res, 401, page('join.need', state().lang)) : json(res, 401, { error: 'link' });
      if (get && u.pathname === '/') return html(res, 200, localize(path.join(pub, 'operator.html'), state().lang));
      if (get && FILES.test(u.pathname)) return file(res, path.join(pub, u.pathname));
      if (get && u.pathname === '/api/messages') return json(res, 200, list().map(seenByOperator));
      if (get && u.pathname === '/api/events') {
        if (viewers.size >= 20) return json(res, 503, { error: 'full' });
        res.writeHead(200, { 'content-type': 'text/event-stream' }); res.write(`event: state\ndata: ${JSON.stringify(state())}\n\n`);
        viewers.add(res); res.on('close', () => { if (viewers.delete(res)) onState(); }); return onState();
      }
      if (req.method === 'POST' && u.pathname === '/api/mark') {
        const o = req.headers.origin; if ((o && o !== `http://${req.headers.host}`) || !/^application\/json/.test(req.headers['content-type'] || '')) return json(res, 403, { error: 'origin' });
        const b = await body(req); if (!allowed(req)) return json(res, 401, { error: 'link' }); // 글을 받는 사이에 껐을 수도 있다
        const ok = mark(b?.id, b?.on !== false); return json(res, ok ? 200 : 404, { ok });
      }
      return json(res, 403, { error: 'operator' });
    } catch { if (!res.headersSent) json(res, 400, { error: 'bad request' }); }
  }

  const drop = () => { for (const v of viewers) v.destroy(); viewers.clear(); };
  async function close() { const s = server; server = null; drop(); if (s) await new Promise(r => { s.close(r); s.closeAllConnections(); }); }
  // 켜져 있는데 닫혀 있거나 와이파이가 바뀌었으면 다시 연다.
  async function open() {
    const at = token ? find() : ''; if (server && at && at === address) return;
    await close(); address = at; if (!token) return say('off'); if (!at) return say('nolan');
    const s = http.createServer(handle), ok = await new Promise(r => { s.once('error', () => r(false)); s.listen(port, at, () => r(true)); });
    if (!ok) return say('retrying'); s.on('error', () => {}); server = s; status = ''; say('open');
  }
  const run = () => job = job.then(open).catch(e => { console.error('운영자 접속을 열지 못했습니다.', e.message); say('retrying'); });
  setInterval(() => { if (token) run(); }, every).unref();
  return {
    get token() { return token; },
    get status() { return { on: !!token, state: status, viewers: viewers.size }; },
    get link() { return token && status === 'open' ? `http://${address}:${port}/join?token=${token}` : ''; },
    // 빈 글자면 끈다. 토큰은 여기서 바로 바뀌므로 옛 링크와 쿠키는 그 순간부터 쓸 수 없다.
    async set(t) { token = validToken(t) ? t : ''; drop(); await run(); },
    send(event, data) {
      const o = { message: seenByOperator, patch: seenByOperator, state, reset: () => ({}) }[event]; if (!o || !viewers.size) return;
      const s = `event: ${event}\ndata: ${JSON.stringify(o(data))}\n\n`; for (const v of viewers) if (v.writableLength > 4e6) v.destroy(); else v.write(s);
    }
  };
}
