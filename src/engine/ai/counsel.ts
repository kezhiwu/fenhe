// 谋士献策：每季由军师（兵事、外交）和长史（民政）就眼前局势各献一策，至多两条，没有要紧事就只献一条。
// 采纳当即见效，献策者忠诚上升；驳回则忠诚下降，接连驳回三次，他会心灰意冷、几季不再开口。
// 只给玩家；不采纳也不驳回，到季末作罢，不罚。
import { addArmy, armiesAt } from '../core/armies';
import { RULES as R, SPY } from '../core/rules';
import type { Work } from '../core/steps';
import type { Character, Counsel, CounselKind, FacId, GameState } from '../core/types';
import { atWar, char, countiesOf, county, enemiesOf, facName, hasTrait, idleOf, log, postsOf, rand, rel, scoreOf, size, tale } from '../core/util';
import { borders, hegemon, power } from '../world/facts';
import { neighbors } from '../world/map';
import { addBuff } from '../world/mods';
import { join } from '../world/staff';
import { buildOptions, enqueue } from '../econ/build';
import { COURT, feast, feastCost, kinAcceptance } from '../people/court';
import { defect, setGovernor } from '../people/posts';
import { casusBelli } from '../realm/cause';
import { allyAcceptance, makeAlliance, peaceAcceptance, schemeChance } from '../realm/diplo';
import { applyTerms, fairTerms, termText } from '../realm/peace';

export const COUNSEL = {
  adoptLoy: 4, // 采纳：献策者忠诚
  rejectLoy: 4, // 驳回：献策者忠诚（骄傲、野心者加倍）
  sulkAfter: 3, // 接连驳回几次就心灰
  sulkTurns: 4, // 心灰几季不献策
  decreeTurns: 6, // 攻取之策：几季内攻下
  otherSpeaks: 0.35, // 不由军师、长史，而由别的谋士出面献策的机会
  second: 0.6, // 第二条策的分量要到多少才值得说
  guardMen: 2, // 增守之策：征发几营
  kinOpinion: 20, // 联姻之策：厚礼带来的好感
};

type Side = 'mil' | 'civ';
const SIDE: Record<CounselKind, Side> = {
  take: 'mil', strike: 'mil', guard: 'mil', lijian: 'mil', ally: 'mil', kin: 'mil', peace: 'mil', drill: 'mil',
  calm: 'civ', farm: 'civ', build: 'civ', recruit: 'civ', appoint: 'civ', reward: 'civ', rest: 'civ', feast: 'civ', works: 'civ', thrift: 'civ',
};

/** 能献策的人：兵事多半是军师，民政多半是长史；空缺、心灰，或别的谋士抢先开口时，从谋或政最高的几位里出一人。
 *  except：不会替自己说话的人（被荐举、被请赏的那位），以及本季已经献过策的人 */
function counselor(st: GameState, f: FacId, side: Side, except: (string | undefined)[]): Character | undefined {
  const F = st.facs[f];
  const slot = char(st, side === 'mil' ? F.advisor : F.steward);
  const ok = (c: Character | undefined): c is Character => !!c && c.status === 'active' && c.fac === f && c.id !== F.ruler && !except.includes(c.id) && !(Number(st.flags[`sulk_${c.id}`] ?? -99) > st.turn);
  const v = (c: Character) => (side === 'mil' ? c.wit : c.pol);
  const others = st.chars.filter((c) => ok(c) && c.id !== slot?.id).sort((a, b) => v(b) - v(a)).slice(0, 4);
  if (ok(slot)) {
    const able = others.filter((c) => v(c) >= 13);
    return able.length && rand(st) < COUNSEL.otherSpeaks ? able[Math.floor(rand(st) * able.length)] : slot;
  }
  return others[0];
}

const myArmyNear = (st: GameState, f: FacId, loc: string) =>
  st.armies.filter((a) => a.fac === f && (a.loc === loc || neighbors(loc).includes(a.loc))).reduce((n, a) => n + size(a), 0);

