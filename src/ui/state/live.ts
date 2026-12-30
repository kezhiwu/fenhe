// 活的棋局。钟走的时候，棋局就在原处一天天往前走，界面隔一阵换一个新的外壳（浅拷贝）来重画。
// 一天的账分几帧做；做到一半，谁要下令、要存盘，先叫 settle() 把这一天和手上的存档一口气做完，再动手。
import { dropMods, stale } from '../../engine/core/memo';
import { drain, type Work } from '../../engine/core/steps';
import type { GameState } from '../../engine/core/types';
import { beginDay, type DayWork } from '../../engine/game/clock';
import { report } from '../kit/crash';
import { addStep, wake } from '../kit/frame';

/** 此刻的棋局。f：路上的兵马今天又走了几成；part：这一天过了几成；run：钟是不是在走 */
export const LIVE: { st: GameState | null; f: number; part: number; run: boolean } = { st: null, f: 0, part: 0, run: false };

/** 正在走的这一天；手上正在抄的存档 */
let day: DayWork | null = null, copy: Work | null = null;
/** 自己发出去的外壳。界面传回来的要是不在里头，就是换了一局（读档、回到上季） */
const ours = new WeakSet<GameState>();

export const today = () => day;
/** 开始走一天 */
export function begin(st: GameState): DayWork { return (day = beginDay(st, { oops: (step, e) => slip('day:' + step, e) })); }
/** 走完的这一天收走 */
export function take(): DayWork | null { const d = day; day = null; return d; }

/** 存档分几帧抄；抄完以前棋局不动。钟走着时由钟抄（它每帧有自己的时限），停着时由这里接着抄 */
export function jot(w: Work) {
  if (copy) drain(copy);
  copy = w;
  if (typeof requestAnimationFrame === 'undefined') { drain(w); copy = null; return; }
  if (hooked) { wake(); return; }
  hooked = true;
  addStep(() => {
    if (!copy || LIVE.run) return !!copy;
    const end = performance.now() + 4;
    return !jotting(() => performance.now() > end);
  });
}
let hooked = false;
/** 接着抄，抄完了返回 true */
export function jotting(spent: () => boolean): boolean {
  while (copy) { if (copy.next().done) copy = null; else if (spent()) return false; }
  return true;
}

/** 做到一半的都做完。棋局停在一天的头上，可以下令、可以存盘 */
export function settle() {
  if (copy) { drain(copy); copy = null; }
  day?.go();
}
let owner: object | null = null;
/** 界面拿着一局来：不是眼下这局（开局、读档、回到上季），就换过去，手上的都不要了 */
export function adopt(st: GameState, who: object) {
  owner = who;
  if (LIVE.st && (st === LIVE.st || ours.has(st))) return false;
  put(st);
  return true;
}
/** 离开棋局。后来的一局已经接手了就不动它 */
export const release = (who: object) => { if (owner === who) { owner = null; put(null); } };
function put(st: GameState | null) { if (copy) drain(copy); day = null; copy = null; LIVE.st = st; LIVE.f = LIVE.part = 0; LIVE.run = false; }
/** 换一个外壳，让界面知道棋局变了 */
export function shell(): GameState {
  const ns = { ...LIVE.st! };
  ours.add(ns);
  return (LIVE.st = ns);
}
/** 界面上的各处拿到手的“下令”：给一段改棋局的话，改完画面自己会换 */
export type ActFn = (fn: (s: GameState) => void) => void;
/** 下令：就地改。出了错记一条，棋局照样能走 */
export function order(fn: (s: GameState) => void): GameState {
  settle();
  const st = LIVE.st!;
  try { fn(st); } catch (e) { slip('act', e); }
  for (const F of Object.values(st.facs)) dropMods(F);
  stale(st);
  return shell();
}

let tell: ((where: string) => void) | null = null;
/** 出了能接着玩的小错时叫一声 */
export const onSlip = (f: typeof tell) => { tell = f; };
function slip(where: string, e: unknown) { report(where, e); tell?.(where); }
