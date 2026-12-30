// 大局：后半局不许天下就这么僵着。大国攒够了钱粮就倾国出征；疆土太广、主上换代，自己先裂成两半；
// 亡了的国家有人惦记，趁大国有事就重新举旗。中原和海外用同一套规矩。
import { registerHouse, tint } from '../../data/houses';
import { strange, TRIBE } from '../../data/tribes';
import { armiesOf, giveArmy, moveArmy } from '../core/armies';
import { surnameOf } from '../core/estdata';
import { lure, spared } from '../core/level';
import { refreshName } from '../core/names';
import type { Army, Campaign, Character, County, FacId, GameState } from '../core/types';
import { ageOf, atWar, char, countiesOf, county, enemiesOf, hasTrait, log, rand, rel, scoreOf, size, tale, yearOf } from '../core/util';
import { claim, moveChar, tellWorld } from '../world/evkit';
import { borders, isTribe, power, seats } from '../world/facts';
import { garrison } from '../world/field';
import { neighbors } from '../world/map';
import { addBuff, mod } from '../world/mods';
import { aimsOf, forgetGrand, realmy } from '../world/spheres';
import { vacate } from '../world/staff';
import { forceLimit } from '../econ/ledger';
import { ensureEstates } from '../people/estates';
import { genChar } from '../people/life';
import { setGeneral } from '../people/posts';
import { canDeclare, casusBelli, declareWar, makePeace } from './diplo';
import { enlist, raise, spawnArmy } from './factions';

const q = (n: number) => Math.round(n / 10) * 10;
const batt = (st: GameState, f: FacId) => armiesOf(st, f).reduce((s, a) => s + size(a), 0);
const far2 = (a: County, b: County) => Math.hypot((a.lon - b.lon) * Math.cos((((a.lat + b.lat) / 2) * Math.PI) / 180), a.lat - b.lat);
/** 从甲到乙是往哪边走 */
export function heading(a: County, b: County): '东' | '西' | '南' | '北' {
  const x = (b.lon - a.lon) * Math.cos((((a.lat + b.lat) / 2) * Math.PI) / 180), y = b.lat - a.lat;
  return Math.abs(x) > Math.abs(y) ? (x > 0 ? '东' : '西') : y > 0 ? '北' : '南';
}
/** 算得上大国的门槛：中原看郡数，海外看城邑数 */
const weight = (st: GameState, f: FacId) => (realmy(f) ? countiesOf(st, f).length * 1.2 : seats(st, f));
/** 自己做主的一家 */
const own = (st: GameState, f: FacId) => { const F = st.facs[f]; return !!F?.alive && !F.overlord && !F.guest && !F.court && !F.rebel && (!isTribe(f) || realmy(f)); };

// ———————— 倾国出征 ————————
export const CAMPAIGN = { turns: 8, rest: 14, coin: 32, grain: 14, min: 6, max: 64 };
export function campaignCost(st: GameState, f: FacId) {
  const F = st.facs[f];
  const camps = Math.floor(Math.max(CAMPAIGN.min, Math.min(CAMPAIGN.max, forceLimit(st, f) * 0.34, Math.max(CAMPAIGN.min, F.manpower))));
  return { camps, man: camps, coin: q(camps * CAMPAIGN.coin), grain: q(camps * CAMPAIGN.grain) };
}
/** 不能倾国而出的缘故 */
export function whyCampaign(st: GameState, f: FacId, foe: FacId): string | null {
  const F = st.facs[f], c = campaignCost(st, f);
  if (F.campaign) return `正在${F.campaign.name}`;
  if (F.camped !== undefined && st.turn - F.camped < CAMPAIGN.rest) return `大军尚需休整 ${CAMPAIGN.rest - st.turn + F.camped} 季`;
  if (countiesOf(st, f).length < 5) return '疆域过小，兵力不足以大举出征';
  if (!borders(st, f, foe)) return '两方不接壤，无法出兵';
  if (F.coin < c.coin) return '钱不足';
  if (F.grain < c.grain) return '粮不足';
  if (F.manpower < c.man) return '兵源不足';
  if (!atWar(st, f, foe)) return canDeclare(st, f, foe);
  return null;
}
/** 出兵的几路：先挑最值得打、守得最薄的两三座城，再看从自家哪几处合击它。返回 [屯兵处, 分几成] */
function routes(st: GameState, f: FacId, foe: FacId, camps: number): { c: County; k: number }[] {
  const mine = countiesOf(st, f), hits = [...new Set(mine.flatMap((c) => neighbors(c.id)))].map((x) => county(st, x)).filter((c) => c.owner === foe).map((c) => {
    const from = neighbors(c.id).map((x) => county(st, x)).filter((x) => x.owner === f), held = armiesOf(st, foe).filter((a) => a.loc === c.id).reduce((s, a) => s + size(a), 0);
    return { c, from, v: ((c.kind === 'seat' ? 3 : 1.5) + c.pop * 0.1 + (st.facs[foe].capital === c.id ? 1.5 : 0) + Math.min(3, from.length) * 0.8) / (4 + held + garrison(st, c)) };
  }).sort((a, b) => b.v - a.v);
  const out = new Map<string, number>(), add = (c: County, k: number) => out.set(c.id, (out.get(c.id) ?? 0) + k);
  const picks = hits.slice(0, camps >= 46 ? 3 : camps >= 22 ? 2 : 1);
  picks.forEach((h, i) => {
    const w = [[1], [0.62, 0.38], [0.45, 0.3, 0.25]][picks.length - 1][i], from = h.from.filter((c) => !c.siege || c.siege.p <= 0).sort((a, b) => (b.kind === 'seat' ? 1 : 0) + b.pop * 0.1 - (a.kind === 'seat' ? 1 : 0) - a.pop * 0.1).slice(0, camps * w > 9 ? 2 : 1);
    for (const [j, c] of (from.length ? from : h.from.slice(0, 1)).entries()) add(c, from.length > 1 ? (j === 0 ? w * 0.6 : w * 0.4) : w);
  });
  return [...out].map(([id, k]) => ({ c: county(st, id), k })).sort((a, b) => b.k - a.k);
}
/** 闲着的将才，统率高的在前 */
const captains = (st: GameState, f: FacId) => st.chars.filter((c) => c.fac === f && c.status === 'active' && c.id !== st.facs[f].ruler && c.sex !== 'f' && ageOf(st, c) >= 16
  && !st.armies.some((a) => a.gen === c.id && size(a) >= 4)).sort((a, b) => b.lead + b.war * 0.3 - a.lead - a.war * 0.3);
