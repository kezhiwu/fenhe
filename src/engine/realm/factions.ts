// 势力的生成与改换门庭：开局建势力、剧中新起一家、按某剧本的格局重排地盘人物
import { type ArmyRow, type FacSpec, ownerIn, type Scenario } from '../../data/scenarios';
import { SITES } from '../../data/sites';
import { addArmy, armiesOf, dropArmy, giveArmy, keepArmies, moveArmy } from '../core/armies';
import { TECHS } from '../core/content';
import { initName } from '../core/names';
import type { Army, Character, FacId, Faction, GameState } from '../core/types';
import { char, countiesOf, county, log, rel, size, yearOf } from '../core/util';
import { moveChar } from '../world/evkit';
import { canResearch, DEFAULT_TEMPLATES } from '../world/facts';
import { setOwner } from '../world/land';
import { neighbors } from '../world/map';
import { join, strikeOff } from '../world/staff';
import { setGeneral } from '../people/posts';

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
    if (back) moveArmy(st, a, back.id); else dropArmy(st, a);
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
  join(st, c, f, Math.max(c.loyalty, 60 + Math.min(25, c.loyMod)));
  return c;
}

export function spawnArmy(st: GameState, f: FacId, loc: string, inf: number, cav = 0, arc = 0, gen?: string, morale = 75): Army {
  const a: Army = { id: 'a' + st.nextId++, fac: f, inf, cav, arc, morale, loc, order: { k: 'hold' } };
  addArmy(st, a);
  const g = gen ? char(st, gen) : null;
  if (g && g.status === 'active' && g.fac === f) setGeneral(st, a.id, gen);
  return a;
}

interface RaiseOpts {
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
  join(st, R0, spec.id, 100);
  initName(st, F, spec.name);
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
  keepArmies(st, (a) => a.fac !== from);
  for (const c of countiesOf(st, from)) {
    const w = give.includes(c.id) ? to : 'none';
    setOwner(st, c, w); c.core = w; c.siege = undefined; c.queue = []; c.governor = undefined; c.captured = st.turn;
    if (o.order !== undefined) c.order = o.order;
  }
  const heir = to === 'none' ? undefined : to;
  if (heir) for (const ch of st.chars) if (ch.fac === from && ch.status === 'active' && o.follow?.includes(ch.id)) join(st, ch, heir, Math.max(60, Math.min(ch.loyalty, 75)));
  strikeOff(st, from, { heir, free: true, loc: F.capital });
  if (n >= 0.5 && to !== 'none') {
    const at = give[0] ?? st.facs[to].capital;
    if (county(st, at).owner === to) spawnArmy(st, to, at, n * 0.7, n * 0.12, n * 0.18, undefined, 60);
  }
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

/** 将领据地而叛：他那支军队、连着的几城一起反了。返回新势力 */
export function revolt(st: GameState, f: FacId, id: string, max = 8): FacId | null {
  const ch = char(st, id), F = st.facs[f];
  if (!ch || ch.status !== 'active' || F.ruler === id) return null;
  const arm = st.armies.find((a) => a.gen === id && a.fac === f), gov = st.counties.find((c) => c.governor === id && c.owner === f);
  const capJun = county(st, F.capital)?.jun;
  const far = countiesOf(st, f).filter((c) => c.kind === 'seat' && c.jun !== capJun).sort((a, b) => a.order - b.order);
  const seat = [arm && county(st, arm.loc), gov].find((c) => c && c.owner === f && c.jun !== capJun) ?? far[0];
  if (!seat) return null;
  const n = Math.max(3, Math.min(max, Math.round(countiesOf(st, f).length * 0.1)));
  const got = [seat.id];
  for (let i = 0; i < got.length && got.length < n; i++) for (const x of neighbors(got[i])) {
    const c = county(st, x);
    if (got.length < n && c.owner === f && c.jun !== capJun && !got.includes(x) && c.kind !== 'tribe') got.push(x);
  }
  const mine = armiesOf(st, f).reduce((s, a) => s + size(a), 0), own = arm ? size(arm) : 0;
  const fid = `x_${id}`;
  if (st.facs[fid]?.alive) return null;
  moveChar(st, id, 'free', seat.id);
  const add = Math.max(4, Math.min(28, mine * 0.14)) - Math.min(own, 10);
  const ok = raise(st, { id: fid, name: `${ch.name}军`, ruler: id, color: '#7A4A62', capital: seat.id, grain: 200, coin: 200, manpower: 10, iron: 20, horse: 10, prestige: 25, legit: 30 } as Parameters<typeof raise>[1], {
    sites: got, from: [f], techs: [...F.techs], wars: [f], armies: add > 1 ? [[fid, arm ? '' : id, seat.id, add * 0.7, add * 0.12, add * 0.18]] : [],
  });
  if (!ok) { moveChar(st, id, f); return null; }
  if (arm) { giveArmy(st, arm, fid); arm.gen = id; arm.order = { k: 'hold' }; if (county(st, arm.loc).owner !== fid) moveArmy(st, arm, seat.id); }
  for (const c of countiesOf(st, fid)) c.order = 60;
  return fid;
}
