// 日历制：日子一天一天走，随时能停。一季九十天、分九旬。
// 兵马按里程走路；攻城十天一阵，各城有各城的日子；各家分头在不同的日子拿主意；各城每月有自己的日子算营建、增丁；
// 粮道、钱粮逢月底结三分之一；事件、生老病死、天下大势各有各的日子；外交、官制在季末了结。
import { crossing, hash, P } from './map';
import { stale } from './memo';
import { isFar } from '../data/tribes';
import { aiMilitary, aiTurn, autoBuild } from './ai';
import { runScheme } from './diplo';
import { armyVisible, visibleSet } from './fog';
import { gainText, tendCities } from './tend';
import { TIERS } from './tier';
import { applyEconomy, joinReports, study, townTick } from './econ';
import { TECH } from './content';
import { settle } from './game';
import { grandTick } from './grand';
import { lifeDay } from './life';
import { treeTick } from './tree/run';
import { eventDay, paceOf, queue, sortOut } from './pace';
import { arriveNotes, HALT, nextLegs } from './march';
import { mod } from './mods';
import { households } from './people_home';
import { RULES as R } from './rules';
import { summonTick } from './closing';
import { supplyTick } from './supply';
import { councils, type Council } from './tactics';
import type { Army, BattleReport, Built, County, FacId, GameState } from './types';
import { absDay, atWar, char, cnNum, countiesOf, county, DAYS, enemiesOf, facName, log, rand, scaleArmy, size } from './util';
import { hz } from './units';
import { battleAt } from './war';
import { wooTick } from './woo';
import { atGate, canEnter, nextStorm, onRoad, stormToday, XUN } from './field';

export { absDay, DAYS } from './util';
export { XUN } from './field';
export { dueEvent, dueEvents } from './pace';
/** 大军一天走一舍，三十汉里，约十二公里半；地图上一度纬线四十格、一百一十一公里 */
const STEP = 4.5;
/** 十天一阵，抵得上原来一季的几分之几；头一阵（开过军议的）算得重些 */
export const PACE = { xun: 0.11, first: 0.3 };

/** 要告诉玩家的事。stop：2 停下来等人看（设置里可关）；1 只有“到下一件事”时才停；0 只报一声 */
export interface Note { k: 'home' | 'siege' | 'lost' | 'won' | 'arrive' | 'halt' | 'foe' | 'meet' | 'season' | 'fight' | 'built' | 'tier' | 'tech' | 'news' | 'mission'; text: string; at?: string; stop: 0 | 1 | 2 }
export interface Beat { notes: Note[]; changed: boolean; councils?: Council[]; tac?: BattleReport[]; rounds: BattleReport[]; season?: boolean; month?: boolean; built?: Built[] }

/** 接上日历：开局的几件事也分日子送到，头一件当天就看 */
export function startClock(st: GameState) {
  if (st.day === undefined) {
    st.day = 0;
    st.fights = [];
    paceOf(st);
    st.pending.forEach((e, i) => (i ? queue(st, e, 12 + Math.floor(hash(e.id + st.seed) * 70)) : (e.at = absDay(st))));
  } else if (!st.pace) { // 旧存档：事件原来只记本季第几天
    paceOf(st);
    for (const e of st.pending) e.at ??= absDay(st) - st.day + (e.on ?? 0);
  }
}

// ———————— 路程 ————————
const TERR: Partial<Record<string, number>> = { mountain: 1.45, hills: 1.15, forest: 1.2, marsh: 1.25, desert: 1.2 };
/** 从 from 到相邻的 to 要走几天：看远近、地形、渡不渡水；骑兵为主的快六成 */
export function legDays(st: GameState, a: Army, from: string, to: string): number {
  const A = county(st, from), B = county(st, to);
  const [x1, y1] = P(A.lon, A.lat), [x2, y2] = P(B.lon, B.lat);
  const cr = crossing(from, to);
  let d = Math.hypot(x1 - x2, y1 - y2) / STEP;
  d *= cr === '海' ? 0.7 : TERR[B.terrain] ?? 1;
  if (a.cav > size(a) * 0.7) d /= 1.6;
  d /= Math.max(0.5, 1 + mod(st, st.facs[a.fac], 'speed'));
  d += cr === '海' ? 6 : cr === '河' || cr === '江' ? 2 : cr ? 1 : 0;
  return Math.max(2, Math.round(d));
}
/** 走完一条路要几天（攻城的日子不算在内） */
export function pathDays(st: GameState, a: Army, path: string[]): number {
  let at = a.loc, n = 0;
  for (const id of path) { n += legDays(st, a, at, id); at = id; }
  if (a.leg && path.length && a.leg.to === path[0]) n -= a.leg.p;
  return Math.max(1, Math.round(n));
}
/** 眼下这一段还要走几天；围在城下或没动身是 0 */
export const daysLeft = (a: Army) => (!a.leg ? 0 : a.order.k !== 'hold' && a.order.to === a.leg.to ? Math.max(0, Math.ceil(a.leg.need - a.leg.p)) : Math.ceil(a.leg.p));
/** 正在往回走 */
export const turning = (a: Army) => !!a.leg && (a.order.k === 'hold' || a.order.to !== a.leg.to);

