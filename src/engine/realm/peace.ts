// 议和条款（参考欧陆风云的战争分数换要求）：割地、赔款、称臣、质子、断盟。
// 占据之地不写进和约，就各归旧主。条款按战争分计价；一方肯让多少，看它的罢兵意愿（diplo.ts peaceWill）。
// 两边都算上附庸：附庸占的、丢的，由宗主一并谈。割来的地、收来的附庸，同样招来四邻的戒心。
import { HOLD, PEACE as P } from '../core/rules';
import type { County, FacId, GameState, PeaceTerm } from '../core/types';
import { alliesOf, atWar, char, chiefOf, claimed, countiesOf, county, facName, log, rel, scoreOf, worth } from '../core/util';
import { power } from '../world/facts';
import { heirCandidates } from '../world/family';
import { glutOf } from '../world/hold';
import { neighbors } from '../world/map';
import { rivalry } from '../world/rival';
import { heldBetween } from '../world/spoils';
import { alarm, jointWar } from '../world/wary';
import { aimMet } from './cause';
import { breakAlliance, chiefHolds, makePeace, peaceWill } from './diplo';
import { transfer } from './factions';
import { makeVassal } from './liege';
import { humble } from './rival';

export const TERM_NAME: Record<PeaceTerm['k'], string> = { cede: '割地', pay: '赔款', vassal: '称臣', hostage: '质子', unally: '断盟', humble: '谢罪' };

const other = (a: FacId, b: FacId, by: FacId) => (by === a ? b : a);
/** 这一处正由 to 那边占着 */
const heldBy = (st: GameState, c: County, to: FacId) => !!c.held && chiefOf(st, c.owner) === to;
/** 名分上归这一家（连同附庸）的地方，被人占去的也算 */
const landsOf = (st: GameState, f: FacId) => st.counties.filter((c) => chiefOf(st, c.held?.of ?? c.owner) === f);

/** 一处郡县的割让价（战争分）：占在手里的便宜，故地、宣称之地、战争目标便宜，治所贵 */
function cedeCost(st: GameState, c: County, to: FacId) {
  const from = c.held?.of ?? c.owner, aim = st.rels[to < from ? `${to}|${from}` : `${from}|${to}`]?.aim;
  let v = c.kind === 'seat' ? P.seatBase + c.pop * P.seatPerPop : c.kind === 'tribe' ? P.tribe : P.siteBase + c.pop * P.sitePerPop;
  if (c.held ? c.held.cap : st.facs[from]?.capital === c.id) v *= P.capitalX;
  if (heldBy(st, c, to)) v *= P.heldX;
  if (c.core === to || claimed(st, to, c.jun) || (aim?.by === to && aim.ids.includes(c.id))) v *= P.coreX;
  return Math.max(1, Math.round(v));
}
/** 一季的进项，赔款照它算 */
const incomeOf = (st: GameState, f: FacId) => Math.max(30, st.facs[f].income?.coin ?? 60);
export function termCost(st: GameState, t: PeaceTerm, to: FacId): number {
  switch (t.k) {
    case 'cede': return cedeCost(st, county(st, t.c), to);
    case 'pay': return Math.max(1, Math.round((t.coin / incomeOf(st, t.by)) * P.payPerSeason));
    case 'vassal': return P.vassalBase + countiesOf(st, t.by).filter((c) => c.kind === 'seat').length * P.vassalPerSeat;
    case 'hostage': return P.hostage;
    case 'unally': return P.unally * Math.max(1, alliesOf(st, t.by).length);
    case 'humble': return P.humble;
  }
}
export function termText(st: GameState, t: PeaceTerm, to: FacId): string {
  switch (t.k) {
    case 'cede': return `${facName(st, t.by)}割让${county(st, t.c).name}`;
    case 'pay': return `${facName(st, t.by)}纳钱 ${t.coin}`;
    case 'vassal': return `${facName(st, t.by)}向${facName(st, to)}称臣`;
    case 'hostage': return `${facName(st, t.by)}遣${char(st, t.ch)?.name ?? '子'}入质`;
    case 'unally': return `${facName(st, t.by)}与盟友绝交`;
    case 'humble': return `${facName(st, t.by)}遣使谢罪`;
  }
}

