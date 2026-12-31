// 产出：一块地、一座城出多少，住得下多少人，民心往哪里去。
import { CENTER_YIELD, IMPS, TERRAIN, type Yield } from '../core/content';
import { RULES as R } from '../core/rules';
import type { County, GameState, Ledger } from '../core/types';
import { char, govOf, hasTrait, wholeJun } from '../core/util';
import { seatCount } from '../world/facts';
import { glutOrder, holdOf, takeOf } from '../world/hold';
import { mod, Mods, modsOf } from '../world/mods';
import { tierOf, TIERS } from './tier';
import { WORK_ORDER, WORK_ORDER_FAST, workGoing } from './works';

/** 郡城地块的产出：郡治最多，县城次之，关隘、营垒、部族更少 */
export const CENTER_BY_KIND: Record<County['kind'], Yield> = {
  seat: CENTER_YIELD, xian: { F: 2, P: 1, C: 2 }, pass: { P: 1, C: 1 }, fort: { F: 1, P: 1, C: 1 }, tribe: { F: 1, P: 1, horse: 0.5 },
};

type Full = Required<Yield>;
const zero = (): Full => ({ F: 0, P: 0, C: 0, S: 0, iron: 0, horse: 0, man: 0 });
const set = (a: Full, b: Full) => { a.F = b.F; a.P = b.P; a.C = b.C; a.S = b.S; a.iron = b.iron; a.horse = b.horse; a.man = b.man; };
const add = (a: Full, b: Full, k = 1) => {
  a.F += b.F * k; a.P += b.P * k; a.C += b.C * k; a.S += b.S * k; a.iron += b.iron * k; a.horse += b.horse * k; a.man += b.man * k;
};
/** 七项补齐（表里只写有的），算产出时不必逐项判空 */
const full = (y: Yield): Full => ({ ...zero(), ...y });
const fullOf = <K extends string, T>(m: Record<K, T>, get: (x: T) => Yield) => Object.fromEntries(Object.entries(m).map(([k, x]) => [k, full(get(x as T))])) as Record<K, Full>;
const CENTER_Y = fullOf(CENTER_BY_KIND, (y) => y), CENTER0 = full(CENTER_YIELD), TERRAIN_Y = fullOf(TERRAIN, (x) => x.y), IMP_Y = fullOf(IMPS, (x) => x.per);

/** 一块地的产出写进 y；M 是主人家的加成 */
function yieldInto(y: Full, c: County, i: number, M: Mods): Full {
  if (i === 0) { set(y, CENTER_Y[c.kind] ?? CENTER0); return y; }
  const t = c.tiles[i];
  set(y, TERRAIN_Y[t.t]);
  if (t.t === 'river') { y.F += M.riverF ?? 0; if (M.waterP) y.F *= 1 + M.waterP; }
  if (t.imp && t.lvl > 0) {
    add(y, IMP_Y[t.imp], t.lvl);
    if (t.imp === 'farm') y.F += (M.farmF ?? 0) * t.lvl;
    if (t.imp === 'colony') { y.F += (M.colonyF ?? 0) * t.lvl; if (M.colonyP) y.F *= 1 + M.colonyP; }
    if (t.imp === 'town') { y.C += (M.townC ?? 0) * t.lvl; if (M.townP) y.C *= 1 + M.townP; }
    if (t.imp === 'mine' || t.imp === 'fishery') { y.C += M.tradeC ?? 0; if (M.mineP) y.C *= 1 + M.mineP; }
  }
  return y;
}
export const tileYield = (st: GameState, c: County, i: number): Full => yieldInto(zero(), c, i, modsOf(st, st.facs[c.owner]));
/** 一块地值不值得先耕 */
const worth = (y: Full) => y.F * 1.3 + y.P + y.C * 0.9 + y.S * 1.2 + y.iron * 1.5 + y.horse * 1.5 + y.man * 4;

export function housingOf(st: GameState, c: County) {
  return c.housing + (c.blds.granary ?? 0) * 2 + Math.round(mod(st, st.facs[c.owner], 'housing'));
}

export function orderTarget(st: GameState, c: County): { v: number; parts: Ledger[] } {
  const f = st.facs[c.owner];
  const parts: Ledger[] = [{ label: '基础', v: R.orderBase }];
  if (c.blds.office) parts.push({ label: '官署', v: 10 });
  if (c.blds.academy) parts.push({ label: '学宫', v: 3 * c.blds.academy });
  const gov = govOf(st, c);
  if (gov) parts.push({ label: `太守${gov.name}`, v: Math.round((gov.pol - 10) * 0.8 * (c.blds.office ? 1.5 : 1)) + (hasTrait(gov, '仁德') ? 4 : 0) });
  if (wholeJun(st, c)) parts.push({ label: '全郡归一', v: R.wholeJunOrder });
  const tier = TIERS[tierOf(c)];
  if (tier.order) parts.push({ label: tier.name, v: tier.order });
  if (f) {
    if (f.rank) parts.push({ label: '爵位', v: f.rank * 2 });
    if (hasTrait(char(st, f.ruler), '仁德')) parts.push({ label: '主公仁德', v: 3 });
    const lg = Math.round((f.legit - 50) / 5);
    if (lg) parts.push({ label: '大义', v: lg });
    const ex = -Math.round(f.exhaustion / 3);
    if (ex) parts.push({ label: '厌战', v: ex });
    const mo = Math.round(mod(st, f, 'order'));
    if (mo) parts.push({ label: '方略理念', v: mo });
    if (f.grain <= 0) parts.push({ label: '缺粮', v: -12 });
    if (f.work && workGoing(f)) parts.push({ label: '大役', v: f.work.pace > 1 ? -WORK_ORDER_FAST : -WORK_ORDER });
    // 疆域过广：超过 20 郡，每多 2 郡民心 −1（最多 −15），鞭长莫及
    const over = Math.min(15, Math.floor(Math.max(0, seatCount(st, f.id) - 20) / 2));
    if (over > 0) parts.push({ label: '疆域过广', v: -over });
  }
  const h = holdOf(st, c);
  if (h === 'held') parts.push({ label: '占据', v: -R.orderHeld });
  else if (h === 'new') parts.push({ label: '新附', v: -Math.round(R.orderFresh * (1 - (c.tame ?? 0))) });
  else if (c.captured !== undefined) {
    const k = Math.max(0, 1 - (st.turn - c.captured) / 8);
    if (k > 0) parts.push({ label: '易主未久', v: -Math.round(R.orderBack * k) });
  }
  if (c.core !== c.owner) {
    const v = h === 'own' ? R.orderReg : R.orderNotCore, nc = Math.min(v, Math.round(mod(st, f, 'notCore')));
    parts.push({ label: '非故地', v: -v });
    if (nc) parts.push({ label: '安抚新附', v: nc });
  }
  const glut = f ? glutOrder(st, f.id) : 0;
  if (glut) parts.push({ label: '未治之地过多', v: -glut });
  const v = Math.max(5, Math.min(100, parts.reduce((s, p) => s + p.v, 0)));
  return { v, parts };
}