/** 发兵 */
export function launch(st: GameState, f: FacId, foe: FacId): Campaign | null {
  const F = st.facs[f], E = st.facs[foe];
  if (whyCampaign(st, f, foe)) return null;
  const k = campaignCost(st, f), way = heading(county(st, F.capital), county(st, E.capital));
  const name = { 南: '南征', 北: '北伐', 东: '东征', 西: '西讨' }[way];
  if (!atWar(st, f, foe)) declareWar(st, f, foe);
  if (!atWar(st, f, foe)) return null;
  F.coin -= k.coin; F.grain -= k.grain; F.manpower = Math.max(0, F.manpower - k.man);
  const way4 = routes(st, f, foe, k.camps), fronts = way4.map((x) => x.c), lead = captains(st, f);
  const horse = Math.min(0.35, F.horse / Math.max(1, k.camps * 1.5));
  fronts.forEach((c, i) => {
    const n = k.camps * way4[i].k, a = spawnArmy(st, f, c.id, n * (0.72 - horse), n * horse, n * 0.28, undefined, 85), g = lead.shift();
    if (g) { setGeneral(st, a.id, g.id); if (i === 0) tale(st, g, `统大军${name}${E.name}`); }
  });
  F.horse = Math.max(0, F.horse - k.camps * horse * 0.5);
  addBuff(st, F, 'campaign', '大举出征', { att: 0.12, siege: 0.3, moraleRegen: 4, abroad: -0.25 }, CAMPAIGN.turns);
  F.campaign = { foe, name, goals: countiesOf(st, foe).map((c) => c.id), own: countiesOf(st, f).length, since: st.turn, until: st.turn + CAMPAIGN.turns, camps: k.camps };
  const r = rel(st, f, foe); r.since = st.turn;
  const chief = fronts.length ? char(st, armiesOf(st, f).filter((a) => a.loc === fronts[0].id).sort((a, b) => size(b) - size(a))[0]?.gen) : undefined, R = char(st, F.ruler);
  log(st, `${F.name}发兵${k.camps}营${name}${E.name}，分${'一二三四'[fronts.length - 1] ?? '数'}路出${fronts.map((c) => c.name).join('、')}`);
  if (f !== st.player) tellWorld(st, `${F.name}${name}`, `${R?.name ?? F.name}动用多年积蓄，发大军${name}${E.name}，分兵自${fronts.map((c) => c.name).join('、')}进发。${chief ? `${chief.name}统领中军。` : ''}此次出征规模远超以往。`, chief?.name ?? R?.name, [], foe === st.player || borders(st, st.player, foe) || borders(st, st.player, f) || undefined);
  return F.campaign;
}
/** 出征的结局：每季看一次 */
function campaignTick(st: GameState) {
  for (const F of Object.values(st.facs)) {
    const C = F.campaign;
    if (!C) continue;
    if (!F.alive) { F.campaign = undefined; continue; }
    const E = st.facs[C.foe], over = !E?.alive || E.overlord === F.id, war = !over && atWar(st, F.id, C.foe);
    if (!over && war && st.turn < C.until) continue;
    const got = C.goals.filter((id) => county(st, id)?.owner === F.id).length, lost = Math.max(0, C.own + got - countiesOf(st, F.id).length), en = E?.name ?? '敌国';
    const win = over || (got >= Math.max(2, Math.min(5, C.goals.length * 0.25)) && got > lost), draw = !win && got > lost;
    F.campaign = undefined; F.camped = st.turn;
    F.buffs = (F.buffs ?? []).filter((b) => b.id !== 'campaign');
    const lines: string[] = [];
    if (win) { F.prestige += 20; F.legit = Math.min(100, F.legit + 5); lines.push('名望 +20，大义 +5'); }
    else if (draw) { F.prestige += 5; F.exhaustion = Math.min(100, F.exhaustion + 6); lines.push('名望 +5，厌战 +6'); }
    else {
      F.prestige = Math.max(0, F.prestige - 15); F.legit = Math.max(0, F.legit - 4); F.exhaustion = Math.min(100, F.exhaustion + 14);
      for (const c of st.chars) if (c.fac === F.id && c.status === 'active' && c.id !== F.ruler) c.loyalty = Math.max(0, c.loyalty - 5);
      for (const c of countiesOf(st, F.id)) c.order = Math.max(0, c.order - 4);
      st.flags[`campfail_${F.id}`] = st.turn;
      lines.push('名望 −15，大义 −4，厌战 +14', '部下忠诚 −5，各地民心 −4');
    }
    const sum = over ? `${en}已不复存在。` : win ? `攻取${got}城。` : draw ? `攻取${got}城，失去${lost}城，得失大致相当。` : got ? `攻取${got}城，失去${lost}城，得不偿失。` : '未能攻取任何城邑。';
    log(st, `${F.name}${C.name}收兵：${sum}`);
    if (F.id === st.player) st.pending.push({ id: 'n' + st.nextId++, def: 'notice', title: `${C.name}收兵`, portrait: char(st, F.ruler)?.name, body: `出征${C.until - C.since >= 8 ? '两年' : '数季'}后，大军班师。${sum}${win ? '沿途百姓携酒食慰劳。' : draw ? '将士主张继续用兵，主管钱粮的官员未表赞同。' : '府库空虚，伤亡甚众。朝中开始追究责任，邻国亦在观望。'}`, options: [{ id: 'ok', label: win ? '论功行赏' : '暂时休整', effects: lines }] });
    else tellWorld(st, `${F.name}${C.name}收兵`, `${F.name}${C.name}${en}，至此收兵。${sum}${win ? '' : draw ? '' : '国内怨言增多，数处边将拒不应召。'}`, char(st, F.ruler)?.name, [], C.foe === st.player || borders(st, st.player, F.id) || undefined);
  }
}
/** 电脑该不该倾国出征：府库满、兵歇够了、有个打得动的对头 */
export function aiCampaign(st: GameState, f: FacId) {
  const F = st.facs[f];
  if (F.campaign || !own(st, f) || weight(st, f) < 7 || F.exhaustion > 35 || st.turn - st.t0 < 16) return;
  if (yearOf(st.turn) < (realmy(f) ? 198 : 204)) return;
  if (F.camped !== undefined && st.turn - F.camped < CAMPAIGN.rest) return;
  const k = campaignCost(st, f);
  if (F.coin < k.coin * 1.4 || F.grain < k.grain * 1.4 || F.manpower < k.man || rand(st) > 0.16) return;
  const mine = power(st, f) + k.camps * 0.9, grand = realmy(f) ? aimsOf(f) : null;
  const cands = Object.keys(st.facs).filter((o) => o !== f && st.facs[o].alive && !strange(f, o) && borders(st, f, o) && st.facs[o].overlord !== f && !rel(st, f, o).ally).map((o) => {
    const adj = countiesOf(st, f).flatMap((c) => neighbors(c.id)).filter((n) => county(st, n).owner === o), ratio = (mine * lure(st, o)) / Math.max(1, power(st, o));
    const want = grand ? [...grand].filter((x) => county(st, x)?.owner === o).length : 2, small = countiesOf(st, o).length < 3;
    return { o, ratio, v: Math.min(1.8, ratio) + (atWar(st, f, o) ? 0.4 : 0) + (casusBelli(st, f, o) ? 0.4 : 0) + Math.min(0.6, adj.length * 0.05) + (troubled(st, o) ? 0.7 : 0) + (want ? 0 : -1.2) + (small ? -0.8 : 0) + rand(st) * 0.7, adj };
  }).filter((x) => x.ratio > 0.75).sort((a, b) => b.v - a.v);
  for (const { o, adj } of cands) {
    // 先把边上那几郡写进檄文，出师就有了名目
    claim(st, f, [...new Set(adj.map((n) => county(st, n).jun))].slice(0, 6));
    if (whyCampaign(st, f, o)) continue;
    if (o === st.player) { // 打玩家之前先有风声，留一季应对
      if (!st.flags.gd_invade && !spared(st, f, o, 0)) st.flags.gd_invade = `${f}|${st.turn}`;
      return;
    }
    launch(st, f, o);
    rally(st, f, o);
    return;
  }
}
/** 盟友和对头的对头，跟着分一杯羹 */
function rally(st: GameState, f: FacId, foe: FacId) {
  for (const o of Object.keys(st.facs)) {
    if (o === f || o === foe || o === st.player || !own(st, o) || strange(o, foe) || atWar(st, o, foe) || !borders(st, o, foe) || rel(st, o, foe).ally) continue;
    const r = rel(st, f, o);
    if (rand(st) < (r.ally ? 0.7 : r.opinion > 10 ? 0.2 : 0.06) && power(st, o) > power(st, foe) * 0.25 && !canDeclare(st, o, foe)) { declareWar(st, o, foe); log(st, `${st.facs[o].name}乘势出兵，与${st.facs[f].name}相呼应`); return; }
  }
}
/** 风声传到之后，下一季真的来了 */
function invadeTick(st: GameState) {
  const x = String(st.flags.gd_invade ?? '');
  if (!x) return;
  const [f, t, off] = x.split('|');
  if (st.turn - Number(t) < 2) return;
  st.flags.gd_invade = '';
  if (!off && st.facs[f]?.alive && own(st, f)) { launch(st, f, st.player); rally(st, f, st.player); }
}

