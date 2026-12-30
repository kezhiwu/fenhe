// 电脑势力：建设、研究、理念、任务、任命、征兵、用兵、外交。玩家的“自动建设”也用这里的建设逻辑。
import { ABROAD } from '../../data/sites';
import { HOME_TRIBE, isFar, strange, TRIBE } from '../../data/tribes';
import { armiesAt, armiesOf, dropArmy } from '../core/armies';
import { TECHS } from '../core/content';
import { lure, spared } from '../core/level';
import { PEACE, RULES } from '../core/rules';
import { drain, type Oops, type Step, walk, type Work } from '../core/steps';
import type { Army, BuildTarget, County, FacId, GameState, UnitType } from '../core/types';
import { allied, alliesOf, atWar, char, countiesOf, countOf, county, elapsed, enemiesOf, idleOf, log, rand, rel, scaleArmy, scoreOf, size, topBy, yearOf } from '../core/util';
import { borders, canResearch, hegemon, isTribe, power, raidedLately, total } from '../world/facts';
import { garrison as garrisonOf, onRoad } from '../world/field';
import { neighbors } from '../world/map';
import { addBuff } from '../world/mods';
import { OFFICE } from '../world/office';
import { aimsOf } from '../world/spheres';
import { enqueue, rush, rushCost } from '../econ/build';
import { bringSettlers, canRelief, canSettle, relief, trade } from '../econ/grain';
import { aiIdeas } from '../econ/ideas';
import { coinPerBatt, forceLimit, ledger } from '../econ/ledger';
import { supplyMap } from '../econ/supply';
import { techCost } from '../econ/tech';
import { rankBuilds } from '../econ/tend';
import { aiTrade } from '../econ/trade';
import { aiWorks } from '../econ/works';
import { COURT, feast, kinAcceptance, marryHouses, swear, whyFeast, whySwear } from '../people/court';
import { aiEstates } from '../people/estates';
import { annex, annexReqs, breakFree, canRankUp, makeVassal, rankUp, vassalAcceptance } from '../people/life';
import { fillOffices, setGeneral, setGovernor } from '../people/posts';
import { aiSummon } from '../realm/closing';
import { allyAcceptance, canDeclare, casusBelli, declareWar, makeAlliance, makePeace, peaceWill } from '../realm/diplo';
import { aiForeign } from '../realm/foreign';
import { aiCampaign } from '../realm/grand';
import { applyTerms, demandTerms } from '../realm/peace';
import { aiTribes } from '../realm/tribe';
import { aiWoo } from '../realm/woo';
import { aiCorps } from '../war/corps';
import { attackEstimate, canRecruit, defenseEstimate, mergeArmies, recruit, splitArmy } from '../war/war';
import { aiTree } from '../tree/run';

// —— 建设 ——
const suggestBuild = (st: GameState, c: County): BuildTarget | null => rankBuilds(st, c)[0]?.t ?? null;
export function autoBuild(st: GameState, f: FacId, reserve = 80) {
  const F = st.facs[f];
  for (const c of countiesOf(st, f)) {
    if (c.queue.length === 0) { const t = suggestBuild(st, c); if (t) enqueue(st, c, t); }
  }
  // 有余钱就买下最便宜的建设
  const cs = countiesOf(st, f).filter((c) => c.queue.length).sort((a, b) => rushCost(a) - rushCost(b));
  for (const c of cs) {
    if (F.coin - rushCost(c) < reserve) break;
    rush(st, c);
    const t = suggestBuild(st, c);
    if (t) enqueue(st, c, t);
  }
}

// —— 研究、理念、任务、任命 ——
function aiResearch(st: GameState, f: FacId) {
  const F = st.facs[f];
  if (F.research) return;
  const opts = TECHS.filter((t) => canResearch(F, t.id)).sort((a, b) => techCost(st, F, a.id) - techCost(st, F, b.id) || (a.branch === 'mil' ? -1 : 1));
  F.research = opts[0]?.id ?? null;
}
function aiAppoint(st: GameState, f: FacId) {
  const F = st.facs[f];
  let free = idleOf(st, f);
  /** 从赋闲的人里请出这一项最强的一位；不够格就不请 */
  const take = (k: 'lead' | 'wit' | 'pol', min: number) => {
    const c = topBy(free, (x) => x[k]);
    if (!c || c[k] < min) return undefined;
    free = free.filter((x) => x !== c);
    return c;
  };
  // 主将：统帅高的先
  for (const a of armiesOf(st, f).sort((x, y) => size(y) - size(x))) {
    if (a.gen && char(st, a.gen)?.status === 'active') continue;
    const g = take('lead', 9);
    if (g) setGeneral(st, a.id, g.id);
  }
  if (!F.advisor) { const w = take('wit', 14); if (w) F.advisor = w.id; }
  if (!F.steward) { const p = take('pol', 14); if (p) F.steward = p.id; }
  if (countiesOf(st, f).length > 1 && fillOffices(st, f, OFFICE.ai, 1)) free = idleOf(st, f);
  if (!free.length) return;
  // 太守：政治好的去人口多的郡（只在郡治任命，管全郡）
  const junPop = (c: County) => countiesOf(st, f).filter((x) => x.jun === c.jun).reduce((s, x) => s + x.pop, 0);
  for (const c of countiesOf(st, f).filter((x) => (x.kind === 'seat' || x.kind === 'tribe') && !x.governor).sort((x, y) => junPop(y) - junPop(x))) {
    const p = take('pol', 9);
    if (!p) break;
    setGovernor(st, c.id, p.id);
  }
}

