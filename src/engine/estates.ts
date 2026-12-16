// 世家豪族与政令：五个集团各有影响力和好感，政令让一些人高兴、一些人不满。
// 好感每季向“目标好感”回归一成二；赏赐、借重、抑制和新政会立刻拉动好感。
// 拥戴给加成、不满给减益（mods.ts 按影响力缩放），怨望的集团会闹事。
import { CLAN_ALIAS, DEFAULT_POLICY, EST, EST_IDS, ORIGIN, POL_CATS, POL_COOLDOWN, POL_RAMP, POLICY, POLICIES, surnameOf, tierOf, type EstId, type PolCat, type PolDef } from './estdata';
import { incomeFrom, ledger } from './econ';
import type { EventDef } from './evkit';
import { heirCandidates, vacate } from './life';
import { dropMods } from './mods';
import { neighbors } from './map';
import type { Army, Character, FacId, Faction, GameState } from './types';
import { armiesOf, atWar, char, countiesOf, county, enemiesOf, hasTrait, log, rand, size, yearOf } from './util';

export const estatesOn = (F: Faction | undefined) => !!F && F.alive && !F.court && !F.rebel;
export const polOf = (F: Faction, cat: PolCat): string => F.policies?.[cat]?.id ?? DEFAULT_POLICY[cat];

// —— 人物出身 ——
function isKin(st: GameState, ch: Character, rulerId: string): boolean {
  const R0 = char(st, rulerId);
  if (!R0 || R0.id === ch.id) return false;
  if (ch.father === R0.id || R0.father === ch.id || (!!ch.father && ch.father === R0.father)) return true;
  if (ch.inlaw === R0.id || ch.adopted === R0.id) return true;
  const a = surnameOf(ch.name), b = surnameOf(R0.name);
  return a === b || !!CLAN_ALIAS[b]?.includes(a);
}
/** 人物属于哪个集团：道门、主公宗亲姻亲、史有明文的出身，其余按文武才具推断 */
export function estateOf(st: GameState, ch: Character): EstId {
  const o = ORIGIN[ch.id];
  if (o === 'daomen') return o;
  const F = st.facs[ch.fac];
  if (F && F.ruler !== ch.id && isKin(st, ch, F.ruler)) return 'waiqi';
  if (o) return o;
  const civ = ch.pol + ch.wit, mil = ch.lead + ch.war;
  if (civ >= mil + 4) return ch.pol >= 11 || ch.wit >= 13 ? 'shizu' : 'haoqiang';
  if (ch.lead >= 10 || ch.war >= 12) return 'jiangmen';
  return 'haoqiang';
}

/** 本势力任职（主将、太守、军师、长史）的人物 */
function postHolders(st: GameState, f: FacId): Set<string> {
  const F = st.facs[f];
  const s = new Set<string>();
  for (const a of st.armies) if (a.fac === f && a.gen) s.add(a.gen);
  for (const c of st.counties) if (c.owner === f && c.governor) s.add(c.governor);
  if (F.advisor) s.add(F.advisor);
  if (F.steward) s.add(F.steward);
  return s;
}
const members = (st: GameState, f: FacId) => st.chars.filter((c) => c.fac === f && c.status === 'active' && c.id !== st.facs[f].ruler);
/** 一家的人物与出身、任职，一季内共用 */
interface Ctx { posts: Set<string>; mem: { ch: Character; g: EstId }[] }
function ctxOf(st: GameState, f: FacId): Ctx {
  const posts = postHolders(st, f);
  return { posts, mem: members(st, f).map((ch) => ({ ch, g: estateOf(st, ch) })) };
}

