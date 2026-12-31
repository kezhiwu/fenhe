// 日历制：日子一天一天走，随时能停。一季九十天、分九旬。
// 一天要办的事按先后写在 DAY 这张单子上，一件一段：界面可以分几帧走完一天，哪一件出了错也只丢那一件。
// 兵马按里程走路（road.ts）；攻城十天一阵，各城有各城的日子（storm.ts）；各家分头在不同的日子拿主意；
// 各城每月有自己的日子算营建、增丁，钱粮逢月底结三分之一（monthly.ts）；事件、生老病死、天下大势各有各的日子；
// 外交、官制在季末了结（season.ts）。
import { isFar } from '../../data/tribes';
import { type Beat, newBeat } from '../core/beat';
import { paused, stale } from '../core/memo';
import { type Oops, type Step, walk, type Work } from '../core/steps';
import type { Army, FacId, GameState, News } from '../core/types';
import { absDay, county, DAYS, enemiesOf } from '../core/util';
import { atGate, canEnter, nameOf, onRoad, XUN } from '../world/field';
import { hash } from '../world/map';
import { monthly, monthWork } from '../econ/monthly';
import { supplyWork } from '../econ/supply';
import { tendCities } from '../econ/tend';
import { lifeDay } from '../people/life';
import { households } from '../people/people_home';
import { summonTick } from '../realm/closing';
import { runScheme } from '../realm/diplo';
import { eraTick } from '../realm/era';
import { grandTick } from '../realm/grand';
import { leagueTick } from '../realm/league';
import { wooTick } from '../realm/woo';
import { arriveNotes, HALT, nextLegs } from '../war/march';
import { march, turning } from '../war/road';
import { rounds } from '../war/storm';
import { councils } from '../war/tactics';
import { treeTick } from '../tree/run';
import { eventWork, queue, sortOut } from '../tales/pace';
import { aiMilitary, aiWork, autoBuild } from '../ai/ai';
import { seasonWork } from './season';

/** 今天：棋局、第几天、要交给界面的东西 */
interface Today { st: GameState; day: number; beat: Beat; aiAll: boolean; oops?: Oops; news?: News }

/** 这一天轮到谁拿主意：每家每季有自己的日子（九十天里都有人在动），用兵则每月想一次 */
function* think({ st, day, aiAll, oops }: Today): Work {
  if (st.tutorial) return; // 教学局里别家按兵不动
  for (const f of Object.keys(st.facs)) {
    if (!st.facs[f].alive || (f === st.player && !aiAll)) continue;
    const d = (day - Math.floor(hash(f + 'cal') * DAYS) + DAYS) % DAYS;
    if (d === 0) yield* whileMarching(st, f, aiWork(st, f, oops));
    else if ((d === 30 || d === 60) && !(isFar(f) && !enemiesOf(st, f).length)) {
      const F = st.facs[f], idle = F.idle ?? 0;
      yield* whileMarching(st, f, walk([{ name: 'military', run: () => aiMilitary(st, f) }], null, oops));
      F.idle = Math.min(F.idle ?? 0, idle); // 一季只算一次“久不动兵”
    }
  }
}
/** 已经上路的兵不中途改主意，走到了再说 */
function* whileMarching(st: GameState, f: FacId, work: Work): Work {
  stale(st);
  const keep = new Map<string, Army['order']>();
  for (const a of st.armies) if (a.fac === f && onRoad(a) && !atGate(a) && !turning(a)) keep.set(a.id, { ...a.order });
  yield* work;
  for (const a of st.armies) { const o = keep.get(a.id); if (o && a.fac === f && o.k !== 'hold' && canEnter(st, a, o.to)) a.order = o; }
}

