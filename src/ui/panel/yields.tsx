// 一块地、一座城、一郡出什么：几样产出排成一行。
import { dqm, qm, type Qty } from '../../engine/core/units';
import { Y } from '../kit/common';
import { RES_COLOR, YIELD_ICON } from '../kit/icons';

export const YQ: Record<string, Qty> = { F: 'grain', P: 'prod', C: 'coin', S: 'sci', iron: 'iron', horse: 'horse', man: 'manpower' };

export const YG: Record<string, string> = { F: 'grain', P: 'prod', C: 'coin', S: 'sci', iron: 'iron', horse: 'horse', man: 'manpower' };

export function YieldList({ y, sign }: { y: Record<string, number>; sign?: boolean }) {
  return <span class="ylist">{['F', 'P', 'C', 'S', 'iron', 'horse', 'man'].map((k) => [k, sign ? dqm(YQ[k], y[k] ?? 0) : qm(YQ[k], y[k] ?? 0)] as const).filter(([, v]) => v !== '±0' && v !== '0').map(([k, v]) => <Y key={k} n={YIELD_ICON[k]} v={v} c={RES_COLOR[k]} t={YG[k]} />)}</span>;
}