// —— 影响力 ——
export function cloutParts(st: GameState, f: FacId, ctx = ctxOf(st, f)): Record<EstId, number> {
  const F = st.facs[f];
  const r: Record<EstId, number> = { shizu: 4, haoqiang: 4, jiangmen: 3, waiqi: 2, daomen: 1 };
  for (const c of countiesOf(st, f)) {
    r.shizu += 0.1 + ((c.blds.academy ?? 0) + (c.blds.office ?? 0)) * 0.25;
    r.haoqiang += 0.4 + c.pop * 0.06 + (c.blds.office ? 0 : 0.3) + (c.order < 50 ? 0.5 : 0);
    r.daomen += 0.08 + (c.order < 45 ? (45 - c.order) / 15 : 0);
  }
  r.shizu += F.legit / 25;
  for (const { ch, g } of ctx.mem) {
    const w = (0.5 + Math.max(ch.lead, ch.war, ch.wit, ch.pol) / 10) * (ctx.posts.has(ch.id) ? 1.5 : 1);
    r[g] += g === 'waiqi' || g === 'daomen' ? w * 1.3 : w;
  }
  for (const a of armiesOf(st, f)) r.jiangmen += size(a) * 0.2;
  if (enemiesOf(st, f).length) r.jiangmen += 2;
  r.waiqi += F.rank * 1.5;
  for (const c of POL_CATS) {
    const p = POLICY[polOf(F, c.id)];
    for (const [g, k] of Object.entries(p?.clout ?? {}) as [EstId, number][]) r[g] *= k;
  }
  for (const g of EST_IDS) if ((F.estates?.[g]?.curb ?? 0) > st.turn) r[g] *= 0.6;
  return r;
}
export function refreshShares(st: GameState, F: Faction, ctx?: Ctx) {
  const r = cloutParts(st, F.id, ctx);
  const sum = EST_IDS.reduce((s, g) => s + r[g], 0) || 1;
  F.estates ??= {};
  for (const g of EST_IDS) {
    const E = (F.estates[g] ??= { app: 0, sh: 0.2 });
    E.sh = r[g] / sum;
  }
}

// —— 好感 ——
export function estateTarget(st: GameState, f: FacId, g: EstId, ctx = ctxOf(st, f)): { v: number; parts: { label: string; v: number }[] } {
  const F = st.facs[f];
  const E = F.estates?.[g];
  const parts: { label: string; v: number }[] = [];
  for (const c of POL_CATS) {
    const p = POLICY[polOf(F, c.id)];
    const v = p?.likes[g];
    if (v) parts.push({ label: `「${p.name}」`, v });
  }
  const ruler = char(st, F.ruler);
  if (ruler) {
    if (estateOf(st, ruler) === g) parts.push({ label: '主公出身', v: 10 });
    if (hasTrait(ruler, '仁德') && (g === 'daomen' || g === 'haoqiang')) parts.push({ label: '主公仁德', v: 5 });
    if (hasTrait(ruler, '多疑') && (g === 'shizu' || g === 'jiangmen')) parts.push({ label: '主公多疑', v: -5 });
  }
  const n = ctx.mem.filter((m) => m.g === g && ctx.posts.has(m.ch.id)).length;
  if (n) parts.push({ label: `${n} 人任职`, v: Math.min(8, Math.round(n * 1.5)) });
  else if ((E?.sh ?? 0) >= 0.15) parts.push({ label: '朝中无人', v: -5 });
  const seats = countiesOf(st, f).filter((c) => c.kind === 'seat').length;
  const greed = Math.min(12, Math.round(seats / 4));
  if (greed) parts.push({ label: '家大业大，所求日增', v: -greed });
  const sh = E?.sh ?? 0.2;
  if (sh > 0.3) parts.push({ label: '势大难制', v: -Math.round((sh - 0.3) * 80) });
  if (g === 'shizu') {
    const lg = Math.round((F.legit - 50) / 5);
    if (lg) parts.push({ label: '名分', v: lg });
    if (st.flags.emperor === f) parts.push({ label: '奉天子', v: 5 });
  } else if (g === 'haoqiang') {
    if (F.exhaustion > 20) parts.push({ label: '兵役繁重', v: -Math.round((F.exhaustion - 20) / 4) });
  } else if (g === 'jiangmen') {
    if (enemiesOf(st, f).length) parts.push({ label: '用武之时', v: 5 });
    else if ((F.calm ?? 0) > 16) parts.push({ label: '马放南山', v: -8 });
  } else if (g === 'waiqi') {
    const h = char(st, F.heir);
    if (h && h.status === 'active' && h.fac === f) parts.push({ label: '储位已定', v: 5 });
    else if (ruler && !heirCandidates(st, f, ruler.id).length) parts.push({ label: '国本未定', v: -8 });
    if (F.rank) parts.push({ label: '封爵', v: 3 * F.rank });
  } else if (g === 'daomen') {
    if (F.grain <= 0) parts.push({ label: '饥馑', v: -10 });
  }
  if ((E?.curb ?? 0) > st.turn) parts.push({ label: '受抑', v: -15 });
  return { v: Math.round(parts.reduce((s, p) => s + p.v, 0)), parts };
}