// —— 用兵 ——
function threatTo(st: GameState, c: County): number {
  let t = 0;
  for (const n of neighbors(c.id)) {
    for (const a of armiesAt(st, n)) if (atWar(st, a.fac, c.owner)) t += size(a) * (0.5 + a.morale / 200);
  }
  return t;
}
const localStrength = (st: GameState, f: FacId, cid: string) => armiesAt(st, cid).filter((a) => a.fac === f).reduce((s, a) => s + size(a) * (0.5 + a.morale / 200), 0);
const hostile = (st: GameState, f: FacId, c: County, takeNone: boolean) => (c.owner === 'none' ? takeNone : atWar(st, f, c.owner));

function bfsStep(st: GameState, f: FacId, from: string, goals: Set<string>): string | null {
  if (goals.has(from)) return null;
  const prev = new Map<string, string>([[from, '']]);
  const q = [from];
  while (q.length) {
    const x = q.shift()!;
    if (goals.has(x)) {
      let cur = x;
      while (prev.get(cur) !== from) cur = prev.get(cur)!;
      return cur;
    }
    for (const n of neighbors(x)) {
      if (prev.has(n)) continue;
      const c = county(st, n);
      if (c.owner !== f && !allied(st, f, c.owner)) continue;
      prev.set(n, x);
      q.push(n);
    }
  }
  return null;
}

/** 与敌国接壤的本方或友方地界（附庸无地时开赴的集结点） */
function frontOfWar(st: GameState, f: FacId, enemies: FacId[]): Set<string> {
  const out = new Set<string>();
  const en = new Set(enemies);
  for (const c of st.counties) {
    if (c.owner === 'none' || en.has(c.owner) || !allied(st, f, c.owner)) continue;
    if (neighbors(c.id).some((n) => en.has(county(st, n).owner))) out.add(c.id);
  }
  return out;
}

