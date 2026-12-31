// 细作：派人入他国经营眼线。眼线一季季深下去，攒够了拿来办事：造作名目、煽动民变、伪造边报；不用也有好处（world/ring.ts）。
// 深了难免露出马脚：事泄则折去一截，主持的人可能被擒。防别家的细作，可派人在国中专司缉捕（F.guard）。
import { strange } from '../../data/tribes';
import { SPY } from '../core/rules';
import type { Character, County, FacId, Faction, GameState, Ledger, Ring } from '../core/types';
import { hz } from '../core/units';
import { allied, char, claimed, county, facName, hasTrait, idleOf, junSites, landOf, log, postOf, rand, rel, worth } from '../core/util';
import { tell, tellWorld } from '../world/evkit';
import { apart, borders, isTribe } from '../world/facts';
import { neighbors } from '../world/map';
import { mod } from '../world/mods';
import { GUEST } from '../world/ring';
import { realmy } from '../world/spheres';
import { seize } from '../world/staff';
import { heeds, sway } from '../world/wary';

// ———————— 派谁、派往哪里 ————————
const person = (st: GameState, id: string | undefined): Character | undefined => (id && id !== GUEST ? char(st, id) : undefined);
export const agentName = (st: GameState, id: string | undefined) => person(st, id)?.name ?? '门客';
const witOf = (st: GameState, id: string | undefined) => person(st, id)?.wit ?? SPY.guest;
/** 同时经营得过来几家 */
export const spyMost = (F: Faction) => SPY.most + (F.rank >= 2 ? 1 : 0);
export const spiesOut = (F: Faction) => Object.values(F.ring ?? {}).filter((r) => r.by).length;
/** 可派的人：赋闲在朝、谋略最好的几位 */
export const agents = (st: GameState, f: FacId, n = 4): Character[] => idleOf(st, f).filter((c) => c.id !== st.facs[f].heir).sort((a, b) => b.wit - a.wit).slice(0, n);

/** 根本派不得人的几家 */
export function whyNever(st: GameState, f: FacId, o: FacId): string | null {
  const T = st.facs[o];
  if (f === o || !T?.alive) return '无效目标';
  if (T.rebel) return '叛军聚散无常，无从经营';
  if (T.court) return '朝廷所在，不便遣人';
  if (T.overlord === f) return '对方为本方附庸';
  return apart(st, f, o) || (strange(f, o) && !borders(st, f, o)) ? '相距过远，无法往来' : null;
}
export function whySpy(st: GameState, f: FacId, o: FacId): string | null {
  const F = st.facs[f], never = whyNever(st, f, o);
  if (never) return never;
  if (F.ring?.[o]?.by) return '已有人在彼处经营';
  if (spiesOut(F) >= spyMost(F)) return `同时至多经营${hz(spyMost(F))}家`;
  return F.coin < SPY.coin ? '钱不足' : null;
}
/** 派人往 o 经营眼线；不给人选，就募门客去办 */
export function sendSpy(st: GameState, f: FacId, o: FacId, who?: string): boolean {
  if (whySpy(st, f, o)) return false;
  const F = st.facs[f], ch = who ? char(st, who) : undefined;
  if (who && (!ch || ch.fac !== f || postOf(st, who).kind !== 'none')) return false;
  F.coin -= SPY.coin;
  const r = ((F.ring ??= {})[o] ??= { n: 0, at: st.turn });
  r.by = ch?.id ?? GUEST;
  if (f === st.player) log(st, `${agentName(st, r.by)}前往${facName(st, o)}经营眼线`);
  return true;
}
/** 召回：眼线无人主持，慢慢散去 */
export function recallSpy(st: GameState, f: FacId, o: FacId) { const r = st.facs[f].ring?.[o]; if (r) r.by = undefined; }
/** 命人在国中专司缉捕；不给人选就是撤去 */
export function setGuard(st: GameState, f: FacId, who?: string): boolean {
  const F = st.facs[f], ch = who ? char(st, who) : undefined;
  if (who && (!ch || ch.fac !== f || postOf(st, who).kind !== 'none')) return false;
  F.guard = who;
  return true;
}

