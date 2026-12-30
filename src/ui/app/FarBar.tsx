// 远行：点了一处远地，问一声怎么去，再出发。
import { armiesOf } from '../../engine/core/armies';
import type { Army, GameState } from '../../engine/core/types';
import { hz } from '../../engine/core/units';
import { char, county } from '../../engine/core/util';
import { onRoad } from '../../engine/world/field';
import { setDest, toStorm } from '../../engine/war/march';
import { pathDays } from '../../engine/war/road';
import { I } from '../kit/icons';
import { tip } from '../kit/tip';
import { sfx } from '../sound/audio';
import { ActFn } from '../state/live';
import type { DeskCtl } from './desk';

/** path：从军团所在走到 to 的一路（不含起点） */
export function FarBar({ st, army, to, path, act, desk, left, right }: { st: GameState; army: Army; to: string; path: string[]; act: ActFn; desk: DeskCtl; left: number; right: number }) {
  const storm = toStorm(st, st.player, path), days = hz(pathDays(st, army, path));
  const mates = onRoad(army) ? [] : armiesOf(st, st.player).filter((a) => a.loc === army.loc && a.id !== army.id && !onRoad(a));
  const names = (L: string[]) => L.map((id) => county(st, id).name).join('、');
  const go = (ids: string[]) => { act((s) => { for (const id of ids) setDest(s, id, to); }); sfx('march'); desk.set({ far: null }); };
  return (
    <div class="farbar" style={{ left: `${left}px`, right: `${right}px` }}>
      <div class="farbar-in">
        <I n="flag" s={13} /><span><b>{char(st, army.gen)?.name ?? '此军'}往{county(st, to).name}</b>{storm.length > 3 ? `，约${days}日，须破${names(storm.slice(0, 3))}等${hz(storm.length)}城` : storm.length ? `，约${days}日，须破${names(storm)}` : `，约${days}日，沿途均为本方或盟友地界`}</span>
        <button class="mini on" data-sfx="none" onClick={() => go([army.id])}>出发</button>
        {mates.length > 0 && <button class="mini" data-sfx="none" onClick={() => go([army.id, ...mates.map((a) => a.id)])} {...tip({ h: '同城各军同往', b: `与同驻的${hz(mates.length)}军一并出发。` })}>同城各军同往</button>}
        <button class="mini ghost" onClick={() => desk.pick({ kind: 'county', id: to })}>看此地</button>
        <button class="mini ghost" onClick={() => desk.set({ far: null })} aria-label="作罢"><I n="close" s={10} /></button>
      </div>
    </div>
  );
}