/** 志在四方的主公：更常挑起战事，也更敢打 */
const DRIVE: Record<string, number> = { caocao: 2.4, yuanshao: 1.7, sunce: 2, sunjian: 1.5, sunquan: 1.4, liubei: 1.6, gongsunzan: 1.5, lvbu: 1.5, yuanshu: 1.3, mateng: 1.2, machao: 1.5, simayi: 1.4, zhugeliang: 1.5 };
const driveOf = (F: { id: FacId; ruler: string }) => DRIVE[F.ruler] ?? TRIBE[F.id]?.drive ?? 1;
export function aiMilitary(st: GameState, f: FacId) {
  const F = st.facs[f];
  const mine = countiesOf(st, f);
  const enemies = enemiesOf(st, f);
  // 无城又兵少：先不去打仗
  if (!mine.length && !F.rebel && armiesOf(st, f).reduce((s, a) => s + size(a), 0) < 3.5) { for (const a of armiesOf(st, f)) a.order = { k: 'hold' }; return; }
  // 海外之国只在自己那片天下里用兵：无主之地只取本土和志在必得的
  const realm = isFar(f), grand = realm ? aimsOf(f) : null;
  const tribal = isTribe(f) && !realm;
  const takeNone = !tribal && (!F.minor || enemies.length === 0);
  // 部族不图郡县：抢得到几座边城就够了
  const wild = (c: County) => c.kind === 'tribe' || ABROAD.has(c.id);
  const hanHeld = tribal ? mine.filter((c) => !wild(c)).length : 0;
  const foe = (c: County) => hostile(st, f, c, takeNone) && (!grand || grand.has(c.id) || c.core === f);
  // 塞外部族：没有仗打、又碰上好时机才去征讨
  const raidTribes = enemies.length === 0 && rand(st) < 0.25;
  // 合并同郡的小军团
  for (const c of mine) {
    const here = armiesAt(st, c.id).filter((a) => a.fac === f && !onRoad(a)).sort((a, b) => size(b) - size(a));
    for (let i = 1; i < here.length; i++) if (size(here[i]) < 3 || !here[i].gen) mergeArmies(st, here[0], here[i]);
  }
  const str = (a: Army) => size(a) * (0.5 + a.morale / 200);
  const front = mine.filter((c) => neighbors(c.id).some((n) => foe(county(st, n))));
  const need = new Map<string, number>();
  for (const c of front) need.set(c.id, threatTo(st, c) * 1.15 + (c.id === F.capital ? 3 : 0.5));
  const planned = new Map<string, number>(mine.map((c) => [c.id, localStrength(st, f, c.id)]));
  // 征兵：按粮食能养活的规模
  const rep = ledger(st, f);
  const gIn = rep.grain[0]?.v ?? 0;
  const total = armiesOf(st, f).reduce((s, a) => s + size(a), 0);
  const popAll = mine.reduce((s, c) => s + c.pop, 0);
  const threatAll = front.reduce((s, c) => s + threatTo(st, c), 0);
  const sustain = (gIn + F.grain / 12) / 1.0;
  // 府库积得多，就多养兵（钱拿去发饷，不白白囤着）
  const per = coinPerBatt(st, F);
  const rich = Math.min(forceLimit(st, f) * 0.35, Math.max(0, F.coin - 2000) / (per * 60));
  const want = Math.max(3, popAll * 0.2 + threatAll * 0.5 + (enemies.length ? 4 : 0) + rich);
  // 养得起的兵：军饷不超过进项的六成（府库多的可以多养些）
  const coinIn = rep.coin.reduce((a, l) => a + Math.max(0, l.v), 0);
  const afford = (coinIn * 0.6 + Math.max(0, F.coin - 300) / 40) / per;
  const target = Math.min(want, Math.max(3, sustain * 1.05), forceLimit(st, f) * 0.95, Math.max(3, afford));
  if (total < target) {
    const where = [...mine].sort((a, b) => ((need.get(b.id) ?? -5) - (planned.get(b.id) ?? 0)) - ((need.get(a.id) ?? -5) - (planned.get(a.id) ?? 0)));
    let toBuild = Math.min(6, Math.ceil(target - total));
    for (const c of where) {
      if (toBuild <= 0 || F.coin < 40) break;
      for (let k = 0; k < 3 && toBuild > 0; k++) {
        const r = rand(st);
        let u: UnitType = F.horse >= 2 && r < 0.35 ? 'cav' : F.iron >= 1 && r < 0.6 ? 'arc' : 'inf';
        if (canRecruit(st, f, c.id, u)) u = 'inf';
        const a = recruit(st, f, c.id, u);
        if (!a) break;
        toBuild--;
        planned.set(c.id, (planned.get(c.id) ?? 0) + 0.8);
      }
    }
  } else {
    // 粮食撑不过 6 季：遣散没有主将的小军团
    const net = gIn - total * 1.05;
    if (net < 0 && F.grain + net * 6 < 0) {
      const weak = armiesOf(st, f).filter((a) => !a.gen && county(st, a.loc).owner === f).sort((a, b) => size(a) - size(b))[0];
      if (weak) { F.manpower += size(weak) * 0.5; dropArmy(st, weak); }
    }
  }
  const used = new Set<string>();
  const drive = driveOf(F);
  // 仗开着却久不动兵：对峙越久越肯冒险，边上也抽得更空，免得两军隔河看上十年
  const idle = F.idle ?? 0;
  const itch = tribal ? 0 : Math.max(F.campaign ? 0.26 : 0, Math.min(0.32, Math.max(0, idle - 3) * 0.03 * Math.min(2, drive)));
  // 先集中兵力打目标：对每个可攻的敌郡，看周围能抽出多少兵
  const armies = armiesOf(st, f).filter((a) => a.morale > 35 && !used.has(a.id));
  const defNeed = new Map(need);
  const spare = (loc: string) => (planned.get(loc) ?? 0) - (defNeed.get(loc) ?? 0) * 0.85;
  let staged = 0;
  const targets = new Map<string, County>();
  // 开局第一季不打玩家，给玩家布防的时间
  const okTarget = (c: County) => (!tribal || wild(c) ? true : hanHeld < (F.horse > 6 ? 5 : 3)) && (tribal && c.owner === 'none' ? HOME_TRIBE[c.id] === f : foe(c)) && (c.kind !== 'tribe' || c.owner !== 'none' || raidTribes) && !(st.turn === st.t0 && c.owner === st.player);
  for (const a of armies) for (const n of neighbors(a.loc)) { const c = county(st, n); if (okTarget(c)) targets.set(c.id, c); }
  // 与交战敌国接壤的边境：即使附近没有军团，也列为目标，好让后方兵力集结过来
  for (const c of front) for (const n of neighbors(c.id)) { const t = county(st, n); if (t.owner !== 'none' && enemies.includes(t.owner) && okTarget(t)) targets.set(t.id, t); }
  const tlist = [...targets.values()].map((c) => ({ c, d: Math.max(0.5, defenseEstimate(st, c, f)) }))
    .sort((x, y) => x.d / (1 + y.c.pop * 0.05) - y.d / (1 + x.c.pop * 0.05));
  for (const { c, d } of tlist) {
    const cand = armies.filter((a) => !used.has(a.id) && neighbors(a.loc).includes(c.id)).sort((x, y) => size(y) - size(x));
    const group: Army[] = [];
    // 合兵有把握：城池自有守卒，边城可以抽得更空些；进取的主公更敢压上
    const sure = cand.length ? attackEstimate(st, cand, c) / d : 0;
    const tol = (sure >= 1.25 ? (drive > 1.3 ? 1.2 : 0.9) : 0.5) + itch * 2;
    for (const a of cand) {
      const own = county(st, a.loc).owner === f || allied(st, f, county(st, a.loc).owner);
      // 抽走后本郡太空虚、又不能一举拿下，才不去
      if (own && spare(a.loc) - str(a) < -(defNeed.get(a.loc) ?? 0) * (a.loc === F.capital ? Math.min(tol, 0.5 + itch * 2.5 + (sure >= 1.25 && drive > 1.3 ? 0.3 : 0)) : tol) && attackEstimate(st, [...group, a], c) / d < 1.5) continue;
      group.push(a);
      if (attackEstimate(st, group, c) / d > 1.25) break;
    }
    const ratio = group.length ? attackEstimate(st, group, c) / d : 0;
    const bonus = c.siege?.by === f ? c.siege.p * 0.4 : 0;
    // 兵力远多于守军时，即便打不赢也可以消耗对方
    const nDef = armiesAt(st, c.id).filter((x) => x.fac === c.owner).reduce((s2, x) => s2 + size(x), 0) + 2;
    const nAtt = group.reduce((s2, x) => s2 + size(x), 0);
    const attrition = nAtt > nDef * 2.5 && ratio > 0.8 && group.every((x) => x.morale > 55) && enemies.includes(c.owner);
    const edge = power(st, f) / Math.max(1, power(st, c.owner === 'none' ? f : c.owner));
    const starve = nAtt >= 1.6 * (nDef - 2 + garrisonOf(st, c)) && ratio > 0.8 && group.every((x) => x.morale > 60) && elapsed(st) > 5;
    if (ratio + bonus > (edge > 1.5 ? 0.95 : 1.15) - itch || attrition || (starve && enemies.includes(c.owner))) {
      for (const a of group) { a.order = { k: 'attack', to: c.id }; used.add(a.id); planned.set(a.loc, (planned.get(a.loc) ?? 0) - str(a)); }
    } else if (enemies.length && c.owner !== 'none') {
      // 打不动：把它记为进攻需求，后方兵力往这里集结
      const stage = neighbors(c.id).filter((n) => county(st, n).owner === f).sort((x, y) => (planned.get(y) ?? 0) - (planned.get(x) ?? 0))[0];
      // 只为最好打的两处集结，免得兵力分散
      if (stage && staged < 2) { need.set(stage, (defNeed.get(stage) ?? 0) + d * 1.4); staged++; }
    }
  }
  F.idle = used.size || !front.some((c) => neighbors(c.id).some((n) => enemies.includes(county(st, n).owner))) ? 0 : idle + 1;
  // 朝廷讨贼：挑最好打的一处叛军城池，各地闲兵都往那里集结
  if (F.court) {
    const hit = new Set(armies.filter((a) => a.order.k === 'attack').map((a) => (a.order as { to: string }).to));
    const best = tlist.find((x) => st.facs[x.c.owner]?.rebel && !hit.has(x.c.id));
    const stage = best && neighbors(best.c.id).filter((n) => county(st, n).owner === f).sort((x, y) => (planned.get(y) ?? 0) - (planned.get(x) ?? 0))[0];
    if (best && stage) need.set(stage, Math.max(need.get(stage) ?? 0, best.d * 1.6) + 20);
  }
  // 其余军团：留守、或者去缺口最大的郡
  let warFront: Set<string> | null = null;
  for (const a of armiesOf(st, f).sort((x, y) => size(y) - size(x))) {
    if (used.has(a.id)) continue;
    const here = county(st, a.loc);
    const ownHere = here.owner === f || allied(st, f, here.owner);
    if (!ownHere) {
      const back = neighbors(a.loc).find((n) => county(st, n).owner === f);
      a.order = back && a.morale < 30 ? { k: 'move', to: back } : { k: 'hold' };
      continue;
    }
    const left = (planned.get(a.loc) ?? 0) - str(a);
    if (here.owner === f && left < (need.get(a.loc) ?? 0) * (0.9 - itch * 1.5)) { a.order = { k: 'hold' }; continue; }
    const gaps = [...need.entries()].map(([k, v]) => [k, v - (planned.get(k) ?? 0)] as const).filter(([k, g]) => g > 0.5 && k !== a.loc).sort((x, y) => y[1] - x[1]);
    const goals = new Set(gaps.slice(0, 3).map(([k]) => k));
    let step = goals.size ? bfsStep(st, f, a.loc, goals) : null;
    if (step) {
      a.order = { k: 'move', to: step };
      planned.set(a.loc, left);
      const g0 = gaps[0][0];
      planned.set(g0, (planned.get(g0) ?? 0) + str(a));
      continue;
    }
    // 地盘小或身为附庸（如讨黄巾的汉臣）：没有自家前线，就经友军、宗主的地界开赴战场
    if (enemies.length && a.morale > 50 && (mine.length <= 2 || F.overlord) && (here.owner !== f || front.length === 0 || mine.length <= 1)) {
      if (!warFront) warFront = frontOfWar(st, f, enemies);
      if (!warFront.has(a.loc)) step = warFront.size ? bfsStep(st, f, a.loc, warFront) : null;
    }
    a.order = step ? { k: 'move', to: step } : { k: 'hold' };
  }
  aiSupply(st, f);
}