/** 攻取：交战敌方、与本方接壤、守备单薄的一处城池 */
function findTake(st: GameState, f: FacId) {
  let best: { t: string; v: number } | null = null;
  for (const c of st.counties) {
    if (!atWar(st, f, c.owner) || c.kind === 'tribe') continue;
    if (!neighbors(c.id).some((n) => county(st, n).owner === f)) continue;
    const def = armiesAt(st, c.id).filter((a) => a.fac === c.owner).reduce((n, a) => n + size(a), 0) + 2 + (c.blds.walls ?? 0) * 2;
    const mine = myArmyNear(st, f, c.id);
    if (mine < def * 1.5 || mine < 4) continue;
    const v = (c.kind === 'seat' ? 3 : 1) * (mine / def);
    if (!best || v > best.v) best = { t: c.id, v };
  }
  return best && { k: 'take' as const, t: best.t, v: 3 + Math.min(3, best.v / 2) };
}
/** 离间：与本方交战或交恶的邻国里，忠诚不高的将领 */
function findLijian(st: GameState, f: FacId) {
  const foes = Object.keys(st.facs).filter((o) => o !== f && st.facs[o].alive && !st.facs[o].minor && (atWar(st, f, o) || (borders(st, f, o) && rel(st, f, o).opinion < 0)));
  const ch = st.chars
    .filter((c) => c.status === 'active' && foes.includes(c.fac) && st.facs[c.fac].ruler !== c.id && c.loyalty < 55 && !hasTrait(c, '忠义') && !(c.sworn && c.sworn === st.facs[c.fac].ruler))
    .sort((a, b) => b.lead + b.war + b.wit + b.pol - (a.lead + a.war + a.wit + a.pol))[0];
  if (!ch || st.facs[f].coin < 40) return null;
  return { k: 'lijian' as const, t: ch.id, v: 2 + (55 - ch.loyalty) / 15, cost: 40 };
}
/** 结盟：与本方同仇（共同的敌人，或都挨着霸主）的一家 */
function findAlly(st: GameState, f: FacId) {
  const h = hegemon(st);
  const es = enemiesOf(st, f);
  let best: { t: string; foe: string; v: number } | null = null;
  for (const o of Object.keys(st.facs)) {
    const O = st.facs[o];
    if (o === f || !O.alive || O.minor || O.overlord || st.facs[f].overlord || rel(st, f, o).ally || atWar(st, f, o)) continue;
    const foe = es.find((e) => atWar(st, o, e)) ?? (h && h !== f && h !== o && borders(st, f, h) && borders(st, o, h) ? h : undefined);
    if (!foe) continue;
    const r = rel(st, f, o);
    if (r.opinion + 25 + 25 < R.allyOpinion) continue; // 送礼也够不着
    const v = 2 + (r.opinion + 50) / 50;
    if (!best || v > best.v) best = { t: o, foe, v };
  }
  if (!best || st.facs[f].coin < 60) return null;
  return { k: 'ally' as const, t: best.t, x: best.foe, v: best.v, cost: 60 };
}
/** 罢兵：仗打不下去、对方也肯停 */
function findPeace(st: GameState, f: FacId) {
  const F = st.facs[f];
  for (const e of enemiesOf(st, f)) {
    if (st.facs[e].minor) continue;
    const losing = scoreOf(st, f, e) < -10;
    if ((F.exhaustion < 35 && !losing) || !peaceAcceptance(st, e, f).ok) continue;
    return { k: 'peace' as const, t: e, v: 3 + F.exhaustion / 25 + (losing ? 1 : 0) };
  }
  return null;
}
/** 安民：民心最低的一郡 */
function findCalm(st: GameState, f: FacId) {
  const c = countiesOf(st, f).filter((x) => x.kind !== 'tribe' && x.order < 42).sort((a, b) => a.order - b.order)[0];
  if (!c || st.facs[f].coin < 60) return null;
  return { k: 'calm' as const, t: c.id, v: 1.8 + (42 - c.order) / 9, cost: 60 };
}
/** 劝农：存粮吃紧 */
function findFarm(st: GameState, f: FacId) {
  const F = st.facs[f];
  const rep = st.report?.facs[f];
  const net = rep ? rep.grain.reduce((s, x) => s + x.v, 0) : 0;
  if (F.grain > 600 && net >= 0) return null;
  if (F.coin < 80 || (F.buffs ?? []).some((b) => b.id === 'counsel_farm' && (b.until ?? 0) > st.turn)) return null;
  return { k: 'farm' as const, t: f, v: net < 0 ? 3.5 : 2, cost: 80 };
}
/** 营建：治所能建学宫、粮仓或城墙，先垫一半工 */
function findBuild(st: GameState, f: FacId) {
  const F = st.facs[f];
  const c = county(st, F.capital);
  if (!c || c.owner !== f || c.queue.length >= R.queueMax || F.coin < 150) return null;
  for (const b of ['academy', 'granary', 'walls'] as const) {
    const o = buildOptions(st, c, 0).find((x) => x.target.kind === 'bld' && x.target.b === b && x.ok);
    if (o && !c.queue.some((q) => q.target.kind === 'bld' && q.target.b === b)) return { k: 'build' as const, t: c.id, x: b, v: 1.5 };
  }
  return null;
}
/** 征辟：本方境内隐居的人才 */
function findRecruit(st: GameState, f: FacId) {
  const ch = st.chars
    .filter((c) => c.status === 'free' && c.loc && county(st, c.loc).owner === f && c.lead + c.war + c.wit + c.pol >= 38)
    .sort((a, b) => b.lead + b.war + b.wit + b.pol - (a.lead + a.war + a.wit + a.pol))[0];
  if (!ch) return null;
  const k = recruitHalf();
  if (st.facs[f].prestige < k.prestige || st.facs[f].coin < k.coin) return null;
  return { k: 'recruit' as const, t: ch.id, v: 3 + (ch.lead + ch.war + ch.wit + ch.pol - 40) / 10 };
}
/** 练兵：有兵、有钱、士气不足 */
function findDrill(st: GameState, f: FacId) {
  const as = st.armies.filter((a) => a.fac === f);
  if (!as.length || st.facs[f].coin < 60 || (st.facs[f].buffs ?? []).some((b) => b.id === 'counsel_drill' && (b.until ?? 0) > st.turn)) return null;
  const low = as.filter((a) => a.morale < 70).length;
  return { k: 'drill' as const, t: f, v: 0.8 + low / as.length, cost: 60 };
}
/** 图远：四境无战事时，指出一处可以兴兵的弱邻（替主公找好出兵的名义） */
function findStrike(st: GameState, f: FacId) {
  const F = st.facs[f];
  if (F.overlord || F.coin < 60 || enemiesOf(st, f).some((e) => !st.facs[e].minor)) return null;
  const me = power(st, f);
  let best: { t: string; v: number } | null = null;
  for (const c of st.counties) {
    const o = c.owner;
    if (c.kind !== 'seat' || o === f || o === 'none' || !st.facs[o]?.alive || st.facs[o].court || st.facs[o].overlord) continue;
    const r = rel(st, f, o);
    if (r.ally || r.kin || r.truce > 2 || r.opinion > 40 || casusBelli(st, f, o)) continue;
    if (!neighbors(c.id).some((n) => county(st, n).owner === f)) continue;
    const odds = me / Math.max(1, power(st, o));
    if (odds < 1.3) continue;
    const v = Math.min(3, odds) + c.pop / 20;
    if (!best || v > best.v) best = { t: c.id, v };
  }
  return best && { k: 'strike' as const, t: best.t, v: 1 + best.v / 2, cost: 60 };
}
/** 兴利：府库有余，不如花在百姓身上 */
function findWorks(st: GameState, f: FacId) {
  const F = st.facs[f];
  if (F.coin < 500 || (F.buffs ?? []).some((b) => b.id === 'counsel_works' && (b.until ?? 0) > st.turn)) return null;
  return { k: 'works' as const, t: f, v: 1.8 + Math.min(1.5, F.coin / 3000), cost: Math.round(F.coin * 0.2) };
}
/** 宴饮：久未与群臣同席，人心渐散 */
function findFeast(st: GameState, f: FacId) {
  const F = st.facs[f];
  const xs = st.chars.filter((c) => c.status === 'active' && c.fac === f && c.id !== F.ruler);
  if (xs.length < 4 || (F.feast !== undefined && st.turn - F.feast < COURT.feast.cd + 4)) return null;
  const avg = xs.reduce((n, c) => n + c.loyalty, 0) / xs.length;
  const cost = Math.round(feastCost(st, f) / 2);
  return avg > 78 || F.coin < cost ? null : { k: 'feast' as const, t: f, v: 1 + (78 - avg) / 12, cost };
}
/** 宽徭：久战民疲 */
function findRest(st: GameState, f: FacId) {
  const F = st.facs[f];
  if (F.exhaustion < 12 || F.coin < 40 || (F.buffs ?? []).some((b) => b.id === 'counsel_rest' && (b.until ?? 0) > st.turn)) return null;
  return { k: 'rest' as const, t: f, v: 1.4 + F.exhaustion / 30, cost: 40 };
}
/** 节用：钱紧 */
function findThrift(st: GameState, f: FacId) {
  const F = st.facs[f];
  if (F.coin > 150 || (F.buffs ?? []).some((b) => b.id === 'counsel_thrift' && (b.until ?? 0) > st.turn)) return null;
  return { k: 'thrift' as const, t: f, v: 1.5 + (150 - Math.max(0, F.coin)) / 100 };
}
/** 增守：敌军压境而守备单薄的一处本方城池 */
function findGuard(st: GameState, f: FacId) {
  if (st.facs[f].coin < 50 || st.facs[f].manpower < COUNSEL.guardMen + 1) return null;
  let best: { t: string; x: string; v: number } | null = null;
  for (const c of countiesOf(st, f)) {
    const foes = st.armies.filter((a) => atWar(st, f, a.fac) && neighbors(c.id).includes(a.loc));
    if (!foes.length) continue;
    const threat = foes.reduce((n, a) => n + size(a), 0);
    const def = armiesAt(st, c.id).filter((a) => a.fac === f).reduce((n, a) => n + size(a), 0) + 2 + (c.blds.walls ?? 0) * 2;
    if (threat < def * 1.2) continue;
    const v = Math.min(4, threat / def) + (c.kind === 'seat' ? 1 : 0) + (c.id === st.facs[f].capital ? 1.5 : 0);
    if (!best || v > best.v) best = { t: c.id, x: foes.sort((a, b) => size(b) - size(a))[0].fac, v };
  }
  return best && { k: 'guard' as const, t: best.t, x: best.x, v: 0.5 + Math.min(3.5, best.v * 0.7), cost: 50 };
}
/** 联姻：厚礼之后就肯结亲的一家，先挑接壤而强的 */
function findKin(st: GameState, f: FacId) {
  if (st.facs[f].coin < 80) return null;
  const o = Object.keys(st.facs)
    .filter((x) => x !== f && st.facs[x].alive && !st.facs[x].minor && !st.facs[x].court && !rel(st, f, x).kin && !atWar(st, f, x) && wouldWed(st, x, f))
    .sort((a, b) => (borders(st, f, b) ? 1000 : 0) + power(st, b) - (borders(st, f, a) ? 1000 : 0) - power(st, a))[0];
  if (!o) return null;
  return { k: 'kin' as const, t: o, v: borders(st, f, o) ? 2.4 : 1.4, cost: 80 };
}
/** 先送上厚礼，对方肯不肯结亲 */
function wouldWed(st: GameState, o: FacId, f: FacId): boolean {
  const r = rel(st, o, f);
  const was = r.opinion;
  r.opinion = Math.min(100, was + COUNSEL.kinOpinion);
  const ok = kinAcceptance(st, o, f).ok;
  r.opinion = was;
  return ok;
}
/** 荐贤：太守出缺，正好有人赋闲 */
function findAppoint(st: GameState, f: FacId) {
  const F = st.facs[f];
  const c = countiesOf(st, f).filter((x) => x.kind === 'seat' && !x.governor).sort((a, b) => b.pop - a.pop)[0];
  const t = c && idleOf(st, f).filter((x) => x.id !== F.heir && x.pol >= 9).sort((a, b) => b.pol - a.pol)[0];
  return c && t ? { k: 'appoint' as const, t: t.id, x: c.id, who: t.id, v: 1.6 + t.pol / 12 } : null;
}
/** 赏功：手握兵权或守一郡、忠诚却低的人 */
function findReward(st: GameState, f: FacId) {
  if (st.facs[f].coin < 30) return null;
  const posts = postsOf(st, f), armed = (id: string) => { const k = posts.get(id)?.kind; return k === 'general' || k === 'governor'; };
  const t = st.chars.filter((c) => c.status === 'active' && c.fac === f && c.loyalty < 45 && armed(c.id)).sort((a, b) => a.loyalty - b.loyalty)[0];
  return t ? { k: 'reward' as const, t: t.id, who: t.id, v: 2 + (45 - t.loyalty) / 8, cost: 30 } : null;
}
const recruitHalf = () => ({ prestige: Math.round(R.recruitPrestige / 2), coin: Math.round(R.recruitCoin / 2) });