/** 不能要 by 向 to 称臣的缘故 */
export function whyNoVassal(st: GameState, by: FacId, to: FacId): string | null {
  const B = st.facs[by], T = st.facs[to];
  if (B.court) return '朝廷不向诸侯称臣';
  if (B.rebel || T.rebel) return '叛军不受封号';
  if (B.overlord || T.overlord) return '附庸不能自定名分';
  return power(st, by) < power(st, to) * P.vassalPower ? null : '兵力须不足对方的一半';
}
/** by 能让给 to 的条款：占在 to 手里的地、接壤的地、钱、名分、人质、盟约 */
export function termsFrom(st: GameState, by: FacId, to: FacId): PeaceTerm[] {
  const B = st.facs[by], T = st.facs[to];
  if (!B?.alive || !T?.alive) return [];
  const out: PeaceTerm[] = [], price = (L: County[]) => L.map((c) => ({ c, v: cedeCost(st, c, to) })).sort((a, b) => a.v - b.v);
  for (const { c } of price(heldBetween(st, by, to).filter((c) => heldBy(st, c, to)))) out.push({ k: 'cede', by, c: c.id });
  const border = countiesOf(st, by).filter((c) => !c.held && neighbors(c.id).some((n) => chiefOf(st, county(st, n).owner) === to));
  if (landsOf(st, by).length > 1) for (const { c } of price(border)) out.push({ k: 'cede', by, c: c.id });
  // 赔款：半季、一季、两季的进项
  const seen = new Set<number>();
  for (const k of [0.5, 1, 2]) { const coin = Math.round((incomeOf(st, by) * k) / 10) * 10; if (coin > 0 && B.coin >= coin && !seen.has(coin)) { seen.add(coin); out.push({ k: 'pay', by, coin }); } }
  if (by !== st.player && !whyNoVassal(st, by, to)) out.push({ k: 'vassal', by });
  // 质子：嗣子或长子
  const heir = heirCandidates(st, by, B.ruler)[0];
  if (heir && !rel(st, by, to).hostage) out.push({ k: 'hostage', by, ch: heir.id });
  // 断盟
  if (alliesOf(st, by).length) out.push({ k: 'unally', by });
  // 谢罪：只有宿敌之间才索取
  if (rivalry(st, by, to)) out.push({ k: 'humble', by });
  return out;
}

const sameTerm = (a: PeaceTerm, b: PeaceTerm) => JSON.stringify(a) === JSON.stringify(b);
export const hasTerm = (ts: PeaceTerm[], t: PeaceTerm) => ts.some((x) => sameTerm(x, t));
type Cede = Extract<PeaceTerm, { k: 'cede' }>;
const cedes = (ts: PeaceTerm[], by: FacId) => ts.filter((t): t is Cede => t.k === 'cede' && t.by === by);

/** 一组条款对 ai 一方的净得（收到的减去让出的） */
function termsBalance(st: GameState, ai: FacId, oth: FacId, terms: PeaceTerm[]) {
  let give = 0, get = 0;
  for (const t of terms) { const to = other(ai, oth, t.by); const v = termCost(st, t, to); if (t.by === ai) give += v; else get += v; }
  return { give, get };
}
/** ai 一方是否接受这组条款 */
export function termsAcceptance(st: GameState, ai: FacId, oth: FacId, terms: PeaceTerm[]): { ok: boolean; v: number; why: string } {
  const will = peaceWill(st, ai, oth), no = (why: string, v = -1) => ({ ok: false, v, why });
  if (will <= -999) return no('朝廷不与叛逆往来', -999);
  if (chiefHolds(st, ai, oth)) return no(`和战由${facName(st, chiefOf(st, ai) === ai ? chiefOf(st, oth) : chiefOf(st, ai))}主持`);
  const { give, get } = termsBalance(st, ai, oth, terms), mine = cedes(terms, ai);
  if (mine.filter((t) => !county(st, t.c).held).length > P.maxCede) return no(`尚未占据的地方，一次最多索取 ${P.maxCede} 处`);
  if (mine.length && mine.length >= landsOf(st, ai).length) return no('不肯尽弃其地');
  // 要价要有战果撑着：净让出的不能超过对方的战争分（另有 5 分余地）
  const sc = Math.max(0, scoreOf(st, oth, ai));
  if (give - get > sc + P.slack) return no(`战果不足（战争分 ${Math.round(sc)}，要价 ${give - get}）`);
  const v = Math.round(will - give + get);
  return { ok: v >= 0, v, why: v >= 0 ? '愿依此议和' : will < 0 && give === 0 ? `仍欲继续作战（须再让出约 ${Math.max(1, Math.ceil(-will - 0.5))} 分）` : `要价过高（差 ${-v} 分）` };
}
/** 没写进和约的占据之地，罢兵时各归旧主：a 要退出哪几处，对方要退出哪几处 */
export function returns(st: GameState, a: FacId, b: FacId, terms: PeaceTerm[]): { back: County[]; home: County[] } {
  const L = heldBetween(st, a, b).filter((c) => !terms.some((t) => t.k === 'cede' && t.c === c.id && heldBy(st, c, other(a, b, t.by)))), A = chiefOf(st, a);
  return { back: L.filter((c) => chiefOf(st, c.owner) === A), home: L.filter((c) => chiefOf(st, c.owner) !== A) };
}
/** 停战几季：让得越多，停得越久 */
export const truceFor = (st: GameState, a: FacId, b: FacId, terms: PeaceTerm[]) => Math.min(P.truceMax, P.truce + Math.round(terms.reduce((s, t) => s + termCost(st, t, other(a, b, t.by)), 0) * P.truceK));