/** 粮道：驻军超过当地能供养的，分一部去邻近粮足的本方郡县就食 */
function aiSupply(st: GameState, f: FacId) {
  const M = supplyMap(st, f);
  const dest = (a: Army) => (a.order.k === 'move' ? a.order.to : a.loc);
  const dem = new Map<string, number>();
  for (const a of armiesOf(st, f)) dem.set(dest(a), (dem.get(dest(a)) ?? 0) + size(a));
  for (const [loc, d] of [...dem]) {
    const cap = M.get(loc)?.cap ?? 0;
    if (d <= cap * 1.1 + 1) continue;
    const idle = armiesOf(st, f).filter((a) => a.loc === loc && a.order.k === 'hold').sort((a, b) => size(a) - size(b));
    if (!idle.length) continue;
    const room = (id: string) => (M.get(id)?.cap ?? 0) - (dem.get(id) ?? 0);
    const to = neighbors(loc).filter((n) => county(st, n).owner === f && room(n) > 2).sort((x, y) => room(y) - room(x))[0];
    if (!to) continue;
    let a = idle.find((x) => size(x) >= d - cap && size(x) <= room(to) + 2) ?? idle[0];
    if (idle.length === 1 && dem.get(loc)! - size(a) < cap * 0.5) { const b = splitArmy(st, a); if (!b) continue; a = b; }
    a.order = { k: 'move', to };
    dem.set(loc, d - size(a)); dem.set(to, (dem.get(to) ?? 0) + size(a));
  }
}

