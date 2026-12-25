// 经济：地块产出、郡的产出、人口增长、建设队列、民心、科技与鼓舞、每季结算
import { isFar, strange } from '../data/tribes';
import { atWar as atWarF, yearOf, rk } from './util';
import { BLDS, CENTER_YIELD, IMPS, TECH, TECHS, TERRAIN, TIER_COST, type Yield } from './content';
import { expireBuffs, mod, modsOf } from './mods';
import { RULES as R } from './rules';
import { q } from './units';
import { finishWonder, tradeLedger, WONDER_HELP, WONDER_RUSH, wonderName, wonderOptions } from './trade';
import { WONDER } from './tradedata';
import { tierOf, TIERS } from './tier';
import { tally } from './annals';
import { stateShare, WORK, workGoing, workPay, workTick, WORK_ORDER, WORK_ORDER_FAST } from './works';
import type { BldId, BuildTarget, County, FacId, Faction, FacReport, GameState, ImpId, Ledger } from './types';
import { armiesOf, char, countiesOf, county, govOf, hasTrait, log, scaleArmy, size, wholeJun } from './util';
import { isTribe, martOf, martsOf, seatCount, total, canResearch, incomeFrom } from './facts';

/** 郡城地块的产出：郡治最多，县城次之，关隘、营垒、部族更少 */
export const CENTER_BY_KIND: Record<County['kind'], Yield> = {
  seat: CENTER_YIELD, xian: { F: 2, P: 1, C: 2 }, pass: { P: 1, C: 1 }, fort: { F: 1, P: 1, C: 1 }, tribe: { F: 1, P: 1, horse: 0.5 },
};

export const has = (f: Faction | undefined, tech: string) => !!f && f.techs.includes(tech);
export const SEASON_HARVEST = [0.9, 1.0, 1.3, 0.8];

type Full = Required<Yield>;
const add = (a: Full, b: Full, k = 1) => {
  a.F += b.F * k; a.P += b.P * k; a.C += b.C * k; a.S += b.S * k; a.iron += b.iron * k; a.horse += b.horse * k; a.man += b.man * k;
};
const zero = (): Full => ({ F: 0, P: 0, C: 0, S: 0, iron: 0, horse: 0, man: 0 });
/** 七项补齐（表里只写有的），算产出时不必逐项判空 */
const full = (y: Yield): Full => ({ ...zero(), ...y });
const fullOf = <K extends string, T>(m: Record<K, T>, get: (x: T) => Yield) => Object.fromEntries(Object.entries(m).map(([k, x]) => [k, full(get(x as T))])) as Record<K, Full>;
const CENTER_Y = fullOf(CENTER_BY_KIND, (y) => y), CENTER0 = full(CENTER_YIELD), TERRAIN_Y = fullOf(TERRAIN, (x) => x.y), IMP_Y = fullOf(IMPS, (x) => x.per);

export function tileYield(st: GameState, c: County, i: number): Required<Yield> {
  const t = c.tiles[i];
  const f = st.facs[c.owner];
  const y = zero();
  if (i === 0) { add(y, CENTER_Y[c.kind] ?? CENTER0); return y; }
  add(y, TERRAIN_Y[t.t]);
  const M = modsOf(st, f);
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
const score = (y: Required<Yield>) => y.F * 1.3 + y.P + y.C * 0.9 + y.S * 1.2 + y.iron * 1.5 + y.horse * 1.5 + y.man * 4;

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
  if (c.captured !== undefined) {
    const k = Math.max(0, 1 - (st.turn - c.captured) / 8);
    if (k > 0) parts.push({ label: '新附', v: -Math.round(R.orderCaptured * k) });
  }
  if (c.core !== c.owner) {
    parts.push({ label: '非故地', v: -R.orderNotCore });
    const nc = Math.min(R.orderNotCore, Math.round(mod(st, f, 'notCore')));
    if (nc) parts.push({ label: '安抚新附', v: nc });
  }
  const v = Math.max(5, Math.min(100, parts.reduce((s, p) => s + p.v, 0)));
  return { v, parts };
}

