// 城池易主只走这一道门：改归属，两家的物产、奇观加成重算，派生数据作废。
// County.owner 在类型上是只读的，别处直接写会编译不过。
import { stale } from './memo';
import { dropMods } from './mods';
import type { County, FacId, GameState } from './types';

export function setOwner(st: GameState, c: County, to: FacId) {
  const old = c.owner;
  if (old === to) return;
  (c as { owner: FacId }).owner = to;
  for (const f of [old, to]) { const F = st.facs[f]; if (F) dropMods(F); }
  stale(st);
}
