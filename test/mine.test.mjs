import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { loadMine, blend } from '../server/mine.mjs'; import { suggest } from '../server/phrasebook.mjs';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mine-')), file = path.join(dir, 'a.json');
const A = (on, long, ko, en) => ({ on: [on], long, ko, en: `${en}|읽기` });
fs.writeFileSync(file, JSON.stringify({ match: { coin: 'bitcoin' }, answers: [A('greet', false, '짧은 답 하나', 'Short one'), A('greet', false, '짧은 답 둘', 'Short two'), A('greet', true, '긴 답이에요. 두 문장이에요.', 'A long one. It has two parts.'), A('coin', false, '투자 추천은 안 해요', 'No tips')] }));
const mine = loadMine(file), chat = (id, text, lang = 'en') => ({ id, text, lang, ko: '', kind: 'chat', name: 'x' }), get = m => blend(mine, m, suggest(m), {});
test('짧은 답, 긴 답, 준비된 답변이 하나씩 나오고 채팅마다 달라진다', () => {
  const all = Array.from({ length: 30 }, (_, i) => get(chat('m' + i, 'hello')).filter(r => r.mode === 'easy'));
  for (const r of all) { assert.equal(r.length, 3); assert.match(r[0].ko, /^짧은 답/); assert.match(r[1].ko, /^긴 답/); assert.ok(r.every(x => x.say && x.text)); }
  assert.equal(new Set(all.map(r => r[0].ko)).size, 2); assert.ok(new Set(all.map(r => r[2].ko)).size > 1); assert.deepEqual(get(chat('m1', 'hello')), get(chat('m1', 'hello')));
});
test('주제 말이 있으면 그 답을 먼저 내고, 무례하거나 사적인 말에는 끼어들지 않는다', () => {
  assert.equal(get(chat('a', 'hello, bitcoin?'))[0].ko, '투자 추천은 안 해요');
  for (const t of ['you are stupid bitcoin', 'how old are you']) assert.deepEqual(get(chat('b', t)), suggest(chat('b', t)));
});
test('파일이 없거나 깨졌으면 준비된 답변 그대로', () => {
  const m = chat('c', 'hello'); assert.equal(loadMine(path.join(dir, 'none')), null); assert.deepEqual(blend(null, m, suggest(m)), suggest(m));
  fs.writeFileSync(path.join(dir, 'bad'), '{'); assert.equal(loadMine(path.join(dir, 'bad')), null); fs.rmSync(dir, { recursive: true });
});
