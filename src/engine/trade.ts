// 物产、商路与奇观
// 物产：各地特产，天下按供需定价；有一处产地就有加成，产地每季按价钱入钱（有市坊更多）。
// 商路：有市坊的郡县通往本国或不在交战的别国郡县，按路程、市坊、对方缺的物产赚钱；外邦商路两家都得利、增进好感；开战即断。
// 奇观：古迹开局就在，可修缮；营造类天下只有一家能建成，建成后谁占了那座城归谁。
import { isFar } from '../data/tribes';
import { GOOD_IDS, GOOD_SITES, GOODS, WONDER, WONDERS, type GoodId, type WonderDef } from './tradedata';
import { neighbors } from './map';
import { dropMods, mod } from './mods';
import type { County, FacId, Faction, GameState, Ledger, Route } from './types';
import { armiesAt, atWar, countiesOf, county, log, rel, yearOf } from './util';

// —— 开局 ——
export function initTrade(st: GameState) {
  for (const g of GOOD_IDS) for (const id of GOOD_SITES[g]) { const c = st.counties.find((x) => x.id === id); if (c && !c.good) c.good = g; }
  for (const w of WONDERS) if (w.ancient) { const c = st.counties.find((x) => x.id === w.site); if (c) { c.wonders ??= {}; c.wonders[w.id] ??= 1; } }
}
/** 旧存档补上特产和古迹 */
export function ensureTrade(st: GameState) {
  if (st.counties.some((c) => c.good || c.wonders)) return;
  initTrade(st);
}

// —— 物产 ——
const PRICE_CACHE = new WeakMap<GameState, { turn: number; p: Record<GoodId, number>; held: Map<FacId, Set<GoodId>>; size: Map<FacId, number> }>();
function market(st: GameState) {
  const hit = PRICE_CACHE.get(st);
  if (hit && hit.turn === st.turn) return hit;
  const held = new Map<FacId, Set<GoodId>>();
  const S: Record<GoodId, number> = { salt: 0, iron: 0, horse: 0, silk: 0, copper: 0 };
  const size = new Map<FacId, number>();
  for (const c of st.counties) {
    if (c.owner === 'none' || isFar(c.owner)) continue; // 远方外国不在汉地的市价里
    size.set(c.owner, (size.get(c.owner) ?? 0) + 1);
    if (!c.good) continue;
    S[c.good]++;
    let h = held.get(c.owner);
    if (!h) held.set(c.owner, (h = new Set()));
    h.add(c.good);
  }
  const N = [...size.values()].filter((n) => n >= 3).length;
  const p = {} as Record<GoodId, number>;
  for (const g of GOOD_IDS) p[g] = Math.round(GOODS[g].base * Math.max(0.5, Math.min(2.5, (N + 4) / (S[g] + 4))) * 10) / 10;
  const v = { turn: st.turn, p, held, size };
  PRICE_CACHE.set(st, v);
  return v;
}
export const priceOf = (st: GameState, g: GoodId) => market(st).p[g];
export const goodsOf = (st: GameState, f: FacId): Set<GoodId> => market(st).held.get(f) ?? new Set();
/** 一家有几处郡县（本季） */
export const facSize = (st: GameState, f: FacId) => market(st).size.get(f) ?? 0;
const GC = new WeakMap<GameState, County[]>();
/** 有特产的郡县（开局定下，不会变） */
export function goodCounties(st: GameState): County[] {
  let l = GC.get(st);
  if (!l) GC.set(st, (l = st.counties.filter((c) => c.good)));
  return l;
}
/** 一处产地每季入钱：价钱 × 0.25 ×（1 + 市坊等级） */
export const goodIncome = (st: GameState, c: County) => (c.good ? priceOf(st, c.good) * 0.25 * (1 + (c.blds.market ?? 0)) : 0);

