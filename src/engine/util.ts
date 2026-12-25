import { strange } from '../data/tribes';
import { memo } from './memo';
import { nextRandom } from './rng';
import type { Army, Character, County, Faction, FacId, GameState, Rel } from './types';

let sure = false;
/** 问一声“运气好的话，这件事有没有可能”：这当中掷骰子一律掷中，存档里的骰子不动 */
export function ifLucky<T>(fn: () => T): T { sure = true; try { return fn(); } finally { sure = false; } }
export function rand(st: GameState): number {
  if (sure) return 0;
  const [r, s] = nextRandom(st.rngState);
  st.rngState = s;
  return r;
}
/** 成不成。教学局里一律办成，不让人卡在运气上 */
export const lucky = (st: GameState, p: number): boolean => !!st.tutorial || rand(st) < p;
export const pick = <T>(st: GameState, xs: T[]): T => xs[Math.floor(rand(st) * xs.length)];

/** 两家关系的键。查得极勤，拼过一次就记下来 */
const RK = new Map<FacId, Map<FacId, string>>();
export function rk(a: FacId, b: FacId): string {
  let m = RK.get(a);
  if (!m) RK.set(a, (m = new Map()));
  let k = m.get(b);
  if (!k) m.set(b, (k = a < b ? `${a}|${b}` : `${b}|${a}`));
  return k;
}
export function rel(st: GameState, a: FacId, b: FacId): Rel {
  const k = rk(a, b);
  return (st.rels[k] ??= { war: false, ally: false, truce: 0, opinion: 0, score: 0 });
}
export const atWar = (st: GameState, a: FacId, b: FacId) => a !== b && a !== 'none' && b !== 'none' && !!st.rels[rk(a, b)]?.war;
/** 同盟或宗主与附庸：可以互相过境、协防 */
export const allied = (st: GameState, a: FacId, b: FacId) =>
  a === b || (a !== 'none' && b !== 'none' && (!!st.rels[rk(a, b)]?.ally || st.facs[a]?.overlord === b || st.facs[b]?.overlord === a));
/** 无城可守、又不依附于人的一家：带着兵马漂泊 */
export const wandering = (st: GameState, f: FacId) => { const F = st.facs[f]; return !!F?.alive && !F.overlord && !F.court && !byOwner(st).has(f); };
/** 能不能走进这家的地界：自家、盟友；漂泊之军可向不交战的人家借道 */
export const canPass = (st: GameState, f: FacId, owner: FacId) => owner !== 'none' && (allied(st, f, owner) || (!atWar(st, f, owner) && wandering(st, f)));
/** 战争分，从 a 的角度 */
export function scoreOf(st: GameState, a: FacId, b: FacId): number {
  const r = st.rels[rk(a, b)];
  if (!r) return 0;
  return a < b ? r.score : -r.score;
}
export function addScore(st: GameState, a: FacId, b: FacId, v: number) {
  const r = rel(st, a, b);
  r.score = Math.max(-100, Math.min(100, r.score + (a < b ? v : -v)));
}
export const enemiesOf = (st: GameState, f: FacId) => Object.keys(st.facs).filter((o) => atWar(st, f, o) && st.facs[o].alive);
export const alliesOf = (st: GameState, f: FacId) => Object.keys(st.facs).filter((o) => o !== f && st.facs[o].alive && allied(st, f, o));

