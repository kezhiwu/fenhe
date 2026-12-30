// 批量跑局：电脑接管所有势力，照日历一天天走，看天下往哪里去。用环境变量定跑法：
//   S 剧本（184/190/200） P 挂名玩家（部分史实事件会跳过玩家，要量哪一家就别填哪一家） N 局数 T 最多几季 SEED0 起始种子
//   R 另外要看什么（逗号隔开）：map 逐年疆域  events 史事各来了几回、在哪几年  wealth 各大势力的钱粮  log 第一局的近事
// 例：S=190 N=4 T=60 R=events npm run sim
import { isFar } from '../src/data/tribes';
import type { Faction, GameState } from '../src/engine/core/types';
import { countOf, dateOf, DAYS, size, yearOf } from '../src/engine/core/util';
import { isTribe, seats, total } from '../src/engine/world/facts';
import { ledger } from '../src/engine/econ/ledger';
import { blocSeats } from '../src/engine/realm/closing';
import { runDays } from '../src/engine/game/clock';
import { newGame } from '../src/engine/game/start';

const env = process.env, N = Number(env.N ?? 4), S = env.S ?? '200', P = env.P ?? (S === '200' ? 'cao' : 'liubei'), T = Number(env.T ?? 999);
const want = new Set((env.R ?? '').split(','));
const bump = (o: Record<string, number>, k: string, v = 1) => { o[k] = (o[k] ?? 0) + v; };
const mean = (xs: number[]) => (xs.reduce((s, x) => s + x, 0) / xs.length).toFixed(1);
/** 中原诸侯，大的在前 */
const lords = (st: GameState): Faction[] => Object.values(st.facs).filter((F) => F.alive && !F.overlord && !isTribe(F.id) && !isFar(F.id)).sort((a, b) => blocSeats(st, b.id) - blocSeats(st, a.id));
const troops = (st: GameState, f: string) => Math.round(st.armies.reduce((s, a) => s + (a.fac === f ? size(a) : 0), 0));

const ends: Record<string, number> = {}, tops: Record<string, number> = {}, grew: Record<string, number[]> = {}, fired = new Map<string, number[]>();
const turns: number[] = [], alive: number[] = [], t0 = performance.now();
let days = 0;
for (let i = 0; i < N; i++) {
  const st = newGame({ player: P, scenario: S, seed: Number(env.SEED0 ?? 1000) + i, aiAll: true });
  const from = Object.fromEntries(Object.keys(st.facs).map((f) => [f, seats(st, f)])), seen = new Set(st.fired);
  while (!st.over && st.turn - st.t0 < T) {
    runDays(st, DAYS, { aiAll: true }); days += DAYS;
    st.pending = [];
    for (const id of st.fired) if (!seen.has(id)) { seen.add(id); fired.set(id, [...(fired.get(id) ?? []), yearOf(st.turn - 1)]); }
    if ((st.turn - 1) % 4) continue; // 以下一年看一回
    const y = yearOf(st.turn), L = lords(st).slice(0, 6);
    if (want.has('map')) console.log(`#${i} ${y} 天子${st.flags.emperor}`, L.map((F) => `${F.name}${F.rank ? '·' + '公王帝'[F.rank - 1] : ''} ${seats(st, F.id)}郡${troops(st, F.id)}营`).join('  '));
    if (want.has('wealth')) console.log(`#${i} ${y}`, L.map((F) => { const rep = ledger(st, F.id); return `${F.name}${countOf(st, F.id)}城 粮${Math.round(F.grain)}(${Math.round(total(rep.grain))}) 钱${Math.round(F.coin)}(${Math.round(total(rep.coin))}) 学${Math.round(total(rep.sci))} 略${F.techs.length} 理${F.ideas.length}`; }).join('  '));
  }
  if (want.has('log') && !i) for (const l of [...st.log].reverse()) console.log(`  ${dateOf(l.turn).year} ${l.text}`);
  bump(ends, st.over?.title ?? '未完');
  bump(tops, lords(st)[0]?.name ?? '无');
  for (const f of Object.keys(st.facs)) (grew[f] ??= []).push(seats(st, f) - (from[f] ?? 0));
  turns.push(st.turn - st.t0); alive.push(Object.values(st.facs).filter((F) => F.alive).length);
}
const ms = performance.now() - t0;
console.log(`剧本 ${S}，挂名 ${P}，${N} 局，${(ms / 1000).toFixed(1)} 秒（一天 ${(ms / days).toFixed(2)} 毫秒）`);
console.log('结局', ends, '最大势力', tops, `平均 ${mean(turns)} 季，末了存活 ${mean(alive)} 家`);
console.log('郡数变化', Object.fromEntries(Object.entries(grew).map(([k, v]) => [k, mean(v)] as const).filter(([, v]) => Number(v))));
if (want.has('events')) for (const [id, y] of [...fired].sort((a, b) => b[1].length - a[1].length || (a[0] < b[0] ? -1 : 1))) console.log(id.padEnd(24), y.length, y.join(','));
