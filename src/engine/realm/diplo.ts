// 外交（宣战、议和、结盟、赠礼）、人物（忠诚、职务）、计策
import { strange, TRIBE } from '../../data/tribes';
import { dropArmy, moveArmy } from '../core/armies';
import { EST, TIER_NAME, tierOf } from '../core/estdata';
import { PEACE as P, RIVAL, RULES as R, WARY } from '../core/rules';
import type { Work } from '../core/steps';
import type { County, FacId, GameState, Ledger, SchemeId } from '../core/types';
import { allied, alliesOf, atWar, char, chiefOf, countiesOf, county, enemiesOf, facName, hasTrait, log, lucky, rand, rel, rk, scoreOf, size, startWar, stopWar, turnOf } from '../core/util';
import { borders, hegemon, isTribe, power, restingOpinion } from '../world/facts';
import { isKin } from '../world/family';
import { strays } from '../world/liege';
import { neighbors } from '../world/map';
import { mod } from '../world/mods';
import { whisper } from '../world/ring';
import { rivalry, unrival } from '../world/rival';
import { heldBetween, share, take } from '../world/spoils';
import { join } from '../world/staff';
import { netOn, nettedBy, netWith, sway, waryOf } from '../world/wary';
import { defect, estateOf, rivalPenalty } from '../people/posts';
import { deedsSum, feel } from '../people/ties';
import { aimTick, bestCause, casusBelli } from './cause';
import { sideOf, strike } from './rival';

/** 同一片天下里，隔着一两家也还打得着：借道、越海都行 */
const overSea = (st: GameState, a: FacId, b: FacId) => { const near = new Set(countiesOf(st, a).flatMap((c) => neighbors(c.id))); return countiesOf(st, b).some((c) => neighbors(c.id).some((n) => near.has(n))); };

