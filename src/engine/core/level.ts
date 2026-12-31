// 难度三档。寻常就是原来的样子；从容和艰难只改三件事：手头宽紧（写成一条看得见的加成）、别家多爱来打你、据有多少算赢。
// 不在暗处改骰子：仗怎么算、事怎么来，三档都一样。
import type { FacId, GameState, Level } from './types';
import type { Mods } from '../world/mods';

export const LEVELS: Level[] = ['easy', 'mid', 'hard'];
interface LevelDef {
  name: string;
  /** 一句话说清改了什么 */
  say: string;
  /** 玩家得的加成；别家得的加成（依附于玩家的不算） */
  me: Mods; foe: Mods;
  /** 开局头几季别家不来招惹：原定季数乘上它 */
  calm: number;
  /** 本来要来打你的，有几成会作罢 */
  spare: number;
  /** 别家眼里你有多好打：掂量兵力时乘上它 */
  lure: number;
  /** 据有几成算一统 */
  share: number;
  /** 各家对你的戒心涨得多快；结网防你的，肯不肯先动手（0 是只守不攻）；国中的内忧积得多快 */
  wary: number; net: number; strain: number;
}
export const LEVEL: Record<Level, LevelDef> = {
  easy: { name: '从容', say: '本方粮、钱、兵源 +20%，守城更强，他方较少来犯；戒心与内忧增长较慢，包围网只守不攻；据有天下七成即可获胜', me: { grain: 0.2, coin: 0.2, man: 0.2, def: 0.12, order: 3 }, foe: {}, calm: 3, spare: 0.5, lure: 0.8, share: 0.7, wary: 0.6, net: 0, strain: 0.6 },
  mid: { name: '寻常', say: '各方条件相同；据有天下八成半即可获胜', me: {}, foe: {}, calm: 1, spare: 0, lure: 1, share: 0.85, wary: 1, net: 1, strain: 1 },
  hard: { name: '艰难', say: '他方粮、钱、兵源 +15%，战力更强，且更常乘虚来犯；戒心与内忧增长较快，包围网更易先攻；据有天下九成方可获胜', me: {}, foe: { grain: 0.15, coin: 0.15, man: 0.15, att: 0.08, def: 0.08 }, calm: 0.4, spare: 0, lure: 1.3, share: 0.9, wary: 1.2, net: 1.5, strain: 1.15 },
};
export const levelOf = (st: GameState): LevelDef => LEVEL[st.level ?? 'mid'];

/** 难度给这一家的加成；没有就不列 */
export function levelMods(st: GameState, f: FacId): Mods | null {
  const L = levelOf(st), m = f === st.player ? L.me : st.facs[f]?.overlord === st.player ? {} : L.foe;
  return Object.keys(m).length ? m : null;
}
/** 这一季别来招惹玩家：开局头几季，或者从容档里作罢的那几回。不动骰子，三档的天意仍是同一条 */
export function spared(st: GameState, f: FacId, o: FacId, calm: number): boolean {
  if (o !== st.player) return false;
  const L = levelOf(st);
  if (st.turn - st.t0 < calm * L.calm) return true;
  if (!L.spare) return false;
  let h = st.turn * 31 + (st.seed % 9973);
  for (let i = 0; i < f.length; i++) h = (h * 33 + f.charCodeAt(i)) % 1000003;
  return (h % 100) / 100 < L.spare;
}
export const lure = (st: GameState, o: FacId) => (o === st.player ? levelOf(st).lure : 1);