// ———————— 一天 ————————
const nameOf = (st: GameState, a: Army) => char(st, a.gen)?.name ?? '一支军团';
/** 谁带来的兵：主公自己来的说“亲率大军” */
const host = (st: GameState, a: Army) => { const g = char(st, a.gen); return !g ? `${facName(st, a.fac)}一部` : st.facs[a.fac]?.ruler === g.id ? `${g.name}亲率大军` : `${facName(st, a.fac)}${g.name}`; };
const lead = (st: GameState, a: Army) => 1 + 0.03 * ((char(st, a.gen)?.lead ?? 8) - 10);
const might = (st: GameState, as: Army[]) => as.reduce((s, a) => s + (size(a) + (a.corps ?? []).reduce((n, x) => n + x.n * 0.5, 0)) * (0.5 + a.morale / 200) * lead(st, a), 0);

/** 这一天轮到谁拿主意：每家每季有自己的日子（九十天里都有人在动），用兵则每月想一次 */
function think(st: GameState, day: number, aiAll: boolean) {
  if (st.tutorial) return; // 教学局里别家按兵不动
  for (const f of Object.keys(st.facs)) {
    if (!st.facs[f].alive || (f === st.player && !aiAll)) continue;
    const d = (day - Math.floor(hash(f + 'cal') * DAYS) + DAYS) % DAYS;
    if (d === 0) whileMarching(st, f, () => aiTurn(st, f));
    else if ((d === 30 || d === 60) && !(isFar(f) && !enemiesOf(st, f).length)) {
      const F = st.facs[f], idle = F.idle ?? 0;
      whileMarching(st, f, () => aiMilitary(st, f));
      F.idle = Math.min(F.idle ?? 0, idle); // 一季只算一次“久不动兵”
    }
  }
}
/** 已经上路的兵不中途改主意，走到了再说 */
function whileMarching(st: GameState, f: FacId, fn: () => void) {
  stale(st);
  const keep = new Map<string, Army['order']>();
  for (const a of st.armies) if (a.fac === f && onRoad(a) && !atGate(a) && !turning(a)) keep.set(a.id, { ...a.order });
  fn();
  for (const a of st.armies) { const o = keep.get(a.id); if (o && a.fac === f && o.k !== 'hold' && canEnter(st, a, o.to)) a.order = o; }
}

/** 要紧的地方：郡治、关隘、治所。这些地方被围、丢了才停下来，边上的小城只报一声 */
const grave = (st: GameState, c: County) => c.kind === 'seat' || c.kind === 'pass' || st.facs[st.player]?.capital === c.id;

