// 开局、回合结算、胜负
import { counselTick } from './counsel';
import { CHARS } from '../data/world';
import { ensureEstates, estateTick } from './estates';
import { LIFE, NEW_CHARS } from '../data/people';
import { EARLY_CHARS, EARLY_DEBUT, EARLY_FATHER, PROV } from '../data/people_early';
import { ownerIn, scenarioById, type Scenario } from '../data/scenarios';
import { SITES, type Site } from '../data/sites';
import { foreignTick } from './foreign';
import { tribeTick } from './tribe';
import { HOME_TRIBE, TRIBE, TRIBE_CHARS } from '../data/tribes';
import { aiTurn, autoBuild } from './ai';
import { TERRAIN } from './content';
import { applyEconomy, has, takeBuilt, techCost } from './econ';
import { charsTick, diploTick, runScheme, setAdvisor, setGovernor } from './diplo';
import { checkEvents, resolveWuchao } from './events';
import { MISSION, missionTick } from './missions';
import { addBuff } from './mods';
import { emperorTick, genChar, lifeTick, vassalTick } from './life';
import { courtTick } from './court';
import { makeFaction } from './factions';
import { terrainAt, tilePos } from './map';
import { RULES as R } from './rules';
import type { Character, County, FacId, Faction, GameState, ImpId, Terrain, Tile } from './types';
import { armiesOf, char, countiesOf, dateOf, facName, rel, turnOf, yearOf } from './util';
import { resolveMilitary } from './war';
import { arriveNotes, marchOrders } from './march';
import { guestTick } from './guest';
import { wooTick } from './woo';
import { blocSeats, summonTick, totalSeats } from './closing';
import { annalTick } from './annals';
import { threatTick } from './peace';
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

export function newGame(opts: { player: FacId; scenario?: string; mode?: 'random' | 'expected'; seed?: number; aiAll?: boolean; tutorial?: boolean }): GameState {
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
  // 开局时已经走过的任务：记为完成，永久增益生效（钱粮人物不再给）
  for (const [f, ids] of Object.entries(sc.done ?? {})) {
    const F = facs[f];
    if (!F) continue;
    for (const id of ids) {
      const m = MISSION[id];
      if (!m || F.missions.includes(id)) continue;
      F.missions.push(id);
      if (m.reward.perm) addBuff({ turn: turnOf(sc.year, 0) } as GameState, F, m.reward.perm.id ?? 'm_' + id, m.reward.perm.label, m.reward.perm.mods);
    }
  }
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
    tutorial: opts.tutorial ? 1 : undefined,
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
  const specName = new Map(sc.facs.map((d) => [d.id, d.name]));
  for (const F of Object.values(st.facs)) initName(st, F, specName.get(F.id) ?? F.name);
  initTrade(st);
  for (const F of Object.values(st.facs)) ensureEstates(st, F);
  for (const f of Object.keys(facs)) if (f !== st.player || opts.aiAll) aiTurn(st, f);
  for (const a of st.armies) a.order = { k: 'hold' };
  checkEvents(st, opts.aiAll);
  return st;
}

/** 旧档补上后来添画的地方：天下全图里的新地点、三韩西域诸部和远方外国 */
export function widenWorld(st: GameState) {
  const have = new Set(st.counties.map((c) => c.id));
  const add = SITES.filter((s) => !have.has(s.id));
  if (!add.length) return;
  const sc = scenarioById(st.scenario);
  const caps = new Set(sc.facs.map((f) => f.capital));
  const fresh = sc.facs.filter((d) => !st.facs[d.id] && TRIBE[d.id]?.sites.every((s) => !have.has(s)));
  for (const s of add) { const o = ownerIn(sc, s); st.counties.push(makeCounty({ ...s, owner: fresh.some((d) => d.id === o) || (TRIBE[o]?.far && st.facs[o]?.alive) ? o : 'none' }, caps)); }
  const pos = new Map(SITES.map((s, i) => [s.id, i]));
  st.counties.sort((a, b) => pos.get(a.id)! - pos.get(b.id)!);
  const known = new Set(st.chars.map((c) => c.id)), year = yearOf(st.turn), ids = new Set(fresh.map((d) => d.id));
  for (const ch of buildChars(sc)) {
    if (known.has(ch.id) || !ch.hint || !ids.has(ch.hint)) continue;
    if (ch.dies < year) { ch.status = 'dead'; ch.fac = 'none'; } else if ((ch.debut ?? 9999) <= year) { ch.status = 'active'; ch.fac = ch.hint; }
    st.chars.push(ch);
  }
  for (const d of fresh) {
    const F = (st.facs[d.id] = makeFaction(d, TRIBE[d.id].sites.length, [], year));
    if (char(st, F.ruler)?.status !== 'active') F.ruler = st.chars.find((c) => c.fac === d.id && c.status === 'active')?.id ?? '';
    if (!F.ruler) { const ch = genChar(st, d.id, { age: 35 }); ch.name = TRIBE[d.id].chief; F.ruler = ch.id; }
    initName(st, F, d.name);
    ensureEstates(st, F);
    for (const [f, g, loc, inf, cav, arc] of sc.armies) if (f === d.id) st.armies.push({ id: 'a' + st.nextId++, fac: f, gen: char(st, g)?.fac === f ? g : undefined, inf, cav, arc, morale: 80, loc, order: { k: 'hold' } });
  }
  initTrade(st);
}

