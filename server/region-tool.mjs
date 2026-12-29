// 화면 구역 읽기 도구(.build/region)를 구역마다 하나씩 켜고 끈다. 읽어야 할 때만 실행하고, 끄면 바로 끝낸다.
import { spawn, execFile } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path'; import readline from 'node:readline';
import { toChat } from './region.mjs';

const WHY = { 3: 'permission', 4: 'pick' }; // 도구의 종료 번호. 다시 실행해도 소용없으니 사람이 고칠 때까지 기다린다
const WORST = ['permission', 'pick', 'build', 'mac', 'retrying', 'starting']; // 읽는 구역이 하나도 없을 때 먼저 알릴 것
// ps가 알려 주는 '분:초.백분초' 를 초로 바꾼다. 앞에 시간이 더 붙어도 된다.
export const cpuSeconds = s => /^\d+(:\d+)*(\.\d+)?$/.test(s.trim()) ? s.trim().split(':').reduce((n, x) => n * 60 + Number(x), 0) : null;
const usedBy = pid => new Promise(r => execFile('ps', ['-o', 'time=', '-p', String(pid)], { timeout: 3000 }, (e, out) => r(e ? null : cpuSeconds(out))));

export function startRegion({ bin, files, onChat, onState, custom = false, wait = 2000, every = 10000 }) {
  let on = false, picker = null, picking = -1, denied = false, cpu = null, meter = null, round = 0;
  const areas = files.map((file, i) => ({ file, i, state: 'off', child: null, timer: null, fails: 0 }));
  const say = (a, s) => { if (s !== a.state) { a.state = s; onState(); } };
  const missing = () => !custom && process.platform !== 'darwin' ? 'mac' : fs.existsSync(bin) ? '' : 'build';
  const picked = a => fs.existsSync(a.file), at = i => Number.isInteger(i) ? areas[i] : undefined;
  const stop = a => { clearTimeout(a.timer); const c = a.child; a.child = null; c?.kill(); };
  function run(a) {
    stop(a); if (!on) return say(a, 'off');
    const no = missing() || (picked(a) ? '' : 'pick'); if (no) return say(a, no);
    say(a, 'starting'); const c = a.child = spawn(bin, ['watch', a.file], { stdio: ['ignore', 'pipe', 'pipe'] });
    readline.createInterface({ input: c.stdout }).on('line', l => { if (c !== a.child) return; try { const m = toChat(JSON.parse(l).text); if (m) onChat(m, a.i); } catch {} });
    readline.createInterface({ input: c.stderr }).on('line', l => { if (c === a.child && l === 'ready') { a.fails = 0; denied = false; say(a, 'on'); } });
    const ended = code => {
      if (c !== a.child) return; a.child = null; if (code === 3) denied = true; if (WHY[code]) return say(a, WHY[code]);
      say(a, 'retrying'); a.timer = setTimeout(() => run(a), Math.min(60000, wait * 2 ** a.fails++));
    };
    c.on('error', () => ended(1)); c.on('close', ended);
  }
  // 읽는 도구가 실제로 쓴 CPU 시간을 재서 코어 하나의 몇 %인지 적는다. 도구가 바뀌면 처음부터 다시 잰다.
  async function measure(last, mine) {
    const now = new Map(), time = performance.now();
    for (const a of areas) if (a.child && a.state === 'on') { const { pid } = a.child, used = await usedBy(pid); if (used != null) now.set(pid, used); }
    if (mine !== round) return;
    if (last && now.size && last.now.size === now.size && [...now.keys()].every(k => last.now.has(k))) {
      let sum = 0; for (const [k, v] of now) sum += v - last.now.get(k);
      cpu = Math.max(0, Math.round(sum / (time - last.time) * 1e5)); onState();
    }
    meter = setTimeout(() => measure({ now, time }, mine), now.size ? every : Math.min(every, 1000)); meter.unref?.();
  }
  process.on('exit', () => { for (const a of areas) a.child?.kill(); picker?.kill(); });
  return {
    // 구역을 모두 합친 상태. 하나라도 읽고 있으면 읽는 중이다.
    get status() {
      const have = areas.filter(picked), s = have.map(a => a.state);
      return { on, state: !on ? 'off' : !have.length ? missing() || 'pick' : s.includes('on') ? 'on' : WORST.find(x => s.includes(x)) || 'starting', picked: have.length > 0, picking: !!picker };
    },
    get areas() { return areas.map(a => ({ picked: picked(a), state: a.state })); },
    get cpu() { return cpu; }, // 마지막으로 잰 값. 잰 적이 없으면 null
    get need() { return missing() || (!areas.some(picked) ? 'pick' : denied ? 'permission' : ''); }, // 읽기 전에 사람이 먼저 할 일
    set(v) { on = v; clearTimeout(meter); round++; for (const a of areas) { a.fails = 0; run(a); } if (on) measure(null, round); },
    // 화면을 찍지 않고 화면 기록 권한만 미리 본다. 정작 끊겼을 때 권한이 없는 것을 알게 되면 늦다.
    check() {
      if (missing()) return; const c = spawn(bin, ['check'], { stdio: 'ignore', timeout: 5000 }); c.on('error', () => {});
      c.on('close', code => { if ([0, 3].includes(code) && (code === 3) !== denied) { denied = code === 3; onState(); } });
    },
    // 맥 화면에 구역을 고르는 막을 띄운다. 고르거나 취소하면 끝난다.
    async select(i = 0) {
      const a = at(i); if (!a) return { error: 'slot' }; const no = missing(); if (no) return { error: no }; if (picker) return { error: 'busy' };
      fs.mkdirSync(path.dirname(a.file), { recursive: true });
      const p = picker = spawn(bin, ['select', a.file], { stdio: 'ignore' }); picking = i; onState();
      const code = await new Promise(r => { p.on('error', () => r(1)); p.on('close', r); }); picker = null; picking = -1;
      if (code === 0) { a.fails = 0; run(a); } onState();
      return code === 0 ? { ok: true } : { error: code === 5 ? 'cancel' : 'failed' };
    },
    remove(i) {
      const a = at(i); if (!a) return { error: 'slot' }; if (i === picking) return { error: 'busy' };
      stop(a); fs.rmSync(a.file, { force: true }); a.state = on ? 'pick' : 'off'; onState(); return { ok: true };
    }
  };
}
