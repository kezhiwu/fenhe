// 部族：有首领、有兵、有脾气的邻居。好了可以互市、借兵、称藩；坏了秋高马肥就来犯边。
// 各家诸侯同守一套规矩：刘璋、孙权、公孙度的电脑也会开市、借兵、煽动、征讨。
import { REALM } from '../data/realms';
import { HOME_TRIBE, isFar, TRIBE, type TribeKind } from '../data/tribes';
import { roadOpen } from './roads';
import { borders, power } from './diplo';
import { makeWar } from './evkit';
import { makeFaction, spawnArmy, transfer } from './factions';
import { genChar, vacate } from './life';
import { neighbors } from './map';
import { initName } from './names';
import type { Army, County, FacId, GameState, Rel } from './types';
import { allied, alliesOf, armiesAt, armiesOf, atWar, char, countiesOf, county, enemiesOf, facName, log, rand, rel, size, yearOf } from './util';

export const isTribe = (f: FacId | undefined): boolean => !!f && !!TRIBE[f];
/** 两家里恰有一家是部族：返回 [诸侯, 部族] */
export const lordAndTribe = (a: FacId, b: FacId): [FacId, FacId] | null => (isTribe(a) === isTribe(b) ? null : isTribe(a) ? [b, a] : [a, b]);

export const TR = {
  mart: { coin: 40, need: -5, opinion: 40 }, // 开市的本钱、好感门槛、互市之下好感慢慢涨到多少
  borrow: { coin: 90, need: 25, cool: 10, stay: 8 },
  incite: { coin: 90, prestige: 6, cool: 8 },
  keep: 110, // 期满留下番兵的花费
};
/** 态度：给人看的词 */
export function moodOf(op: number): string {
  return op >= 50 ? '亲附' : op >= 20 ? '交好' : op > -10 ? '观望' : op > -40 ? '怨望' : '仇视';
}
/** 好感平日的归宿：互市的、称藩的、寻常的 */
export function restingOpinion(st: GameState, a: FacId, b: FacId, r: Rel): number {
  const p = lordAndTribe(a, b);
  if (!p) return 0;
  if (r.mart !== undefined) return TR.mart.opinion;
  if (st.facs[p[1]]?.overlord === p[0]) return 35;
  if (r.envoy !== undefined) return st.flags[`feng_${p[1]}`] === p[0] ? 45 : TRIBE[p[1]].temper + 12; // 受封的更亲近，通过使的也记得你
  return TRIBE[p[1]].temper;
}

// —— 互市 ——
/** 每季互市所得：各族有什么卖什么 */
export const MART: Record<TribeKind, { coin: number; horse?: number; iron?: number; good: string }> = {
  qi: { coin: 1, horse: 1, good: '马匹、皮毛' }, qiang: { coin: 1.5, horse: 0.8, good: '马匹、牦牛' }, di: { coin: 2, horse: 0.4, good: '羊马、殊缕布' },
  man: { coin: 2.5, iron: 0.2, good: '丹砂、賨布' }, yue: { coin: 1.5, iron: 0.8, good: '铜铁、竹木' }, dong: { coin: 2, horse: 0.5, good: '貂皮、赤玉、名马' }, xi: { coin: 4, horse: 0.4, good: '香罽、葡萄、良马' },
  wo: { coin: 2, good: '班布、真珠、青玉' }, nan: { coin: 4, good: '象牙、翡翠、沉香' }, zhu: { coin: 5, horse: 0.2, good: '明珠、胡椒、火浣布' }, qin: { coin: 6, good: '琉璃、珊瑚、织成金缕罽' },
};
/** 这一家卖什么、每季进多少：外国各有名产 */
export const martOf = (t: FacId): { coin: number; horse?: number; iron?: number; good: string } => REALM[t]?.mart ?? MART[TRIBE[t].kind];
/** 货物、兵马到不到得了：接壤，或已通使而路上没有敌境 */
export const reachable = (st: GameState, f: FacId, t: FacId) => borders(st, f, t) || (isFar(t) && rel(st, f, t).envoy !== undefined && roadOpen(st, f, t));
export const martsOf = (st: GameState, f: FacId): FacId[] => Object.keys(TRIBE).filter((t) => st.facs[t]?.alive && t !== f && rel(st, f, t).mart !== undefined);
export function whyMart(st: GameState, f: FacId, t: FacId): string | null {
  const r = rel(st, f, t);
  if (r.war) return '正在交战';
  if (!reachable(st, f, t)) return isFar(t) ? (r.envoy === undefined ? '还没有通使' : '路上隔着敌境') : '须与其地界相接';
  if (r.opinion < TR.mart.need) return `好感要到 ${TR.mart.need}（现 ${Math.round(r.opinion)}）`;
  if (st.facs[f].coin < TR.mart.coin) return '钱不足';
  return null;
}
export function openMart(st: GameState, f: FacId, t: FacId) {
  if (whyMart(st, f, t)) return;
  st.facs[f].coin -= TR.mart.coin;
  const r = rel(st, f, t);
  r.mart = st.turn; r.opinion = Math.min(100, r.opinion + 5);
  log(st, `${facName(st, f)}与${facName(st, t)}开关互市`);
}
export function closeMart(st: GameState, f: FacId, t: FacId) {
  const r = rel(st, f, t);
  if (r.mart === undefined) return;
  r.mart = undefined; r.opinion -= 10;
  log(st, `${facName(st, f)}与${facName(st, t)}罢市`);
}

