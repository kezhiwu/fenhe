// 地图各层共用的小件：分段、标签缩放、势力色。
import type { ComponentChildren } from 'preact';
import type { GameState } from '../../engine/core/types';
import { county } from '../../engine/core/util';
import { P } from '../../engine/world/map';
import { f1 } from './geo';

/** 图式：各画什么，见 modes.ts */
export type MapMode =
  | 'owner' | 'hold' | 'liege' | 'zhou' | 'terrain'
  | 'diplo' | 'love' | 'wary' | 'might'
  | 'order' | 'pop' | 'dev' | 'coin' | 'grain' | 'gov' | 'trade'
  | 'fort' | 'levy' | 'supply' | 'sight';
/** jun：选中整个郡，id 是郡治 */
export type Sel = { kind: 'county' | 'jun' | 'army' | 'fac'; id: string } | null;

/** 一组画在同一圈里的东西：left/right 是它在图上的左右边界。镜头按视野把它挪到最近的一圈，看不见就藏起来 */
export function Seg(p: { x0: number; x1: number; children: ComponentChildren; class?: string; events?: boolean }) {
  return <g data-x0={f1(p.x0)} data-x1={f1(p.x1)} class={p.class} pointer-events={p.events ? undefined : 'none'}>{p.children}</g>;
}
/** 标签、棋子：随 --ls 反向缩放，远近看着差不多大 */
export const lbl = (x: number, y: number, k = 1) => `transform:translate(${f1(x)}px,${f1(y)}px) scale(${k === 1 ? 'var(--ls,1)' : `calc(var(--ls,1)*${k})`})`;
export const facColor = (st: GameState, f: string) => (f === 'none' ? '#D8CDB2' : st.facs[f]?.color ?? '#999');
/** 一座城在图上的位置 */
export const at = (st: GameState, id: string) => { const c = county(st, id); return P(c.lon, c.lat); };
/** 交叉的两把刀 */
export const CROSS = 'M4 4l12 12M20 4L8 16';
