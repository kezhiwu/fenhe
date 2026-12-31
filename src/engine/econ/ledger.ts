// 账本：一家一季的钱粮、兵源、铁马、学识、名望各进多少出多少；兵额、仓储、军饷的算法。
import { isFar, strange } from '../../data/tribes';
import { armiesOf } from '../core/armies';
import { HOLD, RULES as R } from '../core/rules';
import type { FacId, FacReport, Faction, GameState } from '../core/types';
import { q } from '../core/units';
import { atWar as atWarF, char, countiesOf, county, rk, size, yearOf } from '../core/util';
import { isTribe, martOf, martsOf } from '../world/facts';
import { holdOf, takeOf, tameFame } from '../world/hold';
import { subsOf, taxRate } from '../world/liege';
import { mod, modsOf } from '../world/mods';
import { tradeLedger } from './trade';
import { stateShare, WORK, workGoing, workPay } from './works';
import { countyOut } from './yields';

/** 兵额：能养得起的兵力上限，超出部分军粮军饷加倍（参考 P 社的部队上限） */
export function forceLimit(st: GameState, fid: FacId): number {
  let n = 10;
  for (const c of countiesOf(st, fid)) n += ((c.kind === 'seat' ? 2.5 : c.kind === 'tribe' ? 1 : 0.5) + c.pop * 0.15) * takeOf(st, c);
  const F = st.facs[fid];
  if (F) n *= 1 + 0.05 * F.rank + mod(st, F, 'forceLimit');
  return n;
}

