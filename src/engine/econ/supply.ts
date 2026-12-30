// 粮道补给：治所、郡治、粮仓是粮源，沿本方和盟友的地界往外送，每隔一处打折；
// 一处驻军超过当地能供养的营数就缺粮，逃散、掉士气，打仗也没力气。被围的城、被劫的粮道不通。
import { FAR_SITE } from '../../data/sites';
import { isFar, TRIBE } from '../../data/tribes';
import { armiesAt, armiesOf, moveArmy } from '../core/armies';
import { memoBy, stale } from '../core/memo';
import { SUPPLY as S } from '../core/rules';
import type { Work } from '../core/steps';
import type { Army, County, FacId, GameState } from '../core/types';
import { allied, atWar, canPass, countiesOf, county, enemiesOf, landOf, log, scaleArmy, size, wandering } from '../core/util';
import { neighbors } from '../world/map';
import { mod } from '../world/mods';
import { sameWorld } from '../world/spheres';

interface SupplyCell { cap: number; local: number; flow: number; hops: number }

function depotCap(st: GameState, f: FacId, c: County) {
  if (c.owner !== f) return 0;
  if (c.raided && c.raided > st.turn) return 0;
  let v = (c.blds.granary ?? 0) * S.granary;
  if (st.facs[f]?.capital === c.id) v += S.capital;
  else if (c.kind === 'seat') v += S.seat;
  return v;
}
/** 汉地的兵到了外国：水土不服，粮道也难接 */
export const alienAt = (f: FacId, loc: string) => (isFar(f) ? !sameWorld(f, loc) && !TRIBE[f].want?.includes(loc) : FAR_SITE.has(loc) && !sameWorld(f, loc));
function decayOf(st: GameState, f: FacId) {
  return Math.min(0.88, S.decay + 0.3 * Math.max(0, -mod(st, st.facs[f], 'abroad')));
}

/** 粮道每天要铺几十回：郡县编成号，邻接、草稿都用数组，算完把用过的格子擦掉再给下一家 */
interface Desk {
  ids: string[]; pos: Map<string, number>; adj: Int32Array[];
  friendly: Uint8Array; pass: Uint8Array; cut: Uint8Array;
  local: Float64Array; flow: Float64Array; hops: Int32Array;
  q: Int32Array; nq: Int32Array; stamp: Int32Array; n: number;
}
let DESK: Desk | null = null;
function desk(st: GameState): Desk {
  if (DESK && DESK.ids.length === st.counties.length && DESK.ids[0] === st.counties[0].id) return DESK;
  const ids = st.counties.map((c) => c.id), N = ids.length;
  const pos = new Map(ids.map((id, i) => [id, i]));
  const adj = ids.map((id) => Int32Array.from(neighbors(id).map((n) => pos.get(n) ?? -1).filter((i) => i >= 0)));
  DESK = {
    ids, pos, adj, friendly: new Uint8Array(N), pass: new Uint8Array(N), cut: new Uint8Array(N),
    local: new Float64Array(N), flow: new Float64Array(N), hops: new Int32Array(N).fill(99),
    q: new Int32Array(N), nq: new Int32Array(N), stamp: new Int32Array(N), n: 0,
  };
  return DESK;
}

