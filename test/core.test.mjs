import test from 'node:test'; import assert from 'node:assert/strict';
import { normalize, toText } from '../server/normalize.mjs'; import { detect } from '../server/lang.mjs'; import { suggest } from '../server/phrasebook.mjs';
test('HTML은 글자로만 남는다', () => assert.equal(toText('<script>x</script>hi <img src=x alt="😀"> &lt;b&gt;'), 'hi 😀 <b>'));
test('선물은 보낸 사람과 양을 남긴다', () => { const m = normalize({ type: 'tiktok', chatname: 'a', chatmessage: '', hasDonation: '5 coins' }); assert.deepEqual([m.kind, m.name, m.amount], ['gift', 'a', '5 coins']); });
test('입장·좋아요 알림은 버린다', () => assert.equal(normalize({ type: 'tiktok', chatname: 'a', chatmessage: 'joined', event: 'joined' }), null));
test('언어 감지', () => { for (const [t, l] of [['Bang, lagi makan apa?', 'id'], ['Привет', 'ru'], ['مرحبا', 'ar'], ['你好', 'zh'], ['こんにちは', 'ja'], ['안녕', 'ko'], ['where are you from', 'en'], ['😂', 'none']]) assert.equal(detect(t), l); });
test('답변은 상대 언어 3개와 쉬운 영어 3개', () => { const r = suggest({ kind: 'chat', lang: 'id', text: 'lagi makan apa', ko: '' }); assert.equal(r.filter(x => x.mode === 'native' && x.lang === 'id').length, 3); assert.equal(r.filter(x => x.mode === 'easy').length, 3); assert.ok(r.every(x => x.text && /[가-힣]/.test(x.say))); });
