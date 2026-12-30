// 方略：价钱、鼓舞、研究。
import { armiesOf } from '../core/armies';
import { TECH, TECHS, TIER_COST } from '../core/content';
import type { BldId, FacId, Faction, GameState, ImpId, Ledger } from '../core/types';
import { countiesOf, log, yearOf } from '../core/util';
import { canResearch } from '../world/facts';
import { mod } from '../world/mods';

// 方略：价钱随级数涨；超前研究越早越贵（早 1 年 +24%，5 年 +200%，10 年 +600%），落后每晚一年便宜 5%（最多五成）；疆域越大越贵
const BEHIND_PER_YEAR = 0.05, BOOST_OFF = 0.3, SIZE_PER_SEAT = 0.025;
const aheadMult = (g: number) => 1 + 0.2 * g + 0.04 * g * g;
export function techCostParts(st: GameState, f: Faction, id: string): { v: number; parts: Ledger[] } {
  const t = TECH[id];
  const base = TIER_COST[t.tier - 1];
  const parts: Ledger[] = [{ label: `第 ${t.tier} 级`, v: base }];
  let v = base;
  const push = (label: string, k: number) => { const d = v * (k - 1); if (Math.abs(d) >= 0.5) { parts.push({ label, v: d }); v += d; } };
  const seats = countiesOf(st, f.id).filter((c) => c.kind === 'seat' || c.kind === 'tribe').length;
  push(`疆域 ${seats} 郡`, 1 + SIZE_PER_SEAT * seats);
  const gap = t.year - yearOf(st.turn);
  if (gap > 0) push(`超前 ${gap} 年`, aheadMult(gap));
  else if (gap < 0) push(`落后 ${-gap} 年，可循前人成法`, Math.max(0.5, 1 + BEHIND_PER_YEAR * gap));
  if (f.boosts.includes(id)) push('鼓舞', 1 - BOOST_OFF);
  const m = mod(st, f, 'tech');
  if (m) push('方略花费', 1 + m);
  return { v: Math.round(v), parts };
}
export const techCost = (st: GameState, f: Faction, id: string) => techCostParts(st, f, id).v;
/** 超前几年（负数是落后） */
export const techGap = (st: GameState, id: string) => TECH[id].year - yearOf(st.turn);
function boost(st: GameState, fid: FacId, id: string) {
  const f = st.facs[fid];
  if (!f || !TECH[id] || f.boosts.includes(id) || f.techs.includes(id)) return;
  f.boosts.push(id);
  if (fid === st.player) log(st, `鼓舞：「${TECH[id].name}」研究花费减少 ${BOOST_OFF * 100}%`);
}
function checkBoosts(st: GameState, f: Faction) {
  const cs = countiesOf(st, f.id);
  const tiles = cs.flatMap((c) => c.tiles);
  const n = (imp: ImpId) => tiles.filter((t) => t.imp === imp && t.lvl > 0).length;
  const arms = armiesOf(st, f.id);
  const units = (u: 'inf' | 'cav' | 'arc') => arms.reduce((s, a) => s + a[u], 0);
  const pop = cs.reduce((s, c) => s + c.pop, 0);
  const blds = (b: BldId) => cs.filter((c) => (c.blds[b] ?? 0) > 0).length;
  const conds: Record<string, () => boolean> = {
    daitian: () => n('farm') >= 2,
    tuntian: () => n('farm') >= 5,
    shuili: () => tiles.some((t) => t.t === 'river' && t.imp === 'farm' && t.lvl > 0),
    hudiao: () => pop >= 60,
    changping: () => blds('granary') >= 3,
    yantie: () => n('mine') >= 3,
    fanche: () => n('farm') >= 12,
    caoyun: () => n('town') + n('fishery') >= 4,
    wuzhu: () => f.coin >= 1500,
    mintun: () => n('colony') >= 6,
    zhantian: () => pop >= 300,
    lianbing: () => f.wins >= 1,
    nuzhen: () => units('arc') >= 6,
    qishe: () => n('pasture') >= 2,
    piliche: () => f.caps >= 10,
    tongxiu: () => f.iron >= 60,
    liannu: () => units('arc') >= 15,
    bazhen: () => f.wins >= 20,
    mingguang: () => f.iron >= 150,
    juzhuang: () => units('cav') >= 20,
    chaju: () => cs.filter((c) => c.governor).length >= 2,
    lvling: () => blds('office') >= 1,
    yizhan: () => f.caps >= 3,
    wenjiao: () => blds('academy') >= 2,
    mufu: () => f.rank >= 1,
    kelin: () => cs.length > 0 && cs.reduce((s, c) => s + c.order, 0) / cs.length >= 60,
    lizhi: () => f.prestige >= 100,
    jiupin: () => st.chars.filter((c) => c.fac === f.id && c.status === 'active').length >= 20,
    taixue: () => blds('academy') >= 6,
    xinlv: () => cs.filter((c) => c.kind === 'seat').length >= 25,
    xuanxue: () => Object.values(f.ideas ?? {}).reduce((s, x) => s + x, 0) >= 20,
  };
  // 只看接下来能研究的，省事
  for (const t of TECHS) if (canResearch(f, t.id) && !f.boosts.includes(t.id) && conds[t.id]?.()) boost(st, f.id, t.id);
}

/** 方略：学分攒够了就成 */
export function study(st: GameState, fid: FacId) {
  const f = st.facs[fid];
  if (f.research && f.techs.includes(f.research)) f.research = null;
  if (f.research) {
    const cost = techCost(st, f, f.research);
    if (f.sci >= cost) {
      f.sci -= cost;
      f.techs.push(f.research);
      if (fid === st.player) log(st, `方略完成：「${TECH[f.research].name}」`);
      f.research = null;
    }
  }
  checkBoosts(st, f);
}