// ———————— 内乱 ————————
/** 正有内忧：刚换主、刚打了败仗、刚裂开 */
const troubled = (st: GameState, f: FacId) => st.turn - Number(st.flags[`split_${f}`] ?? -99) < 10 || st.turn - Number(st.flags[`campfail_${f}`] ?? -99) < 6 || (st.facs[f]?.exhaustion ?? 0) > 45;
type SplitKind = 'zheng' | 'jiang' | 'tao';
/** 一国裂成两半：某人据一方自立。离他近、离旧都远的城归他，那里的兵多半也归他。返回新势力 */
/** as：史上有名有姓的分裂（高卢帝国、帕尔米拉），指定国名、都城和它该有的地方 */
export interface SplitAs { id: FacId; name: string; native?: string; capital: string; sites: string[]; color: string }
export function sunder(st: GameState, f: FacId, id: string, kind: SplitKind, frac = 0.35, as?: SplitAs): FacId | null {
  const F = st.facs[f], ch = char(st, id), all = countiesOf(st, f), cap = county(st, F.capital);
  if (!ch || ch.status !== 'active' || F.ruler === id || all.length < 6 || !cap) return null;
  const arm = st.armies.find((a) => a.gen === id && a.fac === f), gov = all.find((c) => c.governor === id);
  const open = all.filter((c) => c.jun !== cap.jun && c.kind !== 'tribe');
  const span = Math.max(...open.map((c) => far2(c, cap)), 0.1);
  const seat = (as && open.find((c) => c.id === as.capital)) ?? (as && open.find((c) => as.sites.includes(c.id))) ?? [arm && county(st, arm.loc), gov].find((c) => c && open.includes(c) && c.kind === 'seat') ?? open.filter((c) => c.kind === 'seat').sort((a, b) => far2(b, cap) / span - b.order / 160 - (far2(a, cap) / span - a.order / 160))[0];
  if (!seat || (as && st.facs[as.id]?.alive)) return null;
  const want = as ? 0 : Math.max(3, Math.round(all.length * frac)), got = [seat.id], pool = new Set(open.filter((c) => far2(c, seat) < far2(c, cap) * 1.15).map((c) => c.id));
  while (got.length < want) {
    const next = [...new Set(got.flatMap((x) => neighbors(x)))].filter((x) => pool.has(x) && !got.includes(x)).sort((a, b) => far2(county(st, a), seat) - far2(county(st, b), seat))[0];
    if (!next) break;
    got.push(next);
  }
  if (as) for (const c of open) if (c.id !== seat.id && as.sites.includes(c.id)) got.push(c.id);
  if (got.length < 2) return null;
  const has = new Set(got), k = got.length / all.length, house = realmy(f), dir = heading(cap, seat);
  let fid = `x_${id}`, name = `${ch.name}军`;
  if (house && as) {
    const P = TRIBE[f];
    fid = as.id; name = as.name;
    registerHouse(fid, { of: P.of ?? f, name, native: as.native, capital: seat.id, sites: got, color: as.color });
    forgetGrand(fid);
  } else if (house) {
    const P = TRIBE[f], of = P.of ?? f; // 罗马裂出来的几块，再裂也还叫罗马
    fid = `h_${of}_${{ 东: 'e', 西: 'w', 南: 's', 北: 'n' }[dir]}`;
    if (st.facs[fid]?.alive || fid === f) fid += st.turn;
    const base = TRIBE[of]?.name ?? P.name, nat = TRIBE[of]?.native;
    name = Object.values(st.facs).some((o) => o.alive && o.name === dir + base) ? `${seat.zhou}${base}` : dir + base;
    registerHouse(fid, { of, name, native: nat ? (name === dir + base ? dir : seat.zhou) + nat : undefined, capital: seat.id, sites: got, color: tint(F.color, dir === '东' || dir === '北' ? 0.35 : -0.35) });
    forgetGrand(fid);
  }
  if (st.facs[fid]?.alive) return null;
  // 当地的兵：主将是他的人、没有主将的，跟着走
  const follow = (a: Army) => a.gen === id || !a.gen || (a.gen !== F.ruler && (char(st, a.gen)?.loyalty ?? 100) < 62 + rand(st) * 25);
  const mine0 = armiesOf(st, f), join = mine0.filter((a) => has.has(a.loc) && !a.aux && follow(a));
  if (arm && !join.includes(arm)) join.push(arm);
  const staff = [...all.filter((c) => has.has(c.id) && c.governor && c.governor !== F.ruler && c.governor !== id).map((c) => c.governor!), ...st.chars.filter((c) => c.fac === f && c.status === 'active' && c.id !== F.ruler && c.id !== id && c.loyalty < 50 && !join.some((a) => a.gen === c.id) && rand(st) < 0.4).map((c) => c.id)];
  const gens = join.map((a) => a.gen);
  for (const a of join) { giveArmy(st, a, '~'); a.gen = undefined; }
  moveChar(st, id, 'free', seat.id);
  const rank = kind === 'zheng' && house ? F.rank : 0;
  const ok = raise(st, {
    id: fid, name, ruler: id, color: house ? TRIBE[fid].color : '#7A4A62', capital: seat.id, grain: 120 + Math.max(0, F.grain) * k * 0.8, coin: 120 + Math.max(0, F.coin) * k * 0.8, manpower: 6 + F.manpower * k,
    iron: 10 + F.iron * k, horse: 6 + F.horse * k, prestige: 25, legit: kind === 'zheng' ? 48 : 34, rank,
  } as Parameters<typeof raise>[1], { sites: got, from: [f], techs: [...F.techs], wars: [f] });
  if (!ok) { join.forEach((a, i) => { giveArmy(st, a, f); a.gen = gens[i]; }); moveChar(st, id, f); return null; }
  const N = st.facs[fid];
  if (house) N.house = { of: TRIBE[fid].of!, name, native: TRIBE[fid].native, capital: seat.id, sites: got, color: TRIBE[fid].color };
  F.grain -= Math.max(0, F.grain) * k * 0.8; F.coin -= Math.max(0, F.coin) * k * 0.8; F.manpower *= 1 - k; F.iron *= 1 - k; F.horse *= 1 - k;
  N.ideas = { ...F.ideas }; N.groups = [...F.groups];
  join.forEach((a, i) => {
    giveArmy(st, a, fid); a.order = { k: 'hold' }; a.dest = undefined; a.leg = undefined; a.gen = gens[i];
    if (county(st, a.loc).owner !== fid) moveArmy(st, a, seat.id);
    const g = gens[i] && gens[i] !== id ? char(st, gens[i]) : undefined;
    if (g) { g.fac = fid; g.loyalty = Math.max(60, g.loyalty); }
  });
  for (const x of staff) enlistOver(st, x, f, fid);
  // 兵太少撑不起这面旗：就地招募一批
  const need = Math.max(4, batt(st, f) * k * (kind === 'jiang' ? 1.1 : 1.3)) - batt(st, fid);
  if (need > 1) spawnArmy(st, fid, seat.id, need * 0.7, need * 0.1, need * 0.2, st.armies.some((a) => a.gen === id && a.fac === fid) ? undefined : id, 78);
  for (const c of countiesOf(st, fid)) c.order = Math.max(c.order, 58);
  ensureEstates(st, N);
  // 两边都说整个国家是自己的
  claim(st, f, [...new Set(got.map((x) => county(st, x).jun))]);
  claim(st, fid, [...new Set(all.filter((c) => !has.has(c.id) && neighbors(c.id).some((n) => has.has(n))).map((c) => c.jun)), cap.jun]);
  st.flags[`split_${f}`] = st.turn; st.flags[`split_${fid}`] = st.turn;
  return fid;
}
function enlistOver(st: GameState, id: string, from: FacId, to: FacId) {
  const c = char(st, id);
  if (!c || c.status !== 'active' || c.fac !== from || from === st.player && c.loyalty >= 60) return;
  moveChar(st, id, to);
}
/** 宗室里能争位的人：兄弟、叔侄在前；找不出，就从远支里来一位 */
export function claimant(st: GameState, f: FacId): Character {
  const F = st.facs[f], R = char(st, F.ruler);
  const kin = st.chars.filter((c) => c.fac === f && c.status === 'active' && c.id !== F.ruler && c.sex !== 'f' && ageOf(st, c) >= 17 && R && ((c.father && (c.father === R.father || c.father === R.id)) || (R.father && c.id === R.father))).sort((a, b) => b.lead + b.wit - a.lead - a.wit)[0];
  if (kin) return kin;
  const g = genChar(st, f, { age: 24 + Math.floor(rand(st) * 14), surname: realmy(f) || !R ? undefined : surnameOf(R.name) });
  g.note = '宗室'; g.lead = Math.max(g.lead, 11); g.wit = Math.max(g.wit, 10);
  return g;
}
/** 离心的大将：握着兵、忠诚低 */
export const uneasy = (st: GameState, f: FacId) => st.chars.filter((c) => c.fac === f && c.status === 'active' && c.id !== st.facs[f].ruler && c.sex !== 'f' && c.lead >= 9 && !hasTrait(c, '忠义') && ageOf(st, c) >= 20 && (st.armies.some((a) => a.gen === c.id && size(a) >= 2) || st.counties.some((x) => x.governor === c.id)))
  .sort((a, b) => a.loyalty - a.lead * 1.2 - (b.loyalty - b.lead * 1.2))[0];