// —— 借兵 ——
const KIND_ARMY: Record<TribeKind, [number, number, number]> = { qi: [0, 1, 0], qiang: [0.35, 0.65, 0], di: [0.7, 0.3, 0], man: [0.8, 0, 0.2], yue: [0.85, 0, 0.15], dong: [0.6, 0.25, 0.15], xi: [0.3, 0.4, 0.3], wo: [0.75, 0, 0.25], nan: [0.75, 0, 0.25], zhu: [0.6, 0.15, 0.25], qin: [0.55, 0.25, 0.2] };
const batt = (st: GameState, f: FacId) => armiesOf(st, f).reduce((s, a) => s + size(a), 0);
/** 肯借多少：看它自己有多少兵 */
export const lendable = (st: GameState, t: FacId) => Math.max(1.5, Math.min(4, Math.round(batt(st, t) * 0.4 * 2) / 2));
export const auxOf = (st: GameState, f: FacId, t?: FacId): Army[] => st.armies.filter((a) => a.fac === f && a.aux && (!t || a.aux.of === t));
/** 远国之兵，路上的粮草要加倍 */
export const borrowCost = (t: FacId) => TR.borrow.coin * (isFar(t) ? 2 : 1);
export function whyBorrow(st: GameState, f: FacId, t: FacId): string | null {
  const r = rel(st, f, t), T = st.facs[t];
  if (r.war) return '正在交战';
  if (T.overlord && T.overlord !== f) return `它已依附${facName(st, T.overlord)}`;
  if (isFar(t) && !borders(st, f, t)) {
    if (!REALM[t]?.lend) return '相隔太远，兵马到不了';
    if (!reachable(st, f, t)) return r.envoy === undefined ? '还没有通使' : '路上隔着敌境';
  } else if (!borders(st, f, t)) return '须与其地界相接';
  if (auxOf(st, f, t).length) return '借来的兵还在营中';
  const left = Number(st.flags[`jie_${f}_${t}`] ?? 0) - st.turn;
  if (left > 0) return `才还了兵，${left} 季后再借`;
  const need = T.overlord === f || r.ally ? 0 : isFar(t) ? 45 : TR.borrow.need;
  if (r.opinion < need) return `好感要到 ${need}（现 ${Math.round(r.opinion)}）`;
  if (batt(st, t) < 2) return '它自己也没有几个兵了';
  if (st.facs[f].coin < borrowCost(t)) return '钱不足';
  return null;
}
/** 番兵到营：从部族军中分出，屯在离它最近的本方城池 */
export function lendTroops(st: GameState, f: FacId, t: FacId, n: number, stay = TR.borrow.stay, morale = 80): Army | null {
  const own = countiesOf(st, f);
  const at = own.find((c) => neighbors(c.id).some((x) => county(st, x).owner === t)) ?? own.sort((a, b) => dist(a, county(st, st.facs[t].capital)) - dist(b, county(st, st.facs[t].capital)))[0];
  const loc = at?.id ?? armiesOf(st, f)[0]?.loc;
  if (!loc) return null;
  let left = n * 0.7;
  for (const a of armiesOf(st, t).sort((x, y) => size(y) - size(x))) { const k = Math.min(0.6, left / Math.max(0.1, size(a))); left -= size(a) * k; a.inf *= 1 - k; a.cav *= 1 - k; a.arc *= 1 - k; }
  const [i, c, r] = KIND_ARMY[TRIBE[t].kind];
  const army = spawnArmy(st, f, loc, n * i, n * c, n * r, undefined, morale);
  army.aux = { of: t, until: st.turn + stay };
  return army;
}
export function borrow(st: GameState, f: FacId, t: FacId) {
  if (whyBorrow(st, f, t)) return;
  st.facs[f].coin -= borrowCost(t);
  st.facs[t].coin += TR.borrow.coin * 0.6;
  const a = lendTroops(st, f, t, lendable(st, t));
  if (a) log(st, `${facName(st, t)}发兵助${facName(st, f)}，屯于${county(st, a.loc).name}`);
}
/** 番兵归部 */
export function sendHome(st: GameState, a: Army, thanks = 0) {
  const t = a.aux?.of;
  if (!t) return;
  st.flags[`jie_${a.fac}_${t}`] = st.turn + TR.borrow.cool;
  st.armies = st.armies.filter((x) => x !== a);
  const T = st.facs[t];
  if (T?.alive) {
    const home = armiesOf(st, t).sort((x, y) => size(y) - size(x))[0];
    const g = char(st, a.gen)?.fac === t ? a.gen : undefined; // 亲自领兵来的酋长，一同回去
    if (home) { home.inf += a.inf; home.cav += a.cav; home.arc += a.arc; if (g) home.gen = g; } else if (countiesOf(st, t).length) spawnArmy(st, t, T.capital, a.inf, a.cav, a.arc, g);
    rel(st, a.fac, t).opinion = Math.min(100, rel(st, a.fac, t).opinion + thanks);
  }
  log(st, `助战的${facName(st, t)}兵期满归部`);
}