/** 走一天路 */
function march(st: GameState, beat: Beat) {
  const me = st.player, now = absDay(st);
  let vis: Set<string> | null = null;
  const seen = (a: Army) => armyVisible(st, me, a, (vis ??= visibleSet(st, me)));
  const raid = new Map<FacId, Army[]>(); // 今天动身来打我的，一家一条，不一路一报
  for (const a of [...st.armies]) {
    if (a.leg && a.leg.from !== a.loc) { a.leg = undefined; beat.changed = true; } // 人已经不在这条路上（被调走、败退）
    if (!a.leg) {
      if (a.order.k === 'hold') continue;
      const to = a.order.to;
      const how = canEnter(st, a, to);
      if (!how) { a.order = { k: 'hold' }; continue; }
      a.leg = { from: a.loc, to, p: 0, need: legDays(st, a, a.loc, to), t0: now };
      a.order = { k: how, to };
      beat.changed = true;
      if (how === 'attack' && county(st, to).owner === me && a.fac !== me && seen(a)) { a.leg.said = true; raid.set(a.fac, [...(raid.get(a.fac) ?? []), a]); }
    }
    const T = a.leg;
    if (turning(a)) { // 改了主意：原路走回来
      T.p -= 1;
      if (T.p <= 0) { a.leg = undefined; beat.changed = true; }
      continue;
    }
    if (T.p >= T.need) continue; // 已在城下
    T.p = Math.min(T.need, T.p + 1);
    if (T.p < T.need) continue;
    beat.changed = true;
    const how = canEnter(st, a, T.to);
    if (how === 'move') { a.loc = T.to; a.leg = undefined; a.order = { k: 'hold' }; continue; }
    if (how !== 'attack') { a.order = { k: 'hold' }; continue; } // 路上换了天：不能进，也不能打，回去
    a.order = { k: 'attack', to: T.to };
    const c = county(st, T.to);
    const first = !st.armies.some((x) => x !== a && x.fac === a.fac && atGate(x) && x.leg!.to === T.to);
    if (c.owner === me && first) { if (grave(st, c) || !T.said) beat.notes.push({ k: 'siege', stop: grave(st, c) ? 2 : 1, at: c.id, text: `${facName(st, a.fac)}兵临${c.name}城下` }); }
    else if (a.fac === me && first) beat.notes.push({ k: 'arrive', stop: 0, at: c.id, text: `${nameOf(st, a)}兵抵${c.name}城下，${cnNum(nextStorm(st, c.id) || XUN)}日后攻城` });
  }
  for (const [f, L] of raid) {
    L.sort((x, y) => x.leg!.need - y.leg!.need);
    const at = [...new Set(L.map((a) => a.leg!.to))], days = cnNum(L[0].leg!.need);
    beat.notes.push({ k: 'foe', stop: 1, at: at[0], text: L.length === 1 ? `${host(st, L[0])}向${county(st, at[0]).name}进兵，约${days}日可至` : `${facName(st, f)}分${hz(L.length)}路来犯：${at.slice(0, 3).map((id) => county(st, id).name).join('、')}${at.length > 3 ? '等地' : ''}，最快${days}日可至` });
  }
  meet(st, beat);
}

/** 两军在同一条路上迎面撞见：打一场遭遇战，输的退回去 */
function meet(st: GameState, beat: Beat) {
  const road = new Map<string, Army[]>();
  for (const a of st.armies) if (a.leg && a.leg.p > 0 && a.order.k === 'attack' && !turning(a)) { const k = a.leg.from + '>' + a.leg.to; road.set(k, [...(road.get(k) ?? []), a]); }
  for (const [k, A] of road) {
    const [x, y] = k.split('>');
    if (x > y) continue;
    const B = road.get(y + '>' + x);
    if (!B) continue;
    const far = (L: Army[]) => Math.max(...L.map((a) => a.leg!.p / a.leg!.need));
    if (far(A) + far(B) < 1) continue;
    const pa = A.filter((a) => B.some((b) => atWar(st, a.fac, b.fac))), pb = B.filter((b) => pa.some((a) => atWar(st, a.fac, b.fac)));
    if (!pa.length || !pb.length) continue;
    const roll = () => (st.mode === 'random' ? 1 + (rand(st) * 2 - 1) * R.variance : 1);
    const ea = might(st, pa) * roll(), eb = might(st, pb) * roll(), d = (ea - eb) / (ea + eb || 1);
    const hurt = (L: Army[], n: number, m: number) => { const all = L.reduce((s, a) => s + size(a), 0) || 1, q = Math.max(0, 1 - n / all); for (const a of L) { scaleArmy(a, q); a.morale = Math.max(0, a.morale - m); } };
    hurt(pa, eb * 0.06, d > 0 ? 3 : 8 - d * 14); hurt(pb, ea * 0.06, d > 0 ? 8 + d * 14 : 3);
    const [win, lose] = d > 0 ? [pa, pb] : [pb, pa];
    for (const a of lose) { a.order = { k: 'hold' }; a.dest = undefined; }
    const big = (L: Army[]) => [...L].sort((p, q) => size(q) - size(p))[0];
    const w = big(win), l = big(lose);
    const text = `${facName(st, w.fac)}与${facName(st, l.fac)}相遇于${county(st, x).name}、${county(st, y).name}之间，${facName(st, l.fac)}败退`;
    beat.changed = true;
    if (w.fac === st.player || l.fac === st.player) { log(st, text); beat.notes.push({ k: 'meet', stop: 1, at: l.loc, text }); }
  }
}

