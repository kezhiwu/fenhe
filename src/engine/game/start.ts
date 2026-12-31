// 开局：按剧本铺开天下——地块、城池、人物、势力、军团、邦交，再走开局的几步安排。
import { LIFE, NEW_CHARS } from '../../data/people';
import { EARLY_CHARS, EARLY_DEBUT, EARLY_FATHER, PROV } from '../../data/people_early';
import { ownerIn, type Scenario, scenarioById } from '../../data/scenarios';
import { type Site, SITES } from '../../data/sites';
import { HOME_TRIBE, isFar, TRIBE, TRIBE_CHARS } from '../../data/tribes';
import { CHARS } from '../../data/world';
import { TERRAIN } from '../core/content';
import { initName } from '../core/names';
import { type Character, type County, type FacId, type Faction, type GameState, type ImpId, type Level, SAVE, type Terrain, type Tile } from '../core/types';
import { rel, rk, startWar, turnOf } from '../core/util';
import { terrainAt, tilePos } from '../world/map';
import { noteBirth } from '../world/wary';
import { initTrade } from '../econ/trade';
import { ensureEstates } from '../people/estates';
import { seedHomes } from '../people/home';
import { fillOffices, setAdvisor, setGovernor } from '../people/posts';
import { seedBonds } from '../people/ties';
import { openAim } from '../realm/cause';
import { makeFaction } from '../realm/factions';
import { nameRival } from '../realm/rival';
import { initTree } from '../tree/run';
import { checkEvents } from '../tales/events';
import { startDay } from '../tales/pace';
import { aiTurn } from '../ai/ai';

/** 当地人自己的叫法 */
const LOCAL = new Map(SITES.filter((s) => s.local).map((s) => [s.id, s.local!]));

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

export function makeCounty(site: Site, capitals: Set<string>): County {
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

/** bare：只把棋盘摆好就交回，电脑各家先不走。选国页看城数、兵数用的，和真开局时玩家拿到的一样 */
export function newGame(opts: { player: FacId; scenario?: string; mode?: 'random' | 'expected'; seed?: number; aiAll?: boolean; level?: Level; bare?: boolean }): GameState {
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
    version: SAVE, scenario: sc.id, t0, seed, rngState: seed, turn: t0, player: opts.player, mode: opts.mode ?? 'random',
    facs, counties,
    armies: armyRows.map(([f, g, loc, inf, cav, arc], i) => ({
      id: 'a' + (i + 1), fac: f, gen: ok(f, g) ? g : undefined, inf, cav, arc, morale: facs[f].rebel ? 65 : f === 'cao' && sc.id === '200' ? 75 : 80, loc, order: { k: 'hold' } as const,
    })),
    chars,
    day: 0, rels: {}, flags: { emperor: sc.emperor, emperorAt: sc.emperorAt ?? 'yingchuan' }, fired: [], pending: [], log: [], nextId: armyRows.length + 1,
    level: opts.level === 'mid' ? undefined : opts.level,
  };
  for (const [sub, over] of sc.subjects) if (facs[sub] && facs[over]) { facs[sub].overlord = over; facs[sub].vassalSince = t0; }
  for (const [a, b] of sc.wars) if (facs[a] && facs[b]) startWar(st, a, b).opinion = -60;
  for (const [a, b] of sc.allies) if (facs[a] && facs[b]) { const r = rel(st, a, b); r.ally = true; r.opinion = 60; }
  for (const [a, b, v] of sc.opinion) if (facs[a] && facs[b]) rel(st, a, b).opinion = v;
  for (const [a, b, n] of sc.truce ?? []) if (facs[a] && facs[b]) rel(st, a, b).truce = n;
  // 附庸随宗主参战
  for (const [sub, over] of sc.subjects) {
    if (!facs[sub] || !facs[over]) continue;
    for (const e of Object.keys(facs)) if (e !== sub && rel(st, over, e).war) startWar(st, sub, e, { lead: rk(over, e) });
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
  noteBirth(st);
  if (opts.bare) return st;
  initTrade(st);
  for (const F of Object.values(st.facs)) ensureEstates(st, F);
  seedHomes(st);
  seedBonds(st);
  for (const f of Object.keys(facs)) initTree(st, f); // 一家一套任务书；剧本开始以前走过的几项算作已完成
  for (const [a, b, cb] of sc.wars) if (facs[a] && facs[b]) openAim(st, a, b, cb);
  for (const [a, b] of sc.rivals ?? []) if (facs[a] && facs[b] && (a !== st.player || opts.aiAll)) nameRival(st, a, b, true);
  for (const f of Object.keys(facs)) if (f !== st.player || opts.aiAll) aiTurn(st, f);
  if (!opts.aiAll) fillOffices(st, st.player, 11, 3); // 开局先把合适的人放到位，主公可以再换
  for (const a of st.armies) a.order = { k: 'hold' };
  checkEvents(st, opts.aiAll);
  startDay(st);
  return st;
}
