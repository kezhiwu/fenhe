// 精兵：有名有姓的那几支。编在军中，算在步骑弓的营数里；上阵时抵得过更多寻常兵，伤亡一样要折，回到自家地界慢慢补齐。
import { CORPS, CORPS_BY, type CorpsDef } from '../../data/corps';
import { TRIBE } from '../../data/tribes';
import { addArmy, armiesOf } from '../core/armies';
import { OPEN_TERRAIN, TERRAIN } from '../core/content';
import type { Army, County, FacId, GameState, Terrain } from '../core/types';
import { countiesOf, county, log, rand, size, yearOf } from '../core/util';
import { recruitCost } from '../world/field';
import { G, type Goal, goalOf } from '../world/goals';
import { realmy } from '../world/spheres';
import { musterPoint } from './muster';

const CORPS_RULE = { coin: 16, back: 0.6, backCoin: 14, cap: [10, 25, 50], grow: 8 };
const goals = new Map<string, Goal>();
/** 成军的条件；没有写就是谁都行 */
export function corpsGoal(d: CorpsDef, f: FacId): Goal | null {
  if (!d.need) return null;
  const k = d.id + '@' + f;
  if (!goals.has(k)) { const L = d.need.split('|').map((x) => goalOf(x, f)); goals.set(k, L.length > 1 ? G.or(...L) : L[0]); }
  return goals.get(k)!;
}
/** 这一家轮不轮得到养它 */
function corpsFits(f: FacId, d: CorpsDef): boolean {
  const T = TRIBE[f], of = T?.of ?? f;
  return d.who.some((w) => w === f || w === of || (w === 'han' && !TRIBE[f] && !realmy(f)) || (w.startsWith('cult.') && T?.cult === w.slice(5)));
}
export const corpsFor = (st: GameState, f: FacId) => CORPS.filter((d) => (st.flags[`corps_${d.id}_${f}`] || (corpsFits(f, d) && !d.tree)) && (!d.till || yearOf(st.turn) <= d.till));
/** 国越大，一支精兵养得越多 */
export const corpsFull = (st: GameState, f: FacId, d: CorpsDef) => d.n + Math.min(d.n * 2, Math.floor(countiesOf(st, f).length / CORPS_RULE.grow));
export const corpsCap = (st: GameState, f: FacId) => 1 + CORPS_RULE.cap.filter((n) => countiesOf(st, f).length >= n).length;
export const corpsHeld = (st: GameState, f: FacId) => { const m = new Map<string, { n: number; at: Army }>(); for (const a of armiesOf(st, f)) for (const x of a.corps ?? []) { const o = m.get(x.id); m.set(x.id, { n: (o?.n ?? 0) + x.n, at: o && o.n > x.n ? o.at : a }); } return m; };
export function corpsCost(st: GameState, f: FacId, d: CorpsDef) {
  const n = corpsFull(st, f, d), k = recruitCost(st, f, d.u);
  return { n, coin: Math.round((k.coin * 2 + CORPS_RULE.coin) * n), man: n, iron: k.iron * n + n, horse: k.horse * n };
}
/** 为什么还养不成（条件之外的缘由也在这里） */
export function whyCorps(st: GameState, f: FacId, d: CorpsDef): string | null {
  const F = st.facs[f], g = corpsGoal(d, f), c = corpsCost(st, f, d), held = corpsHeld(st, f);
  if (held.has(d.id)) return '已在军中';
  if (d.year && yearOf(st.turn) < d.year) return '时机未到';
  if (d.tree && !st.flags[`corps_${d.id}_${f}`]) return '由任务书解锁';
  if (g && !st.flags[`corps_${d.id}_${f}`] && !g.test(st, f)) return `须${g.text}`;
  if (held.size >= corpsCap(st, f)) return `当前最多维持 ${corpsCap(st, f)} 支精兵，城池增多后可增加`;
  if (!musterPoint(st, f)) return '没有可供集结的城池';
  if (F.coin < c.coin) return '钱不足';
  if (F.manpower < c.man) return '兵源不足';
  if (F.iron < c.iron) return '铁不足';
  if (F.horse < c.horse) return '马不足';
  return null;
}
/** 成军：就在集结地自成一营；join 时并进当地的大军 */
export function raiseCorps(st: GameState, f: FacId, id: string, join = false): Army | null {
  const d = CORPS_BY[id];
  if (!d || whyCorps(st, f, d)) return null;
  const F = st.facs[f], c = corpsCost(st, f, d), at = musterPoint(st, f)!;
  F.coin -= c.coin; F.manpower -= c.man; F.iron -= c.iron; F.horse -= c.horse;
  let a = join ? armiesOf(st, f).filter((x) => x.loc === at && !x.aux && !x.leg).sort((x, y) => size(y) - size(x))[0] : undefined;
  if (!a) { a = { id: 'a' + st.nextId++, fac: f, inf: 0, cav: 0, arc: 0, morale: 85, loc: at, order: { k: 'hold' } }; addArmy(st, a); }
  a.morale = (a.morale * size(a) + 88 * c.n) / (size(a) + c.n);
  a[d.u] += c.n;
  (a.corps ??= []).push({ id, n: c.n });
  log(st, `${F.name}练成${d.name}`);
  return a;
}
export function joinCorps(into: Army, from: Army) {
  for (const x of from.corps ?? []) { const o = into.corps?.find((y) => y.id === x.id); if (o) o.n += x.n; else (into.corps ??= []).push({ ...x }); }
}