/** 执行条款并议和：写进和约的地方归所写的一方，其余占据之地各归旧主 */
export function applyTerms(st: GameState, a: FacId, b: FacId, terms: PeaceTerm[]) {
  const lines: string[] = [], truce = truceFor(st, a, b, terms), given = new Set<string>();
  for (const t of terms) {
    const to = other(a, b, t.by), B = st.facs[t.by], T = st.facs[to];
    if (!B?.alive || !T?.alive) continue;
    lines.push(termText(st, t, to));
    if (t.k === 'cede') {
      const c = county(st, t.c), core = c.core;
      if (heldBy(st, c, to)) { given.add(c.id); continue; }
      if (c.owner !== t.by) continue;
      alarm(st, to, [{ c, from: t.by }], 'cede');
      transfer(st, c.id, to);
      if (core !== to) c.core = core; // 割来的地不是故土，原主记着
    } else if (t.k === 'pay') {
      const coin = Math.min(t.coin, Math.max(0, B.coin));
      B.coin -= coin; T.coin += coin;
    } else if (t.k === 'hostage') {
      rel(st, t.by, to).hostage = { by: to, ch: t.ch, until: st.turn + P.hostageTurns };
    } else if (t.k === 'unally') {
      for (const x of alliesOf(st, t.by)) breakAlliance(st, t.by, x);
    } else if (t.k === 'humble') {
      humble(st, to, t.by);
    }
  }
  makePeace(st, a, b, { keep: (c) => given.has(c.id), truce });
  // 称臣放在最后：makeVassal 会清掉战争状态
  for (const t of terms) if (t.k === 'vassal') makeVassal(st, other(a, b, t.by), t.by);
  if (lines.length) log(st, `和约：${lines.join('，')}`);
}

/** 取这一处值多少：郡治、人口、故地、宣称之地、出兵的目标 */
function wantOf(st: GameState, c: County, w: FacId) {
  const from = c.held?.of ?? c.owner, aim = st.rels[w < from ? `${w}|${from}` : `${from}|${w}`]?.aim;
  return worth(c) + c.pop * 0.3 + (c.core === w ? 3 : 0) + (claimed(st, w, c.jun) ? 2 : 0) + (aim?.by === w && aim.ids.includes(c.id) ? 2 : 0);
}
/** 战胜方的要价：先要占着的，一郡一郡地要，挑合算的；再要接壤的；一时吞不下就改要对方称臣，或用赔款补齐 */
export function demandTerms(st: GameState, winner: FacId, loser: FacId, budget: number, need: number): PeaceTerm[] | null {
  budget = Math.min(budget, Math.max(0, scoreOf(st, winner, loser)) + P.slack);
  if (budget < Math.max(need, 1)) return null;
  const opts = termsFrom(st, loser, winner), out: PeaceTerm[] = [], g = glutOf(st, winner), most = landsOf(st, loser).length - 1;
  let sum = 0, load = g.load;
  const pick = (t: PeaceTerm) => { out.push(t); sum += termCost(st, t, winner); };
  const vassal = opts.find((t) => t.k === 'vassal');
  if (vassal && g.k > HOLD.ease && termCost(st, vassal, winner) <= budget && termCost(st, vassal, winner) >= need) { pick(vassal); return out; }
  const lands = opts.filter((t): t is Cede => t.k === 'cede').map((t) => ({ t, c: county(st, t.c), v: termCost(st, t, winner) }));
  const sets = new Map<string, typeof lands>();
  for (const x of lands) if (x.c.held) { const L = sets.get(x.c.jun); if (L) L.push(x); else sets.set(x.c.jun, [x]); }
  const fits = (x: (typeof lands)[number]) => sum + x.v <= budget && out.length < most && load + worth(x.c) * 0.5 <= g.room * HOLD.most;
  const add = (x: (typeof lands)[number]) => { pick(x.t); load += worth(x.c) * (x.c.held ? 0.5 : 1); };
  const rate = (L: typeof lands) => L.reduce((s, x) => s + wantOf(st, x.c, winner), 0) / L.reduce((s, x) => s + x.v, 0);
  for (const L of [...sets.values()].sort((x, y) => rate(y) - rate(x))) for (const x of L.sort((p, q) => worth(q.c) - worth(p.c) || p.v - q.v)) if (fits(x)) add(x);
  // 还没打下来、但挨着边的
  let n = 0;
  if (sum < budget * 0.8) for (const x of lands.filter((x) => !x.c.held && st.facs[loser].capital !== x.c.id).sort((x, y) => rate([y]) - rate([x]))) if (n < P.maxCede && fits(x)) { add(x); n++; }
  // 宿敌：分数有余，令其谢罪
  const sorry = opts.find((t) => t.k === 'humble');
  if (sorry && sum + termCost(st, sorry, winner) <= budget) pick(sorry);
  // 赔款补足
  if (sum < need || sum < budget * 0.75) {
    const p = opts.filter((t) => t.k === 'pay').sort((a, b) => termCost(st, b, winner) - termCost(st, a, winner)).find((t) => sum + termCost(st, t, winner) <= budget);
    if (p) pick(p);
  }
  if (sum < need && vassal && termCost(st, vassal, winner) <= budget) { out.length = 0; sum = 0; pick(vassal); }
  return sum >= need && out.length ? out : null;
}

