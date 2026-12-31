// 附庸对宗主的离心：几分、从哪几样来，折成几等；眼下纳几成贡赋、随不随宗主出兵。
// 这里只管查问，不记账：离心随时照局面算出来，只有一时之感（抚慰、策动、归并他家）记在约里。办事看 realm/liege.ts。
import { LIEGE } from '../core/rules';
import type { Bond, FacId, GameState, Ledger, Tax } from '../core/types';
import { char, hasTrait, landOf, rel, worth } from '../core/util';
import { isTribe, power } from './facts';
import { isKin } from './family';
import { realmy } from './spheres';

/** 这些主公志在天下，不会请降为附庸 */
export const PROUD = new Set(['caocao', 'yuanshao', 'liubei', 'sunce', 'sunquan', 'liubiao', 'liuzhang', 'caopi', 'yuanshang', 'yuantan']);

/** 眼下这份约。换过宗主的，旧约不算 */
export const bondOf = (st: GameState, s: FacId): Bond | undefined => { const S = st.facs[s]; return S?.bond && S.bond.of === S.overlord ? S.bond : undefined; };
/** 讲得上离心的宗主：朝廷与臣下、客居的宾主不在此列 */
export const liegeOf = (st: GameState, s: FacId): FacId | undefined => { const S = st.facs[s], O = S?.overlord ? st.facs[S.overlord] : undefined; return S?.alive && O?.alive && !O.court && !S.guest ? O.id : undefined; };
/** 一家的附庸 */
export const subsOf = (st: GameState, o: FacId): FacId[] => Object.values(st.facs).filter((S) => S.alive && S.overlord === o).map((S) => S.id);
/** 疆域几分：郡治三，县城关隘一，部族半 */
export const breadth = (st: GameState, f: FacId) => landOf(st, f).reduce((s, c) => s + worth(c), 0);
export const taxOf = (st: GameState, s: FacId): Tax => bondOf(st, s)?.tax ?? 'fair';
/** 暗许外援的是哪一家 */
export const backerOf = (st: GameState, s: FacId): FacId | undefined => { const b = bondOf(st, s)?.back; return b && st.facs[b.f]?.alive ? b.f : undefined; };
/** 外援添几分离心：看它的军力 */
export const backing = (st: GameState, x: FacId, o: FacId) => Math.min(LIEGE.back.max, (power(st, x) / Math.max(1, power(st, o))) * LIEGE.back.k);

/** 一家附庸的离心，零到一百，从哪几样来 */
export function strayParts(st: GameState, s: FacId): { v: number; parts: Ledger[] } {
  const o = liegeOf(st, s), parts: Ledger[] = [], L = LIEGE;
  if (!o) return { v: 0, parts };
  const add = (label: string, v: number) => { if (Math.abs(v) >= 0.5) parts.push({ label, v }); };
  const S = st.facs[s], O = st.facs[o], B = bondOf(st, s), R = char(st, S.ruler), r = rel(st, s, o), top = Math.max(1, power(st, o)), n = st.turn - (S.vassalSince ?? st.turn), tax = L.tax[B?.tax ?? 'fair'].v, x = backerOf(st, s);
  add('基础', L.base);
  add('军力与宗主相较', Math.min(L.ownMost, (power(st, s) / top) * L.own));
  add('其余附庸之军力', Math.min(L.allMost, (subsOf(st, o).reduce((a, y) => a + (y === s ? 0 : power(st, y)), 0) / top) * L.all));
  add('好感', -r.opinion * L.love);
  add('归附日久', -Math.min(L.yearsMost, n * L.years));
  add('宗主大义', -(O.legit - 50) * L.right);
  add('宗主厌战', Math.max(0, O.exhaustion - L.weary) * L.wearyK);
  add('宗主内忧', (O.strain ?? 0) * L.strain);
  add('宗主位号', -O.rank * L.rank);
  if (st.turn - Number(st.flags[`reign_${o}`] ?? -99) <= 6) add('宗主新立', L.reign);
  if (R && isKin(st, R, O.ruler)) add('宗亲', -L.kin);
  if (r.kin) add('姻亲', -L.wed);
  if (r.hostage?.by === o && r.hostage.until > st.turn) add('遣子为质', -L.pawn);
  if (B?.fief !== undefined) add('受封之恩', -L.fief * Math.max(0, 1 - (st.turn - B.fief) / L.fiefFor));
  if (PROUD.has(S.ruler)) add('其主志在天下', L.proud);
  if (hasTrait(R, '野心')) add('其主有野心', L.bold);
  if (hasTrait(R, '忠义')) add('其主忠义', -L.loyal);
  if (isTribe(s) && !realmy(s)) add('部族', L.tribe);
  add(tax < -10 ? '立为藩屏' : tax < 0 ? '减免贡赋' : '加征贡赋', tax);
  if (B?.merge !== undefined) add('正在归并', L.fold);
  if (x) add('外援', backing(st, x, o));
  add('近来之事', B?.tilt ?? 0);
  return { v: Math.max(0, Math.min(100, parts.reduce((a, y) => a + y.v, 0))), parts };
}
export const strayOf = (st: GameState, s: FacId): number => strayParts(st, s).v;
/** 离心分四等 */
export const MOODS = ['恭顺', '观望', '疏离', '将叛'] as const;
export const gradeOf = (v: number): 0 | 1 | 2 | 3 => (v >= LIEGE.free ? 3 : v >= LIEGE.off ? 2 : v >= LIEGE.wait ? 1 : 0);
/** 离心的附庸不随宗主出兵，贡赋减半。玩家自己做附庸，去留由玩家定，照例从征纳贡 */
export const strays = (st: GameState, s: FacId): boolean => s !== st.player && strayOf(st, s) >= LIEGE.off;
/** 每季纳几成赋税给宗主 */
export const taxRate = (st: GameState, s: FacId): number => (liegeOf(st, s) ? LIEGE.tax[taxOf(st, s)].rate * (strays(st, s) ? 0.5 : 1) : st.facs[s]?.overlord ? LIEGE.tax.fair.rate : 0);
/** b 背弃 a 自立未久 */
export const turned = (st: GameState, a: FacId, b: FacId): boolean => { const x = st.facs[b]?.broke; return x?.of === a && st.turn - x.at <= LIEGE.sting; };
/** b 暗许 a 的附庸外援，已被查知 */
export const enticer = (st: GameState, a: FacId, b: FacId): boolean => subsOf(st, a).some((s) => { const x = bondOf(st, s)?.back; return !!x?.seen && x.f === b; });
