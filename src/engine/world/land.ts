// 城池易主只走这一道门：改归属，两家的物产、奇观加成重算，派生数据作废。
// County.owner 在类型上是只读的，别处直接写会编译不过。
// 易主之后，占据、编户、民变这几笔旧账一并勾销；编过户的是哪一家（reg）留着，日后失而复得不必重编。
import { dropMods, landMoved } from '../core/memo';
import type { County, FacId, GameState } from '../core/types';

export function setOwner(st: GameState, c: County, to: FacId) {
  const old = c.owner;
  if (old === to) return;
  (c as { owner: FacId }).owner = to;
  if (c.held) c.held = undefined;
  if (c.tame !== undefined) c.tame = undefined;
  if (c.riot !== undefined) c.riot = undefined;
  for (const f of [old, to]) { const F = st.facs[f]; if (F) dropMods(F); }
  landMoved(st);
}