/** 余粮的去处：募民、赈济、粜 */
function aiGrain(st: GameState, f: FacId) {
  const F = st.facs[f];
  for (const c of countiesOf(st, f).sort((a, b) => a.order - b.order)) {
    if (c.order < 40 && F.grain > 150 && !canRelief(st, c)) relief(st, c);
  }
  // 募民：先留够几季的军粮缺口，每季最多两郡
  const net = total(ledger(st, f).grain);
  const reserve = 250 + Math.max(0, -net) * 10;
  let n = 0;
  for (const c of countiesOf(st, f).sort((a, b) => b.pop - a.pop)) {
    if (n >= 2) break;
    if (F.grain > reserve && F.coin > 80 && !canSettle(st, c)) { bringSettlers(st, c); n++; }
  }
  while (F.grain > 600 && F.coin < 300) { if (!trade(st, f, 'sell')) break; }
  while (F.grain < 40 && F.coin > 220) { if (!trade(st, f, 'buy')) break; }
}

// —— 外交 ——
function aiDiplomacy(st: GameState, f: FacId) {
  const F = st.facs[f];
  // 议和
  for (const e of enemiesOf(st, f)) {
    if (e === st.player) continue; // 对玩家的求和走事件
    // 占优的一方按战争分要价（割郡、赔款），败方肯让就成交；都不想打了就白和
    const wf = peaceWill(st, f, e), we = peaceWill(st, e, f);
    if (wf <= -999 || we <= -999) continue;
    // 正倾国出征的，不到打不下去不肯罢手
    const X = F.campaign?.foe === e ? f : st.facs[e].campaign?.foe === f ? e : null;
    if (X && scoreOf(st, X, X === f ? e : f) > -30 && Math.abs(scoreOf(st, f, e)) < 60) continue;
    const sc = scoreOf(st, f, e);
    const [W, L, wW, wL] = sc >= 0 ? [f, e, wf, we] : [e, f, we, wf];
    // 强者贪：兵力占优一半以上、仗又没打多久，要得更多（打下去更划算）
    const dom = power(st, W) > power(st, L) * 1.6 && st.turn - (rel(st, f, e).since ?? 0) < 16 ? 15 : 0;
    const terms = Math.abs(sc) >= 10 && wL > 0 ? demandTerms(st, W, L, wL, Math.max(0, -wW) + dom) : null;
    if (terms) applyTerms(st, W, L, terms);
    else if (wf > 0 && we > 0) makePeace(st, f, e);
  }
  // 血仇：兵力不太吃亏就去报仇
  const rv = F.revenge;
  if (rv && st.facs[rv]?.alive && !atWar(st, f, rv) && !canDeclare(st, f, rv) && borders(st, f, rv) && rand(st) < 0.25 && power(st, f) * lure(st, rv) > power(st, rv) * 0.7 && !spared(st, f, rv, 5)) declareWar(st, f, rv);
  // 隔着别家、两年够不着的仇家：各自罢兵（讨贼的朝廷与叛军除外）
  for (const e of enemiesOf(st, f)) if (e !== st.player && f !== st.player && !F.court && !F.rebel && !st.facs[e].court && !st.facs[e].rebel && F.revenge !== e && st.facs[e].revenge !== f
    && st.turn - (rel(st, f, e).since ?? 0) >= 8 && !borders(st, f, e)) makePeace(st, f, e);
  // 宣战：兵强、接壤、好感差、近处没有别的仗（隔着别家、打不着的仇家不算）。太平久了会越来越想打
  const live = enemiesOf(st, f).filter((e) => borders(st, f, e));
  const drive = driveOf(F);
  if ((live.length === 0 || (live.length === 1 && drive > 1 && power(st, f) > power(st, live[0]) * 2.5)) && !F.overlord && !F.guest && elapsed(st) > 1) {
    F.peace = (F.peace ?? 0) + 1;
    const realm = isFar(f), grand = realm ? aimsOf(f) : null;
    const p = realm ? Math.min(0.2, 0.045 * drive + 0.003 * (F.peace / 4)) : isTribe(f) ? 0.015 : F.minor ? 0.03 : Math.min(0.35, 0.06 * drive + 0.01 * (F.peace / 4));
    if (rand(st) < p) {
      const mine = power(st, f);
      const need = realm ? Math.max(1.1, 1.4 - F.peace * 0.008) : F.minor ? 1.6 : Math.max(1.15, 1.5 - F.peace * 0.01) - (drive - 1) * 0.15;
      const cands = Object.keys(st.facs).filter((o) => o !== f && st.facs[o].alive && borders(st, f, o) && !canDeclare(st, f, o) && !(strange(f, o) && !raidedLately(st, o, f)) && (!F.court || st.facs[o].rebel));
      const scored = cands.map((o) => ({ o, ratio: (mine * lure(st, o)) / Math.max(1, power(st, o)), op: rel(st, f, o).opinion, cb: !!casusBelli(st, f, o) }))
        // 塞外山中没有多少油水：没来犯边，就不急着去打它
        .map((x) => (isTribe(x.o) && !isTribe(f) && !raidedLately(st, x.o, f) ? { ...x, ratio: x.ratio * 0.5 } : x))
        // 海外：先打占着自家志在必得之地的
        .map((x) => (grand ? { ...x, ratio: x.ratio * (countiesOf(st, x.o).some((c) => grand.has(c.id)) ? 1 : 0.6) } : x))
        .filter((x) => x.ratio > need && x.op < (drive > 1.3 && F.peace! > 6 ? 45 : 15) && (x.cb || F.legit > 30)).sort((a, b) => (b.ratio + (b.cb ? 0.4 : 0)) - (a.ratio + (a.cb ? 0.4 : 0)));
      if (scored[0] && !spared(st, f, scored[0].o, 5)) { declareWar(st, f, scored[0].o); F.peace = 0; }
    }
    // 四面都是盟友，也不能困死：两年没有仗可打，就与最弱的邻盟绝交
    if (drive > 1.3 && F.peace && F.peace >= 8 && F.peace % 4 === 0 && countiesOf(st, f).length <= 12) {
      const w = alliesOf(st, f).filter((o) => o !== st.player && borders(st, f, o) && power(st, o) < power(st, f) * 0.85).sort((a, b) => power(st, a) - power(st, b))[0];
      if (w) { const r = rel(st, f, w); r.ally = false; r.opinion = Math.min(r.opinion, 10) - 20; F.legit = Math.max(0, F.legit - 5); log(st, `${F.name}与${st.facs[w].name}绝交`); }
    }
    // 困守一隅的英雄：先给最弱的邻居找一桩名目，免得师出无名
    if (drive > 1.3 && F.peace && F.peace % 6 === 5) {
      const w = Object.keys(st.facs).filter((o) => o !== f && st.facs[o].alive && borders(st, f, o) && !rel(st, f, o).ally && !st.facs[o].court).sort((a, b) => power(st, a) - power(st, b))[0];
      const c = w && countiesOf(st, w).find((x) => neighbors(x.id).some((n) => county(st, n).owner === f));
      if (c && !F.claims.includes(c.jun)) F.claims.push(c.jun);
    }
  } else F.peace = 0;
  // 合纵：天下最强的一家正与别家交战时，接壤的各家趁势群起攻之
  const h = hegemon(st);
  if (h && h !== f && !F.minor && !strange(f, h) && !F.overlord && !atWar(st, f, h) && borders(st, f, h) && enemiesOf(st, h).length >= 1 && !spared(st, f, h, 8) && rand(st) < 0.06 * lure(st, h)) {
    const side = power(st, f) + alliesOf(st, f).filter((o) => borders(st, o, h)).reduce((s, o) => s + power(st, o), 0) + enemiesOf(st, h).reduce((s, o) => s + power(st, o), 0);
    if (side > power(st, h) * 0.7 && !canDeclare(st, f, h)) { declareWar(st, f, h); F.peace = 0; log(st, `${F.name}忌惮${st.facs[h].name}强盛，加入联军共同讨伐`); }
  }
  // 合纵：邻国扩张太快（威胁高），趁它与别家交战时起兵相抗
  const th = Object.values(st.facs).filter((x) => x.alive && x.id !== f && !x.court && (x.threat ?? 0) >= PEACE.coalitionThreat && !strange(f, x.id) && borders(st, f, x.id) && !atWar(st, f, x.id) && enemiesOf(st, x.id).length >= 1).sort((a, b) => (b.threat ?? 0) - (a.threat ?? 0))[0];
  if (th && th.id !== h && !F.minor && !F.overlord && rand(st) < 0.04 * lure(st, th.id) && !spared(st, f, th.id, 8) && !canDeclare(st, f, th.id)) {
    const side = power(st, f) + enemiesOf(st, th.id).reduce((s, o) => s + power(st, o), 0);
    if (side > power(st, th.id) * 0.8) { declareWar(st, f, th.id); F.peace = 0; log(st, `${F.name}忌惮${th.name}持续扩张，起兵相抗`); }
  }
  // 结盟：有共同敌人的邻居
  if (rand(st) < 0.1) {
    for (const o of Object.keys(st.facs)) {
      if (o === f || o === st.player || !st.facs[o].alive || strange(f, o) || (isFar(f) && !borders(st, f, o)) || rel(st, f, o).ally || rel(st, f, o).war) continue;
      if (allyAcceptance(st, f, o).ok && allyAcceptance(st, o, f).ok) { makeAlliance(st, f, o); break; }
    }
  }
}