/** 开局政令：按人物与年代 */
function initPolicies(st: GameState, F: Faction) {
  const y = yearOf(st.turn);
  const p: Faction['policies'] = {};
  const r = F.ruler;
  if (r === 'caocao' && y >= 196) p.land = { id: 'tuntian', at: -99 };
  if (r === 'zhanglu' || F.id === 'zhanglu') p.faith = { id: 'rongdao', at: -99 };
  if (r === 'sunce' || r === 'sunquan') p.army = { id: 'buqu', at: -99 };
  F.policies = p;
}
export function ensureEstates(st: GameState, F: Faction) {
  if (!estatesOn(F)) return;
  if (!F.income) F.income = incomeFrom(ledger(st, F.id).rep);
  if (!F.policies) initPolicies(st, F);
  if (!F.estates || EST_IDS.some((g) => !F.estates![g])) {
    const ctx = ctxOf(st, F.id);
    refreshShares(st, F, ctx);
    for (const g of EST_IDS) F.estates![g]!.app = estateTarget(st, F.id, g, ctx).v;
    dropMods(F);
  }
}

const DRIFT = 0.12;
const clampApp = (v: number) => Math.max(-100, Math.min(100, v));
/** 每季：影响力、好感回归、电脑势力的集团闹事 */
export function estateTick(st: GameState) {
  for (const F of Object.values(st.facs)) {
    if (!estatesOn(F)) continue;
    ensureEstates(st, F);
    F.calm = enemiesOf(st, F.id).length ? 0 : (F.calm ?? 0) + 1;
    const ctx = ctxOf(st, F.id);
    refreshShares(st, F, ctx);
    for (const g of EST_IDS) {
      const E = F.estates![g]!;
      E.app = clampApp(E.app + (estateTarget(st, F.id, g, ctx).v - E.app) * DRIFT);
    }
    dropMods(F);
    if (F.id === st.player) continue; // 玩家的由事件 estate_crisis 处理
    const g = crisisCandidate(st, F);
    if (g && rand(st) < CRISIS_P) {
      if (canConcede(st, F.id, g)) concede(st, F.id, g);
      else refuse(st, F.id, g);
    }
  }
}

// —— 花费 ——
export function incomeOf(st: GameState, F: Faction): { coin: number; grain: number; sci?: number } {
  return F.income ?? { coin: 20, grain: 30, sci: 5 };
}
export function giftCost(st: GameState, f: FacId, g: EstId): { coin: number; grain: number } {
  const inc = incomeOf(st, st.facs[f]);
  return EST[g].giftRes === 'grain' ? { coin: 0, grain: Math.round(25 + inc.grain * 1.0) } : { coin: Math.round(15 + inc.coin * 1.0), grain: 0 };
}
export function policyCost(st: GameState, f: FacId): number {
  return Math.round(40 + incomeOf(st, st.facs[f]).coin * 2);
}
const afford = (F: Faction, c: { coin: number; grain: number }, k = 1) => F.coin >= c.coin * k && F.grain >= c.grain * k;
const pay = (F: Faction, c: { coin: number; grain: number }, k = 1) => { F.coin -= Math.round(c.coin * k); F.grain -= Math.round(c.grain * k); };

