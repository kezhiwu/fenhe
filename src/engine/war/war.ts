// 军事：移动、征兵、战斗（沿用 v1 的阵地宽度、包抄、固守公式，改成按郡结算）
import { CORPS_BY } from '../../data/corps';
import { addArmy, armiesAt, armyById, dropArmy, moveArmy } from '../core/armies';
import { HILLY, OPEN_TERRAIN, TERRAIN, UNITS } from '../core/content';
import { RULES as R } from '../core/rules';
import type { Army, BattleReport, BattleTac, County, FacId, GameState, Ranks, Side, UnitType } from '../core/types';
import { addScore, allied, char, countiesOf, county, facName, hasTrait, log, rand, rel, scaleArmy, size } from '../core/util';
import { tally } from '../world/annals';
import { destined } from '../world/facts';
import { garrison, onRoad, recruitCost, recruitLimit } from '../world/field';
import { whyNoLevy } from '../world/hold';
import { crossing, neighbors } from '../world/map';
import { mod, modsOf } from '../world/mods';
import { inside } from '../world/ring';
import { confirmAll, take } from '../world/spoils';
import { seize, strikeOff } from '../world/staff';
import { alienAt, supplyBattle } from '../econ/supply';
import { homeFall } from '../people/home';
import { kill } from '../people/life';
import { canDrift, drift } from '../realm/guest';
import { corpsEdge, joinCorps } from './corps';
import { engage } from './tactics';
import { tell } from './tale';

/** 关隘、营垒的守方加成 */
export const siteDef = (c: County) => (c.kind === 'pass' ? 1 + R.passDef : c.kind === 'fort' ? 1 + R.fortDef : 1);



const leadF = (lead: number) => 1 + R.leadBonus * (lead - 10);
const moraleF = (m: number) => 0.5 + 0.5 * Math.max(0, Math.min(100, m)) / 100;

interface Force { fac: FacId; armies: Army[]; n: number; inf: number; cav: number; arc: number; morale: number; lead: number; general?: string; garrison: number }
function force(st: GameState, fac: FacId, armies: Army[], gar = 0): Force {
  let inf = 0, cav = 0, arc = 0, m = 0, lead = R.noGeneralLead, general: string | undefined;
  for (const a of armies) {
    inf += a.inf; cav += a.cav; arc += a.arc; m += a.morale * size(a);
    const g = char(st, a.gen);
    if (g && g.lead > lead) { lead = g.lead; general = g.id; }
  }
  inf += gar * 0.6; arc += gar * 0.4;
  const n = inf + cav + arc;
  const morale = n > 0 ? (m + gar * 70) / n : 0;
  return { fac, armies, n, inf, cav, arc, morale, lead, general, garrison: gar };
}

/** 一方的战力。role：att 进攻，def 防守 */
function strength(st: GameState, F: Force, role: 'att' | 'def', c: County) {
  const f = st.facs[F.fac];
  const W = TERRAIN[c.terrain].width;
  if (F.n <= 0) return { E: 0, flank: 1, W };
  const engaged = Math.min(F.n, W);
  const open = OPEN_TERRAIN.has(c.terrain);
  const M = modsOf(st, f);
  const pw: Record<UnitType, number> = role === 'att'
    ? { inf: UNITS.inf.atk, cav: open ? UNITS.cav.atk : 0.8, arc: UNITS.arc.atk }
    : { inf: UNITS.inf.def, cav: UNITS.cav.def, arc: UNITS.arc.def };
  pw.inf *= 1 + (M.inf ?? 0); pw.cav *= 1 + (M.cav ?? 0); pw.arc *= 1 + (M.arc ?? 0);
  const unitP = (F.inf * pw.inf + F.cav * pw.cav + F.arc * pw.arc) / F.n;
  const fb = R.flankBonus + (M.flank ?? 0);
  const flank = F.n > W ? 1 + fb * Math.min(1, (F.n - W) / (R.flankSpan * W)) : 1;
  const E = engaged * unitP * leadF(F.lead) * moraleF(F.morale) * flank;
  return { E, flank, W };
}

function applyLoss(F: Force, loss: number) {
  if (F.n <= 0) return;
  const k = Math.min(1, loss / F.n);
  for (const a of F.armies) scaleArmy(a, 1 - k);
}