/** 新一季：上季的策作罢，兵事、民政各挑一条最要紧的；说过的事隔几季再提 */
/** 各样建议各看各的条件；圣旨在手时不再请旨 */
const FINDERS: ((st: GameState, f: FacId) => Cand | null)[] = [
  (st, f) => (st.decree ? null : findTake(st, f)), findStrike, findGuard, findLijian, findAlly, findKin, findPeace, findDrill,
  findCalm, findFarm, findBuild, findRecruit, findAppoint, findReward, findRest, findFeast, findWorks, findThrift,
];
export function* counselWork(st: GameState): Work {
  const f = st.player;
  const F = st.facs[f];
  st.counsels = undefined;
  if (!F?.alive || st.tutorial !== undefined || st.turn - st.t0 < 2) return;
  decreeTick(st);
  const found: (Cand | null)[] = [];
  for (const find of FINDERS) { yield 'counsel'; found.push(find(st, f)); }
  const best = (side: Side) => found
    .filter((x): x is Cand => !!x && SIDE[x.k] === side)
    .map((x) => ({ ...x, v: x.v - stale(st, x.k) + rand(st) * 1.5 }))
    .filter((x) => x.v > 0)
    .sort((a, b) => b.v - a.v)[0];
  const picks = [best('mil'), best('civ')].filter(Boolean).sort((a, b) => b.v - a.v);
  const out: Counsel[] = [];
  for (const c of picks) {
    if (out.length && c.v < COUNSEL.second) break;
    const by = counselor(st, f, SIDE[c.k], [c.who, ...out.map((x) => x.by)]);
    if (!by) continue;
    out.push({ by: by.id, k: c.k, t: c.t, x: c.x, cost: c.cost, turn: st.turn });
    st.flags[`ck_${c.k}`] = st.turn;
  }
  st.counsels = out.length ? out : undefined;
}
interface Cand { k: CounselKind; t: string; x?: string; cost?: number; v: number; who?: string }
/** 刚说过的同一类事，隔的季数越少分量减得越多，四季之后如常 */
const stale = (st: GameState, k: CounselKind) => 1.4 * Math.max(0, 4 - (st.turn - Number(st.flags[`ck_${k}`] ?? -99)));