// ———————— 每季长几分，会不会露馅 ————————
/** 对方拿什么来防：军师，和专司缉捕的人 */
const wardWit = (st: GameState, o: FacId) => Math.max(char(st, st.facs[o]?.advisor)?.wit ?? 0, char(st, st.facs[o]?.guard)?.wit ?? 0);
/** 眼线每季长几分，从哪几样来。by 填上人选，就是换这个人去会怎样 */
export function ringRate(st: GameState, f: FacId, o: FacId, by = st.facs[f].ring?.[o]?.by): { v: number; parts: Ledger[] } {
  const r = st.facs[f].ring?.[o], parts: Ledger[] = [];
  const add = (label: string, v: number) => { if (Math.abs(v) >= 0.05) parts.push({ label, v }); };
  if (!by) { if (r) add('无人主持', -SPY.rot); return { v: r ? -SPY.rot : 0, parts }; }
  if ((r?.cold ?? 0) > st.turn) return { v: 0, parts };
  const T = st.facs[o], wit = witOf(st, by), adv = char(st, T.advisor);
  add('经营', SPY.grow);
  add(by === GUEST ? '门客之谋' : `${agentName(st, by)}之谋`, (wit - 10) * SPY.wit);
  if (hasTrait(person(st, by), '奇谋')) add('奇谋', SPY.trait);
  add('方略理念任务', mod(st, st.facs[f], 'scheme') * 10);
  if (adv) add(`对方军师${adv.name}`, -Math.max(0, adv.wit - 10) * SPY.foe);
  const sum = parts.reduce((s, x) => s + x.v, 0);
  if (T.guard && sum > 0) add('对方专司缉捕', -sum * SPY.guard);
  return { v: Math.max(1, parts.reduce((s, x) => s + x.v, 0)), parts };
}
/** 每季事泄的可能 */
export function riskOf(st: GameState, f: FacId, o: FacId): number {
  const r = st.facs[f].ring?.[o];
  if (!r?.by || r.n < SPY.from || (r.cold ?? 0) > st.turn) return 0;
  return Math.max(0.01, Math.min(0.3, SPY.risk + (st.facs[o].guard ? SPY.riskGuard : 0) + (wardWit(st, o) - witOf(st, r.by)) * SPY.riskWit));
}
/** 事泄 */
function blown(st: GameState, f: FacId, o: FacId, r: Ring) {
  const F = st.facs[f], T = st.facs[o], ch = person(st, r.by), was = Math.round(r.n), x = rel(st, f, o);
  r.n = Math.max(0, r.n - SPY.drop); r.cold = st.turn + 1 + SPY.cold;
  x.opinion = Math.max(-100, x.opinion - SPY.sour);
  const caught = !!ch && F.ruler !== ch.id && rand(st) < SPY.caught, lost = [`眼线 ${was} → ${Math.round(r.n)}`, `${T.name}对${F.name}好感 −${SPY.sour}`];
  if (caught) seize(st, ch, o);
  log(st, `${T.name}破获${F.name}细作${caught ? `，主持其事的${ch.name}被擒` : ''}`);
  if (!caught) return;
  tell(st, f, '细作事泄', `${T.name}有司破获本方在其境内经营的眼线，主持其事的${ch.name}被擒，羁押于${county(st, T.capital).name}。`, ch.name, [`${ch.name}被俘`, ...lost]);
  tell(st, o, '破获细作', `有司破获${F.name}在境内经营的眼线，主持其事的${ch.name}被擒，羁押于${county(st, T.capital).name}，听候发落。`, ch.name, [`俘获${ch.name}`, ...lost]);
}

// ———————— 造作名目 ————————
/** 造一桩名目要耗多少眼线：手里没过期的越多，越难取信 */
export const forgeCost = (st: GameState, f: FacId) => Math.round(SPY.claim * (1 + SPY.claimMore * Object.values(st.facs[f].forged ?? {}).filter((t) => t > st.turn).length));
export interface Forge { jun: string; name: string; L: County[]; v: number }
/** 能造作名目的郡：对方占着、与本方接壤、本方还没有名分的；值得的在前 */
export function forgeables(st: GameState, f: FacId, o: FacId): Forge[] {
  const m = new Map<string, County[]>();
  for (const c of landOf(st, o)) { const L = m.get(c.jun); if (L) L.push(c); else m.set(c.jun, [c]); }
  const out: Forge[] = [];
  for (const [jun, L] of m) {
    if (claimed(st, f, jun) || L.every((c) => c.core === f) || !L.some((c) => neighbors(c.id).some((n) => county(st, n).owner === f))) continue;
    out.push({ jun, name: L[0].junName, L, v: L.reduce((s, c) => s + worth(c), 0) });
  }
  return out.sort((a, b) => b.v - a.v);
}
export function whyForge(st: GameState, f: FacId, o: FacId): string | null {
  const n = st.facs[f].ring?.[o]?.n ?? 0, k = forgeCost(st, f);
  if (allied(st, f, o)) return '两家有盟约或主从之分';
  if (n < k) return `眼线须达 ${k}（现 ${Math.floor(n)}）`;
  return forgeables(st, f, o).length ? null : '无接壤之郡可宣称';
}
/** 造作图籍、谣谚，宣称某郡本为自家所有：十年之内据此宣战不耗大义 */
export function forge(st: GameState, f: FacId, o: FacId, jun: string): boolean {
  const x = whyForge(st, f, o) ? undefined : forgeables(st, f, o).find((y) => y.jun === jun);
  if (!x) return false;
  const F = st.facs[f], r = rel(st, f, o);
  F.ring![o].n -= forgeCost(st, f);
  (F.forged ??= {})[jun] = st.turn + SPY.claimFor;
  r.opinion = Math.max(-100, r.opinion - SPY.claimSour);
  log(st, `${F.name}宣称${x.name}为其所有`);
  if (o === st.player) tellWorld(st, `${F.name}宣称${x.name}`, `${F.name}刊布图籍，称${x.name}本为其所有。此后十年，${F.name}可据此向本方宣战而不损大义。`, char(st, F.ruler)?.name, [], false);
  return true;
}

