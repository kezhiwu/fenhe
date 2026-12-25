// 开局、回合结算、胜负
import { setOwner } from './land';
import { counselTick } from './counsel';
import { CHARS } from '../data/world';
import { ensureEstates, estateTick } from './estates';
import { LIFE, NEW_CHARS } from '../data/people';
import { EARLY_CHARS, EARLY_DEBUT, EARLY_FATHER, PROV } from '../data/people_early';
import { ownerIn, scenarioById, type Scenario } from '../data/scenarios';
import { SITES, type Site } from '../data/sites';
import { foreignTick } from './foreign';
import { tribeTick } from './tribe';
import { HOME_TRIBE, isFar, TRIBE, TRIBE_CHARS } from '../data/tribes';
/** 当地人自己的叫法 */
const LOCAL = new Map(SITES.filter((s) => s.local).map((s) => [s.id, s.local!]));
import { aiTurn, autoBuild } from './ai';
import { TERRAIN } from './content';
import { applyEconomy, has, joinReports, techCost } from './econ';
import { charsTick, diploTick, runScheme } from './diplo';
import { checkEvents, resolveWuchao } from './events';
import { corpsTick } from './corps';
import { grandTick, reviveHouses } from './grand';
import { fillOffices, officeTick } from './office';
import { initTree, treeDay, view } from './tree/run';
import { LADIES } from '../data/ladies';
import { nameChars } from './goals';
import { emperorTick, genChar, lifeTick, vassalTick } from './life';
import { realmy } from './spheres';
import { courtTick } from './court';
import { makeFaction } from './factions';
import { terrainAt, tilePos } from './map';
import { stale } from './memo';
import { RULES as R } from './rules';
import type { BattleReport, Character, County, FacId, Faction, GameState, ImpId, Level, Terrain, Tile } from './types';
import { armiesOf, char, countiesOf, dateOf, DAYS, facName, rel, turnOf, yearOf } from './util';
import { resolveMilitary } from './war';
import { arriveNotes, marchOrders } from './march';
import { guestTick } from './guest';
import { wooTick } from './woo';
import { blocSeats, summonTick, totalSeats, unifyEnd, unifyNeed } from './closing';
import { annalTick } from './annals';
import { threatTick } from './peace';
import { tidy } from './tidy';
import { initTrade, tradeTick } from './trade';
import { initName } from './names';


function impFor(t: Terrain, i: number, fac: string): ImpId | undefined {
  switch (t) {
    case 'plain': return fac === 'cao' && i % 3 === 0 ? 'colony' : 'farm';
    case 'river': return 'farm';
    case 'hills': return i % 2 ? 'mine' : 'pasture';
    case 'mountain': return 'mine';
    case 'forest': return 'lumber';
    case 'coast': case 'marsh': return 'fishery';
    case 'steppe': case 'desert': return 'pasture';
  }
}

