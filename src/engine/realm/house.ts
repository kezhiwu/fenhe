// 分家：一国之中另起一家。争位的宗亲、拥兵的大将据地自立（sunder），权臣取而代之（usurp），
// 或者由主上划出一方，封给宗亲大将作附庸（grant）。什么时候该闹、该封，由 grand.ts 和事件去定，这里只管怎么分。
import { registerHouse, tint } from '../../data/houses';
import { TRIBE } from '../../data/tribes';
import { armiesOf, giveArmy, moveArmy } from '../core/armies';
import { surnameOf } from '../core/estdata';
import { refreshName } from '../core/names';
import type { Army, Character, County, FacId, GameState } from '../core/types';
import { ageOf, char, countiesOf, county, hasTrait, log, rand, rel, size, tale } from '../core/util';
import { claim, moveChar } from '../world/evkit';
import { isKin } from '../world/family';
import { neighbors } from '../world/map';
import { forgetGrand, realmy } from '../world/spheres';
import { vacate } from '../world/staff';
import { ensureEstates } from '../people/estates';
import { genChar } from '../people/life';
import { raise, spawnArmy } from './factions';

const batt = (st: GameState, f: FacId) => armiesOf(st, f).reduce((s, a) => s + size(a), 0);
const far2 = (a: County, b: County) => Math.hypot((a.lon - b.lon) * Math.cos((((a.lat + b.lat) / 2) * Math.PI) / 180), a.lat - b.lat);
/** 从甲到乙是往哪边走 */
export function heading(a: County, b: County): '东' | '西' | '南' | '北' {
  const x = (b.lon - a.lon) * Math.cos((((a.lat + b.lat) / 2) * Math.PI) / 180), y = b.lat - a.lat;
  return Math.abs(x) > Math.abs(y) ? (x > 0 ? '东' : '西') : y > 0 ? '北' : '南';
}

