// 整饬：事件和变乱改人改地时各写各的，难免留下对不上号的地方（主将已投了别家、太守已故、官职还挂着）。
// 每办完一件事、每到季末走一遍，把这些悬着的线头接好。只修引用，不动数值，也不耗随机数。
import { keepArmies, moveArmy } from '../core/armies';
import type { GameState } from '../core/types';
import { char, countiesOf, county } from '../core/util';
import { officeTick } from '../world/office';
import { nearestOwn } from '../econ/supply';
import { succession } from './life';

export function tidy(st: GameState) {
  const on = (id: string | undefined, f: string) => { const c = char(st, id); return !!c && c.status === 'active' && c.fac === f; };
  // 军团：亡了国的兵散去；主将不是自家在任的人就空出来（借来的番兵由番将自带）；一人只带一支
  if (st.armies.some((a) => !st.facs[a.fac]?.alive)) keepArmies(st, (a) => st.facs[a.fac]?.alive);
  const led = new Set<string>();
  for (const a of st.armies) {
    if (a.gen && (!(on(a.gen, a.fac) || (a.aux && on(a.gen, a.aux.of))) || led.has(a.gen))) a.gen = undefined;
    if (a.gen) led.add(a.gen);
    if (!county(st, a.loc)) { moveArmy(st, a, nearestOwn(st, a.fac, st.facs[a.fac].capital) ?? st.facs[a.fac].capital); a.leg = undefined; a.dest = undefined; a.order = { k: 'hold' }; }
  }
  for (const c of st.counties) {
    if (!c.governor) continue;
    if (c.owner === 'none' || !on(c.governor, c.owner) || led.has(c.governor)) c.governor = undefined;
  }
  officeTick(st);
  for (const F of Object.values(st.facs)) {
    if (!F.alive) continue;
    // 一家不可无主：主公已故或去了别家，照常立嗣（被俘的还算主公，赎得回来）
    const R = char(st, F.ruler);
    if (!R || R.fac !== F.id || (R.status !== 'active' && R.status !== 'captive')) succession(st, F.id, F.ruler, R?.status === 'dead' ? '身故' : '去位');
    if (F.advisor && !on(F.advisor, F.id)) F.advisor = undefined;
    if (F.steward && !on(F.steward, F.id)) F.steward = undefined;
    if (F.heir && char(st, F.heir)?.status === 'dead') F.heir = undefined;
    if (F.overlord && (F.overlord === F.id || !st.facs[F.overlord]?.alive)) F.overlord = undefined;
    if (county(st, F.capital)?.owner !== F.id) { const L = countiesOf(st, F.id); if (L.length) F.capital = (L.find((c) => c.kind === 'seat') ?? L[0]).id; }
    // 钱粮不记负数：欠饷、绝粮逢月底另算
    for (const k of ['grain', 'coin', 'manpower', 'iron', 'horse'] as const) if (!(F[k] >= 0)) F[k] = 0;
  }
}
