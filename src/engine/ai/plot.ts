// 电脑诸侯的暗中往来：认谁作宿敌，往谁家派细作，眼线攒够了拿来办什么事。
import { RIVAL, SPY } from '../core/rules';
import type { FacId, GameState } from '../core/types';
import { allied, atWar, enemiesOf, idleOf, rand, rel, worth } from '../core/util';
import { borders, isTribe, power } from '../world/facts';
import { liegeOf } from '../world/liege';
import { isRival, rivalry, rivalRealms } from '../world/rival';
import { realmy } from '../world/spheres';
import { extent, waryOf } from '../world/wary';
import { causes } from '../realm/cause';
import { sow, whySow } from '../realm/liege';
import { nameRival, rivalPicks } from '../realm/rival';
import { agents, forge, forgeables, recallSpy, sendSpy, setGuard, smear, spiesOut, spyMost, stir, stirables, whyForge, whySmear, whySpy, whyStir } from '../realm/spy';

/** 朝廷、叛军、寄人篱下的、塞外部族不用这些手段 */
const plain = (st: GameState, f: FacId) => { const F = st.facs[f]; return !!F.court || !!F.rebel || !!F.guest || (isTribe(f) && !realmy(f)); };

/** 挑宿敌：正在打的、有血仇的、占着故土的、好感低的、挨着又旗鼓相当的 */
export function aiRivals(st: GameState, f: FacId) {
  const F = st.facs[f];
  if (plain(st, f) || F.overlord || rivalRealms(st, f).length >= RIVAL.most || rand(st) >= 0.12) return;
  const mine = power(st, f);
  const L = rivalPicks(st, f).filter((o) => borders(st, f, o) || atWar(st, f, o)).map((o) => {
    const r = rel(st, f, o), home = st.counties.reduce((s, c) => s + (c.owner === o && c.core === f ? worth(c) : 0), 0);
    return { o, v: (r.war ? 2 : 0) + (F.revenge === o ? 3 : 0) + (isRival(st, o, f) ? 1.5 : 0) + Math.min(1.5, home * 0.3) + waryOf(st, o, f) / 40 - r.opinion / 40 - Math.abs(Math.log2(Math.max(0.1, power(st, o)) / Math.max(0.1, mine))) * 0.5 - (r.kin ? 2 : 0) };
  }).sort((a, b) => b.v - a.v);
  if (L[0] && L[0].v >= 0.8) nameRival(st, f, L[0].o);
}

/** 往谁家派细作最值得 */
function mark(st: GameState, f: FacId): FacId | undefined {
  const mine = power(st, f);
  return Object.keys(st.facs).filter((o) => borders(st, f, o) && !allied(st, f, o) && !whySpy(st, f, o)).map((o) => {
    const r = rel(st, f, o), k = mine / Math.max(1, power(st, o));
    return { o, v: (r.war ? 1.5 : 0) + (isRival(st, f, o) ? 1.5 : 0) + Math.min(1.5, k) + (forgeables(st, f, o)[0]?.v ?? 0) * 0.15 - r.opinion / 50 };
  }).sort((a, b) => b.v - a.v)[0]?.o;
}
/** 派细作、用眼线 */
export function aiSpies(st: GameState, f: FacId) {
  const F = st.facs[f];
  if (plain(st, f)) return;
  // 用：没有名目的先造名目；打着仗的煽动民变；对方独大，就教四邻提防它
  for (const o of Object.keys(F.ring ?? {})) {
    if (allied(st, f, o)) { recallSpy(st, f, o); continue; }
    const war = atWar(st, f, o);
    if (!war && !whyForge(st, f, o) && !causes(st, f, o).some((x) => x.k === 'jun')) { forge(st, f, o, forgeables(st, f, o)[0].jun); continue; }
    if (!whyStir(st, f, o) && (war || isRival(st, f, o))) {
      const c = stirables(st, o).find((x) => (x.riot ?? 0) + SPY.riot >= 60 && x.order - SPY.order < 40);
      if (c && rand(st) < 0.5) { stir(st, f, c.id); continue; }
    }
    const boss = liegeOf(st, o);
    if (boss && !whySow(st, f, o) && (atWar(st, f, boss) || rivalry(st, f, boss) || waryOf(st, boss, f) >= 45) && rand(st) < 0.5) { sow(st, f, o); continue; }
    if (extent(st, o) >= 0.25 && !whySmear(st, f, o) && rand(st) < 0.3) smear(st, f, o);
  }
  // 派：手头宽裕、朝中有闲人，才经营得起
  if (rand(st) >= 0.25 || F.coin < SPY.coin * 4) return;
  const idle = idleOf(st, f);
  if (spiesOut(F) < Math.min(spyMost(F), enemiesOf(st, f).length > 1 ? 1 : 2)) {
    const o = mark(st, f);
    if (o) { const c = agents(st, f, 1)[0]; sendSpy(st, f, o, c && idle.length >= 4 && c.wit > SPY.guest ? c.id : undefined); }
  } else if (!F.guard && F.rank >= 1 && idle.length >= 6) { const c = agents(st, f, 1)[0]; if (c?.wit >= 12) setGuard(st, f, c.id); }
}