// ———————— 划地 ————————
/** 都城一郡和部族之地分不出去 */
const spare = (st: GameState, f: FacId) => { const cap = county(st, st.facs[f].capital); return countiesOf(st, f).filter((c) => c.jun !== cap?.jun && c.kind !== 'tribe'); };
/** 从 seat 起，由近及远连着划 want 处；离都城反倒更近的不划 */
function region(st: GameState, f: FacId, seat: County, want: number): string[] {
  const cap = county(st, st.facs[f].capital), got = [seat.id], pool = new Set(spare(st, f).filter((c) => far2(c, seat) < far2(c, cap) * 1.15).map((c) => c.id));
  while (got.length < want) {
    const next = [...new Set(got.flatMap((x) => neighbors(x)))].filter((x) => pool.has(x) && !got.includes(x)).sort((a, b) => far2(county(st, a), seat) - far2(county(st, b), seat))[0];
    if (!next) break;
    got.push(next);
  }
  return got;
}
/** 史上有名有姓的分裂（高卢帝国、帕尔米拉）：指定国名、都城和它该有的地方 */
export interface SplitAs { id: FacId; name: string; native?: string; capital: string; sites: string[]; color: string }
/** 新起的一家叫什么：中原照“某某军”，海外照“东罗马”。海外的顺带登记国名 */
function brand(st: GameState, f: FacId, who: Character, seat: County, sites: string[], as?: SplitAs): { id: FacId; name: string; color: string } | null {
  let id = `x_${who.id}`, name = `${who.name}军`, color = '#7A4A62';
  if (realmy(f)) {
    const P = TRIBE[f], of = P.of ?? f, dir = heading(county(st, st.facs[f].capital), seat); // 罗马裂出来的几块，再裂也还叫罗马
    if (as) { id = as.id; name = as.name; color = as.color; } else {
      id = `h_${of}_${{ 东: 'e', 西: 'w', 南: 's', 北: 'n' }[dir]}`;
      if (st.facs[id]?.alive || id === f) id += st.turn;
      const base = TRIBE[of]?.name ?? P.name;
      // 先按方位称，已有人用的改冠州名、城名；与国名重字的不用（安息安息、倭倭国）
      const names = [dir, seat.zhou, seat.name].filter((x) => !base.startsWith(x)).map((x) => x + base);
      name = names.find((n) => !Object.values(st.facs).some((o) => o.alive && o.name === n)) ?? names[0];
      color = tint(st.facs[f].color, dir === '东' || dir === '北' ? 0.35 : -0.35);
    }
    const nat = TRIBE[of]?.native;
    registerHouse(id, { of, name, native: as ? as.native : nat ? name.slice(0, name.length - (TRIBE[of]?.name ?? P.name).length) + nat : undefined, capital: seat.id, sites, color });
    forgetGrand(id);
  }
  return st.facs[id]?.alive ? null : { id, name, color };
}
interface Cut { as?: SplitAs; over?: true; share: number; legit: number; rank: number; armies: Army[]; staff: string[]; camps: number }
/** 划出一方，另立一家：那里的城归它，钱粮兵员按城数带走几成，armies 里的兵马随行，不够 camps 营的就地招募 */
function carve(st: GameState, f: FacId, id: string, seat: County, sites: string[], o: Cut): FacId | null {
  const F = st.facs[f], who = char(st, id)!, k = (sites.length / countiesOf(st, f).length) * o.share, B = brand(st, f, who, seat, sites, o.as);
  if (!B) return null;
  const fid = B.id, gens = o.armies.map((a) => a.gen), home = realmy(f);
  for (const a of o.armies) { giveArmy(st, a, '~'); a.gen = undefined; }
  moveChar(st, id, 'free', seat.id);
  const ok = raise(st, {
    id: fid, name: B.name, ruler: id, color: B.color, capital: seat.id, grain: 120 + Math.max(0, F.grain) * k, coin: 120 + Math.max(0, F.coin) * k, manpower: 6 + F.manpower * k,
    iron: 10 + F.iron * k, horse: 6 + F.horse * k, prestige: 25, legit: o.legit, rank: o.rank,
  } as Parameters<typeof raise>[1], { sites, from: [f], techs: [...F.techs], wars: o.over ? [] : [f], overlord: o.over ? f : undefined });
  if (!ok) { o.armies.forEach((a, i) => { giveArmy(st, a, f); a.gen = gens[i]; }); moveChar(st, id, f); return null; }
  const N = st.facs[fid];
  if (home) N.house = { of: TRIBE[fid].of!, name: B.name, native: TRIBE[fid].native, capital: seat.id, sites, color: TRIBE[fid].color };
  F.grain -= Math.max(0, F.grain) * k; F.coin -= Math.max(0, F.coin) * k; F.manpower *= 1 - k; F.iron *= 1 - k; F.horse *= 1 - k;
  N.ideas = { ...F.ideas }; N.groups = [...F.groups];
  o.armies.forEach((a, i) => {
    giveArmy(st, a, fid); a.order = { k: 'hold' }; a.dest = undefined; a.leg = undefined; a.gen = gens[i];
    if (county(st, a.loc).owner !== fid) moveArmy(st, a, seat.id);
    const g = gens[i] && gens[i] !== id ? char(st, gens[i]) : undefined;
    if (g) { g.fac = fid; g.loyalty = Math.max(60, g.loyalty); }
  });
  for (const x of o.staff) { const c = char(st, x); if (c && c.status === 'active' && c.fac === f && !(f === st.player && c.loyalty >= 60)) moveChar(st, x, fid); }
  const need = o.camps - batt(st, fid);
  if (need > 1) spawnArmy(st, fid, seat.id, need * 0.7, need * 0.1, need * 0.2, st.armies.some((a) => a.gen === id && a.fac === fid) ? undefined : id, 78);
  for (const c of countiesOf(st, fid)) c.order = Math.max(c.order, 58);
  ensureEstates(st, N);
  return fid;
}

