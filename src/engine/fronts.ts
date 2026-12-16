// 方面军（参考钢铁雄心的战线）：把几支军团编成一路，指定一个进军目标，
// 每季自动推进：先打离目标最近的敌方边城，兵力够了就攻，不够就在边上集结待援；缺粮的自己分散就食。
import { aiSupply, bfsStep } from './ai';
import { neighbors } from './map';
import type { Army, FacId, Front, GameState } from './types';
import { allied, atWar, county, log, size } from './util';
import { attackEstimate, defenseEstimate, garrison } from './war';
import { supplyMap } from './supply';

export const MAX_FRONTS = 6;
/** 方面军上季的动向（界面显示） */
export const FRONT_NOTE: Record<NonNullable<Front['note']>, string> = { attack: '攻城', mass: '集结兵力', hungry: '粮道跟不上，停下就食', hold: '固守边境', wait: '兵力不足，待援' };
export const STANCES: Record<Front['stance'], { name: string; ratio: number; desc: string }> = {
  attack: { name: '猛进', ratio: 0.95, desc: '兵力相当就攻城，推进快、伤亡大' },
  steady: { name: '稳进', ratio: 1.3, desc: '兵力占优三成才攻，稳扎稳打' },
  hold: { name: '固守', ratio: 99, desc: '开到目标前的边境驻守，不主动进攻' },
};
const DIRS = ['东', '东北', '北', '西北', '西', '西南', '南', '东南'];

export const frontsOf = (st: GameState, f: FacId) => st.facs[f]?.fronts ?? [];
export const frontOf = (st: GameState, a: Army) => frontsOf(st, a.fac).find((fr) => fr.armies.includes(a.id));

/** 按目标相对治所的方位起名：北路军、东南路军…… */
function autoName(st: GameState, f: FacId, target?: string) {
  const used = new Set(frontsOf(st, f).map((x) => x.name));
  if (target) {
    const cap = county(st, st.facs[f].capital), t = county(st, target);
    if (cap && t) {
      const ang = Math.atan2(t.lat - cap.lat, t.lon - cap.lon);
      const k = ((Math.round(ang / (Math.PI / 4)) % 8) + 8) % 8;
      const nm = DIRS[k] + '路军';
      if (!used.has(nm)) return nm;
    }
  }
  for (let i = 1; ; i++) { const nm = `第${'一二三四五六七八九十'[i - 1] ?? i}军`; if (!used.has(nm)) return nm; }
}

export function createFront(st: GameState, f: FacId, armyIds: string[], target?: string): Front | null {
  const F = st.facs[f];
  if (!F) return null;
  F.fronts ??= [];
  if (F.fronts.length >= MAX_FRONTS) return null;
  const fr: Front = { id: 'fr' + st.nextId++, name: autoName(st, f, target), armies: [], target, stance: 'steady' };
  F.fronts.push(fr);
  for (const id of armyIds) assignArmy(st, f, id, fr.id);
  return fr;
}
export function assignArmy(st: GameState, f: FacId, armyId: string, frontId: string | null) {
  for (const fr of frontsOf(st, f)) fr.armies = fr.armies.filter((x) => x !== armyId);
  if (frontId) frontsOf(st, f).find((x) => x.id === frontId)?.armies.push(armyId);
}
export function setTarget(st: GameState, f: FacId, frontId: string, target: string | undefined) {
  const fr = frontsOf(st, f).find((x) => x.id === frontId);
  if (!fr) return;
  fr.target = target;
  if (target && /^第.+军$/.test(fr.name)) fr.name = autoName(st, f, target);
}
export function setStance(st: GameState, f: FacId, frontId: string, stance: Front['stance']) {
  const fr = frontsOf(st, f).find((x) => x.id === frontId);
  if (fr) fr.stance = stance;
}
export function disband(st: GameState, f: FacId, frontId: string) {
  const F = st.facs[f];
  if (F?.fronts) F.fronts = F.fronts.filter((x) => x.id !== frontId);
}

const isHostile = (st: GameState, f: FacId, owner: FacId) => owner === 'none' || atWar(st, f, owner);
const friendlyTo = (st: GameState, f: FacId, owner: FacId) => owner !== 'none' && (owner === f || allied(st, f, owner));

/** 从目标往外量步数（经任何地界） */
function distFrom(target: string, limit = 40) {
  const d = new Map<string, number>([[target, 0]]);
  let q = [target];
  for (let h = 1; q.length && h <= limit; h++) {
    const nq: string[] = [];
    for (const x of q) for (const n of neighbors(x)) if (!d.has(n)) { d.set(n, h); nq.push(n); }
    q = nq;
  }
  return d;
}

/** 下一个要打的敌城：与本路军团走得到的友方地界接壤、离目标最近（同样近的挑离军团近的） */
export function nextObjective(st: GameState, f: FacId, fr: Front): string | null {
  if (!fr.target) return null;
  const dist = distFrom(fr.target);
  // 本路军团经友方地界走得到的地方，记步数
  const reach = new Map<string, number>();
  let q = st.armies.filter((a) => fr.armies.includes(a.id)).map((a) => a.loc);
  for (const x of q) reach.set(x, 0);
  for (let h = 1; q.length; h++) {
    const nq: string[] = [];
    for (const x of q) for (const n of neighbors(x)) if (!reach.has(n) && friendlyTo(st, f, county(st, n).owner)) { reach.set(n, h); nq.push(n); }
    q = nq;
  }
  const A = st.armies.filter((a) => fr.armies.includes(a.id));
  const power = A.length ? attackEstimate(st, A, county(st, fr.target)) : 0;
  let best: string | null = null, bd = 1e9;
  for (const c of st.counties) {
    if (!isHostile(st, f, c.owner)) continue;
    if (c.owner === 'none' && c.id !== fr.target && c.kind === 'tribe') continue; // 不顺手去打部族
    let near = 1e9;
    for (const n of neighbors(c.id)) { const r = reach.get(n); if (r !== undefined && r < near) near = r; }
    if (near >= 1e9) continue;
    // 硬骨头绕着走：守军比本路全军还强的，记远几步
    const hard = power > 0 ? Math.max(0, defenseEstimate(st, c, f) / power - 0.8) * 3 : 0;
    const d = (dist.get(c.id) ?? 1e9) + near * 0.1 + Math.min(4, hard);
    if (d < bd) { bd = d; best = c.id; }
  }
  return best;
}