/** 攻城：今天轮到哪几座城，围在城下的就打一阵 */
function rounds(st: GameState, beat: Beat, tac: boolean) {
  const by = new Map<string, Army[]>(), held = new Set<string>(); // held：正被围着的城
  for (const a of st.armies) {
    if (!atGate(a)) continue;
    const to = a.leg!.to;
    held.add(to);
    if (!stormToday(st, to)) continue;
    const how = canEnter(st, a, to);
    if (how === 'attack' && size(a) >= 0.3 && a.morale >= 15) { by.set(to, [...(by.get(to) ?? []), a]); continue; }
    if (how === 'move') { a.loc = to; a.leg = undefined; }
    a.order = { k: 'hold' }; // 打不下去了，退兵
    beat.changed = true;
    if (a.fac === st.player && how === 'attack') beat.notes.push({ k: 'halt', stop: 1, at: a.loc, text: `${nameOf(st, a)}士气已尽，撤围而还` });
  }
  if (by.size) stale(st);
  const rep: BattleReport[] = [];
  for (const t of [...by.keys()].sort()) {
    const c = county(st, t), was = c.owner;
    const atk = by.get(t)!.filter((a) => st.armies.includes(a) && atGate(a) && (c.owner === 'none' || atWar(st, a.fac, c.owner)));
    if (!atk.length) continue;
    const first = tac && !!st.tactics?.[t];
    const n0 = rep.length;
    battleAt(st, c, atk, rep, first, first ? PACE.first : PACE.xun);
    const b = rep[n0];
    if (b?.tac) (beat.tac ??= []).push(b);
    if (!b?.captured) continue;
    beat.changed = true;
    const me = st.player;
    if (was === me) beat.notes.push({ k: 'lost', stop: grave(st, c) ? 2 : 1, at: t, text: `${c.name}失守，${facName(st, b.att.fac)}入城` });
    else if (b.att.fac === me) beat.notes.push({ k: 'won', stop: 1, at: t, text: `攻克${c.name}` });
  }
  st.tactics = undefined;
  // 城破之后，两边的人都不在原来那条路上了
  for (const a of st.armies) if (a.leg && a.leg.from !== a.loc) a.leg = undefined;
  for (const c of st.counties) if (c.siege && !by.has(c.id) && stormToday(st, c.id)) { c.siege.p -= 0.25 * PACE.xun; if (c.siege.p <= 0) { c.siege = undefined; beat.changed = true; } }
  if (st.armies.some((a) => size(a) < 0.15)) st.armies = st.armies.filter((a) => size(a) >= 0.15);
  // 歇着的兵十天养一回士气，也各有各的日子；正打着的、被围着的养不成
  for (const a of st.armies) {
    if (!restToday(st, a.id) || atGate(a) || (held.has(a.loc) && !onRoad(a))) continue;
    const regen = (R.moraleRegen + mod(st, st.facs[a.fac], 'moraleRegen')) * PACE.xun;
    const home = county(st, a.loc)?.owner === a.fac && !onRoad(a);
    a.morale = Math.min(100, a.morale + (home ? regen : regen / 2));
  }
  beat.rounds.push(...rep);
  for (const b of rep) tallyFight(st, b);
}
const restToday = (st: GameState, id: string) => st.day! % XUN === Math.floor(hash(id + 'rest') * XUN);
/** 同一处、同一家的几阵并成一条，季报里才不会一城九行 */
function tallyFight(st: GameState, b: BattleReport) {
  const L = (st.fights ??= []);
  const i = L.findIndex((x) => x.county === b.county && x.att.fac === b.att.fac && !x.captured);
  if (i < 0) { L.push(b); return; }
  const o = L[i];
  L[i] = { ...b, att: { ...b.att, n: o.att.n, loss: o.att.loss + b.att.loss }, def: { ...b.def, n: o.def.n, loss: o.def.loss + b.def.loss }, tac: b.tac ?? o.tac };
}