// ———————— 自立 ————————
type SplitKind = 'zheng' | 'jiang' | 'tao';
/** 一国裂成两半：某人据一方自立。离他近、离旧都远的城归他，那里的兵多半也归他。返回新势力 */
export function sunder(st: GameState, f: FacId, id: string, kind: SplitKind, frac = 0.35, as?: SplitAs): FacId | null {
  const F = st.facs[f], ch = char(st, id), all = countiesOf(st, f), cap = county(st, F.capital);
  if (!ch || ch.status !== 'active' || F.ruler === id || all.length < 6 || !cap) return null;
  const arm = st.armies.find((a) => a.gen === id && a.fac === f), gov = all.find((c) => c.governor === id), open = spare(st, f);
  const span = Math.max(...open.map((c) => far2(c, cap)), 0.1);
  if (as && st.facs[as.id]?.alive) return null;
  // 从他所在的那座城起，不成就换离都城远、民心差的郡治；周围划不出三五座城的不算数
  const want = Math.max(3, Math.round(all.length * frac)), here = [arm && county(st, arm.loc), gov].filter((c): c is County => !!c && open.includes(c) && c.kind === 'seat');
  let seat: County | undefined, got: string[] = [];
  if (as) {
    seat = open.find((c) => c.id === as.capital) ?? open.find((c) => as.sites.includes(c.id));
    if (seat) got = [seat.id, ...open.filter((c) => c !== seat && as.sites.includes(c.id)).map((c) => c.id)];
  } else for (const c of [...here, ...open.filter((x) => x.kind === 'seat').sort((a, b) => far2(b, cap) / span - b.order / 160 - (far2(a, cap) / span - a.order / 160)).slice(0, 8)]) {
    const r = region(st, f, c, want);
    if (r.length > got.length) { seat = c; got = r; }
    if (got.length >= want * 0.6) break;
  }
  if (!seat || got.length < 2) return null;
  const has = new Set(got), house = realmy(f), k = got.length / all.length;
  // 当地的兵：主将是他的人、没有主将的，跟着走
  const follow = (a: Army) => a.gen === id || !a.gen || (a.gen !== F.ruler && (char(st, a.gen)?.loyalty ?? 100) < 62 + rand(st) * 25);
  const join = armiesOf(st, f).filter((a) => has.has(a.loc) && !a.aux && follow(a));
  if (arm && !join.includes(arm)) join.push(arm);
  const staff = [...all.filter((c) => has.has(c.id) && c.governor && c.governor !== F.ruler && c.governor !== id).map((c) => c.governor!), ...st.chars.filter((c) => c.fac === f && c.status === 'active' && c.id !== F.ruler && c.id !== id && c.loyalty < 50 && !join.some((a) => a.gen === c.id) && rand(st) < 0.4).map((c) => c.id)];
  const left = batt(st, f) - join.reduce((s, a) => s + size(a), 0);
  const fid = carve(st, f, id, seat, got, { as, share: 0.8, legit: kind === 'zheng' ? 48 : 34, rank: kind === 'zheng' && house ? F.rank : 0, armies: join, staff, camps: Math.max(4, left * k * (kind === 'jiang' ? 1.1 : 1.3)) });
  if (!fid) return null;
  // 两边都说整个国家是自己的
  claim(st, f, [...new Set(got.map((x) => county(st, x).jun))]);
  claim(st, fid, [...new Set(all.filter((c) => !has.has(c.id) && neighbors(c.id).some((n) => has.has(n))).map((c) => c.jun)), cap.jun]);
  st.flags[`split_${f}`] = st.turn; st.flags[`split_${fid}`] = st.turn;
  return fid;
}
/** 宗室里能争位的人：兄弟、叔侄在前；找不出，就从远支里来一位 */
export function claimant(st: GameState, f: FacId): Character {
  const F = st.facs[f], R = char(st, F.ruler);
  const kin = st.chars.filter((c) => c.fac === f && c.status === 'active' && c.id !== F.ruler && c.id !== F.heir && c.sex !== 'f' && ageOf(st, c) >= 17 && R && ((c.father && (c.father === R.father || c.father === R.id)) || (R.father && c.id === R.father))).sort((a, b) => b.lead + b.wit - a.lead - a.wit)[0];
  if (kin) return kin;
  const g = genChar(st, f, { age: 24 + Math.floor(rand(st) * 14), surname: realmy(f) || !R ? undefined : surnameOf(R.name) });
  g.note = '宗室'; g.lead = Math.max(g.lead, 11); g.wit = Math.max(g.wit, 10);
  return g;
}
/** 离心的大将：握着兵、忠诚低 */
export const uneasy = (st: GameState, f: FacId) => st.chars.filter((c) => c.fac === f && c.status === 'active' && c.id !== st.facs[f].ruler && c.sex !== 'f' && c.lead >= 9 && !hasTrait(c, '忠义') && ageOf(st, c) >= 20 && (st.armies.some((a) => a.gen === c.id && size(a) >= 2) || st.counties.some((x) => x.governor === c.id)))
  .sort((a, b) => a.loyalty - a.lead * 1.2 - (b.loyalty - b.lead * 1.2))[0];
