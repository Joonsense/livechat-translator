import test from 'node:test'; import assert from 'node:assert/strict';
import { normalize } from '../server/normalize.mjs'; import { parseChannel } from '../public/js/connect.js'; import { DB } from '../server/db.mjs';
test('새 플랫폼 이름을 알아본다', () => { for (const [t, p] of [['instagramlive', 'instagram'], ['twitter', 'x'], ['kick', 'kick'], ['sooplive', 'soop'], ['facebook', 'facebook'], ['없는곳', 'other']]) assert.equal(normalize({ type: t, chatname: 'a', chatmessage: 'b' }).platform, p); });
test('새 플랫폼 채팅창 주소', () => {
  assert.equal(parseChannel('kick', 'https://kick.com/Dan_K').url, 'https://kick.com/popout/dan_k/chat'); assert.equal(parseChannel('x', '@aiko').url, 'https://x.com/aiko/livechat');
  assert.equal(parseChannel('facebook', 'https://www.facebook.com/watch/live/?v=123').url, 'https://www.facebook.com/watch/live/?v=123'); assert.ok(parseChannel('facebook', 'https://evil.example/facebook.com').error); assert.ok(parseChannel('instagram', 'a b').error);
});
test('후원은 사람별로, 단위를 섞지 않고 더한다', () => {
  const d = new DB(null), t = 1e12, g = (id, name, amount, ts = t) => d.add({ id, ts, platform: 'tiktok', name, lang: 'id', kind: 'gift', text: '', ko: '', amount });
  g('1', 'a', '50 coins'); g('2', 'a', '10 coins', t + 1); g('3', 'a', '$5', t + 2); g('4', 'b', '1 coin', t + 9e6); const s = d.giftBook(0);
  assert.equal(s.total, 4); assert.equal(s.people, 2); assert.deepEqual(s.givers[0].sums.map(x => [x.sum, x.unit]).sort(), [[5, '$'], [60, 'coins']]); assert.equal(s.list[0].name, 'b'); assert.equal(d.giftBook(1).total, 3); assert.equal(d.csv(0, true).split('\n').length, 5);
});
