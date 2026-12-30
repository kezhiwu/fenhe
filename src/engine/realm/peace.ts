// 议和条款（参考欧陆风云的战争分数换要求）：割郡、赔款、称臣、质子、断盟。
// 条款按战争分计价；一方肯让多少，看它的罢兵意愿（peaceWill）。扩张会积累“威胁”，邻国戒惧、合纵。
import { PEACE as P } from '../core/rules';
import type { County, FacId, GameState, PeaceTerm } from '../core/types';
import { alliesOf, char, countiesOf, county, facName, log, rel, scoreOf } from '../core/util';
import { power } from '../world/facts';
import { heirCandidates } from '../world/family';
import { neighbors } from '../world/map';
import { makeVassal } from '../people/life';
import { breakAlliance, makePeace, peaceWill } from './diplo';
import { transfer } from './factions';

export const TERM_NAME: Record<PeaceTerm['k'], string> = { cede: '割地', pay: '赔款', vassal: '称臣', hostage: '质子', unally: '断盟' };

const other = (a: FacId, b: FacId, by: FacId) => (by === a ? b : a);

/** 一处郡县的割让价（战争分） */
function cedeCost(st: GameState, c: County, to: FacId) {
  let v = c.kind === 'seat' ? P.seatBase + c.pop * P.seatPerPop : P.siteBase + c.pop * P.sitePerPop;
  if (st.facs[c.owner]?.capital === c.id) v *= P.capitalX;
  if (c.core === to || st.facs[to]?.claims?.includes(c.jun)) v *= P.coreX;
  return Math.round(v);
}
export function termCost(st: GameState, t: PeaceTerm, to: FacId): number {
  switch (t.k) {
    case 'cede': return cedeCost(st, county(st, t.c), to);
    case 'pay': return Math.round(t.coin / P.coinPerScore);
    case 'vassal': return P.vassalBase + countiesOf(st, t.by).filter((c) => c.kind === 'seat').length * P.vassalPerSeat;
    case 'hostage': return P.hostage;
    case 'unally': return P.unally * Math.max(1, alliesOf(st, t.by).length);
  }
}
export function termText(st: GameState, t: PeaceTerm, to: FacId): string {
  switch (t.k) {
    case 'cede': return `${facName(st, t.by)}割让${county(st, t.c).name}`;
    case 'pay': return `${facName(st, t.by)}纳钱 ${t.coin}`;
    case 'vassal': return `${facName(st, t.by)}向${facName(st, to)}称臣`;
    case 'hostage': return `${facName(st, t.by)}遣${char(st, t.ch)?.name ?? '子'}入质`;
    case 'unally': return `${facName(st, t.by)}与盟友绝交`;
  }
}

/** by 能让给 to 的条款 */
export function termsFrom(st: GameState, by: FacId, to: FacId): PeaceTerm[] {
  const B = st.facs[by], T = st.facs[to];
  if (!B?.alive || !T?.alive) return [];
  const out: PeaceTerm[] = [];
  // 割地：与对方接壤的郡县（含治所，但不能割光）
  const mine = countiesOf(st, by);
  const border = mine.filter((c) => neighbors(c.id).some((n) => county(st, n).owner === to));
  if (mine.length > 1) for (const c of border.sort((a, b) => cedeCost(st, b, to) - cedeCost(st, a, to))) out.push({ k: 'cede', by, c: c.id });
  // 赔款
  for (const coin of [50, 100, 200, 400]) if (B.coin >= coin) out.push({ k: 'pay', by, coin });
  // 称臣：兵力不到一半、不是朝廷或叛军、自己不是附庸、对方也不是附庸
  if (!B.overlord && !T.overlord && !B.court && !B.rebel && !T.rebel && by !== st.player && power(st, by) < power(st, to) * P.vassalPower) out.push({ k: 'vassal', by });
  // 质子：嗣子或长子
  const heir = heirCandidates(st, by, B.ruler)[0];
  if (heir && !rel(st, by, to).hostage) out.push({ k: 'hostage', by, ch: heir.id });
  // 断盟
  if (alliesOf(st, by).length) out.push({ k: 'unally', by });
  return out;
}

const sameTerm = (a: PeaceTerm, b: PeaceTerm) => JSON.stringify(a) === JSON.stringify(b);
export const hasTerm = (ts: PeaceTerm[], t: PeaceTerm) => ts.some((x) => sameTerm(x, t));

/** 一组条款对 ai 一方的净得（收到的减去让出的） */
function termsBalance(st: GameState, ai: FacId, oth: FacId, terms: PeaceTerm[]) {
  let give = 0, get = 0;
  for (const t of terms) { const to = other(ai, oth, t.by); const v = termCost(st, t, to); if (t.by === ai) give += v; else get += v; }
  return { give, get };
}
/** ai 一方是否接受这组条款 */
export function termsAcceptance(st: GameState, ai: FacId, oth: FacId, terms: PeaceTerm[]): { ok: boolean; v: number; why: string } {
  const will = peaceWill(st, ai, oth);
  if (will <= -999) return { ok: false, v: -999, why: '朝廷不与叛逆往来' };
  const { give, get } = termsBalance(st, ai, oth, terms);
  const cedes = terms.filter((t) => t.k === 'cede' && t.by === ai).length;
  if (cedes > P.maxCede) return { ok: false, v: -1, why: `一次最多割让 ${P.maxCede} 处` };
  // 要价要有战果撑着：净让出的不能超过对方的战争分（另有 5 分余地）
  const sc = Math.max(0, scoreOf(st, oth, ai));
  if (give - get > sc + P.slack) return { ok: false, v: -1, why: `战果不足（战争分 ${Math.round(sc)}，要价 ${give - get}）` };
  const v = Math.round(will - give + get);
  return { ok: v >= 0, v, why: v >= 0 ? '愿依此议和' : will < 0 && give === 0 ? `仍欲继续作战（须再让出约 ${Math.ceil(-will)} 分）` : `要价过高（差 ${-v} 分）` };
}