/** 称公称王、收附庸、吞并、自立 */
function aiDecisions(st: GameState, f: FacId) {
  const F = st.facs[f];
  if (F.court) return;
  if (canRankUp(st, f)) {
    // 汉帝在别家时，称帝要等天子没了或自己挟天子
    const r = F.rank + 1;
    const usurp = r === 3 && st.flags.emperor && st.flags.emperor !== 'gone' && st.flags.emperor !== f;
    if (!usurp || rand(st) < 0.02) rankUp(st, f);
  }
  if (F.overlord) {
    const O = st.facs[F.overlord];
    if (O && countiesOf(st, f).length > countiesOf(st, O.id).length * 0.8 && rand(st) < 0.1) breakFree(st, f);
    return;
  }
  if (rand(st) < 0.15) {
    for (const o of Object.keys(st.facs)) {
      if (o === f || !st.facs[o].alive || o === st.player || strange(f, o)) continue;
      if (!borders(st, f, o)) continue;
      if (vassalAcceptance(st, f, o).ok) { makeVassal(st, f, o); break; }
    }
  }
  for (const S of Object.values(st.facs)) {
    if (S.alive && S.overlord === f && S.id !== st.player && !annexReqs(st, f, S.id) && rand(st) < (isTribe(S.id) ? 0.02 : 0.08)) annex(st, f, S.id);
  }
}

