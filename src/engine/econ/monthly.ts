// 一月一回的账：各城的营建、增丁和各家的方略分在三十天里，钱粮逢月底结三分之一。
import type { Beat } from '../core/beat';
import { TECH } from '../core/content';
import { stale } from '../core/memo';
import type { Work } from '../core/steps';
import type { Built, County, GameState } from '../core/types';
import { hz } from '../core/units';
import { countiesOf, county } from '../core/util';
import { hash } from '../world/map';
import { applyEconomy, joinReports, townTick } from './econ';
import { study } from './tech';
import { gainText, tendCities } from './tend';
import { TIERS } from './tier';

/** 月底：钱粮入账、发饷各算一季的三分之一；第三个月随季末一起算 */
export function* monthWork(st: GameState, beat: Beat, tell: boolean): Work {
  stale(st);
  st.books ??= {};
  for (const f of Object.keys(st.facs)) if (st.facs[f].alive) { yield 'money'; st.books[f] = joinReports(st.books[f], applyEconomy(st, f, 1 / 3, false)); }
  beat.changed = true;
  beat.month = true;
  if (tell) { tendCities(st, st.player); digest(st, beat); }
}
/** 每月里各有各的日子：各城的营建、增丁，各家的方略。不都等到月底一起报 */
let ring: { of: County[]; days: County[][] } | undefined;
export function monthly(st: GameState, day: number, beat: Beat, tell: boolean) {
  const d = day % 30;
  if (ring?.of !== st.counties) { ring = { of: st.counties, days: Array.from({ length: 30 }, () => []) }; for (const c of st.counties) ring.days[Math.floor(hash(c.id + 'month') * 30)].push(c); }
  for (const c of ring.days[d]) if (st.facs[c.owner]?.alive) townTick(st, c, 1 / 3);
  const was = st.facs[st.player].research;
  for (const f of Object.keys(st.facs)) if (st.facs[f].alive && Math.floor(hash(f + 'study') * 30) === d) study(st, f);
  if (!tell) return;
  learned(st, was, beat);
  finished(st, fresh(st), beat);
}
/** 上回报过以后又落成的营建 */
function fresh(st: GameState): Built[] {
  const L = st.built ?? [], b = L.slice(st.told ?? 0);
  st.told = L.length;
  return b;
}
/** 城一多，一处一报就太碎：落成的攒到月底合成一条，升等只报大邑以上 */
const manyCities = (st: GameState) => countiesOf(st, st.player).length > 6;
const workName = (st: GameState, x: Built) => `${county(st, x.county).name}${x.name}${(x.lvl ?? 1) > 1 ? hz(x.lvl!) + '级' : ''}`;
function digest(st: GameState, beat: Beat) {
  const L = (st.built ?? []).slice(st.summed ?? 0);
  st.summed = (st.built ?? []).length;
  if (L.length && manyCities(st)) beat.notes.push({ k: 'built', stop: 0, at: L[0].county, text: L.length === 1 ? `本月${workName(st, L[0])}落成` : `本月落成${hz(L.length)}处：${L.slice(0, 2).map((x) => workName(st, x)).join('、')}${L.length > 2 ? '等' : ''}` });
}
/** 落成的营建报一声：多了什么、城有没有升等 */
function finished(st: GameState, b: Built[], beat: Beat) {
  if (!b.length) return;
  beat.changed = true;
  beat.built = b;
  const many = manyCities(st), g = gainText(b[0].gain);
  if (!many) beat.notes.push({ k: 'built', stop: 0, at: b[0].county, text: b.length === 1 ? `${workName(st, b[0])}落成${g ? '，' + g : ''}` : `${workName(st, b[0])}等${hz(b.length)}处落成` });
  for (const x of b) if (x.tier && (!many || x.tier >= 3)) beat.notes.push({ k: 'tier', stop: 1, at: x.county, text: `${county(st, x.county).name}升为${TIERS[x.tier].name}，产出 +${Math.round((TIERS[x.tier].out) * 100)}%，民心 +${TIERS[x.tier].order}` });
}
/** 方略研究完了，提醒定下一项 */
function learned(st: GameState, was: string | null | undefined, beat: Beat) {
  if (was && !st.facs[st.player].research && st.facs[st.player].techs.includes(was)) beat.notes.push({ k: 'tech', stop: 1, text: `方略「${TECH[was].name}」研究完成，可选择下一项` });
}
