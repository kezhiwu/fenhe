import { strange } from '../../data/tribes';
import { memo, memoLand } from './memo';
import { nextRandom } from './rng';
import { RULES, SCORE } from './rules';
import type { Army, Character, County, FacId, Faction, GameState, Rel } from './types';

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
/** 有盟约，或是宗主与附庸 */
const pact = (st: GameState, a: FacId, b: FacId) => !!st.rels[rk(a, b)]?.ally || st.facs[a]?.overlord === b || st.facs[b]?.overlord === a;
/** 同在一张包围网里，正一起用兵 */
const mates = (st: GameState, a: FacId, b: FacId) => !!st.nets?.some((n) => n.war !== undefined && n.by.includes(a) && n.by.includes(b));
/** 可以互相过境、协防：同盟、宗主与附庸、共讨的友军 */
export const allied = (st: GameState, a: FacId, b: FacId) => a === b || (a !== 'none' && b !== 'none' && (pact(st, a, b) || mates(st, a, b)));
/** 无城可守、又不依附于人的一家：带着兵马漂泊 */
export const wandering = (st: GameState, f: FacId) => { const F = st.facs[f]; return !!F?.alive && !F.overlord && !F.court && !byOwner(st).has(f); };
/** 能不能走进这家的地界：自家、盟友；漂泊之军可向不交战的人家借道 */
export const canPass = (st: GameState, f: FacId, owner: FacId) => owner !== 'none' && (allied(st, f, owner) || (!atWar(st, f, owner) && wandering(st, f)));
/** 一处地方的分量：郡治三，县城、关隘、营垒一，部族半 */
export const worth = (c: County) => (c.kind === 'seat' ? 3 : c.kind === 'tribe' ? 0.5 : 1);
/** 附庸随宗主进退：两边开战、议和，都按宗主那一家算 */
export const chiefOf = (st: GameState, f: FacId): FacId => st.facs[f]?.overlord ?? f;
/** f 对这一郡有没有名分：永久宣称，或造作而未过期的名目 */
export const claimed = (st: GameState, f: FacId, jun: string): boolean => { const F = st.facs[f]; return !!F && (F.claims.includes(jun) || (F.forged?.[jun] ?? 0) > st.turn); };
/** 占据之地折成的战争分：占去对方疆土的几成、占了多少地方、是不是连治所也占了。附庸占的、丢的，一并记在宗主账上 */
const grips = memo((st) => {
  const all = new Map<FacId, number>(), took = new Map<string, { a: FacId; b: FacId; w: number; cap: boolean }>(), out = new Map<string, number>();
  for (const c of st.counties) {
    const of = c.held?.of, b = chiefOf(st, of ?? c.owner), w = worth(c);
    all.set(b, (all.get(b) ?? 0) + w);
    if (!of) continue;
    const a = chiefOf(st, c.owner), k = `${a}>${b}`, x = took.get(k) ?? { a, b, w: 0, cap: false };
    if (a === b) continue;
    x.w += w; x.cap ||= !!c.held!.cap && of === b;
    took.set(k, x);
  }
  for (const { a, b, w, cap } of took.values()) {
    const v = (w / Math.max(1, all.get(b) ?? 1)) * SCORE.share + w + (cap ? SCORE.cap : 0), k = rk(a, b);
    out.set(k, (out.get(k) ?? 0) + (a < b ? v : -v));
  }
  return out;
});
/** 战争分的三笔账，从 a 的角度：战功、占据、目标 */
export function scoreParts(st: GameState, a: FacId, b: FacId): { win: number; hold: number; aim: number } {
  const r = st.rels[rk(a, b)], A = chiefOf(st, a), B = chiefOf(st, b);
  return { win: (r?.score ?? 0) * (a < b ? 1 : -1), hold: (grips(st).get(rk(A, B)) ?? 0) * (A < B ? 1 : -1), aim: r?.aim ? (r.aim.by === a ? r.aim.p : -r.aim.p) : 0 };
}
/** 战争分，从 a 的角度 */
export function scoreOf(st: GameState, a: FacId, b: FacId): number {
  if (!st.rels[rk(a, b)]?.war) return 0;
  const p = scoreParts(st, a, b);
  return Math.max(-100, Math.min(100, p.win + p.hold + p.aim));
}
/** 记一笔战功。附庸打的，宗主也有份 */
export function addScore(st: GameState, a: FacId, b: FacId, v: number) {
  const put = (x: FacId, y: FacId) => { const r = rel(st, x, y); r.score = Math.max(-RULES.warScoreCap, Math.min(RULES.warScoreCap, r.score + (x < y ? v : -v))); };
  put(a, b);
  const A = chiefOf(st, a), B = chiefOf(st, b);
  if ((A !== a || B !== b) && atWar(st, A, B)) put(A, B);
}
/** 两家开战，账面从头记起。by 先动手的一方：目标先按“击败其军”记着，正式宣战的在 realm/diplo.ts 另定。随别人参战的只写 lead：主战的是哪两家 */
export function startWar(st: GameState, a: FacId, b: FacId, o: { by?: FacId; lead?: string } = {}): Rel {
  const r = rel(st, a, b), plain = !st.facs[a]?.rebel && !st.facs[b]?.rebel; // 讨叛、造反不讲目标
  r.war = true; r.ally = false; r.truce = 0; r.since = st.turn; r.score = 0; r.bare = undefined; r.lead = o.lead;
  r.aim = o.by && plain ? { by: o.by, k: 'win', ids: [], p: 0 } : undefined;
  return r;
}
/** 两家的仗停了，账面一并清掉：战功、目标、主战的是谁、谁师出无名。占着的地方归谁，另由 world/spoils.ts 了结 */
export function stopWar(r: Rel) { r.war = false; r.score = 0; r.aim = undefined; r.lead = undefined; r.bare = undefined; }
export const enemiesOf = (st: GameState, f: FacId) => Object.keys(st.facs).filter((o) => atWar(st, f, o) && st.facs[o].alive);
/** 有盟约的、依附于它的、它所依附的（共讨的友军不算） */
export const alliesOf = (st: GameState, f: FacId) => Object.keys(st.facs).filter((o) => o !== f && st.facs[o].alive && pact(st, f, o));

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
const byOwner = memoLand((st) => {
  const m = new Map<FacId, County[]>();
  for (const c of st.counties) { const L = m.get(c.owner); if (L) L.push(c); else m.set(c.owner, [c]); }
  return m;
});
const NONE: County[] = [];
/** 一家的全部城池。给的是副本，随便排序、删减 */
export const countiesOf = (st: GameState, f: FacId): County[] => (byOwner(st).get(f) ?? NONE).slice();
/** 只看不动的时候用：不抄一份，直接给名单 */
export const landOf = (st: GameState, f: FacId): readonly County[] => byOwner(st).get(f) ?? NONE;
/** 只数个数，不抄名单 */
export const countOf = (st: GameState, f: FacId): number => byOwner(st).get(f)?.length ?? 0;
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
/** 家世或族名接上人名：袁绍军文丑、颍川钟氏；两头重叠的只写一遍（南匈奴＋匈奴骨都侯、西羌＋羌中大豪） */
export function joinName(house: string, name: string): string {
  for (let k = Math.min(house.length, name.length); k > 0; k--) if (house.endsWith(name.slice(0, k))) return k === house.length || k < name.length ? name : house;
  return house + name;
}
export const manOf = (st: GameState, c: Character, f: FacId = c.fac) => joinName(facName(st, f), c.name);