// —— 赏赐、借重、抑制 ——
export const GIFT_APP = 25, GIFT_CD = 4, ASK_APP = 15, ASK_CD = 8, ASK_MIN = 0, CURB_APP = 25, CURB_TURNS = 16, CURB_LEGIT = 8;
export function whyGift(st: GameState, f: FacId, g: EstId): string | null {
  const F = st.facs[f], E = F.estates?.[g];
  if (!E) return '无此集团';
  if (E.gift !== undefined && st.turn - E.gift < GIFT_CD) return `${GIFT_CD - (st.turn - E.gift)} 季后可再赏`;
  if (E.app >= 95) return '已极尽恩宠';
  if (!afford(F, giftCost(st, f, g))) return EST[g].giftRes === 'grain' ? '粮不够' : '钱不够';
  return null;
}
export function gift(st: GameState, f: FacId, g: EstId) {
  const F = st.facs[f], E = F.estates![g]!;
  pay(F, giftCost(st, f, g));
  E.app = clampApp(E.app + GIFT_APP);
  E.gift = st.turn;
  dropMods(F);
  if (f === st.player) log(st, `${EST[g].giftName}：${EST[g].name}好感 +${GIFT_APP}`);
}
export function whyAsk(st: GameState, f: FacId, g: EstId): string | null {
  const F = st.facs[f], E = F.estates?.[g];
  if (!E) return '无此集团';
  if (E.ask !== undefined && st.turn - E.ask < ASK_CD) return `${ASK_CD - (st.turn - E.ask)} 季后可再求`;
  if (E.app < ASK_MIN) return `好感不足（要 ${ASK_MIN} 以上）`;
  return null;
}
export function ask(st: GameState, f: FacId, g: EstId): string {
  const F = st.facs[f], E = F.estates![g]!;
  const inc = incomeOf(st, F);
  let msg = '';
  if (g === 'shizu') {
    const sci = Math.round(Math.max(20, 4 * (inc.sci ?? 5)));
    F.sci += sci;
    const own = new Set(countiesOf(st, f).map((c) => c.id));
    const sage = st.chars.filter((c) => c.status === 'free' && c.loc && own.has(c.loc)).sort((a, b) => b.pol + b.wit - a.pol - a.wit)[0];
    if (sage) { sage.fac = f; sage.status = 'active'; sage.loyalty = 60; sage.loc = undefined; }
    msg = `学 +${sci}${sage ? `，${sage.name}应辟出仕` : ''}`;
  } else if (g === 'haoqiang') {
    const c = Math.round(Math.max(30, inc.coin * 3)), gr = Math.round(Math.max(50, inc.grain * 3));
    F.coin += c; F.grain += gr;
    msg = `钱 +${c}，粮 +${gr}`;
  } else if (g === 'jiangmen') {
    const n = Math.min(6, 2 + Math.floor(countiesOf(st, f).filter((c) => c.kind === 'seat').length / 6));
    const loc = county(st, F.capital)?.owner === f ? F.capital : countiesOf(st, f)[0]?.id;
    if (loc) st.armies.push({ id: 'a' + st.nextId++, fac: f, inf: n, cav: 0, arc: 0, morale: 70, loc, order: { k: 'hold' } });
    msg = `${loc ? county(st, loc).name : ''}立得步军 ${n} 营`;
  } else if (g === 'waiqi') {
    F.legit = Math.min(100, F.legit + 8); F.prestige += 10;
    msg = '大义 +8，名望 +10';
  } else {
    for (const c of countiesOf(st, f)) c.order = Math.min(100, c.order + 8);
    msg = '各郡民心 +8';
  }
  E.app = clampApp(E.app - ASK_APP);
  E.ask = st.turn;
  dropMods(F);
  if (f === st.player) log(st, `${EST[g].ask.name}：${msg}；${EST[g].name}好感 −${ASK_APP}`);
  return msg;
}
export function whyCurb(st: GameState, f: FacId, g: EstId): string | null {
  const F = st.facs[f], E = F.estates?.[g];
  if (!E) return '无此集团';
  if ((E.curb ?? 0) > st.turn) return `受抑中（还有 ${E.curb! - st.turn} 季）`;
  if (F.legit < CURB_LEGIT) return `大义不足 ${CURB_LEGIT}`;
  return null;
}
export function curb(st: GameState, f: FacId, g: EstId) {
  const F = st.facs[f], E = F.estates![g]!;
  F.legit -= CURB_LEGIT;
  E.curb = st.turn + CURB_TURNS;
  E.app = clampApp(E.app - CURB_APP);
  refreshShares(st, F);
  dropMods(F);
  if (f === st.player) log(st, `抑制${EST[g].name}：影响力 −40%（${CURB_TURNS} 季），好感 −${CURB_APP}`);
}