function makeCounty(site: Site, capitals: Set<string>): County {
  const { id, name, zhou, owner, lon, lat, pop, seat, note, kind, jun, junName } = site;
  const tiles: Tile[] = [0, 1, 2, 3, 4, 5, 6].map((i) => {
    const [lo, la] = tilePos(lon, lat, i);
    return { t: i === 0 ? 'plain' : terrainAt(lo, la, id + i), lvl: 0 };
  });
  tiles[0].t = terrainAt(lon, lat, id + '0') === 'coast' ? 'plain' : terrainAt(lon, lat, id + '0');
  const cnt = new Map<Terrain, number>();
  for (const t of tiles.slice(1)) if (t.t !== 'coast') cnt.set(t.t, (cnt.get(t.t) ?? 0) + 1);
  const terrain = [...cnt.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'plain';
  // 开局已有的开发：人口越多，改良越多
  const order = [1, 2, 3, 4, 5, 6].sort((a, b) => {
    const ya = TERRAIN[tiles[a].t].y, yb = TERRAIN[tiles[b].t].y;
    return ((yb.F ?? 0) * 1.3 + (yb.P ?? 0) + (yb.C ?? 0)) - ((ya.F ?? 0) * 1.3 + (ya.P ?? 0) + (ya.C ?? 0));
  });
  if (kind === 'pass') { tiles[0].t = 'hills'; }
  const nImp = kind === 'tribe' ? 0 : Math.max(1, Math.round(pop * 0.6));
  for (let k = 0; k < Math.min(nImp, 6); k++) {
    const i = order[k];
    const imp = impFor(tiles[i].t, i, owner);
    if (!imp) continue;
    if (imp === 'colony' && owner !== 'cao') continue;
    tiles[i].imp = imp;
    tiles[i].lvl = pop >= 6 && k < 2 ? 2 : 1;
  }
  const blds: County['blds'] = {};
  const cap = capitals.has(id);
  if (cap && kind === 'tribe') Object.assign(blds, { walls: 1, market: 1, granary: 1 });
  else if (cap) Object.assign(blds, { walls: 2, market: 1, granary: 1, office: 1 });
  else if (kind === 'pass' || kind === 'fort') blds.walls = 2;
  else if (kind !== 'tribe') {
    if (pop >= 4 || kind === 'seat' && pop >= 3) blds.walls = 1;
    if (pop >= 5) blds.market = 1;
  }
  const rivers = tiles.filter((t) => t.t === 'river' || t.t === 'coast').length;
  return {
    id, name, jun, junName, kind, zhou, seat, note, lon, lat, owner, core: owner, pop, growth: 0,
    housing: kind === 'tribe' ? pop + 1 : kind === 'pass' || kind === 'fort' ? pop + 2 : Math.min(12, pop + 2 + Math.floor(rivers / 2)),
    order: cap ? 72 : kind === 'tribe' ? (HOME_TRIBE[id] === owner ? 65 : 30) : owner === 'none' ? 40 : 60, tiles, blds, queue: [], terrain,
  };
}

/** 按剧本排定人物：开局在职、在野、未登场、已故 */
nameChars([...CHARS.map(([id, name]) => ({ id, name })), ...NEW_CHARS.map(([id, name]) => ({ id, name })), ...EARLY_CHARS.map(([id, name]) => ({ id, name })), ...TRIBE_CHARS.map(([id, name]) => ({ id, name })), ...LADIES]);
export function buildChars(sc: Scenario): Character[] {
  const Y = sc.year;
  const facIds = new Set(sc.facs.map((f) => f.id));
  const out: Character[] = [];
  const put = (ch: Character, debut: number | undefined, hint: string | undefined) => {
    const pl = sc.place[ch.id];
    const free = (where?: string) => { ch.fac = 'none'; ch.status = 'free'; if (where) ch.loc = where; };
    if (pl === 'dead' || (ch.dies < Y && pl === undefined)) { ch.status = 'dead'; ch.fac = 'none'; }
    else if (pl !== undefined) {
      if (pl.startsWith('free:')) free(pl.slice(5));
      else if (facIds.has(pl)) { ch.fac = pl; ch.status = 'active'; }
      else free();
    } else if ((debut ?? 9999) <= Y) {
      if (hint?.startsWith('free:')) free(hint.slice(5));
      else if (hint && facIds.has(hint)) { ch.fac = hint; ch.status = 'active'; }
      else free(hint && SITES.some((x) => x.id === hint) ? hint : undefined);
    } else { ch.status = 'unborn'; ch.fac = 'none'; }
    ch.debut = debut; ch.hint = hint || undefined;
    if (ch.status === 'active') ch.loyalty = Math.max(ch.loyalty, 60 + Math.min(25, ch.loyMod));
    out.push(ch);
  };
  const prov = (id: string) => PROV[id] ?? ['j', 1];
  // 200 年剧本沿用原表；更早的剧本用 EARLY_DEBUT 改写登场年与去向
  const early = Y < 200;
  for (const [id, name, side, lead, war, wit, pol, loyalty, loyMod, note] of CHARS) {
    const [born, dies, traits, father] = LIFE[id] ?? [170, 230];
    const [zz, yy] = prov(id);
    const ch: Character = { id, name, fac: 'none', lead, war, wit, pol, loyalty, loyMod, note, status: 'free', born, dies, traits: [...(traits ?? [])], father: father ?? EARLY_FATHER[id], zz, yy };
    if (!early) { if (sc.place[id] === undefined) sc.place[id] = side === 'none' ? 'free:' : side; put(ch, undefined, undefined); continue; }
    const d = EARLY_DEBUT[id];
    put(ch, d?.[0] ?? born + 18, d?.[1] ?? side);
  }
  for (const [id, name, lead, war, wit, pol, loyMod, born, dies, debut, hint, father, traits, note] of NEW_CHARS) {
    const [zz, yy] = prov(id);
    const ch: Character = { id, name, fac: 'none', lead, war, wit, pol, loyalty: 70 + Math.min(20, loyMod), loyMod, note, status: 'free', born, dies, father: father ?? EARLY_FATHER[id], traits: [...(traits ?? [])], zz, yy };
    const d = early ? EARLY_DEBUT[id] : undefined;
    put(ch, d?.[0] ?? debut, d ? d[1] : hint);
  }
  for (const [id, name, lead, war, wit, pol, loyMod, born, dies, debut, hint, father, traits, note, zz, yy] of [...EARLY_CHARS, ...TRIBE_CHARS]) {
    const ch: Character = { id, name, fac: 'none', lead, war, wit, pol, loyalty: 70 + Math.min(20, loyMod), loyMod, note, status: 'free', born, dies, father, traits: [...(traits ?? [])], zz, yy };
    put(ch, debut, hint);
  }
  // 刘关张结义；刘封是刘备的义子
  for (const id of ['guanyu', 'zhangfei']) { const c = out.find((x) => x.id === id); if (c) c.sworn = 'liubei'; }
  const lf = out.find((x) => x.id === 'liufeng'); if (lf) { lf.father = undefined; lf.adopted = 'liubei'; lf.hint = 'liubei'; }
  // 主公一定在职
  for (const f of sc.facs) { const r = out.find((x) => x.id === f.ruler); if (r) { r.fac = f.id; r.status = 'active'; r.loyalty = 100; } }
  // 早期剧本：已到登场年、又没写明去处的子弟随父亲（如 190 年孙策随孙坚）
  if (early) {
    for (const ch of out) {
      if (ch.status !== 'free' || sc.place[ch.id] !== undefined || ch.loc || Y - ch.born < 14) continue;
      const fa = out.find((x) => x.id === ch.father);
      if (fa && fa.status === 'active' && facIds.has(fa.fac)) { ch.fac = fa.fac; ch.status = 'active'; ch.loyalty = Math.max(ch.loyalty, 80); }
    }
  }
  return out;
}

const FRONT_WALLS = ['dongjun', 'chenliu', 'henei', 'jibei', 'qinghe', 'pingyuan', 'shangdang', 'baima', 'yanjin', 'zhaoge', 'liyang'];

import { homeTick, seedHomes } from './home';
import { campLife, households } from './people_home';
import { fadeTies, seedBonds } from './ties';
import { setAdvisor, setGovernor } from './posts';
import { rankTitle } from './facts';

export function newGame(opts: { player: FacId; scenario?: string; mode?: 'random' | 'expected'; seed?: number; aiAll?: boolean; level?: Level }): GameState {
  const sc = scenarioById(opts.scenario ?? '200');
  const seed = opts.seed ?? Math.floor(Math.random() * 1e9);
  const capitals = new Set(sc.facs.map((f) => f.capital));
  const counties = SITES.map((r) => makeCounty({ ...r, owner: ownerIn(sc, r) }, capitals));
  if (sc.id === '200') for (const id of FRONT_WALLS) { const c = counties.find((x) => x.id === id)!; c.blds.walls = Math.max(c.blds.walls ?? 0, 1); }
  // 汉室朝廷的郡城都有城墙
  for (const c of counties) if (c.owner === 'han' && c.kind === 'seat') c.blds.walls = Math.max(c.blds.walls ?? 0, 1);
  const facs: Record<FacId, Faction> = {};
  for (const d of sc.facs) facs[d.id] = makeFaction(d, counties.filter((c) => c.owner === d.id).length, sc.tech?.[d.id] ?? [], sc.year);
  if (facs.han) { facs.han.rank = 3; facs.han.title = '汉'; }
  for (const [f, ids] of Object.entries(sc.done ?? {})) if (facs[f]) facs[f].missions.push(...ids);
  const t0 = turnOf(sc.year, 0);
  const chars = buildChars(sc);
  const ok = (fac: string, gen: string) => chars.some((c) => c.id === gen && c.fac === fac && c.status === 'active');
  const armyRows = sc.armies.filter(([f]) => facs[f]);
  const st: GameState = {
    version: 6, scenario: sc.id, t0, seed, rngState: seed, turn: t0, player: opts.player, mode: opts.mode ?? 'random',
    facs, counties,
    armies: armyRows.map(([f, g, loc, inf, cav, arc], i) => ({
      id: 'a' + (i + 1), fac: f, gen: ok(f, g) ? g : undefined, inf, cav, arc, morale: facs[f].rebel ? 65 : f === 'cao' && sc.id === '200' ? 75 : 80, loc, order: { k: 'hold' } as const,
    })),
    chars,
    rels: {}, flags: { emperor: sc.emperor, emperorAt: sc.emperorAt ?? 'yingchuan' }, fired: [], pending: [], log: [], nextId: armyRows.length + 1,
    level: opts.level === 'mid' ? undefined : opts.level,
  };
  for (const [sub, over] of sc.subjects) if (facs[sub] && facs[over]) { facs[sub].overlord = over; facs[sub].vassalSince = t0; }
  for (const [a, b] of sc.wars) if (facs[a] && facs[b]) { const r = rel(st, a, b); r.war = true; r.opinion = -60; r.since = t0; }
  for (const [a, b] of sc.allies) if (facs[a] && facs[b]) { const r = rel(st, a, b); r.ally = true; r.opinion = 60; }
  for (const [a, b, v] of sc.opinion) if (facs[a] && facs[b]) rel(st, a, b).opinion = v;
  for (const [a, b, n] of sc.truce ?? []) if (facs[a] && facs[b]) rel(st, a, b).truce = n;
  // 附庸随宗主参战
  for (const [sub, over] of sc.subjects) {
    if (!facs[sub] || !facs[over]) continue;
    for (const e of Object.keys(facs)) if (e !== sub && rel(st, over, e).war) { const r = rel(st, sub, e); r.war = true; r.since = t0; }
  }
  // 开局任命（200 年按史实，其余由 AI 安排）
  if (sc.id === '200') {
    if (facs.cao) { setAdvisor(st, 'cao', 'advisor', 'guojia'); setAdvisor(st, 'cao', 'steward', 'xunyu'); setGovernor(st, 'runan', 'manchong'); setGovernor(st, 'jiyin', 'chengyu'); setGovernor(st, 'henan', 'zhongyao'); }
    if (facs.yuan) { setAdvisor(st, 'yuan', 'advisor', 'jushou'); setAdvisor(st, 'yuan', 'steward', 'tianfeng'); setGovernor(st, 'weijun', 'shenpei'); }
  }
  const native = isFar(opts.player); // 玩海外之国：地名、国名用当地人自己的叫法
  if (native) for (const c of st.counties) c.name = LOCAL.get(c.id) ?? c.name;
  const specName = new Map(sc.facs.map((d) => [d.id, (native && TRIBE[d.id]?.native) || d.name]));
  for (const F of Object.values(st.facs)) initName(st, F, specName.get(F.id) ?? F.name);
  initTrade(st);
  for (const F of Object.values(st.facs)) ensureEstates(st, F);
  seedHomes(st);
  seedBonds(st);
  for (const f of Object.keys(facs)) initTree(st, f); // 一家一套任务书；剧本开始以前走过的几项算作已完成
  for (const f of Object.keys(facs)) if (f !== st.player || opts.aiAll) aiTurn(st, f);
  if (!opts.aiAll) fillOffices(st, st.player, 11, 3); // 开局先把合适的人放到位，主公可以再换
  for (const a of st.armies) a.order = { k: 'hold' };
  checkEvents(st, opts.aiAll);
  return st;
}

/** 旧档补上后来添画的地方：天下全图里的新地点、三韩西域诸部和远方外国 */
export function widenWorld(st: GameState) {
  reviveHouses(st);
  if (!st.chars.some((c) => c.id === 'bianshi')) { seedHomes(st); seedBonds(st); } // 从前的存档没有家室
  const known = new Set(SITES.map((s) => s.id)), have = new Set(st.counties.map((c) => c.id));
  const add = SITES.filter((s) => !have.has(s.id)), gone = new Set(st.counties.filter((c) => !known.has(c.id)).map((c) => c.id));
  if (!add.length && !gone.size) return;
  const sc = scenarioById(st.scenario), year = yearOf(st.turn), caps = new Set(sc.facs.map((f) => f.capital)), isNew = new Set(add.map((s) => s.id));
  const d0 = (id: string) => ownerIn(sc, SITES.find((s) => s.id === id)!);
  // 海外分得更细以后，旧图上那几处合并的地方撤掉；地盘跟着变了的外国按开局重新立起来，本来就在的（高句丽、西域诸国）只补地方
  const redo = (f: FacId) => !!TRIBE[f] && (!st.facs[f] || (f !== st.player && !!TRIBE[f].far && TRIBE[f].sites.some((s) => isNew.has(s))));
  const loose = (id: string) => { const o = st.counties.find((c) => c.id === id)?.owner; return !!TRIBE[d0(id)]?.sphere && (o === 'none' || (o !== st.player && !!TRIBE[o ?? '']?.sphere)); };
  const fresh = sc.facs.filter((d) => TRIBE[d.id]?.sites.some((s) => isNew.has(s) || loose(s)) && redo(d.id)), ids = new Set(fresh.map((d) => d.id));
  const lost = new Set([...ids, ...Object.keys(st.facs).filter((f) => st.facs[f].alive && f !== st.player && TRIBE[f] && !ids.has(f) && st.counties.some((c) => c.owner === f) && st.counties.every((c) => c.owner !== f || gone.has(c.id)))]);
  st.armies = st.armies.filter((a) => !lost.has(a.fac));
  for (const c of st.chars) if (lost.has(c.fac)) { c.fac = 'none'; c.status = c.status === 'dead' ? 'dead' : 'free'; }
  for (const c of st.counties) if (lost.has(c.owner)) { setOwner(st, c, 'none'); c.governor = undefined; }
  for (const f of lost) if (!ids.has(f)) st.facs[f].alive = false;
  st.counties = st.counties.filter((c) => !gone.has(c.id));
  for (const F of Object.values(st.facs)) if (F.alive && gone.has(F.capital)) F.capital = countiesOf(st, F.id)[0]?.id ?? F.capital;
  for (const a of st.armies) if (gone.has(a.loc)) { a.loc = st.facs[a.fac].capital; a.dest = undefined; a.leg = undefined; a.order = { k: 'hold' }; }
  for (const c of st.chars) if (c.loc && gone.has(c.loc)) c.loc = undefined;
  for (const s of add) { const o = ownerIn(sc, s); st.counties.push(makeCounty({ ...s, owner: ids.has(o) || st.facs[o]?.alive && TRIBE[o]?.sphere ? o : 'none' }, caps)); }
  for (const c of st.counties) if (ids.has(d0(c.id)) && loose(c.id)) setOwner(st, c, d0(c.id));
  const pos = new Map(SITES.map((s, i) => [s.id, i]));
  st.counties.sort((a, b) => pos.get(a.id)! - pos.get(b.id)!);
  for (const ch of buildChars(sc)) {
    if (!ch.hint || !ids.has(ch.hint)) continue;
    const old = char(st, ch.id);
    if (old) { if (old.status !== 'dead') { old.fac = ch.hint; old.status = 'active'; } continue; }
    if (ch.dies < year) { ch.status = 'dead'; ch.fac = 'none'; } else if ((ch.debut ?? 9999) <= year) { ch.status = 'active'; ch.fac = ch.hint; }
    st.chars.push(ch);
  }
  for (const d of fresh) {
    const F = (st.facs[d.id] = makeFaction(d, TRIBE[d.id].sites.length, [], year));
    if (char(st, F.ruler)?.status !== 'active') F.ruler = st.chars.find((c) => c.fac === d.id && c.status === 'active' && c.sex !== 'f')?.id ?? '';
    if (!F.ruler) { const ch = genChar(st, d.id, { age: 35 }); ch.name = TRIBE[d.id].chief; F.ruler = ch.id; }
    initName(st, F, d.name);
    ensureEstates(st, F);
    for (const [f, g, loc, inf, cav, arc] of sc.armies) if (f === d.id) st.armies.push({ id: 'a' + st.nextId++, fac: f, gen: char(st, g)?.fac === f ? g : undefined, inf, cav, arc, morale: 80, loc, order: { k: 'hold' } });
  }
  for (const [sub, over] of sc.subjects) if (ids.has(sub) && st.facs[over]?.alive) { st.facs[sub].overlord = over; st.facs[sub].vassalSince = st.turn; }
  for (const [a, b] of sc.wars) if (ids.has(a) && ids.has(b)) { const r = rel(st, a, b); r.war = true; r.since = st.turn; }
  initTrade(st);
}

export function mutate(st: GameState, fn: (s: GameState) => void): GameState {
  const s = structuredClone(st);
  fn(s);
  stale(s);
  return s;
}

/** 一季的结算。玩家有大仗要打时，界面先走 openTurn，问过打法（tactics.ts councils/decide）再走 closeTurn */
export function endTurn(st0: GameState, opts: { aiAll?: boolean } = {}): GameState {
  return closeTurn(openTurn(st0, opts), opts);
}
/** 前半：各家下令、用间、出使，兵马到了城下，还没开打 */
export function openTurn(st0: GameState, opts: { aiAll?: boolean } = {}): GameState {
  const st = structuredClone(st0);
  if (st.over) return st;
  if (opts.aiAll) { st.pending = []; }
  const order = Object.keys(st.facs).filter((f) => st.facs[f].alive);
  for (const f of order) if (f !== st.player || opts.aiAll) { stale(st); aiTurn(st, f); }
  stale(st);
  if (st.auto && !opts.aiAll) autoBuild(st, st.player, 60);
  if (!opts.aiAll) marchOrders(st, st.player);
  for (const f of order) if (st.facs[f].scheme) runScheme(st, f);
  for (const f of order) if (st.facs[f].woo) wooTick(st, f);
  for (const f of order) if (st.facs[f].summon) summonTick(st, f);
  return st;
}
/** 后半：开打，结算钱粮人事（直接改传进来的 st） */
export function closeTurn(st: GameState, opts: { aiAll?: boolean } = {}): GameState {
  if (st.over) return st;
  const battles = resolveMilitary(st, !opts.aiAll);
  if (!opts.aiAll) arriveNotes(st, st.player);
  return settle(st, battles, opts);
}
/** 打完仗以后的那些事：钱粮、外交、人事、新事件，然后翻到下一季。monthly：日历制，营建、生老病死、大势、任务、事件平日里各有日子，这里不再算 */
export function settle(st: GameState, battles: BattleReport[], opts: { aiAll?: boolean; monthly?: boolean } = {}): GameState {
  resolveWuchao(st);
  stale(st);
  const facs: NonNullable<GameState['report']>['facs'] = {};
  for (const f of Object.keys(st.facs)) if (st.facs[f].alive) facs[f] = opts.monthly ? joinReports(st.books?.[f], applyEconomy(st, f, 1 / 3, true, false)) : applyEconomy(st, f);
  stale(st);
  const live = !st.tutorial; // 教学局只算账，不生事：没有合纵、越狱、龃龉、犯边、添丁
  diploTick(st);
  tradeTick(st);
  if (live) threatTick(st);
  estateTick(st);
  charsTick(st);
  if (live) courtTick(st);
  if (st.day === undefined && !opts.aiAll) households(st, st.turn * 90); // 没有日历的老办法：一季一看
  if (live) campLife(st, battles);
  if (st.turn % 4 === 0) fadeTies(st);
  if (live) { vassalTick(st); guestTick(st, opts.aiAll); tribeTick(st, opts.aiAll); }
  foreignTick(st, opts.aiAll);
  if (live) emperorTick(st);
  const turn = st.turn;
  st.turn += 1;
  stale(st);
  if (!opts.monthly) { lifeTick(st); grandTick(st); }
  officeTick(st);
  corpsTick(st);
  if (live) homeTick(st, opts.aiAll);
  if (!opts.monthly) { for (const F of Object.values(st.facs)) if (F.alive) treeDay(st, F.id, DAYS, F.id !== st.player || !!opts.aiAll); stale(st); checkEvents(st, opts.aiAll); }
  tidy(st);
  stale(st);
  st.report = { turn, battles, notes: st.log.filter((l) => l.turn === turn).map((l) => l.text), facs, built: st.built ?? [] };
  st.books = undefined; st.built = undefined; st.told = undefined; st.summed = undefined;
  if (!opts.aiAll) counselTick(st);
  annalTick(st, battles);
  checkOver(st, opts.aiAll);
  return st;
}

export { blocSeats, totalSeats };

/** 天下到手了。任务书里最终结局还走得到的，先问一次：就此收局，还是接着经营，把任务书走完 */
function unified(st: GameState, aiAll = false) {
  const ask = st.flags.unify_ask, v = view(st, st.player);
  if (aiAll || ask === 'end' || (ask === undefined && !v.T.nodes.some((n) => n.final && v.status[n.id] !== 'out'))) { unifyEnd(st); return; }
  if (ask !== undefined) return;
  st.flags.unify_ask = 'wait';
  const far = realmy(st.player);
  st.pending.push({
    id: 'e' + st.nextId++, def: 'unify', soon: true, title: far ? '大业将成' : '天下将定', portrait: char(st, st.facs[st.player].ruler)?.name,
    body: `${st.facs[st.player].name}据有 ${blocSeats(st, st.player)} ${far ? '处' : '郡'}，已可收官。任务书的最终结局尚未完成。`,
    options: [
      { id: 'end', label: '就此收局', effects: [`游戏以「${far ? '大业告成' : '一统天下'}」告终`] },
      { id: 'go', label: '继续经营', effects: ['游戏继续，至任务书的最终结局完成，或至公元 280 年'] },
    ],
  });
}
/** 海外之国的收局：把志在必得的地方拿够（几成随难度），并且登上最高的位号，大业就成了 */
function realmOver(st: GameState, aiAll = false) {
  const me = st.player, F = st.facs[me], all = totalSeats(st, me), n = blocSeats(st, me);
  if (n >= unifyNeed(st) && F.rank >= 3 && st.turn - st.t0 >= 20) {
    unified(st, aiAll);
    if (st.over || st.turn <= R.maxTurn) return;
  }
  if (st.turn > R.maxTurn) {
    const k = n / all;
    st.over = { win: k >= 0.6, kind: 'time', title: k >= 0.6 ? '一方雄主' : k >= 0.3 ? '守成之君' : '偏安一隅', text: `公元 280 年冬，${F.name}的大业之地共 ${all} 处，据有 ${n} 处。` };
  }
}
export function checkOver(st: GameState, aiAll = false) {
  const me = st.player;
  const F = st.facs[me];
  const mine = countiesOf(st, me);
  if (!F.alive || (mine.length === 0 && armiesOf(st, me).length === 0)) {
    st.over = { win: false, title: '势力覆灭', kind: 'fall', text: mine.length ? `${F.name}的最后一座城池失守。` : `${F.name}兵马散尽，无处容身。` };
    return;
  }
  if (realmy(me)) { realmOver(st, aiAll); return; }
  const all = totalSeats(st);
  const need = Math.ceil(all * R.unifyShare); // 别家一统，三档都按八成五
  const { year } = dateOf(st.turn - 1);
  if (blocSeats(st, me) >= unifyNeed(st)) {
    unified(st, aiAll);
    if (st.over || st.turn <= R.maxTurn) return;
  }
  for (const o of Object.keys(st.facs)) {
    if (o === me || !st.facs[o].alive || st.facs[o].overlord || st.facs[o].court || TRIBE[o]) continue; // 汉室朝廷名义上领有天下，不算一统
    if (blocSeats(st, o) >= need) {
      st.over = { win: false, title: '天下归于他人', kind: 'other', text: `公元 ${year} 年，${facName(st, o)}据有天下 ${blocSeats(st, o)} 郡，大局已定。${F.name}据有 ${blocSeats(st, me)} 郡。` };
      return;
    }
  }
  if (st.turn > R.maxTurn) {
    const rank = Object.keys(st.facs).filter((o) => st.facs[o].alive && !st.facs[o].overlord && !TRIBE[o]).map((o) => ({ o, n: blocSeats(st, o) })).sort((a, b) => b.n - a.n);
    const pos = rank.findIndex((x) => x.o === me) + 1;
    const top = rank.slice(0, 3).map((x) => `${facName(st, x.o)} ${x.n} 郡`).join('、');
    st.over = {
      win: pos === 1, kind: 'time',
      title: pos === 1 ? '天下第一' : pos <= 3 ? '鼎足一方' : '偏安一隅',
      text: `公元 280 年冬，天下仍未一统。${F.name}据有 ${blocSeats(st, me)} 郡，列第 ${pos}。前三：${top}。`,
    };
  }
}

export { has, techCost };