/** 每季替玩家的方面军下令 */
export function frontOrders(st: GameState, f: FacId) {
  const F = st.facs[f];
  if (!F?.fronts?.length) return;
  for (const fr of F.fronts) {
    fr.armies = fr.armies.filter((id) => st.armies.some((a) => a.id === id && a.fac === f));
    const A = st.armies.filter((a) => fr.armies.includes(a.id));
    if (!A.length) continue;
    // 目标已拿下
    if (fr.target && county(st, fr.target).owner === f) {
      log(st, `${fr.name}已拿下${county(st, fr.target).name}，就地固守`);
      fr.target = undefined;
    }
    fr.note = undefined; fr.obj = undefined;
    if (!fr.target) { for (const a of A) a.order = { k: 'hold' }; continue; }
    const T = county(st, fr.target);
    if (!isHostile(st, f, T.owner)) { for (const a of A) a.order = { k: 'hold' }; continue; } // 没在交战：原地待命
    const obj = nextObjective(st, f, fr);
    if (!obj) { for (const a of A) a.order = { k: 'hold' }; continue; }
    const O = county(st, obj);
    const M = supplyMap(st, f);
    // 集结地：敌城旁、本路走得到的友方地界
    const stages = neighbors(obj).filter((n) => friendlyTo(st, f, county(st, n).owner));
    const stageSet = new Set(stages);
    const dem = new Map<string, number>();
    for (const a of st.armies) if (a.fac === f) dem.set(a.loc, (dem.get(a.loc) ?? 0) + size(a));
    const room = (id: string) => (M.get(id)?.cap ?? 0) - (dem.get(id) ?? 0);
    const ok = (a: Army) => a.morale > 30 && size(a) >= 0.3;
    const adj = A.filter((a) => stageSet.has(a.loc));
    const near = A.filter((a) => !stageSet.has(a.loc) && neighbors(a.loc).some((n) => stageSet.has(n)));
    const def = Math.max(0.5, defenseEstimate(st, O, f));
    const sieging = O.siege?.by === f && O.siege.p > 0;
    const need = STANCES[fr.stance].ratio * (sieging ? 0.8 : 1);
    const ready = adj.filter(ok);
    // 围困：兵力是守军（连守备）1.6 倍以上，即使战力比不够也能围城耗死
    const nAtt = ready.reduce((t, a) => t + size(a), 0);
    const nDef = st.armies.filter((a) => a.loc === obj && a.fac === O.owner).reduce((t, a) => t + size(a), 0) + garrison(st, O);
    const starve = sieging && nAtt >= 1.6 * nDef && ready.every((a) => a.morale > 50);
    // 粮道跟不上：稳进时本路补给不到五成就停下就食，猛进放宽到三成；对手很弱时照打
    const n = A.reduce((t, a) => t + size(a), 0);
    const sup = n > 0 ? A.reduce((t, a) => t + Math.min(1, a.supply ?? 1) * size(a), 0) / n : 1;
    const hungry = sup < (fr.stance === 'attack' ? 0.3 : 0.5);
    const r0 = ready.length ? attackEstimate(st, ready, O) / def : 0;
    const go = fr.stance !== 'hold' && ready.length > 0 && (r0 >= need || starve) && (!hungry || r0 >= need * 2 || sieging);
    const mass = !go && !hungry && fr.stance !== 'hold' && attackEstimate(st, [...ready, ...near.filter(ok)], O) / def >= need;
    fr.note = go ? 'attack' : mass ? 'mass' : hungry ? 'hungry' : fr.stance === 'hold' ? 'hold' : 'wait';
    fr.obj = obj;
    // 往集结地走：挑粮最宽裕的一处
    const toStage = (a: Army) => {
      const best = neighbors(a.loc).filter((n) => stageSet.has(n)).sort((x, y) => room(y) - room(x))[0];
      if (best) { a.order = { k: 'move', to: best }; dem.set(best, (dem.get(best) ?? 0) + size(a)); dem.set(a.loc, (dem.get(a.loc) ?? 0) - size(a)); }
      else a.order = { k: 'hold' };
    };
    for (const a of A) {
      if (adj.includes(a)) a.order = go && ok(a) ? { k: 'attack', to: obj } : { k: 'hold' };
      else if (near.includes(a)) {
        if (go || mass || fr.stance === 'hold') toStage(a);
        else a.order = { k: 'hold' }; // 兵力不够：在二线待援，不去挤集结地
      } else {
        const step = bfsStep(st, f, a.loc, stageSet);
        a.order = step ? { k: 'move', to: step } : { k: 'hold' };
      }
    }
    // 等待时集结地缺粮：分一部退到旁边就食（不会被下季又拉回来）
    if (!go && !mass) aiSupply(st, f, new Set(adj.filter((a) => a.order.k === 'hold').map((a) => a.id)), (_from, b) => fr.armies.push(b.id));
  }
}