/** 一个郡上的一场战斗。k 是这一阵抵得上一季的几分之几：按季走的局是 1，日历制每旬打一阵，只算一小份 */
export function battleAt(st: GameState, c: County, attackers: Army[], rep: BattleReport[], tac = false, k = 1): void {
  const attFac = mainFac(attackers);
  const defenders = armiesAt(st, c.id).filter((a) => (a.fac === c.owner || allied(st, a.fac, c.owner)) && a.order.k !== 'attack' && !onRoad(a) && size(a) > 0.05);
  const gar = garrison(st, c);
  const A = force(st, attFac, attackers);
  const D = force(st, c.owner, defenders, gar);
  const fa = st.facs[attFac], fd = st.facs[c.owner];
  const sa = strength(st, A, 'att', c), sd = strength(st, D, 'def', c);
  const mods: { label: string; v: number }[] = [];
  const xa = corpsEdge(attackers, A.n, 'att', c, D), xd = corpsEdge(defenders, D.n, 'def', c, A);
  let Ea = sa.E * xa.k, Ed = sd.E * R.defenseBonus * xd.k;
  mods.push(...xa.labels, ...xd.labels);
  mods.push({ label: '守方', v: R.defenseBonus });
  const tdef = TERRAIN[c.terrain].def;
  if (tdef) { Ed *= 1 + tdef; mods.push({ label: `地形（${TERRAIN[c.terrain].name}）`, v: 1 + tdef }); }
  const walls = c.blds.walls ?? 0;
  if (walls) { const w = 1 + walls * R.wallBonus * Math.max(0, 1 - mod(st, fa, 'wallPierce') - xa.wall); Ed *= w; mods.push({ label: `城墙 ${walls} 级`, v: w }); }
  const sd2 = siteDef(c);
  if (sd2 > 1) { Ed *= sd2; mods.push({ label: c.kind === 'pass' ? '关隘' : '营垒', v: sd2 }); }
  const dm = mod(st, fd, 'def');
  if (dm) { Ed *= 1 + dm; mods.push({ label: '守方方略理念', v: 1 + dm }); }
  const gA = char(st, A.general), gD = char(st, D.general);
  const fromLocs = [...new Set(attackers.map((a) => a.loc))];
  const cr = fromLocs.map((l) => crossing(l, c.id)).find((x) => x);
  if (cr) {
    const k = cr === '海' ? (hasTrait(gA, '水战') ? 0.88 : R.sea) : hasTrait(gA, '水战') ? 1 : cr === '河' || cr === '江' ? R.riverMajor : R.riverMinor;
    const kx = k + (1 - k) * xa.cross;
    Ea *= kx; mods.push({ label: hasTrait(gA, '水战') ? `渡${cr}（${gA!.name}善水战）` : `渡${cr}`, v: kx });
    if (hasTrait(gD, '水战') && cr === '江') { Ed *= 1.1; mods.push({ label: `${gD!.name}善水战`, v: 1.1 }); }
    const rv = mod(st, fa, 'river');
    if (rv) { Ea *= 1 + rv; mods.push({ label: '舟师', v: 1 + rv }); }
  }
  if (hasTrait(gA, '勇猛')) { Ea *= 1.08; mods.push({ label: `${gA!.name}勇猛`, v: 1.08 }); }
  if (hasTrait(gA, '骑将') && OPEN_TERRAIN.has(c.terrain) && A.cav > 0) { Ea *= 1.1; mods.push({ label: `${gA!.name}善用骑兵`, v: 1.1 }); }
  if (hasTrait(gD, '善守')) { Ed *= 1.15; mods.push({ label: `${gD!.name}善守`, v: 1.15 }); }
  // 山地作战：山岳、丘陵、林地里才用得上
  if (HILLY.has(c.terrain)) {
    const ha = mod(st, fa, 'hill'), hd = mod(st, fd, 'hill');
    if (ha) { Ea *= 1 + ha; mods.push({ label: '攻方习于山地', v: 1 + ha }); }
    if (hd) { Ed *= 1 + hd; mods.push({ label: '守方习于山地', v: 1 + hd }); }
  }
  const am = mod(st, fa, 'att');
  if (am) { Ea *= 1 + am; mods.push({ label: '攻方方略理念', v: 1 + am }); }
  const adv = char(st, fa?.advisor);
  if (adv) { const k = 1 + Math.max(0, adv.wit - 10) * 0.01; Ea *= k; mods.push({ label: `军师${adv.name}`, v: k }); }
  for (const m of fa?.mods ?? []) if (m.id === 'att+') { Ea *= 1.1; mods.push({ label: m.label, v: 1.1 }); }
  for (const m of fd?.mods ?? []) if (m.id === 'def+') { Ed *= 1.1; mods.push({ label: m.label, v: 1.1 }); }
  for (const m of fa?.mods ?? []) if (m.id === 'morale-') { Ea *= 0.85; mods.push({ label: m.label, v: 0.85 }); }
  for (const m of fd?.mods ?? []) if (m.id === 'morale-') { Ed *= 0.9; mods.push({ label: m.label, v: 0.9 }); }
  if (cr) for (const m of fa?.mods ?? []) if (m.id === 'river+') { Ea *= 1.2; mods.push({ label: m.label, v: 1.2 }); }
  if (fa?.revenge && fa.revenge === c.owner) { Ea *= 1.1; mods.push({ label: '复仇之师', v: 1.1 }); }
  // 叛军多是裹挟的流民：缺甲少械，号令不一
  if (fa?.rebel) { Ea *= 0.8; mods.push({ label: '乌合之众', v: 0.8 }); }
  if (fd?.rebel) { Ed *= 0.8; mods.push({ label: '乌合之众', v: 0.8 }); }
  // 万里远征：山川、水土都不熟
  if (alienAt(attFac, c.id)) { Ea *= R.alien; mods.push({ label: '水土不服', v: R.alien }); }
  if (alienAt(c.owner, c.id)) { Ed *= R.alien; mods.push({ label: '水土不服', v: R.alien }); }
  // 粮道：上季缺粮的军团打不动
  const spA = supplyBattle(attackers), spD = supplyBattle(defenders);
  if (spA < 0.995) { Ea *= spA; mods.push({ label: '攻方缺粮', v: spA }); }
  if (spD < 0.995 && D.n > 0) { const k = (D.garrison + (D.n - D.garrison) * spD) / D.n; Ed *= k; mods.push({ label: '守方缺粮', v: k }); }
  // 大仗：两边的打法
  const im = tac ? engage(st, c, attackers, (1 + tdef) * (walls ? 1 + walls * R.wallBonus * Math.max(0, 1 - mod(st, fa, 'wallPierce')) : 1) * sd2) : null;
  if (im) { Ea *= im.Ea; Ed *= im.Ed; mods.push(...im.labels); }
  if (st.mode === 'random') {
    Ea *= 1 + (rand(st) * 2 - 1) * R.variance;
    Ed *= 1 + (rand(st) * 2 - 1) * R.variance;
  }
  const back = !!im?.retreat; // 空城计：攻军自退，没打起来
  const d = back ? -0.3 : (Ea - Ed) / (Ea + Ed || 1);
  const lossA = back ? 0 : k * R.casualtyRate * Ed * (im?.lossA ?? 1), lossD = back ? 0 : k * R.casualtyRate * Ea * (D.n > 0 ? 1 : 0) * (im?.lossD ?? 1);
  applyLoss(A, lossA);
  const gLoss = Math.min(lossD, D.n);
  applyLoss(D, gLoss * (D.n - D.garrison) / (D.n || 1));
  for (const a of attackers) a.morale = Math.max(0, a.morale - k * (R.moraleBattleBase + (d < 0 ? R.moraleLoserExtra * -d : -R.moraleWinner)));
  for (const a of defenders) a.morale = Math.max(0, a.morale - k * (R.moraleBattleBase + (d > 0 ? R.moraleLoserExtra * d : -R.moraleWinner)));
  if (im) { for (const a of attackers) a.morale = clampM(a.morale + im.morA); for (const a of defenders) a.morale = clampM(a.morale + im.morD); }
  // 围城进度
  const prev = c.siege && c.siege.by === attFac ? c.siege.p : 0;
  let p = prev;
  if (d > 0) p += k * (d * R.advanceRate * (1 + mod(st, fa, 'siege') + inside(st, attFac, c.owner)) + (defenders.length ? 0 : 0.3));
  else p = Math.max(0, p + k * d * 0.5);
  // 围困：兵力不少于守方（含守备）、又没被打得大败，每季都能推进围城
  if (prev > 0 && A.n >= 1.5 * D.n && d > -0.2 && A.n - lossA >= 1.5) { const s = R.siegeStarve * Math.min(2.5, A.n / Math.max(1, D.n)); p += k * s; mods.push({ label: '围困', v: 1 + s }); }
  if (im) p = back || (im.k.def === 'ying' && im.k.okD && d <= 0) ? 0 : Math.max(0, p + (d > 0 || im.siege < 0 ? im.siege : im.siege * 0.5));
  c.siege = { by: attFac, p };
  // 斩将：双方主将武力悬殊时，弱者有机会阵亡
  const cut = back ? null : duel(st, A.general, D.general, d, c, k);
  const won = d > 0 ? attFac : c.owner;
  if (st.facs[won]) {
    if (k === 1) st.facs[won].wins += 1; // 日历制在季末按处计功
    if (A.n > sa.W && d > 0 && sa.flank > 1) bonusFlank(st, attFac);
  }
  if (c.owner !== 'none') addScore(st, attFac, c.owner, k * (d > 0 ? R.warScoreBattle : -R.warScoreBattle));
  const captured = p >= 1;
  const side = (F: Force, loss: number, s: { E: number; flank: number }, E: number): Side => ({
    fac: F.fac, armies: F.armies.map((a) => a.id), n: F.n, E, loss, lead: F.lead, general: F.general, flank: s.flank,
  });
  const br: BattleReport = { county: c.id, att: side(A, lossA, sa, Ea), def: side(D, gLoss, sd, Ed), d, p: Math.min(1, p), captured, garrison: !defenders.length, mods };
  rep.push(br);
  if (im) {
    const T: BattleTac = { att: im.k.att, def: im.k.def, okA: im.k.okA, okD: im.k.okD, why: im.k.why, genA: im.x.A.gen?.id, genD: im.x.D.gen?.id, lossA, lossD: gLoss, duel: cut ?? undefined, story: [] };
    br.tac = T;
    Object.assign(T, tell(st, im.x, br), { ranks: [ranksOf(A), ranksOf(D)], mark: { d, n: [A.n, D.n], captured } } satisfies Partial<BattleTac>);
    if (attFac === st.player ? T.okA : T.okD) tally(st, 'tac');
  }
  if (captured) capture(st, c, attFac, attackers);
}
/** 这一边是哪些兵、各几营：精兵单列，守备算作步卒和弓手 */
function ranksOf(F: Force): Ranks {
  const m = new Map<string, number>(), add = (k: string, n: number) => m.set(k, (m.get(k) ?? 0) + n);
  for (const a of F.armies) {
    for (const u of ['inf', 'arc', 'cav'] as const) add(u, a[u]);
    for (const c of a.corps ?? []) { add(c.id, c.n); add(CORPS_BY[c.id].u, -c.n); }
  }
  add('inf', F.garrison * 0.6); add('arc', F.garrison * 0.4);
  return [...m].filter(([, n]) => n > 0.05).map(([k, n]) => [k, Math.round(n * 10) / 10]);
}
function bonusFlank(st: GameState, f: FacId) {
  const F = st.facs[f];
  if (F && !F.boosts.includes('qizheng') && !F.techs.includes('qizheng')) F.boosts.push('qizheng');
}
function mainFac(armies: Army[]): FacId {
  const m = new Map<FacId, number>();
  for (const a of armies) m.set(a.fac, (m.get(a.fac) ?? 0) + size(a));
  return [...m.entries()].sort((a, b) => b[1] - a[1])[0][0];
}



