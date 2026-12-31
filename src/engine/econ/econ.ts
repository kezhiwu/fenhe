// 结算：钱粮入账、发饷养军，一座城的营建、人口、民心。
import { armiesOf } from '../core/armies';
import { RULES as R } from '../core/rules';
import type { County, FacId, FacReport, GameState, Ledger } from '../core/types';
import { countiesOf, enemiesOf, log, scaleArmy } from '../core/util';
import { incomeFrom, power, total } from '../world/facts';
import { expireBuffs, mod } from '../world/mods';
import { complete } from './build';
import { ledger } from './ledger';
import { WONDER_HELP } from './trade';
import { workGoing, workTick } from './works';
import { countyOut, orderTarget } from './yields';

/** 账目按成数折算（一个月是一季的三分之一） */
const part = (r: FacReport, k: number): FacReport => (k === 1 ? r : Object.fromEntries(Object.entries(r).map(([n, l]) => [n, (l as Ledger[]).map((x) => ({ label: x.label, v: x.v * k }))])) as unknown as FacReport);
/** 两本账合成一本，同名的条目加在一起 */
export function joinReports(a: FacReport | undefined, b: FacReport): FacReport {
  if (!a) return b;
  for (const n of Object.keys(b) as (keyof FacReport)[]) for (const x of b[n]) { const o = a[n].find((y) => y.label === x.label); if (o) o.v += x.v; else a[n].push(x); }
  return a;
}
/** 钱粮入账、养军。k 是这一回算一季的几成（逢月底算三分之一），last 表示一季到头，按季算的事一并了结。各城的营建、增丁和方略另有日子（townTick、study） */
export function applyEconomy(st: GameState, fid: FacId, k = 1, last = true): FacReport {
  const f = st.facs[fid];
  const working = workGoing(f);
  const rep = ledger(st, fid);
  if (f.work && last) workTick(st, fid, working);
  f.income = incomeFrom(rep);
  f.grain += total(rep.grain) * k;
  f.coin += total(rep.coin) * k;
  f.manpower += total(rep.manpower) * k;
  f.iron += total(rep.iron) * k;
  f.horse += total(rep.horse) * k;
  f.sci += total(rep.sci) * k;
  f.prestige = Math.max(0, f.prestige + total(rep.prestige) * k);
  f.legit = Math.max(0, Math.min(100, f.legit + total(rep.legit) * k));
  const cs = countiesOf(st, fid);
  const popTotal = cs.reduce((s, c) => s + c.pop, 0);
  f.manpower = Math.min(f.manpower, Math.max(10, popTotal * R.manCapPerPop));
  if (f.grain < 0) {
    f.grain = 0;
    for (const a of armiesOf(st, fid)) {
      a.morale = Math.max(0, a.morale - R.starveMorale * k);
      scaleArmy(a, 1 - R.starveAttrition * k);
    }
    if (fid === st.player) log(st, k === 1 ? '粮尽：各军士气大跌，逃散一成' : '粮尽：各军士气大跌，士卒逃散');
  }
  if (f.coin < 0) {
    f.coin = 0;
    for (const a of armiesOf(st, fid)) a.morale = Math.max(0, a.morale - 10 * k);
    if (fid === st.player) log(st, k === 1 ? '府库空虚，欠饷：各军士气 −10' : '府库空虚，欠饷：各军士气下降');
  }
  if (last) for (const c of cs) c.rec = 0;
  if (!last) return part(rep, k);
  // 厌战：举国之战才添；敌方合起来不到本国两成的，是边上的小仗，照样慢慢消退
  const foes = enemiesOf(st, fid), hard = foes.length > 0 && foes.reduce((s, o) => s + power(st, o), 0) >= power(st, fid) * R.skirmish;
  f.exhaustion = Math.max(0, Math.min(100, f.exhaustion + (hard ? 0.4 * Math.max(0.2, 1 + mod(st, f, 'exhaustion')) : foes.length ? -0.5 : -1.5)));
  // 临时效果
  if (f.mods) { for (const m of f.mods) m.turns--; f.mods = f.mods.filter((m) => m.turns > 0); }
  expireBuffs(st, f);
  return part(rep, k);
}
/** 一座城的营建、人口、民心，过 k 季。每座城每月有自己的日子 */
export function townTick(st: GameState, c: County, k = 1) {
  const f = st.facs[c.owner];
  if (!f) return;
  const o = countyOut(st, c);
  if (c.queue.length) {
    // 营造奇观：各郡民夫来助
    const help = c.queue[0].target.kind === 'wonder' ? WONDER_HELP * Math.max(0, countiesOf(st, c.owner).reduce((s, x) => s + countyOut(st, x).P, 0) - o.P) : 0;
    c.queue[0].done += (o.P + help) * (1 + mod(st, f, 'build')) * k;
    while (c.queue.length && c.queue[0].done >= c.queue[0].cost) {
      const over = c.queue[0].done - c.queue[0].cost;
      complete(st, c);
      if (c.queue[0]) c.queue[0].done += over;
    }
  }
  const grow = o.surplus > 0 ? o.surplus * (1 - R.grainTax) * (1 + mod(st, f, 'growth')) : o.surplus;
  c.growth += grow * k;
  const need = R.growthBase + R.growthPerPop * c.pop;
  if (c.growth >= need) {
    if (c.pop < o.housing) { c.pop += 1; c.growth = 0; } else c.growth = need;
  } else if (c.growth < -8) { c.pop = Math.max(1, c.pop - 1); c.growth = 0; }
  const tgt = orderTarget(st, c).v;
  c.order += (tgt - c.order) * (k === 1 ? R.orderDrift : 1 - (1 - R.orderDrift) ** k);
}