/** 权臣：谋、政、统俱高 */
export const overmighty = (st: GameState, f: FacId) => st.chars.filter((c) => c.fac === f && c.status === 'active' && c.id !== st.facs[f].ruler && c.sex !== 'f' && c.wit + c.lead + c.pol >= 40 && ageOf(st, c) >= 32 && c.loyalty < 88 && !hasTrait(c, '忠义') && c.father !== st.facs[f].ruler)
  .sort((a, b) => b.wit + b.lead + b.pol - b.loyalty / 6 - (a.wit + a.lead + a.pol - a.loyalty / 6))[0];
/** 权臣取而代之：旧主去位，不服的人据地讨他 */
export function usurp(st: GameState, f: FacId, id: string): FacId | null {
  const F = st.facs[f], c = char(st, id), old = char(st, F.ruler);
  if (!c || c.fac !== f || c.status !== 'active') return null;
  vacate(st, id);
  F.ruler = id; F.heir = undefined; F.revenge = undefined; c.loyalty = 100;
  if (F.title && !realmy(f)) F.title = undefined; // 易代，旧国号不再用；等他自己再进位建号
  if (F.rank > 0 && !realmy(f)) F.rank = Math.max(0, F.rank - 1);
  refreshName(st, F);
  F.legit = Math.max(5, F.legit - 20);
  if (old && old.status === 'active') { moveChar(st, old.id, 'free', F.capital); tale(st, old, `为${c.name}所废`); }
  tale(st, c, `废${old?.name ?? '旧主'}，自掌其国`);
  st.flags[`reign_${f}`] = st.turn; st.flags[`split_${f}`] = st.turn;
  for (const x of st.chars) if (x.fac === f && x.status === 'active' && x.id !== id) x.loyalty = Math.max(0, x.loyalty - 8);
  // 忠于旧主的，举兵讨贼
  const loyal = st.chars.filter((x) => x.fac === f && x.status === 'active' && x.id !== id && x.lead >= 9 && x.sex !== 'f').sort((a, b) => (hasTrait(b, '忠义') ? 20 : 0) + b.lead - (hasTrait(a, '忠义') ? 20 : 0) - a.lead)[0];
  return loyal ? sunder(st, f, loyal.id, 'tao', 0.25) : null;
}
const NEAR = (st: GameState, f: FacId) => f === st.player || borders(st, st.player, f) || undefined;
function strifeTick(st: GameState) {
  const y = yearOf(st.turn);
  for (const f of Object.keys(st.facs)) {
    if (f === st.player || !own(st, f)) continue;
    const F = st.facs[f], w = weight(st, f), house = realmy(f);
    if (w < (house ? 10 : 13) || y < 206 || st.turn - Number(st.flags[`split_${f}`] ?? -99) < 20) continue;
    const R = char(st, F.ruler), reign = st.turn - Number(st.flags[`reign_${f}`] ?? -99), fresh = reign <= 6, young = !!R && ageOf(st, R) < 20;
    const p = 0.004 + Math.min(0.014, w * 0.00025) + (fresh ? 0.05 : 0) + (young ? 0.04 : 0) + (st.turn - Number(st.flags[`campfail_${f}`] ?? -99) < 8 ? 0.03 : 0) + (F.legit < 40 ? 0.012 : 0) + (F.exhaustion > 40 ? 0.01 : 0) + ((F.calm ?? 0) > 24 ? 0.01 : 0);
    if (rand(st) > p * Math.max(0.2, 1 + mod(st, F, 'unrest'))) continue;
    const mighty = overmighty(st, f), old = F.name;
    if (mighty && (young || (R && R.wit + R.pol + R.lead < 30)) && rand(st) < 0.6) {
      const x = usurp(st, f, mighty.id), rb = x ? char(st, st.facs[x].ruler) : null;
      log(st, `${mighty.name}废黜${R?.name ?? '其主'}，自掌${old}`);
      tellWorld(st, `${mighty.name}夺国`, `${R?.name ?? '旧主'}在位而不能节制其臣。${mighty.name}先后控制宫禁与兵权，最终夺取印绶。${rb ? `${rb.name}据${county(st, st.facs[x!].capital).name}起兵讨伐。` : '朝中无人公开反对。'}`, mighty.name, [], NEAR(st, f));
      return;
    }
    const kind: SplitKind = fresh || (R && rand(st) < 0.35) ? 'zheng' : 'jiang', who = kind === 'zheng' ? claimant(st, f) : uneasy(st, f) ?? claimant(st, f);
    const x = sunder(st, f, who.id, kind, kind === 'zheng' ? 0.3 + rand(st) * 0.15 : 0.18 + rand(st) * 0.14);
    if (!x) continue;
    const at = county(st, st.facs[x].capital).name;
    log(st, `${who.name}据${at}，与${R?.name ?? old}分国而治`);
    tellWorld(st, kind === 'zheng' ? `${old}二主` : `${who.name}据${at}自立`, kind === 'zheng'
      ? `${R?.name ?? '新主'}据守都城，${who.name}在${at}接受百官朝贺，双方各用年号，互不承认。`
      : `${who.name}久镇${at}，粮草兵员均可自给，近年不再回应都城文书，最终自立。${old}失去${countiesOf(st, x).length}城。`, who.name, [], NEAR(st, f));
    st.flags.gd_split = `${f}|${x}|${st.turn}`;
    return; // 一季至多一处大乱
  }
}