const clampM = (m: number) => Math.max(0, Math.min(100, m));
/** 主将交锋；有人阵亡时返回是谁斩了谁 */
function duel(st: GameState, ga: string | undefined, gd: string | undefined, d: number, c: County, k = 1): { win: string; lose: string } | null {
  const A = char(st, ga), D = char(st, gd);
  if (!A || !D) return null;
  const diff = A.war - D.war;
  if (Math.abs(diff) < 4) return null;
  const [win, lose] = diff > 0 ? [A, D] : [D, A];
  if ((diff > 0 && d < -0.1) || (diff < 0 && d > 0.1)) return null; // 败军之将斩不了人
  const pKill = (Math.abs(diff) - 3) * 0.06 * k;
  if (destined(st, lose.id)) { if (rand(st) < pKill) log(st, `${win.name}于${c.name}击败${lose.name}，${lose.name}突围走脱`); return null; }
  if (rand(st) < pKill) {
    log(st, `${win.name}于${c.name}阵斩${lose.name}`);
    kill(st, lose, '阵亡', true, win.fac);
    st.flags['slain_' + lose.id] = win.id;
    const wf = st.facs[win.fac];
    if (wf) wf.prestige += 5;
    return { win: win.id, lose: lose.id };
  }
  return null;
}

function capture(st: GameState, c: County, by: FacId, attackers: Army[]) {
  const old = c.owner, fo = st.facs[old], fb = st.facs[by], cap = fo?.capital === c.id;
  // 守军撤退
  for (const a of armiesAt(st, c.id).filter((x) => x.fac !== by && !allied(st, x.fac, by))) {
    const back = neighbors(c.id).map((id) => county(st, id)).filter((n) => n.owner === a.fac || allied(st, a.fac, n.owner))
      .sort((x, y) => armiesAt(st, y.id).length - armiesAt(st, x.id).length)[0];
    if (back) { moveArmy(st, a, back.id); a.order = { k: 'hold' }; a.morale = Math.max(0, a.morale - 10); }
    else destroyArmy(st, a, by);
  }
  const { to, how } = take(st, c, by), home = how === 'free' || how === 'friend';
  c.siege = undefined;
  c.queue = [];
  c.governor = undefined;
  c.pop = Math.max(1, c.pop - (home ? 0 : 1));
  c.growth = 0;
  if (!home) c.order = Math.min(c.order, 35);
  if (c.blds.walls) c.blds.walls -= 1;
  for (const a of attackers) { moveArmy(st, a, c.id); a.order = { k: 'hold' }; }
  if (fb) {
    fb.caps += 1;
    fb.prestige += c.kind === 'seat' ? 3 : 1;
    if ((c.blds.walls ?? 0) > 0 || cap) { if (!fb.boosts.includes('gongcheng')) fb.boosts.push('gongcheng'); }
    const loot = mod(st, fb, 'loot');
    if (loot && c.kind === 'seat' && !home) { fb.grain += loot; fb.coin += loot; }
    if (how === 'friend') { fb.prestige += 2; const r = rel(st, by, to); r.opinion = Math.min(100, r.opinion + (c.kind === 'seat' ? 15 : 6)); }
  }
  const was = old !== 'none' ? `（原属${facName(st, old)}）` : '';
  log(st, how === 'free' ? `${facName(st, by)}收复${c.name}` : how === 'friend' ? `${facName(st, by)}攻下${c.name}，交还${facName(st, to)}` : how === 'held' ? `${facName(st, by)}占据${c.name}${was}` : `${facName(st, by)}攻下${c.name}${was}`);
  if (fo) {
    const rest = countiesOf(st, old);
    if (cap) {
      fo.prestige = Math.max(0, fo.prestige - 10);
      const nc = rest.sort((a, b) => (b.kind === 'seat' ? 5 : 0) + b.pop - (a.kind === 'seat' ? 5 : 0) - a.pop)[0];
      if (nc) { fo.capital = nc.id; log(st, `${fo.name}迁治所于${nc.name}`); }
    }
    if (!rest.length) { if (canDrift(st, old)) { confirmAll(st, old); drift(st, old, c.id); } else eliminate(st, old, by); }
  }
}

