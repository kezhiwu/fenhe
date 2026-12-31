// 派生数据的缓存：粮道、各家郡数、市价、驿路……都从这里取，免得各处各写一套、各有各的过期法。
// 日历制下棋局是就地改的，一季之内城池易主、开战结盟都可能发生，不能只拿“第几季”当钥匙。
// 两本账：memo 随局面走，每走一步（clock.ts、season.ts 的各阶段）叫一声 stale 就作废；
//         memoLand 只看地盘，城池易主（land.ts 的 setOwner）才作废，隔几天用都不必重算。
// 钥匙挂在 st.counties 这个数组上：界面每次刷新都浅拷贝一份 st，数组还是同一个，缓存不白丢；
// 读档、另起一局时数组换了，缓存自然是新的。
import type { County, Faction, GameState } from './types';
import type { Mods } from '../world/mods';

interface Ver { all: number; land: number }
const VER = new WeakMap<County[], Ver>();
const version = (st: GameState): Ver => { let v = VER.get(st.counties); if (!v) VER.set(st.counties, (v = { all: 0, land: 0 })); return v; };
/** 局面变了：随局面走的派生数据都不作数 */
export const stale = (st: GameState) => { version(st).all++; };
/** 城池易主：两本账都不作数 */
export const landMoved = (st: GameState) => { const v = version(st); v.all++; v.land++; };
/** 城池易过几回主：画图的拿它看疆界变没变 */
export const landVer = (st: GameState) => version(st).land;

/** 一天的账做到一半停下来画画面时，界面来查的数另记一本，不和规则那本混；0 是没停，每停一回换一个号 */
let pause = 0, pauses = 0;
export const paused = (on: boolean) => { pause = on ? ++pauses : 0; };

function kept<T>(book: keyof Ver, make: (st: GameState) => T): (st: GameState) => T {
  const mine = new WeakMap<County[], { v: number; x: T }>(), guest: typeof mine = new WeakMap();
  return (st) => {
    const hits = pause ? guest : mine, v = pause || version(st)[book], hit = hits.get(st.counties);
    if (hit && hit.v === v) return hit.x;
    const x = make(st);
    hits.set(st.counties, { v, x });
    return x;
  };
}
/** 整局算一次的东西：memo(st => …) 返回同名的取用函数 */
export const memo = <T>(make: (st: GameState) => T) => kept('all', make);
/** 只跟“哪座城归谁”有关的东西 */
export const memoLand = <T>(make: (st: GameState) => T) => kept('land', make);
/** 按钥匙分开记的东西（某一家、某两地） */
export function memoBy<T>(make: (st: GameState, key: string) => T): (st: GameState, key: string) => T {
  const map = memo(() => new Map<string, T>());
  return (st, key) => {
    const m = map(st);
    let x = m.get(key);
    if (x === undefined && !m.has(key)) m.set(key, (x = make(st, key)));
    return x as T;
  };
}

/** 各家的加成总账（mods.ts 算，季、方略、理念、增益一变自动重算） */
export const modCache = new WeakMap<Faction, { key: number; m: Mods }>();
/** 集团好感、影响力、政令、官职变了：丢掉这一家的加成缓存 */
export const dropMods = (F: Faction) => { modCache.delete(F); };
