// 粮道补给：治所、郡治、粮仓是粮源，沿本方和盟友的地界往外送，每隔一处打折；
// 一处驻军超过当地能供养的营数就缺粮，逃散、掉士气，打仗也没力气。被围的城、被劫的粮道不通。
import { neighbors } from './map';
import { mod } from './mods';
import { SUPPLY as S } from './rules';
import type { Army, County, FacId, GameState } from './types';
import { allied, atWar, canPass, county, countiesOf, enemiesOf, log, size, wandering } from './util';
import { FAR_SITE } from '../data/sites';
import { isFar } from '../data/tribes';

export interface SupplyCell { cap: number; local: number; flow: number; hops: number }

const memo = new WeakMap<GameState, Map<string, Map<string, SupplyCell>>>();

export function depotCap(st: GameState, f: FacId, c: County) {
  if (c.owner !== f) return 0;
  if (c.raided && c.raided > st.turn) return 0;
  let v = (c.blds.granary ?? 0) * S.granary;
  if (st.facs[f]?.capital === c.id) v += S.capital;
  else if (c.kind === 'seat') v += S.seat;
  return v;
}
/** 汉地的兵到了外国：水土不服，粮道也难接 */
export const alienAt = (f: FacId, loc: string) => FAR_SITE.has(loc) && !isFar(f);
export function decayOf(st: GameState, f: FacId) {
  return Math.min(0.88, S.decay + 0.3 * Math.max(0, -mod(st, st.facs[f], 'abroad')));
}

// 郡县按下标建邻接表，粮道 BFS 每季要跑上千次，用数组快得多
let IDX: { ids: string[]; pos: Map<string, number>; adj: Int32Array[]; stamp: Int32Array; n: number } | null = null;
function index(st: GameState) {
  if (IDX && IDX.ids.length === st.counties.length && IDX.ids[0] === st.counties[0].id) return IDX;
  const ids = st.counties.map((c) => c.id);
  const pos = new Map(ids.map((id, i) => [id, i]));
  const adj = ids.map((id) => Int32Array.from(neighbors(id).map((n) => pos.get(n) ?? -1).filter((i) => i >= 0)));
  IDX = { ids, pos, adj, stamp: new Int32Array(ids.length), n: 0 };
  return IDX;
}

/** 一家在各处能供养的营数 */
export function supplyMap(st: GameState, f: FacId): Map<string, SupplyCell> {
  let byF = memo.get(st);
  if (!byF) { byF = new Map(); memo.set(st, byF); }
  const key = f + '@' + st.turn;
  const hit = byF.get(key);
  if (hit) return hit;
  const I = index(st);
  const N = st.counties.length;
  const dec = decayOf(st, f);
  // 友方：本家、盟友、宗主、附庸
  const fr = new Set<FacId>([f]);
  for (const o of Object.keys(st.facs)) if (o !== f && allied(st, f, o)) fr.add(o);
  const roam = wandering(st, f);
  const friendly = new Uint8Array(N), pass = new Uint8Array(N), cut = new Uint8Array(N);
  const local = new Float64Array(N), flow = new Float64Array(N), hops = new Int32Array(N).fill(99);
  for (let i = 0; i < N; i++) {
    const c = st.counties[i];
    // 漂泊之军没有粮道，走到哪里就食到哪里
    if (roam && !fr.has(c.owner) && !atWar(st, f, c.owner)) { friendly[i] = 1; local[i] = (S.local + c.pop * S.localPerPop) * S.roam; continue; }
    if (c.owner === 'none' || !fr.has(c.owner)) continue;
    friendly[i] = 1;
    const own = c.owner === f;
    const besieged = !!(c.siege && c.siege.p > 0 && c.siege.by !== f);
    // 就地就食
    local[i] = (S.local + c.pop * S.localPerPop) * (own ? 1 : S.allied) * (besieged ? S.besieged : 1);
    cut[i] = besieged ? 1 : 0;
    // 粮道能否经过：被围的城、被劫的本家郡县过不去
    if (!besieged && !(own && c.raided && c.raided > st.turn)) pass[i] = 1;
  }
  const pw = Array.from({ length: S.maxHops + 1 }, (_, h) => Math.pow(dec, h));
  let q = new Int32Array(N), nq = new Int32Array(N);
  // 粮源沿粮道外送：本家粮源全额，盟友、宗主、附庸的分一半
  for (let d = 0; d < N; d++) {
    if (!friendly[d]) continue;
    const D = st.counties[d];
    const cap = depotCap(st, D.owner, D) * (D.owner === f ? 1 : S.allied);
    if (cap <= 0) continue;
    const mark = ++I.n;
    I.stamp[d] = mark;
    q[0] = d;
    let qn = 1;
    for (let h = 0; qn; h++) {
      let nn = 0;
      const v = cap * pw[h];
      for (let k = 0; k < qn; k++) {
        const x = q[k];
        flow[x] += v;
        if (h < hops[x]) hops[x] = h;
        if (h >= S.maxHops || (x !== d && !pass[x])) continue; // 能送到被围的城下，但过不去
        const A = I.adj[x];
        for (let j = 0; j < A.length; j++) { const y = A[j]; if (I.stamp[y] !== mark && friendly[y]) { I.stamp[y] = mark; nq[nn++] = y; } }
      }
      const t = q; q = nq; nq = t; qn = nn;
    }
  }
  const far = !isFar(f);
  const out = new Map<string, SupplyCell>();
  for (let i = 0; i < N; i++) {
    if (!friendly[i]) continue;
    // 被围的城：外面的粮送不进来；漕运有上限
    const fl = flow[i] > S.soft ? S.soft + (flow[i] - S.soft) * S.softRate : flow[i];
    const k = far && FAR_SITE.has(I.ids[i]) ? S.alien : 1; // 异国他乡，就食、转运都只剩一小半
    out.set(I.ids[i], { cap: (local[i] + (cut[i] ? 0 : fl)) * k, local: local[i], flow: flow[i], hops: hops[i] });
  }
  byF.set(key, out);
  return out;
}