// —— 商路 ——
export const MAX_HOPS = 8;
export function routeSlots(st: GameState, f: FacId): number {
  const F = st.facs[f];
  let m = 0;
  for (const c of st.counties) if (c.owner === f) m += c.blds.market ?? 0;
  return Math.max(0, 1 + Math.floor(Math.sqrt(m)) + Math.round(mod(st, F, 'route')));
}
/** 两地之间走几程（超过 MAX_HOPS 为 Infinity）；地图不变，算过的记下来 */
const HOPS = new Map<string, Map<string, number>>();
function hopsFrom(a: string): Map<string, number> {
  let m = HOPS.get(a);
  if (m) return m;
  m = new Map([[a, 0]]);
  let frontier = [a];
  for (let d = 1; d <= MAX_HOPS; d++) {
    const next: string[] = [];
    for (const x of frontier) for (const n of neighbors(x)) if (!m.has(n)) { m.set(n, d); next.push(n); }
    frontier = next;
  }
  HOPS.set(a, m);
  return m;
}
export const hopsBetween = (a: string, b: string): number => hopsFrom(a).get(b) ?? Infinity;
/** 这条商路能不能走：起点是本方有市坊的郡县，终点是本方或不在交战、关系不差的别家 */
export function routeBlock(st: GameState, f: FacId, from: string, to: string): string | null {
  const a = county(st, from), b = county(st, to);
  if (!a || !b) return '无此地';
  if (a.owner !== f) return '起点不在本方';
  if (!(a.blds.market ?? 0)) return '起点要有市坊';
  if (from === to) return '起止相同';
  if (b.owner === 'none') return '终点无主';
  if (b.kind === 'pass' || b.kind === 'fort') return '关隘营垒不通商';
  if (b.owner !== f) {
    if (atWar(st, f, b.owner)) return '正在交战';
    if (rel(st, f, b.owner).opinion < -20) return '关系太差';
  }
  if (hopsBetween(from, to) > MAX_HOPS) return `路程超过 ${MAX_HOPS} 程`;
  return null;
}
export interface RouteValue { v: number; partner: number; hops: number; exports: GoodId[]; foreign: boolean }
/** 商路收益：1 + 路程（最多算 4 程，每程 0.25）+ 两端市坊等级 + 终点人口×0.1；
 *  通往别家再加对方没有的本方特产（每样价钱的三成，最多三样；对方地盘小则要得少），再 ×1.15；对方另得 35% */
function valueOf(st: GameState, f: FacId, hops: number, mA: number, b: County, k: number): RouteValue {
  const owner = b.owner;
  const foreign = owner !== f;
  let v = 1 + 0.25 * Math.min(hops, 4) + mA + (b.blds.market ?? 0) + 0.1 * b.pop;
  const exports: GoodId[] = [];
  if (foreign) {
    const mine = goodsOf(st, f), theirs = goodsOf(st, owner);
    // 与塞外部族互市（乌桓、鲜卑、羌胡）不看对方地盘大小
    const demand = b.kind === 'tribe' ? 1 : Math.max(0.25, Math.min(1, facSize(st, owner) / 8));
    for (const g of GOOD_IDS) if (mine.has(g) && !theirs.has(g) && exports.length < 3) { exports.push(g); v += 0.3 * priceOf(st, g) * demand; }
    v *= 1.15;
  }
  v *= k;
  return { v, partner: foreign ? v * 0.35 : 0, hops, exports, foreign };
}
export function routeValue(st: GameState, f: FacId, from: string, to: string): RouteValue {
  const a = county(st, from), b = county(st, to);
  return valueOf(st, f, hopsBetween(from, to), a.blds.market ?? 0, b, 1 + mod(st, st.facs[f], 'routeC'));
}
/** 兵临城下（敌军在起点或终点）的商路本季不通 */
export function routeRaided(st: GameState, f: FacId, r: Route): boolean {
  for (const id of [r.from, r.to]) for (const a of armiesAt(st, id)) if (atWar(st, a.fac, f)) return true;
  return false;
}
export const routesOf = (st: GameState, f: FacId): Route[] => st.facs[f]?.routes ?? [];
export function whyOpen(st: GameState, f: FacId, from: string, to: string): string | null {
  const F = st.facs[f];
  const rs = F.routes ?? [];
  if (rs.length >= routeSlots(st, f)) return `商路已满（${routeSlots(st, f)} 条）`;
  if (rs.some((r) => r.from === from && r.to === to)) return '已有这条商路';
  if (rs.some((r) => r.to === to)) return '已有商路通往此地';
  const a = county(st, from);
  if (a && rs.filter((r) => r.from === from).length >= (a.blds.market ?? 0)) return '这里的市坊已有商路（每级一条）';
  return routeBlock(st, f, from, to);
}
export function openRoute(st: GameState, f: FacId, from: string, to: string): boolean {
  if (whyOpen(st, f, from, to)) return false;
  (st.facs[f].routes ??= []).push({ from, to, since: st.turn });
  if (f === st.player) log(st, `开通商路：${county(st, from).name} → ${county(st, to).name}`);
  return true;
}
export function closeRoute(st: GameState, f: FacId, i: number) {
  const F = st.facs[f];
  if (F.routes) F.routes.splice(i, 1);
}
/** 从本方各市坊出发、能开的商路，按收益排序 */
export function routeCandidates(st: GameState, f: FacId, limit = 8): { from: string; to: string; val: RouteValue }[] {
  const F = st.facs[f];
  const rs = F.routes ?? [];
  const used = new Map<string, number>();
  for (const r of rs) used.set(r.from, (used.get(r.from) ?? 0) + 1);
  const taken = new Set(rs.map((r) => r.to));
  const out: { from: string; to: string; val: RouteValue }[] = [];
  const k = 1 + mod(st, F, 'routeC');
  const okOwner = new Map<FacId, boolean>();
  for (const a of countiesOf(st, f)) {
    const m = a.blds.market ?? 0;
    if (!m || (used.get(a.id) ?? 0) >= m) continue;
    // 在 MAX_HOPS 程以内找终点（各家能不能通商先记下，免得逐处重算）
    for (const [n, d] of hopsFrom(a.id)) {
      if (d === 0 || taken.has(n)) continue;
      const b = county(st, n);
      if (!b || b.kind === 'pass' || b.kind === 'fort') continue;
      let ok = okOwner.get(b.owner);
      if (ok === undefined) okOwner.set(b.owner, (ok = b.owner === f || (b.owner !== 'none' && !atWar(st, f, b.owner) && rel(st, f, b.owner).opinion >= -20)));
      if (!ok) continue;
      out.push({ from: a.id, to: n, val: valueOf(st, f, d, m, b, k) });
    }
  }
  out.sort((x, y) => y.val.v - x.val.v);
  // 每个终点只留最好的一条
  const seenTo = new Set<string>();
  return out.filter((x) => (seenTo.has(x.to) ? false : (seenTo.add(x.to), true))).slice(0, limit);
}

