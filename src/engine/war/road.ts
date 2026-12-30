// 行军：一段路要走几天、每天走到哪里、两军在路上撞见怎么办。
import { moveArmy } from '../core/armies';
import type { Beat } from '../core/beat';
import { RULES as R } from '../core/rules';
import type { Army, FacId, GameState } from '../core/types';
import { hz } from '../core/units';
import { absDay, atWar, char, cnNum, county, facName, log, manOf, rand, scaleArmy, size } from '../core/util';
import { atGate, canEnter, grave, nameOf, nextStorm, XUN } from '../world/field';
import { armyVisible, visibleSet } from '../world/fog';
import { crossing, P } from '../world/map';
import { mod } from '../world/mods';

/** 大军一天走一舍，三十汉里，约十二公里半；地图上一度纬线四十格、一百一十一公里 */
const STEP = 4.5;
const TERR: Partial<Record<string, number>> = { mountain: 1.45, hills: 1.15, forest: 1.2, marsh: 1.25, desert: 1.2 };
/** 从 from 到相邻的 to 要走几天：看远近、地形、渡不渡水；骑兵为主的快六成 */
export function legDays(st: GameState, a: Army, from: string, to: string): number {
  const A = county(st, from), B = county(st, to);
  const [x1, y1] = P(A.lon, A.lat), [x2, y2] = P(B.lon, B.lat);
  const cr = crossing(from, to);
  let d = Math.hypot(x1 - x2, y1 - y2) / STEP;
  d *= cr === '海' ? 0.7 : TERR[B.terrain] ?? 1;
  if (a.cav > size(a) * 0.7) d /= 1.6;
  d /= Math.max(0.5, 1 + mod(st, st.facs[a.fac], 'speed'));
  d += cr === '海' ? 6 : cr === '河' || cr === '江' ? 2 : cr ? 1 : 0;
  return Math.max(2, Math.round(d));
}
/** 走完一条路要几天（攻城的日子不算在内） */
export function pathDays(st: GameState, a: Army, path: string[]): number {
  let at = a.loc, n = 0;
  for (const id of path) { n += legDays(st, a, at, id); at = id; }
  if (a.leg && path.length && a.leg.to === path[0]) n -= a.leg.p;
  return Math.max(1, Math.round(n));
}
/** 眼下这一段还要走几天；围在城下或没动身是 0 */
export const daysLeft = (a: Army) => (!a.leg ? 0 : a.order.k !== 'hold' && a.order.to === a.leg.to ? Math.max(0, Math.ceil(a.leg.need - a.leg.p)) : Math.ceil(a.leg.p));
/** 正在往回走 */
export const turning = (a: Army) => !!a.leg && (a.order.k === 'hold' || a.order.to !== a.leg.to);


/** 谁带来的兵：主公自己来的说“亲率大军” */
const host = (st: GameState, a: Army) => { const g = char(st, a.gen); return !g ? `${facName(st, a.fac)}一部` : st.facs[a.fac]?.ruler === g.id ? `${g.name}亲率大军` : manOf(st, g, a.fac); };
const lead = (st: GameState, a: Army) => 1 + 0.03 * ((char(st, a.gen)?.lead ?? 8) - 10);
const might = (st: GameState, as: Army[]) => as.reduce((s, a) => s + (size(a) + (a.corps ?? []).reduce((n, x) => n + x.n * 0.5, 0)) * (0.5 + a.morale / 200) * lead(st, a), 0);