/** 权臣：谋、政、统俱高 */
export const overmighty = (st: GameState, f: FacId) => st.chars.filter((c) => c.fac === f && c.status === 'active' && c.id !== st.facs[f].ruler && c.sex !== 'f' && c.wit + c.lead + c.pol >= 40 && ageOf(st, c) >= 32 && c.loyalty < 88 && !hasTrait(c, '忠义') && c.father !== st.facs[f].ruler)
  .sort((a, b) => b.wit + b.lead + b.pol - b.loyalty / 6 - (a.wit + a.lead + a.pol - a.loyalty / 6))[0];
/** 权臣取而代之：旧主去位，不服的人据地讨他 */
export function usurp(st: GameState, f: FacId, id: string): FacId | null {
  const F = st.facs[f], c = char(st, id), old = char(st, F.ruler);
  if (!c || c.fac !== f || c.status !== 'active') return null;
  vacate(st, id);
  F.ruler = id; F.heir = undefined; F.revenge = undefined; c.loyalty = 100;
  if (F.title && !realmy(f)) F.title = undefined; // 易代，旧国号不再用；等他自己再进位建号
  if (F.rank > 0 && !realmy(f)) F.rank = Math.max(0, F.rank - 1);
  refreshName(st, F);
  F.legit = Math.max(5, F.legit - 20);
  if (old && old.status === 'active') { moveChar(st, old.id, 'free', F.capital); tale(st, old, `为${c.name}所废`); }
  tale(st, c, `废${old?.name ?? '旧主'}，自掌其国`);
  st.flags[`reign_${f}`] = st.turn; st.flags[`split_${f}`] = st.turn;
  for (const x of st.chars) if (x.fac === f && x.status === 'active' && x.id !== id) x.loyalty = Math.max(0, x.loyalty - 8);
  // 忠于旧主的，举兵讨贼
  const loyal = st.chars.filter((x) => x.fac === f && x.status === 'active' && x.id !== id && x.lead >= 9 && x.sex !== 'f').sort((a, b) => (hasTrait(b, '忠义') ? 20 : 0) + b.lead - (hasTrait(a, '忠义') ? 20 : 0) - a.lead)[0];
  return loyal ? sunder(st, f, loyal.id, 'tao', 0.25) : null;
}