/** 玩家的远行：到了一程接着走下一程；停下来的每旬再看一次能不能动 */
function errands({ st, day, beat, aiAll }: Today) {
  if (aiAll) return;
  const me = st.player;
  const was = new Map(st.armies.filter((a) => a.fac === me && a.dest).map((a) => [a.id, a.halt]));
  const come = st.armies.filter((a) => a.fac === me && a.dest && a.dest === a.loc && !a.leg);
  for (const a of come) { beat.notes.push({ k: 'arrive', stop: 1, at: a.loc, text: `${nameOf(st, a)}抵达${county(st, a.loc).name}` }); beat.changed = true; }
  arriveNotes(st, me);
  if (day % XUN === XUN - 1) for (const a of st.armies) if (a.fac === me && a.halt) a.halt = undefined;
  if (!st.armies.some((a) => a.fac === me && a.dest && !a.leg && !a.halt)) return;
  nextLegs(st, me);
  for (const a of st.armies) if (a.fac === me && a.halt && was.get(a.id) !== a.halt && was.has(a.id) && !was.get(a.id)) { beat.notes.push({ k: 'halt', stop: 1, at: a.loc, text: `${nameOf(st, a)}停在${county(st, a.loc).name}：${HALT[a.halt]}` }); beat.changed = true; }
}
/** 家里和帐下的事：当天就送到案前 */
function hearth({ st, beat, aiAll }: Today) {
  if (aiAll) return;
  const n0 = st.pending.length;
  for (const h of households(st, absDay(st))) { beat.notes.push({ k: 'home', stop: h.big ? 1 : 0, text: h.note ? `${h.text}（${h.note}）` : h.text }); beat.changed = true; }
  for (const e of st.pending.slice(n0)) queue(st, e, 0, true);
}
/** 教学局里没有生老病死、天下大势；任务只在讲任务的那一课走 */
const lively = (st: GameState) => !st.tutorial;
/** 天下大势、包围网、大变局在一季里的哪一天算 */
const GRAND_DAY = 47, NET_DAY = 17, ERA_DAY = 68;
function trends({ st, day }: Today) {
  if (!lively(st)) return;
  lifeDay(st);
  if (day === GRAND_DAY) { stale(st); grandTick(st); stale(st); }
  if (day === NET_DAY) { stale(st); leagueTick(st); stale(st); }
  if (day === ERA_DAY) { stale(st); eraTick(st); stale(st); }
}
function missions({ st, day, beat, aiAll }: Today) {
  if (st.tutorial && !st.tutorial.open?.includes('tree')) return;
  const T = treeTick(st, day, aiAll);
  if (T.moved) { beat.changed = true; stale(st); }
  if (aiAll) return;
  sortOut(st, 3);
  for (const name of T.ready) beat.notes.push({ k: 'mission', stop: 1, text: `任务「${name}」的前置已满足，可以推行` });
}
function* events({ st, beat, aiAll, news }: Today): Work {
  if (lively(st) && (st.facs[st.player].alive || aiAll)) yield* eventWork(st, aiAll);
  const last = st.news?.at(-1);
  if (!aiAll && last && last !== news) { beat.notes.push({ k: 'news', stop: 0, text: last.h }); beat.changed = true; }
}
/** 粮道、钱粮逢月底；第三个月的钱粮随季末一起算 */
function* monthEnd({ st, day, beat, aiAll }: Today): Work {
  if (day % 30 !== 29) return;
  yield* supplyWork(st, 1 / 3);
  if (day < DAYS - 1) yield* monthWork(st, beat, !aiAll);
}
/** 季末：计策、招抚、招降见分晓，结总账，翻到下一季 */
function* seasonEnd({ st, day, beat, aiAll, oops }: Today): Work {
  if (day < DAYS - 1) { st.day = day + 1; return; }
  const me = st.player;
  stale(st);
  const order = Object.keys(st.facs).filter((f) => st.facs[f].alive);
  if (st.auto && !aiAll) autoBuild(st, me, 60);
  for (const f of order) if (st.facs[f].scheme) runScheme(st, f);
  for (const f of order) if (st.facs[f].woo) wooTick(st, f);
  for (const f of order) if (st.facs[f].summon) summonTick(st, f);
  const fights = st.fights ?? [];
  for (const b of fights) { const w = st.facs[b.d > 0 ? b.att.fac : b.def.fac]; if (w) w.wins += 1; }
  yield* seasonWork(st, fights, aiAll, oops);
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
}

/** 一天要办的事，按先后：各家拿主意、攻城、玩家的远行、家里和帐下、行军、营建增丁、生老病死与大势、任务、事件、月底、季末 */
const DAY: Step<Today>[] = [
  { name: 'think', run: think },
  { name: 'storm', run: ({ st, beat, aiAll }) => rounds(st, beat, !aiAll) },
  { name: 'errands', run: errands },
  { name: 'hearth', run: hearth },
  { name: 'march', run: ({ st, beat }) => { march(st, beat); stale(st); } },
  { name: 'towns', run: (t) => { t.news = t.st.news?.at(-1); monthly(t.st, t.day, t.beat, !t.aiAll); } },
  { name: 'trends', run: trends },
  { name: 'missions', run: missions },
  { name: 'events', run: events },
  { name: 'month', run: monthEnd },
  { name: 'season', run: seasonEnd },
];

/** 正在走的一天 */
export interface DayWork {
  st: GameState; beat: Beat;
  /** 行军这一段做完没有：做完了，兵马的位置就是明天的了 */
  marched: boolean;
  /** 往下做，spent() 说时候到了就停；做完了返回 true。each：每段开头报一声（量时间用） */
  go(spent?: () => boolean, each?: (name: string) => void): boolean;
}
interface DayOpts { aiAll?: boolean; ask?: boolean; oops?: Oops }
/** 开始走一天（直接改传进来的 st），一段一段地走。有大仗要开军议时先不走，把要问的交回去；问完再叫一次 */
export function beginDay(st: GameState, opts: DayOpts = {}): DayWork {
  const beat = newBeat(), aiAll = !!opts.aiAll, w: DayWork = { st, beat, marched: false, go: () => true };
  if (st.over) return w;
  stale(st); // 昨天以来界面上可能下过令，派生数据从头算
  if (!aiAll && opts.ask !== false && st.asked !== absDay(st)) {
    st.asked = absDay(st);
    const q = councils(st);
    if (q.length) { beat.councils = q; return w; }
  }
  const work = walk(DAY, { st, day: st.day, beat, aiAll, oops: opts.oops }, opts.oops);
  w.go = (spent, each) => {
    paused(false);
    for (;;) {
      const x = work.next();
      if (x.done) return true;
      each?.(x.value);
      if (x.value === 'towns') w.marched = true; // 营建排在行军后头
      if (spent?.()) { paused(true); return false; }
    }
  };
  return w;
}
/** 过一天，一口气走完 */
export function tickDay(st: GameState, opts: DayOpts = {}): Beat {
  const w = beginDay(st, opts);
  w.go();
  return w.beat;
}

/** 连走若干天，不停下来问（跑局、测试用） */
export function runDays(st: GameState, n: number, opts: { aiAll?: boolean } = {}) {
  for (let i = 0; i < n && !st.over; i++) tickDay(st, { ...opts, ask: false });
  return st;
}