/** 一家在各处能供养的营数 */
export const supplyMap = memoBy((st, f: FacId): Map<string, SupplyCell> => {
  const D = desk(st), { friendly, pass, cut, local, flow, hops, stamp } = D;
  const dec = decayOf(st, f);
  // 友方：本家、盟友、宗主、附庸
  const fr = new Set<FacId>([f]);
  for (const o of Object.keys(st.facs)) if (o !== f && allied(st, f, o)) fr.add(o);
  const roam = wandering(st, f);
  // 粮只在友方地界里走，别处不必看；漂泊之军哪里都可能就食
  const cells = roam ? st.counties.map((_, i) => i) : [...fr].flatMap((o) => landOf(st, o).map((c) => D.pos.get(c.id)!)).sort((a, b) => a - b);
  for (const i of cells) {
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
  let { q, nq } = D;
  // 粮源沿粮道外送：本家粮源全额，盟友、宗主、附庸的分一半
  for (const d of cells) {
    if (!friendly[d]) continue;
    const src = st.counties[d];
    const cap = depotCap(st, src.owner, src) * (src.owner === f ? 1 : S.allied);
    if (cap <= 0) continue;
    const mark = ++D.n;
    stamp[d] = mark;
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
        const A = D.adj[x];
        for (let j = 0; j < A.length; j++) { const y = A[j]; if (stamp[y] !== mark && friendly[y]) { stamp[y] = mark; nq[nn++] = y; } }
      }
      const t = q; q = nq; nq = t; qn = nn;
    }
  }
  const out = new Map<string, SupplyCell>();
  for (const i of cells) {
    if (!friendly[i]) continue;
    // 被围的城：外面的粮送不进来；漕运有上限
    const fl = flow[i] > S.soft ? S.soft + (flow[i] - S.soft) * S.softRate : flow[i];
    const k = alienAt(f, D.ids[i]) ? S.alien : 1; // 异国他乡，就食、转运都只剩一小半
    out.set(D.ids[i], { cap: (local[i] + (cut[i] ? 0 : fl)) * k, local: local[i], flow: flow[i], hops: hops[i] });
    friendly[i] = pass[i] = cut[i] = 0; local[i] = flow[i] = 0; hops[i] = 99;
  }
  return out;
});

/** 某处本家驻军要吃的营数 */
export function demandAt(st: GameState, f: FacId, loc: string) {
  let n = 0;
  for (const a of armiesAt(st, loc)) if (a.fac === f) n += size(a);
  return n;
}


/** 驻地不再是本方或盟友的（盟约解除、宗主易主），撤回最近的本方郡县 */
function repatriate(st: GameState) {
  for (const a of [...st.armies]) {
    const c = county(st, a.loc);
    if (c.owner === a.fac || canPass(st, a.fac, c.owner)) continue;
    const home = nearestOwn(st, a.fac, a.loc);
    if (!home) continue;
    moveArmy(st, a, home); a.order = { k: 'hold' }; a.morale = Math.max(0, a.morale - 10);
    if (a.fac === st.player) log(st, `${c.name}已非友方疆域，驻军撤回${county(st, home).name}`);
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
const SUPPLY_LOSS: Record<string, number> = {};

/** 每季结算：缺粮的军团逃散、掉士气，记下补给率供下季打仗用。日历制按月结，k 取三分之一 */
export function* supplyWork(st: GameState, k = 1): Work {
  stale(st); // 打过仗，地盘和兵力都变了
  repatriate(st);
  const facs = new Set(st.armies.map((a) => a.fac));
  for (const f of facs) {
    yield 'supply';
    if (isFar(f) && f !== st.player && !enemiesOf(st, f).length) { for (const a of armiesOf(st, f)) a.supply = 1; continue; } // 远方外国太平无事，自有仓廪
    const M = supplyMap(st, f);
    const byLoc = new Map<string, Army[]>();
    for (const a of armiesOf(st, f)) { const arr = byLoc.get(a.loc); if (arr) arr.push(a); else byLoc.set(a.loc, [a]); }
    let worst = 1, where = '', ill = false;
    for (const [loc, arr] of byLoc) {
      const dem = arr.reduce((s, a) => s + size(a), 0);
      const cap = M.get(loc)?.cap ?? 0;
      const r = dem > 0 ? Math.min(1.5, cap / dem) : 1;
      const sick = alienAt(f, loc) ? S.sick * k : 0; // 疾疫
      if (sick) { ill = true; for (const a of arr) scaleArmy(a, 1 - sick); }
      for (const a of arr) {
        a.supply = Math.round(r * 100) / 100;
        if (r < 1) {
          const sh = 1 - r;
          SUPPLY_LOSS[f] = (SUPPLY_LOSS[f] ?? 0) + size(a) * sh * S.loss * k;
          scaleArmy(a, 1 - sh * S.loss * k);
          a.morale = Math.max(0, a.morale - sh * S.morale * k);
        }
      }
      if (r < worst) { worst = r; where = loc; }
    }
    if (ill && f === st.player) log(st, '远征军水土不服，疾疫流行，士卒多有死者');
    if (f === st.player && worst < 0.8) log(st, `${county(st, where).name}驻军缺粮（补给 ${Math.round(worst * 100)}%）：士卒逃散、士气下降`);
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