// —— 闹事 ——
export const CRISIS_P = 0.12, CRISIS_CD = 12, CRISIS_SHARE = 0.12, CONCEDE_K = 1.5;
export function crisisCandidate(st: GameState, F: Faction): EstId | null {
  let best: EstId | null = null;
  for (const g of EST_IDS) {
    const E = F.estates?.[g];
    if (!E || tierOf(E.app) !== 'rebel' || E.sh < CRISIS_SHARE) continue;
    if (E.crisis !== undefined && st.turn - E.crisis < CRISIS_CD) continue;
    if (!best || E.app < F.estates![best]!.app) best = g;
  }
  return best;
}
export const canConcede = (st: GameState, f: FacId, g: EstId) => afford(st.facs[f], giftCost(st, f, g), CONCEDE_K);
export function concede(st: GameState, f: FacId, g: EstId) {
  const F = st.facs[f], E = F.estates![g]!;
  pay(F, giftCost(st, f, g), CONCEDE_K);
  E.app = clampApp(E.app + 40);
  E.crisis = st.turn;
  dropMods(F);
  if (f === st.player) log(st, `${EST[g].crisis.title}：让步安抚，${EST[g].name}好感 +40`);
}
/** 拒不让步：集团闹事 */
export function refuse(st: GameState, f: FacId, g: EstId): string {
  const F = st.facs[f], E = F.estates![g]!;
  let msg = '';
  const lowest = () => countiesOf(st, f).filter((c) => c.id !== F.capital && c.kind !== 'pass' && c.kind !== 'fort').sort((a, b) => a.order - b.order)[0];
  const secede = (c: NonNullable<ReturnType<typeof lowest>>) => {
    c.owner = 'none'; c.governor = undefined; c.siege = undefined; c.queue = []; c.order = 40; c.captured = st.turn;
  };
  if (g === 'shizu') {
    const leave = members(st, f).filter((c) => estateOf(st, c) === 'shizu').sort((a, b) => a.loyalty - b.loyalty).slice(0, 2);
    for (const c of leave) { vacate(st, c.id); c.fac = 'none'; c.status = 'free'; c.loc = F.capital; }
    F.sci = Math.round(F.sci * 0.7);
    F.legit = Math.max(0, F.legit - 5);
    msg = leave.length ? `${leave.map((c) => c.name).join('、')}挂冠而去` : '名士裹足不前';
  } else if (g === 'haoqiang') {
    const c = lowest();
    if (c) { secede(c); msg = `${c.name}大姓据坞自守`; } else { F.coin = Math.round(F.coin * 0.7); msg = '大姓抗租，府库三成落空'; }
  } else if (g === 'jiangmen') {
    const gens = st.armies.filter((a) => a.fac === f && a.gen).map((a) => char(st, a.gen)!).filter((c) => c && c.id !== F.ruler && estateOf(st, c) !== 'waiqi').sort((a, b) => a.loyalty - b.loyalty);
    const who = gens[0];
    const to = enemiesOf(st, f)[0];
    if (who) {
      const a = st.armies.find((x) => x.gen === who.id)!;
      if (to) { defectTo(st, who, a, to); msg = `${who.name}带兵投奔${st.facs[to].name}`; }
      else { vacate(st, who.id); st.armies = st.armies.filter((x) => x !== a); who.fac = 'none'; who.status = 'free'; who.loc = a.loc; msg = `${who.name}拥兵散去`; }
    }
    for (const a of armiesOf(st, f)) a.morale = Math.max(0, a.morale - 15);
    msg = (msg ? msg + '；' : '') + '全军士气 −15';
  } else if (g === 'waiqi') {
    F.legit = Math.max(0, F.legit - 10); F.prestige -= 15;
    for (const c of members(st, f)) if (estateOf(st, c) === 'waiqi') c.loyalty = Math.max(0, c.loyalty - 20);
    msg = '大义 −10，名望 −15，宗亲离心';
  } else {
    const c = lowest();
    if (c) {
      secede(c);
      for (const n of neighbors(c.id)) { const x = county(st, n); if (x?.owner === f) x.order = Math.max(0, x.order - 15); }
      msg = `${c.name}信众起事`;
    }
    F.manpower = Math.round(F.manpower * 0.8);
    msg = (msg ? msg + '，' : '') + '兵源 −20%';
  }
  E.app = clampApp(E.app + 20);
  E.crisis = st.turn;
  dropMods(F);
  log(st, `${st.facs[f].name}${EST[g].crisis.title}：${msg}`);
  return msg;
}
function defectTo(st: GameState, ch: Character, a: Army, to: FacId) {
  vacate(st, ch.id);
  ch.fac = to; ch.loyalty = 55; ch.titled = false;
  a.fac = to; a.order = { k: 'hold' }; a.gen = ch.id;
  const loc = county(st, a.loc);
  if (loc.owner !== to) {
    const own = countiesOf(st, to).sort((x, y) => Math.hypot(x.lon - loc.lon, x.lat - loc.lat) - Math.hypot(y.lon - loc.lon, y.lat - loc.lat))[0];
    if (own) a.loc = own.id; else st.armies = st.armies.filter((x) => x !== a);
  }
}