/** 这一策的说辞和两种选择的后果（界面和事件共用） */
export function counselText(st: GameState, i = 0) {
  const c = st.counsels?.[i];
  if (!c) return null;
  const by = char(st, c.by);
  if (!by) return null;
  const F = st.facs[st.player];
  const role = F.advisor === by.id ? '军师' : F.steward === by.id ? '长史' : '谋士';
  const rejLoy = COUNSEL.rejectLoy * (hasTrait(by, '骄傲') || hasTrait(by, '野心') ? 2 : 1);
  const rej = [`${by.name}忠诚 −${rejLoy}`, ...(Number(st.flags[`rej_${by.id}`] ?? 0) + 1 >= COUNSEL.sulkAfter ? [`连续未获采纳，${by.name}数季内不再献策`] : [])];
  const up = `${by.name}忠诚 +${COUNSEL.adoptLoy}`;
  const need = c.k === 'recruit' ? recruitHalf() : { coin: c.cost ?? 0, prestige: 0 };
  const why = F.coin < need.coin ? '钱不足' : F.prestige < need.prestige ? '名望不足' : undefined; // 先采纳了另一策，可能就不够了
  let say = '';
  let adopt: string[] = [];
  if (c.k === 'take') {
    const n = county(st, c.t).name;
    say = `${n}守备空虚，距本军甚近。建议立即出兵，在敌方援军到达之前攻取。`;
    adopt = [`立下军令：${COUNSEL.decreeTurns} 季内攻下${n}，名望 +10，${by.name}忠诚再 +6；逾期名望 −5`, '邻近诸军士气 +10', up];
  } else if (c.k === 'lijian') {
    const t = char(st, c.t)!;
    const p = Math.round(Math.min(0.9, schemeChance(st, st.player, 'lijian', t.id) + 0.15) * 10);
    say = `${t.name}在${facName(st, t.fac)}不受重用。建议遣使携金帛前往游说，招${t.name}来归。`;
    adopt = [`钱 −${c.cost}`, `胜算${p}成：${t.name}忠诚 −25，低于 20 时可能来投`, up];
  } else if (c.k === 'ally') {
    say = `${facName(st, c.t)}与本方同与${facName(st, c.x!)}为敌。建议遣使厚赠，结为同盟，相互支援。`;
    adopt = [`钱 −${c.cost}，${facName(st, c.t)}好感 +25`, '好感足够时立即结盟', up];
  } else if (c.k === 'peace') {
    const terms = fairTerms(st, st.player, c.t) ?? [];
    say = `连年征战，士卒疲敝，${facName(st, c.t)}亦有意罢兵。建议就此议和，休养生息。`;
    adopt = [...(terms.length ? terms.map((t) => termText(st, t, t.by === c.t ? st.player : c.t)) : ['不割地，不赔款']), `与${facName(st, c.t)}停战，未写入和约的占据之地各归旧主`, up];
  } else if (c.k === 'calm') {
    const n = county(st, c.t).name;
    say = `${n}民心浮动，有生乱之虞。建议遣官抚慰，并免除一年赋役。`;
    adopt = [`钱 −${c.cost}`, `${n}民心 +20`, up];
  } else if (c.k === 'farm') {
    say = '仓储不足，军中缺乏储备。建议劝课农桑，扩大屯田。';
    adopt = [`钱 −${c.cost}`, '粮 +15%（8 季）', up];
  } else if (c.k === 'build') {
    const b = { academy: '学宫', granary: '粮仓', walls: '城墙' }[c.x as 'academy' | 'granary' | 'walls'];
    say = `府库尚丰，治所尚无${b}。建议即行营造。`;
    adopt = [`于治所兴建${b}，开工即完成一半工程（建造费照付）`, up];
  } else if (c.k === 'drill') {
    say = '诸军久戍，训练渐疏。建议择日校阅，重申军令。';
    adopt = [`钱 −${c.cost}`, '各军士气 +15', '新兵士气 +10（8 季）', up];
  } else if (c.k === 'rest') {
    say = '连年用兵，丁壮多在军中，田地荒芜。建议减轻徭役与赋税，与民休息。';
    adopt = [`钱 −${c.cost}`, '厌战 −6，各郡民心 +3、人口增长 +20%（6 季）', up];
  } else if (c.k === 'thrift') {
    say = '府库空虚，入不敷出。建议节省开支，暂停工役。';
    adopt = ['军饷 −10%、建设速度 −15%（6 季）', up];
  } else if (c.k === 'strike') {
    const n = county(st, c.t);
    say = `四境无事，可图进取。${facName(st, n.owner)}兵力较弱、民心不附，${n.name}与本方疆界相错，取之则边境可固。建议先宣告其地归属，再行出兵。`;
    adopt = [`钱 −${c.cost}`, `宣称${n.junName}，十年有效：向${facName(st, n.owner)}宣战不损大义`, '征兵花钱 −15%（8 季）', up];
  } else if (c.k === 'works') {
    say = '府库充盈，存钱甚多。建议兴修水利、修治道路，以利民生。';
    adopt = [`钱 −${c.cost}`, '各郡民心 +4、人口增长 +20%、钱 +10%（12 季）', up];
  } else if (c.k === 'feast') {
    say = '群臣各守其职，久未会聚。建议设宴款待，论功叙旧，以固上下之情。';
    adopt = [`钱 −${c.cost}（平时的一半）`, `宴请群臣，众人忠诚 +${COURT.feast.loy}`, up];
  } else if (c.k === 'guard') {
    const n = county(st, c.t).name;
    say = `${facName(st, c.x!)}大军压境，${n}守备薄弱，有失守之危。建议征发丁壮，缮城积粟。`;
    adopt = [`钱 −${c.cost}，兵源 −${COUNSEL.guardMen}`, `${n}增兵 ${COUNSEL.guardMen} 营，民心 +5`, up];
  } else if (c.k === 'kin') {
    say = `${facName(st, c.t)}势强，可引为外援。建议以宗女许婚，结为姻亲。`;
    adopt = [`钱 −${c.cost}`, `与${facName(st, c.t)}结为姻亲，好感大增`, up];
  } else if (c.k === 'appoint') {
    const t = char(st, c.t)!;
    const n = county(st, c.x!).name;
    say = `${n}太守出缺已久，政务无人主持。${t.name}有治民之才，现无职务，建议出任。`;
    adopt = [`${t.name}出任${n}太守，忠诚 +5`, `${n}民心 +5`, up];
  } else if (c.k === 'reward') {
    const t = char(st, c.t)!;
    say = `${t.name}久任在外，劳苦有功，近来颇有怨言。建议遣使厚赐，加以抚慰。`;
    adopt = [`钱 −${c.cost}（平时要钱 ${R.rewardCoin}）`, `${t.name}忠诚 +${R.rewardLoyalty}`, up];
  } else if (c.k === 'recruit') {
    const t = char(st, c.t)!;
    const k = recruitHalf();
    say = `${t.name}隐居于${t.loc ? county(st, t.loc).name : '乡里'}，有治世之才。献策者与之有旧，愿代为致意。`;
    adopt = [`名望 −${k.prestige}，钱 −${k.coin}（征辟只花一半）`, `${t.name}来投，忠诚 60`, up];
  }
  return { by, role, say, adopt, reject: rej, why };
}

