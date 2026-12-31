// 照选定的图式把各处算一遍：每处是图例里的哪一格、写什么数。地块、数字、图例、提示都用这一份，不各算各的。
import { landVer } from '../../engine/core/memo';
import type { FacId, GameState } from '../../engine/core/types';
import { atWar } from '../../engine/core/util';
import { useMemo } from 'preact/hooks';
import { eyeOf, type Look, MODES, type Spot } from './modes';
import type { MapMode, Sel } from './parts';

export interface Survey {
  mode: MapMode;
  /** 照谁的眼光；与谁看无关的图式，就是本方 */
  eye: FacId;
  look: Look;
  spots: Map<string, Spot>;
  /** 图例要列的几格：在 look.keys 里的位置 */
  shown: number[];
}
/** 图例的这一格管不管这处地方：有底色的看归哪一格，只有斜纹的看斜纹 */
export const hits = (S: Survey, key: number, s: Spot) => { const K = S.look.keys[key]; return K.bar && !K.c ? s.bar === K.bar : s.k === key; };
/** 这处地方的底色。只看图例里的某一格时，其余的褪成纸色 */
export const fillOf = (S: Survey, s: Spot, only: number | null): string => (only !== null && !hits(S, only, s) ? '#E9E1CD' : s.fill ?? S.look.keys[s.k]?.c ?? '#EFE6D0');
/** 一家的那个数（好感、戒心），图式里没有就是空 */
export const tagOf = (st: GameState, S: Survey, f: FacId) => (S.look.tag ? S.spots.get(st.facs[f]?.capital ?? '')?.num : undefined);

export function survey(st: GameState, mode: MapMode, eye: FacId): Survey {
  const look = MODES[mode].look(st, eye), spots = new Map<string, Spot>();
  for (const c of st.counties) {
    const s = look.of(c), F = st.facs[c.owner];
    if (look.tag && F?.alive && F.capital === c.id) s.num = look.tag(F.id) ?? s.num;
    spots.set(c.id, s);
  }
  const S: Survey = { mode, eye, look, spots, shown: [] }, L = [...spots.values()];
  S.shown = look.keys.map((_, i) => i).filter((i) => look.all || look.keys[i].idle || L.some((s) => hits(S, i, s)));
  return S;
}

/** 势力图上看得出来的变化：城归了谁、各家什么颜色、和谁交战、什么季节。没变就不重算，整层留着 */
const looks = (st: GameState) => `${(st.turn - 1) % 4}|${st.counties.map((c) => (c.held ? `${c.owner}<${c.held.of}` : c.owner)).join()}|${Object.values(st.facs).map((F) => F.color + (F.id !== st.player && atWar(st, st.player, F.id) ? '!' : '')).join()}`;
/** 别的图式画的是民心、人口、存粮，天天在变：钟停着时棋局一动就重算，钟走着时三天一算，城易了主立刻算 */
export function useSurvey(st: GameState, mode: MapMode, sel: Sel, live: boolean): Survey {
  const eye = MODES[mode].view ? eyeOf(st, sel) : st.player;
  return useMemo(() => survey(st, mode, eye), [mode, eye, mode === 'owner' ? looks(st) : live ? `${st.turn}|${Math.floor(st.day / 3)}|${landVer(st)}` : st]);
}
