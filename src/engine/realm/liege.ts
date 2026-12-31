// 宗主与附庸：劝其归附，定贡赋轻重，抚慰，一季季归并；离心深了的举兵自立，别的附庸或相从，许了外援的出兵相助。
// 离心几分、从哪里来，在 world/liege.ts。各家同一套规矩，电脑怎么用在 ai/liege.ts，到了玩家头上的几件事在 tales/liege_tales.ts。
import { TRIBE } from '../../data/tribes';
import { giveArmy } from '../core/armies';
import { dropMods } from '../core/memo';
import { LIEGE, SPY } from '../core/rules';
import type { Bond, FacId, GameState, Ledger, Tax } from '../core/types';
import { hz, q } from '../core/units';
import { allied, atWar, char, chiefOf, countiesOf, county, enemiesOf, facName, log, rand, rel, rk, scoreOf, startWar, stopWar } from '../core/util';
import { tell, tellWorld } from '../world/evkit';
import { APART, apart, borders, isTribe, power } from '../world/facts';
import { isKin } from '../world/family';
import { holdOf } from '../world/hold';
import { backerOf, bondOf, breadth, liegeOf, PROUD, strayOf, strays, subsOf, taxOf } from '../world/liege';
import { mod } from '../world/mods';
import { ringIn } from '../world/ring';
import { rivalry } from '../world/rival';
import { passOn, share } from '../world/spoils';
import { strikeOff } from '../world/staff';
import { alarm, waryOf } from '../world/wary';

const L = LIEGE;
/** 记账用的约；没有就立一份 */
function pledge(st: GameState, s: FacId): Bond {
  const S = st.facs[s];
  return bondOf(st, s) ?? (S.bond = { of: S.overlord! });
}
/** 一时之感：抚慰、策动、眼看别家被归并 */
export function tilt(st: GameState, s: FacId, v: number) {
  if (!liegeOf(st, s)) return;
  const B = pledge(st, s), x = Math.max(L.tiltMin, Math.min(L.tiltMax, (B.tilt ?? 0) + v));
  B.tilt = x || undefined;
}

// ———————— 归附 ————————
/** 小势力愿不愿意归附 */
export function vassalAcceptance(st: GameState, over: FacId, sub: FacId): { ok: boolean; why: string } {
  const A = st.facs[over], B = st.facs[sub];
  if (!A?.alive || !B?.alive) return { ok: false, why: '无效' };
  if (B.overlord) return { ok: false, why: '已有宗主' };
  if (A.overlord) return { ok: false, why: '本方亦为附庸' };
  if (sub === st.player) return { ok: false, why: '玩家' };
  if (apart(st, over, sub)) return { ok: false, why: APART };
  const ratio = countiesOf(st, over).length / Math.max(1, countiesOf(st, sub).length);
  const op = rel(st, over, sub).opinion + mod(st, A, 'opinion');
  const war = atWar(st, over, sub);
  const need = war ? 3 : 5;
  if (A.minor) return { ok: false, why: '本方势力过小' };
  if (B.rank >= 1) return { ok: false, why: '已称公称王，不愿归附' };
  if (PROUD.has(B.ruler)) return { ok: false, why: `${char(st, B.ruler)?.name ?? ''}志在天下，不愿归附` };
  if (TRIBE[sub]) {
    // 部族看的是威望、交情和兵威，不看地盘
    const k = power(st, over) / Math.max(1, power(st, sub));
    if (war) {
      const sc = scoreOf(st, over, sub);
      if (sc < 20 && k < 6) return { ok: false, why: `战争分须达 20（现 ${Math.round(sc)}），或兵力为对方 6 倍` };
      return { ok: true, why: '兵临寨前，愿意归降' };
    }
    if (k < 2) return { ok: false, why: '兵力须为对方 2 倍' };
    if (A.prestige < 40) return { ok: false, why: `名望须达 ${q('prestige', 40)}（现 ${q('prestige', A.prestige)}）` };
    if (op < 30) return { ok: false, why: `好感须达 30（现 ${Math.round(op)}）` };
    return { ok: true, why: '愿奉正朔，受印绶' };
  }
  if (ratio < need) return { ok: false, why: `疆域须为对方 ${need} 倍（现不足 ${Math.max(1, Math.ceil(ratio))} 倍）` };
  if (war && scoreOf(st, over, sub) < 20 && ratio < 6) return { ok: false, why: `战争分须达 20（现 ${Math.round(scoreOf(st, over, sub))}）` };
  if (!war && op < 30) return { ok: false, why: `好感须达 30（现 ${Math.round(op)}）` };
  return { ok: true, why: war ? '兵临城下，愿意归降' : '愿意归附' };
}
export function makeVassal(st: GameState, over: FacId, sub: FacId) {
  const B = st.facs[sub], tail = subsOf(st, sub).filter((x) => x !== over && !st.facs[x].guest); // 它自己的附庸，随之改奉新宗主
  alarm(st, over, [sub, ...tail].flatMap((x) => countiesOf(st, x).map((c) => ({ c, from: x }))), 'vassal');
  const r = rel(st, over, sub);
  if (r.war) { share(st, over, sub, (c) => chiefOf(st, c.owner) === over); stopWar(r); for (const a of st.armies) if ((a.fac === over || a.fac === sub) && a.order.k === 'attack') a.order = { k: 'hold' }; }
  B.guest = B.broke = undefined;
  r.ally = false; r.opinion = Math.max(r.opinion, 20);
  for (const x of [sub, ...tail]) { const X = st.facs[x]; X.overlord = over; X.bond = undefined; X.vassalSince = st.turn; }
  for (const c of st.counties) if (c.siege && ((c.siege.by === over && c.owner === sub) || (c.siege.by === sub && c.owner === over))) c.siege = undefined;
  // 归附之后，与宗主、与同一宗主的各家不再交兵
  for (const x of [sub, ...tail]) for (const e of Object.keys(st.facs)) if (atWar(st, x, e) && (e === over || st.facs[e].overlord === over)) stopWar(rel(st, x, e));
  log(st, `${B.name}归附${facName(st, over)}`);
  if (tail.length) log(st, `${tail.map((x) => facName(st, x)).join('、')}随之改奉${facName(st, over)}`);
}