/** 各地驻军（算商路是否被兵临城下用） */
function armyLocs(st: GameState): Map<string, FacId[]> {
  const m = new Map<string, FacId[]>();
  for (const a of st.armies) { const l = m.get(a.loc); if (l) l.push(a.fac); else m.set(a.loc, [a.fac]); }
  return m;
}
const raidedBy = (st: GameState, locs: Map<string, FacId[]>, f: FacId, r: Route) =>
  [r.from, r.to].some((id) => locs.get(id)?.some((o) => o !== f && atWar(st, o, f)));
/** 别家商路给终点那一家带来的外邦商旅（每季算一次） */
const PARTNER = new WeakMap<GameState, { key: string; m: Map<FacId, number> }>();
function partnerIncome(st: GameState, locs: Map<string, FacId[]>): Map<FacId, number> {
  let n = 0;
  for (const O of Object.values(st.facs)) n += O.routes?.length ?? 0;
  const key = `${st.turn}|${n}`;
  const e = PARTNER.get(st);
  if (e && e.key === key) return e.m;
  const m = new Map<FacId, number>();
  for (const O of Object.values(st.facs)) {
    if (!O.alive || !O.routes?.length) continue;
    const k = 1 + mod(st, O, 'routeC');
    for (const x of O.routes) {
      const a = county(st, x.from), b = county(st, x.to);
      if (!a || !b || b.owner === O.id || raidedBy(st, locs, O.id, x)) continue;
      const v = valueOf(st, O.id, hopsBetween(x.from, x.to), a.blds.market ?? 0, b, k);
      m.set(b.owner, (m.get(b.owner) ?? 0) + v.partner);
    }
  }
  PARTNER.set(st, { key, m });
  return m;
}
/** 记账：物产、商路、外邦商旅 */
export function tradeLedger(st: GameState, f: FacId): Ledger[] {
  const lines: Ledger[] = [];
  let g = 0;
  for (const c of goodCounties(st)) if (c.owner === f) g += goodIncome(st, c);
  if (g) lines.push({ label: '物产', v: g });
  const locs = armyLocs(st);
  const rs = routesOf(st, f);
  if (rs.length) {
    const k = 1 + mod(st, st.facs[f], 'routeC');
    let r = 0;
    for (const x of rs) {
      if (raidedBy(st, locs, f, x)) continue;
      const a = county(st, x.from), b = county(st, x.to);
      r += valueOf(st, f, hopsBetween(x.from, x.to), a.blds.market ?? 0, b, k).v;
    }
    if (r) lines.push({ label: '商路', v: r });
  }
  const p = partnerIncome(st, locs).get(f) ?? 0;
  if (p) lines.push({ label: '外邦商旅', v: p });
  return lines;
}

/** 每季：断掉走不通的商路；外邦商路增进两家好感 */
export function tradeTick(st: GameState) {
  for (const F of Object.values(st.facs)) {
    if (!F.alive) { F.routes = []; continue; }
    if (!F.routes?.length) continue;
    const keep: Route[] = [];
    for (const r of F.routes) {
      const why = routeBlock(st, F.id, r.from, r.to);
      if (why) { if (F.id === st.player) log(st, `商路中断：${county(st, r.from).name} → ${county(st, r.to).name}（${why}）`); continue; }
      keep.push(r);
      const o = county(st, r.to).owner;
      if (o !== F.id) { const x = rel(st, F.id, o); x.opinion = Math.min(60, x.opinion + 0.5); }
    }
    F.routes = keep;
  }
}