export function canDeclare(st: GameState, a: FacId, b: FacId): string | null {
  if (a === b || !st.facs[b]?.alive) return '无效目标';
  const r = rel(st, a, b);
  if (r.war) return '已在交战';
  if ((strange(a, b) || (TRIBE[a]?.far && !overSea(st, a, b))) && !borders(st, a, b)) return '相距过远，兵马无法抵达';
  if (st.facs[a].overlord) return `依附于${facName(st, st.facs[a].overlord!)}期间不能自行宣战（可在决议中自立）`;
  if (st.facs[b].overlord === a) return '对方为本方附庸';
  if (st.facs[b].overlord && st.facs[b].overlord === st.facs[a].overlord) return '双方为同一宗主的附庸';
  if (r.ally) return '对方为盟友，须先解除同盟';
  if (netWith(st, a)?.by.includes(b)) return `双方同在防备${facName(st, netWith(st, a)!.on)}的包围网中`;
  if (r.truce > 0) return `停战协议尚余 ${r.truce} 季`;
  if (r.hostage && r.hostage.by === b && r.hostage.until > st.turn) return `${char(st, r.hostage.ch)?.name ?? '所遣子弟'}在${facName(st, b)}为质，不能宣战`;
  if (!casusBelli(st, a, b) && st.facs[a].legit < R.declareLegitCost) return '大义不足，不能无名兴兵';
  return null;
}
/** 打 b 这一家，还有谁会来参战：它的盟友、宗主、不曾离心的附庸；它在防备 a 的包围网里，打它一家就是打全网 */
export function defenders(st: GameState, a: FacId, b: FacId): FacId[] {
  const net = nettedBy(st, b, a) ? netOn(st, a) : undefined;
  const out = new Set([...(net?.by ?? []), ...alliesOf(st, b).filter((x) => st.facs[x].overlord !== b || !strays(st, x))]);
  out.delete(b);
  return [...out].filter((x) => x !== a && st.facs[x]?.alive && !allied(st, x, a) && !st.rels[rk(x, a)]?.war && (st.rels[rk(x, a)]?.truce ?? 0) <= 0);
}
/** 开战。cause 是选定的名目与目标，不给就取最值得打的那一个 */
export function declareWar(st: GameState, a: FacId, b: FacId, cause = bestCause(st, a, b)) {
  if (canDeclare(st, a, b)) return;
  const cb = cause?.cb, who = defenders(st, a, b);
  if (!cb) st.facs[a].legit -= R.declareLegitCost;
  const r = rel(st, a, b);
  if (r.kin) { r.kin = false; st.facs[a].legit = Math.max(0, st.facs[a].legit - 10); log(st, `${facName(st, a)}背弃姻亲，大义 −10`); }
  if (r.hostage && r.hostage.by === a) { st.facs[a].legit = Math.max(0, st.facs[a].legit - 10); log(st, `${facName(st, a)}扣留质子而兴兵，失信于诸侯，大义 −10`); r.hostage = undefined; }
  startWar(st, a, b);
  r.opinion = Math.min(r.opinion, -40); r.bare = cb ? undefined : a;
  r.aim = cause && { by: a, cb, k: cause.k, at: cause.at, ids: cause.ids, p: 0 };
  log(st, `${facName(st, a)}向${facName(st, b)}宣战${cb ? `（${cb}）` : '（师出无名，大义 −' + R.declareLegitCost + '）'}`);
  strike(st, a, b);
  const net = nettedBy(st, b, a) ? netOn(st, a) : undefined;
  if (net && net.war === undefined) { net.war = st.turn; net.had = countiesOf(st, a).length; net.warn = undefined; net.call = true; }
  for (const x of who) {
    const rx = startWar(st, x, a, { lead: rk(a, b) });
    rx.opinion = Math.min(rx.opinion, -30);
    log(st, net?.by.includes(x) ? `${facName(st, x)}依包围网之约，对${facName(st, a)}参战` : `${facName(st, x)}应盟约，对${facName(st, a)}参战`);
  }
}
const courtSide = (st: GameState, f: FacId) => !!st.facs[f]?.court || !!(st.facs[f]?.overlord && st.facs[st.facs[f].overlord!]?.court);
/** 主战的两家已经罢兵，跟着打的还没停 */
const leaderless = (st: GameState, a: FacId, b: FacId) => { const k = st.rels[rk(a, b)]?.lead; return !!k && !st.rels[k]?.war; };
/** 和战由宗主主持：随宗主用兵的附庸不能自行议和 */
export const chiefHolds = (st: GameState, a: FacId, b: FacId) => { const A = chiefOf(st, a), B = chiefOf(st, b); return (A !== a || B !== b) && atWar(st, A, B); };
/** 罢兵意愿从哪几样来：正数是肯罢兵，负数是还想打。加起来，正数是还肯让出多少（按战争分计），负数是要对方让出多少才肯停 */
export function willParts(st: GameState, ai: FacId, other: FacId): { v: number; parts: Ledger[] } {
  if ((st.facs[ai]?.rebel && courtSide(st, other)) || (st.facs[other]?.rebel && courtSide(st, ai))) return { v: -999, parts: [] };
  const sc = scoreOf(st, ai, other), F = st.facs[ai], pr = power(st, ai) / Math.max(1, power(st, other)), long = st.turn - (rel(st, ai, other).since ?? 0), parts: Ledger[] = [];
  const add = (label: string, v: number) => { if (Math.abs(v) >= 0.5) parts.push({ label, v }); };
  add(sc > 0 ? '战事占优' : '战事不利', sc > 0 ? -sc * P.greed : -sc);
  add('厌战', F.exhaustion * P.tire);
  add('久战', Math.min(P.longMax, long * P.long));
  if (pr < 0.6) add('兵力不如人', P.weak); else if (pr > 1.6) add('兵力占优', -P.strong);
  add('不愿先开口', -P.base);
  // 打出来的战果就那么多，要价总得比它低一些；还没打出什么名堂的，才一味不肯停
  const now = parts.reduce((s, x) => s + x.v, 0), least = -(Math.max(0, sc) * P.most + Math.max(0, P.scant - Math.max(0, sc)) * P.pride);
  if (now < least) add('见好就收', least - now);
  if (leaderless(st, ai, other)) add('主战者已罢兵', P.lead);
  if (nettedBy(st, ai, other) && netOn(st, other)?.war !== undefined) add('与各方约定共讨', -25);
  if (((ai === 'yuan' && other === 'cao') || (ai === 'cao' && other === 'yuan')) && st.turn < turnOf(200, 7)) add('决战未分胜负', -30); // 官渡相持前不会言和
  return { v: parts.reduce((s, x) => s + x.v, 0), parts };
}
export const peaceWill = (st: GameState, ai: FacId, other: FacId): number => willParts(st, ai, other).v;
export function peaceAcceptance(st: GameState, ai: FacId, other: FacId): { ok: boolean; why: string } {
  const v = peaceWill(st, ai, other);
  if (v <= -999) return { ok: false, why: '朝廷不与叛逆往来' };
  const sc = scoreOf(st, ai, other);
  return { ok: v > 0, why: v > 0 ? '愿意罢兵' : sc > 10 ? '自认占优，拒绝罢兵' : '还想再打' };
}
/** 罢兵：连同两边的附庸一起停手。占据之地照 keep 说的归占着的人，其余各归旧主；truce 停战几季 */
export function makePeace(st: GameState, a: FacId, b: FacId, o: { keep?: (c: County) => boolean; truce?: number } = {}) {
  if (!rel(st, a, b).war) return;
  const side = (x: FacId) => [x, ...Object.values(st.facs).filter((o) => o.alive && o.overlord === x).map((o) => o.id)], A = side(a), B = side(b), of = (x: FacId) => (A.includes(x) ? 1 : B.includes(x) ? 2 : 0);
  share(st, a, b, o.keep);
  for (const x of A) for (const y of B) {
    const r = st.rels[rk(x, y)];
    if (!r?.war) continue;
    stopWar(r); r.truce = o.truce ?? R.truceTurns;
  }
  // 停下攻势，撤去围城；驻在对方境内的军队撤回
  for (const c of st.counties) if (c.siege && of(c.siege.by) + of(c.owner) === 3) c.siege = undefined;
  for (const ar of st.armies) {
    const s = of(ar.fac);
    if (!s) continue;
    if (ar.order.k === 'attack') ar.order = { k: 'hold' };
    if (s + of(county(st, ar.loc).owner) !== 3) continue;
    const home = countiesOf(st, ar.fac).sort((x, y) => dist(st, x.id, ar.loc) - dist(st, y.id, ar.loc))[0];
    if (home) { moveArmy(st, ar, home.id); ar.order = { k: 'hold' }; ar.dest = undefined; }
  }
  log(st, `${facName(st, a)}与${facName(st, b)}议和`);
  // 跟着打的，彼此没有占着对方的地，也就此罢手
  for (const [k, r] of Object.entries(st.rels)) if (r.war && r.lead === rk(a, b)) {
    const [x, y] = k.split('|');
    if (!heldBetween(st, x, y).length) makePeace(st, x, y);
  }
}
function dist(st: GameState, a: string, b: string) {
  const A = county(st, a), B = county(st, b);
  return Math.hypot(A.lon - B.lon, A.lat - B.lat);
}
export function allyAcceptance(st: GameState, ai: FacId, other: FacId): { ok: boolean; why: string } {
  const r = rel(st, ai, other);
  if (r.war) return { ok: false, why: '正在交战' };
  if (strange(ai, other) && !borders(st, ai, other)) return { ok: false, why: '相距过远，无法相互救援' };
  if (st.facs[ai].overlord || st.facs[other].overlord) return { ok: false, why: '附庸不能另行结盟' };
  if (rivalry(st, ai, other)) return { ok: false, why: '宿敌之间不能结盟' };
  if (waryOf(st, other, ai) >= WARY.join) return { ok: false, why: '戒心过深，不愿结盟' };
  const common = enemiesOf(st, ai).some((e) => atWar(st, other, e));
  const h = hegemon(st);
  const fear = !!h && h !== ai && h !== other && borders(st, ai, h) && borders(st, other, h);
  // 对它存着戒心，就不敢结好；两家都忌着同一家，则同仇敌忾
  const thr = waryOf(st, other, ai) * WARY.shy;
  const dread = Object.values(st.facs).some((x) => x.alive && (x.wary?.[ai] ?? 0) >= WARY.fear && (x.wary?.[other] ?? 0) >= WARY.fear);
  const v = r.opinion + (common ? 25 : 0) + (fear || dread ? 20 : 0) + (r.kin ? 20 : 0) - (st.facs[other].legit < 30 ? 15 : 0) + mod(st, st.facs[other], 'opinion') - thr + sideOf(st, ai, other);
  return { ok: v >= R.allyOpinion, why: v >= R.allyOpinion ? '愿结盟好' : `好感不足（需 ${R.allyOpinion}，现 ${Math.round(v)}）` };
}
export function makeAlliance(st: GameState, a: FacId, b: FacId) {
  const r = rel(st, a, b);
  r.ally = true; r.opinion = Math.max(r.opinion, 50);
  unrival(st, a, b);
  log(st, `${facName(st, a)}与${facName(st, b)}结盟`);
}
export function breakAlliance(st: GameState, a: FacId, b: FacId) {
  const r = rel(st, a, b);
  if (!r.ally) return;
  r.ally = false; r.opinion -= 40;
  st.facs[a].prestige = Math.max(0, st.facs[a].prestige - 10);
  log(st, `${facName(st, a)}与${facName(st, b)}断盟`);
}
export function gift(st: GameState, a: FacId, b: FacId): boolean {
  const F = st.facs[a];
  if (F.coin < R.giftCoin) return false;
  F.coin -= R.giftCoin;
  const r = rel(st, a, b);
  r.opinion = Math.min(100, r.opinion + R.giftOpinion * (r.opinion > 50 ? 0.5 : 1));
  if (r.gift !== st.turn) { sway(st, a, b, -WARY.gift); r.gift = st.turn; } // 一季之内，礼多了也只算一回
  return true;
}
/** 盟友肯不肯出兵打 enemy */
export function callAnswer(st: GameState, a: FacId, ally: FacId, enemy: FacId): { ok: boolean; why: string } {
  if (!allied(st, a, ally) || atWar(st, ally, enemy)) return { ok: false, why: '条件不符' };
  const r = rel(st, ally, enemy);
  if (r.ally) return { ok: false, why: '对方与敌人有盟约' };
  if (st.facs[ally].overlord === a && strays(st, ally)) return { ok: false, why: '附庸离心，不肯出兵' };
  const v = rel(st, a, ally).opinion + (st.facs[a].prestige - st.facs[ally].prestige) * 0.3 - (r.truce > 0 ? 50 : 0);
  return v < 45 ? { ok: false, why: `盟友不愿出兵（意愿 ${Math.round(v)}，需 45）` } : { ok: true, why: '出兵' };
}
/** 请盟友出兵：让盟友对自己的敌人参战 */
export function callToArms(st: GameState, a: FacId, ally: FacId, enemy: FacId): { ok: boolean; why: string } {
  const say = atWar(st, a, enemy) ? callAnswer(st, a, ally, enemy) : { ok: false, why: '条件不符' };
  if (!say.ok) return say;
  const r = startWar(st, ally, enemy, { lead: rk(a, enemy) });
  r.opinion = Math.min(r.opinion, -30);
  rel(st, a, ally).opinion -= 10;
  log(st, `${facName(st, ally)}应${facName(st, a)}之请，对${facName(st, enemy)}出兵`);
  return say;
}