// ———————— 贡赋、抚慰 ————————
export const TAX_NAME: Record<Tax, string> = { shield: '藩屏', light: '减免', fair: '常例', heavy: '加征' };
export function whyTax(st: GameState, o: FacId, s: FacId, tax: Tax): string | null {
  const B = bondOf(st, s), wait = (B?.taxAt ?? -99) + L.taxGap - st.turn;
  if (liegeOf(st, s) !== o) return '并非本方附庸';
  if (taxOf(st, s) === tax) return '现行即是';
  if (tax === 'shield' && B?.merge !== undefined) return '正在归并';
  return wait > 0 ? `前次更定未久，${hz(wait)}季后再议` : null;
}
/** 定贡赋轻重；立为藩屏的免贡，许其增兵 */
export function setTax(st: GameState, o: FacId, s: FacId, tax: Tax): boolean {
  if (whyTax(st, o, s, tax)) return false;
  const B = pledge(st, s), was = B.tax ?? 'fair';
  B.tax = tax === 'fair' ? undefined : tax;
  B.taxAt = st.turn;
  if (tax === 'shield' || was === 'shield') dropMods(st.facs[s]);
  if (o === st.player || s === st.player) log(st, tax === 'shield' ? `${facName(st, o)}以${facName(st, s)}为藩屏，免其贡赋` : `${facName(st, s)}之贡赋改为${TAX_NAME[tax]}`);
  return true;
}
export function whySoothe(st: GameState, o: FacId, s: FacId): string | null {
  const wait = (bondOf(st, s)?.soothed ?? -99) + L.soothe.gap - st.turn;
  if (liegeOf(st, s) !== o) return '并非本方附庸';
  if (wait > 0) return `前次抚慰未久，${hz(wait)}季后再议`;
  return st.facs[o].prestige < L.soothe.fame ? '名望不足' : null;
}
/** 抚慰：遣使存问，厚其礼数 */
export function soothe(st: GameState, o: FacId, s: FacId): boolean {
  if (whySoothe(st, o, s)) return false;
  const r = rel(st, o, s);
  st.facs[o].prestige -= L.soothe.fame;
  pledge(st, s).soothed = st.turn;
  tilt(st, s, L.soothe.tilt);
  r.opinion = Math.min(100, r.opinion + L.soothe.love);
  return true;
}