/** 执行条款并议和 */
export function applyTerms(st: GameState, a: FacId, b: FacId, terms: PeaceTerm[]) {
  const lines: string[] = [];
  for (const t of terms) {
    const to = other(a, b, t.by);
    const B = st.facs[t.by], T = st.facs[to];
    if (!B?.alive || !T?.alive) continue;
    lines.push(termText(st, t, to));
    if (t.k === 'cede') {
      const c = county(st, t.c);
      if (c.owner !== t.by) continue;
      const core = c.core;
      transfer(st, c.id, to);
      if (core !== to) c.core = core; // 割来的地不是故土，原主记着
      T.threat = (T.threat ?? 0) + (c.kind === 'seat' ? P.threatSeat : P.threatSite) * P.threatCede;
    } else if (t.k === 'pay') {
      const coin = Math.min(t.coin, Math.max(0, B.coin));
      B.coin -= coin; T.coin += coin;
    } else if (t.k === 'hostage') {
      rel(st, t.by, to).hostage = { by: to, ch: t.ch, until: st.turn + P.hostageTurns };
    } else if (t.k === 'unally') {
      for (const x of alliesOf(st, t.by)) breakAlliance(st, t.by, x);
    }
  }
  makePeace(st, a, b);
  // 称臣放在最后：makeVassal 会清掉战争状态
  for (const t of terms) if (t.k === 'vassal') { const to = other(a, b, t.by); makeVassal(st, to, t.by); st.facs[to].threat = (st.facs[to].threat ?? 0) + P.threatVassal; }
  if (lines.length) log(st, `和约：${lines.join('，')}`);
}

/** 战胜方的要价：在败方肯让的范围内，挑最值的割郡，再用赔款补齐 */
export function demandTerms(st: GameState, winner: FacId, loser: FacId, budget: number, need: number): PeaceTerm[] | null {
  budget = Math.min(budget, Math.max(0, scoreOf(st, winner, loser)) + P.slack);
  if (budget < Math.max(need, 1)) return null;
  const opts = termsFrom(st, loser, winner);
  const out: PeaceTerm[] = [];
  let sum = 0, cedes = 0;
  // 割地：优先故地、宣称地、郡治，按单位战争分的价值
  const val = (c: County) => (c.kind === 'seat' ? 2 : 1) + c.pop * 0.3 + (c.core === winner ? 1.5 : 0) + (st.facs[winner].claims?.includes(c.jun) ? 1.5 : 0);
  const lands = opts.filter((t): t is Extract<PeaceTerm, { k: 'cede' }> => t.k === 'cede')
    .map((t) => ({ t, c: county(st, t.c), v: termCost(st, t, winner) }))
    .filter((x) => st.facs[loser].capital !== x.c.id)
    .sort((x, y) => val(y.c) / y.v - val(x.c) / x.v);
  for (const x of lands) {
    if (cedes >= P.maxCede || sum >= budget * 0.95) break;
    if (sum + x.v > budget) continue;
    out.push(x.t); sum += x.v; cedes++;
  }
  // 赔款补足
  if (sum < need || sum < budget * 0.6) {
    const pays = opts.filter((t): t is Extract<PeaceTerm, { k: 'pay' }> => t.k === 'pay').sort((a, b) => b.coin - a.coin);
    const p = pays.find((t) => sum + termCost(st, t, winner) <= budget);
    if (p) { out.push(p); sum += termCost(st, p, winner); }
  }
  return sum >= need && out.length ? out : null;
}

/** 让出的一方向对方提出的和约：在自己肯让的范围里给 */
export function offerTerms(st: GameState, loser: FacId, winner: FacId): PeaceTerm[] | null {
  const will = peaceWill(st, loser, winner), need = Math.max(0, -peaceWill(st, winner, loser));
  return demandTerms(st, winner, loser, will, need);
}

/** 威胁每季消退；质子期满放还 */
export function threatTick(st: GameState) {
  const fighting = new Set(Object.entries(st.rels).flatMap(([k, r]) => (r.war ? k.split('|') : [])));
  for (const F of Object.values(st.facs)) {
    if (!F.threat) continue;
    F.threat = Math.max(0, F.threat * P.threatKeep - (fighting.has(F.id) ? P.threatDecay : P.threatDecayPeace));
    if (F.threat < 0.5) F.threat = 0;
  }
  for (const [k, r] of Object.entries(st.rels)) {
    if (!r.hostage) continue;
    const ch = char(st, r.hostage.ch);
    if (r.hostage.until <= st.turn || !ch || ch.status === 'dead') {
      if (ch && ch.status !== 'dead' && k.split('|').includes(st.player)) log(st, `${ch.name}质期已满，归国`);
      r.hostage = undefined;
    }
  }
}
