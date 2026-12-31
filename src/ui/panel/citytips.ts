// 一座城的几本账怎么说：等第、人口、民心、守备、粮道、特产、每月钱粮。城池面板和地图上的提示说的是同一份。
import { RULES } from '../../engine/core/rules';
import { GOODS } from '../../engine/core/tradedata';
import type { County, GameState } from '../../engine/core/types';
import { dqm, hz, men, q, type Qty, sgn } from '../../engine/core/units';
import { garrison } from '../../engine/world/field';
import { takeOf } from '../../engine/world/hold';
import { modsText } from '../../engine/world/mods';
import { supplyMap } from '../../engine/econ/supply';
import { nextTier, tierOf, TIERS } from '../../engine/econ/tier';
import { priceOf } from '../../engine/econ/trade';
import { type CountyOut, countyOut, housingOf, netOut, orderTarget, type YieldPart } from '../../engine/econ/yields';
import { siteDef } from '../../engine/war/war';
import type { TipData } from '../kit/tip';

export type Row = [string, string, 'good' | 'bad' | ''];
/** 倍率写成百分比：1.25 → +25% */
export const pctUp = (v: number) => { const p = Math.round((v - 1) * 100); return p === 0 ? '±0' : (p > 0 ? '+' : '−') + Math.abs(p) + '%'; };

export function tierTip(c: County): TipData {
  const t = TIERS[tierOf(c)], nx = nextTier(c);
  return { h: t.name, s: t.out ? `产出 +${Math.round(t.out * 100)}%，民心 +${t.order}` : '', b: !nx ? '已达最高等第。' : nx.dev && nx.pop ? `再开垦营建${hz(nx.dev)}级、添${q('pop', nx.pop, true)}，便是${nx.name}。` : nx.dev ? `再开垦营建${hz(nx.dev)}级，便是${nx.name}。` : `再添${q('pop', nx.pop, true)}，便是${nx.name}。`, g: 'tier' };
}
/** 人口几个月后添一户：已住满、余粮不足的给无穷大 */
export function popIn(st: GameState, c: County, o: CountyOut): number {
  const perM = o.surplus > 0 ? (o.surplus * (1 - RULES.grainTax)) / 3 : 0;
  return c.pop >= housingOf(st, c) || perM <= 0 ? Infinity : Math.max(1, Math.ceil((RULES.growthBase + RULES.growthPerPop * c.pop - c.growth) / perM));
}
export function popTip(st: GameState, c: County, o = countyOut(st, c)): TipData {
  const room = housingOf(st, c);
  return { h: '人口', s: `${q('pop', c.pop, true)}，上限 ${q('pop', room, true)}`, rows: [['添丁', c.pop >= room ? '已达上限，修建粮仓可提高' : o.surplus <= 0 ? '余粮不足，人口停止增长' : `约${hz(popIn(st, c, o))}个月后增加${q('pop', 1, true)}`, o.surplus <= 0 ? 'bad' : 'good']], g: 'pop' };
}
export function orderTip(st: GameState, c: County): TipData {
  const t = orderTarget(st, c);
  return { h: '民心', s: `${Math.round(c.order)}，趋向 ${Math.round(t.v)}`, rows: t.parts.map((p) => [p.label, sgn(p.v), p.v < 0 ? 'bad' : 'good']), g: 'order' };
}
export function guardTip(st: GameState, c: County): TipData {
  const d = siteDef(c);
  return { h: '守备', s: `${men(garrison(st, c))}人`, rows: d > 1 ? [['地势', pctUp(d), 'good']] : undefined, g: 'garrison' };
}
/** 本方在此地能养多少兵；粮道不及之处没有 */
export function cartTip(st: GameState, c: County): TipData | null {
  const x = supplyMap(st, st.player).get(c.id);
  return x ? { h: '粮道', s: `此地可养${men(x.cap)}人`, rows: [['就地', men(x.local) + '人', ''], ['粮道转运', men(x.cap - x.local) + '人', ''], ...(x.hops < 99 ? [['离粮源', `${hz(x.hops)}程`, ''] as Row] : [])], g: 'supply' } : null;
}
export function goodTip(st: GameState, c: County): TipData | null {
  const g = c.good && GOODS[c.good];
  return g ? { h: `特产 · ${g.name}`, s: `行情 ${priceOf(st, c.good!)}`, b: `${g.note}。据有产地即获：${modsText(g.mods)}。`, g: 'goods' } : null;
}
/** 每月的钱、粮从哪里来：耕作、闲民、建筑，再乘上各样加成 */
export function yieldTip(st: GameState, c: County, k: 'C' | 'F'): TipData {
  const parts: YieldPart[] = [], o = countyOut(st, c, parts), kind: Qty = k === 'C' ? 'coin' : 'grain', take = takeOf(st, c);
  const base = parts.reduce((s, p) => s + p.y[k], 0) * o.mult, rest = base > 0 ? o[k] / base : 1;
  const rows: Row[] = parts.filter((p) => p.y[k] > 0).map((p) => [p.label, dqm(kind, p.y[k]), 'good']);
  if (pctUp(o.mult) !== '±0') rows.push(['民心、太守与等第', pctUp(o.mult), o.mult < 1 ? 'bad' : 'good']);
  if (pctUp(rest) !== '±0') rows.push(['方略、理念与官职', pctUp(rest), rest < 1 ? 'bad' : 'good']);
  if (k === 'F') rows.push(['百姓口粮', dqm('grain', -o.food), 'bad']);
  if (take < 1) rows.push([c.held ? '占据之地' : '编户未毕', `实收 ${Math.round(take * 100)}%`, 'bad']);
  return { h: k === 'C' ? '每月赋税' : '每月余粮', s: dqm(kind, netOut(st, c)[k]), rows, g: k === 'C' ? 'coin' : 'grain' };
}