export function mutate(st: GameState, fn: (s: GameState) => void): GameState {
  const s = structuredClone(st);
  fn(s);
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
  takeBuilt();
  if (opts.aiAll) { st.pending = []; }
  const order = Object.keys(st.facs).filter((f) => st.facs[f].alive);
  for (const f of order) if (f !== st.player || opts.aiAll) aiTurn(st, f);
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
  resolveWuchao(st);
  const facs: NonNullable<GameState['report']>['facs'] = {};
  for (const f of Object.keys(st.facs)) if (st.facs[f].alive) facs[f] = applyEconomy(st, f);
  diploTick(st);
  tradeTick(st);
  threatTick(st);
  estateTick(st);
  charsTick(st);
  courtTick(st);
  vassalTick(st);
  guestTick(st, opts.aiAll);
  tribeTick(st, opts.aiAll);
  foreignTick(st, opts.aiAll);
  emperorTick(st);
  const turn = st.turn;
  st.turn += 1;
  lifeTick(st);
  missionTick(st);
  checkEvents(st, opts.aiAll);
  st.report = { turn, battles, notes: st.log.filter((l) => l.turn === turn).map((l) => l.text), facs, built: takeBuilt() };
  if (!opts.aiAll) counselTick(st);
  annalTick(st, battles);
  checkOver(st);
  return st;
}

export { blocSeats, totalSeats };

export function checkOver(st: GameState) {
  const me = st.player;
  const F = st.facs[me];
  const mine = countiesOf(st, me);
  if (!F.alive || (mine.length === 0 && armiesOf(st, me).length === 0)) {
    st.over = { win: false, title: '势力覆灭', kind: 'fall', text: mine.length ? `${F.name}的最后一座城池也已失守。` : `${F.name}兵马散尽，无处容身。` };
    return;
  }
  const all = totalSeats(st);
  const need = Math.ceil(all * R.unifyShare);
  const { year } = dateOf(st.turn - 1);
  if (blocSeats(st, me) >= need) {
    st.over = { win: true, title: '一统天下', kind: 'unify', text: `公元 ${year} 年，${F.name}据有天下 ${blocSeats(st, me)} 郡（共 ${all} 郡），四海归一。用时 ${st.turn - st.t0} 季。` };
    return;
  }
  for (const o of Object.keys(st.facs)) {
    if (o === me || !st.facs[o].alive || st.facs[o].overlord || st.facs[o].court) continue; // 汉室朝廷名义上领有天下，不算一统
    if (blocSeats(st, o) >= need) {
      st.over = { win: false, title: '天下归于他人', kind: 'other', text: `公元 ${year} 年，${facName(st, o)}据有天下 ${blocSeats(st, o)} 郡，大势已定。${F.name}据有 ${blocSeats(st, me)} 郡。` };
      return;
    }
  }
  if (st.turn > R.maxTurn) {
    const rank = Object.keys(st.facs).filter((o) => st.facs[o].alive && !st.facs[o].overlord).map((o) => ({ o, n: blocSeats(st, o) })).sort((a, b) => b.n - a.n);
    const pos = rank.findIndex((x) => x.o === me) + 1;
    const top = rank.slice(0, 3).map((x) => `${facName(st, x.o)} ${x.n} 郡`).join('、');
    st.over = {
      win: pos === 1, kind: 'time',
      title: pos === 1 ? '天下第一' : pos <= 3 ? '鼎足一方' : '偏安一隅',
      text: `到了公元 280 年冬，天下仍未一统。${F.name}据有 ${blocSeats(st, me)} 郡，列第 ${pos}。前三：${top}。`,
    };
  }
}

export { has, techCost };

