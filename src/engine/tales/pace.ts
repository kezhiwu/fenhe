// 事件的节奏（日历制）。
// 有来由的事——史实、前因后果、战和、家事：条件到了就来；每件在一季里有自己的日子，不都挤在季初。
// 寻常事——没有日子，也没有来由：攒够了份才来一件，从开局匀到终局；久没见过的先来。
// 送到案前的，彼此总隔开几天。
import { stale } from '../core/memo';
import type { Work } from '../core/steps';
import type { GameEvent, GameState, Pace } from '../core/types';
import { absDay, DAYS, ifLucky, rand } from '../core/util';
import type { EventDef } from '../world/evkit';
import { hash } from '../world/map';
import { DEFS, fire, whose } from './events';

/** 一年大约几件；两件之间至少隔几天；寻常事前后留得更空些；同一件寻常事隔几季才再来 */
const RATE = 7, GAP = 8, AIR = 15, REST = 20;
/** 只来一回的事，十件里占一件，免得头几年就讲完 */
const ONCE = 0.1;

/** 寻常事。汉地的写在这里；海外的由 abroad/tales.ts 自己标明（EventDef.idle） */
const IDLE = new Set(('locust harvest scholar buhe qingfeng tuogu bing qiuxue gongshi qiuqin yi_qing yi_meng yi_wei yi_li fm_mi yq_yuan yq_zi yq_bao zs_shi zs_lian zs_zheng zs_cheng zs_qiang tz_zheng '
  + 'hm_jin hm_xiong hm_qin hm_si hm_du hm_qiu rq_gong rq_jiu rq_shu rq_gao rq_huan rq_bing rq_zhi tr_beg tr_shi gd_bian gd_quan gd_fuguo gd_yimin '
  + 'lt_dayi lt_shuihuan lt_rishi lt_quanchen lt_bianjiang lt_qihai lt_tongren lt_tushan lt_ximin lt_tunhuai lt_yinhu lt_fenglu lt_yanbing lt_fuhua lt_xiaoshi lt_zongshi lt_zhuwang lt_zhongzheng lt_peixiang lt_shiguan lt_youlie lt_yimin lt_xirong lt_yanglu lt_anle lt_faguo lt_majun lt_xiangrui lt_zhulin '
  + 'fx_wonv fx_yizhou fx_xianglin fx_qinlun fx_kangtai fx_hanxue fx_wusun fx_zhifu fx_huseng fx_huanren fx_laichao sm_zhao sy_yin sy_kun gl_wandu fy_hun dz_xi qz_meng xy_shang xy_zhang').split(' '));
export const idle = (d: EventDef) => !!d.idle || IDLE.has(d.id);
const idles = DEFS.filter(idle);
/** 过了这阵就没有了的事，赶上了先讲；添堵、折寿的少来些 */
const LEAN: Record<string, number> = { yi_wei: 4, yi_qing: 3, fm_mi: 3, rq_gong: 3, rq_jiu: 4, hm_qin: 3, yq_bao: 3, tuogu: 2, zs_cheng: 3, zs_qiang: 3, yi_li: 2, yi_meng: 2, zs_shi: 2, lt_quanchen: 2, bing: 0.4, locust: 0.7, harvest: 0.7, gd_quan: 0.5, gd_bian: 0.7 };
/** 日子写在史书上的事：除夕夜、三月二十八日，不能早也不能晚 */
const LATE = new Set(['ab_daqin_anye', 'ab_daqin_wudi']);

export const paceOf = (st: GameState): Pace => (st.pace ??= { last: -99, due: 0.4, seen: {}, turn: st.turn, tried: [], skip: st.turn });

/** 排进日子里：从 wait 天以后起，找头一个前后都空着的日子。soon 是等不得的事，挤一挤也行 */
export function queue(st: GameState, ev: GameEvent, wait = 0, soon = !!ev.soon) {
  const P = paceOf(st), gap = soon ? 2 : GAP, busy = st.pending.flatMap((e) => (e !== ev && e.at !== undefined ? [e.at] : []));
  let at = absDay(st) + (soon ? 0 : wait);
  while (at - P.last < gap || busy.some((x) => Math.abs(x - at) < gap)) at += 1;
  ev.at = at;
  if (!st.pending.includes(ev)) st.pending.push(ev);
  P.due = Math.max(-1, P.due - 1);
  if (ev.def !== 'notice') P.seen[ev.def] = st.turn;
}
/** 别处送来的事（季末的结算、家里、帐下）还没有日子：排开，最远的排在 span 天以后 */
export function sortOut(st: GameState, span: number) {
  for (const e of [...st.pending]) if (e.at === undefined) queue(st, e, Math.floor(hash(e.id + st.turn) * span));
}

