// 写事件时共用的几样小手法：按进项算的花费、添减大义名望、隔几季再来、报一声结果
import type { FacId, GameEvent, GameState } from '../core/types';
import { char, countiesOf, rel, yearOf } from '../core/util';
import { isTribe } from '../world/facts';
import type { EventDef } from '../world/evkit';
import { realmy } from '../world/spheres';

/** 一张事件卡：标题、正文、选项 */
export type Card = ReturnType<EventDef['make']>;

export const yr = (st: GameState) => yearOf(st.turn);
/** 按本季进项算的一笔钱、一笔粮：府库再满也有分量 */
export const M = (st: GameState, f: FacId, k: number) => Math.max(20, Math.round((k * (st.facs[f].income?.coin ?? 60)) / 10) * 10);
export const GR = (st: GameState, f: FacId, k: number) => Math.max(20, Math.round((k * Math.max(st.facs[f].income?.grain ?? 60, countiesOf(st, f).length * 20)) / 10) * 10); // 粮多半吃在军中，结余少，按城数保个底
export const legit = (st: GameState, f: FacId, v: number) => { const F = st.facs[f]; F.legit = Math.max(0, Math.min(100, F.legit + v)); };
export const fame = (st: GameState, f: FacId, v: number) => { const F = st.facs[f]; F.prestige = Math.max(0, F.prestige + v); };
/** 部下人人添减几分忠诚（主公自己不算） */
export const loyal = (st: GameState, f: FacId, v: number) => { for (const c of st.chars) if (c.fac === f && c.status === 'active' && c.id !== st.facs[f].ruler) c.loyalty = Math.max(0, Math.min(100, c.loyalty + v)); };
export const like = (st: GameState, a: FacId, b: FacId, v: number) => { const r = rel(st, a, b); r.opinion = Math.max(-100, Math.min(100, r.opinion + v)); };
/** 这件事隔了 n 季没有 */
export const cd = (st: GameState, id: string, n: number) => st.turn - Number(st.flags[`${id}_t`] ?? -999) >= n;
export const mark = (st: GameState, id: string) => { st.flags[`${id}_t`] = st.turn; };
export const notice = (st: GameState, title: string, body: string, portrait?: string, effects: string[] = [], label = '确认') => { st.pending.push({ id: 'n' + st.nextId++, def: 'notice', title, body, portrait, options: [{ id: 'ok', label, effects }] } as GameEvent); };
/** 自己做主的一家 */
export const free = (st: GameState, f: FacId) => !st.facs[f].overlord && !st.facs[f].guest && !st.facs[f].rebel && !st.facs[f].court && (!isTribe(f) || realmy(f));
export const cities = (st: GameState, f: FacId) => countiesOf(st, f).length;
export const rulerOf = (st: GameState, f: FacId) => char(st, st.facs[f]?.ruler);