// —— 煽动：遥授印绶，令其在敌后起事 ——
/** 能煽动它去打谁：与我交战、又挨着它的敌家 */
export function inciteTarget(st: GameState, f: FacId, t: FacId): FacId | null {
  return enemiesOf(st, f).filter((e) => e !== t && !isTribe(e) && borders(st, t, e) && !atWar(st, t, e) && !allied(st, t, e)).sort((a, b) => power(st, b) - power(st, a))[0] ?? null;
}
export function whyIncite(st: GameState, f: FacId, t: FacId): string | null {
  const r = rel(st, f, t), T = st.facs[t];
  if (r.war) return '正在交战';
  if (T.overlord && T.overlord !== f) return `它已依附${facName(st, T.overlord)}`;
  if (!inciteTarget(st, f, t)) return '它身边没有你的敌家';
  const left = Number(st.flags[`shan_${f}_${t}`] ?? 0) - st.turn;
  if (left > 0) return `才煽动过，${left} 季后再试`;
  if (st.facs[f].coin < TR.incite.coin) return '钱不足';
  if (st.facs[f].prestige < TR.incite.prestige) return '名望不足';
  return null;
}
export function inciteOdds(st: GameState, f: FacId, t: FacId): number {
  const e = inciteTarget(st, f, t);
  if (!e) return 0;
  const p = 0.35 + rel(st, f, t).opinion / 200 - rel(st, t, e).opinion / 160 + ((char(st, st.facs[f].advisor)?.wit ?? 10) - 10) * 0.02;
  return Math.max(0.05, Math.min(0.9, p));
}
export function incite(st: GameState, f: FacId, t: FacId): boolean {
  if (whyIncite(st, f, t)) return false;
  const e = inciteTarget(st, f, t)!;
  const p = inciteOdds(st, f, t), F = st.facs[f];
  F.coin -= TR.incite.coin; F.prestige -= TR.incite.prestige;
  st.flags[`shan_${f}_${t}`] = st.turn + TR.incite.cool;
  if (rand(st) >= p) { log(st, `${facName(st, f)}遥授${facName(st, t)}印绶，对方收了东西，按兵不动`); return false; }
  st.facs[t].coin += 40;
  makeWar(st, t, e);
  const a = armiesOf(st, t).sort((x, y) => size(y) - size(x))[0];
  if (a) { a.inf += 1.5; a.morale = Math.min(100, a.morale + 10); }
  log(st, `${facName(st, t)}受${facName(st, f)}印绶，起兵攻${facName(st, e)}`);
  return true;
}

