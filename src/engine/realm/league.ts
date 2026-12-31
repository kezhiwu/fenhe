// 包围网：一家扩张太急，存了戒心的各家凑到一处，约定打一家就是打全网；兵力够了，还会联兵共讨。
// 戒心的账在 world/wary.ts，这里只管人：谁入网、谁当盟主、什么时候动手、打完怎么收场、怎么把网拆开。
// 有四条要守住：结网以前看得见风头；结成以后一家一家拆得开；挡住了共讨，各家就此气沮，不是白打；玩家自己也能入网、做盟主。
import { strange } from '../../data/tribes';
import { levelOf } from '../core/level';
import { WARY } from '../core/rules';
import type { County, FacId, GameState, Net } from '../core/types';
import { allied, alliesOf, atWar, char, countiesOf, county, facName, log, rand, rel, scoreOf } from '../core/util';
import { makeWar, tell, tellWorld } from '../world/evkit';
import { borders, power } from '../world/facts';
import { PROUD, strays } from '../world/liege';
import { neighbors } from '../world/map';
import { addBuff } from '../world/mods';
import { alarm, bound, footing, netOn, netWith, sway, swell, waryOf, warySet, whyNotJoin } from '../world/wary';
import { makePeace } from './diplo';
import { spawnArmy, transfer } from './factions';
import { captains } from './grand';
import { makeVassal } from './liege';

export const NET = {
  few: 3, pair: 0.33, // 至少三家；对方已占天下三分之一的，两家也结
  dare: 0.45, // 各家兵力合起来不到对方的这个数，没有人敢出头
  form: 0.5, enter: 0.5, // 凑齐之后每季有几成结成；结成之后够格的每季有几成来投
  wait: 2, strike: 0.3, edge: 1.1, busy: 0.8, help: 0.6, // 结成两季以后才会先动手，每季三成；兵力合起来够对方的几成；对方正忙着别处时打八折；网里已有人在打的，够六成就去救
  stint: 8, last: 14, // 共讨打满八季可以收场，至多十四季
  camps: 18, again: 4, // 每家至多出几营；仗打到第几季再添一回兵
  lean: 0.1, small: 8, // 城少的一家每季有几成奉盟主为宗主；几城以下算少
  aloof: 8, // 被说动退网的，几季之内不再预其事
};

// ———————— 查问 ————————
/** 正与所防的那家交战的几家 */
export const fighters = (st: GameState, n: Net) => n.by.filter((o) => atWar(st, o, n.on));
/** 各家的兵力合起来：接壤的算足，隔着人家的打六折 */
export const netPower = (st: GameState, f: FacId, by: FacId[]) => by.reduce((s, o) => s + power(st, o) * (borders(st, o, f) ? 1 : 0.6), 0);
const names = (st: GameState, by: FacId[]) => by.map((o) => facName(st, o)).join('、');
const chief = (st: GameState, by: FacId[]) => [...by].sort((a, b) => power(st, b) - power(st, a))[0];
/** 和网里哪一家正打得难解难分，坐不到一处 */
const feud = (st: GameState, o: FacId, by: FacId[]) => by.some((m) => atWar(st, o, m) && (m === st.player || o === st.player || st.facs[o].revenge === m || st.facs[m].revenge === o || Math.abs(scoreOf(st, o, m)) >= 50));
/** 眼下肯防 f 的各家（不算玩家：玩家入不入网自己拿主意） */
export function willing(st: GameState, f: FacId, min: number = WARY.join): FacId[] {
  const out: FacId[] = [];
  for (const o of Object.keys(st.facs).filter((x) => x !== st.player && !whyNotJoin(st, x, f, min)).sort((a, b) => waryOf(st, f, b) - waryOf(st, f, a))) if (!feud(st, o, out)) out.push(o);
  return out;
}
/** 对方眼下腾不出手：别处有仗、刚换主、刚裂开 */
const busy = (st: GameState, f: FacId, by: FacId[]) => Object.keys(st.facs).some((o) => st.facs[o].alive && !by.includes(o) && atWar(st, f, o) && borders(st, f, o) && power(st, o) > power(st, f) * 0.25)
  || st.facs[f].exhaustion > 45 || st.turn - Number(st.flags[`split_${f}`] ?? -99) < 8 || st.turn - Number(st.flags[`reign_${f}`] ?? -99) < 5;