/** 人事：部下离心就宴饮；与盟友联姻；与忠心耿耿的大将结义 */
function aiCourt(st: GameState, f: FacId) {
  const F = st.facs[f];
  const mine = st.chars.filter((c) => c.status === 'active' && c.fac === f && c.id !== F.ruler);
  if (mine.some((c) => c.loyalty < 40) && !whyFeast(st, f) && F.coin > 200) feast(st, f);
  if (rand(st) < 0.03 && F.coin > 300 && !F.minor) {
    for (const o of Object.keys(st.facs)) {
      if (o === f || o === st.player || !st.facs[o].alive || strange(f, o) || (isFar(f) && !borders(st, f, o)) || rel(st, f, o).kin || !rel(st, f, o).ally) continue;
      if (kinAcceptance(st, o, f).ok && kinAcceptance(st, f, o).ok) { marryHouses(st, f, o); break; }
    }
  }
  if (rand(st) < 0.02 && F.prestige > COURT.swear.prestige + 40) {
    const c = mine.filter((x) => !whySwear(st, x.id) && x.loyalty >= 85).sort((a, b) => b.lead + b.war - a.lead - a.war)[0];
    if (c) swear(st, c.id);
  }
}

/** 电脑曹操在建安十二年以前：用兵、募兵、养兵都更得力（玩家扮演曹操时没有这一条） */
const HERO = { id: 'ai_jianxiong', label: '乱世之奸雄', mods: { att: 0.1, man: 0.2, forceLimit: 0.25, recruit: -0.25, upkeep: -0.2, siege: 0.3, notCore: 5 } };
function aiHero(st: GameState, f: FacId) {
  const F = st.facs[f];
  if (F.ruler === 'caocao' && yearOf(st.turn) <= 207) addBuff(st, F, HERO.id, HERO.label, HERO.mods, 4);
}