// ———————— 旧国复起、小国趁乱 ————————
/** 亡国之后还能举旗的人：旧主还在，就是旧主；不在，就是他的后人；都没有，就是一个自称后人的人 */
function heirOf(st: GameState, f: FacId): Character | null {
  const F = st.facs[f], R = char(st, F.ruler);
  const free = (c: Character | undefined) => !!c && c.status !== 'dead' && c.status !== 'captive' && c.status !== 'unborn' && c.status !== 'home' && c.sex !== 'f' && ageOf(st, c) >= 15 && c.fac !== st.player && !(st.facs[c.fac]?.alive && st.facs[c.fac].ruler === c.id);
  if (free(R)) return R!;
  const son = st.chars.find((c) => free(c) && c.father === F.ruler);
  if (son) return son;
  const g = genChar(st, f, { age: 22 + Math.floor(rand(st) * 14), surname: R && !isTribe(f) ? surnameOf(R.name) : undefined, kin: R?.id });
  g.note = `${F.name}旧族`; g.lead = Math.max(g.lead, 11);
  return g;
}
/** 哪些亡国有人惦记：故土在一个大国手里，那里民心不稳，或者那大国正有事 */
export function risings(st: GameState): { f: FacId; home: County; host: FacId; v: number }[] {
  const out: { f: FacId; home: County; host: FacId; v: number }[] = [];
  for (const F of Object.values(st.facs)) {
    if (F.alive || F.court || F.rebel || F.id.startsWith('x_') || (isTribe(F.id) && !realmy(F.id)) || F.house) continue;
    if (st.turn - Number(st.flags[`rose_${F.id}`] ?? -99) < 40) continue;
    const homes = (TRIBE[F.id]?.sites ?? [F.capital]).map((x) => county(st, x)).filter((c): c is County => !!c && c.kind !== 'tribe' && c.owner !== 'none' && c.owner !== F.id);
    const home = homes.find((c) => c.id === F.capital) ?? homes[0];
    if (!home || !own(st, home.owner) || weight(st, home.owner) < 9 || st.facs[home.owner].capital === home.id) continue;
    const h = home.owner, v = (70 - home.order) / 40 + (troubled(st, h) ? 1.2 : 0) + (enemiesOf(st, h).some((e) => borders(st, h, e)) ? 0.5 : 0) + (st.facs[h].campaign ? 0.4 : 0);
    out.push({ f: F.id, home, host: h, v });
  }
  return out.sort((a, b) => b.v - a.v);
}
/** 亡国重新举旗 */
export function rise(st: GameState, f: FacId, home: County, o: { overlord?: FacId; war?: boolean } = {}): boolean {
  const F = st.facs[f], host = home.owner, who = heirOf(st, f);
  if (!who || F.alive) return false;
  if (st.facs[who.fac]?.alive) moveChar(st, who.id, 'free', home.id);
  const got = [home.id], n = Math.max(3, Math.min(6, Math.round((F.startCounties || 3) * 0.6)));
  for (let i = 0; i < got.length && got.length < n; i++) for (const x of neighbors(got[i])) { const c = county(st, x); if (got.length < n && c.owner === host && c.id !== st.facs[host].capital && c.kind !== 'tribe' && !got.includes(x)) got.push(x); }
  const camps = Math.max(5, Math.min(16, batt(st, host) * 0.12)), d = TRIBE[f];
  const ok = raise(st, { id: f, name: d?.name ?? (F.fixed ? F.fixed : `${who.name}军`), ruler: who.id, color: F.color, capital: home.id, minor: false, grain: 260, coin: 260, manpower: 12, iron: 20, horse: 12, prestige: 25, legit: 60, rank: Math.min(F.rank, 1) } as Parameters<typeof raise>[1],
    { sites: got, from: [host], techs: [...(st.facs[host]?.techs ?? F.techs)], wars: o.war === false ? [] : [host], overlord: o.overlord, armies: [[f, who.id, home.id, camps * 0.72, camps * 0.1, camps * 0.18]] });
  if (!ok) return false;
  for (const c of countiesOf(st, f)) c.order = Math.max(65, c.order);
  for (const c of st.chars) if (c.hint === f && c.status === 'free') enlist(st, c.id, f);
  ensureEstates(st, st.facs[f]);
  claim(st, f, [...new Set((d?.sites ?? []).map((x) => county(st, x)?.jun).filter((x): x is string => !!x))]);
  st.flags[`rose_${f}`] = st.turn;
  return true;
}
function riseTick(st: GameState) {
  const y = yearOf(st.turn);
  if (y < 201 || rand(st) > (y < 212 ? 0.05 : 0.09)) return;
  const L = risings(st).filter((x) => x.host !== st.player && x.v > 0.35);
  if (!L.length) return;
  const x = L[Math.min(L.length - 1, Math.floor(rand(st) * 3))], host = st.facs[x.host].name;
  if (!rise(st, x.f, x.home)) return;
  const F = st.facs[x.f], R = char(st, F.ruler)!;
  log(st, `${R.name}据${x.home.name}复${isTribe(x.f) ? '国' : '起'}`);
  tellWorld(st, `${F.name}复起`, `${host}占据${x.home.name}已久，当地旧民仍念故国。${R.name}夜间入城，复立${F.name}，附近数城守吏随之归附。`, R.name, [], NEAR(st, x.f) || NEAR(st, x.host));
}
/** 小国趁大国有事，抢一口 */
function preyTick(st: GameState) {
  if (yearOf(st.turn) < 203) return;
  for (const f of Object.keys(st.facs)) {
    if (f === st.player || !own(st, f) || rand(st) > 0.07) continue;
    const n = countiesOf(st, f).length;
    if (n < 2 || n > 12 || enemiesOf(st, f).some((e) => borders(st, f, e))) continue;
    const prey = Object.keys(st.facs).find((o) => o !== f && st.facs[o].alive && !strange(f, o) && troubled(st, o) && countiesOf(st, o).length > n && borders(st, f, o) && !rel(st, f, o).ally && enemiesOf(st, o).length > 0);
    if (!prey) continue;
    const juns = [...new Set(countiesOf(st, f).flatMap((c) => neighbors(c.id)).map((x) => county(st, x)).filter((c) => c.owner === prey).map((c) => c.jun))].slice(0, 3);
    claim(st, f, juns);
    if (canDeclare(st, f, prey)) continue;
    declareWar(st, f, prey);
    const at = countiesOf(st, f).find((c) => neighbors(c.id).some((x) => county(st, x).owner === prey)), k = 3 + n * 0.8;
    if (at) spawnArmy(st, f, at.id, k * 0.7, k * 0.1, k * 0.2, captains(st, f)[0]?.id, 82);
    addBuff(st, st.facs[f], 'prey', '乘虚而入', { att: 0.15, moraleRegen: 4 }, 6);
    log(st, `${st.facs[f].name}乘${st.facs[prey].name}无暇应对，发兵攻取${county(st, juns[0])?.name ?? '其边境城邑'}`);
    return;
  }
}
/** 打不起来的仗：几年不见一阵输赢，两家各自撤了营。留着只会把真正要打的仗挡在外头 */
function staleTick(st: GameState) {
  for (const [k, r] of Object.entries(st.rels)) {
    if (!r.war || r.since === undefined) continue;
    const [a, b] = k.split('|'), A = st.facs[a], B = st.facs[b];
    if (!A?.alive || !B?.alive || a === st.player || b === st.player || A.court || B.court || A.rebel || B.rebel || A.revenge === b || B.revenge === a || A.campaign?.foe === b || B.campaign?.foe === a) continue;
    const long = st.turn - r.since, flat = Math.abs(r.score) < 8;
    if (st.flags[`split_${a}`] && st.flags[`split_${a}`] === st.flags[`split_${b}`] && long < 36) continue;
    if ((flat && long >= 10 && rand(st) < 0.2) || (long >= 28 && Math.abs(scoreOf(st, a, b)) < 25 && rand(st) < 0.12)) { makePeace(st, a, b); rel(st, a, b).truce = Math.min(rel(st, a, b).truce, 5); }
  }
}
/** 每季末尾走一遍 */
export function grandTick(st: GameState) {
  for (const a of st.armies) if (a.gen && !a.aux && char(st, a.gen)?.fac !== a.fac) a.gen = undefined; // 分家、易主之后，将领跟了别人，兵符收回
  campaignTick(st);
  invadeTick(st);
  staleTick(st);
  strifeTick(st);
  riseTick(st);
  preyTick(st);
}
/** 读档：分出来的国家重新登记 */
export function reviveHouses(st: GameState) { for (const F of Object.values(st.facs)) if (F.house) { registerHouse(F.id, F.house); forgetGrand(F.id); } }
