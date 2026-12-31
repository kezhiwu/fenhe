// 出兵的名目与战争目标。师出有名，不耗大义；名目定下打到哪一步算得手：取某一郡、取其治所、胜其军。
// 目标在手，每季攒战争分；久攻不下，分归守方。议和时索取目标之地，要价也低。查名目用 causes，电脑挑目标用 bestCause。
import { isFar } from '../../data/tribes';
import { SCORE } from '../core/rules';
import type { Aim, County, FacId, GameState, Rel } from '../core/types';
import { allied, alliesOf, atWar, claimed, countiesOf, county, rel, scoreParts, worth } from '../core/util';
import { isTribe, raidedLately } from '../world/facts';
import { enticer, turned } from '../world/liege';
import { neighbors } from '../world/map';
import { isRival } from '../world/rival';
import { nettedBy } from '../world/wary';

export type Cause = Pick<Aim, 'cb' | 'k' | 'at' | 'ids'>;

/** 把几处地方按郡分开 */
function byJun(cs: County[]): [string, string[]][] {
  const m = new Map<string, string[]>();
  for (const c of cs) { const L = m.get(c.jun); if (L) L.push(c.id); else m.set(c.jun, [c.id]); }
  return [...m];
}
/** 取对方治所那一郡 */
const seatOf = (st: GameState, b: FacId, cb?: string): Cause => { const at = st.facs[b].capital, jun = county(st, at)?.jun; return { cb, k: 'cap', at, ids: countiesOf(st, b).filter((c) => c.jun === jun).map((c) => c.id) }; };
const next = (st: GameState, a: FacId, ids: string[]) => ids.some((id) => neighbors(id).some((n) => county(st, n).owner === a));
/** a 对 b 有哪些名目，各自要打到哪一步；要紧的在前 */
export function causes(st: GameState, a: FacId, b: FacId): Cause[] {
  const A = st.facs[a], B = st.facs[b], out: Cause[] = [], L = countiesOf(st, b);
  if (!A || !B) return out;
  const cap = (cb: string) => out.push(seatOf(st, b, cb));
  const land = (cb: string, cs: County[]) => { for (const [at, ids] of byJun(cs)) out.push({ cb, k: 'jun', at, ids }); };
  if (A.revenge === b) cap('复仇');
  if (nettedBy(st, a, b)) cap('诸侯共讨');
  if (turned(st, a, b)) cap('讨其背叛');
  land('收复故地', L.filter((c) => c.core === a));
  if (alliesOf(st, a).some((x) => atWar(st, x, b))) out.push({ cb: '援助盟友', k: 'win', ids: [] });
  land('宣称其地', L.filter((c) => claimed(st, a, c.jun)));
  if (isRival(st, a, b)) out.push({ cb: '折其威势', k: 'win', ids: [] });
  if (enticer(st, a, b)) out.push({ cb: '诱其藩属', k: 'win', ids: [] });
  if (st.flags.emperor === a) cap('奉天子以讨不臣');
  if (st.flags[`casus_${a}`]) cap(String(st.flags[`casus_${a}`]));
  if (B.rank === 3 && !isFar(b) && st.flags.emperor && st.flags.emperor !== 'gone' && st.flags.emperor !== b) cap('讨伐僭逆');
  if (isTribe(b) && raidedLately(st, b, a)) out.push({ cb: '惩其犯边', k: 'win', ids: [] });
  if ((B.legit ?? 50) < 25 && !isTribe(b)) cap('讨伐逆贼');
  return out;
}
/** 宣战理由：有就不耗大义 */
export const casusBelli = (st: GameState, a: FacId, b: FacId): string | null => causes(st, a, b)[0]?.cb ?? null;
/** 师出无名：只能指着接壤的某一郡去打 */
export const bareCauses = (st: GameState, a: FacId, b: FacId): Cause[] => byJun(countiesOf(st, b)).filter(([, ids]) => next(st, a, ids)).map(([at, ids]) => ({ k: 'jun', at, ids }));
/** 几个目标里最值得打的：接壤的、地方大的；没有就取头一个名目 */
export function bestCause(st: GameState, a: FacId, b: FacId): Cause | undefined {
  const all = causes(st, a, b), v = (x: Cause) => x.ids.reduce((s, id) => s + worth(county(st, id)), 0) + (x.ids.some((id) => county(st, id).kind === 'seat') ? 2 : 0);
  const land = (all.length ? all.filter((x) => x.k === 'jun' && next(st, a, x.ids)) : bareCauses(st, a, b)).sort((x, y) => v(y) - v(x));
  return land[0] ?? all[0];
}

/** 剧本开局就在打的仗：先动手的一方也有目标。写明名目的取对方治所，其余照它有的名目来 */
export function openAim(st: GameState, a: FacId, b: FacId, cb?: string) {
  const r = rel(st, a, b);
  if (r.war && !st.facs[a].rebel && !st.facs[b].rebel) r.aim = { ...(cb ? seatOf(st, b, cb) : causes(st, a, b)[0] ?? bestCause(st, a, b) ?? { k: 'win', ids: [] }), by: a, p: 0 };
}

/** 目标办到了几成，零到一。要地的看占了多少，要胜其军的看战功 */
export function aimDone(st: GameState, A: Aim, foe: FacId): number {
  if (A.k === 'win') return Math.max(0, Math.min(1, scoreParts(st, A.by, foe).win / SCORE.aimWin));
  let got = 0, all = 0;
  for (const id of A.ids) { const c = county(st, id), w = worth(c); all += w; if (allied(st, A.by, c.owner)) got += w; }
  return all > 0 ? got / all : 0;
}
/** 得手了没有：要地的，过了六成就算 */
export const aimMet = (st: GameState, A: Aim, foe: FacId) => aimDone(st, A, foe) >= (A.k === 'win' ? 1 : SCORE.aimPart);
/** 要打到哪一步 */
export const aimText = (st: GameState, x: Cause) => (x.k === 'win' ? '击败其军' : x.k === 'cap' ? `攻取${county(st, x.at!).name}` : `据有${county(st, x.ids[0]).junName}`);
/** 每季：目标在手的添几分；开战一年还不得手，守方添几分 */
export function aimTick(st: GameState, r: Rel, foe: FacId) {
  const A = r.aim!;
  if (aimMet(st, A, foe)) A.p = Math.min(SCORE.aimCap, A.p + SCORE.aim);
  else if (st.turn - (r.since ?? st.turn) >= SCORE.aimWait) A.p = Math.max(-SCORE.aimCap, A.p - SCORE.aimBack);
}