// ———————— 归并 ————————
const M = L.merge;
export const mergeTerm = (s: FacId) => (TRIBE[s] ? M.tribeTerm : M.term);
export const mergeMost = (st: GameState, o: FacId) => M.most + (st.facs[o].rank >= 2 ? 1 : 0);
export const merging = (st: GameState, o: FacId): FacId[] => subsOf(st, o).filter((s) => bondOf(st, s)?.merge !== undefined);
/** 还不能着手归并的缘故 */
export function whyMerge(st: GameState, o: FacId, s: FacId): string | null {
  const S = st.facs[s], love = TRIBE[s] ? M.tribeLove : M.love, left = mergeTerm(s) - (st.turn - (S?.vassalSince ?? 0));
  if (liegeOf(st, s) !== o) return '并非本方附庸';
  if (bondOf(st, s)?.merge !== undefined) return '正在归并';
  if (taxOf(st, s) === 'shield') return '已立为藩屏，不能归并';
  if (left > 0) return `归附满${hz(mergeTerm(s))}季方可归并（尚差${hz(left)}季）`;
  if (rel(st, o, s).opinion < love) return `好感须达 ${love}（现 ${Math.round(rel(st, o, s).opinion)}）`;
  if (strayOf(st, s) >= L.off) return `离心须低于 ${L.off}（现 ${Math.round(strayOf(st, s))}）`;
  if (merging(st, o).length >= mergeMost(st, o)) return `同时至多归并${hz(mergeMost(st, o))}家`;
  return st.facs[o].prestige < M.fame ? '名望不足' : null;
}
/** 归并停顿的缘故 */
export function mergeStall(st: GameState, o: FacId, s: FacId): string | null {
  const c = county(st, st.facs[s].capital);
  if (strays(st, s)) return '离心过深';
  if (c && (c.owner !== s || c.siege)) return '治所失陷或被围';
  return st.facs[o].prestige < M.fame ? '名望不足' : null;
}
/** 归并每季办几成，从哪几样来 */
export function mergeRate(st: GameState, o: FacId, s: FacId): { v: number; parts: Ledger[] } {
  const base = 100 / (M.base + breadth(st, s) * M.per), O = st.facs[o], A = char(st, O.steward), R = char(st, st.facs[s].ruler), parts: Ledger[] = [{ label: '按疆域大小', v: base }];
  if (A && A.pol > 10) parts.push({ label: `长史${A.name}之政`, v: base * (A.pol - 10) * M.pol });
  if (R && isKin(st, R, O.ruler)) parts.push({ label: '宗亲', v: base * M.kin });
  if (isTribe(s)) parts.push({ label: '改设郡县', v: base * M.tribe });
  return { v: parts.reduce((a, x) => a + x.v, 0), parts };
}
/** 照眼下的快慢，还要几季 */
export const mergeLeft = (st: GameState, o: FacId, s: FacId) => Math.max(1, Math.ceil((100 - (bondOf(st, s)?.merge ?? 0)) / mergeRate(st, o, s).v));
export function startMerge(st: GameState, o: FacId, s: FacId): boolean {
  if (whyMerge(st, o, s)) return false;
  pledge(st, s).merge = 0;
  log(st, `${facName(st, o)}着手归并${facName(st, s)}`);
  return true;
}
/** 中止：办到一半的都不作数 */
export function stopMerge(st: GameState, s: FacId) { const B = bondOf(st, s); if (B) B.merge = undefined; }
/** 归并办成：疆土、兵马、人物都归宗主；其余附庸见了，各怀忧惧 */
function annex(st: GameState, o: FacId, s: FacId) {
  const S = st.facs[s], n = countiesOf(st, s).length, name = S.name;
  alarm(st, o, countiesOf(st, s).map((c) => ({ c, from: s })), 'annex');
  for (const c of countiesOf(st, s)) { const calm = holdOf(st, c) === 'own'; passOn(st, c, o); if (calm) c.reg = o; } // 早已在它治下编过户的，换个名籍而已
  for (const a of st.armies) if (a.fac === s) giveArmy(st, a, o);
  for (const ch of st.chars) if (ch.fac === s && ch.status === 'active') { ch.fac = o; ch.loyalty = Math.min(ch.loyalty, 60); }
  strikeOff(st, s, { heir: o });
  const rest = subsOf(st, o).filter((x) => liegeOf(st, x));
  for (const x of rest) { tilt(st, x, M.gloom); rel(st, o, x).opinion -= M.sour; }
  log(st, `${facName(st, o)}归并${name}`);
  tell(st, o, `归并${name}`, `${name}版籍、府库、兵马尽归本国，其地改由本国直辖。`, char(st, S.ruler)?.name, [`得${hz(n)}城`, ...(rest.length ? [`其余附庸离心 +${M.gloom}，好感 −${M.sour}`] : [])]);
}