// —— 政令 ——
export function whyPolicy(st: GameState, f: FacId, id: string): string | null {
  const F = st.facs[f], p = POLICY[id];
  if (!p) return '无此政令';
  if (polOf(F, p.cat) === id) return '现行';
  if (p.year && yearOf(st.turn) < p.year) return `${p.year} 年后可行`;
  const cur = F.policies?.[p.cat];
  if (cur && cur.at >= 0 && st.turn - cur.at < POL_COOLDOWN) return `新政初行，${POL_COOLDOWN - (st.turn - cur.at)} 季内不宜再改`;
  if (F.coin < policyCost(st, f)) return '钱不够';
  return null;
}
/** 推行政令；free 为事件推行，不花钱 */
export function setPolicy(st: GameState, f: FacId, id: string, free = false) {
  const F = st.facs[f], p = POLICY[id];
  ensureEstates(st, F);
  const old = POLICY[polOf(F, p.cat)];
  if (!free) F.coin -= policyCost(st, f);
  F.policies![p.cat] = { id, at: st.turn };
  // 消息一出，好感先动一半，其余随季回归
  for (const g of EST_IDS) {
    const d = (p.likes[g] ?? 0) - (old?.likes[g] ?? 0);
    if (d) F.estates![g]!.app = clampApp(F.estates![g]!.app + d * 0.5);
  }
  refreshShares(st, F);
  dropMods(F);
  if (f === st.player) log(st, `推行政令「${p.name}」`);
}
export const policyRamp = (st: GameState, F: Faction, cat: PolCat) => { const P = F.policies?.[cat]; return P ? Math.max(0, Math.min(1, (st.turn - P.at) / POL_RAMP)) : 1; };

