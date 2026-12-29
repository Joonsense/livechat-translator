// 화면 읽기 도구가 이미지 한 장을 처리할 때 쓰는 CPU 시간을 잰다. 화면은 찍지 않는다.
// 도구는 1초마다 한 장을 보므로, 한 장에 쓴 시간이 곧 코어 하나의 사용률이다. 화면을 찍는 데 드는 몫은 들어가지 않는다.
//   node tools/region-cpu.mjs 1.png 2.png ...   서로 다른 이미지를 두 장 이상 준다
import { spawn, execFileSync } from 'node:child_process'; import readline from 'node:readline';
import { cpuSeconds } from '../server/region-tool.mjs';

const BIN = new URL('../.build/region', import.meta.url).pathname, files = process.argv.slice(2);
if (new Set(files).size < 2) { console.error('서로 다른 이미지를 두 장 이상 주세요.'); process.exit(2); }
function run(list) {
  return new Promise((ok, no) => {
    const c = spawn(BIN, ['replay', ...list], { stdio: ['ignore', 'ignore', 'pipe'] }), got = []; let n = 0, read = 0;
    readline.createInterface({ input: c.stderr }).on('line', l => {
      n++; if (l.startsWith('읽음')) read++;
      try { const s = cpuSeconds(execFileSync('ps', ['-o', 'time=', '-p', String(c.pid)], { encoding: 'utf8' })); if (s) got.push([n, s]); } catch {} // 마지막 줄 뒤에는 이미 끝났을 수 있다
    });
    c.on('error', no); c.on('close', code => {
      const a = got[0], b = got.at(-1); if (code || !a || b[0] - a[0] < 5) return no(new Error(`재지 못했습니다 (종료 번호 ${code})`));
      ok({ read, per: (b[1] - a[1]) / (b[0] - a[0]) }); // 첫 장은 준비하는 시간이 섞이므로 뺀다
    });
  });
}
const N = 30, show = (what, r) => console.log(`${what}: 한 장에 ${Math.round(r.per * 1000)}ms, 코어 하나의 ${Math.round(r.per * 100)}% (${N}장 가운데 ${r.read}장 읽음)`);
show('매초 바뀌는 화면', await run(Array.from({ length: N }, (_, i) => files[i % files.length])));
show('그대로인 화면', await run(Array(N).fill(files[0])));