// ———————— 结网、入网、退网 ————————
/** 坐到一处的先罢兵 */
function hushed(st: GameState, by: FacId[]) { for (const a of by) for (const b of by) if (a < b && atWar(st, a, b)) makePeace(st, a, b); }
export function form(st: GameState, f: FacId, by: FacId[], head = chief(st, by)): Net {
  const n: Net = { on: f, by: [...by], head, t: st.turn };
  (st.nets ??= []).push(n);
  hushed(st, n.by);
  for (const a of by) for (const b of by) if (a < b) { const r = rel(st, a, b); r.opinion = Math.min(100, Math.max(r.opinion, 0) + 10); }
  log(st, `${names(st, by)}结成包围网，共防${facName(st, f)}，以${facName(st, head)}为盟主`);
  if (f !== st.player && !by.includes(st.player)) tellWorld(st, `各方结网防${facName(st, f)}`, `${facName(st, f)}连年扩张，${names(st, by)}相约共防：其中一方受到攻击，其余各方一同应战。各方推${facName(st, head)}为盟主。`, char(st, st.facs[head].ruler)?.name, [], borders(st, st.player, f) || undefined);
  return n;
}
export function enter(st: GameState, n: Net, o: FacId) {
  if (n.by.includes(o)) return;
  n.by.push(o);
  hushed(st, n.by);
  log(st, `${facName(st, o)}加入防备${facName(st, n.on)}的包围网`);
}
/** 退网。wars：还在打的仗也一并停下 */
export function quit(st: GameState, n: Net, o: FacId, aloof = 0) {
  n.by = n.by.filter((x) => x !== o);
  if (aloof) st.flags[`aloof_${o}_${n.on}`] = st.turn + aloof;
  if (n.head === o && n.by.length) n.head = chief(st, n.by);
}
export function disband(st: GameState, n: Net, why?: string) {
  st.nets = st.nets?.filter((x) => x !== n);
  if (!why) return;
  log(st, `防备${facName(st, n.on)}的包围网解散：${why}`);
  if (n.on === st.player) tell(st, st.player, '包围网解散', `共防本国的各方相继退出盟约，余下者势孤，盟约作废。边境各处驻军陆续撤回。`, undefined, ['各方的戒心仍在，扩张过急仍会再度结网']);
}

// ———————— 共讨 ————————
/** 与 e 接壤的城，郡治在前，没被围的在前 */
const gates = (st: GameState, o: FacId, e: FacId) => countiesOf(st, o).filter((c) => neighbors(c.id).some((x) => county(st, x).owner === e))
  .sort((a, b) => (a.siege ? 1 : 0) - (b.siege ? 1 : 0) || (b.kind === 'seat' ? 1 : 0) - (a.kind === 'seat' ? 1 : 0) || b.pop - a.pop);