// ———————— 上阵 ————————
const on = (d: CorpsDef, t: Terrain) => (d.on && d.on[0].includes(t) ? d.on[1] : 0);
interface CorpsEdge { k: number; wall: number; cross: number; labels: { label: string; v: number }[] }
/** 精兵顶在最前头：阵地窄的时候，他们占的份量更重 */
export function corpsEdge(armies: Army[], n: number, role: 'att' | 'def', c: County, foe: { n: number; cav: number }): CorpsEdge {
  const out: CorpsEdge = { k: 1, wall: 0, cross: 0, labels: [] };
  const by = new Map<string, number>();
  for (const a of armies) for (const x of a.corps ?? []) { const d = CORPS_BY[x.id]; if (d) by.set(x.id, (by.get(x.id) ?? 0) + Math.min(x.n, a[d.u])); }
  if (!by.size || n <= 0) return out;
  const front = Math.max(1, Math.min(n, TERRAIN[c.terrain].width));
  let left = 1;
  for (const [id, m] of [...by].sort((a, b) => b[1] - a[1])) {
    const d = CORPS_BY[id], s = Math.min(left, m / front);
    left -= s;
    const stuck = d.u === 'cav' && role === 'att' && !OPEN_TERRAIN.has(c.terrain) && !on(d, c.terrain) ? 0.35 : 1; // 山道林子里，马跑不开
    const v = s * ((role === 'att' ? d.att : d.def) * stuck + on(d, c.terrain) + (d.antiCav && foe.n > 0 ? (d.antiCav * foe.cav) / foe.n : 0));
    out.k += v; out.wall += s * (d.wall ?? 0); out.cross += s * (d.cross ?? 0);
    if (v >= 0.01) out.labels.push({ label: d.name, v: 1 + v });
  }
  out.wall = Math.min(0.6, out.wall); out.cross = Math.min(1, out.cross);
  return out;
}

// ———————— 每季 ————————
/** 折了的精兵回到自家地界慢慢补齐：从本军老兵里挑，花些钱 */
export function corpsTick(st: GameState) {
  for (const a of st.armies) {
    if (!a.corps) continue;
    const c = county(st, a.loc), F = st.facs[a.fac];
    if (!F || c.owner !== a.fac || (c.siege && c.siege.p > 0)) continue;
    const held = corpsHeld(st, a.fac);
    for (const x of a.corps) {
      const d = CORPS_BY[x.id], lack = d ? Math.min(corpsFull(st, a.fac, d) - (held.get(x.id)?.n ?? 0), a[d.u] - x.n, CORPS_RULE.back) : 0;
      if (lack <= 0.01 || F.coin < CORPS_RULE.backCoin * lack) continue;
      F.coin -= CORPS_RULE.backCoin * lack; x.n += lack;
    }
  }
}
/** 电脑：有余钱就练，编进家门口的大军 */
export function aiCorps(st: GameState, f: FacId) {
  const F = st.facs[f];
  if (F.coin < 160 || F.rebel || rand(st) > 0.35 || corpsHeld(st, f).size >= corpsCap(st, f)) return;
  const d = corpsFor(st, f).find((x) => !whyCorps(st, f, x) && F.coin > corpsCost(st, f, x).coin * 2);
  if (d) raiseCorps(st, f, d.id, true);
}

// ———————— 说明文字 ————————
const pc = (v: number) => `${Math.round(v * 100)}%`;
const PLACE: [Terrain[], string][] = [[['plain', 'steppe', 'desert'], '平野'], [['hills', 'mountain', 'forest'], '山林'], [['river', 'marsh', 'coast'], '水泽'], [['steppe', 'desert'], '草原大漠'], [['steppe', 'desert', 'plain'], '平野'], [['forest', 'marsh', 'hills'], '林泽丘陵'], [['forest', 'marsh'], '林泽'], [['desert', 'river'], '沙漠河岸'], [['desert'], '沙漠']];
export function corpsText(d: CorpsDef): string {
  const place = d.on && (PLACE.find(([t]) => t.join() === d.on![0].join())?.[1] ?? '合适的地形');
  return [`攻 +${pc(d.att)}`, `守 +${pc(d.def)}`, d.on && `${place}再 +${pc(d.on[1])}`, d.antiCav && '克制骑兵', d.wall && '善攻城', d.cross && '善渡水'].filter(Boolean).join('，');
}