// 索引缓存：按数组对象缓存，克隆状态后自动失效
const cIdx = new WeakMap<County[], Map<string, County>>();
export function county(st: GameState, id: string): County {
  let m = cIdx.get(st.counties);
  if (!m) { m = new Map(st.counties.map((c) => [c.id, c])); cIdx.set(st.counties, m); }
  return m.get(id)!;
}
const chIdx = new WeakMap<Character[], Map<string, Character>>();
export function char(st: GameState, id: string | undefined): Character | undefined {
  if (!id) return undefined;
  let m = chIdx.get(st.chars);
  if (!m) { m = new Map(st.chars.map((c) => [c.id, c])); chIdx.set(st.chars, m); }
  let c = m.get(id);
  if (!c && m.size !== st.chars.length) { // 新加入的人物（无名之辈）
    for (const x of st.chars) m.set(x.id, x);
    c = m.get(id);
  }
  return c;
}
export const army = (st: GameState, id: string): Army | undefined => st.armies.find((a) => a.id === id);
const byOwner = memo((st) => {
  const m = new Map<FacId, County[]>();
  for (const c of st.counties) { const L = m.get(c.owner); if (L) L.push(c); else m.set(c.owner, [c]); }
  return m;
});
const NONE: County[] = [];
/** 一家的全部城池。给的是副本，随便排序、删减 */
export const countiesOf = (st: GameState, f: FacId): County[] => (byOwner(st).get(f) ?? NONE).slice();
/** 只数个数，不抄名单 */
export const countOf = (st: GameState, f: FacId): number => byOwner(st).get(f)?.length ?? 0;
export const armiesOf = (st: GameState, f: FacId) => st.armies.filter((a) => a.fac === f);
export const armiesAt = (st: GameState, loc: string) => st.armies.filter((a) => a.loc === loc);
export const size = (a: Army) => a.inf + a.cav + a.arc;
/** 各军人马按成数增减，精兵跟着折 */
export function scaleArmy(a: Army, k: number) {
  a.inf *= k; a.cav *= k; a.arc *= k;
  if (a.corps) { for (const x of a.corps) x.n *= k; a.corps = a.corps.filter((x) => x.n >= 0.15); if (!a.corps.length) delete a.corps; }
}
const COMPOUND = ['公孙', '司马', '夏侯', '诸葛', '皇甫', '太史', '欧阳', '令狐', '上官', '淳于', '毌丘', '东方', '尉迟', '长孙', '钟离', '轲比', '步度'];
/** 姓：认得复姓（公孙、司马、夏侯、诸葛……） */
export const surnameOf = (name: string) => COMPOUND.find((x) => name.startsWith(x)) ?? name.slice(0, 1);
export const facName = (st: GameState, f: FacId) => (f === 'none' ? '无主' : st.facs[f]?.name ?? f);
export const fac = (st: GameState, f: FacId): Faction | undefined => st.facs[f];

/** 人物现在担任的职务 */
export function postOf(st: GameState, id: string): { kind: 'ruler' | 'general' | 'governor' | 'advisor' | 'steward' | 'office' | 'envoy' | 'none'; ref?: string } {
  const ch = char(st, id);
  if (!ch || ch.status !== 'active') return { kind: 'none' };
  const f = st.facs[ch.fac];
  if (f && f.ruler === id) {
    const a = st.armies.find((x) => x.gen === id);
    return { kind: 'ruler', ref: a?.id };
  }
  const a = st.armies.find((x) => x.gen === id);
  if (a) return { kind: 'general', ref: a.id };
  const c = byOwner(st).get(ch.fac)?.find((x) => x.governor === id);
  if (c) return { kind: 'governor', ref: c.id };
  if (f?.advisor === id) return { kind: 'advisor' };
  if (f?.steward === id) return { kind: 'steward' };
  for (const k in f?.offices ?? {}) if (f.offices![k] === id) return { kind: 'office', ref: k };
  const t = f?.trips?.find((x) => x.ch === id);
  if (t) return { kind: 'envoy', ref: t.to };
  return { kind: 'none' };
}
/** 派去带兵、守城时能挑的人：赋闲的，和坐在官署里的（派出去就把官职交出来） */
export const canLead = (st: GameState, id: string) => { const p = postOf(st, id).kind; return p === 'none' || p === 'office'; };
export const isFree = (st: GameState, id: string) => { const p = postOf(st, id).kind; return p === 'none'; };

