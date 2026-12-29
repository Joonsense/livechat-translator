// 스트리머가 자기 말투로 미리 적어 둔 답변(data/answers.json). 짧은 답과 긴 답을 상황마다 돌려 가며 낸다. 파일이 없으면 준비된 답변만 쓴다.
// 형식: { match: { 주제: 정규식 }, answers: [{ on: [상황이나 주제], long, ko, en, en·ar: '원문|한글 발음', ja: '원문|가나' ... }] }
import fs from 'node:fs'; import { say } from './say.mjs'; import { intentOf } from './phrasebook.mjs';
const CAREFUL = ['rude', 'private', 'love', 'bye', 'when']; // 조심해서 답할 상황은 준비된 답변에 맡긴다
export function loadMine(file) {
  try {
    const { match = {}, answers } = JSON.parse(fs.readFileSync(file, 'utf8'));
    return { topics: Object.entries(match).map(([k, r]) => [k, new RegExp(r, 'iu')]), answers: answers.filter(a => Array.isArray(a.on) && a.ko && a.en) };
  } catch (e) { if (e.code !== 'ENOENT') console.error('answers.json:', e.message); return null; }
}
const spin = id => [...String(id)].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7); // 같은 채팅에는 늘 같은 답, 다른 채팅에는 다른 답
function build(a, lang, mode, topic) {
  if (!a[lang]) return null; const [text, x] = a[lang].split('|'), spoken = lang === 'ar' || lang === 'en' ? x : say(lang, text, x);
  return spoken ? { mode, lang, text, say: spoken, ko: a.ko, by: 'ready', ...(topic && { mine: true }) } : null;
}
// 준비된 답변 3개에 내 답을 섞는다: 짧은 내 답, 긴 내 답, 준비된 답변. mine은 AI 답변이 와도 앞에 남길 답이다.
export function blend(mine, m, replies, { my = 'ko', country } = {}) {
  if (!mine || my !== 'ko' || !replies.length) return replies;
  const said = intentOf(m, country), topic = !CAREFUL.includes(said) && mine.topics.find(([, r]) => r.test(m.text) || r.test(m.ko || ''))?.[0], on = topic || said;
  if (CAREFUL.includes(on)) return replies;
  const fit = mine.answers.filter(a => a.on.includes(on)), n = spin(m.id), turn = xs => xs.length ? xs[n % xs.length] : null, own = [turn(fit.filter(a => !a.long)), turn(fit.filter(a => a.long))].filter(Boolean);
  if (!own.length) return replies;
  return ['native', 'easy'].flatMap(mode => {
    const old = replies.filter(r => r.mode === mode); if (!old.length) return [];
    const hi = old.filter(r => r.hi), rest = old.filter(r => !r.hi), k = n % Math.max(rest.length, 1);
    return [...hi, ...own.map(a => build(a, old[0].lang, mode, on !== 'other')).filter(Boolean), ...rest.slice(k), ...rest.slice(0, k)].slice(0, 3);
  });
}
