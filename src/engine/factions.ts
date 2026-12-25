// 势力的生成与改换门庭：开局建势力、剧中新起一家、按某剧本的格局重排地盘人物
import { setOwner } from './land';
import type { ArmyRow, FacSpec, Scenario } from '../data/scenarios';
import { ownerIn } from '../data/scenarios';
import { SITES } from '../data/sites';
import { TECHS } from './content';
import type { Army, Character, FacId, Faction, GameState } from './types';
import { armiesOf, char, countiesOf, county, log, rel, size, yearOf } from './util';
import { initName } from './names';
import { setGeneral } from './posts';
import { canResearch, DEFAULT_TEMPLATES } from './facts';

/** 新建一家。year：当年，比当年早的方略各家都已具备（前代旧制） */
export function makeFaction(d: FacSpec, startCounties: number, techs: string[] = [], year = 184): Faction {
  const all = [...new Set([...eraTechs(year), ...techs])];
  const F: Faction = {
    id: d.id, name: d.name, ruler: d.ruler, color: d.color, capital: d.capital, minor: d.minor, alive: true,
    grain: d.grain, coin: d.coin, manpower: d.manpower, iron: d.iron, horse: d.horse, sci: 0,
    prestige: d.prestige, legit: d.legit, exhaustion: 0, research: null, techs: all, boosts: [],
    groups: [], ideas: {}, buffs: [], missions: [], templates: DEFAULT_TEMPLATES.map((t) => ({ ...t })), claims: [...(d.claims ?? [])],
    startCounties, caps: 0, wins: 0, scheme: null, mods: [], rank: d.rank ?? 0,
    court: d.court, rebel: d.rebel,
  };
  F.research = TECHS.filter((t) => canResearch(F, t.id)).sort((a, b) => a.year - b.year)[0]?.id ?? null;
  return F;
}
/** 某年之前（不含当年）的方略 */
export const eraTechs = (year: number) => TECHS.filter((t) => t.year < year).map((t) => t.id);

/** 把一处地点交给另一家：不打仗，驻军退回原主最近的地方 */
export function transfer(st: GameState, id: string, to: FacId) {
  const c = county(st, id);
  if (c.owner === to) return;
  const old = c.owner;
  setOwner(st, c, to); c.core = to; c.siege = undefined; c.queue = []; c.governor = undefined; c.captured = st.turn;
  for (const a of st.armies.filter((x) => x.loc === id && x.fac === old)) {
    const back = countiesOf(st, old).sort((p, q) => Math.hypot(p.lon - c.lon, p.lat - c.lat) - Math.hypot(q.lon - c.lon, q.lat - c.lat))[0];
    if (back) a.loc = back.id; else st.armies = st.armies.filter((x) => x !== a);
    a.order = { k: 'hold' };
  }
  const F = st.facs[old];
  if (F?.alive && F.capital === id) {
    const rest = countiesOf(st, old);
    if (rest.length) F.capital = (rest.find((x) => x.kind === 'seat') ?? rest[0]).id;
  }
}

/** 人物投入某家：在野、未登场、或在已散的势力里的才会动；玩家帐下的人不会被拉走 */
export function enlist(st: GameState, id: string, f: FacId, force = false): Character | null {
  const c = char(st, id);
  if (!c || c.status === 'dead' || c.status === 'captive' || !st.facs[f]?.alive) return null;
  if (c.fac === f && c.status === 'active') return c;
  if (c.status === 'active') {
    const cur = st.facs[c.fac];
    if (cur?.alive && cur.ruler === c.id) return null;
    if (c.fac === st.player && f !== st.player) return null;
    if (!force && cur?.alive && !cur.court) return null;
  }
  if (f === st.player && c.status === 'active' && c.fac !== 'none') return null;
  for (const a of st.armies) if (a.gen === id) a.gen = undefined;
  for (const x of st.counties) if (x.governor === id) x.governor = undefined;
  c.fac = f; c.status = 'active'; c.loc = undefined;
  c.loyalty = Math.max(c.loyalty, 60 + Math.min(25, c.loyMod));
  return c;
}