export interface CountyOut extends Full {
  worked: number[];
  spec: number;
  mult: number; // 民心 × 太守
  food: number; // 人口吃掉的粮
  surplus: number;
  housing: number;
}
export interface YieldPart { label: string; y: Full }
/** 草稿本：结账时一口气要算几百座城，七块地的产出反复写在这几页上 */
const PAGE = Array.from({ length: 7 }, zero), RATE = [0, 0, 0, 0, 0, 0, 0];
/** 一座城一季的产出。parts：给一个空单子，把明细（耕作、闲民、建筑）记进去 */
export function countyOut(st: GameState, c: County, parts?: YieldPart[]): CountyOut {
  const f = st.facs[c.owner], M = modsOf(st, f);
  for (let i = 0; i < 7; i++) RATE[i] = worth(yieldInto(PAGE[i], c, i, M));
  // 好地先耕，一样好的按次序
  const ring = [1, 2, 3, 4, 5, 6];
  for (let i = 1; i < 6; i++) {
    const x = ring[i];
    let j = i;
    for (; j > 0 && RATE[ring[j - 1]] < RATE[x]; j--) ring[j] = ring[j - 1];
    ring[j] = x;
  }
  const worked = [0, ...ring.slice(0, Math.min(Math.floor(c.pop), 6))];
  const base = zero();
  for (const i of worked) add(base, PAGE[i]);
  parts?.push({ label: `耕作 ${worked.length} 块地`, y: { ...base } });
  const spec = Math.max(0, Math.floor(c.pop) - 6);
  if (spec) { const y = { ...zero(), C: 2 * spec, S: spec }; add(base, y); parts?.push({ label: `闲民 ${spec}`, y }); }
  const B = c.blds;
  if (B.market || B.granary || B.academy || B.barracks) {
    const y = { ...zero(), C: 4 * (B.market ?? 0), F: 2 * (B.granary ?? 0), S: 2 * (B.academy ?? 0), man: 0.4 * (B.barracks ?? 0) };
    add(base, y);
    parts?.push({ label: '建筑', y });
  }
  base.man += Math.floor(c.pop) * R.manPerPop;
  const order = 0.55 + 0.45 * (c.order / 100);
  const gov = govOf(st, c);
  const govM = gov ? 1 + 0.02 * (gov.pol - 10) * (B.office ? 1.5 : 1) : 1;
  const mult = order * govM * (wholeJun(st, c) ? 1 + R.wholeJunOut : 1) * (1 + TIERS[tierOf(c)].out);
  let cm = 1, sm = 1, fm = 1, mm = 1;
  if (f) {
    cm += M.coin ?? 0; sm += M.sci ?? 0; fm += M.grain ?? 0; mm += M.man ?? 0;
    if (c.kind === 'tribe' && M.tribe) { cm += M.tribe; fm += M.tribe; mm += M.tribe; }
    const stw = char(st, f.steward);
    if (stw) cm += 0.01 * stw.pol;
    if (f.rank) { cm += 0.05 * f.rank; mm += 0.05 * f.rank; }
    if (gov && hasTrait(gov, '屯田')) fm += 0.1;
    if (gov && hasTrait(gov, '治世')) cm += 0.1;
  }
  const F = base.F * mult * fm, food = Math.floor(c.pop) * R.foodPerPop;
  return {
    F, P: base.P * mult, C: base.C * mult * cm, S: base.S * mult * sm,
    iron: base.iron, horse: base.horse, man: base.man * order * mm,
    worked, spec, mult, food, surplus: F - food, housing: housingOf(st, c),
  };
}
/** 每季实得：占据的、没编户的，粮、钱、学识、兵源只收得到几成（takeOf） */
export function netOut(st: GameState, c: County, o: CountyOut = countyOut(st, c)) {
  const k = takeOf(st, c);
  return { F: o.surplus > 0 ? o.surplus * (1 - R.grainTax * (1 - k)) : o.surplus, P: o.P, C: o.C * k, S: o.S * k, iron: o.iron * k, horse: o.horse * k, man: o.man * k };
}