/** 一家点兵：离得远的，兵先开到接壤的友军城里 */
function muster(st: GameState, n: Net, o: FacId) {
  const F = st.facs[o], k = Math.floor(Math.min(NET.camps, 3 + countiesOf(st, o).length * 0.5, F.manpower));
  addBuff(st, F, 'net', '诸侯共讨', { att: 0.12, def: 0.12, siege: 0.25, moraleRegen: 4, abroad: -0.3, upkeep: -0.2 }, NET.last);
  const at = gates(st, o, n.on)[0] ?? n.by.filter((m) => m !== o && atWar(st, m, n.on)).flatMap((m) => gates(st, m, n.on))[0];
  if (k < 3 || !at || o === st.player) return; // 玩家的兵自己点
  F.manpower -= k;
  spawnArmy(st, o, at.id, k * 0.7, k * 0.12, k * 0.18, captains(st, o)[0]?.id, 82);
}
/** 入网的一家对所防的那家开战；对方的盟友随后应战 */
export function fight(st: GameState, n: Net, o: FacId) {
  if (!atWar(st, o, n.on)) makeWar(st, o, n.on);
  for (const x of alliesOf(st, n.on)) if (x !== o && !allied(st, x, o) && !atWar(st, x, o) && rel(st, x, o).truce <= 0 && !strays(st, x)) makeWar(st, x, o);
  muster(st, n, o);
}
/** 全网动手（玩家在网里的，出不出兵另问） */
export function strike(st: GameState, n: Net) {
  const f = n.on, go = n.by.filter((o) => o !== st.player);
  n.war = st.turn; n.had = countiesOf(st, f).length; n.warn = undefined; n.call = undefined;
  // 先都算作开战，离得远的才借得到友军的城
  for (const o of go) if (!atWar(st, o, f)) makeWar(st, o, f);
  for (const o of go) fight(st, n, o);
  log(st, `${names(st, go)}共讨${facName(st, f)}，${facName(st, n.head)}为盟主`);
  if (f === st.player) tell(st, f, '各方同时出兵', `${names(st, go)}依约同时出兵，分路攻入本国。${facName(st, n.head)}为盟主。`, char(st, st.facs[n.head].ruler)?.name, ['各方不肯单独议和', '挡住攻势，或使对方厌战，各方自会请求罢兵']);
  else tellWorld(st, `各方共讨${facName(st, f)}`, `${facName(st, n.head)}传檄各方，历数${facName(st, f)}侵夺之事。${names(st, go)}同时出兵，分路攻入其境。`, char(st, st.facs[n.head].ruler)?.name, [], n.by.includes(st.player) || borders(st, st.player, f) || undefined);
}
/** 网里已有人和对方打上了：救一家就是救自己 */
const under = (st: GameState, n: Net) => n.war === undefined && fighters(st, n).length > 0 && netPower(st, n.on, n.by) >= power(st, n.on) * NET.help;
/** 能不能先动手：结成有一阵了，兵力够了；对方正忙，更好下手 */
export function ready(st: GameState, n: Net, wait = NET.wait): boolean {
  return n.war === undefined && st.turn - n.t >= wait && n.by.length >= 2 && netPower(st, n.on, n.by) >= power(st, n.on) * NET.edge * (busy(st, n.on, n.by) ? NET.busy : 1);
}

