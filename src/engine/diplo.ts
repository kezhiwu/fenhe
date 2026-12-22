// 外交（宣战、议和、结盟、赠礼）、人物（忠诚、职务）、计策
import { isFar } from '../data/tribes';
import { hasBuff, mod } from './mods';
import { estateOf } from './estates';
import { EST, TIER_NAME, tierOf } from './estdata';
import { hegemon } from './econ';
import { neighbors } from './map';
import { PEACE as P, RULES as R } from './rules';
import type { County, FacId, GameState, SchemeId } from './types';
import { rivalPenalty } from './court';
import { isTribe, raidedLately, restingOpinion } from './tribe';
import { allied, alliesOf, armiesOf, atWar, char, countiesOf, county, enemiesOf, facName, hasTrait, log, rand, rel, scoreOf, size, turnOf } from './util';

export function borders(st: GameState, a: FacId, b: FacId): boolean {
  return countiesOf(st, a).some((c) => neighbors(c.id).some((n) => county(st, n).owner === b));
}
/** 山川悬隔：和远方外国既不接壤、又没有通过使者，什么都谈不上 */
export const apart = (st: GameState, a: FacId, b: FacId): boolean => (isFar(a) || isFar(b)) && st.rels[[a, b].sort().join('|')]?.envoy === undefined && !borders(st, a, b);
export const APART = '山川悬隔，未通使命';
export function power(st: GameState, f: FacId): number {
  return armiesOf(st, f).reduce((s, a) => s + size(a) * (0.5 + a.morale / 200), 0) + countiesOf(st, f).length * 0.8;
}