/** 差事。一人兼着几样时只算最靠前的那样 */
export interface Post { kind: 'ruler' | 'general' | 'governor' | 'advisor' | 'steward' | 'office' | 'envoy' | 'spy' | 'guard' | 'none'; ref?: string }
export const NO_POST: Post = { kind: 'none' };
/** 一家之内谁担着什么差事，一趟扫完；赋闲的不在表上。要问一串人时先取这张表，别一个个去问 postOf */
export function postsOf(st: GameState, f: FacId): Map<string, Post> {
  const F = st.facs[f] as Faction | undefined, out = new Map<string, Post>(), led = new Map<string, string>();
  const put = (id: string | null | undefined, kind: Post['kind'], ref?: string) => { if (id && !out.has(id)) out.set(id, { kind, ref }); };
  for (const a of st.armies) if (a.gen && !led.has(a.gen)) led.set(a.gen, a.id);
  if (F) put(F.ruler, 'ruler', led.get(F.ruler));
  for (const [id, army] of led) put(id, 'general', army);
  for (const c of byOwner(st).get(f) ?? []) put(c.governor, 'governor', c.id);
  put(F?.advisor, 'advisor');
  put(F?.steward, 'steward');
  for (const k in F?.offices ?? {}) put(F!.offices![k], 'office', k);
  for (const t of F?.trips ?? []) put(t.ch, 'envoy', t.to);
  for (const o in F?.ring) put(F!.ring![o].by, 'spy', o);
  put(F?.guard, 'guard');
  return out;
}
/** 某一个人现在担任的职务 */
export function postOf(st: GameState, id: string): Post {
  const ch = char(st, id);
  return ch?.status === 'active' ? postsOf(st, ch.fac).get(id) ?? NO_POST : NO_POST;
}
/** 赋闲的人：在朝，没有差事 */
export function idleOf(st: GameState, f: FacId): Character[] {
  const men = st.chars.filter((c) => c.fac === f && c.status === 'active');
  if (!men.length) return men;
  const posts = postsOf(st, f);
  return men.filter((c) => !posts.has(c.id));
}
/** 挑分数最高的一个；并列取排在前面的 */
export function topBy<T>(list: readonly T[], score: (x: T) => number): T | undefined {
  let best: T | undefined, top = -Infinity;
  for (const x of list) { const v = score(x); if (v > top) { top = v; best = x; } }
  return best;
}
/** 派得出去带兵、守城的人：赋闲的，和坐在官署里的（派出去就把官职交出来） */
export function readyOf(st: GameState, f: FacId): Character[] {
  const posts = postsOf(st, f);
  return st.chars.filter((c) => { if (c.fac !== f || c.status !== 'active') return false; const p = posts.get(c.id); return !p || p.kind === 'office'; });
}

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
const EPOCH = 184;
export const yearOf = (turn: number) => EPOCH + Math.floor((turn - 1) / 4);
/** 某年某季对应的回合（季：0 春 1 夏 2 秋 3 冬） */
export const turnOf = (year: number, season = 0) => (year - EPOCH) * 4 + season + 1;
/** 开局以来过了几季 */
export const elapsed = (st: GameState) => st.turn - st.t0;
/** 日历：一季九十天 */
export const DAYS = 90;
/** 从中平元年正月初一数起的第几天 */
export const absDay = (st: GameState) => (st.turn - 1) * DAYS + st.day;
const ERAS: [number, string][] = [[196, '建安'], [194, '兴平'], [190, '初平'], [184, '中平']];
/** 海外之国自己的纪年（界面换装时设，见 ui/kit/dress.ts） */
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