/** 部族兵民一体：平时放牧耕猎，不费多少军饷 */
const TRIBE_LIFE = { id: 'tribe_life', label: '兵民一体', mods: { upkeep: -0.6, recruit: -0.4, forceLimit: 0.3 } };
/** 海外之国：兵多来自本乡，不必像汉地那样处处转运 */
const REALM_LIFE = { id: 'realm_life', label: '自成一国', mods: { upkeep: -0.6, recruit: -0.5, forceLimit: 0.5 } };
/** 疆域太广：兵多在各处守边，抽不出手远征 */
const VAST = { upkeep: -0.35, recruit: -0.2, forceLimit: 0.2, att: -0.12 };
/** 自成一格的几家，兵的来路不同，养兵的花费也不同 */
function wayOfLife(st: GameState, f: FacId) {
  const F = st.facs[f];
  if (isFar(f)) addBuff(st, F, REALM_LIFE.id, REALM_LIFE.label, countOf(st, f) > 36 ? VAST : REALM_LIFE.mods, 4);
  else if (isTribe(f)) addBuff(st, F, TRIBE_LIFE.id, TRIBE_LIFE.label, TRIBE_LIFE.mods, 4);
}
type Who = { st: GameState; f: FacId };
/** 一家一季拿一次主意，按先后。han：只有汉地和塞外的人家才想的事。从 budget 起是养兵理财，海外太平时隔一季才理一回 */
const TURN: (Step<Who> & { han?: true })[] = [
  { name: 'hero', run: ({ st, f }) => aiHero(st, f) },
  { name: 'life', run: ({ st, f }) => wayOfLife(st, f) },
  { name: 'decide', run: ({ st, f }) => aiDecisions(st, f) },
  { name: 'research', run: ({ st, f }) => aiResearch(st, f) },
  { name: 'ideas', run: ({ st, f }) => aiIdeas(st, f) },
  { name: 'tree', run: ({ st, f }) => aiTree(st, f) },
  { name: 'appoint', run: ({ st, f }) => aiAppoint(st, f) },
  { name: 'court', run: ({ st, f }) => aiCourt(st, f) },
  { name: 'estates', run: ({ st, f }) => aiEstates(st, f) },
  { name: 'diplo', run: ({ st, f }) => aiDiplomacy(st, f) },
  { name: 'campaign', run: ({ st, f }) => aiCampaign(st, f) },
  { name: 'corps', run: ({ st, f }) => aiCorps(st, f) },
  { name: 'budget', run: ({ st, f }) => aiBudget(st, f) },
  { name: 'woo', han: true, run: ({ st, f }) => aiWoo(st, f) },
  { name: 'summon', han: true, run: ({ st, f }) => aiSummon(st, f) },
  { name: 'works', han: true, run: ({ st, f }) => aiWorks(st, f) },
  { name: 'tribes', han: true, run: ({ st, f }) => aiTribes(st, f) },
  { name: 'foreign', han: true, run: ({ st, f }) => aiForeign(st, f) },
  { name: 'military', run: ({ st, f }) => aiMilitary(st, f) },
  { name: 'grain', run: ({ st, f }) => aiGrain(st, f) },
  { name: 'trade', han: true, run: ({ st, f }) => aiTrade(st, f, (c, w) => aiWonder(st, c, w)) },
  { name: 'build', run: ({ st, f }) => { autoBuild(st, f, isFar(f) ? 60 : st.facs[f].minor ? 30 : 90); } },
];
const FAR_TURN = TURN.filter((s) => !s.han);
/** 一家拿一次主意，切成段 */
export function* aiWork(st: GameState, f: FacId, oops?: Oops): Work {
  const F = st.facs[f];
  for (const s of walk(isFar(f) ? FAR_TURN : TURN, { st, f }, oops)) {
    if (!F.alive) return; // 这一季里降了、亡了
    if (s === 'budget' && isFar(f) && !enemiesOf(st, f).length && (st.turn + f.length) % 2) return;
    yield s;
  }
}
export const aiTurn = (st: GameState, f: FacId) => drain(aiWork(st, f));
/** 入不敷出、府库撑不过一年半：先裁后方的兵（退回一半兵源） */
function aiBudget(st: GameState, f: FacId) {
  const F = st.facs[f];
  const net = total(ledger(st, f).coin);
  if (net >= 0 || F.coin > -net * 6) return;
  let cut = Math.ceil(-net / coinPerBatt(st, F));
  const near = (loc: string) => [loc, ...neighbors(loc)].some((n) => { const o = county(st, n).owner; return o !== f && o !== 'none' && atWar(st, f, o); });
  const rear = armiesOf(st, f).filter((a) => !near(a.loc)).sort((a, b) => size(a) - size(b));
  for (const a of rear) {
    if (cut <= 0) break;
    const n = size(a);
    if (n <= cut) { F.manpower += n * 0.5; dropArmy(st, a); cut -= n; continue; }
    const k = 1 - cut / n;
    F.manpower += cut * 0.5;
    scaleArmy(a, k);
    cut = 0;
  }
}
/** 电脑开工营造奇观：插到队首（队列满了就撤掉最后一项） */
function aiWonder(st: GameState, c: County, w: string): boolean {
  if (c.queue.length >= RULES.queueMax) c.queue.pop();
  if (!enqueue(st, c, { kind: 'wonder', w })) return false;
  c.queue.unshift(c.queue.pop()!);
  return true;
}
