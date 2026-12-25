// 理念：方略越多理念槽越多；用学来买理念（与方略共用一池学）
import { COMBOS, IDEA_GROUP, IDEA_GROUPS, SLOT_AT } from './content';
import { techCost, techGap } from './econ';
import { groupDone, mod } from './mods';
import type { FacId, Faction, GameState } from './types';
import { countiesOf, char, enemiesOf, hasTrait, log, rand, yearOf } from './util';

export const slotsOpen = (F: Faction) => SLOT_AT.filter((n) => F.techs.length >= n).length;
export const ideasOwned = (F: Faction) => Object.values(F.ideas ?? {}).reduce((s, n) => s + n, 0);
/** 下一条理念的价钱：随年代涨（学的产出也在涨），已学越多越贵 */
export function ideaCost(st: GameState, F: Faction): number {
  const y = yearOf(st.turn) - 184;
  return Math.round((40 + 5 * y) * (1 + 0.03 * ideasOwned(F)) * Math.max(0.3, 1 + mod(st, F, 'idea')));
}
export function whyNotPick(st: GameState, F: Faction, g: string): string | null {
  if (!IDEA_GROUP[g]) return '无效';
  if (F.groups.includes(g)) return '已选';
  const open = slotsOpen(F);
  if (F.groups.length >= open) return open < SLOT_AT.length ? `下一个理念槽需 ${SLOT_AT[open]} 项方略` : '理念槽已满';
  return null;
}
export function pickGroup(st: GameState, F: Faction, g: string): boolean {
  if (whyNotPick(st, F, g)) return false;
  F.groups.push(g);
  F.ideas[g] ??= 0;
  return true;
}
/** 放弃一组：已学的理念作废 */
export function dropGroup(st: GameState, F: Faction, g: string) {
  F.groups = F.groups.filter((x) => x !== g);
  delete F.ideas[g];
}
export function whyNotBuy(st: GameState, F: Faction, g: string): string | null {
  if (!F.groups.includes(g)) return '须先将该组放入理念槽';
  if (groupDone(F, g)) return '已学满';
  const k = ideaCost(st, F);
  if (F.sci < k) return `学不足（需 ${k}）`;
  return null;
}
export function buyIdea(st: GameState, F: Faction, g: string): boolean {
  if (whyNotBuy(st, F, g)) return false;
  F.sci -= ideaCost(st, F);
  const n = (F.ideas[g] ?? 0);
  const grp = IDEA_GROUP[g];
  F.ideas[g] = n + 1;
  if (F.id === st.player) {
    log(st, `理念：${grp.name}·${grp.ideas[n].name}`);
    if (n + 1 >= grp.ideas.length) {
      log(st, `${grp.name}理念学成`);
      for (const c of COMBOS) if ((c.a === g || c.b === g) && groupDone(F, c.a) && groupDone(F, c.b)) log(st, `理念组合「${c.name}」生效`);
    }
  }
  return true;
}
/** 已经两组都选了、还差学满的组合；以及只选了一组的组合（给界面提示） */
export function combosOf(F: Faction) {
  return COMBOS.map((c) => ({ ...c, on: groupDone(F, c.a) && groupDone(F, c.b), half: F.groups.includes(c.a) || F.groups.includes(c.b) }));
}

// —— 电脑 ——
const NORTH = new Set(['dong', 'mateng', 'hansui', 'gongsunzan', 'xiongnu', 'wuhuan', 'xianbei', 'gongsundu']);
const SOUTH = new Set(['sunce', 'liubiao', 'shixie', 'zangba']);
function groupScore(st: GameState, f: FacId, g: string): number {
  const F = st.facs[f];
  const grp = IDEA_GROUP[g];
  const ruler = char(st, F.ruler);
  let v = 1 + rand(st) * 0.6;
  if (grp.cat === 'mil' && enemiesOf(st, f).length) v += 0.5;
  if (g === 'qishe' && (NORTH.has(f) || hasTrait(ruler, '骑将'))) v += 1.2;
  if (g === 'zhoushi') v += SOUTH.has(f) ? 1.2 : -0.6;
  if (g === 'huairou') v += countiesOf(st, f).filter((c) => c.kind === 'tribe').length >= 2 ? 1 : -0.3;
  if (g === 'lijiao' && F.legit < 40) v += 0.6;
  if (g === 'mouluo' && (ruler?.wit ?? 0) >= 17) v += 0.5;
  if (g === 'nongzhan' || g === 'shanggu') v += 0.4;
  for (const c of COMBOS) if ((c.a === g && F.groups.includes(c.b)) || (c.b === g && F.groups.includes(c.a))) v += 0.6;
  return v;
}
export function aiIdeas(st: GameState, f: FacId) {
  const F = st.facs[f];
  while (F.groups.length < slotsOpen(F)) {
    const opts = IDEA_GROUPS.filter((g) => !F.groups.includes(g.id)).map((g) => ({ g: g.id, v: groupScore(st, f, g.id) })).sort((a, b) => b.v - a.v);
    if (!opts.length) break;
    pickGroup(st, F, opts[0].g);
  }
  // 方略超前（贵）或没有可研究的，才把学花在理念上；否则留一半给方略
  const g = F.groups.find((x) => !groupDone(F, x));
  if (!g) return;
  const k = ideaCost(st, F);
  const rc = F.research ? techCost(st, F, F.research) : 0;
  const ahead = F.research ? techGap(st, F.research) > 0 : true;
  if (F.sci >= k && (ahead || F.sci - k >= rc * 0.6)) buyIdea(st, F, g);
}