function destroyArmy(st: GameState, a: Army, by?: FacId) {
  const g = char(st, a.gen);
  if (g && by && st.facs[by]) {
    const ruler = st.facs[g.fac]?.ruler === g.id;
    if (!ruler || rand(st) < 0.5) { seize(st, g, by); log(st, `${g.name}兵败被${facName(st, by)}所擒`); }
  }
  dropArmy(st, a);
}

export function eliminate(st: GameState, f: FacId, by: FacId) {
  const F = st.facs[f];
  if (!F || !F.alive) return;
  F.alive = false;
  homeFall(st, f, by);
  for (const a of st.armies.filter((x) => x.fac === f)) destroyArmy(st, a, by);
  strikeOff(st, f);
  log(st, `${F.name}势力覆灭`);
}

export function canRecruit(st: GameState, f: FacId, cid: string, u: UnitType): string | null {
  const c = county(st, cid);
  const F = st.facs[f];
  if (!F || c.owner !== f) return '不是本方的郡';
  if ((c.rec ?? 0) >= recruitLimit(c)) return '本郡本季已征满';
  if (c.siege && c.siege.p > 0) return '被围攻中';
  const no = whyNoLevy(st, c);
  if (no) return no;
  const k = recruitCost(st, f, u);
  if (F.coin < k.coin) return '钱不足';
  if (F.manpower < k.man) return '兵源不足';
  if (F.iron < k.iron) return '铁不足';
  if (F.horse < k.horse) return '马不足';
  return null;
}
export function recruit(st: GameState, f: FacId, cid: string, u: UnitType, armyId?: string): Army | null {
  if (canRecruit(st, f, cid, u)) return null;
  const F = st.facs[f];
  const c = county(st, cid);
  const k = recruitCost(st, f, u);
  F.coin -= k.coin; F.manpower -= k.man; F.iron -= k.iron; F.horse -= k.horse;
  c.rec = (c.rec ?? 0) + 1;
  let a = armyById(st, armyId);
  if (a && (a.loc !== cid || a.fac !== f || onRoad(a))) a = undefined;
  a ??= st.armies.find((x) => x.loc === cid && x.fac === f && !x.aux && !onRoad(x));
  const fresh = 55 + (c.blds.barracks ? 10 : 0);
  if (!a) {
    a = { id: 'a' + st.nextId++, fac: f, inf: 0, cav: 0, arc: 0, morale: fresh, loc: cid, order: { k: 'hold' } };
    addArmy(st, a);
  }
  const n0 = size(a);
  a.morale = (a.morale * n0 + fresh) / (n0 + 1);
  a[u] += 1;
  return a;
}