/** 共讨打成了什么样：对方丢了几成城，仗打得顺不顺 */
export function standing(st: GameState, n: Net) {
  const now = countiesOf(st, n.on).length, had = Math.max(1, n.had ?? now), L = fighters(st, n), w = L.reduce((s, o) => s + power(st, o), 0) || 1;
  return { lost: (had - now) / had, score: L.reduce((s, o) => s + scoreOf(st, o, n.on) * power(st, o), 0) / w, n: L.length, long: st.turn - (n.war ?? st.turn) };
}
export function verdict(st: GameState, n: Net): NonNullable<Net['end']> | null {
  const x = standing(st, n);
  if (!st.facs[n.on]?.alive || x.lost >= 0.3 || (x.lost >= 0.18 && x.long >= 4)) return 'win';
  if (!x.n || x.score <= -45) return x.lost > 0.08 ? 'draw' : 'lose';
  if (x.long < NET.stint) return null;
  if (x.lost >= 0.07) return 'win';
  if (x.lost <= -0.02 || x.score <= -12) return 'lose';
  return x.long >= NET.last ? 'draw' : null;
}
/** 对方再让出来的边城：故土先归原主，其余归挨着的那家。每家至多两处 */
export function cessions(st: GameState, n: Net, L: FacId[] = fighters(st, n)): { c: County; to: FacId }[] {
  const f = n.on, cap = county(st, st.facs[f].capital)?.jun, all = countiesOf(st, f), most = Math.max(1, Math.min(6, Math.round((n.had ?? all.length) * 0.06))), got = new Map<FacId, number>(), out: { c: County; to: FacId }[] = [];
  if (all.length < 4) return [];
  const pick = all.filter((c) => c.jun !== cap && !c.siege).flatMap((c) => {
    const near = neighbors(c.id).map((x) => county(st, x).owner), to = L.includes(c.core) && near.some((o) => L.includes(o)) ? c.core : near.find((o) => L.includes(o));
    return to ? [{ c, to, v: (to === c.core ? 4 : 0) + (c.kind === 'seat' ? 2 : 0) + c.pop * 0.05 }] : [];
  }).sort((a, b) => b.v - a.v);
  for (const x of pick) { if (out.length >= most) break; if ((got.get(x.to) ?? 0) >= 2) continue; got.set(x.to, (got.get(x.to) ?? 0) + 1); out.push({ c: x.c, to: x.to }); }
  return out;
}
/** 收场。win：各家得地，对方气沮；lose：挡住了，各家就此罢手；draw：两边都打不动了 */
export function settle(st: GameState, n: Net, end: NonNullable<Net['end']>, o: { cede?: boolean; coin?: number } = {}) {
  const f = n.on, F = st.facs[f], L = fighters(st, n), who = names(st, L), head = facName(st, n.head), given: string[] = [];
  if (F?.alive && end === 'win' && o.cede !== false) for (const { c, to } of cessions(st, n)) {
    const core = c.core;
    alarm(st, to, [{ c, from: f }], 'cede');
    transfer(st, c.id, to);
    if (core !== to) c.core = core; // 让出来的地，原主记着
    given.push(c.name);
  }
  const coin = Math.min(Math.max(0, F?.coin ?? 0), o.coin ?? (end === 'win' ? (F?.income?.coin ?? 0) * 0.5 : 0));
  if (coin > 0 && L.length) { F.coin -= coin; for (const x of L) st.facs[x].coin += coin / L.length; }
  // 打胜的各家留下占着的地方，挡住了的一方也留下它占着的；相持不下的，各归旧界
  for (const x of L) makePeace(st, x, f, { keep: (c) => (end === 'win' ? c.owner !== f : end === 'lose' && c.owner === f) });
  for (const x of n.by) sway(st, f, x, -waryOf(st, f, x) * (end === 'lose' ? 0.5 : 0.6));
  if (F?.alive) {
    F.prestige = Math.max(0, F.prestige + (end === 'win' ? -20 : end === 'lose' ? 25 : 0));
    F.legit = Math.max(0, Math.min(100, F.legit + (end === 'win' ? -5 : end === 'lose' ? 6 : 0)));
    F.buffs = (F.buffs ?? []).filter((b) => b.id !== 'net');
  }
  for (const x of L) {
    const X = st.facs[x];
    X.prestige = Math.max(0, X.prestige + (end === 'win' ? 10 : end === 'lose' ? -8 : 0));
    X.buffs = (X.buffs ?? []).filter((b) => b.id !== 'net');
    for (const y of L) if (x < y) { const r = rel(st, x, y); r.opinion = Math.min(100, r.opinion + (end === 'win' ? 15 : 5)); }
  }
  if (end === 'win') gather(st, n, L);
  disband(st, n);
  const text = end === 'win' ? `${facName(st, f)}不敌${who || head}，罢兵议和${given.length ? `，让出${given.join('、')}` : ''}。` : end === 'lose' ? `${facName(st, f)}挡住${who || '各方'}，包围网就此瓦解。` : `${facName(st, f)}与${who || '各方'}相持不下，各自罢兵。`;
  log(st, text);
  if (f !== st.player) tellWorld(st, end === 'win' ? `${facName(st, f)}向各方请和` : end === 'lose' ? '包围网瓦解' : '各方罢兵', text, char(st, st.facs[n.head]?.ruler)?.name, [], n.by.includes(st.player) || borders(st, st.player, f) || undefined);
}
/** 打胜之后，城少又挨着盟主的，索性奉盟主为宗主 */
function gather(st: GameState, n: Net, L: FacId[]) {
  const h = n.head, H = st.facs[h];
  if (h === st.player || !H?.alive || !L.includes(h) || H.overlord) return;
  for (const x of L) if (weak(st, x, h) && rand(st) < 0.4) makeVassal(st, h, x);
}

