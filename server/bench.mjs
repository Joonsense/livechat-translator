// 고른 모델로 짧은 채팅 5개를 번역하고 답변을 한 번 만들어 시간을 잰다. 채팅 목록과 기록에는 남기지 않는다.
import { translate } from './translate.mjs';
import { askAI, hasProfile } from './ai.mjs';
import { current } from './models.mjs';
import { DEMO_PROFILE } from './demo.mjs'; import { myLang } from './mylang.mjs';
const LINES = [['Bang, lagi makan apa?', 'id'], ['Привет из Москвы! Как дела?', 'ru'], ['where are you from bro?', 'en'], ['你好，你在吃什么？', 'zh'], ['こんにちは！初めて見ました', 'ja'], ['오늘 방송 언제까지 해요?', 'ko']], WAIT = 120000;

// waiting은 실제 채팅이 밀려 있는지 알려 주는 함수. 재는 중에 채팅이 오면 그만둔다.
export async function bench(cfg, profile, waiting = () => false) {
  const lines = [], check = () => { if (waiting()) throw Object.assign(new Error('busy'), { busy: true }); };
  const time = async f => { check(); const t = performance.now(), out = await f(), ms = Math.round(performance.now() - t); check(); return { ms, out }; };
  try {
    const todo = LINES.filter(([, l]) => l !== myLang(cfg)).slice(0, 5); // 내 언어로 온 채팅은 번역하지 않는다
    for (const [text, lang] of todo) { const { ms, out } = await time(() => translate(cfg, text, lang, WAIT)); lines.push({ text, ko: out, ms }); }
    const model = current(cfg, 'translate').name, q = { name: '시청자', text: todo[0][0], ko: lines[0].ko, lang: todo[0][1], amount: '' };
    const r = await time(() => askAI(cfg, q, hasProfile(profile) ? profile : DEMO_PROFILE, [], 'native', WAIT));
    return { translate: { model, first: lines[0].ms, rest: Math.round(lines.slice(1).reduce((a, x) => a + x.ms, 0) / (lines.length - 1)), lines }, reply: { model: current(cfg, 'reply').name, ms: r.ms, answers: r.out } };
  } catch (e) { return { error: e.busy ? 'busy' : 'model' }; }
}