/** 宣战理由：有就不耗大义 */
export function casusBelli(st: GameState, a: FacId, b: FacId): string | null {
  if (st.facs[a]?.revenge === b) return '复仇';
  if (countiesOf(st, b).some((c) => c.core === a)) return '收复故地';
  if (alliesOf(st, a).some((x) => atWar(st, x, b))) return '援助盟友';
  const claims = st.facs[a]?.claims ?? [];
  if (claims.length && countiesOf(st, b).some((c) => claims.includes(c.jun))) return '宣称其地';
  if (st.flags.emperor === a || hasBuff(st, st.facs[a], 'fengtianzi')) return '奉天子以讨不臣';
  if (st.facs[b]?.rank === 3 && st.flags.emperor && st.flags.emperor !== 'gone' && st.flags.emperor !== b) return '讨伐僭逆';
  if (isTribe(b) && raidedLately(st, b, a)) return '惩其犯边';
  if ((st.facs[b]?.legit ?? 50) < 25 && !isTribe(b)) return '讨伐逆贼';
  return null;
}
export function canDeclare(st: GameState, a: FacId, b: FacId): string | null {
  if (a === b || !st.facs[b]?.alive) return '无效目标';
  const r = rel(st, a, b);
  if (r.war) return '已在交战';
  if ((isFar(a) || isFar(b)) && !borders(st, a, b)) return '相隔太远，兵马到不了';
  if (st.facs[a].overlord) return `你依附于${facName(st, st.facs[a].overlord!)}，不能自行宣战（可在决议里自立）`;
  if (st.facs[b].overlord === a) return '是你的附庸';
  if (st.facs[b].overlord && st.facs[b].overlord === st.facs[a].overlord) return '同为一家的附庸';
  if (r.ally) return '是盟友，先解除同盟';
  if (r.truce > 0) return `停战协议还剩 ${r.truce} 季`;
  if (r.hostage && r.hostage.by === b && r.hostage.until > st.turn) return `${char(st, r.hostage.ch)?.name ?? '质子'}在${facName(st, b)}为质，不能宣战`;
  if (!casusBelli(st, a, b) && st.facs[a].legit < R.declareLegitCost) return '大义不足，无法师出无名';
  return null;
}
export function declareWar(st: GameState, a: FacId, b: FacId) {
  if (canDeclare(st, a, b)) return;
  const cb = casusBelli(st, a, b);
  if (!cb) st.facs[a].legit -= R.declareLegitCost;
  const r = rel(st, a, b);
  if (r.kin) { r.kin = false; st.facs[a].legit = Math.max(0, st.facs[a].legit - 10); log(st, `${facName(st, a)}背弃姻亲，大义 −10`); }
  if (r.hostage && r.hostage.by === a) { st.facs[a].legit = Math.max(0, st.facs[a].legit - 10); log(st, `${facName(st, a)}扣质兴兵，失信于天下，大义 −10`); r.hostage = undefined; }
  r.war = true; r.score = 0; r.since = st.turn; r.opinion = Math.min(r.opinion, -40);
  log(st, `${facName(st, a)}向${facName(st, b)}宣战${cb ? `（${cb}）` : '（师出无名，大义 −' + R.declareLegitCost + '）'}`);
  // 守方的盟友、宗主和附庸参战
  const B = st.facs[b];
  const joiners = new Set([...alliesOf(st, b), ...Object.values(st.facs).filter((o) => o.alive && o.overlord === b).map((o) => o.id)]);
  if (B.overlord && st.facs[B.overlord]?.alive) joiners.add(B.overlord);
  for (const x of joiners) {
    if (x === a || allied(st, x, a)) continue;
    const rx = rel(st, x, a);
    if (!rx.war && rx.truce <= 0) { rx.war = true; rx.score = 0; rx.since = st.turn; rx.opinion = Math.min(rx.opinion, -30); log(st, `${facName(st, x)}应盟约，对${facName(st, a)}参战`); }
  }
}
const courtSide = (st: GameState, f: FacId) => !!st.facs[f]?.court || !!(st.facs[f]?.overlord && st.facs[st.facs[f].overlord!]?.court);
/** 罢兵意愿：正数是还肯让出多少（按战争分计），负数是要对方让出多少才肯停 */
export function peaceWill(st: GameState, ai: FacId, other: FacId): number {
  if ((st.facs[ai]?.rebel && courtSide(st, other)) || (st.facs[other]?.rebel && courtSide(st, ai))) return -999;
  const sc = scoreOf(st, ai, other);
  const F = st.facs[ai];
  const pr = power(st, ai) / Math.max(1, power(st, other));
  let v = -sc * 1.2 + F.exhaustion * 0.6 + (pr < 0.6 ? 20 : pr > 1.6 ? -25 : 0) + (st.turn - (rel(st, ai, other).since ?? 0)) * 0.6 - 10;
  if (ai === 'yuan' && other === 'cao' && st.turn < turnOf(200, 7)) v -= 30; // 官渡相持前不会言和
  if (ai === 'cao' && other === 'yuan' && st.turn < turnOf(200, 7)) v -= 30;
  return v;
}
export function peaceAcceptance(st: GameState, ai: FacId, other: FacId): { ok: boolean; why: string } {
  const v = peaceWill(st, ai, other);
  if (v <= -999) return { ok: false, why: '朝廷与叛逆势不两立' };
  const sc = scoreOf(st, ai, other);
  return { ok: v > 0, why: v > 0 ? '愿意罢兵' : sc > 10 ? '自认占优，不肯罢兵' : '还想再打' };
}
export function makePeace(st: GameState, a: FacId, b: FacId) {
  const r = rel(st, a, b);
  if (!r.war) return;
  r.war = false; r.truce = R.truceTurns; r.score = 0;
  for (const ar of st.armies) {
    if ((ar.fac === a || ar.fac === b) && ar.order.k === 'attack') ar.order = { k: 'hold' };
  }
  for (const c of st.counties) if (c.siege && ((c.siege.by === a && c.owner === b) || (c.siege.by === b && c.owner === a))) c.siege = undefined;
  // 驻在对方境内的军队撤回
  for (const ar of st.armies) {
    const c = county(st, ar.loc);
    if ((ar.fac === a && c.owner === b) || (ar.fac === b && c.owner === a)) {
      const home = countiesOf(st, ar.fac).sort((x, y) => dist(st, x.id, ar.loc) - dist(st, y.id, ar.loc))[0];
      if (home) ar.loc = home.id;
    }
  }
  log(st, `${facName(st, a)}与${facName(st, b)}议和`);
}
function dist(st: GameState, a: string, b: string) {
  const A = county(st, a), B = county(st, b);
  return Math.hypot(A.lon - B.lon, A.lat - B.lat);
}
export function allyAcceptance(st: GameState, ai: FacId, other: FacId): { ok: boolean; why: string } {
  const r = rel(st, ai, other);
  if (r.war) return { ok: false, why: '正在交战' };
  if ((isFar(ai) || isFar(other)) && !borders(st, ai, other)) return { ok: false, why: '相隔太远，彼此救应不及' };
  if (st.facs[ai].overlord || st.facs[other].overlord) return { ok: false, why: '附庸不能另行结盟' };
  const common = enemiesOf(st, ai).some((e) => atWar(st, other, e));
  const h = hegemon(st);
  const fear = !!h && h !== ai && h !== other && borders(st, ai, h) && borders(st, other, h);
  // 威胁：对方扩张太快不敢结好；双方都挨着一个扩张很快的邻居，则同仇敌忾
  const thr = (st.facs[other].threat ?? 0) * P.allyThreat;
  const dread = Object.values(st.facs).some((x) => x.alive && x.id !== ai && x.id !== other && (x.threat ?? 0) >= P.fearThreat && borders(st, ai, x.id) && borders(st, other, x.id));
  const v = r.opinion + (common ? 25 : 0) + (fear || dread ? 20 : 0) + (r.kin ? 20 : 0) - (st.facs[other].legit < 30 ? 15 : 0) + mod(st, st.facs[other], 'opinion') - thr;
  return { ok: v >= R.allyOpinion, why: v >= R.allyOpinion ? '愿结盟好' : `好感不够（需 ${R.allyOpinion}，现 ${Math.round(v)}）` };
}
export function makeAlliance(st: GameState, a: FacId, b: FacId) {
  const r = rel(st, a, b);
  r.ally = true; r.opinion = Math.max(r.opinion, 50);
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
  return true;
}
/** 请盟友出兵：让盟友对自己的敌人参战 */
export function callToArms(st: GameState, a: FacId, ally: FacId, enemy: FacId): { ok: boolean; why: string } {
  if (!allied(st, a, ally) || !atWar(st, a, enemy) || atWar(st, ally, enemy)) return { ok: false, why: '条件不符' };
  const r = rel(st, ally, enemy);
  if (r.ally) return { ok: false, why: '对方与敌人有盟约' };
  const ra = rel(st, a, ally);
  const v = ra.opinion + (st.facs[a].prestige - st.facs[ally].prestige) * 0.3 - (r.truce > 0 ? 50 : 0);
  if (v < 45) return { ok: false, why: `盟友不愿出兵（意愿 ${Math.round(v)}，需 45）` };
  r.war = true; r.score = 0; r.since = st.turn; r.opinion = Math.min(r.opinion, -30);
  ra.opinion -= 10;
  log(st, `${facName(st, ally)}应${facName(st, a)}之请，对${facName(st, enemy)}出兵`);
  return { ok: true, why: '出兵' };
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
    // 素无往来的两家不必记账
    if (!r.war && !r.ally && !r.kin && !r.truce && !r.score && !r.hostage && r.mart === undefined && r.envoy === undefined && (r.opinion === 0 && !isTribe(a) && !isTribe(b) || (isFar(a) || isFar(b)) && !borders(st, a, b))) { delete st.rels[k]; continue; }
    const fa = foes.get(a), fb = foes.get(b);
    const shared = !!fa && !!fb && [...fa].some((e) => fb.has(e));
    const target = (r.ally ? 60 : r.war ? -60 : Math.max(shared ? 25 : -100, restingOpinion(st, a, b, r))) + (r.kin && !r.war ? 20 : 0);
    r.opinion += Math.sign(target - r.opinion) * Math.min(Math.abs(target - r.opinion), 2);
  }
}