// —— 犯边 ——
const dist = (a: County, b: County) => Math.hypot(a.lon - b.lon, a.lat - b.lat);
/** 某家与它接壤的边城，守得最松的在前 */
export function softBorder(st: GameState, t: FacId, f: FacId): County[] {
  const own = new Set(countiesOf(st, t).map((c) => c.id));
  const guard = (c: County) => armiesAt(st, c.id).filter((a) => a.fac === f || allied(st, f, a.fac)).reduce((s, a) => s + size(a), 0) + (c.blds.walls ?? 0) * 0.5;
  return countiesOf(st, f).filter((c) => neighbors(c.id).some((n) => own.has(n))).sort((a, b) => guard(a) - guard(b) || b.pop - a.pop);
}
/** 这一季会不会来犯边：越怨越来，秋冬马肥更来，边上兵多就不来 */
export function raidOdds(st: GameState, t: FacId, f: FacId): number {
  const r = rel(st, t, f), T = st.facs[t];
  if (r.war || r.ally || r.kin || r.truce > 0 || r.mart !== undefined || T.overlord === f || st.facs[f].overlord === t || r.opinion > -10) return 0;
  const c = softBorder(st, t, f)[0];
  if (!c) return 0;
  const near = armiesAt(st, c.id).reduce((s, a) => s + size(a), 0);
  const autumn = (st.turn - 1) % 4 >= 2 ? 1.6 : 0.8;
  return Math.max(0, Math.min(0.3, (0.03 + (-10 - r.opinion) / 350) * autumn * (near > batt(st, t) ? 0.35 : 1)));
}
/** 犯边的损失（电脑守边，或玩家闭门不出时） */
export function raided(st: GameState, t: FacId, c: County, k = 1) {
  const F = st.facs[c.owner], T = st.facs[t];
  if (!F) return;
  const g = Math.min(Math.max(0, F.grain), 25 * k), m = Math.min(Math.max(0, F.coin), 15 * k);
  F.grain -= g; F.coin -= m; T.grain += g; T.coin += m;
  c.order = Math.max(0, c.order - 8 * k);
  st.flags[`fan_${t}_${F.id}`] = st.turn;
}
/** 近两年犯过边：据此讨伐，师出有名 */
export const raidedLately = (st: GameState, t: FacId, f: FacId) => st.turn - Number(st.flags[`fan_${t}_${f}`] ?? -99) <= 8;

// —— 复叛：人心未附、又没有驻军的旧地，部族会夺回去 ——
export function revoltOdds(st: GameState, c: County): number {
  const t = HOME_TRIBE[c.id];
  if (!t || c.owner === t || c.owner === 'none' || c.kind !== 'tribe' || c.order >= 35) return 0;
  if (isTribe(c.owner) || armiesAt(st, c.id).some((a) => a.fac === c.owner) || st.facs[t]?.overlord === c.owner) return 0;
  return 0.03 + (35 - c.order) * 0.004;
}
/** 部族重新起兵；原来散了的，另立一位大帅 */
export function rise(st: GameState, t: FacId, id: string, foe: FacId, n = 2.5) {
  const d = TRIBE[t];
  let T = st.facs[t];
  if (!T?.alive) {
    const old = T;
    const spec = { id: t, name: d.name, ruler: '', color: d.color, capital: id, grain: 60, coin: 20, manpower: 4, iron: 2, horse: 4, prestige: 5, legit: 10, minor: true, note: d.note };
    const lead = st.chars.filter((c) => c.hint === t && (c.status === 'free' || c.status === 'unborn') && yearOf(st.turn) - c.born >= 16 && c.dies > yearOf(st.turn)).sort((a, b) => b.lead - a.lead)[0];
    T = makeFaction(spec, 1, [], yearOf(st.turn));
    if (old) { T.caps = old.caps; T.wins = old.wins; }
    st.facs[t] = T;
    const chief = lead ?? genChar(st, t, { age: 30 });
    if (lead) { lead.status = 'active'; lead.fac = t; lead.loc = undefined; vacate(st, lead.id); } else chief.name = d.chief;
    chief.loyalty = 100;
    T.ruler = chief.id;
    initName(st, T, d.name);
  }
  transfer(st, id, t);
  county(st, id).order = 60;
  if (!countiesOf(st, t).some((c) => c.id === T.capital)) T.capital = id;
  const [i, c, r] = KIND_ARMY[d.kind];
  spawnArmy(st, t, id, n * i, n * c, n * r, undefined, 80);
  if (foe !== 'none' && st.facs[foe]?.alive) makeWar(st, t, foe);
  log(st, `${county(st, id).name}复叛，${T.name}重又起兵`);
}

