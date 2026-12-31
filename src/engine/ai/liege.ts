// 电脑诸侯怎么做宗主、怎么插手别家的附庸：离心重的减免、抚慰，近敌的立为藩屏，安分的归并；有仇的那一家，去拉拢它的附庸。
// 附庸什么时候举兵不在这里，各家同一本账，看 realm/liege.ts 的 vassalTick。
import { LIEGE } from '../core/rules';
import type { FacId, GameState } from '../core/types';
import { allied, atWar, countOf, enemiesOf, rand, rel } from '../core/util';
import { borders, isTribe, power } from '../world/facts';
import { bondOf, liegeOf, strayOf, subsOf, taxOf } from '../world/liege';
import { rivalry } from '../world/rival';
import { waryOf } from '../world/wary';
import { back, breakFree, setTax, soothe, startMerge, whyBack, whyMerge, whySoothe, whyTax } from '../realm/liege';

/** 做宗主的：一家一家看过去 */
export function aiLiege(st: GameState, f: FacId) {
  const F = st.facs[f];
  for (const s of subsOf(st, f)) {
    if (liegeOf(st, s) !== f) continue;
    const v = strayOf(st, s), tax = taxOf(st, s), busy = bondOf(st, s)?.merge !== undefined;
    // 贡赋：离心的宽待，恭顺的照常，缺钱时加征
    const want = s === st.player ? (rel(st, f, s).opinion >= 50 ? 'light' : 'fair')
      : v >= LIEGE.off - 5 ? (!busy && v >= LIEGE.off + 10 && countOf(st, s) >= 3 && enemiesOf(st, f).concat(Object.keys(st.facs).filter((o) => rivalry(st, f, o))).some((e) => borders(st, s, e)) ? 'shield' : 'light')
        : tax === 'shield' || tax === 'light' ? (v < LIEGE.wait - 10 ? 'fair' : tax)
          : F.coin < 80 && v < LIEGE.off - LIEGE.tax.heavy.v - 5 ? 'heavy' : F.coin > 300 ? 'fair' : tax;
    if (want !== tax && !whyTax(st, f, s, want) && rand(st) < 0.5) setTax(st, f, s, want);
    if (s === st.player) continue;
    if (v >= LIEGE.off + 5 && F.prestige > 30 && !whySoothe(st, f, s) && rand(st) < 0.5) soothe(st, f, s);
    // 归并：安分的、名望够的，慢慢办
    if (!busy && F.prestige > 40 && v < LIEGE.off - LIEGE.merge.gloom && !whyMerge(st, f, s) && rand(st) < (isTribe(s) ? 0.03 : 0.12)) startMerge(st, f, s);
  }
}
/** 朝廷的臣下：地广兵强的，不再奉诏 */
export function aiServe(st: GameState, f: FacId) {
  const O = st.facs[st.facs[f].overlord!];
  if (O?.court && countOf(st, f) > countOf(st, O.id) * 0.8 && rand(st) < 0.1) breakFree(st, f);
}
/** 插手别家：正在打的、认作宿敌的、忌惮的，看它有没有离心的附庸 */
export function aiEntice(st: GameState, f: FacId) {
  const F = st.facs[f];
  if (F.overlord || F.court || F.rebel || F.guest || isTribe(f) || F.coin < LIEGE.back.coin * 4 || rand(st) >= 0.06) return;
  const foe = (o: FacId) => !allied(st, f, o) && (atWar(st, f, o) || rivalry(st, f, o) || waryOf(st, o, f) >= 45);
  const L = Object.keys(st.facs).filter((s) => { const o = liegeOf(st, s); return !!o && s !== st.player && foe(o) && !whyBack(st, f, s); }).map((s) => ({ s, v: strayOf(st, s) + power(st, s) })).sort((a, b) => b.v - a.v);
  if (L[0] && L[0].v >= LIEGE.back.from + 10) back(st, f, L[0].s);
}