/** 每季：好感回落、停战倒计时 */
export function diploTick(st: GameState) {
  const foes = new Map<FacId, Set<FacId>>();
  for (const [k, r] of Object.entries(st.rels)) if (r.war) {
    const [a, b] = k.split('|');
    if (st.facs[b]?.alive) foes.set(a, (foes.get(a) ?? new Set()).add(b));
    if (st.facs[a]?.alive) foes.set(b, (foes.get(b) ?? new Set()).add(a));
  }
  for (const [k, r] of Object.entries(st.rels)) {
    if (r.truce > 0) r.truce -= 1;
    const [a, b] = k.split('|');
    if (r.war && r.aim) aimTick(st, r, r.aim.by === a ? b : a);
    // 素无往来的两家不必记账
    if (!r.war && !r.ally && !r.kin && !r.truce && !r.score && !r.hostage && r.mart === undefined && r.envoy === undefined && !rivalry(st, a, b) && (r.opinion === 0 && !isTribe(a) && !isTribe(b) || strange(a, b) && !borders(st, a, b))) { delete st.rels[k]; continue; }
    const fa = foes.get(a), fb = foes.get(b);
    const shared = !!fa && !!fb && [...fa].some((e) => fb.has(e));
    const target = (r.ally ? 60 : r.war ? -60 : rivalry(st, a, b) ? RIVAL.cool : Math.max(shared ? 25 : -100, restingOpinion(st, a, b, r))) + (r.kin && !r.war ? 20 : 0);
    r.opinion += Math.sign(target - r.opinion) * Math.min(Math.abs(target - r.opinion), 2);
  }
}