/** 让出的一方向对方提出的和约：在自己肯让的范围里给 */
export function offerTerms(st: GameState, loser: FacId, winner: FacId): PeaceTerm[] | null {
  const will = peaceWill(st, loser, winner), need = Math.max(0, -peaceWill(st, winner, loser));
  return demandTerms(st, winner, loser, will, need);
}
/** 照对方的底线拟一份和约：对方肯让，就尽量要足；对方不肯停，就在本方让得起的范围里给。谈不拢时没有 */
export function fairTerms(st: GameState, me: FacId, foe: FacId): PeaceTerm[] | null {
  if (!atWar(st, me, foe)) return null;
  const will = peaceWill(st, foe, me), ok = (ts: PeaceTerm[] | null) => (ts && termsAcceptance(st, foe, me, ts).ok ? ts : null);
  return will >= 0 ? ok(demandTerms(st, me, foe, will, 0)) ?? ok([]) : ok(demandTerms(st, foe, me, -will + 6, -will));
}

/** 两家电脑诸侯谈不谈得拢。占优的一方按战争分要价，败方肯让就成交；都不想打了就各归旧界 */
export function settleWar(st: GameState, f: FacId, e: FacId): boolean {
  if (chiefHolds(st, f, e)) return false; // 和战由宗主主持
  const wf = peaceWill(st, f, e), we = peaceWill(st, e, f), sc = scoreOf(st, f, e), long = st.turn - (rel(st, f, e).since ?? 0);
  if (wf <= -999 || we <= -999) return false;
  // 正倾国出征的，不到打不下去不肯罢手
  const X = st.facs[f].campaign?.foe === e ? f : st.facs[e].campaign?.foe === f ? e : null;
  if (X && scoreOf(st, X, other(f, e, X)) > -30 && Math.abs(sc) < 60) return false;
  if (jointWar(st, f, e) && Math.abs(sc) < 50) return false; // 各家约好共讨的，不到一方撑不住，不单独议和
  const [W, L, wW, wL] = sc >= 0 ? [f, e, wf, we] : [e, f, we, wf], aim = rel(st, f, e).aim, strong = power(st, W) > power(st, L);
  // 占优的一方不急着收兵：对方只剩一两处，索性取尽；出兵的目标还没到手，仗又没打多久，接着打
  const left = landsOf(st, L).filter((c) => !c.held).length;
  if (sc > 10 && strong && left <= 2 && long < P.finish) return false;
  const hungry = strong && sc > 0 && long < P.early && aim?.by === W && !aimMet(st, aim, L) ? P.hungry : 0;
  const terms = Math.abs(sc) >= 8 && wL > 0 ? demandTerms(st, W, L, wL, Math.max(0, -wW) + hungry) : null;
  if (terms) applyTerms(st, W, L, terms);
  else if (wf > 0 && we > 0) makePeace(st, f, e);
  return !!terms || (wf > 0 && we > 0);
}

/** 质子期满放还 */
export function hostageTick(st: GameState) {
  for (const [k, r] of Object.entries(st.rels)) {
    if (!r.hostage) continue;
    const ch = char(st, r.hostage.ch);
    if (r.hostage.until <= st.turn || !ch || ch.status === 'dead') {
      if (ch && ch.status !== 'dead' && k.split('|').includes(st.player)) log(st, `${ch.name}质期已满，归国`);
      r.hostage = undefined;
    }
  }
}