export interface CountyOut extends Required<Yield> {
  worked: number[];
  spec: number;
  mult: number; // 民心 × 太守
  food: number; // 人口吃掉的粮
  surplus: number;
  housing: number;
  parts: { label: string; y: Required<Yield> }[];
}
export function countyOut(st: GameState, c: County): CountyOut {
  const f = st.facs[c.owner];
  const parts: CountyOut['parts'] = [];
  const ys = c.tiles.map((_, i) => tileYield(st, c, i));
  const ring = [1, 2, 3, 4, 5, 6].sort((a, b) => score(ys[b]) - score(ys[a]) || a - b);
  const nWork = Math.min(Math.floor(c.pop), 6);
  const worked = [0, ...ring.slice(0, nWork)];
  const base = zero();
  for (const i of worked) add(base, ys[i]);
  parts.push({ label: `耕作 ${worked.length} 块地`, y: { ...base } });
  const spec = Math.max(0, Math.floor(c.pop) - 6);
  if (spec) { const y = { ...zero(), C: 2 * spec, S: spec }; add(base, y); parts.push({ label: `闲民 ${spec}`, y }); }
  const b = zero();
  if (c.blds.market) b.C += 4 * c.blds.market;
  if (c.blds.granary) b.F += 2 * c.blds.granary;
  if (c.blds.academy) b.S += 2 * c.blds.academy;
  if (c.blds.barracks) b.man += 0.4 * c.blds.barracks;
  if (score(b)) { add(base, b); parts.push({ label: '建筑', y: b }); }
  const popMan = Math.floor(c.pop) * R.manPerPop;
  base.man += popMan;
  const order = 0.55 + 0.45 * (c.order / 100);
  const gov = govOf(st, c);
  const govM = gov ? 1 + 0.02 * (gov.pol - 10) * (c.blds.office ? 1.5 : 1) : 1;
  const mult = order * govM * (wholeJun(st, c) ? 1 + R.wholeJunOut : 1) * (1 + TIERS[tierOf(c)].out);
  let cm = 1, sm = 1, fm = 1, mm = 1;
  if (f) {
    const M = modsOf(st, f);
    cm += M.coin ?? 0; sm += M.sci ?? 0; fm += M.grain ?? 0; mm += M.man ?? 0;
    if (c.kind === 'tribe' && M.tribe) { cm += M.tribe; fm += M.tribe; mm += M.tribe; }
    const stw = char(st, f.steward);
    if (stw) cm += 0.01 * stw.pol;
    if (f.rank) { cm += 0.05 * f.rank; mm += 0.05 * f.rank; }
    if (gov && hasTrait(gov, '屯田')) fm += 0.1;
    if (gov && hasTrait(gov, '治世')) cm += 0.1;
  }
  const out: CountyOut = {
    F: base.F * mult * fm, P: base.P * mult, C: base.C * mult * cm, S: base.S * mult * sm,
    iron: base.iron, horse: base.horse, man: base.man * order * mm,
    worked, spec, mult, food: Math.floor(c.pop) * R.foodPerPop, surplus: 0, housing: housingOf(st, c), parts,
  };
  out.surplus = out.F - out.food;
  return out;
}