export function mergeArmies(st: GameState, into: Army, from: Army) {
  if (into.loc !== from.loc || into.fac !== from.fac || into === from || into.aux?.of !== from.aux?.of) return; // 借来的番兵自成一营
  if ((onRoad(into) || onRoad(from)) && (into.leg?.to !== from.leg?.to || into.leg?.p !== from.leg?.p)) return; // 一个在城里、一个在路上，合不到一处
  const n0 = size(into), n1 = size(from);
  into.morale = (into.morale * n0 + from.morale * n1) / (n0 + n1 || 1);
  into.inf += from.inf; into.cav += from.cav; into.arc += from.arc; joinCorps(into, from);
  if (!into.gen && from.gen) into.gen = from.gen;
  dropArmy(st, from);
}
export function splitArmy(st: GameState, a: Army): Army | null {
  if (size(a) < 2) return null;
  const b: Army = { id: 'a' + st.nextId++, fac: a.fac, inf: a.inf / 2, cav: a.cav / 2, arc: a.arc / 2, morale: a.morale, loc: a.loc, order: { k: 'hold' } };
  if (a.aux) b.aux = { ...a.aux };
  if (a.leg) { b.leg = { ...a.leg }; b.order = { ...a.order }; }
  scaleArmy(a, 0.5);
  if (a.corps) b.corps = a.corps.map((x) => ({ ...x }));
  addArmy(st, b);
  return b;
}