/** 月底：钱粮入账、发饷各算一季的三分之一；第三个月随季末一起算 */
function month(st: GameState, beat: Beat, tell: boolean) {
  stale(st);
  st.books ??= {};
  for (const f of Object.keys(st.facs)) if (st.facs[f].alive) st.books[f] = joinReports(st.books[f], applyEconomy(st, f, 1 / 3, false, false));
  beat.changed = true;
  beat.month = true;
  if (tell) { tendCities(st, st.player); digest(st, beat); }
}
/** 每月里各有各的日子：各城的营建、增丁，各家的方略。不都等到月底一起报 */
let ring: { of: County[]; days: County[][] } | undefined;
function monthly(st: GameState, day: number, beat: Beat, tell: boolean) {
  const d = day % 30;
  if (ring?.of !== st.counties) { ring = { of: st.counties, days: Array.from({ length: 30 }, () => []) }; for (const c of st.counties) ring.days[Math.floor(hash(c.id + 'month') * 30)].push(c); }
  for (const c of ring.days[d]) if (st.facs[c.owner]?.alive) townTick(st, c, 1 / 3);
  const was = st.facs[st.player].research;
  for (const f of Object.keys(st.facs)) if (st.facs[f].alive && Math.floor(hash(f + 'study') * 30) === d) study(st, f);
  if (!tell) return;
  learned(st, was, beat);
  finished(st, fresh(st), beat);
}
/** 上回报过以后又落成的营建 */
function fresh(st: GameState): Built[] {
  const L = st.built ?? [], b = L.slice(st.told ?? 0);
  st.told = L.length;
  return b;
}
/** 城一多，一处一报就太碎：落成的攒到月底合成一条，升等只报大邑以上 */
const manyCities = (st: GameState) => countiesOf(st, st.player).length > 6;
const workName = (st: GameState, x: Built) => `${county(st, x.county).name}${x.name}${(x.lvl ?? 1) > 1 ? hz(x.lvl!) + '级' : ''}`;
function digest(st: GameState, beat: Beat) {
  const L = (st.built ?? []).slice(st.summed ?? 0);
  st.summed = (st.built ?? []).length;
  if (L.length && manyCities(st)) beat.notes.push({ k: 'built', stop: 0, at: L[0].county, text: L.length === 1 ? `本月${workName(st, L[0])}落成` : `本月落成${hz(L.length)}处：${L.slice(0, 2).map((x) => workName(st, x)).join('、')}${L.length > 2 ? '等' : ''}` });
}
/** 落成的营建报一声：多了什么、城有没有升等 */
function finished(st: GameState, b: Built[], beat: Beat) {
  if (!b.length) return;
  beat.changed = true;
  beat.built = b;
  const many = manyCities(st), g = gainText(b[0].gain);
  if (!many) beat.notes.push({ k: 'built', stop: 0, at: b[0].county, text: b.length === 1 ? `${workName(st, b[0])}落成${g ? '，' + g : ''}` : `${workName(st, b[0])}等${hz(b.length)}处落成` });
  for (const x of b) if (x.tier && (!many || x.tier >= 3)) beat.notes.push({ k: 'tier', stop: 1, at: x.county, text: `${county(st, x.county).name}升为${TIERS[x.tier].name}，产出 +${Math.round((TIERS[x.tier].out) * 100)}%，民心 +${TIERS[x.tier].order}` });
}
/** 方略研究完了，提醒定下一项 */
function learned(st: GameState, was: string | null | undefined, beat: Beat) {
  if (was && !st.facs[st.player].research && st.facs[st.player].techs.includes(was)) beat.notes.push({ k: 'tech', stop: 1, text: `方略「${TECH[was].name}」研究完成，可选择下一项` });
}