/** 取走第 i 条策（没有剩下的就清空） */
function take(st: GameState, i: number) {
  st.counsels!.splice(i, 1);
  if (!st.counsels!.length) st.counsels = undefined;
}
/** 采纳第 i 条 */
export function adoptCounsel(st: GameState, i = 0) {
  const c = st.counsels?.[i];
  const f = st.player;
  const F = st.facs[f];
  const by = c && char(st, c.by);
  if (!c || !by || counselText(st, i)?.why) return;
  take(st, i);
  by.loyalty = Math.min(100, by.loyalty + COUNSEL.adoptLoy);
  st.flags[`rej_${by.id}`] = 0;
  if (c.k === 'take') {
    st.decree = { t: c.t, by: by.id, until: st.turn + COUNSEL.decreeTurns };
    for (const a of st.armies) if (a.fac === f && (a.loc === c.t || neighbors(c.t).includes(a.loc))) a.morale = Math.min(100, a.morale + 10);
    log(st, `采纳${by.name}之策，立军令攻取${county(st, c.t).name}`);
  } else if (c.k === 'lijian') {
    const t = char(st, c.t);
    F.coin -= c.cost ?? 0;
    if (!t || t.status !== 'active') return;
    if (rand(st) < Math.min(0.9, schemeChance(st, f, 'lijian', t.id) + 0.15)) {
      t.loyalty -= 25;
      if (t.loyalty < R.defectBelow && rand(st) < 0.7) defect(st, t.id, f);
      else log(st, `${by.name}遣人离间${t.name}，已见成效`);
    } else log(st, `${by.name}遣人离间${t.name}，未见成效`);
  } else if (c.k === 'ally') {
    F.coin -= c.cost ?? 0;
    const r = rel(st, f, c.t);
    r.opinion = Math.min(100, r.opinion + 25);
    if (allyAcceptance(st, c.t, f).ok) makeAlliance(st, f, c.t);
    else log(st, `遣使厚赠${facName(st, c.t)}，结好未成`);
  } else if (c.k === 'peace') {
    const terms = fairTerms(st, f, c.t);
    if (terms) applyTerms(st, f, c.t, terms); else log(st, `${facName(st, c.t)}已无意罢兵，议和未成`);
  } else if (c.k === 'calm') {
    const k = county(st, c.t);
    F.coin -= c.cost ?? 0;
    if (k.owner === f) k.order = Math.min(100, k.order + 20);
  } else if (c.k === 'farm') {
    F.coin -= c.cost ?? 0;
    addBuff(st, F, 'counsel_farm', '劝课农桑', { grain: 0.15 }, 8);
  } else if (c.k === 'build') {
    const k = county(st, c.t);
    if (k.owner === f && enqueue(st, k, { kind: 'bld', b: c.x as 'academy' | 'granary' | 'walls' })) {
      const q = k.queue[k.queue.length - 1];
      q.done = Math.round(q.cost / 2);
    }
  } else if (c.k === 'drill') {
    F.coin -= c.cost ?? 0;
    for (const a of st.armies) if (a.fac === f) a.morale = Math.min(100, a.morale + 15);
    addBuff(st, F, 'counsel_drill', '校阅诸军', { fresh: 10 }, 8);
  } else if (c.k === 'rest') {
    F.coin -= c.cost ?? 0;
    F.exhaustion = Math.max(0, F.exhaustion - 6);
    addBuff(st, F, 'counsel_rest', '宽徭薄赋', { order: 3, growth: 0.2 }, 6);
  } else if (c.k === 'thrift') {
    addBuff(st, F, 'counsel_thrift', '量入为出', { upkeep: -0.1, build: -0.15 }, 6);
  } else if (c.k === 'strike') {
    const k = county(st, c.t);
    F.coin -= c.cost ?? 0;
    (F.forged ??= {})[k.jun] = st.turn + SPY.claimFor;
    addBuff(st, F, 'counsel_strike', '整军经武', { recruit: -0.15 }, 8);
    log(st, `采纳${by.name}之策，宣称${k.name}本为本方故土`);
  } else if (c.k === 'works') {
    F.coin -= c.cost ?? 0;
    addBuff(st, F, 'counsel_works', '开渠修路', { order: 4, growth: 0.2, coin: 0.1 }, 12);
  } else if (c.k === 'feast') {
    F.coin += feastCost(st, f) - (c.cost ?? 0);
    F.feast = undefined;
    feast(st, f);
  } else if (c.k === 'guard') {
    const k = county(st, c.t);
    F.coin -= c.cost ?? 0;
    if (k.owner !== f) return;
    F.manpower = Math.max(0, F.manpower - COUNSEL.guardMen);
    const a = armiesAt(st, k.id).find((x) => x.fac === f);
    if (a) a.inf += COUNSEL.guardMen;
    else addArmy(st, { id: 'a' + st.nextId++, fac: f, inf: COUNSEL.guardMen, cav: 0, arc: 0, morale: 60, loc: k.id, order: { k: 'hold' } });
    k.order = Math.min(100, k.order + 5);
  } else if (c.k === 'kin') {
    const r = rel(st, f, c.t);
    F.coin -= c.cost ?? 0;
    r.opinion = Math.min(100, r.opinion + COUNSEL.kinOpinion);
    if (!kinAcceptance(st, c.t, f).ok) { log(st, `遣使厚赠${facName(st, c.t)}，结亲未成`); return; }
    r.kin = true;
    r.opinion = Math.min(100, r.opinion + COUNSEL.kinOpinion);
    log(st, `${F.name}与${facName(st, c.t)}联姻，结为姻亲`);
  } else if (c.k === 'appoint') {
    const t = char(st, c.t);
    const k = county(st, c.x!);
    if (!t || t.status !== 'active' || t.fac !== f || k.owner !== f) return;
    setGovernor(st, k.id, t.id);
    t.loyalty = Math.min(100, t.loyalty + 5);
    k.order = Math.min(100, k.order + 5);
    tale(st, t, `经${by.name}保举，出任${k.name}太守`);
  } else if (c.k === 'reward') {
    const t = char(st, c.t);
    F.coin -= c.cost ?? 0;
    if (t) { t.loyalty = Math.min(100, t.loyalty + R.rewardLoyalty); t.rewarded = st.turn; }
  } else if (c.k === 'recruit') {
    const t = char(st, c.t);
    const k = recruitHalf();
    if (t && t.status === 'free') {
      F.prestige -= k.prestige; F.coin -= k.coin;
      join(st, t, f, 60);
      tale(st, t, `经${by.name}引荐出仕`);
      log(st, `${t.name}经${by.name}引荐，应${F.name}征辟`);
    }
  }
}