// —— 电脑 ——
const AI_BIAS: Record<string, Partial<Record<string, number>>> = {
  caocao: { tuntian: 10, weicai: 6, hudiao: 4, jinsi: 3 }, caopi: { jiupin: 8, tuntian: 6 }, caorui: { jiupin: 6, tuntian: 4 },
  sunquan: { buqu: 6, tuntian: 3 }, sunce: { buqu: 6 }, liubei: { qingyao: 4 }, liushan: { tuntian: 3 }, zhugeliang: { tuntian: 4, yantie: 4 },
  zhanglu: { rongdao: 12 }, yuanshao: { chaju: 4, mingtian: 4 }, liubiao: { zunru: 4, qingyao: 3 }, simayi: { jiupin: 6, tuntian: 4 },
};
function policyScore(st: GameState, F: Faction, p: PolDef): number {
  let v = p.ai + (AI_BIAS[F.ruler]?.[p.id] ?? 0);
  for (const g of EST_IDS) {
    const E = F.estates?.[g];
    const like = p.likes[g] ?? 0;
    if (!like || !E) continue;
    const w = Math.max(0.3, Math.min(2, E.sh * 5)) * (E.app < -20 ? 0.6 : 0.4);
    v += like * w;
  }
  return v;
}
export function aiEstates(st: GameState, f: FacId) {
  const F = st.facs[f];
  if (!estatesOn(F)) return;
  ensureEstates(st, F);
  // 政令：每 6 季想一次
  if ((st.turn + f.length) % 6 === 0) {
    for (const c of POL_CATS) {
      const cur = POLICY[polOf(F, c.id)];
      const opts = POLICIES.filter((p) => p.cat === c.id && p.id !== cur.id && !whyPolicy(st, f, p.id));
      if (!opts.length) continue;
      const base = policyScore(st, F, cur);
      const best = opts.map((p) => ({ p, v: policyScore(st, F, p) })).sort((a, b) => b.v - a.v)[0];
      if (best.v - base >= 6 && F.coin >= policyCost(st, f) * 1.5) { setPolicy(st, f, best.p.id); break; }
    }
  }
  // 安抚：影响大又不满的先赏；太富了就挑好感最低的赏
  const gs = EST_IDS.map((g) => ({ g, E: F.estates![g]! }));
  const sore = gs.filter(({ E }) => E.sh >= 0.1 && E.app < 0).sort((a, b) => a.E.app - b.E.app)[0];
  if (sore && !whyGift(st, f, sore.g) && afford(F, giftCost(st, f, sore.g), sore.E.app < -40 ? 1.5 : 3)) gift(st, f, sore.g);
  else {
    // 钱越多越舍得赏：存钱够 6 次赏赐就赏好感 45 以下的，够 15 次就赏到 75
    const k = afford(F, giftCost(st, f, 'shizu'), 15) ? 75 : 45;
    const low = gs.filter(({ E }) => E.app < k).sort((a, b) => b.E.sh - a.E.sh).find(({ g }) => !whyGift(st, f, g));
    if (low && afford(F, giftCost(st, f, low.g), 6)) gift(st, f, low.g);
  }
  // 借重：缺钱找豪强，打仗缺兵找将门
  const hq = F.estates!.haoqiang!, jm = F.estates!.jiangmen!;
  if (F.coin < 40 && hq.app >= 15 && !whyAsk(st, f, 'haoqiang')) ask(st, f, 'haoqiang');
  else if (enemiesOf(st, f).length && F.manpower < 5 && jm.app >= 15 && !whyAsk(st, f, 'jiangmen')) ask(st, f, 'jiangmen');
  // 抑制：势大又怨望的
  for (const { g, E } of gs) if (E.app <= -55 && E.sh >= 0.3 && F.legit >= 30 && !whyCurb(st, f, g)) { curb(st, f, g); break; }
}