/** 过一天（直接改传进来的 st）。有大仗要开军议时先不走，把要问的交回去；问完再叫一次 */
export function tickDay(st: GameState, opts: { aiAll?: boolean; ask?: boolean } = {}): Beat {
  startClock(st);
  const beat: Beat = { notes: [], changed: false, rounds: [] };
  if (st.over) return beat;
  stale(st); // 昨天以来界面上可能下过令，派生数据从头算
  const me = st.player, day = st.day!, aiAll = !!opts.aiAll;
  if (!aiAll && opts.ask !== false && st.asked !== absDay(st)) {
    st.asked = absDay(st);
    const q = councils(st);
    if (q.length) return { ...beat, councils: q };
  }
  think(st, day, aiAll);
  rounds(st, beat, !aiAll);
  // 玩家的远行：到了一程接着走下一程；停下来的每旬再看一次能不能动
  if (!aiAll) {
    const was = new Map(st.armies.filter((a) => a.fac === me && a.dest).map((a) => [a.id, a.halt]));
    const come = st.armies.filter((a) => a.fac === me && a.dest && a.dest === a.loc && !a.leg);
    for (const a of come) { beat.notes.push({ k: 'arrive', stop: 1, at: a.loc, text: `${nameOf(st, a)}抵达${county(st, a.loc).name}` }); beat.changed = true; }
    arriveNotes(st, me);
    if (day % XUN === XUN - 1) for (const a of st.armies) if (a.fac === me && a.halt) a.halt = undefined;
    if (st.armies.some((a) => a.fac === me && a.dest && !a.leg && !a.halt)) {
      nextLegs(st, me);
      for (const a of st.armies) if (a.fac === me && a.halt && was.get(a.id) !== a.halt && was.has(a.id) && !was.get(a.id)) { beat.notes.push({ k: 'halt', stop: 1, at: a.loc, text: `${nameOf(st, a)}停在${county(st, a.loc).name}：${HALT[a.halt]}` }); beat.changed = true; }
    }
  }
  if (!aiAll) {
    const n0 = st.pending.length;
    for (const h of households(st, absDay(st))) { beat.notes.push({ k: 'home', stop: h.big ? 1 : 0, text: h.note ? `${h.text}（${h.note}）` : h.text }); beat.changed = true; }
    for (const e of st.pending.slice(n0)) queue(st, e, 0, true); // 当天就送到案前
  }
  march(st, beat);
  stale(st); // 兵马挪了地方
  world(st, day, beat, aiAll);
  if (day % 30 === 29) { supplyTick(st, 1 / 3); if (day < DAYS - 1) month(st, beat, !aiAll); }
  if (day < DAYS - 1) { st.day = day + 1; return beat; }

  // —— 季末 ——
  stale(st);
  const order = Object.keys(st.facs).filter((f) => st.facs[f].alive);
  if (st.auto && !aiAll) autoBuild(st, me, 60);
  for (const f of order) if (st.facs[f].scheme) runScheme(st, f);
  for (const f of order) if (st.facs[f].woo) wooTick(st, f);
  for (const f of order) if (st.facs[f].summon) summonTick(st, f);
  const fights = st.fights ?? [];
  for (const b of fights) { const w = st.facs[b.d > 0 ? b.att.fac : b.def.fac]; if (w) w.wins += 1; }
  settle(st, fights, { aiAll, monthly: true });
  beat.month = true;
  if (!aiAll) tendCities(st, me);
  st.fights = [];
  st.day = 0;
  for (const n of st.news ?? []) if ((n.d ?? 0) >= absDay(st)) n.d = absDay(st) - 1; // 季末结算时记下的，算在旧季最后一天
  sortOut(st, 24); // 季末结算带出来的事，也分几天送到案前
  for (const a of st.armies) if (a.leg && a.leg.from !== a.loc) a.leg = undefined; // 季末被调走、败退的，不再走原先那条路
  beat.changed = true;
  beat.season = true;
  beat.notes.push({ k: 'season', stop: 1, text: '' });
  return beat;
}
/** 天下自己的日程：营建、生老病死、大势、任务、事件，每天各有几桩 */
const GRAND_DAY = 47;
function world(st: GameState, day: number, beat: Beat, aiAll: boolean) {
  const news = st.news?.at(-1);
  monthly(st, day, beat, !aiAll);
  if (st.tutorial && !st.tutorial.open?.includes('tree')) return; // 教学局：没有生老病死、天下大势，任务只在讲任务的那一课走
  if (!st.tutorial) lifeDay(st);
  if (day === GRAND_DAY && !st.tutorial) { stale(st); grandTick(st); stale(st); }
  const T = treeTick(st, day, aiAll);
  if (T.moved) { beat.changed = true; stale(st); }
  if (!aiAll) sortOut(st, 3);
  if (!st.tutorial && (st.facs[st.player].alive || aiAll)) eventDay(st, aiAll);
  if (aiAll) return;
  for (const name of T.ready) beat.notes.push({ k: 'mission', stop: 1, text: `任务「${name}」的前置已满足，可以推行` });
  const last = st.news?.at(-1);
  if (last && last !== news) { beat.notes.push({ k: 'news', stop: 0, text: last.h }); beat.changed = true; }
}

/** 连走若干天，不停下来问（跑局、测试用） */
export function runDays(st: GameState, n: number, opts: { aiAll?: boolean } = {}) {
  for (let i = 0; i < n && !st.over; i++) tickDay(st, { ...opts, ask: false });
  return st;
}

