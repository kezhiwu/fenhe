// 派生数据的缓存：粮道、各家郡数、市价、驿路……都从这里取，免得各处各写一套、各有各的过期法。
// 日历制下棋局是就地改的，一季之内城池易主、开战结盟都可能发生，不能只拿“第几季”当钥匙。
// 规矩：地盘一变（setOwner）、每走一步（clock.ts、game.ts 的各阶段）就叫一声 stale，旧账全部作废。
// 钥匙挂在 st.counties 这个数组上：界面每次刷新都浅拷贝一份 st，数组还是同一个，缓存不白丢；
// 下令时深拷贝（mutate）、读档时重建，数组换了，缓存自然是新的。
import type { County, Faction, GameState } from './types';
import type { Mods } from './mods';

const VER = new WeakMap<County[], number>();
export const version = (st: GameState) => VER.get(st.counties) ?? 0;
/** 局面变了：先前算好的派生数据都不作数 */
export const stale = (st: GameState) => { VER.set(st.counties, version(st) + 1); };

/** 整局算一次的东西：memo(st => …) 返回同名的取用函数 */
export function memo<T>(make: (st: GameState) => T): (st: GameState) => T {
  const kept = new WeakMap<County[], { v: number; x: T }>();
  return (st) => {
    const v = version(st), hit = kept.get(st.counties);
    if (hit && hit.v === v) return hit.x;
    const x = make(st);
    kept.set(st.counties, { v, x });
    return x;
  };
}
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