// ———————— 拆网 ————————
/** 遣使解释：花钱花名望，消去一家的戒心；一家六季之内只听一回 */
export const APPEASE = { prestige: 5, coin: 40, rest: 6 };
const APPEASE_KEY = (f: FacId, o: FacId) => `shi_${f}_${o}`;
export const appeaseCost = (st: GameState, f: FacId) => ({ coin: Math.round((APPEASE.coin + (st.facs[f].income?.coin ?? 60) * 0.25) / 5) * 5, prestige: APPEASE.prestige });
/** 使者的口才：主公、谋主和帐下最善辞令的，取高的一位 */
export const envoyOf = (st: GameState, f: FacId) => st.chars.filter((c) => c.fac === f && c.status === 'active' && c.id !== st.facs[f].ruler && c.sex !== 'f').sort((a, b) => Math.max(b.wit, b.pol) - Math.max(a.wit, a.pol))[0];
export const appeaseGain = (st: GameState, f: FacId) => { const c = envoyOf(st, f); return Math.round(10 + Math.max(0, Math.min(10, (c ? Math.max(c.wit, c.pol) : 8) - 9))); };
export function whyAppease(st: GameState, f: FacId, o: FacId): string | null {
  const F = st.facs[f], k = appeaseCost(st, f), left = Number(st.flags[APPEASE_KEY(f, o)] ?? -99) + APPEASE.rest - st.turn;
  if (atWar(st, f, o)) return '正在交战';
  if (waryOf(st, f, o) < 1) return '对方并无戒心';
  if (left > 0) return `使者新返，${left} 季后可再遣`;
  if (F.coin < k.coin) return '钱不足';
  return F.prestige < k.prestige ? '名望不足' : null;
}
export function appease(st: GameState, f: FacId, o: FacId) {
  if (whyAppease(st, f, o)) return;
  const F = st.facs[f], k = appeaseCost(st, f);
  F.coin -= k.coin; F.prestige -= k.prestige;
  st.facs[o].coin += k.coin * 0.6;
  st.flags[APPEASE_KEY(f, o)] = st.turn;
  sway(st, f, o, -appeaseGain(st, f));
  rel(st, f, o).opinion = Math.min(100, rel(st, f, o).opinion + 5);
}
/** 手里哪几处是 o 的故土，挨着对方的在前 */
export const homesOf = (st: GameState, f: FacId, o: FacId) => countiesOf(st, f).filter((c) => c.core === o && c.id !== st.facs[f].capital).sort((a, b) => (neighbors(b.id).some((x) => county(st, x).owner === o) ? 1 : 0) - (neighbors(a.id).some((x) => county(st, x).owner === o) ? 1 : 0) || (b.kind === 'seat' ? 1 : 0) - (a.kind === 'seat' ? 1 : 0));
export const backGain = (c: County) => (c.kind === 'seat' ? 25 : 12);
/** 归还故土：最灵，也最贵 */
export function giveBack(st: GameState, f: FacId, id: string) {
  const c = county(st, id), o = c.core;
  if (c.owner !== f || o === f || !st.facs[o]?.alive || st.facs[f].capital === id) return;
  transfer(st, id, o);
  sway(st, f, o, -backGain(c));
  const r = rel(st, f, o); r.opinion = Math.min(100, r.opinion + (c.kind === 'seat' ? 25 : 12));
  st.facs[f].legit = Math.min(100, st.facs[f].legit + (c.kind === 'seat' ? 3 : 1));
  log(st, `${facName(st, f)}将${c.name}归还${facName(st, o)}`);
}