// ———————— 分封 ————————
export const FIEF = { min: 10, share: 0.13, least: 3, most: 14, coin: 60, rest: 6 };
/** 一处封地：封给谁、治所、哪几城 */
export interface Fief { who: string; seat: string; sites: string[]; kin: boolean }
const fiefSize = (st: GameState, f: FacId) => Math.max(FIEF.least, Math.min(FIEF.most, Math.round(countiesOf(st, f).length * FIEF.share)));
/** 专为某一位划一方：他眼下镇守的地方在前，不成就取离都城远的 */
export function fiefFor(st: GameState, f: FacId, who: string): Fief | undefined {
  const F = st.facs[f], cap = county(st, F.capital), c = char(st, who), at = st.armies.find((a) => a.gen === who && a.fac === f)?.loc;
  if (!cap || !c || c.id === F.heir) return undefined;
  const open = spare(st, f).filter((x) => x.kind === 'seat' && !x.siege).sort((a, b) => Number(b.id === at || b.governor === who) - Number(a.id === at || a.governor === who) || far2(b, cap) - far2(a, cap));
  for (const s of open) { const sites = region(st, f, s, fiefSize(st, f)); if (sites.length >= FIEF.least) return { who, seat: s.id, sites, kin: isKin(st, c, F.ruler) }; }
  return undefined;
}
/** 可以分封的几种办法：离都城最远的几方，各配一位宗亲或大将（宗亲在前） */
export function fiefs(st: GameState, f: FacId, n = 3): Fief[] {
  const F = st.facs[f], cap = county(st, F.capital), want = fiefSize(st, f);
  const lords = st.chars.filter((c) => c.fac === f && c.status === 'active' && c.id !== F.ruler && c.id !== F.heir && c.sex !== 'f' && ageOf(st, c) >= 17).map((c) => ({ c, kin: isKin(st, c, F.ruler) })).filter(({ c, kin }) => kin || (c.loyalty >= 70 && c.lead >= 10))
    .sort((a, b) => (b.kin ? 14 : 0) + b.c.lead + b.c.pol * 0.5 + b.c.loyalty * 0.1 - ((a.kin ? 14 : 0) + a.c.lead + a.c.pol * 0.5 + a.c.loyalty * 0.1));
  const out: Fief[] = [], used = new Set<string>();
  if (!cap || !lords.length) return out;
  for (const s of spare(st, f).filter((c) => c.kind === 'seat' && !c.siege).sort((a, b) => far2(b, cap) - far2(a, cap))) {
    if (out.length >= n || !lords.length) break;
    if (used.has(s.id)) continue;
    const sites = region(st, f, s, want).filter((x) => !used.has(x));
    if (sites.length < FIEF.least) continue;
    // 当地的守臣熟悉一方，合适的优先
    const i = Math.max(0, lords.findIndex(({ c }) => sites.some((x) => county(st, x).governor === c.id))), { c, kin } = lords.splice(i, 1)[0];
    for (const x of sites) used.add(x);
    out.push({ who: c.id, seat: s.id, sites, kin });
  }
  return out;
}
export const fiefCost = (st: GameState, f: FacId) => Math.round((FIEF.coin + (st.facs[f].income?.coin ?? 60) * 0.3) / 5) * 5;
/** 眼下不能分封的缘故 */
export function whyGrant(st: GameState, f: FacId): string | null {
  const F = st.facs[f], left = Number(st.flags[`feng_t_${f}`] ?? -99) + FIEF.rest - st.turn;
  if (F.overlord || F.guest) return '本方依附于人';
  if (countiesOf(st, f).length < FIEF.min) return `据有 ${FIEF.min} 城以上方可分封`;
  if (left > 0) return `前次分封未久，${left} 季后再议`;
  if (F.coin < fiefCost(st, f)) return '钱不足';
  return null;
}
/** 分封：划出一方，封给宗亲或大将，奉本国为宗主 */
export function grant(st: GameState, f: FacId, p: Fief): FacId | null {
  const F = st.facs[f], c = char(st, p.who), sites = p.sites.filter((x) => county(st, x).owner === f && F.capital !== x), seat = county(st, sites.includes(p.seat) ? p.seat : sites[0] ?? '');
  if (whyGrant(st, f) || !c || c.status !== 'active' || c.fac !== f || !seat || sites.length < 2) return null;
  const mine = armiesOf(st, f).filter((a) => a.gen === c.id && !a.aux), cost = fiefCost(st, f);
  vacate(st, c.id);
  const id = carve(st, f, c.id, seat, sites, { over: true, share: 0.6, legit: 55, rank: 0, armies: mine, staff: [], camps: Math.max(3, sites.length * 0.7) });
  if (!id) return null;
  st.facs[id].bond = { of: f, fief: st.turn };
  F.coin -= cost;
  F.legit = Math.min(100, F.legit + (p.kin ? 3 : 1));
  const r = rel(st, f, id); r.opinion = p.kin ? 60 : 50;
  st.flags[`feng_t_${f}`] = st.turn;
  tale(st, c, `受封${seat.name}等${sites.length}城`);
  log(st, `${F.name}以${c.name}镇守${seat.name}等${sites.length}城，立为藩属`);
  return id;
}
