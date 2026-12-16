// 军事：移动、征兵、战斗（沿用 v1 的阵地宽度、包抄、固守公式，改成按郡结算）
import { OPEN_TERRAIN, TERRAIN, UNITS } from './content';
import { mod, modsOf } from './mods';
import { crossing, neighbors } from './map';
import { PEACE, RULES as R } from './rules';
import type { Army, BattleReport, County, FacId, GameState, Side, UnitType } from './types';
import { addScore, allied, armiesAt, atWar, char, county, countiesOf, facName, hasTrait, log, rand, size, turnOf } from './util';
import { scenarioById } from '../data/scenarios';
import { kill, vacate } from './life';
import { supplyBattle, supplyTick } from './supply';

/** 关隘、营垒的守方加成 */
export const siteDef = (c: County) => (c.kind === 'pass' ? 1 + R.passDef : c.kind === 'fort' ? 1 + R.fortDef : 1);

export function canEnter(st: GameState, a: Army, to: string): 'move' | 'attack' | null {
  if (!neighbors(a.loc).includes(to)) return null;
  const c = county(st, to);
  if (c.owner === a.fac || allied(st, a.fac, c.owner)) return 'move';
  if (c.owner === 'none' || atWar(st, a.fac, c.owner)) return 'attack';
  return null;
}

export function garrison(st: GameState, c: County) {
  const f = st.facs[c.owner];
  let n = R.garrisonBase + c.pop * R.garrisonPerPop + (c.blds.walls ?? 0) * R.garrisonPerWall;
  if (f && f.capital === c.id) n += R.garrisonCapital;
  if (c.kind === 'pass') n += 1.5;
  if (c.kind === 'fort') n += 1;
  if (c.owner === 'none') n = c.kind === 'tribe' ? 3 + c.pop : 1 + c.pop * 0.3;
  if (f?.rebel) n *= 0.5; // 叛军守不住城
  if (f) n *= 1 + mod(st, f, 'garrison');
  return n;
}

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
export function strength(st: GameState, F: Force, role: 'att' | 'def', c: County) {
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
  for (const a of F.armies) { a.inf *= 1 - k; a.cav *= 1 - k; a.arc *= 1 - k; }
}