// —— 人物 ——
/** 带着兵、守着郡的人 */
const inPost = (st: GameState) => { const s = new Set<string | undefined>(); for (const a of st.armies) s.add(a.gen); for (const c of st.counties) s.add(c.governor); return s; };
export function loyaltyTarget(st: GameState, id: string, posts = inPost(st)): { v: number; parts: { label: string; v: number }[] } {
  const ch = char(st, id)!;
  const F = st.facs[ch.fac];
  const parts = [{ label: '基础', v: 50 }, { label: '个人倾向', v: ch.loyMod }];
  if (F) {
    parts.push({ label: '主公大义', v: Math.round((F.legit - 50) / 2) });
    const lm = Math.round(mod(st, F, 'loyalty'));
    if (lm) parts.push({ label: '方略理念任务', v: lm });
    const km = Math.round(mod(st, F, 'kin'));
    if (km && F.ruler !== ch.id && isKin(st, ch, F.ruler)) parts.push({ label: '宗族', v: km });
    if (F.exhaustion > 30) parts.push({ label: '厌战', v: -Math.round((F.exhaustion - 30) / 3) });
  }
  if (ch.titled) parts.push({ label: '已加官', v: 15 });
  if (F && ch.sworn && ch.sworn === F.ruler) parts.push({ label: '结义', v: 40 });
  if (F && ch.adopted && ch.adopted === F.ruler) parts.push({ label: '义子', v: 20 });
  if (F && ch.inlaw && ch.inlaw === F.ruler) parts.push({ label: '姻亲', v: 15 });
  if (F && ch.regent && ch.regent === F.ruler) parts.push({ label: '受托孤之重', v: 30 });
  if (F && F.ruler !== ch.id) { const v = Math.max(-18, Math.min(18, Math.round(deedsSum(st, ch, F.ruler) * 0.3))); if (v) parts.push({ label: v > 0 ? '与主公的交情' : '与主公的嫌隙', v }); }
  const rv = F ? rivalPenalty(st, ch) : null;
  if (rv) parts.push({ label: `与${rv.who}不和`, v: rv.v });
  if (hasTrait(ch, '忠义')) parts.push({ label: '忠义', v: 12 });
  if (hasTrait(ch, '野心')) parts.push({ label: '野心', v: -10 });
  if (hasTrait(ch, '骄傲') && !ch.titled) parts.push({ label: '骄傲（未加官）', v: -10 });
  if (F) {
    const ruler = char(st, F.ruler);
    if (hasTrait(ruler, '多疑')) parts.push({ label: '主公多疑', v: -5 });
    if (hasTrait(ruler, '仁德')) parts.push({ label: '主公仁德', v: 6 });
    if (F.rank) parts.push({ label: '爵位', v: 3 * F.rank });
    if (ruler && ch.father === ruler.id) parts.push({ label: '父子', v: 25 });
    else if (ruler && ch.father && ch.father === ruler.father) parts.push({ label: '兄弟', v: 15 });
  }
  if (ch.rewarded !== undefined && st.turn - ch.rewarded < 6) parts.push({ label: '近期受赏', v: 10 });
  if (posts.has(id)) parts.push({ label: '身居要职', v: 5 });
  // 出身集团对主公的态度
  const g = F ? estateOf(st, ch) : null;
  const E = g ? F?.estates?.[g] : undefined;
  if (g && E) {
    const t = tierOf(E.app);
    const v = t === 'loyal' ? 5 : t === 'angry' ? -6 : t === 'rebel' ? -12 : 0;
    if (v) parts.push({ label: `${EST[g].name}${TIER_NAME[t]}`, v });
  }
  return { v: parts.reduce((s, p) => s + p.v, 0), parts };
}
export function* charsWork(st: GameState): Work {
  const posts = inPost(st);
  let n = 0;
  for (const ch of st.chars) {
    if (n++ % 60 === 0) yield 'chars';
    if (ch.status !== 'active' || ch.fac === 'none') continue;
    const F = st.facs[ch.fac];
    if (!F || F.ruler === ch.id) { ch.loyalty = 100; continue; }
    const t = loyaltyTarget(st, ch.id, posts).v;
    ch.loyalty = Math.max(0, Math.min(100, ch.loyalty + (t - ch.loyalty) * R.loyaltyRate));
  }
}
export function reward(st: GameState, id: string): boolean {
  const ch = char(st, id)!;
  const F = st.facs[ch.fac];
  if (!F || F.coin < R.rewardCoin) return false;
  F.coin -= R.rewardCoin;
  ch.loyalty = Math.min(100, ch.loyalty + R.rewardLoyalty);
  ch.rewarded = st.turn;
  feel(st, ch, F.ruler, 6, '厚加赏赐');
  return true;
}
export function title(st: GameState, id: string): boolean {
  const ch = char(st, id)!;
  const F = st.facs[ch.fac];
  if (!F || ch.titled || F.prestige < R.titlePrestige) return false;
  F.prestige -= R.titlePrestige;
  ch.titled = true;
  feel(st, ch, F.ruler, 12, '加官进爵', true);
  ch.loyalty = Math.min(100, ch.loyalty + R.titleLoyalty);
  return true;
}
export function recruitCost(st: GameState, f: FacId) {
  const half = Math.max(0.25, 1 + mod(st, st.facs[f], 'charCost'));
  return { prestige: Math.round(R.recruitPrestige * half), coin: Math.round(R.recruitCoin * half) };
}
export function recruitChar(st: GameState, f: FacId, id: string): boolean {
  const ch = char(st, id);
  const F = st.facs[f];
  const k = recruitCost(st, f);
  if (!ch || !F || (ch.status !== 'free' && ch.fac !== 'none') || F.prestige < k.prestige || F.coin < k.coin) return false;
  F.prestige -= k.prestige; F.coin -= k.coin;
  join(st, ch, f, 60);
  log(st, `${ch.name}应${F.name}征辟`);
  return true;
}