// ———————— 外援 ————————
export const backed = (st: GameState, f: FacId): FacId[] => Object.keys(st.facs).filter((s) => st.facs[s].alive && bondOf(st, s)?.back?.f === f);
/** f 不能暗许 s 外援的缘故 */
export function whyBack(st: GameState, f: FacId, s: FacId): string | null {
  const F = st.facs[f], o = liegeOf(st, s);
  if (!o || o === f || f === s) return '对方并非他国附庸';
  if (F.overlord || F.court || F.rebel) return '本方不能自主';
  if (allied(st, f, o)) return `本方与${facName(st, o)}有盟约`;
  if (backerOf(st, s)) return backerOf(st, s) === f ? '已许其外援' : `${facName(st, backerOf(st, s)!)}已许其外援`;
  if (!borders(st, f, o) && !borders(st, f, s)) return '疆界不相接';
  if (s !== st.player && strayOf(st, s) < L.back.from) return `对方离心须达 ${L.back.from}（现 ${Math.round(strayOf(st, s))}）`;
  if (rel(st, f, s).opinion < 0) return `好感须达 0（现 ${Math.round(rel(st, f, s).opinion)}）`;
  if (backed(st, f).length >= L.back.most) return `至多许${hz(L.back.most)}家外援`;
  return F.coin < L.back.coin ? '钱不足' : null;
}
/** 暗许外援：资以钱粮，约定举兵之日出兵相助 */
export function back(st: GameState, f: FacId, s: FacId): boolean {
  if (whyBack(st, f, s)) return false;
  st.facs[f].coin -= L.back.coin;
  pledge(st, s).back = { f, at: st.turn };
  if (f === st.player || s === st.player) log(st, `${facName(st, f)}暗许${facName(st, s)}外援`);
  return true;
}
/** 收回前约 */
export function unback(st: GameState, f: FacId, s: FacId) { const B = bondOf(st, s); if (B?.back?.f !== f) return; B.back = undefined; rel(st, f, s).opinion -= 15; }
/** 身为附庸，暗中求援于 x：它与宗主有隙、又帮得上忙，才肯应 */
export function whySeek(st: GameState, s: FacId, x: FacId): string | null {
  const o = liegeOf(st, s), X = st.facs[x];
  if (!o || !X?.alive || x === o || x === s) return '无效目标';
  if (X.overlord || X.court || X.rebel || isTribe(x)) return '对方不能自主';
  if (backerOf(st, s)) return `${facName(st, backerOf(st, s)!)}已许外援`;
  if (allied(st, x, o)) return `对方与${facName(st, o)}有盟约`;
  if (!borders(st, x, o) && !borders(st, x, s)) return '疆界不相接';
  if (!atWar(st, x, o) && !rivalry(st, x, o) && waryOf(st, o, x) < 30 && rel(st, x, o).opinion > -20) return `对方与${facName(st, o)}并无嫌隙`;
  if (rel(st, x, s).opinion < 10) return `好感须达 10（现 ${Math.round(rel(st, x, s).opinion)}）`;
  return power(st, x) < power(st, o) * 0.4 ? '对方军力单薄，不敢应允' : null;
}
export function seek(st: GameState, s: FacId, x: FacId): boolean {
  if (whySeek(st, s, x)) return false;
  pledge(st, s).back = { f: x, at: st.turn };
  log(st, `${facName(st, x)}暗许${facName(st, s)}外援`);
  return true;
}
/** 策动：借在其境内的眼线，挑动附庸疏远宗主 */
export function whySow(st: GameState, f: FacId, s: FacId): string | null {
  const n = ringIn(st, f, s)?.n ?? 0, o = liegeOf(st, s), wait = (bondOf(st, s)?.lured ?? -99) + SPY.lureGap - st.turn;
  if (!o || o === f) return '对方并非他国附庸';
  if (allied(st, f, o)) return `本方与${facName(st, o)}有盟约`;
  if (n < SPY.lure) return `眼线须达 ${SPY.lure}（现 ${Math.floor(n)}）`;
  return wait > 0 ? `近来流言已多，${hz(wait)}季后方可取信` : null;
}
export function sow(st: GameState, f: FacId, s: FacId): boolean {
  if (whySow(st, f, s)) return false;
  st.facs[f].ring![s].n -= SPY.lure;
  pledge(st, s).lured = st.turn;
  tilt(st, s, SPY.tilt);
  if (f === st.player || st.facs[s].overlord === st.player) log(st, `${facName(st, s)}与${facName(st, st.facs[s].overlord!)}之间流言渐起，离心 +${SPY.tilt}`);
  return true;
}