/** 传不传得到玩家耳朵里：还没通使的远方国家，彼此打生打死，这里听不见 */
export function heard(st: GameState, text: string): boolean {
  const P = st.player, far = (f: FacId) => strange(P, f) && st.rels[rk(P, f)]?.envoy === undefined;
  let any = false;
  for (const F of Object.values(st.facs)) if (text.includes(F.name)) { if (!far(F.id)) return true; any = true; }
  if (any) return false;
  for (const c of st.chars) if (c.fac !== 'none' && c.name.length > 1 && text.includes(c.name)) { if (!st.facs[c.fac] || !far(c.fac)) return true; any = true; }
  return !any;
}
export function log(st: GameState, text: string) {
  if (!heard(st, text)) return;
  st.log.unshift({ turn: st.turn, text });
  if (st.log.length > 80) st.log.length = 80;
}
/** 记进这人的往事（人物卡上看得到），只留最近八件 */
export function tale(st: GameState, ch: Character | undefined, x: string) {
  if (!ch) return;
  (ch.tales ??= []).push({ t: st.turn, x });
  if (ch.tales.length > 8) ch.tales.shift();
}
export const SEASONS = ['春', '夏', '秋', '冬'];
const CN = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
export function cnNum(n: number): string {
  if (n <= 0) return String(n);
  if (n < 10) return CN[n];
  if (n < 20) return '十' + CN[n % 10];
  if (n < 100) return CN[Math.floor(n / 10)] + '十' + CN[n % 10];
  return String(n);
}
/** 回合从中平元年（184）春起算：第 1 回合是 184 年春 */
export const EPOCH = 184;
export const yearOf = (turn: number) => EPOCH + Math.floor((turn - 1) / 4);
/** 某年某季对应的回合（季：0 春 1 夏 2 秋 3 冬） */
export const turnOf = (year: number, season = 0) => (year - EPOCH) * 4 + season + 1;
/** 开局以来过了几季 */
export const elapsed = (st: GameState) => st.turn - st.t0;
/** 日历：一季九十天 */
export const DAYS = 90;
/** 从中平元年正月初一数起的第几天 */
export const absDay = (st: GameState) => (st.turn - 1) * DAYS + (st.day ?? 0);
const ERAS: [number, string][] = [[196, '建安'], [194, '兴平'], [190, '初平'], [184, '中平']];
/** 海外之国自己的纪年（界面换装时设，见 ui/dress.ts） */
let era0: ((year: number, turn: number) => string) | null = null;
export const setEra = (fn: typeof era0) => { era0 = fn; };
/** 汉还在就用汉年号，汉亡后用公元 */
export function dateOf(turn: number, hanGone = false) {
  const year = yearOf(turn);
  if (era0) return { year, era: era0(year, turn), season: SEASONS[(turn - 1) % 4] };
  const [y0, name] = ERAS.find(([y]) => year >= y)!;
  const n = year - y0 + 1;
  const era = hanGone || year > 220 ? `公元 ${year} 年` : `${name}${n === 1 ? '元' : cnNum(n)}年`;
  return { year, era, season: SEASONS[(turn - 1) % 4] };
}
export const ageOf = (st: GameState, ch: Character) => yearOf(st.turn) - ch.born;
/** 郡守：郡治的太守，只管同一家的县城 */
export function govOf(st: GameState, c: County): Character | undefined {
  const seat = c.kind === 'seat' || c.kind === 'tribe' ? c : county(st, c.jun);
  if (!seat || seat.owner !== c.owner) return undefined;
  const g = char(st, seat.governor);
  return g && g.status === 'active' && g.fac === c.owner ? g : undefined;
}
const junIdx = new WeakMap<County[], Map<string, County[]>>();
export function junSites(st: GameState, jun: string): County[] {
  let m = junIdx.get(st.counties);
  if (!m) {
    m = new Map();
    for (const c of st.counties) { const l = m.get(c.jun) ?? []; l.push(c); m.set(c.jun, l); }
    junIdx.set(st.counties, m);
  }
  return m.get(jun) ?? [];
}
/** 一家人占全了整个郡（郡下至少两处） */
export function wholeJun(st: GameState, c: County): boolean {
  const l = junSites(st, c.jun);
  return l.length > 1 && l.every((x) => x.owner === c.owner);
}
export const hasTrait = (ch: Character | undefined, t: string) => !!ch && ch.traits.includes(t);
export const r1 = (v: number) => Math.round(v * 10) / 10;