// —— 计策（参考十字军之王的谋划）——
export const SCHEMES: Record<SchemeId, { name: string; cost: { coin?: number; prestige?: number }; base: number; target: 'fac' | 'char' | 'county'; desc: string }> = {
  jieliang: { name: '劫粮', cost: { coin: 40 }, base: 0.35, target: 'fac', desc: '焚毁交战敌国三成存粮，并截断其大军的粮道两季' },
  liuyan: { name: '流言', cost: { coin: 20 }, base: 0.5, target: 'county', desc: '敌郡民心 −25' },
  lijian: { name: '离间', cost: { coin: 30 }, base: 0.45, target: 'char', desc: '敌方人物忠诚 −25，低于 20 时可能来投' },
  zhaoxiang: { name: '招降', cost: { prestige: 15 }, base: 0.3, target: 'county', desc: '民心低于 30 的敌郡改旗归附（守军撤走）' },
  jianmeng: { name: '间盟', cost: { coin: 60, prestige: 5 }, base: 0.35, target: 'fac', desc: '使一方退出防备本方的包围网，八季之内不再加入；不成则各方戒心 +4' },
};
export function schemeChance(st: GameState, f: FacId, id: SchemeId, target: string): number {
  const F = st.facs[f];
  const adv = char(st, F.advisor) ?? char(st, F.ruler);
  let p = SCHEMES[id].base + ((adv?.wit ?? 10) - 10) * 0.03 + (hasTrait(adv, '奇谋') ? 0.1 : 0) + mod(st, F, 'scheme');
  if (id === 'lijian') { const ch = char(st, target); if (ch) p += (60 - ch.loyalty) * 0.005; }
  if (id === 'zhaoxiang') { const c = county(st, target); p += (30 - c.order) * 0.01; }
  if (id === 'jianmeng') p += (65 - waryOf(st, f, target)) * 0.008 + rel(st, f, target).opinion * 0.002; // 戒心越浅越好说动
  const foe = SCHEMES[id].target === 'fac' ? target : SCHEMES[id].target === 'char' ? char(st, target)?.fac : county(st, target)?.owner;
  p += whisper(st, f, foe);
  p *= Math.max(0.2, 1 + mod(st, st.facs[foe ?? ''], 'foil'));
  return Math.max(0.05, Math.min(0.9, p));
}
export function schemeValid(st: GameState, f: FacId, id: SchemeId, target: string): string | null {
  const F = st.facs[f];
  const k = SCHEMES[id].cost;
  const at = id === 'lijian' ? char(st, target)?.fac : SCHEMES[id].target === 'fac' ? target : county(st, target)?.owner;
  if (at && strange(f, at) && !borders(st, f, at)) return '相距过远，无法施行';
  if ((k.coin ?? 0) > F.coin) return '钱不足';
  if ((k.prestige ?? 0) > F.prestige) return '名望不足';
  if (id === 'jieliang' && !atWar(st, f, target)) return '仅可用于交战的敌国';
  if (id === 'jianmeng' && !nettedBy(st, target, f)) return '对方不在防备本方的包围网中';
  if (id === 'lijian') {
    const ch = char(st, target);
    if (!ch || ch.fac === f || ch.status !== 'active' || st.facs[ch.fac]?.ruler === ch.id) return '目标无效';
    if (hasTrait(ch, '忠义') || (ch.sworn && ch.sworn === st.facs[ch.fac]?.ruler)) return '其人忠义，离间无效';
  }
  if (id === 'liuyan' || id === 'zhaoxiang') {
    const c = county(st, target);
    if (!c || c.owner === f || c.owner === 'none') return '目标无效';
    if (id === 'zhaoxiang') {
      if (!atWar(st, f, c.owner)) return '仅可招降交战敌国的郡';
      if (c.order >= 30) return '该郡民心不低于 30';
      if (!neighbors(c.id).some((n) => county(st, n).owner === f)) return '须与本方接壤';
    }
  }
  return null;
}
export function runScheme(st: GameState, f: FacId): string | null {
  const F = st.facs[f];
  const s = F.scheme;
  F.scheme = null;
  if (!s || schemeValid(st, f, s.id, s.target)) return null;
  const d = SCHEMES[s.id];
  F.coin -= d.cost.coin ?? 0; F.prestige -= d.cost.prestige ?? 0;
  const ok = lucky(st, schemeChance(st, f, s.id, s.target));
  let msg = '';
  if (s.id === 'jieliang') {
    const T = st.facs[s.target];
    if (ok) {
      const lost = Math.round(T.grain * 0.3); T.grain -= lost; msg = `劫粮成功：${T.name}损失粮 ${lost}`;
      const cut = raidTarget(st, s.target);
      if (cut) { cut.raided = st.turn + 2; msg += `，${cut.name}粮道断绝两季`; }
    }
    else msg = `劫粮失败`;
  } else if (s.id === 'liuyan') {
    const c = county(st, s.target);
    if (ok) { c.order = Math.max(0, c.order - 25); msg = `流言传开：${c.name}民心 −25`; } else msg = '流言未能传开';
  } else if (s.id === 'lijian') {
    const ch = char(st, s.target)!;
    if (ok) {
      ch.loyalty -= 25;
      msg = `离间${ch.name}成功，忠诚降至 ${Math.round(ch.loyalty)}`;
      if (ch.loyalty < R.defectBelow && rand(st) < 0.5) { defect(st, ch.id, f); msg += `，${ch.name}来投`; }
    } else msg = `离间${ch.name}失败`;
  } else if (s.id === 'zhaoxiang') {
    const c = county(st, s.target);
    if (ok) {
      const old = c.owner;
      for (const a of st.armies.filter((x) => x.loc === c.id && x.fac === old)) {
        const back = neighbors(c.id).find((n) => county(st, n).owner === old);
        if (back) moveArmy(st, a, back); else dropArmy(st, a);
      }
      take(st, c, f); c.siege = undefined; c.governor = undefined; c.queue = [];
      msg = `${c.name}易帜归附`;
    } else msg = `招降${county(st, s.target).name}失败`;
  } else if (s.id === 'jianmeng') {
    const n = netOn(st, f)!, who = facName(st, s.target);
    if (ok) { n.by = n.by.filter((x) => x !== s.target); if (n.head === s.target) n.head = n.by[0]; st.flags[`aloof_${s.target}_${f}`] = st.turn + 8; sway(st, f, s.target, -10); msg = `${who}退出包围网`; }
    else { for (const x of n.by) sway(st, f, x, 4); msg = `离间${who}失败，使者之言传于各方`; }
  }
  if (f === st.player || st.facs[f]) log(st, `${F.name}·${d.name}：${msg}`);
  return msg;
}


/** 劫粮道：敌方最大一支军团身后最近的本方郡县 */
function raidTarget(st: GameState, f: FacId): County | undefined {
  const big = st.armies.filter((a) => a.fac === f).sort((a, b) => size(b) - size(a))[0];
  if (!big) return countiesOf(st, f).find((c) => c.id === st.facs[f]?.capital);
  const seen = new Set([big.loc]);
  let q = [big.loc];
  for (let h = 0; h < 6 && q.length; h++) {
    const own = q.map((id) => county(st, id)).filter((c) => c.owner === f);
    if (own.length) return own.sort((a, b) => b.pop - a.pop)[0];
    const nq: string[] = [];
    for (const x of q) for (const n of neighbors(x)) if (!seen.has(n)) { seen.add(n); nq.push(n); }
    q = nq;
  }
  return undefined;
}