/** 一个郡上的一场战斗 */
export function battleAt(st: GameState, c: County, attackers: Army[], rep: BattleReport[]): void {
  const attFac = mainFac(attackers);
  const defenders = armiesAt(st, c.id).filter((a) => (a.fac === c.owner || allied(st, a.fac, c.owner)) && a.order.k !== 'attack' && size(a) > 0.05);
  const gar = garrison(st, c);
  const A = force(st, attFac, attackers);
  const D = force(st, c.owner, defenders, gar);
  const fa = st.facs[attFac], fd = st.facs[c.owner];
  const sa = strength(st, A, 'att', c), sd = strength(st, D, 'def', c);
  const mods: { label: string; v: number }[] = [];
  let Ea = sa.E, Ed = sd.E * R.defenseBonus;
  mods.push({ label: '守方', v: R.defenseBonus });
  const tdef = TERRAIN[c.terrain].def;
  if (tdef) { Ed *= 1 + tdef; mods.push({ label: `地形（${TERRAIN[c.terrain].name}）`, v: 1 + tdef }); }
  const walls = c.blds.walls ?? 0;
  if (walls) { const w = 1 + walls * R.wallBonus * Math.max(0, 1 - mod(st, fa, 'wallPierce')); Ed *= w; mods.push({ label: `城墙 ${walls} 级`, v: w }); }
  const sd2 = siteDef(c);
  if (sd2 > 1) { Ed *= sd2; mods.push({ label: c.kind === 'pass' ? '关隘' : '营垒', v: sd2 }); }
  const dm = mod(st, fd, 'def');
  if (dm) { Ed *= 1 + dm; mods.push({ label: '守方方略理念', v: 1 + dm }); }
  const gA = char(st, A.general), gD = char(st, D.general);
  const fromLocs = [...new Set(attackers.map((a) => a.loc))];
  const cr = fromLocs.map((l) => crossing(l, c.id)).find((x) => x);
  if (cr) {
    const k = hasTrait(gA, '水战') ? 1 : cr === '河' || cr === '江' ? R.riverMajor : R.riverMinor;
    Ea *= k; mods.push({ label: hasTrait(gA, '水战') ? `渡${cr}（${gA!.name}善水战）` : `渡${cr}`, v: k });
    if (hasTrait(gD, '水战') && cr === '江') { Ed *= 1.1; mods.push({ label: `${gD!.name}善水战`, v: 1.1 }); }
    const rv = mod(st, fa, 'river');
    if (rv) { Ea *= 1 + rv; mods.push({ label: '舟师', v: 1 + rv }); }
  }
  if (hasTrait(gA, '勇猛')) { Ea *= 1.08; mods.push({ label: `${gA!.name}勇猛`, v: 1.08 }); }
  if (hasTrait(gA, '骑将') && OPEN_TERRAIN.has(c.terrain) && A.cav > 0) { Ea *= 1.1; mods.push({ label: `${gA!.name}善用骑兵`, v: 1.1 }); }
  if (hasTrait(gD, '善守')) { Ed *= 1.15; mods.push({ label: `${gD!.name}善守`, v: 1.15 }); }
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
  // 粮道：上季缺粮的军团打不动
  const spA = supplyBattle(attackers), spD = supplyBattle(defenders);
  if (spA < 0.995) { Ea *= spA; mods.push({ label: '攻方缺粮', v: spA }); }
  if (spD < 0.995 && D.n > 0) { const k = (D.garrison + (D.n - D.garrison) * spD) / D.n; Ed *= k; mods.push({ label: '守方缺粮', v: k }); }
  if (st.mode === 'random') {
    Ea *= 1 + (rand(st) * 2 - 1) * R.variance;
    Ed *= 1 + (rand(st) * 2 - 1) * R.variance;
  }
  const d = (Ea - Ed) / (Ea + Ed || 1);
  const lossA = R.casualtyRate * Ed, lossD = R.casualtyRate * Ea * (D.n > 0 ? 1 : 0);
  applyLoss(A, lossA);
  const gLoss = Math.min(lossD, D.n);
  applyLoss(D, gLoss * (D.n - D.garrison) / (D.n || 1));
  for (const a of attackers) a.morale = Math.max(0, a.morale - R.moraleBattleBase - (d < 0 ? R.moraleLoserExtra * -d : -R.moraleWinner));
  for (const a of defenders) a.morale = Math.max(0, a.morale - R.moraleBattleBase - (d > 0 ? R.moraleLoserExtra * d : -R.moraleWinner));
  // 围城进度
  const prev = c.siege && c.siege.by === attFac ? c.siege.p : 0;
  let p = prev;
  if (d > 0) p += d * R.advanceRate * (1 + mod(st, fa, 'siege')) + (defenders.length ? 0 : 0.3);
  else p = Math.max(0, p + d * 0.5);
  // 围困：兵力不少于守方（含守备）、又没被打得大败，每季都能推进围城
  if (prev > 0 && A.n >= 1.5 * D.n && d > -0.2 && A.n - lossA >= 1.5) { const k = R.siegeStarve * Math.min(2.5, A.n / Math.max(1, D.n)); p += k; mods.push({ label: '围困', v: 1 + k }); }
  c.siege = { by: attFac, p };
  // 斩将：双方主将武力悬殊时，弱者有机会阵亡
  duel(st, A.general, D.general, d, c);
  const won = d > 0 ? attFac : c.owner;
  if (st.facs[won]) {
    st.facs[won].wins += 1;
    if (A.n > sa.W && d > 0 && sa.flank > 1) bonusFlank(st, attFac);
  }
  if (c.owner !== 'none') addScore(st, attFac, c.owner, d > 0 ? R.warScoreBattle : -R.warScoreBattle);
  const captured = p >= 1;
  const side = (F: Force, loss: number, s: { E: number; flank: number }, E: number): Side => ({
    fac: F.fac, armies: F.armies.map((a) => a.id), n: F.n, E, loss, lead: F.lead, general: F.general, flank: s.flank,
  });
  rep.push({ county: c.id, att: side(A, lossA, sa, Ea), def: side(D, gLoss, sd, Ed), d, p: Math.min(1, p), captured, garrison: !defenders.length, mods });
  if (captured) capture(st, c, attFac, attackers);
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

/** 184 年开局里，190 年要割据一方的人物在那之前不会阵亡（史实骨架） */
let DESTINED: Set<string> | null = null;
export function destined(st: GameState, id: string) {
  if (st.scenario !== '184' || st.turn >= turnOf(190, 0)) return false;
  DESTINED ??= new Set(scenarioById('190').facs.map((f) => f.ruler).concat(['caocao', 'liubei', 'sunjian', 'sunce', 'guanyu', 'zhangfei', 'lvbu', 'dongzhuo', 'yuanshao', 'yuanshu']));
  return DESTINED.has(id);
}

function duel(st: GameState, ga: string | undefined, gd: string | undefined, d: number, c: County) {
  const A = char(st, ga), D = char(st, gd);
  if (!A || !D) return;
  const diff = A.war - D.war;
  if (Math.abs(diff) < 4) return;
  const [win, lose] = diff > 0 ? [A, D] : [D, A];
  if ((diff > 0 && d < -0.1) || (diff < 0 && d > 0.1)) return; // 败军之将斩不了人
  const pKill = (Math.abs(diff) - 3) * 0.06;
  if (destined(st, lose.id)) { if (rand(st) < pKill) log(st, `${win.name}于${c.name}击败${lose.name}，${lose.name}突围走脱`); return; }
  if (rand(st) < pKill) {
    log(st, `${win.name}于${c.name}阵斩${lose.name}`);
    kill(st, lose, '阵亡', true, win.fac);
    st.flags['slain_' + lose.id] = win.id;
    const wf = st.facs[win.fac];
    if (wf) wf.prestige += 5;
  }
}

export function capture(st: GameState, c: County, by: FacId, attackers: Army[]) {
  const old = c.owner;
  const fo = st.facs[old], fb = st.facs[by];
  // 守军撤退
  for (const a of armiesAt(st, c.id).filter((x) => x.fac !== by && !allied(st, x.fac, by))) {
    const back = neighbors(c.id).map((id) => county(st, id)).filter((n) => n.owner === a.fac || allied(st, a.fac, n.owner))
      .sort((x, y) => armiesAt(st, y.id).length - armiesAt(st, x.id).length)[0];
    if (back) { a.loc = back.id; a.order = { k: 'hold' }; a.morale = Math.max(0, a.morale - 10); }
    else destroyArmy(st, a, by);
  }
  c.owner = by;
  c.siege = undefined;
  c.queue = [];
  if (c.governor) c.governor = undefined;
  c.pop = Math.max(1, c.pop - 1);
  c.growth = 0;
  c.order = Math.min(c.order, 35);
  c.captured = st.turn;
  if (c.blds.walls) c.blds.walls -= 1;
  for (const a of attackers) { a.loc = c.id; a.order = { k: 'hold' }; }
  if (fb) {
    fb.caps += 1;
    fb.prestige += c.kind === 'seat' ? 3 : 1;
    if ((c.blds.walls ?? 0) > 0 || c.id === fo?.capital) { if (!fb.boosts.includes('gongcheng')) fb.boosts.push('gongcheng'); }
    const loot = mod(st, fb, 'loot');
    if (loot && c.kind === 'seat') { fb.grain += loot; fb.coin += loot; }
    // 宣称之地：攻下即视为故地
    if (fb.claims?.includes(c.jun)) c.core = by;
  }
  if (old !== 'none') addScore(st, by, old, R.warScoreCounty);
  // 威胁：攻城略地让邻国戒惧（讨伐叛军、平定无主之地不算或减半）
  if (fb && !fb.court && !fo?.rebel) fb.threat = (fb.threat ?? 0) + (c.kind === 'seat' ? PEACE.threatSeat : PEACE.threatSite) * (old === 'none' ? 0.5 : 1);
  log(st, `${facName(st, by)}攻下${c.name}${old !== 'none' ? `（原属${facName(st, old)}）` : ''}`);
  if (fo) {
    const rest = countiesOf(st, old);
    if (fo.capital === c.id) {
      fo.prestige = Math.max(0, fo.prestige - 10);
      const nc = rest.sort((a, b) => (b.kind === 'seat' ? 5 : 0) + b.pop - (a.kind === 'seat' ? 5 : 0) - a.pop)[0];
      if (nc) { fo.capital = nc.id; log(st, `${fo.name}迁治所于${nc.name}`); }
    }
    if (!rest.length) eliminate(st, old, by);
  }
}

export function destroyArmy(st: GameState, a: Army, by?: FacId) {
  const g = char(st, a.gen);
  if (g && by && st.facs[by]) {
    const ruler = st.facs[a.fac]?.ruler === g.id;
    if (!ruler || rand(st) < 0.5) { g.status = 'captive'; g.captor = by; g.capturedAt = st.turn; vacate(st, g.id); log(st, `${g.name}兵败被${facName(st, by)}所擒`); }
  }
  st.armies = st.armies.filter((x) => x !== a);
}

export function eliminate(st: GameState, f: FacId, by: FacId) {
  const F = st.facs[f];
  if (!F || !F.alive) return;
  F.alive = false;
  for (const a of st.armies.filter((x) => x.fac === f)) destroyArmy(st, a, by);
  for (const ch of st.chars) if (ch.fac === f && ch.status === 'active') { ch.fac = 'none'; ch.status = 'free'; }
  for (const k of Object.keys(st.rels)) if (k.split('|').includes(f)) { st.rels[k].war = false; st.rels[k].ally = false; }
  for (const o of Object.values(st.facs)) if (o.overlord === f) o.overlord = undefined;
  F.overlord = undefined;
  log(st, `${F.name}势力覆灭`);
}

/** 移动与战斗。返回战报 */
export function resolveMilitary(st: GameState): BattleReport[] {
  const rep: BattleReport[] = [];
  // 移动
  for (const a of st.armies) {
    if (a.order.k === 'move') {
      const how = canEnter(st, a, a.order.to);
      if (how === 'move') a.loc = a.order.to;
      a.order = how === 'attack' ? { k: 'attack', to: a.order.to } : { k: 'hold' };
    }
  }
  // 进攻：按目标郡分组
  const byTarget = new Map<string, Army[]>();
  for (const a of st.armies) {
    if (a.order.k !== 'attack') continue;
    const how = canEnter(st, a, a.order.to);
    if (how !== 'attack' || size(a) < 0.3 || a.morale < 15) {
      if (how === 'move' && a.morale >= 15) a.loc = a.order.to;
      a.order = { k: 'hold' };
      continue;
    }
    const arr = byTarget.get(a.order.to) ?? [];
    arr.push(a);
    byTarget.set(a.order.to, arr);
  }
  const targets = [...byTarget.keys()].sort();
  for (const t of targets) {
    const c = county(st, t);
    const atk = byTarget.get(t)!.filter((a) => st.armies.includes(a) && a.order.k === 'attack' && (c.owner === 'none' || atWar(st, a.fac, c.owner)));
    if (!atk.length) continue;
    battleAt(st, c, atk, rep);
  }
  // 没被攻打的郡，围城进度消退
  for (const c of st.counties) {
    if (c.siege && !byTarget.has(c.id)) { c.siege.p -= 0.25; if (c.siege.p <= 0) c.siege = undefined; }
  }
  // 粮道补给结算（缺粮的逃散、掉士气）
  supplyTick(st);
  // 清理覆灭的军团、恢复士气
  st.armies = st.armies.filter((a) => size(a) >= 0.15);
  const fought = new Set(rep.flatMap((b) => [...b.att.armies, ...b.def.armies]));
  for (const a of st.armies) {
    if (fought.has(a.id)) continue;
    const f = st.facs[a.fac];
    const regen = R.moraleRegen + mod(st, f, 'moraleRegen');
    const home = county(st, a.loc)?.owner === a.fac;
    a.morale = Math.min(100, a.morale + (home ? regen : regen / 2));
  }
  return rep;
}

/** 征兵：在自己的郡征一营 */
export function recruitCost(st: GameState, f: FacId, u: UnitType) {
  const F = st.facs[f];
  const d = UNITS[u];
  return { coin: Math.round(d.coin * Math.max(0.3, 1 + mod(st, F, 'recruit'))), man: 1, iron: d.iron, horse: d.horse };
}
export function recruitLimit(c: County) { return R.recruitPerCounty + (c.blds.barracks ?? 0); }
export function canRecruit(st: GameState, f: FacId, cid: string, u: UnitType): string | null {
  const c = county(st, cid);
  const F = st.facs[f];
  if (!F || c.owner !== f) return '不是本方的郡';
  if ((c.rec ?? 0) >= recruitLimit(c)) return '本郡本季已征满';
  if (c.siege && c.siege.p > 0) return '被围攻中';
  const k = recruitCost(st, f, u);
  if (F.coin < k.coin) return '钱不够';
  if (F.manpower < k.man) return '兵源不够';
  if (F.iron < k.iron) return '铁不够';
  if (F.horse < k.horse) return '马不够';
  return null;
}
export function recruit(st: GameState, f: FacId, cid: string, u: UnitType, armyId?: string): Army | null {
  if (canRecruit(st, f, cid, u)) return null;
  const F = st.facs[f];
  const c = county(st, cid);
  const k = recruitCost(st, f, u);
  F.coin -= k.coin; F.manpower -= k.man; F.iron -= k.iron; F.horse -= k.horse;
  c.rec = (c.rec ?? 0) + 1;
  let a = armyId ? st.armies.find((x) => x.id === armyId && x.loc === cid && x.fac === f) : undefined;
  a ??= st.armies.find((x) => x.loc === cid && x.fac === f);
  const fresh = 55 + (c.blds.barracks ? 10 : 0);
  if (!a) {
    a = { id: 'a' + st.nextId++, fac: f, inf: 0, cav: 0, arc: 0, morale: fresh, loc: cid, order: { k: 'hold' } };
    st.armies.push(a);
  }
  const n0 = size(a);
  a.morale = (a.morale * n0 + fresh) / (n0 + 1);
  a[u] += 1;
  return a;
}

export function mergeArmies(st: GameState, into: Army, from: Army) {
  if (into.loc !== from.loc || into.fac !== from.fac || into === from) return;
  const n0 = size(into), n1 = size(from);
  into.morale = (into.morale * n0 + from.morale * n1) / (n0 + n1 || 1);
  into.inf += from.inf; into.cav += from.cav; into.arc += from.arc;
  if (!into.gen && from.gen) into.gen = from.gen;
  st.armies = st.armies.filter((x) => x !== from);
}
export function splitArmy(st: GameState, a: Army): Army | null {
  if (size(a) < 2) return null;
  const b: Army = { id: 'a' + st.nextId++, fac: a.fac, inf: a.inf / 2, cav: a.cav / 2, arc: a.arc / 2, morale: a.morale, loc: a.loc, order: { k: 'hold' } };
  a.inf /= 2; a.cav /= 2; a.arc /= 2;
  st.armies.push(b);
  return b;
}

/** 估算某郡的防御力（给 AI 和界面预览用） */
export function defenseEstimate(st: GameState, c: County, attFac: FacId): number {
  const defenders = armiesAt(st, c.id).filter((a) => a.fac === c.owner || allied(st, a.fac, c.owner));
  const D = force(st, c.owner, defenders, garrison(st, c));
  let E = strength(st, D, 'def', c).E * R.defenseBonus * (1 + TERRAIN[c.terrain].def);
  const walls = c.blds.walls ?? 0;
  if (walls) E *= 1 + walls * R.wallBonus * Math.max(0, 1 - mod(st, st.facs[attFac], 'wallPierce'));
  return E * siteDef(c) * (1 + mod(st, st.facs[c.owner], 'def'));
}
export function attackEstimate(st: GameState, armies: Army[], c: County): number {
  if (!armies.length) return 0;
  const A = force(st, armies[0].fac, armies);
  let E = strength(st, A, 'att', c).E * (1 + mod(st, st.facs[armies[0].fac], 'att'));
  const cr = armies.map((a) => crossing(a.loc, c.id)).find((x) => x);
  if (cr) E *= (cr === '河' || cr === '江' ? R.riverMajor : R.riverMinor) * (1 + mod(st, st.facs[armies[0].fac], 'river'));
  return E;
}
export { force };