// —— 事件 ——
const facRuledBy = (st: GameState, id: string): FacId | null => { const c = char(st, id); return c && c.status === 'active' && st.facs[c.fac]?.alive && st.facs[c.fac].ruler === id ? c.fac : null; };
export const ESTATE_EVENTS: EventDef[] = [
  {
    id: 'estate_crisis', repeat: true,
    who: (st) => st.player,
    when: (st, f) => estatesOn(st.facs[f]) && !!crisisCandidate(st, st.facs[f]) && rand(st) < CRISIS_P,
    make: (st, f) => {
      const F = st.facs[f];
      const g = crisisCandidate(st, F)!;
      F.estates![g]!.crisis = st.turn;
      const c = giftCost(st, f, g);
      const cost = EST[g].giftRes === 'grain' ? `粮 −${Math.round(c.grain * CONCEDE_K)}` : `钱 −${Math.round(c.coin * CONCEDE_K)}`;
      return {
        title: EST[g].crisis.title, portrait: EST[g].name, data: { g },
        body: `${EST[g].crisis.text}（${EST[g].name}好感 ${Math.round(F.estates![g]!.app)}，影响力 ${Math.round(F.estates![g]!.sh * 100)}%）`,
        options: [
          { id: 'concede', label: `${EST[g].giftName}，好言抚慰`, effects: [cost, `${EST[g].name}好感 +40`], disabled: canConcede(st, f, g) ? undefined : EST[g].giftRes === 'grain' ? '粮不够' : '钱不够' },
          { id: 'refuse', label: '置之不理', effects: [EST[g].crisis.refuse, `${EST[g].name}好感 +20（怨气稍泄）`] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const g = String(ev.data!.g) as EstId;
      if (opt === 'concede' && canConcede(st, f, g)) concede(st, f, g);
      else refuse(st, f, g);
    },
    ai: (st, f) => 'concede',
  },
  {
    id: 'ev_tuntian',
    who: (st) => facRuledBy(st, 'caocao'),
    when: (st, f) => yearOf(st.turn) >= 196 && estatesOn(st.facs[f]) && polOf(st.facs[f], 'land') !== 'tuntian' && countiesOf(st, f).filter((c) => c.kind === 'seat').length >= 3,
    make: (st) => ({
      title: '屯田许下', portrait: char(st, 'zaozhi')?.status === 'active' ? '枣祗' : '屯田',
      body: '连年兵荒，饿殍遍地，各军缺粮。羽林监枣祗、骑都尉韩浩建议：招募流民屯田，官府出耕牛种子，按成收租，以充军用。',
      options: [
        { id: 'adopt', label: '从之，置典农官', effects: ['推行「屯田制」（不花钱，4 季见全效）：粮 +12%，军屯每级粮 +1', '豪强好感 −10，将门、道门好感 +5'] },
        { id: 'no', label: '天下未定，无暇及此', effects: ['照旧'] },
      ],
    }),
    apply: (st, f, opt) => { if (opt === 'adopt') { setPolicy(st, f, 'tuntian', true); st.facs[f].grain += 60; } },
    ai: () => 'adopt',
  },
  {
    id: 'ev_qiuxian',
    who: (st) => facRuledBy(st, 'caocao'),
    when: (st, f) => yearOf(st.turn) >= 210 && estatesOn(st.facs[f]) && polOf(st.facs[f], 'office') !== 'weicai',
    make: () => ({
      title: '求贤令', portrait: '求贤',
      body: '「若一定要廉洁之士才肯任用，齐桓公又凭什么称霸！……诸位要帮我把埋没在下层的人才找出来，唯才是举，我得到就重用。」',
      options: [
        { id: 'adopt', label: '下令州郡，唯才是举', effects: ['推行「唯才是举」（不花钱）：征辟花费 −30%，学 +5%', '名望 +10', '士族好感 −15，将门 +8，豪强 +5'] },
        { id: 'no', label: '仍循察举旧制', effects: ['士族好感 +5'] },
      ],
    }),
    apply: (st, f, opt) => {
      const F = st.facs[f];
      if (opt === 'adopt') { setPolicy(st, f, 'weicai', true); F.prestige += 10; }
      else if (F.estates?.shizu) F.estates.shizu.app = clampApp(F.estates.shizu.app + 5);
    },
    ai: () => 'adopt',
  },
  {
    id: 'ev_jiupin',
    who: (st) => (st.facs.cao?.alive && st.facs.cao.ruler !== 'caocao' ? 'cao' : null),
    when: (st, f) => yearOf(st.turn) >= 220 && estatesOn(st.facs[f]) && polOf(st.facs[f], 'office') !== 'jiupin',
    make: (st) => ({
      title: '九品官人', portrait: char(st, 'chenqun')?.status === 'active' ? '陈群' : '九品',
      body: '尚书陈群建议：各州郡设中正官，按家世和才德把人分为九等，吏部据此授官。名门大族无不叫好。',
      options: [
        { id: 'adopt', label: '准奏，立九品中正', effects: ['推行「九品官人」（不花钱）：民心 +3，大义 +0.15/季', '士族好感 +25、影响力 ×1.4，豪强 −8，将门 −5'] },
        { id: 'no', label: '恐启门阀之渐，不许', effects: ['士族好感 −10'] },
      ],
    }),
    apply: (st, f, opt) => {
      const F = st.facs[f];
      if (opt === 'adopt') setPolicy(st, f, 'jiupin', true);
      else if (F.estates?.shizu) { F.estates.shizu.app = clampApp(F.estates.shizu.app - 10); dropMods(F); }
    },
    ai: () => 'adopt',
  },
];