// —— 奇观 ——
export const WONDER_HELP = 0.2; // 营造奇观时，各郡民夫来助：其余郡县工的两成
export const WONDER_RUSH = 2; // 花钱赶工的倍数
export function wonderAt(st: GameState, w: string): County | undefined {
  return st.counties.find((c) => (c.wonders?.[w] ?? 0) > 0);
}
export const siteOf = (st: GameState, f: FacId, W: WonderDef): string | undefined => (W.site === '@capital' ? st.facs[f]?.capital : W.site);
/** 能不能在这座城营造（或修缮）这个奇观；null 表示可以 */
export function whyWonder(st: GameState, c: County, W: WonderDef): string | null {
  const F = st.facs[c.owner];
  if (!F) return '无主';
  if (siteOf(st, c.owner, W) !== c.id) return '不在此地';
  const lv = c.wonders?.[W.id] ?? 0;
  if (lv >= W.lv.length) return W.ancient ? '已修缮' : '已建成';
  if (!W.ancient) { const at = wonderAt(st, W.id); if (at) return `已由${st.facs[at.owner]?.name ?? '他人'}建成`; }
  if (W.year && yearOf(st.turn) < W.year) return `${W.year} 年后可建`;
  if (W.rank && F.rank < W.rank) return '要先称帝';
  if (c.queue.some((q) => q.target.kind === 'wonder' && q.target.w === W.id)) return '已在队列';
  if (F.coin < W.coin) return `钱不够（要 ${W.coin}）`;
  return null;
}
/** 这座城能营造的奇观（含不能的，带原因），供建设面板用 */
export function wonderOptions(st: GameState, c: County): { W: WonderDef; lv: number; why: string | null }[] {
  return WONDERS.filter((W) => siteOf(st, c.owner, W) === c.id && (c.wonders?.[W.id] ?? 0) < W.lv.length && (W.ancient || !wonderAt(st, W.id)))
    .map((W) => ({ W, lv: (c.wonders?.[W.id] ?? 0) + 1, why: whyWonder(st, c, W) }));
}
export const wonderName = (W: WonderDef, lv: number) => (W.ancient && lv > 1 ? `修缮${W.name}` : W.name);
/** 奇观完工：别家在造的同一奇观作罢，退还开工钱和已用工折的钱 */
export function finishWonder(st: GameState, c: County, w: string) {
  const W = WONDER[w];
  c.wonders ??= {};
  c.wonders[w] = (c.wonders[w] ?? 0) + 1;
  const F = st.facs[c.owner];
  if (F) dropMods(F);
  log(st, W.ancient ? `${F?.name ?? ''}修缮${W.name}` : `${F?.name ?? ''}建成${W.name}`);
  if (W.ancient) return;
  for (const o of st.counties) {
    if (o === c) continue;
    const i = o.queue.findIndex((q) => q.target.kind === 'wonder' && q.target.w === w);
    if (i < 0) continue;
    const q = o.queue[i];
    o.queue.splice(i, 1);
    const O = st.facs[o.owner];
    if (O) { O.coin += W.coin + Math.round(q.done); if (O.id === st.player) log(st, `${W.name}已被${F?.name ?? '他人'}抢先建成，退还 ${W.coin + Math.round(q.done)} 钱`); }
  }
}
export function wonderLevelOf(st: GameState, f: FacId): { W: WonderDef; lv: number; c: County }[] {
  const out: { W: WonderDef; lv: number; c: County }[] = [];
  for (const c of st.counties) if (c.owner === f && c.wonders) for (const [w, lv] of Object.entries(c.wonders)) if (lv > 0 && WONDER[w]) out.push({ W: WONDER[w], lv, c });
  return out;
}

// —— 电脑 ——
export function aiTrade(st: GameState, f: FacId, enqueueWonder: (c: County, w: string) => boolean) {
  const F = st.facs[f];
  if (!F.alive) return;
  // 商路：空位填上最赚钱的
  let free = routeSlots(st, f) - (F.routes?.length ?? 0);
  if (free > 0 && (st.turn + f.length) % 4 === 0) {
    for (const x of routeCandidates(st, f, free * 3)) {
      if (free <= 0) break;
      if (openRoute(st, f, x.from, x.to)) free--;
    }
  }
  // 奇观：有钱就在自家的址上开工
  if (F.minor || F.coin < 300 || (st.turn + f.length) % 2) return;
  for (const W of WONDERS) {
    const site = siteOf(st, f, W);
    if (!site) continue;
    const c = county(st, site);
    if (!c || c.owner !== f || whyWonder(st, c, W)) continue;
    if (F.coin < W.coin * 2 + 100) continue;
    enqueueWonder(c, W.id);
  }
}