// ———————— 玩家出面 ————————
export const PROPOSE = { prestige: 20, coin: 60, min: 38 };
/** 应者：戒心差一点的也肯来，交情不能太坏 */
export const answerers = (st: GameState, me: FacId, f: FacId) => willing(st, f, PROPOSE.min).filter((o) => o !== me && !atWar(st, me, o) && rel(st, me, o).opinion > -30);
/** 倡议各家共防某家：不能则说明缘故 */
export function whyPropose(st: GameState, me: FacId, f: FacId): string | null {
  const F = st.facs[me];
  if (netOn(st, f)) return '已有包围网';
  if (F.overlord || F.guest) return '本方依附于人';
  if (netWith(st, me)) return '本方已在他网之中';
  if (bound(st, me, f)) return '与对方有盟约';
  if (rel(st, me, f).truce > 0) return `停战协议尚余 ${rel(st, me, f).truce} 季`;
  if (answerers(st, me, f).length < 2) return '响应者不足两家';
  if (F.prestige < PROPOSE.prestige) return '名望不足';
  return F.coin < PROPOSE.coin ? '钱不足' : null;
}
export function propose(st: GameState, me: FacId, f: FacId) {
  if (whyPropose(st, me, f)) return;
  const F = st.facs[me];
  F.prestige -= PROPOSE.prestige; F.coin -= PROPOSE.coin;
  const n = form(st, f, [me, ...answerers(st, me, f)], me);
  n.told = true;
}
/** 入网防某家（网已经在了） */
export function whyEnter(st: GameState, me: FacId, n: Net): string | null {
  if (n.by.includes(me)) return '已在网中';
  if (n.by.some((m) => atWar(st, me, m))) return `正与${facName(st, n.by.find((m) => atWar(st, me, m))!)}交战`;
  const F = st.facs[me];
  if (F.overlord || F.guest) return '本方依附于人';
  return whyNotJoin(st, me, n.on, 0);
}
/** 做盟主的传檄动手 */
export function whyUrge(st: GameState, me: FacId, n: Net): string | null {
  if (n.head !== me) return '须由盟主传檄';
  if (n.war !== undefined) return '正在共讨';
  if (st.turn - n.t < 1) return '新盟初立，尚需一季';
  return netPower(st, n.on, n.by) < power(st, n.on) * 0.7 ? '各方兵力合计不足对方七成' : null;
}
/** 做盟主的传檄：全网与本方一同出兵 */
export function urge(st: GameState, me: FacId) {
  const n = netWith(st, me);
  if (!n || whyUrge(st, me, n)) return;
  strike(st, n);
  st.flags.net_xi = `${n.on}|${n.war}`; // 自己传的檄，不必再来问出不出兵
  fight(st, n, me);
}
/** 玩家从网里退出来 */
export function leave(st: GameState, me: FacId) {
  const n = netWith(st, me);
  if (!n) return;
  quit(st, n, me, NET.aloof);
  st.facs[me].prestige = Math.max(0, st.facs[me].prestige - 10);
  for (const o of n.by) { const r = rel(st, me, o); r.opinion = Math.max(-100, r.opinion - 15); }
  log(st, `${facName(st, me)}退出防备${facName(st, n.on)}的包围网`);
}