// —— 建设 ——
export function impCost(imp: ImpId, lvl: number) { return IMPS[imp].cost[Math.min(lvl, IMPS[imp].cost.length - 1)]; }
export function bldCost(b: BldId, lvl: number) { return BLDS[b].cost[Math.min(lvl, BLDS[b].cost.length - 1)]; }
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
      const why = lvl >= max ? (queued(target) ? '已在队列' : '已满级') : d.tech && !has(f, d.tech) ? `需方略「${TECH[d.tech].name}」` : undefined;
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
    const why = t.imp && t.imp !== imp ? `已有${IMPS[t.imp].name}` : other ? '营建队列中已有其他改良' : lvl >= impMax(c, tile, imp) ? (queued(target) ? '已在队列' : '已满级') : d.tech && !has(f, d.tech) ? `需方略「${TECH[d.tech].name}」` : undefined;
    return { target, name: d.name, lvl: lvl + 1, cost: impCost(imp, lvl), ok: !why, why };
  });
}
export function enqueue(st: GameState, c: County, target: BuildTarget): boolean {
  if (c.queue.length >= R.queueMax) return false;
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
function complete(st: GameState, c: County) {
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

// —— 方略：价钱随级数涨；超前研究越早越贵（早 1 年 +24%，5 年 +200%，10 年 +600%），落后每晚一年便宜 5%（最多五成）；疆域越大越贵 ——
export const BEHIND_PER_YEAR = 0.05, BOOST_OFF = 0.3, SIZE_PER_SEAT = 0.025;
export const aheadMult = (g: number) => 1 + 0.2 * g + 0.04 * g * g;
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
export function boost(st: GameState, fid: FacId, id: string) {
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

/** 兵额：能养得起的兵力上限，超出部分军粮军饷加倍（参考 P 社的部队上限） */
export function forceLimit(st: GameState, fid: FacId): number {
  let n = 10;
  for (const c of countiesOf(st, fid)) n += (c.kind === 'seat' ? 2.5 : c.kind === 'tribe' ? 1 : 0.5) + c.pop * 0.15;
  const F = st.facs[fid];
  if (F) n *= 1 + 0.05 * F.rank + mod(st, F, 'forceLimit');
  return n;
}

// —— 每季结算（预览和结算共用一份账）——
export interface Ledgers { rep: FacReport; outs: Map<string, CountyOut> }
/** 仓储上限：超出的陈粮每季腐坏一成半；超出两倍的部分堆在露天，坏得更快 */
export const SPOIL_RATE = 0.15, SPOIL_OPEN = 0.4;
export const spoil = (grain: number, cap: number) => Math.max(0, Math.min(grain, cap * 2) - cap) * SPOIL_RATE + Math.max(0, grain - cap * 2) * SPOIL_OPEN;
export function granaryCap(st: GameState, fid: FacId): number {
  let n = 0, lv = 0;
  for (const c of st.counties) if (c.owner === fid) { n++; lv += c.blds.granary ?? 0; }
  return Math.round((400 + 25 * n + 80 * lv) * (1 + mod(st, st.facs[fid], 'store')));
}
export function ledger(st: GameState, fid: FacId): Ledgers {
  const f = st.facs[fid];
  const rep: FacReport = { grain: [], coin: [], manpower: [], iron: [], horse: [], sci: [], prestige: [], legit: [] };
  const outs = new Map<string, CountyOut>();
  const cs = countiesOf(st, fid);
  let gIn = 0, cIn = 0, mIn = 0, iIn = 0, hIn = 0, sIn = 0, idle = 0;
  for (const c of cs) {
    const o = countyOut(st, c);
    outs.set(c.id, o);
    if (o.surplus > 0) gIn += o.surplus * R.grainTax;
    cIn += o.C; mIn += o.man; iIn += o.iron; hIn += o.horse; sIn += o.S;
    if (!c.queue.length) idle += o.P * 0.5;
  }
  const season = SEASON_HARVEST[(st.turn - 1) % 4];
  rep.grain.push({ label: `各郡余粮上缴（${['春', '夏', '秋', '冬'][(st.turn - 1) % 4]}收 ×${season}）`, v: gIn * season });
  const arms = armiesOf(st, fid);
  let gUse = 0, gAbroad = 0;
  for (const a of arms) {
    const c = county(st, a.loc);
    const home = c && (c.owner === fid || (c.owner !== 'none' && (st.rels[rk(fid, c.owner)]?.ally || f.overlord === c.owner || st.facs[c.owner]?.overlord === fid)));
    const k = home ? 1 : 1 + Math.max(0, (R.grainAbroad - 1) * (1 + mod(st, f, 'abroad')));
    gUse += size(a) * R.grainPerBatt;
    gAbroad += size(a) * R.grainPerBatt * (k - 1);
  }
  rep.grain.push({ label: '军粮', v: -gUse });
  const fl = forceLimit(st, fid);
  const battAll = arms.reduce((s, a) => s + size(a), 0);
  if (battAll > fl) rep.grain.push({ label: `超出兵额（${Math.round(battAll)}/${Math.round(fl)}）`, v: -(battAll - fl) * R.grainPerBatt });
  if (gAbroad) rep.grain.push({ label: '境外转运', v: -gAbroad });
  const cap = granaryCap(st, fid);
  if (f.grain > cap) rep.grain.push({ label: `存粮腐坏（仓储上限 ${q('grain', cap)}）`, v: -spoil(f.grain, cap) });
  rep.coin.push({ label: '各郡赋税商旅', v: cIn });
  rep.coin.push(...tradeLedger(st, fid));
  if (idle) rep.coin.push({ label: '闲置之工折钱', v: idle });
  const mts = isTribe(fid) && !isFar(fid) ? [] : martsOf(st, fid), marts = mts.map(martOf);
  const mc = (far: boolean) => mts.reduce((s, t, i) => s + (strange(fid, t) === far ? marts[i].coin : 0), 0);
  if (mc(false)) rep.coin.push({ label: '与部族互市', v: mc(false) });
  if (mc(true)) rep.coin.push({ label: '与外国互市', v: mc(true) });
  const batt = arms.reduce((s, a) => s + size(a), 0);
  const us = upkeepScale(st, f);
  rep.coin.push({ label: us.k > 1.05 ? (us.k < 2 ? `军饷（军制增加 ${Math.round((us.k - 1) * 100)}%）` : `军饷（军制 ×${Math.round(us.k)}）`) : '军饷', v: -batt * coinPerBatt(st, f) });
  if (batt > fl) rep.coin.push({ label: '超出兵额', v: -(batt - fl) * R.coinPerBatt * us.k });
  const govs = cs.filter((c) => c.governor && (c.kind === 'seat' || c.kind === 'tribe')).length;
  // 附庸纳贡
  if (f.overlord && st.facs[f.overlord]?.alive) rep.coin.push({ label: `向${st.facs[f.overlord].name}纳贡`, v: -cIn * R.tributeRate });
  let trib = 0;
  for (const S of Object.values(st.facs)) {
    if (!S.alive || S.overlord !== fid) continue;
    for (const c of countiesOf(st, S.id)) trib += countyOut(st, c).C * R.tributeRate;
  }
  if (trib) rep.coin.push({ label: '附庸贡赋', v: trib * (1 + mod(st, f, 'tribute')) });
  // 朝廷给讨贼的将领发粮饷：地少兵多的，按兵马补给大半
  const O = f.overlord ? st.facs[f.overlord] : undefined;
  if (O?.alive && O.court) {
    // 讨贼时补八成；太平时只养得起本部三营
    const war = Object.values(st.facs).some((e) => e.alive && e.rebel && atWarF(st, fid, e.id));
    const short = Math.max(0, Math.min(war ? batt : 3, batt) - cs.filter((c) => c.kind === 'seat').length * 3 - cs.filter((c) => c.kind !== 'seat').length);
    const k = war ? 0.8 : 0.6;
    if (short > 0) { rep.grain.push({ label: '朝廷拨粮', v: short * R.grainPerBatt * k }); rep.coin.push({ label: '朝廷军饷', v: short * R.coinPerBatt * k }); }
  }
  if (govs) rep.coin.push({ label: '太守俸禄', v: -govs * R.govSalary });
  const share = isTribe(fid) && !isFar(fid) ? 0 : stateShare(st, f, cs.length);
  if (share > 0) rep.coin.push({ label: `国用：官吏、驿传、转运（赋税的 ${Math.round(share * 100)}%）`, v: -cIn * share });
  const wp = workGoing(f) ? workPay(f) : null;
  if (wp) { rep.coin.push({ label: `大役：${WORK[f.work!.id].name}`, v: -wp.coin }); rep.grain.push({ label: `大役：${WORK[f.work!.id].name}`, v: -wp.grain }); }
  rep.manpower.push({ label: '各郡丁口', v: mIn });
  const M = modsOf(st, f);
  rep.iron.push({ label: '矿冶', v: iIn });
  const mi = marts.reduce((s, m) => s + (m.iron ?? 0), 0), mh = marts.reduce((s, m) => s + (m.horse ?? 0), 0);
  if (mi) rep.iron.push({ label: '与部族互市', v: mi });
  if (M.iron) rep.iron.push({ label: '方略理念', v: M.iron });
  if (M.ironP && iIn) rep.iron.push({ label: '任务修正', v: iIn * M.ironP });
  rep.horse.push({ label: '牧场', v: hIn });
  if (mh) rep.horse.push({ label: '与部族互市', v: mh });
  if (M.horse) rep.horse.push({ label: '方略理念', v: M.horse });
  if (M.horseP && hIn) rep.horse.push({ label: '任务修正', v: hIn * M.horseP });
  rep.sci.push({ label: '各郡', v: sIn });
  const rl = char(st, f.ruler), ad = char(st, f.advisor);
  const think = 1 + (rl ? rl.wit * 0.1 : 0) + (ad ? ad.wit * 0.05 : 0);
  rep.sci.push({ label: '主公与军师筹谋', v: think * (1 + (M.sci ?? 0)) });
  rep.prestige.push({ label: '基础', v: 0.5 });
  if (M.prestige) rep.prestige.push({ label: '方略理念任务', v: M.prestige });
  if (M.legit) rep.legit.push({ label: '方略理念任务', v: M.legit });
  if (st.flags.emperor === fid) { rep.legit.push({ label: '挟天子', v: 0.6 }); rep.prestige.push({ label: '挟天子', v: 0.3 }); }
  if (f.rank) rep.prestige.push({ label: '爵位', v: 0.25 * f.rank });
  if (f.legit > 60) rep.legit.push({ label: '大义回落', v: -(f.legit - 60) * 0.05 });
  const pc = prestigeCap(f);
  if (f.prestige > pc) rep.prestige.push({ label: `名望消退（${pc} 以上每季 ${PRESTIGE_FADE * 100}%）`, v: -(f.prestige - pc) * PRESTIGE_FADE });
  return { rep, outs };
}

/** 名望：超过“够用”的部分每季消退（爵位越高，够用的越多） */
export const PRESTIGE_FADE = 0.03;
export const prestigeCap = (f: Faction) => 150 + 50 * f.rank;
/** 军制：年代越晚、方略越多，兵甲越精、饷银越高。200 年后每年 +0.15，方略超过 12 项每项 +0.35 */
export const UPKEEP_ERA = 0.15, UPKEEP_TECH = 0.35, UPKEEP_FROM_YEAR = 200, UPKEEP_FREE_TECHS = 12;
export function upkeepScale(st: GameState, f: Faction): { k: number; era: number; tech: number } {
  const era = UPKEEP_ERA * Math.max(0, yearOf(st.turn) - UPKEEP_FROM_YEAR);
  const tech = UPKEEP_TECH * Math.max(0, f.techs.length - UPKEEP_FREE_TECHS);
  return { k: 1 + era + tech, era, tech };
}
/** 每营每季的军饷（含方略理念的增减） */
export const coinPerBatt = (st: GameState, f: Faction) => R.coinPerBatt * upkeepScale(st, f).k * Math.max(0.3, 1 + mod(st, f, 'upkeep'));

/** 账目按成数折算（一个月是一季的三分之一） */
const part = (r: FacReport, k: number): FacReport => (k === 1 ? r : Object.fromEntries(Object.entries(r).map(([n, l]) => [n, (l as Ledger[]).map((x) => ({ label: x.label, v: x.v * k }))])) as unknown as FacReport);
/** 两本账合成一本，同名的条目加在一起 */
export function joinReports(a: FacReport | undefined, b: FacReport): FacReport {
  if (!a) return b;
  for (const n of Object.keys(b) as (keyof FacReport)[]) for (const x of b[n]) { const o = a[n].find((y) => y.label === x.label); if (o) o.v += x.v; else a[n].push(x); }
  return a;
}
/** 入账、养军、营建、增丁。k 是这一回算一季的几成（日历制逢月底算三分之一），last 表示一季到头，按季算的事一并了结；towns=false 时只算钱粮，各城和方略另有日子 */
export function applyEconomy(st: GameState, fid: FacId, k = 1, last = true, towns = true): FacReport {
  const f = st.facs[fid];
  const working = workGoing(f);
  const { rep, outs } = ledger(st, fid);
  if (f.work && last) workTick(st, fid, working);
  f.income = incomeFrom(rep);
  f.grain += total(rep.grain) * k;
  f.coin += total(rep.coin) * k;
  f.manpower += total(rep.manpower) * k;
  f.iron += total(rep.iron) * k;
  f.horse += total(rep.horse) * k;
  f.sci += total(rep.sci) * k;
  f.prestige += total(rep.prestige) * k;
  f.legit = Math.max(0, Math.min(100, f.legit + total(rep.legit) * k));
  const cs = countiesOf(st, fid);
  const popTotal = cs.reduce((s, c) => s + c.pop, 0);
  f.manpower = Math.min(f.manpower, Math.max(10, popTotal * R.manCapPerPop));
  if (f.grain < 0) {
    f.grain = 0;
    for (const a of armiesOf(st, fid)) {
      a.morale = Math.max(0, a.morale - R.starveMorale * k);
      scaleArmy(a, 1 - R.starveAttrition * k);
    }
    if (fid === st.player) log(st, k === 1 ? '粮尽：各军士气大跌，逃散一成' : '粮尽：各军士气大跌，士卒逃散');
  }
  if (f.coin < 0) {
    f.coin = 0;
    for (const a of armiesOf(st, fid)) a.morale = Math.max(0, a.morale - 10 * k);
    if (fid === st.player) log(st, k === 1 ? '府库空虚，欠饷：各军士气 −10' : '府库空虚，欠饷：各军士气下降');
  }
  if (towns) {
    let allP = 0;
    for (const o of outs.values()) allP += o.P;
    for (const c of cs) townTick(st, c, k, outs.get(c.id)!, allP);
    study(st, fid);
  }
  if (last) for (const c of cs) c.rec = 0;
  if (!last) return part(rep, k);
  // 厌战
  const war = Object.keys(st.facs).some((o) => o !== fid && st.rels[rk(fid, o)]?.war);
  f.exhaustion = Math.max(0, Math.min(100, f.exhaustion + (war ? 0.4 * Math.max(0.2, 1 + mod(st, f, 'exhaustion')) : -1.5)));
  // 临时效果
  if (f.mods) { for (const m of f.mods) m.turns--; f.mods = f.mods.filter((m) => m.turns > 0); }
  expireBuffs(st, f);
  return part(rep, k);
}
/** 一座城的营建、人口、民心，过 k 季。日历制下每座城每月有自己的日子 */
export function townTick(st: GameState, c: County, k = 1, o = countyOut(st, c), allP?: number) {
  const f = st.facs[c.owner];
  if (!f) return;
  if (c.queue.length) {
    // 营造奇观：各郡民夫来助
    const help = c.queue[0].target.kind === 'wonder' ? WONDER_HELP * Math.max(0, (allP ?? countiesOf(st, c.owner).reduce((s, x) => s + countyOut(st, x).P, 0)) - o.P) : 0;
    c.queue[0].done += (o.P + help) * (1 + mod(st, f, 'build')) * k;
    while (c.queue.length && c.queue[0].done >= c.queue[0].cost) {
      const over = c.queue[0].done - c.queue[0].cost;
      complete(st, c);
      if (c.queue[0]) c.queue[0].done += over;
    }
  }
  const grow = o.surplus > 0 ? o.surplus * (1 - R.grainTax) * (1 + mod(st, f, 'growth')) : o.surplus;
  c.growth += grow * k;
  const need = R.growthBase + R.growthPerPop * c.pop;
  if (c.growth >= need) {
    if (c.pop < o.housing) { c.pop += 1; c.growth = 0; } else c.growth = need;
  } else if (c.growth < -8) { c.pop = Math.max(1, c.pop - 1); c.growth = 0; }
  const tgt = orderTarget(st, c).v;
  c.order += (tgt - c.order) * (k === 1 ? R.orderDrift : 1 - (1 - R.orderDrift) ** k);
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

export function nextTechs(f: Faction) { return TECHS.filter((t) => canResearch(f, t.id)); }

// —— 粮的去处：赈济、募民、粜籴 ——
export function canRelief(st: GameState, c: County): string | null {
  const f = st.facs[c.owner];
  if (!f) return '无主';
  if (c.relief === st.turn) return '本季已赈济';
  if (f.grain < R.reliefGrain) return '粮不足';
  if (c.order >= 95) return '民心已满';
  return null;
}
export function relief(st: GameState, c: County) {
  if (canRelief(st, c)) return;
  st.facs[c.owner].grain -= R.reliefGrain;
  if (c.owner === st.player) tally(st, 'relief', 0.25);
  c.order = Math.min(100, c.order + R.reliefOrder);
  c.relief = st.turn;
}
export function canSettle(st: GameState, c: County): string | null {
  const f = st.facs[c.owner];
  if (!f) return '无主';
  if (c.settled !== undefined && st.turn - c.settled < R.settleCooldown) return `${R.settleCooldown - (st.turn - c.settled)} 季后可再次募民`;
  if (c.pop >= housingOf(st, c)) return '人口已达上限（修建粮仓可提高）';
  if (f.grain < R.settleGrain) return '粮不足';
  if (f.coin < R.settleCoin) return '钱不足';
  return null;
}
export function settle(st: GameState, c: County) {
  if (canSettle(st, c)) return;
  const f = st.facs[c.owner];
  f.grain -= R.settleGrain; f.coin -= R.settleCoin;
  c.pop += 1; c.settled = st.turn;
}
export function trade(st: GameState, fid: FacId, how: 'sell' | 'buy'): boolean {
  const f = st.facs[fid];
  if (how === 'sell') { if (f.grain < R.sellGrain) return false; f.grain -= R.sellGrain; f.coin += R.sellCoin; }
  else { if (f.coin < R.buyCoin) return false; f.coin -= R.buyCoin; f.grain += R.sellGrain; }
  return true;
}