// —— 人物 ——
export function loyaltyTarget(st: GameState, id: string): { v: number; parts: { label: string; v: number }[] } {
  const ch = char(st, id)!;
  const F = st.facs[ch.fac];
  const parts = [{ label: '基础', v: 50 }, { label: '个人倾向', v: ch.loyMod }];
  if (F) {
    parts.push({ label: '主公大义', v: Math.round((F.legit - 50) / 2) });
    const lm = Math.round(mod(st, F, 'loyalty'));
    if (lm) parts.push({ label: '方略理念任务', v: lm });
    if (F.exhaustion > 30) parts.push({ label: '厌战', v: -Math.round((F.exhaustion - 30) / 3) });
  }
  if (ch.titled) parts.push({ label: '已加官', v: 15 });
  if (F && ch.sworn && ch.sworn === F.ruler) parts.push({ label: '结义', v: 40 });
  if (F && ch.adopted && ch.adopted === F.ruler) parts.push({ label: '义子', v: 20 });
  if (F && ch.inlaw && ch.inlaw === F.ruler) parts.push({ label: '姻亲', v: 15 });
  if (F && ch.regent && ch.regent === F.ruler) parts.push({ label: '受托孤之重', v: 30 });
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
  const post = st.armies.some((a) => a.gen === id) || st.counties.some((c) => c.governor === id);
  if (post) parts.push({ label: '身居要职', v: 5 });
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
export function charsTick(st: GameState) {
  for (const ch of st.chars) {
    if (ch.status !== 'active' || ch.fac === 'none') continue;
    const F = st.facs[ch.fac];
    if (!F || F.ruler === ch.id) { ch.loyalty = 100; continue; }
    const t = loyaltyTarget(st, ch.id).v;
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
  return true;
}
export function title(st: GameState, id: string): boolean {
  const ch = char(st, id)!;
  const F = st.facs[ch.fac];
  if (!F || ch.titled || F.prestige < R.titlePrestige) return false;
  F.prestige -= R.titlePrestige;
  ch.titled = true;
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
  ch.fac = f; ch.status = 'active'; ch.loyalty = 60;
  log(st, `${ch.name}应${F.name}征辟`);
  return true;
}
export function setGovernor(st: GameState, cid: string, id: string | undefined) {
  const c = county(st, cid);
  if (id) {
    for (const x of st.counties) if (x.governor === id) x.governor = undefined;
    for (const a of st.armies) if (a.gen === id) a.gen = undefined;
    const F = st.facs[c.owner];
    if (F?.advisor === id) F.advisor = undefined;
    if (F?.steward === id) F.steward = undefined;
  }
  c.governor = id;
}
export function setGeneral(st: GameState, armyId: string, id: string | undefined) {
  const a = st.armies.find((x) => x.id === armyId);
  if (!a) return;
  if (id) {
    for (const x of st.armies) if (x.gen === id) x.gen = undefined;
    for (const x of st.counties) if (x.governor === id) x.governor = undefined;
    const F = st.facs[a.fac];
    if (F?.advisor === id) F.advisor = undefined;
    if (F?.steward === id) F.steward = undefined;
  }
  a.gen = id;
}
export function setAdvisor(st: GameState, f: FacId, slot: 'advisor' | 'steward', id: string | undefined) {
  const F = st.facs[f];
  if (id) {
    for (const x of st.armies) if (x.gen === id) x.gen = undefined;
    for (const x of st.counties) if (x.governor === id) x.governor = undefined;
    if (F.advisor === id) F.advisor = undefined;
    if (F.steward === id) F.steward = undefined;
  }
  F[slot] = id;
}

// —— 计策（参考十字军之王的谋划）——
export const SCHEMES: Record<SchemeId, { name: string; cost: { coin?: number; prestige?: number }; base: number; target: 'fac' | 'char' | 'county'; desc: string }> = {
  jieliang: { name: '劫粮', cost: { coin: 40 }, base: 0.35, target: 'fac', desc: '烧掉交战敌国三成存粮，并截断其大军身后的粮道两季' },
  liuyan: { name: '流言', cost: { coin: 20 }, base: 0.5, target: 'county', desc: '敌郡民心 −25' },
  lijian: { name: '离间', cost: { coin: 30 }, base: 0.45, target: 'char', desc: '敌方人物忠诚 −25，低于 20 可能来投' },
  zhaoxiang: { name: '招降', cost: { prestige: 15 }, base: 0.3, target: 'county', desc: '民心低于 30 的敌郡易帜归附（守军撤走）' },
};
export function schemeChance(st: GameState, f: FacId, id: SchemeId, target: string): number {
  const F = st.facs[f];
  const adv = char(st, F.advisor) ?? char(st, F.ruler);
  let p = SCHEMES[id].base + ((adv?.wit ?? 10) - 10) * 0.03 + (hasTrait(adv, '奇谋') ? 0.1 : 0) + mod(st, F, 'scheme');
  if (id === 'lijian') { const ch = char(st, target); if (ch) p += (60 - ch.loyalty) * 0.005; }
  if (id === 'zhaoxiang') { const c = county(st, target); p += (30 - c.order) * 0.01; }
  return Math.max(0.05, Math.min(0.9, p));
}
export function schemeValid(st: GameState, f: FacId, id: SchemeId, target: string): string | null {
  const F = st.facs[f];
  const k = SCHEMES[id].cost;
  const at = id === 'lijian' ? char(st, target)?.fac : id === 'jieliang' ? target : county(st, target)?.owner;
  if (at && isFar(at) && !borders(st, f, at)) return '相隔太远，施展不得';
  if ((k.coin ?? 0) > F.coin) return '钱不够';
  if ((k.prestige ?? 0) > F.prestige) return '名望不够';
  if (id === 'jieliang' && !atWar(st, f, target)) return '只能对交战的敌国';
  if (id === 'lijian') {
    const ch = char(st, target);
    if (!ch || ch.fac === f || ch.status !== 'active' || st.facs[ch.fac]?.ruler === ch.id) return '目标无效';
    if (hasTrait(ch, '忠义') || (ch.sworn && ch.sworn === st.facs[ch.fac]?.ruler)) return '忠义之士，无从离间';
  }
  if (id === 'liuyan' || id === 'zhaoxiang') {
    const c = county(st, target);
    if (!c || c.owner === f || c.owner === 'none') return '目标无效';
    if (id === 'zhaoxiang') {
      if (!atWar(st, f, c.owner)) return '只能招降交战敌国的郡';
      if (c.order >= 30) return '该郡民心不低于 30';
      if (!neighbors(c.id).some((n) => county(st, n).owner === f)) return '需与本方接壤';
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
  const ok = rand(st) < schemeChance(st, f, s.id, s.target);
  let msg = '';
  if (s.id === 'jieliang') {
    const T = st.facs[s.target];
    if (ok) {
      const lost = Math.round(T.grain * 0.3); T.grain -= lost; msg = `劫粮得手：${T.name}损失粮 ${lost}`;
      const cut = raidTarget(st, s.target);
      if (cut) { cut.raided = st.turn + 2; msg += `，${cut.name}粮道断绝两季`; }
    }
    else msg = `劫粮失败`;
  } else if (s.id === 'liuyan') {
    const c = county(st, s.target);
    if (ok) { c.order = Math.max(0, c.order - 25); msg = `流言四起：${c.name}民心 −25`; } else msg = '流言没有传开';
  } else if (s.id === 'lijian') {
    const ch = char(st, s.target)!;
    if (ok) {
      ch.loyalty -= 25;
      msg = `离间${ch.name}得手，忠诚降到 ${Math.round(ch.loyalty)}`;
      if (ch.loyalty < R.defectBelow && rand(st) < 0.5) { defect(st, ch.id, f); msg += `，${ch.name}来投`; }
    } else msg = `离间${ch.name}失败`;
  } else if (s.id === 'zhaoxiang') {
    const c = county(st, s.target);
    if (ok) {
      const old = c.owner;
      for (const a of st.armies.filter((x) => x.loc === c.id && x.fac === old)) {
        const back = neighbors(c.id).find((n) => county(st, n).owner === old);
        if (back) a.loc = back; else st.armies = st.armies.filter((x) => x !== a);
      }
      c.owner = f; c.captured = st.turn; c.siege = undefined; c.governor = undefined; c.queue = [];
      msg = `${c.name}易帜归附`;
    } else msg = `招降${county(st, s.target).name}失败`;
  }
  if (f === st.player || st.facs[f]) log(st, `${F.name}·${d.name}：${msg}`);
  return msg;
}

/** 人物投奔另一方。若他是主将，带走军团（移到新主的最近郡） */
export function defect(st: GameState, id: string, to: FacId) {
  const ch = char(st, id);
  if (!ch) return;
  const from = ch.fac;
  ch.fac = to; ch.loyalty = 55; ch.titled = false;
  for (const c of st.counties) if (c.governor === id) c.governor = undefined;
  const F = st.facs[from];
  if (F?.advisor === id) F.advisor = undefined;
  if (F?.steward === id) F.steward = undefined;
  const a = st.armies.find((x) => x.gen === id);
  if (a) {
    a.fac = to; a.order = { k: 'hold' };
    const loc = county(st, a.loc);
    if (loc.owner !== to) {
      const own = countiesOf(st, to).sort((x, y) => Math.hypot(x.lon - loc.lon, x.lat - loc.lat) - Math.hypot(y.lon - loc.lon, y.lat - loc.lat))[0];
      if (own) a.loc = own.id; else st.armies = st.armies.filter((x) => x !== a);
    }
  }
  log(st, `${ch.name}离开${facName(st, from)}，投奔${facName(st, to)}${a ? `，带走 ${Math.round(size(a))} 营` : ''}`);
}

/** 劫粮道：敌方最大一支军团身后最近的本方郡县 */
export function raidTarget(st: GameState, f: FacId): County | undefined {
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