// ———————— 自立 ————————
/** 同一宗主之下，也有心背离的几家（玩家自己做主，不算在内） */
export const followers = (st: GameState, s: FacId): FacId[] => { const o = liegeOf(st, s); return o ? subsOf(st, o).filter((x) => x !== s && strays(st, x)) : []; };
/** 举兵之日的军力，是宗主的几成：自己，相从的，外援 */
export function daring(st: GameState, s: FacId): number {
  const o = liegeOf(st, s), x = backerOf(st, s);
  if (!o) return 0;
  return (power(st, s) + followers(st, s).reduce((a, y) => a + power(st, y) * L.rise.follow, 0) + (x ? power(st, x) * 0.5 : 0)) / Math.max(1, power(st, o));
}
/** 这一季举兵的可能 */
export function riseOdds(st: GameState, s: FacId): number {
  const o = liegeOf(st, s), v = o ? strayOf(st, s) : 0, k = o && v >= L.off ? daring(st, s) : 0, R = L.rise;
  if (!o || v < L.off) return 0;
  const busy = v >= 60 && enemiesOf(st, o).some((e) => power(st, e) > power(st, o) * 0.4);
  return Math.min(R.most, (v >= L.free ? R.free : 0) + (k >= 0.5 ? R.half : 0) + (k >= 1 ? R.even : 0) + (busy ? R.busy : 0));
}
/** 脱离宗主，两家开战。by 是先动手的一方 */
function part(st: GameState, f: FacId, o: FacId, by = f) {
  const S = st.facs[f], shield = taxOf(st, f) === 'shield';
  S.overlord = S.bond = undefined;
  S.broke = { of: o, at: st.turn };
  if (shield) dropMods(S);
  startWar(st, f, o, { by }).opinion = -60;
  log(st, by === f ? `${S.name}背弃${facName(st, o)}，举兵自立` : `${facName(st, o)}先发制人，出兵讨伐${S.name}`);
}
/** 宗主先动手：其余怀有二心的、许了外援的，都来不及响应 */
export function forestall(st: GameState, o: FacId, s: FacId) { if (st.facs[s]?.overlord === o) part(st, s, o, o); }
/** 平息反状 */
export function calm(st: GameState, s: FacId) { const B = bondOf(st, s); if (B) B.brew = undefined; }
/** 举兵自立：离心的附庸或相从，许了外援的践约出兵 */
export function breakFree(st: GameState, f: FacId) {
  const S = st.facs[f], o = S?.overlord;
  if (!o) return;
  const O = st.facs[o], x = liegeOf(st, f) ? backerOf(st, f) : undefined, with_ = followers(st, f).filter((y) => strayOf(st, y) >= L.free || rand(st) < L.rise.follow), helps = new Set<FacId>(x ? [x] : []);
  for (const y of with_) { const b = backerOf(st, y); if (b) helps.add(b); }
  part(st, f, o);
  for (const y of with_) { part(st, y, o); const r = rel(st, f, y); if (!r.war) { r.ally = true; r.opinion = Math.max(r.opinion, 40); } }
  const came: FacId[] = [];
  for (const b of helps) {
    const r = rel(st, b, o);
    if (b === f || with_.includes(b) || r.war || r.truce > 0 || allied(st, b, o) || !st.facs[b].alive) continue;
    startWar(st, b, o, { lead: rk(f, o) }).opinion = Math.min(r.opinion, -40);
    rel(st, b, f).opinion = Math.min(100, rel(st, b, f).opinion + 20);
    log(st, `${facName(st, b)}践外援之约，对${O.name}出兵`);
    came.push(b);
  }
  const names = (l: FacId[]) => l.map((y) => facName(st, y)).join('、'), more = [...(with_.length ? [`${names(with_)}同时自立`] : []), ...(came.length ? [`${names(came)}出兵相助`] : [])], face = char(st, S.ruler)?.name;
  if (o === st.player) tell(st, o, `${S.name}举兵自立`, `${S.name}不再奉本国为宗主，驱逐本国使者，发兵拒守。`, face, [`与${S.name}开战`, ...more]);
  else if (f === st.player) tell(st, f, '举兵自立', `本方不再奉${O.name}为宗主，两家开战。`, face, more.length ? more : ['并无他方相助']);
  else if (came.includes(st.player)) tell(st, st.player, `${S.name}举兵自立`, `${S.name}背弃${O.name}，遣使告知举兵之期。本方依前约出兵相助。`, face, [`与${O.name}开战`]);
  else if (more.length || power(st, f) > 6) tellWorld(st, `${S.name}举兵自立`, `${S.name}背弃宗主${O.name}，据地自守。${more.length ? `${more.join('，')}。` : ''}`, face);
}
// ———————— 每季 ————————
/** 每季：附庸随宗主参战，归并推进，外援走漏，离心深了的举兵 */
export function vassalTick(st: GameState) {
  for (const S of Object.values(st.facs)) {
    if (S.bond && S.bond.of !== S.overlord) S.bond = undefined;
    if (S.broke && st.turn - S.broke.at > L.sting) S.broke = undefined;
    if (!S.alive || !S.overlord) continue;
    const O = st.facs[S.overlord];
    if (!O?.alive) { S.overlord = S.bond = undefined; continue; }
    const r = rel(st, S.id, O.id), B = S.bond;
    stopWar(r); r.ally = false;
    // 随宗主参战：离心的按兵不动
    if (!strays(st, S.id)) for (const e of Object.keys(st.facs)) {
      if (e === S.id || e === O.id || !st.facs[e].alive) continue;
      if (atWar(st, O.id, e) && !atWar(st, S.id, e)) startWar(st, S.id, e, { lead: rk(O.id, e) });
    }
    if (B?.tilt) B.tilt = Math.sign(B.tilt) * Math.max(0, Math.abs(B.tilt) - L.fade) || undefined;
    if (B?.merge !== undefined && !mergeStall(st, O.id, S.id)) {
      O.prestige -= M.fame;
      B.merge += mergeRate(st, O.id, S.id).v;
      if (B.merge >= 100) { annex(st, O.id, S.id); continue; }
    }
    if (B?.back) leak(st, S.id, O.id, B);
    if (S.id !== st.player) resolve(st, S.id, O.id, r.opinion);
  }
}
/** 外援之约：许约的一方亡了、与宗主结了盟，约便作罢；日久难免走漏 */
function leak(st: GameState, s: FacId, o: FacId, B: Bond) {
  const x = B.back!.f, O = st.facs[o];
  if (!st.facs[x]?.alive || allied(st, x, o) || st.facs[x].overlord) { B.back = undefined; return; }
  if (B.back!.seen || rand(st) >= L.back.seen + (O.guard ? L.back.seenGuard : 0)) return;
  B.back!.seen = true;
  rel(st, x, o).opinion -= L.back.sour;
  log(st, `${O.name}查知${facName(st, x)}暗许${facName(st, s)}外援`);
  tell(st, o, '查知外援', `有司截获往来书信，得知${facName(st, x)}暗许${facName(st, s)}外援，约定其举兵之日出兵相助。`, char(st, st.facs[x].ruler)?.name, [`与${facName(st, x)}好感 −${L.back.sour}`]);
}
/** 要不要举兵。玩家的附庸先露反状，容玩家处置，隔季再定 */
function resolve(st: GameState, s: FacId, o: FacId, love: number) {
  if (!liegeOf(st, s)) { // 朝廷与臣下：怨望已深而地广的，不奉朝命
    if (st.facs[o].court && love < -20 && countiesOf(st, s).length > countiesOf(st, o).length * 0.5 && rand(st) < 0.2) breakFree(st, s);
    return;
  }
  const p = riseOdds(st, s), B = bondOf(st, s);
  if (o !== st.player) { if (p > 0 && rand(st) < p) breakFree(st, s); return; }
  if (B?.brew !== undefined && p <= 0) { B.brew = undefined; return; }
  if (B?.brew !== undefined && st.turn > B.brew) { if (rand(st) < Math.max(0.35, p)) breakFree(st, s); return; }
  if (p > 0 && rand(st) < p) { pledge(st, s).brew = st.turn; log(st, `${facName(st, s)}修缮城防，积聚粮草，似有异志`); }
}
