// Social Stream Ninja 4번 채널(채팅 수신)에 연결. 끊기면 점점 간격을 늘려 다시 붙는다.
import { WebSocket } from 'ws';
// 배열로 오거나 contents로 싸여 와도 채팅 하나씩으로 편다.
const each = (d, f, deep = 0) => { if (Array.isArray(d)) { if (deep < 3) for (const x of d) each(x, f, deep + 1); } else if (d && typeof d === 'object') d.contents && typeof d.contents === 'object' ? each(d.contents, f, deep + 1) : f(d); };
export function startSSN(ingest, onState, base = process.env.SSN_URL || 'wss://io.socialstream.ninja', { retry = 1000, ping = 30000 } = {}) {
  let ws, id = '', n = 0, timer, beat, gen = 0, line = [], busy = false;
  // 한꺼번에 몰려온 채팅은 온 순서대로 줄을 세워 30ms씩 나눠 처리한다. 그 사이에 화면과 다른 요청이 돌아간다.
  function work() {
    const t0 = performance.now(); let i = 0;
    while (i < line.length && performance.now() - t0 < 30) { const [g, x] = line[i++]; if (g === gen) try { ingest(x); } catch (e) { console.error('채팅 하나를 읽지 못했습니다.', e.message); } }
    line = line.slice(i); busy = line.length > 0; if (busy) setImmediate(work);
  }
  function again(g) { if (g !== gen) return; clearInterval(beat); /* 늦게 닫힌 옛 연결이 새 연결의 확인을 끄지 않게 한다 */ onState('retrying'); clearTimeout(timer); timer = setTimeout(() => open(g), Math.min(30000, retry * 2 ** n++)); }
  function open(g) {
    if (g !== gen) return; onState('connecting'); let heard = true, answers = false, c;
    try { c = ws = new WebSocket(`${base}/join/${encodeURIComponent(id)}/4`, { handshakeTimeout: 15000, maxPayload: 8e6 }); } catch { return again(g); }
    c.on('open', () => {
      if (g !== gen) return; n = 0; onState('connected');
      // 인터넷이 바뀌거나 맥이 잠들면 끊긴 줄 모르고 조용히 멈춘다. 대답하던 서버가 조용해지면 끊고 다시 붙는다.
      beat = setInterval(() => { if (answers && !heard) return c.terminate(); heard = false; try { c.ping(); } catch {} }, ping); beat.unref?.();
    });
    c.on('pong', () => { heard = answers = true; });
    c.on('message', data => { heard = true; if (g !== gen) return; let d; try { d = JSON.parse(data); } catch { return; } each(d, x => line.push([g, x])); if (line.length && !busy) { busy = true; setImmediate(work); } });
    c.on('error', () => {}); c.on('close', () => again(g));
  }
  return { connect(session) { gen++; clearTimeout(timer); clearInterval(beat); try { ws?.close(); } catch {} id = session; n = 0; if (id) open(gen); else onState('off'); } };
}