/** 走一天路 */
export function march(st: GameState, beat: Beat) {
  const me = st.player, now = absDay(st);
  let vis: Set<string> | null = null;
  const seen = (a: Army) => armyVisible(st, me, a, (vis ??= visibleSet(st, me)));
  const raid = new Map<FacId, Army[]>(); // 今天动身来打我的，一家一条，不一路一报
  for (const a of [...st.armies]) {
    if (a.leg && a.leg.from !== a.loc) { a.leg = undefined; beat.changed = true; } // 人已经不在这条路上（被调走、败退）
    if (!a.leg) {
      if (a.order.k === 'hold') continue;
      const to = a.order.to;
      const how = canEnter(st, a, to);
      if (!how) { a.order = { k: 'hold' }; continue; }
      a.leg = { from: a.loc, to, p: 0, need: legDays(st, a, a.loc, to), t0: now };
      a.order = { k: how, to };
      beat.changed = true;
      if (how === 'attack' && county(st, to).owner === me && a.fac !== me && seen(a)) { a.leg.said = true; raid.set(a.fac, [...(raid.get(a.fac) ?? []), a]); }
    }
    const T = a.leg;
    if (turning(a)) { // 改了主意：原路走回来
      T.p -= 1;
      if (T.p <= 0) { a.leg = undefined; beat.changed = true; }
      continue;
    }
    if (T.p >= T.need) continue; // 已在城下
    T.p = Math.min(T.need, T.p + 1);
    if (T.p < T.need) continue;
    beat.changed = true;
    const how = canEnter(st, a, T.to);
    if (how === 'move') { moveArmy(st, a, T.to); a.leg = undefined; a.order = { k: 'hold' }; continue; }
    if (how !== 'attack') { a.order = { k: 'hold' }; continue; } // 路上换了天：不能进，也不能打，回去
    a.order = { k: 'attack', to: T.to };
    const c = county(st, T.to);
    const first = !st.armies.some((x) => x !== a && x.fac === a.fac && atGate(x) && x.leg!.to === T.to);
    if (c.owner === me && first) { if (grave(st, c) || !T.said) beat.notes.push({ k: 'siege', stop: grave(st, c) ? 2 : 1, at: c.id, text: `${facName(st, a.fac)}兵临${c.name}城下` }); }
    else if (a.fac === me && first) beat.notes.push({ k: 'arrive', stop: 0, at: c.id, text: `${nameOf(st, a)}兵抵${c.name}城下，${cnNum(nextStorm(st, c.id) || XUN)}日后攻城` });
  }
  for (const [f, L] of raid) {
    L.sort((x, y) => x.leg!.need - y.leg!.need);
    const at = [...new Set(L.map((a) => a.leg!.to))], days = cnNum(L[0].leg!.need);
    beat.notes.push({ k: 'foe', stop: 1, at: at[0], text: L.length === 1 ? `${host(st, L[0])}向${county(st, at[0]).name}进兵，约${days}日可至` : `${facName(st, f)}分${hz(L.length)}路来犯：${at.slice(0, 3).map((id) => county(st, id).name).join('、')}${at.length > 3 ? '等地' : ''}，最快${days}日可至` });
  }
  meet(st, beat);
}

/** 两军在同一条路上迎面撞见：打一场遭遇战，输的退回去 */
function meet(st: GameState, beat: Beat) {
  const road = new Map<string, Army[]>();
  for (const a of st.armies) if (a.leg && a.leg.p > 0 && a.order.k === 'attack' && !turning(a)) { const k = a.leg.from + '>' + a.leg.to; road.set(k, [...(road.get(k) ?? []), a]); }
  for (const [k, A] of road) {
    const [x, y] = k.split('>');
    if (x > y) continue;
    const B = road.get(y + '>' + x);
    if (!B) continue;
    const far = (L: Army[]) => Math.max(...L.map((a) => a.leg!.p / a.leg!.need));
    if (far(A) + far(B) < 1) continue;
    const pa = A.filter((a) => B.some((b) => atWar(st, a.fac, b.fac))), pb = B.filter((b) => pa.some((a) => atWar(st, a.fac, b.fac)));
    if (!pa.length || !pb.length) continue;
    const roll = () => (st.mode === 'random' ? 1 + (rand(st) * 2 - 1) * R.variance : 1);
    const ea = might(st, pa) * roll(), eb = might(st, pb) * roll(), d = (ea - eb) / (ea + eb || 1);
    const hurt = (L: Army[], n: number, m: number) => { const all = L.reduce((s, a) => s + size(a), 0) || 1, q = Math.max(0, 1 - n / all); for (const a of L) { scaleArmy(a, q); a.morale = Math.max(0, a.morale - m); } };
    hurt(pa, eb * 0.06, d > 0 ? 3 : 8 - d * 14); hurt(pb, ea * 0.06, d > 0 ? 8 + d * 14 : 3);
    const [win, lose] = d > 0 ? [pa, pb] : [pb, pa];
    for (const a of lose) { a.order = { k: 'hold' }; a.dest = undefined; }
    const big = (L: Army[]) => [...L].sort((p, q) => size(q) - size(p))[0];
    const w = big(win), l = big(lose);
    const text = `${facName(st, w.fac)}与${facName(st, l.fac)}相遇于${county(st, x).name}、${county(st, y).name}之间，${facName(st, l.fac)}败退`;
    beat.changed = true;
    if (w.fac === st.player || l.fac === st.player) { log(st, text); beat.notes.push({ k: 'meet', stop: 1, at: l.loc, text }); }
  }
}
