// 营建：能修什么、排进队列、撤下、花钱赶工、落成。
import { BLDS, IMPS, TECH, TERRAIN } from '../core/content';
import { RULES as R } from '../core/rules';
import { WONDER } from '../core/tradedata';
import type { BldId, BuildTarget, County, GameState, ImpId } from '../core/types';
import { log } from '../core/util';
import { whyNoWorks } from '../world/hold';
import { tierOf, TIERS } from './tier';
import { finishWonder, WONDER_RUSH, wonderName, wonderOptions } from './trade';
import { countyOut } from './yields';

function impCost(imp: ImpId, lvl: number) { return IMPS[imp].cost[Math.min(lvl, IMPS[imp].cost.length - 1)]; }
function bldCost(b: BldId, lvl: number) { return BLDS[b].cost[Math.min(lvl, BLDS[b].cost.length - 1)]; }
export function impMax(c: County, i: number, imp: ImpId) {
  return imp === 'farm' && c.tiles[i].t === 'hills' ? 2 : IMPS[imp].max;
}
export interface BuildOpt { target: BuildTarget; name: string; lvl: number; cost: number; coin?: number; ok: boolean; why?: string }
export function buildOptions(st: GameState, c: County, tile: number): BuildOpt[] {
  const f = st.facs[c.owner];
  const queued = (t: BuildTarget) => c.queue.filter((q) => JSON.stringify(q.target) === JSON.stringify(t)).length;
  if (tile === 0) {
    return (Object.keys(BLDS) as BldId[]).map((b): BuildOpt => {
      const target: BuildTarget = { kind: 'bld', b };
      const lvl = (c.blds[b] ?? 0) + queued(target);
      const d = BLDS[b];
      const max = b === 'walls' && c.kind !== 'seat' && c.kind !== 'pass' && c.kind !== 'fort' ? 2 : d.max;
      const why = lvl >= max ? (queued(target) ? '已在队列' : '已满级') : d.tech && !f?.techs.includes(d.tech) ? `需方略「${TECH[d.tech].name}」` : undefined;
      return { target, name: d.name, lvl: lvl + 1, cost: bldCost(b, lvl), ok: !why, why };
    }).concat(wonderOptions(st, c).map(({ W, lv, why }): BuildOpt => ({ target: { kind: 'wonder', w: W.id } as BuildTarget, name: wonderName(W, lv), lvl: lv, cost: W.cost, coin: W.coin, ok: !why, why: why ?? undefined })));
  }
  const t = c.tiles[tile];
  const imps = TERRAIN[t.t].imps;
  return imps.map((imp) => {
    const target: BuildTarget = { kind: 'imp', tile, imp };
    const cur = t.imp === imp ? t.lvl : 0;
    const lvl = cur + queued(target);
    const d = IMPS[imp];
    const other = c.queue.some((q) => q.target.kind === 'imp' && q.target.tile === tile && q.target.imp !== imp);
    const why = t.imp && t.imp !== imp ? `已有${IMPS[t.imp].name}` : other ? '营建队列中已有其他改良' : lvl >= impMax(c, tile, imp) ? (queued(target) ? '已在队列' : '已满级') : d.tech && !f?.techs.includes(d.tech) ? `需方略「${TECH[d.tech].name}」` : undefined;
    return { target, name: d.name, lvl: lvl + 1, cost: impCost(imp, lvl), ok: !why, why };
  });
}
export function enqueue(st: GameState, c: County, target: BuildTarget): boolean {
  if (c.queue.length >= R.queueMax || whyNoWorks(st, c)) return false;
  const tile = target.kind === 'imp' ? target.tile : 0;
  const opt = buildOptions(st, c, tile).find((o) => JSON.stringify(o.target) === JSON.stringify(target));
  if (!opt || !opt.ok) return false;
  if (opt.coin) st.facs[c.owner].coin -= opt.coin;
  c.queue.push({ target, cost: opt.cost, done: 0 });
  return true;
}
/** 撤掉队列里的一项；奇观退还开工钱（已用的工不退） */
export function dequeue(st: GameState, c: County, i: number) {
  const q = c.queue[i];
  if (!q) return;
  c.queue.splice(i, 1);
  if (q.target.kind === 'wonder' && st.facs[c.owner]) st.facs[c.owner].coin += WONDER[q.target.w]?.coin ?? 0;
}
export const rushCost = (c: County) => (c.queue[0] ? Math.ceil((c.queue[0].cost - c.queue[0].done) * R.rushCoinPerProd * (c.queue[0].target.kind === 'wonder' ? WONDER_RUSH : 1)) : 0);
export function complete(st: GameState, c: County) {
  const q = c.queue.shift()!, mine = c.owner === st.player;
  const name = qName(q.target, c), o0 = mine ? countyOut(st, c) : null, t0 = tierOf(c);
  let lvl = 1;
  if (q.target.kind === 'bld') lvl = c.blds[q.target.b] = (c.blds[q.target.b] ?? 0) + 1;
  else if (q.target.kind === 'wonder') finishWonder(st, c, q.target.w);
  else {
    const t = c.tiles[q.target.tile];
    if (t.imp !== q.target.imp) { t.imp = q.target.imp; t.lvl = 0; }
    lvl = t.lvl += 1;
  }
  if (!mine || !o0) return;
  const o1 = countyOut(st, c), t1 = tierOf(c);
  const gain = { F: o1.surplus - o0.surplus, P: o1.P - o0.P, C: o1.C - o0.C, S: o1.S - o0.S, iron: o1.iron - o0.iron, horse: o1.horse - o0.horse, man: o1.man - o0.man };
  (st.built ??= []).push({ county: c.id, name, lvl, tile: q.target.kind === 'imp' ? q.target.tile : 0, gain, tier: t1 > t0 ? t1 : undefined });
  if (t1 > t0) log(st, `${c.name}市井渐盛，升为${TIERS[t1].name}`);
}
export function rush(st: GameState, c: County): boolean {
  const f = st.facs[c.owner];
  const cost = rushCost(c);
  if (!f || !cost || f.coin < cost) return false;
  f.coin -= cost;
  complete(st, c);
  return true;
}
export const qName = (t: BuildTarget, c?: County) =>
  t.kind === 'bld' ? BLDS[t.b].name : t.kind === 'wonder' ? wonderName(WONDER[t.w], (c?.wonders?.[t.w] ?? 0) + 1) : IMPS[t.imp].name;
