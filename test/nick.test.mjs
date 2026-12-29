// 닉네임의 한글 소리와 공유, 팔로우 안내.
import test from 'node:test'; import assert from 'node:assert/strict'; import { nickSound } from '../server/nick.mjs'; import { isNotice } from '../server/notice.mjs';
test('닉네임을 한글로 읽는다', () => { for (const [n, w] of [['سلمان', '살만'], ['إيفانا', '이바나'], ['محمد', '무함마드'], ['خالد الشمري', '칼리드 알샴마리'], ['💞🦋 SHIMO 💞🦋', '시모'], ['ALMUTIRI 305🇰🇼', '알무티리'], ['𝗞𝗛𝗔𝗟𝗜𝗗', '칼리드'], ['Soso', '소소']]) assert.equal(nickSound(n), w, n); });
test('읽을 것이 없거나 욕설인 닉네임은 비워 둔다', () => { for (const n of ['user630493', '.', '7777', '🎀', 'hhdsw', 'fuck_you', '', null]) assert.equal(nickSound(n), '', String(n)); });
test('정해진 안내 문구만 작게 보인다', () => {
  const m = text => ({ kind: 'chat', platform: 'tiktok', text });
  assert.ok(isNotice(m('님이 라이브를 공유했습니다'))); assert.ok(isNotice(m('님이 라이브 크리에이터를 팔로우했습니다')));
  for (const x of ['팔로우했습니다', '라이브를 공유했습니다 감사합니다', '님의 선물 장미 1 개 도착!']) assert.ok(!isNotice(m(x)), x); assert.ok(!isNotice({ ...m('님이 라이브를 공유했습니다'), platform: 'youtube' }));
});