/** 开局：头几件事也分日子送到，头一件当天就看 */
export function startDay(st: GameState) {
  st.day = 0;
  st.fights = [];
  paceOf(st);
  st.pending.forEach((e, i) => (i ? queue(st, e, 12 + Math.floor(hash(e.id + st.seed) * 70)) : (e.at = absDay(st))));
}

/** 这一季哪天该问哪几件事：各有各的头一天，那天没有就每旬再问一回 */
let table: { turn: number; days: EventDef[][] } = { turn: -1, days: [] };
function timetable(turn: number) {
  if (table.turn === turn) return table.days;
  const days: EventDef[][] = Array.from({ length: DAYS }, () => []);
  for (const d of DEFS) for (let i = LATE.has(d.id) ? DAYS - 2 : Math.floor(hash(d.id + turn) * DAYS); i < DAYS; i += 10) days[i].push(d);
  table = { turn, days };
  return days;
}

/** 每天问一遍：今天有什么事 */
export function* eventWork(st: GameState, aiAll = false): Work {
  const P = paceOf(st), now = absDay(st);
  if (P.turn !== st.turn) { P.turn = st.turn; P.tried = []; }
  if (P.skip !== st.turn) for (const d of timetable(st.turn)[st.day]) {
    if (P.tried.includes(d.id)) continue;
    const dice = st.rngState, who = whose(st, d, aiAll);
    if (who && !(who[0] === st.player && idle(d)) && d.when(st, who[0])) {
      P.tried.push(d.id); // 一季至多一回
      for (const ev of fire(st, d, who, aiAll)) { queue(st, ev); if (LATE.has(d.id)) ev.at = now; }
      stale(st);
    } else if (st.rngState !== dice) P.tried.push(d.id); // 掷过骰子的，一季只掷一回
  }
  // 寻常事
  P.due = Math.min(1.5, P.due + RATE / (DAYS * 4));
  if (P.due < 0.8 + 0.4 * hash('due' + P.last) || now - P.last < AIR || now % 2 || st.pending.some((e) => (e.at ?? now) - now < AIR)) return;
  const d = yield* choose(st);
  if (!d) { P.due -= 0.15; return; } // 眼下没有可讲的，过些天再看
  for (const ev of fire(st, d, [st.player], aiAll)) queue(st, ev);
  if (aiAll) { P.due -= 1; P.last = now; P.seen[d.id] = st.turn; }
  stale(st);
}
/** 挑一件寻常事：赶得上的里头，久没见过的先来 */
function* choose(st: GameState): Generator<string, EventDef | null> {
  const me = st.player, P = paceOf(st);
  const ok: EventDef[] = [];
  for (let i = 0; i < idles.length; i += 20) { // 一回看二十件
    yield 'events';
    ifLucky(() => { for (const d of idles.slice(i, i + 20)) if (!(d.repeat && st.turn - (P.seen[d.id] ?? -999) < REST) && whose(st, d)?.[0] === me && d.when(st, me)) ok.push(d); });
  }
  const once = ok.filter((d) => !d.repeat), more = ok.filter((d) => d.repeat);
  const L = once.length && (!more.length || rand(st) < ONCE) ? once : more;
  if (!L.length) return null;
  const w = L.map((d) => (LEAN[d.id] ?? 1) * Math.min(1, (st.turn - (P.seen[d.id] ?? -999)) / 60) ** 1.5);
  let r = rand(st) * w.reduce((a, b) => a + b, 0);
  return L.find((_, i) => (r -= w[i]) < 0) ?? L[L.length - 1];
}

/** 眼下该拿主意的事 */
export const dueEvents = (st: GameState) => { const now = absDay(st); return st.pending.filter((e) => (e.at ?? 0) <= now); };
export const dueEvent = (st: GameState): GameEvent | undefined => { const now = absDay(st); return st.pending.find((e) => (e.at ?? 0) <= now); };