export function spawnArmy(st: GameState, f: FacId, loc: string, inf: number, cav = 0, arc = 0, gen?: string, morale = 75): Army {
  const a: Army = { id: 'a' + st.nextId++, fac: f, inf, cav, arc, morale, loc, order: { k: 'hold' } };
  st.armies.push(a);
  const g = gen ? char(st, gen) : null;
  if (g && g.status === 'active' && g.fac === f) setGeneral(st, a.id, gen);
  return a;
}

export interface RaiseOpts {
  sites: string[]; // 要交给它的地点
  from?: FacId[]; // 只从这几家手里拿（默认汉室与无主）
  officers?: string[];
  armies?: ArmyRow[];
  overlord?: FacId;
  wars?: FacId[];
  allies?: FacId[];
  techs?: string[];
  keepIfLandless?: boolean;
}
/** 新起一家（或让已覆灭的一家东山再起）。返回是否成功 */
export function raise(st: GameState, spec: FacSpec, o: RaiseOpts): boolean {
  const from = new Set(o.from ?? ['han', 'none']);
  const sites = o.sites.filter((id) => from.has(county(st, id).owner));
  if (!sites.length && !o.keepIfLandless) return false;
  const R0 = char(st, spec.ruler);
  if (!R0 || R0.status === 'dead' || R0.status === 'captive') return false;
  if (R0.status === 'active' && (R0.fac === st.player || (st.facs[R0.fac]?.alive && st.facs[R0.fac].ruler === R0.id && R0.fac !== spec.id))) return false;
  const old = st.facs[spec.id];
  if (old?.alive) return false;
  const F = makeFaction(spec, sites.length, o.techs ?? [], yearOf(st.turn));
  if (old) { F.caps = old.caps; F.wins = old.wins; }
  st.facs[spec.id] = F;
  for (const id of sites) transfer(st, id, spec.id);
  if (!sites.includes(F.capital)) F.capital = (sites.map((id) => county(st, id)).find((c) => c.kind === 'seat') ?? county(st, sites[0] ?? F.capital)).id;
  // 主公与部属
  R0.fac = spec.id; R0.status = 'active'; R0.loyalty = 100; R0.loc = undefined;
  initName(st, F, spec.name);
  for (const a of st.armies) if (a.gen === R0.id && a.fac !== spec.id) a.gen = undefined;
  for (const x of st.counties) if (x.governor === R0.id) x.governor = undefined;
  for (const id of o.officers ?? []) enlist(st, id, spec.id);
  for (const [f, g, loc, inf, cav, arc] of o.armies ?? []) {
    if (f !== spec.id) continue;
    spawnArmy(st, f, county(st, loc).owner === f ? loc : F.capital, inf, cav, arc, g, spec.rebel ? 65 : 75);
  }
  if (o.overlord && st.facs[o.overlord]?.alive) { F.overlord = o.overlord; F.vassalSince = st.turn; rel(st, spec.id, o.overlord).opinion = 30; }
  for (const e of o.wars ?? []) if (st.facs[e]?.alive && e !== spec.id) { const r = rel(st, spec.id, e); r.war = true; r.since = st.turn; r.score = 0; r.opinion = Math.min(r.opinion, -50); }
  for (const e of o.allies ?? []) if (st.facs[e]?.alive && e !== spec.id) { const r = rel(st, spec.id, e); r.ally = true; r.opinion = Math.max(r.opinion, 50); }
  log(st, `${F.name}兴起`);
  return true;
}

/** 某剧本里归某家的全部地点 */
export function sitesFor(sc: Scenario, f: FacId): string[] {
  return SITES.filter((s) => ownerIn(sc, s) === f).map((s) => s.id);
}
/** 按某剧本的格局起一家：地盘、主公、部属、军团都照剧本 */
export function raiseFrom(st: GameState, sc: Scenario, f: FacId, o: Partial<RaiseOpts> = {}): boolean {
  const spec = sc.facs.find((x) => x.id === f);
  if (!spec) return false;
  const officers = Object.entries(sc.place).filter(([, v]) => v === f).map(([k]) => k);
  return raise(st, spec, { sites: sitesFor(sc, f), officers, armies: sc.armies, techs: sc.tech?.[f], ...o });
}