/** 驳回第 i 条 */
export function rejectCounsel(st: GameState, i = 0) {
  const c = st.counsels?.[i];
  const by = c && char(st, c.by);
  if (!c || !by) return;
  take(st, i);
  by.loyalty = Math.max(0, by.loyalty - COUNSEL.rejectLoy * (hasTrait(by, '骄傲') || hasTrait(by, '野心') ? 2 : 1));
  const n = Number(st.flags[`rej_${by.id}`] ?? 0) + 1;
  st.flags[`rej_${by.id}`] = n;
  if (n >= COUNSEL.sulkAfter) {
    st.flags[`sulk_${by.id}`] = st.turn + COUNSEL.sulkTurns;
    st.flags[`rej_${by.id}`] = 0;
    log(st, `${by.name}屡次献策未获采纳，不再进言`);
  }
}

/** 军令：期限内攻下就有赏，逾期作罢 */
function decreeTick(st: GameState) {
  const d = st.decree;
  if (!d) return;
  const by = char(st, d.by);
  const F = st.facs[st.player];
  if (county(st, d.t).owner === st.player) {
    F.prestige += 10;
    if (by && by.status === 'active') by.loyalty = Math.min(100, by.loyalty + 6);
    log(st, `依${by?.name ?? '谋士'}之策攻下${county(st, d.t).name}，军令完成`);
    st.decree = undefined;
  } else if (st.turn > d.until) {
    F.prestige = Math.max(0, F.prestige - 5);
    log(st, `攻取${county(st, d.t).name}的军令逾期未成`);
    st.decree = undefined;
  }
}