// ———————— 煽动民变、伪造边报 ————————
/** 煽得动的城：治所以外，民心低、民变已酿着的在前 */
export const stirables = (st: GameState, o: FacId): County[] => (isTribe(o) && !realmy(o) ? [] : landOf(st, o).filter((c) => c.id !== st.facs[o].capital && !c.siege).sort((a, b) => (b.riot ?? 0) - b.order - (a.riot ?? 0) + a.order));
export function whyStir(st: GameState, f: FacId, o: FacId): string | null {
  const n = st.facs[f].ring?.[o]?.n ?? 0;
  if (allied(st, f, o)) return '两家有盟约或主从之分';
  if (n < SPY.stir) return `眼线须达 ${SPY.stir}（现 ${Math.floor(n)}）`;
  return stirables(st, o).length ? null : '无可煽动之城';
}
export function stir(st: GameState, f: FacId, id: string): boolean {
  const c = county(st, id), o = c.owner;
  if (whyStir(st, f, o) || !stirables(st, o).includes(c)) return false;
  st.facs[f].ring![o].n -= SPY.stir;
  c.riot = Math.min(100, (c.riot ?? 0) + SPY.riot);
  c.order = Math.max(0, c.order - SPY.order);
  if (f === st.player) log(st, `${c.name}民变 +${SPY.riot}，民心 −${SPY.order}`);
  else if (o === st.player) log(st, `${c.name}流言四起，民心 −${SPY.order}`);
  return true;
}
/** 信得过边报的四邻：与对方接壤、存得了戒心的，本方和本方的盟友不在其内 */
export const smeared = (st: GameState, f: FacId, o: FacId): FacId[] => Object.keys(st.facs).filter((x) => x !== o && !allied(st, x, f) && heeds(st, x, o) && borders(st, x, o));
export function whySmear(st: GameState, f: FacId, o: FacId): string | null {
  const n = st.facs[f].ring?.[o]?.n ?? 0, wait = (st.facs[o]?.framed ?? -99) + SPY.smearGap - st.turn;
  if (allied(st, f, o)) return '两家有盟约或主从之分';
  if (n < SPY.smear) return `眼线须达 ${SPY.smear}（现 ${Math.floor(n)}）`;
  if (wait > 0) return `近来边报已多，${hz(wait)}季后方可取信`;
  return smeared(st, f, o).length ? null : '四邻无可离间者';
}
/** 伪造边报：称对方将要用兵，四邻对它的戒心加深 */
export function smear(st: GameState, f: FacId, o: FacId): boolean {
  if (whySmear(st, f, o)) return false;
  const L = smeared(st, f, o);
  st.facs[f].ring![o].n -= SPY.smear;
  st.facs[o].framed = st.turn; // 同一家的边报，不论谁造的，隔两年才再有人信
  for (const x of L) sway(st, o, x, SPY.dread);
  if (f === st.player || o === st.player) log(st, `边报四传，称${facName(st, o)}将大举用兵，${L.map((x) => facName(st, x)).join('、')}戒心 +${SPY.dread}`);
  return true;
}

// ———————— 每季 ————————
const serving = (st: GameState, f: FacId, id: string) => { const c = char(st, id); return id === GUEST || (!!c && c.fac === f && c.status === 'active'); };
/** 每季：眼线消长，事泄，名目到期 */
export function spyTick(st: GameState) {
  for (const F of Object.values(st.facs)) {
    if (!F.alive) continue;
    if (F.guard && !serving(st, F.id, F.guard)) F.guard = undefined;
    for (const [o, r] of Object.entries(F.ring ?? {})) {
      const T = st.facs[o];
      if (!T?.alive || T.rebel || T.court || T.overlord === F.id) { delete F.ring![o]; continue; }
      if (r.by && !serving(st, F.id, r.by)) r.by = undefined;
      r.n = Math.max(0, Math.min(100, r.n + ringRate(st, F.id, o).v));
      if (!r.by && r.n < 1) { delete F.ring![o]; continue; }
      const p = riskOf(st, F.id, o);
      if (p && rand(st) < p) blown(st, F.id, o, r);
    }
    if (F.ring && !Object.keys(F.ring).length) F.ring = undefined;
    for (const [jun, till] of Object.entries(F.forged ?? {})) {
      const L = junSites(st, jun), over = till <= st.turn + 1;
      if (!over && !F.claims.includes(jun) && !L.every((c) => c.core === F.id)) continue;
      delete F.forged![jun];
      if (over && F.id === st.player && L.length) log(st, `宣称${L[0].junName}的名目已满十年，不再有效`);
    }
    if (F.forged && !Object.keys(F.forged).length) F.forged = undefined;
  }
}