// —— 电脑诸侯如何与部族相处 ——
export function aiTribes(st: GameState, f: FacId) {
  const F = st.facs[f];
  if (isTribe(f) || F.court || F.rebel || F.guest || rand(st) > 0.35) return;
  for (const t of Object.keys(TRIBE)) {
    const T = st.facs[t];
    if (!T?.alive || !(isFar(t) ? st.rels[[f, t].sort().join('|')]?.envoy !== undefined && reachable(st, f, t) : borders(st, f, t))) continue;
    const r = rel(st, f, t);
    if (r.war) continue;
    if (r.mart === undefined && !whyMart(st, f, t) && F.coin > 160 && rand(st) < 0.4) { openMart(st, f, t); return; }
    if (r.opinion < 0 && F.coin > 260 && !F.overlord && rand(st) < 0.12) { F.coin -= 60; r.opinion += 15; return; }
    const war = enemiesOf(st, f).some((e) => !isTribe(e) && borders(st, f, e));
    if (war && F.coin > 320 && rand(st) < 0.3 && !whyBorrow(st, f, t)) { borrow(st, f, t); return; }
    if (war && F.coin > 320 && rand(st) < 0.15 && !whyIncite(st, f, t) && inciteOdds(st, f, t) >= 0.35) { incite(st, f, t); return; }
  }
}

/** 每季：互市断续、番兵期满、犯边、复叛 */
export function tribeTick(st: GameState, aiAll = false) {
  const P = aiAll ? '' : st.player;
  // 开战、断了边界，互市就停了
  for (const [k, r] of Object.entries(st.rels)) {
    if (r.mart === undefined) continue;
    const p = lordAndTribe(...(k.split('|') as [FacId, FacId]));
    if (!p || !st.facs[p[0]]?.alive || !st.facs[p[1]]?.alive || r.war || !reachable(st, p[0], p[1])) { r.mart = undefined; if (p && p[0] === P) log(st, `与${facName(st, p[1])}的互市断了`); }
  }
  // 番兵：主家没了就地散去；期满归部（玩家的另有事件问去留）
  for (const a of [...st.armies]) {
    if (!a.aux) continue;
    if (atWar(st, a.fac, a.aux.of)) { log(st, `${facName(st, a.aux.of)}与${facName(st, a.fac)}反目，助战的番兵一夜散尽`); st.armies = st.armies.filter((x) => x !== a); continue; }
    if (a.fac !== P && a.aux.until <= st.turn) sendHome(st, a, 3);
    else if (a.fac === P && a.aux.until + 3 <= st.turn) sendHome(st, a);
  }
  // 南中诸部起先没有名姓留下的大帅，等孟获长成，便共推他为主
  const N = st.facs.nanman, mh = char(st, 'menghuo');
  if (N?.alive && N.ruler === 'nanzhongshuai' && mh?.status === 'active' && mh.fac === 'nanman') { N.ruler = 'menghuo'; vacate(st, 'menghuo'); mh.loyalty = 100; log(st, '南中诸部共推孟获为主'); }
  for (const t of Object.keys(TRIBE)) {
    const T = st.facs[t];
    if (!T?.alive || !countiesOf(st, t).length || t === P) continue;
    const nb = new Set(countiesOf(st, t).flatMap((c) => neighbors(c.id)).map((n) => county(st, n).owner));
    for (const f of nb) {
      if (f === 'none' || f === t || isTribe(f) || !st.facs[f]?.alive) continue;
      const p = raidOdds(st, t, f);
      if (!p || rand(st) >= p) continue;
      const c = softBorder(st, t, f)[0];
      if (f === P) { if (!st.flags.raidBy) { st.flags.raidBy = t; st.flags.raidAt = c.id; } continue; }
      raided(st, t, c);
      // 被犯的一家兵强就发兵问罪
      const free = !enemiesOf(st, f).some((e) => borders(st, f, e));
      if (free && !st.facs[f].overlord && !st.facs[f].court && power(st, f) > power(st, t) * 1.8 && rand(st) < 0.35) { makeWar(st, f, t); log(st, `${T.name}寇掠${c.name}，${facName(st, f)}发兵讨之`); }
    }
  }
  for (const c of st.counties) {
    const p = revoltOdds(st, c);
    if (p && rand(st) < p) rise(st, HOME_TRIBE[c.id], c.id, c.owner);
  }
}
/** 部族盟友、藩属有几家（人物、任务用） */
export const tribeFriends = (st: GameState, f: FacId) => Object.keys(TRIBE).filter((t) => st.facs[t]?.alive && (st.facs[t].overlord === f || alliesOf(st, f).includes(t)));
