// 바로 읽기의 1, 2, 3번 자리. 이름을 부르는 답변과 내가 적어 둔 답변이 앞이고, 그다음이 맞춤 답변이다.
// 맞춤 답변은 하나씩 온다. 새로 온 것만 그 자리에 들어가고, 나머지 준비된 답변은 있던 번호에 그대로 둔다.
export function slots(ready, ai) {
  const head = ready.filter(r => r.hi || r.mine), base = [...head, ...ready.filter(r => !r.hi && !r.mine)], n = head.length + ai.length;
  return [...head, ...ai, ...base.slice(n)].slice(0, 3);
}