/** 仓储上限：超出的陈粮每季腐坏一成半；超出两倍的部分堆在露天，坏得更快 */
const SPOIL_RATE = 0.15, SPOIL_OPEN = 0.4;
const spoil = (grain: number, cap: number) => Math.max(0, Math.min(grain, cap * 2) - cap) * SPOIL_RATE + Math.max(0, grain - cap * 2) * SPOIL_OPEN;
export function granaryCap(st: GameState, fid: FacId): number {
  let n = 0, lv = 0;
  for (const c of st.counties) if (c.owner === fid) { n++; lv += c.blds.granary ?? 0; }
  return Math.round((400 + 25 * n + 80 * lv) * (1 + mod(st, st.facs[fid], 'store')));
}
const SEASON_HARVEST = [0.9, 1.0, 1.3, 0.8];
/** 附庸每季向宗主纳多少钱 */
export const tributeOf = (st: GameState, s: FacId): number => { const k = taxRate(st, s); return k ? countiesOf(st, s).reduce((a, c) => a + countyOut(st, c).C * takeOf(st, c) * k, 0) : 0; };
/** 一家一季的账：各样进出一条条列开。预览和结算共用这一份 */
export function ledger(st: GameState, fid: FacId): FacReport {
  const f = st.facs[fid];
  const rep: FacReport = { grain: [], coin: [], manpower: [], iron: [], horse: [], sci: [], prestige: [], legit: [] };
  const cs = countiesOf(st, fid);
  let gIn = 0, cIn = 0, mIn = 0, iIn = 0, hIn = 0, sIn = 0, idle = 0, rush = 0;
  for (const c of cs) {
    const o = countyOut(st, c), k = takeOf(st, c); // 占据的、没编户的，只收得到几成
    if (o.surplus > 0) gIn += o.surplus * R.grainTax * k;
    cIn += o.C * k; mIn += o.man * k; iIn += o.iron * k; hIn += o.horse * k; sIn += o.S * k;
    if (!c.queue.length) idle += o.P * 0.5 * k;
    if (f.settle === 2 && holdOf(st, c) === 'new') rush += o.C * HOLD.rush;
  }
  const season = SEASON_HARVEST[(st.turn - 1) % 4];
  rep.grain.push({ label: `各郡余粮上缴（${['春', '夏', '秋', '冬'][(st.turn - 1) % 4]}收 ×${season}）`, v: gIn * season });
  const arms = armiesOf(st, fid);
  let gUse = 0, gAbroad = 0;
  for (const a of arms) {
    const c = county(st, a.loc);
    const home = c && (c.owner === fid || (c.owner !== 'none' && (st.rels[rk(fid, c.owner)]?.ally || f.overlord === c.owner || st.facs[c.owner]?.overlord === fid)));
    const k = home ? 1 : 1 + Math.max(0, (R.grainAbroad - 1) * (1 + mod(st, f, 'abroad')));
    gUse += size(a) * R.grainPerBatt;
    gAbroad += size(a) * R.grainPerBatt * (k - 1);
  }
  rep.grain.push({ label: '军粮', v: -gUse });
  const fl = forceLimit(st, fid);
  const battAll = arms.reduce((s, a) => s + size(a), 0);
  if (battAll > fl) rep.grain.push({ label: `超出兵额（${Math.round(battAll)}/${Math.round(fl)}）`, v: -(battAll - fl) * R.grainPerBatt });
  if (gAbroad) rep.grain.push({ label: '境外转运', v: -gAbroad });
  const cap = granaryCap(st, fid);
  if (f.grain > cap) rep.grain.push({ label: `存粮腐坏（仓储上限 ${q('grain', cap)}）`, v: -spoil(f.grain, cap) });
  rep.coin.push({ label: '各郡赋税商旅', v: cIn });
  rep.coin.push(...tradeLedger(st, fid));
  if (idle) rep.coin.push({ label: '闲置之工折钱', v: idle });
  const mts = isTribe(fid) && !isFar(fid) ? [] : martsOf(st, fid), marts = mts.map(martOf);
  const mc = (far: boolean) => mts.reduce((s, t, i) => s + (strange(fid, t) === far ? marts[i].coin : 0), 0);
  if (mc(false)) rep.coin.push({ label: '与部族互市', v: mc(false) });
  if (mc(true)) rep.coin.push({ label: '与外国互市', v: mc(true) });
  const batt = arms.reduce((s, a) => s + size(a), 0);
  const us = upkeepScale(st, f);
  rep.coin.push({ label: us.k > 1.05 ? (us.k < 2 ? `军饷（军制增加 ${Math.round((us.k - 1) * 100)}%）` : `军饷（军制 ×${Math.round(us.k)}）`) : '军饷', v: -batt * coinPerBatt(st, f) });
  if (batt > fl) rep.coin.push({ label: '超出兵额', v: -(batt - fl) * R.coinPerBatt * us.k });
  const govs = cs.filter((c) => c.governor && (c.kind === 'seat' || c.kind === 'tribe')).length;
  // 附庸纳贡
  const dues = f.overlord && st.facs[f.overlord]?.alive ? taxRate(st, fid) : 0;
  if (dues) rep.coin.push({ label: `向${st.facs[f.overlord!].name}纳贡`, v: -cIn * dues });
  const trib = subsOf(st, fid).reduce((s, x) => s + tributeOf(st, x), 0);
  if (trib) rep.coin.push({ label: '附庸贡赋', v: trib * (1 + mod(st, f, 'tribute')) });
  // 朝廷给讨贼的将领发粮饷：地少兵多的，按兵马补给大半
  const O = f.overlord ? st.facs[f.overlord] : undefined;
  if (O?.alive && O.court) {
    // 讨贼时补八成；太平时只养得起本部三营
    const war = Object.values(st.facs).some((e) => e.alive && e.rebel && atWarF(st, fid, e.id));
    const short = Math.max(0, Math.min(war ? batt : 3, batt) - cs.filter((c) => c.kind === 'seat').length * 3 - cs.filter((c) => c.kind !== 'seat').length);
    const k = war ? 0.8 : 0.6;
    if (short > 0) { rep.grain.push({ label: '朝廷拨粮', v: short * R.grainPerBatt * k }); rep.coin.push({ label: '朝廷军饷', v: short * R.coinPerBatt * k }); }
  }
  if (govs) rep.coin.push({ label: '太守俸禄', v: -govs * R.govSalary });
  const share = isTribe(fid) && !isFar(fid) ? 0 : stateShare(f, cs.length);
  if (share > 0) rep.coin.push({ label: `国用：官吏、驿传、转运（赋税的 ${Math.round(share * 100)}%）`, v: -cIn * share });
  if (rush) rep.coin.push({ label: '急办编户', v: -rush });
  const wp = workGoing(f) ? workPay(f) : null;
  if (wp) { rep.coin.push({ label: `大役：${WORK[f.work!.id].name}`, v: -wp.coin }); rep.grain.push({ label: `大役：${WORK[f.work!.id].name}`, v: -wp.grain }); }
  rep.manpower.push({ label: '各郡丁口', v: mIn });
  const M = modsOf(st, f);
  rep.iron.push({ label: '矿冶', v: iIn });
  const mi = marts.reduce((s, m) => s + (m.iron ?? 0), 0), mh = marts.reduce((s, m) => s + (m.horse ?? 0), 0);
  if (mi) rep.iron.push({ label: '与部族互市', v: mi });
  if (M.iron) rep.iron.push({ label: '方略理念', v: M.iron });
  if (M.ironP && iIn) rep.iron.push({ label: '任务修正', v: iIn * M.ironP });
  rep.horse.push({ label: '牧场', v: hIn });
  if (mh) rep.horse.push({ label: '与部族互市', v: mh });
  if (M.horse) rep.horse.push({ label: '方略理念', v: M.horse });
  if (M.horseP && hIn) rep.horse.push({ label: '任务修正', v: hIn * M.horseP });
  rep.sci.push({ label: '各郡', v: sIn });
  const rl = char(st, f.ruler), ad = char(st, f.advisor);
  const think = 1 + (rl ? rl.wit * 0.1 : 0) + (ad ? ad.wit * 0.05 : 0);
  rep.sci.push({ label: '主公与军师筹谋', v: think * (1 + (M.sci ?? 0)) });
  rep.prestige.push({ label: '基础', v: 0.5 });
  if (M.prestige) rep.prestige.push({ label: '方略理念任务', v: M.prestige });
  if (M.legit) rep.legit.push({ label: '方略理念任务', v: M.legit });
  if (st.flags.emperor === fid) { rep.legit.push({ label: '挟天子', v: 0.6 }); rep.prestige.push({ label: '挟天子', v: 0.3 }); }
  if (f.rank) rep.prestige.push({ label: '爵位', v: 0.25 * f.rank });
  if (f.legit > 60) rep.legit.push({ label: '大义回落', v: -(f.legit - 60) * 0.05 });
  const reg = tameFame(st, fid);
  if (reg) rep.prestige.push({ label: '编户', v: -reg });
  const pc = prestigeCap(f);
  if (f.prestige > pc) rep.prestige.push({ label: `名望消退（${pc} 以上每季 ${PRESTIGE_FADE * 100}%）`, v: -(f.prestige - pc) * PRESTIGE_FADE });
  return rep;
}

/** 名望：超过“够用”的部分每季消退（爵位越高，够用的越多） */
const PRESTIGE_FADE = 0.03;
export const prestigeCap = (f: Faction) => 150 + 50 * f.rank;
/** 军制：年代越晚、方略越多，兵甲越精、饷银越高。200 年后每年 +0.15，方略超过 12 项每项 +0.35 */
const UPKEEP_ERA = 0.15, UPKEEP_TECH = 0.35, UPKEEP_FROM_YEAR = 200, UPKEEP_FREE_TECHS = 12;
export function upkeepScale(st: GameState, f: Faction): { k: number; era: number; tech: number } {
  const era = UPKEEP_ERA * Math.max(0, yearOf(st.turn) - UPKEEP_FROM_YEAR);
  const tech = UPKEEP_TECH * Math.max(0, f.techs.length - UPKEEP_FREE_TECHS);
  return { k: 1 + era + tech, era, tech };
}
/** 每营每季的军饷（含方略理念的增减） */
export const coinPerBatt = (st: GameState, f: Faction) => R.coinPerBatt * upkeepScale(st, f).k * Math.max(0.3, 1 + mod(st, f, 'upkeep'));