/** 一家散了：指定的几处归 to，其余城池各自为主；愿意追随的人随 to，别人散在旧地；兵马按成数归 to */
export function breakUp(st: GameState, from: FacId, to: FacId | 'none', o: { sites?: string[]; follow?: string[]; troops?: number; order?: number } = {}) {
  const F = st.facs[from];
  if (!F?.alive) return;
  const give = to === 'none' ? [] : (o.sites ?? []).filter((id) => county(st, id).owner === from);
  const n = st.armies.filter((a) => a.fac === from).reduce((s, a) => s + size(a), 0) * (o.troops ?? 0);
  st.armies = st.armies.filter((a) => a.fac !== from);
  for (const c of countiesOf(st, from)) {
    const w = give.includes(c.id) ? to : 'none';
    setOwner(st, c, w); c.core = w; c.siege = undefined; c.queue = []; c.governor = undefined; c.captured = st.turn;
    if (o.order !== undefined) c.order = o.order;
  }
  F.alive = false; F.overlord = undefined; F.guest = undefined;
  for (const ch of st.chars) if (ch.fac === from && ch.status === 'active') {
    if (to !== 'none' && o.follow?.includes(ch.id)) { ch.fac = to; ch.loyalty = Math.max(60, Math.min(ch.loyalty, 75)); }
    else { ch.fac = 'none'; ch.status = 'free'; ch.loc ??= F.capital; }
  }
  for (const ch of st.chars) if (ch.status === 'captive' && ch.captor === from) { if (to !== 'none') ch.captor = to; else { ch.status = 'free'; ch.fac = 'none'; ch.captor = undefined; } }
  for (const k of Object.keys(st.rels)) if (k.split('|').includes(from)) { st.rels[k].war = false; st.rels[k].ally = false; }
  for (const x of Object.values(st.facs)) { if (x.overlord === from) x.overlord = undefined; if (x.guest?.host === from) x.guest = undefined; }
  if (n >= 0.5 && to !== 'none') {
    const at = give[0] ?? st.facs[to].capital;
    if (county(st, at).owner === to) spawnArmy(st, to, at, n * 0.7, n * 0.12, n * 0.18, undefined, 60);
  }
  if (st.flags.emperor === from && to !== 'none') st.flags.emperor = to;
}
/** 一个郡里归某家（或某几家）的地点，郡治在前 */
export function junOf(st: GameState, jun: string, owners?: FacId[]): string[] {
  return st.counties.filter((c) => c.jun === jun && (!owners || owners.includes(c.owner))).sort((a, b) => (b.kind === 'seat' ? 1 : 0) - (a.kind === 'seat' ? 1 : 0)).map((c) => c.id);
}
/** 讨董之后没有长官的郡：近的在前（论功行赏可选的去处） */
export function postable(st: GameState, f: FacId): string[] {
  const at = county(st, armiesOf(st, f).sort((a, b) => size(b) - size(a))[0]?.loc ?? st.facs[f]?.capital);
  if (!at) return [];
  const juns = [...new Set(st.counties.filter((c) => c.kind === 'seat' && c.owner === 'none').map((c) => c.jun))];
  return juns.sort((a, b) => Math.hypot(county(st, a).lon - at.lon, county(st, a).lat - at.lat) - Math.hypot(county(st, b).lon - at.lon, county(st, b).lat - at.lat)).slice(0, 5);
}

/** 封给这几处地方时的官名：郡城是太守（国相），县城是县令、县尉 */
export const postName = (st: GameState, ids: string[]) => {
  const cs = ids.map((id) => county(st, id)), s = cs.find((c) => c.kind === 'seat'), n = (s ?? cs[0]).name;
  if (s) return /国$/.test(s.junName) ? `${n}国相` : `${n}太守`;
  return cs.length > 1 ? `${n}县令` : `${n}县尉`;
};