/** 某处本家驻军要吃的营数 */
export function demandAt(st: GameState, f: FacId, loc: string) {
  let n = 0;
  for (const a of st.armies) if (a.fac === f && a.loc === loc) n += size(a);
  return n;
}

/** 一支军团此刻的补给满足率（0–1+） */
export function supplyRatio(st: GameState, a: Army) {
  const cap = supplyMap(st, a.fac).get(a.loc)?.cap ?? 0;
  const dem = demandAt(st, a.fac, a.loc);
  return dem <= 0 ? 1 : cap / dem;
}

/** 驻地不再是本方或盟友的（盟约解除、宗主易主），撤回最近的本方郡县 */
export function repatriate(st: GameState) {
  for (const a of [...st.armies]) {
    const c = county(st, a.loc);
    if (c.owner === a.fac || canPass(st, a.fac, c.owner)) continue;
    const home = nearestOwn(st, a.fac, a.loc);
    if (!home) continue;
    a.loc = home; a.order = { k: 'hold' }; a.morale = Math.max(0, a.morale - 10);
    if (a.fac === st.player) log(st, `${c.name}已非友方地界，驻军撤回${county(st, home).name}`);
  }
}
/** 最近的本方郡县（按相邻步数） */
export function nearestOwn(st: GameState, f: FacId, from: string): string | undefined {
  const seen = new Set([from]);
  let q = [from];
  while (q.length) {
    const nq: string[] = [];
    for (const x of q) for (const n of neighbors(x)) {
      if (seen.has(n)) continue;
      seen.add(n);
      if (county(st, n).owner === f) return n;
      nq.push(n);
    }
    q = nq;
  }
  return countiesOf(st, f)[0]?.id;
}

/** 跑局统计：各家累计因缺粮逃散的营数 */
export const SUPPLY_LOSS: Record<string, number> = {};

/** 每季结算：缺粮的军团逃散、掉士气，记下补给率供下季打仗用 */
export function supplyTick(st: GameState) {
  memo.delete(st); // 本季攻城易手后重算
  repatriate(st);
  const facs = new Set(st.armies.map((a) => a.fac));
  for (const f of facs) {
    if (isFar(f) && !enemiesOf(st, f).length) { for (const a of st.armies) if (a.fac === f) a.supply = 1; continue; } // 远方外国太平无事，自有仓廪
    const M = supplyMap(st, f);
    const byLoc = new Map<string, Army[]>();
    for (const a of st.armies) if (a.fac === f) { const arr = byLoc.get(a.loc) ?? []; arr.push(a); byLoc.set(a.loc, arr); }
    let worst = 1, where = '', ill = false;
    for (const [loc, arr] of byLoc) {
      const dem = arr.reduce((s, a) => s + size(a), 0);
      const cap = M.get(loc)?.cap ?? 0;
      const r = dem > 0 ? Math.min(1.5, cap / dem) : 1;
      const sick = alienAt(f, loc) ? S.sick : 0; // 疾疫
      if (sick) { ill = true; for (const a of arr) for (const k of ['inf', 'cav', 'arc'] as const) a[k] *= 1 - sick; }
      for (const a of arr) {
        a.supply = Math.round(r * 100) / 100;
        if (r < 1) {
          const sh = 1 - r;
          SUPPLY_LOSS[f] = (SUPPLY_LOSS[f] ?? 0) + size(a) * sh * S.loss;
          for (const k of ['inf', 'cav', 'arc'] as const) a[k] *= 1 - sh * S.loss;
          a.morale = Math.max(0, a.morale - sh * S.morale);
        }
      }
      if (r < worst) { worst = r; where = loc; }
    }
    if (ill && f === st.player) log(st, '远征之军水土不服，疾疫流行，士卒多有死者');
    if (f === st.player && worst < 0.8) log(st, `${county(st, where).name}驻军缺粮（补给 ${Math.round(worst * 100)}%）：逃散、士气下降`);
  }
}

/** 打仗时的补给修正 */
export const supplyBattle = (a: Army[]) => {
  if (!a.length) return 1;
  let n = 0, s = 0;
  for (const x of a) { const k = size(x); n += k; s += Math.min(1, x.supply ?? 1) * k; }
  const r = n > 0 ? s / n : 1;
  return S.battleMin + (1 - S.battleMin) * r;
};