/** 估算某郡的防御力（给 AI 和界面预览用） */
export function defenseEstimate(st: GameState, c: County, attFac: FacId): number {
  const defenders = armiesAt(st, c.id).filter((a) => (a.fac === c.owner || allied(st, a.fac, c.owner)) && !onRoad(a));
  const D = force(st, c.owner, defenders, garrison(st, c));
  let E = strength(st, D, 'def', c).E * corpsEdge(defenders, D.n, 'def', c, { n: 0, cav: 0 }).k * R.defenseBonus * (1 + TERRAIN[c.terrain].def);
  const walls = c.blds.walls ?? 0;
  if (walls) E *= 1 + walls * R.wallBonus * Math.max(0, 1 - mod(st, st.facs[attFac], 'wallPierce'));
  return E * siteDef(c) * (1 + mod(st, st.facs[c.owner], 'def'));
}
export function attackEstimate(st: GameState, armies: Army[], c: County): number {
  if (!armies.length) return 0;
  const A = force(st, armies[0].fac, armies);
  let E = strength(st, A, 'att', c).E * corpsEdge(armies, A.n, 'att', c, { n: 0, cav: 0 }).k * (1 + mod(st, st.facs[armies[0].fac], 'att'));
  const cr = armies.map((a) => crossing(a.loc, c.id)).find((x) => x);
  if (cr) E *= (cr === '海' ? R.sea : cr === '河' || cr === '江' ? R.riverMajor : R.riverMinor) * (1 + mod(st, st.facs[armies[0].fac], 'river'));
  return E;
}
