// 配乐随局势换：太平、有战事、刚打过仗；终局回到开始界面那一首。
import { useEffect, useRef } from 'preact/hooks';
import type { GameState } from '../../engine/core/types';
import { atWar, countiesOf } from '../../engine/core/util';
import { setMusic } from '../sound/audio';

export function useMood(st: GameState) {
  const fight = useRef(-99); // 上一回交兵是第几季
  useEffect(() => {
    const me = st.player;
    if (st.report?.battles.some((b) => b.att.fac === me || b.def.fac === me) || countiesOf(st, me).some((c) => c.siege && c.siege.p > 0)) fight.current = st.turn;
    const wars = Object.keys(st.facs).some((f) => st.facs[f].alive && atWar(st, me, f));
    setMusic(st.over ? 'menu' : st.turn - fight.current <= 1 ? 'war' : wars ? 'tense' : 'peace');
  }, [st.turn, !!st.over]);
}