// ———————— 每季一回 ————————
/** 守望相助：在网里一天，城就好守一天，钱粮也互通有无 */
const guard = (st: GameState, n: Net) => { for (const o of n.by) addBuff(st, st.facs[o], 'ward', '守望相助', { def: 0.18, att: 0.05, garrison: 0.3, moraleRegen: 2, coin: 0.1, grain: 0.1 }, 2); };
/** 强邻在侧，城少的索性奉盟主为宗主 */
function rallyTo(st: GameState, n: Net) {
  const h = n.head;
  if (h === st.player) return;
  for (const x of n.by) if (weak(st, x, h) && rand(st) < NET.lean) { quit(st, n, x); makeVassal(st, h, x); return; }
}
/** 城少、没有名号、主公也没有大志，又挨着盟主 */
export const weak = (st: GameState, x: FacId, h: FacId) => { const X = st.facs[x]; return x !== h && x !== st.player && !X.rank && !PROUD.has(X.ruler) && countiesOf(st, x).length <= NET.small && countiesOf(st, h).length > countiesOf(st, x).length * 2 && borders(st, x, h) && !strange(x, h) && !atWar(st, x, h); };
/** 电脑被人结了网：挑最松动的一家去解释 */
function defuse(st: GameState, n: Net) {
  const f = n.on, F = st.facs[f];
  if (f === st.player || F.coin < appeaseCost(st, f).coin * 2.5 || rand(st) > 0.45) return;
  const o = n.by.filter((x) => x !== st.player && !whyAppease(st, f, x)).sort((a, b) => waryOf(st, f, a) - waryOf(st, f, b))[0];
  if (o && waryOf(st, f, o) - appeaseGain(st, f) < WARY.stay + 12) appease(st, f, o);
}
/** 盟友也怕养虎：戒心深到一定地步，盟约就守不住了 */
function forsake(st: GameState) {
  for (const f of Object.keys(st.facs)) for (const { o } of warySet(st, f, WARY.break - swell(st, f, 0.3) * WARY.breakK)) {
    const r = rel(st, f, o);
    if (!r.ally || o === st.player || r.kin && rand(st) < 0.5 || rand(st) > 0.25) continue;
    r.ally = false; r.opinion = Math.min(r.opinion, 20);
    log(st, `${facName(st, o)}忌惮${facName(st, f)}兵势日盛，解除盟约`);
    if (f === st.player) st.pending.push({ id: 'n' + st.nextId++, def: 'notice', title: `${facName(st, o)}解除盟约`, portrait: char(st, st.facs[o].ruler)?.name, body: `${facName(st, o)}遣使送还盟书，称近年四邻疆界屡变，不敢再以盟友自安。`, options: [{ id: 'ok', label: '确认', effects: ['两方不再是盟友', `${facName(st, o)}戒心已深`] }] });
  }
}
/** 不够格的退出去，凑不成网的散掉 */
function prune(st: GameState, n: Net): boolean {
  const F = st.facs[n.on];
  if (!F?.alive || F.overlord) { disband(st, n, F?.alive ? `${facName(st, n.on)}已依附于人` : undefined); return false; }
  for (const o of [...n.by]) {
    const why = whyNotJoin(st, o, n.on, o === st.player || n.war !== undefined ? 0 : WARY.stay);
    if (!why) continue;
    quit(st, n, o);
    if (st.facs[o]?.alive) log(st, `${facName(st, o)}退出防备${facName(st, n.on)}的包围网`);
  }
  if (n.by.length >= 2) return true;
  if (n.war !== undefined) settle(st, n, countiesOf(st, n.on).length < (n.had ?? 0) * 0.9 ? 'draw' : 'lose'); else disband(st, n, '各方离散');
  return false;
}
export function leagueTick(st: GameState) {
  const L = levelOf(st);
  for (const n of [...(st.nets ?? [])]) {
    if (!prune(st, n)) continue;
    const f = n.on, me = f === st.player;
    if (n.war !== undefined) {
      if (n.call) { n.call = undefined; for (const o of n.by) if (o !== st.player) fight(st, n, o); }
      else if (st.turn - n.war === NET.again) for (const o of fighters(st, n)) if (o !== st.player) muster(st, n, o);
      const end = verdict(st, n);
      if (!end) continue;
      if (!me || !st.facs[f].alive || (n.due !== undefined && st.turn >= n.due)) settle(st, n, end); // 打玩家的，和约由玩家答复；拖过两季，按例收场
      else if (n.due === undefined) { n.end = end; n.due = st.turn + 2; }
      continue;
    }
    for (const o of willing(st, f, WARY.follow)) if (!n.by.includes(o) && !netWith(st, o) && !feud(st, o, n.by) && rand(st) < NET.enter) enter(st, n, o);
    if (n.head !== st.player) n.head = chief(st, n.by.filter((o) => o !== st.player));
    guard(st, n);
    rallyTo(st, n);
    defuse(st, n);
    const help = under(st, n);
    if (!help && (n.head === st.player || !ready(st, n))) { n.warn = undefined; continue; } // 玩家当盟主，先不先动手由玩家定
    if (me) {
      if (n.warn !== undefined) strike(st, n);
      else if (help || rand(st) < NET.strike * L.net) n.warn = st.turn; // 先有风声，留一季应对
    } else if (help || rand(st) < NET.strike) strike(st, n);
  }
  forsake(st);
  // 还没有网的，看看凑不凑得齐
  for (const f of Object.keys(st.facs)) {
    const F = st.facs[f];
    if (!F.alive || !F.wary || netOn(st, f)) continue;
    const by = willing(st, f).filter((o) => !netWith(st, o));
    if (by.length < (swell(st, f, NET.pair) > 0 ? 2 : NET.few) || netPower(st, f, by) < power(st, f) * NET.dare) continue;
    if (rand(st) < NET.form * (f === st.player ? Math.max(0.5, L.net) : 1)) form(st, f, by);
  }
}

/** 给界面看的：这份戒心是怎么来的 */
export function wariness(st: GameState, f: FacId, o: FacId) {
  const { big, home } = footing(st, f, o), v = waryOf(st, f, o);
  return { v, big: Math.min(v, big), home: Math.min(Math.max(0, v - big), home), fresh: Math.max(0, v - big - home) };
}
