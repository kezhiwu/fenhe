// 占据、新附、已治。一座城在谁手里是一回事，归谁、治理到了几分是另一回事：
// 打下来的先算占据（held 记着原主），议和才定归属；归了自己的要编户，编完才照常纳赋征兵；本是故土的不必编。
// 一时得地太多，官吏不够分派，叫未治之地过多（glut），各地民心都受拖累。占据之地议和时归谁，看 spoils.ts；每季怎么往前办、怎么闹出民变，看 realm/settle.ts。
import { landMoved, memoBy } from '../core/memo';
import { HOLD } from '../core/rules';
import type { County, FacId, GameState, Ledger } from '../core/types';
import { atWar, char, claimed, govOf, landOf, worth } from '../core/util';
import { isTribe } from './facts';
import { mod } from './mods';
import { realmy } from './spheres';

/** held 占据（和约未定）、new 新附（还没编户）、own 已治 */
export type Hold = 'held' | 'new' | 'own';
/** 叛军、塞外部族不设官署，也就谈不上编户 */
const rough = (st: GameState, f: FacId) => { const F = st.facs[f]; return !F || !!F.rebel || (isTribe(f) && !realmy(f)); };
export function holdOf(st: GameState, c: County): Hold {
  if (c.held && atWar(st, c.owner, c.held.of) && st.facs[c.held.of]?.alive) return 'held';
  return c.core === c.owner || c.reg === c.owner || rough(st, c.owner) ? 'own' : 'new';
}
/** 赋税、粮、兵源、学识收得到几成 */
export const takeOf = (st: GameState, c: County) => { const h = holdOf(st, c); return h === 'own' ? 1 : h === 'new' ? HOLD.fresh : HOLD.held; };
/** 不能征兵、营建的缘故 */
export const whyNoLevy = (st: GameState, c: County) => { const h = holdOf(st, c); return h === 'own' ? null : h === 'held' ? '占据之地，和约未定，不能征兵' : '尚未编户，不能征兵'; };
export const whyNoWorks = (st: GameState, c: County) => (holdOf(st, c) === 'held' ? '占据之地，和约未定，不能营建与募民' : null);

/** 一家手里还没编户的地方 */
export const freshOf = (st: GameState, f: FacId) => landOf(st, f).filter((c) => holdOf(st, c) === 'new');
/** a 从 b 手里占来、和约未定的地方 */
export const heldFrom = (st: GameState, a: FacId, b: FacId) => landOf(st, a).filter((c) => c.held?.of === b);

/** 记下原主：和约未定以前，名分上还是它的。cap 本是它的治所，up 它又是从谁手里占来的 */
export function grab(st: GameState, c: County, of: FacId, cap = false, up?: FacId) {
  if (!atWar(st, c.owner, of)) return;
  c.held = { of, ...(cap && { cap }), ...(up && up !== c.owner && { up }) };
  landMoved(st);
}

// ———————— 编户 ————————
/** 每季编得了几成，从哪几样来（倍数） */
export function tameRate(st: GameState, c: County): { v: number; parts: Ledger[] } {
  const F = st.facs[c.owner], parts: Ledger[] = [], g = govOf(st, c), nc = mod(st, F, 'notCore'), k = HOLD.pace[F.settle ?? 1];
  let v = 1 / HOLD.turns;
  const x = (label: string, m: number) => { if (Math.abs(m - 1) > 0.005) { parts.push({ label, v: m }); v *= m; } };
  x(F.settle === 2 ? '急办' : '缓办', k);
  if (claimed(st, c.owner, c.jun)) x('宣称之地', HOLD.claim);
  if (g) x(`太守${g.name}`, Math.max(0.7, 1 + (g.pol - 10) * HOLD.gov));
  if (c.blds.office) x('官署', 1 + HOLD.office);
  if (nc) x('安抚新附', 1 + nc * HOLD.notCore);
  if (c.order < HOLD.sourAt) x('民心不附', HOLD.sour);
  if (F.prestige < 1) x('名望不足', HOLD.poor);
  return { v, parts };
}
/** 编完还要几季 */
export const tameLeft = (st: GameState, c: County) => Math.max(1, Math.ceil((1 - (c.tame ?? 0)) / tameRate(st, c).v - 0.01));
/** 编户每季耗多少名望 */
export const tameFame = (st: GameState, f: FacId) => freshOf(st, f).reduce((s, c) => s + (c.kind === 'seat' ? HOLD.seat : c.kind === 'tribe' ? HOLD.tribe : HOLD.site), 0) * HOLD.pace[st.facs[f].settle ?? 1];

// ———————— 未治之地 ————————
export interface Glut { load: number; room: number; k: number; parts: Ledger[] }
/** 手里还没治理停当的有多少，官吏一时顾得过来的又有多少。k 是两者之比，一就是刚好顾满 */
export const glutOf = memoBy((st: GameState, f: string): Glut => {
  const F = st.facs[f], parts: Ledger[] = [];
  if (!F?.alive || rough(st, f)) return { load: 0, room: 1, k: 0, parts };
  let load = 0, calm = 0;
  for (const c of landOf(st, f)) { const h = holdOf(st, c), w = worth(c); if (h === 'own') calm += w; else load += w * (h === 'new' ? 1 - (c.tame ?? 0) : 0.5); }
  parts.push({ label: '各家皆有', v: HOLD.room }, { label: '已治之地', v: calm * HOLD.roomPer });
  const s = char(st, F.steward);
  if (s) parts.push({ label: `长史${s.name}`, v: s.pol * HOLD.steward });
  if (F.rank) parts.push({ label: '爵位', v: F.rank * HOLD.rank });
  const room = parts.reduce((a, x) => a + x.v, 0);
  return { load, room, k: load / room, parts };
});
/** 和约照这样定下来，未治之地会到几成：got 归本方的，back 还给别人的 */
export function glutAfter(st: GameState, f: FacId, got: County[], back: County[]): number {
  const { load, room } = glutOf(st, f), was = (c: County) => (c.owner === f && holdOf(st, c) === 'held' ? 0.5 : 0);
  const v = got.reduce((s, c) => s + worth(c) * ((c.core === f || c.reg === f ? 0 : 1) - was(c)), 0) - back.reduce((s, c) => s + worth(c) * was(c), 0);
  return Math.max(0, load + v) / room;
}
/** 未治之地到了 k 倍，各地民心减几分 */
export const glutDrag = (k: number) => (k < HOLD.from ? 0 : Math.min(HOLD.orderMax, Math.round(k * HOLD.order)));
export const glutOrder = (st: GameState, f: FacId) => glutDrag(glutOf(st, f).k);
