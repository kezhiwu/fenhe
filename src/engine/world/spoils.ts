// 打下来的地方归谁。攻下、招降的时候走 take：本是自家的光复，本是友军的交还，正与原主交战的先算占据，其余直接归本方。
// 罢兵的时候走 share：哪几处认归占着的人，哪几处还给原主。和约（realm/peace.ts）、事件里的停战（evkit.ts）、灭国都从这里过。
import { landMoved } from '../core/memo';
import { HOLD } from '../core/rules';
import type { County, FacId, GameState } from '../core/types';
import { allied, atWar, chiefOf, landOf } from '../core/util';
import { grab, holdOf } from './hold';
import { setOwner } from './land';
import { alarm } from './wary';

/** 还给原主。驻军由叫它的人撤走 */
export function handBack(st: GameState, c: County) {
  const h = c.held;
  if (!h) return;
  setOwner(st, c, h.of);
  c.siege = undefined; c.queue = []; c.governor = undefined; c.captured = undefined;
  c.order = Math.max(c.order, HOLD.back);
  if (h.cap) st.facs[h.of].capital = c.id;
  if (h.up) grab(st, c, h.up); // 原主也是从别家占来的，那边的仗还没打完
}
/** 认归占着的一方：四邻记一笔戒心，从头编户 */
export function confirm(st: GameState, c: County) {
  const h = c.held;
  if (!h) return;
  alarm(st, c.owner, [{ c, from: h.of }], 'take');
  c.held = undefined; c.captured = st.turn;
  landMoved(st);
}
/** 两边（连同附庸）彼此占着的地方 */
export const heldBetween = (st: GameState, a: FacId, b: FacId): County[] => {
  const A = chiefOf(st, a), B = chiefOf(st, b);
  return st.counties.filter((c) => { if (!c.held) return false; const x = chiefOf(st, c.owner), y = chiefOf(st, c.held.of); return (x === A && y === B) || (x === B && y === A); });
};
/** 罢兵时了结占据之地：keep 说哪几处归占着的人，其余各归旧主。一家手里只剩占来的地方时，留最后一处不还，免得无处立足 */
export function share(st: GameState, a: FacId, b: FacId, keep: (c: County) => boolean = () => false) {
  const L = heldBetween(st, a, b), back = L.filter((c) => !keep(c));
  for (const c of L) if (keep(c)) confirm(st, c);
  for (const c of back) if (landOf(st, c.owner).length > 1) handBack(st, c); else confirm(st, c);
}
/** 原主亡了：占着的就归占着的人；有人承接它的家业、又正与占着的人交战的，这笔账由承接的人接着算 */
export function confirmAll(st: GameState, of: FacId, heir?: FacId) {
  for (const c of st.counties) if (c.held?.of === of) { if (heir && heir !== c.owner && atWar(st, c.owner, heir)) grab(st, c, heir); else confirm(st, c); }
}
/** 仗已经由别的缘故停了，占据之地还没个说法的：各守现状 */
export function tidyHeld(st: GameState) { for (const c of st.counties) if (c.held && holdOf(st, c) !== 'held') confirm(st, c); }

/** 夺下一处。how：free 光复自家的，friend 替友军夺回的，held 先算占据，new 直接归本方 */
export function take(st: GameState, c: County, by: FacId): { to: FacId; how: 'free' | 'friend' | 'held' | 'new' } {
  const from = c.owner, F = st.facs[from], h = holdOf(st, c) === 'held' ? c.held! : undefined, cap = F?.capital === c.id;
  if (h && allied(st, by, h.of)) { handBack(st, c); return { to: h.of, how: h.of === by ? 'free' : 'friend' }; }
  setOwner(st, c, by);
  c.captured = st.turn;
  if (from !== 'none' && !F?.rebel && !st.facs[by]?.rebel && atWar(st, by, from)) { grab(st, c, from, cap, h?.of); return { to: by, how: 'held' }; }
  alarm(st, by, [{ c, from }], 'take');
  if (F?.rebel) c.tame = HOLD.meek; // 从叛军手里拿回来的，百姓愿意归附
  return { to: by, how: 'new' };
}
/** 一家并入另一家，城池随着过去：它从别人那里占来的，仗没打完就还是占据之地 */
export function passOn(st: GameState, c: County, to: FacId) {
  const h = c.held;
  setOwner(st, c, to);
  c.queue = []; c.siege = undefined;
  if (h && h.of !== to) grab(st, c, h.of, h.cap, h.up);
}
