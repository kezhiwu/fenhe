// 量规则层：从一份存档接着走若干天，看每一天花多少毫秒、最重的是哪几天、最重的是哪几段；加 --prof 再看时间花在哪些函数上。
//   npx vite-node scripts/dev/bench.ts 档.json 180
//   npx rolldown scripts/dev/bench.ts --file b.mjs --platform node --format esm && node b.mjs 档.json 270 --prof
import { readFileSync } from 'node:fs';
import { Session } from 'node:inspector/promises';
import type { GameState } from '../../src/engine/core/types';
import { chooseEvent } from '../../src/engine/tales/events';
import { beginDay } from '../../src/engine/game/clock';

const args = process.argv.slice(2), [file, days = '180'] = args.filter((x) => !x.startsWith('--')), WARM = 20;
const st = JSON.parse(readFileSync(file, 'utf8')) as GameState;
const T: { d: string; ms: number }[] = [], P = new Map<string, number[]>(); // P：每一段各次花的时间
const go = (n: number) => {
  for (let i = 0; i < n; i++) {
    const d = `${st.turn}:${st.day}`, t = performance.now(), w = beginDay(st, { ask: false });
    let at = t, was = 'start';
    const mark = (next: string) => { const x = performance.now(); if (T.length >= WARM) { const L = P.get(was); if (L) L.push(x - at); else P.set(was, [x - at]); } at = x; was = next; };
    w.go(undefined, mark);
    mark('');
    T.push({ d, ms: performance.now() - t });
    while (st.pending.length) chooseEvent(st, st.pending[0].id, (st.pending[0].options.find((o) => !o.disabled) ?? st.pending[0].options[0]).id);
  }
};
go(WARM); // 头几天要建各种索引，不算
let S: Session | undefined;
if (args.includes('--prof')) { S = new Session(); S.connect(); await S.post('Profiler.enable'); await S.post('Profiler.setSamplingInterval', { interval: 150 }); await S.post('Profiler.start'); }
go(Number(days));
if (S) {
  const { profile: p } = await S.post('Profiler.stop');
  // 打包后的文件里每一段都写着原来是哪个源文件
  const src = readFileSync(process.argv[1], 'utf8').split('\n'), from: string[] = [];
  let cur = '';
  src.forEach((l, i) => { const m = /^\/\/ (src\/.+)$/.exec(l); if (m) cur = m[1].replace(/^src\/(engine\/)?/, ''); from[i] = cur; });
  const N = new Map(p.nodes.map((n) => [n.id, n])), up = new Map<number, number>();
  for (const n of p.nodes) for (const c of n.children ?? []) up.set(c, n.id);
  const name = (id: number) => { const c = N.get(id)!.callFrame; return `${c.functionName || '（无名）'} ${from[c.lineNumber] ?? ''}:${c.lineNumber}`; };
  const self = new Map<number, number>(), own = new Map<string, number>(), all = new Map<string, number>();
  p.samples!.forEach((id, i) => self.set(id, (self.get(id) ?? 0) + p.timeDeltas![i]));
  let sum = 0;
  for (const [id, t] of self) {
    sum += t;
    own.set(name(id), (own.get(name(id)) ?? 0) + t);
    const seen = new Set<string>();
    for (let x: number | undefined = id; x !== undefined; x = up.get(x)) seen.add(name(x));
    for (const k of seen) all.set(k, (all.get(k) ?? 0) + t);
  }
  const top = (M: Map<string, number>, n: number) => [...M].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${((v / sum) * 100).toFixed(1).padStart(5)}%  ${(v / 1000 / Number(days)).toFixed(3)} ms/天  ${k}`).join('\n');
  console.log(`—— 自身\n${top(own, 45)}\n—— 连同下级\n${top(all, 75)}`);
}
const run = T.slice(WARM), L = [...run].sort((a, b) => b.ms - a.ms), sum = run.reduce((a, x) => a + x.ms, 0);
console.log(`平均 ${(sum / run.length).toFixed(2)} ms/天，中位 ${L[Math.floor(L.length / 2)].ms.toFixed(2)}，九五 ${L[Math.floor(L.length * 0.05)].ms.toFixed(1)}，最重 ${L.slice(0, 8).map((x) => `${x.d} ${x.ms.toFixed(0)}`).join('  ')}`);
const seg = [...P].map(([k, L]) => ({ k, n: L.length, max: Math.max(...L), sum: L.reduce((a, b) => a + b, 0), over: L.filter((x) => x > 4).length })).sort((a, b) => b.max - a.max).slice(0, 24);
console.log('段\t次数\t最重\t平均\t每天\t超4毫秒几次\n' + seg.map((x) => `${x.k}\t${x.n}\t${x.max.toFixed(1)}\t${(x.sum / x.n).toFixed(2)}\t${(x.sum / run.length).toFixed(3)}\t${x.over}`).join('\n'));
