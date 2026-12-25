// 外国：遣使、通商、册封、来贡。使者真的在路上一站一站走，路远、风涛、敌境都会误事；
// 别家诸侯也会派人去，两家使者有时就在同一座王庭里撞见。
import { realmOf } from '../data/realms';
import { isFar, strange, TRIBE } from '../data/tribes';
import { tellWorld } from './evkit';
import { kill } from './life';
import { addBuff } from './mods';
import { roadTo, roadOpen } from './roads';
import type { Character, FacId, GameState, Trip } from './types';
import { allied, atWar, char, facName, isFree, log, lucky, rand, rel, tale } from './util';
import { borders, isTribe, martsOf, FAR_IDS, metList, fiefOf } from './facts';

export const FX = { coin: 40, perSeason: 15, prestige: 4, trips: 2, again: 6, fief: { coin: 80, prestige: 8, need: 30 } };
const like = (st: GameState, f: FacId, t: FacId, v: number) => { const r = rel(st, f, t); r.opinion = Math.max(-100, Math.min(100, r.opinion + v)); };

// —— 遣使 ——
export const met = (st: GameState, f: FacId, t: FacId) => rel(st, f, t).envoy !== undefined;
export const tripTo = (st: GameState, f: FacId, t: FacId) => st.facs[f].trips?.find((x) => x.to === t);
const road = (st: GameState, f: FacId, t: FacId) => roadTo(st, f, st.facs[f].capital, st.facs[t].capital);
/** 往返几季 */
export function tripSeasons(st: GameState, f: FacId, t: FacId): number {
  const r = road(st, f, t);
  return r ? Math.max(2, Math.min(8, Math.ceil(r.len / 560) + 1)) : 8;
}
export const tripCost = (st: GameState, f: FacId, t: FacId) => ({ coin: FX.coin + tripSeasons(st, f, t) * FX.perSeason, prestige: FX.prestige });
/** 平安回来的胜算与缘由 */
export function tripOdds(st: GameState, f: FacId, t: FacId, ch?: Character): { p: number; parts: { label: string; v: number }[] } {
  const r = road(st, f, t), n = tripSeasons(st, f, t);
  const parts: { label: string; v: number }[] = [{ label: '基础', v: 0.85 }];
  const add = (label: string, v: number) => { if (Math.abs(v) >= 0.005) parts.push({ label, v }); };
  add('道路遥远', -0.035 * (n - 2));
  add('海上风涛', -Math.min(0.15, (r?.sea ?? 0) * 0.04));
  add('途经敌境', -Math.min(0.5, (r?.foes.length ?? 0) * 0.14));
  if (ch) add('使者才辩', Math.max(-0.06, Math.min(0.15, (Math.max(ch.wit, ch.pol) - 11) * 0.025)));
  else add('译长位卑', -0.1);
  if (met(st, f, t)) add('旧路已熟', 0.08);
  return { p: Math.max(0.08, Math.min(0.95, parts.reduce((s, x) => s + x.v, 0))), parts };
}
/** 可派的人：赋闲在朝、口才政略最好的几位 */
export const envoys = (st: GameState, f: FacId, n = 3): Character[] =>
  st.chars.filter((c) => c.fac === f && c.status === 'active' && c.id !== st.facs[f].ruler && c.id !== st.facs[f].heir && isFree(st, c.id)).sort((a, b) => Math.max(b.wit, b.pol) - Math.max(a.wit, a.pol)).slice(0, n);
export function whyTrip(st: GameState, f: FacId, t: FacId): string | null {
  const F = st.facs[f], T = st.facs[t];
  if (!T?.alive) return '其国已亡';
  if (atWar(st, f, t)) return '正在交战';
  if (tripTo(st, f, t)) return '使者已在途中';
  if ((F.trips?.length ?? 0) >= FX.trips) return `同时至多派出${FX.trips}路使者`;
  if (!road(st, f, t)) return '无路可通';
  const at = rel(st, f, t).envoy;
  if (at !== undefined && st.turn - at < FX.again) return `使者新近归来，${FX.again - (st.turn - at)} 季后可再遣`;
  const k = tripCost(st, f, t);
  if (F.prestige < k.prestige) return '名望不足';
  if (F.coin < k.coin) return '钱不足';
  return null;
}
export function sendTrip(st: GameState, f: FacId, t: FacId, who?: string): Trip | null {
  if (whyTrip(st, f, t)) return null;
  const F = st.facs[f], ch = who ? char(st, who) : undefined, k = tripCost(st, f, t);
  if (who && (!ch || ch.fac !== f || !isFree(st, who))) return null;
  F.coin -= k.coin; F.prestige -= k.prestige;
  const trip: Trip = { to: t, ch: ch?.id, at: st.turn, until: st.turn + tripSeasons(st, f, t), path: road(st, f, t)!.path };
  (F.trips ??= []).push(trip);
  if (f === st.player) log(st, `${ch?.name ?? '译长'}奉命出使${facName(st, t)}`);
  return trip;
}
/** 使者此刻走到哪里：前半程去，后半程回 */
export function tripAt(st: GameState, x: Trip): { id: string; back: boolean; to?: string } {
  const k = Math.max(0, Math.min(1, (st.turn - x.at + 0.5) / Math.max(1, x.until - x.at)));
  const n = x.path.length - 1, u = k <= 0.5 ? k * 2 : 2 - k * 2;
  const i = Math.max(0, Math.min(n, Math.round(u * n)));
  return { id: x.path[i], back: k > 0.5 };
}
/** 通好：第一次到，名声远播 */
export function contact(st: GameState, f: FacId, t: FacId, who?: string, warm = 12) {
  const F = st.facs[f], r = rel(st, f, t), first = r.envoy === undefined, ch = who ? char(st, who) : undefined;
  r.envoy = st.turn;
  if (first && !r.opinion) r.opinion = TRIBE[t]?.temper ?? 0;
  like(st, f, t, warm + (ch ? Math.max(0, ch.pol - 10) : 0));
  if (first) {
    F.prestige += 4 + tripSeasons(st, f, t); F.legit = Math.min(100, F.legit + 1);
    if (f !== st.player) tellWorld(st, `使通${facName(st, t)}`, ch ? `${F.name}遣${ch.name}出使${facName(st, t)}，历${tripSeasons(st, f, t)}季而还，两国自此通使。` : `${F.name}的使者抵达${facName(st, t)}，两国自此通使。`, facName(st, t), [], false);
  }
  if (ch) { ch.loyalty = Math.min(100, ch.loyalty + 5); tale(st, ch, `奉使${facName(st, t)}而还`); }
}

// —— 互市：要通了使，路上又没有敌境 ——
/** 与这个外国说得上话、货物也运得到 */
export const reach = (st: GameState, f: FacId, t: FacId) => borders(st, f, t) || (met(st, f, t) && roadOpen(st, f, t));

// —— 册封 ——
/** 王号：奉汉天子的封“亲汉”，自己称了帝的用自家国号 */
export function fiefTitle(st: GameState, f: FacId, t: FacId): string {
  const F = st.facs[f], w = realmOf(t).wang ?? '';
  return F.rank >= 3 && F.title ? `亲${F.title}${w}` : `亲汉${w}`;
}
export function whyFief(st: GameState, f: FacId, t: FacId): string | null {
  const F = st.facs[f], r = rel(st, f, t), old = fiefOf(st, t);
  if (!realmOf(t).wang) return '其国自视甚高，不受册封';
  if (old === f) return '已受本方册封';
  if (r.envoy === undefined) return '尚未通使';
  if (r.war) return '正在交战';
  if (st.flags.emperor !== f && F.rank < 3) return '须奉天子或已称帝';
  if (r.opinion < FX.fief.need) return `好感须达 ${FX.fief.need}（现 ${Math.round(r.opinion)}）`;
  if (old && r.opinion < rel(st, old, t).opinion + 10) return `已受${facName(st, old)}册封，好感更高时方肯改受`;
  if (F.prestige < FX.fief.prestige) return '名望不足';
  if (F.coin < FX.fief.coin) return '钱不足';
  return null;
}
export function enfeoff(st: GameState, f: FacId, t: FacId, free = false) {
  if (!free && whyFief(st, f, t)) return;
  const F = st.facs[f], old = fiefOf(st, t);
  if (!free) { F.coin -= FX.fief.coin; F.prestige -= FX.fief.prestige; }
  if (old && old !== f) like(st, old, t, -15);
  st.flags[`feng_${t}`] = f;
  like(st, f, t, 12);
  F.legit = Math.min(100, F.legit + 3);
  log(st, `${F.name}册封${char(st, st.facs[t].ruler)?.name ?? TRIBE[t].chief}为${fiefTitle(st, f, t)}`);
}

// —— 每季 ——
const flagAdd = (st: GameState, k: string, v: string) => { st.flags[k] = [...String(st.flags[k] ?? '').split(';').filter(Boolean), v].join(';'); };
/** 取出一件待办（事件用） */
export function flagTake(st: GameState, k: string): string[] | null {
  const xs = String(st.flags[k] ?? '').split(';').filter(Boolean);
  if (!xs.length) return null;
  st.flags[k] = xs.slice(1).join(';');
  return xs[0].split('|');
}
export const flagHas = (st: GameState, k: string) => !!String(st.flags[k] ?? '');

export function foreignTick(st: GameState, aiAll = false) {
  const P = aiAll ? '' : st.player;
  for (const F of Object.values(st.facs)) {
    if (!F.trips?.length) continue;
    if (!F.alive) { F.trips = undefined; continue; }
    const f = F.id;
    for (const x of [...F.trips]) {
      const drop = () => { F.trips = F.trips!.filter((y) => y !== x); };
      const ch = x.ch ? char(st, x.ch) : undefined;
      if (!st.facs[x.to]?.alive || atWar(st, f, x.to) || (x.ch && (!ch || ch.fac !== f || ch.status !== 'active'))) { drop(); if (f === P) log(st, `出使${facName(st, x.to)}的使团中途折返`); continue; }
      // 到了王庭：若敌家的使者也在，先有一番较量（玩家的在事件里处置）
      const mid = x.at + Math.floor((x.until - x.at) / 2);
      if (f === P && !x.met && st.turn >= mid) {
        x.met = true;
        const foe = isTribe(f) ? undefined : Object.keys(st.facs).filter((o) => o !== f && !isTribe(o) && st.facs[o].alive && !allied(st, f, o) && rel(st, o, x.to).envoy !== undefined && (atWar(st, f, o) || rel(st, f, o).opinion < 20)).sort((a, b) => rel(st, b, x.to).opinion - rel(st, a, x.to).opinion)[0];
        if (foe && st.turn >= Number(st.flags.fx_hx_next ?? 0) && rand(st) < 0.6) { flagAdd(st, 'fx_hx', `${x.to}|${foe}`); st.flags.fx_hx_next = st.turn + 10; }
      }
      if (st.turn < x.until) continue;
      const p = Math.max(0.05, Math.min(0.97, tripOdds(st, f, x.to, ch).p + (x.b ?? 0)));
      if (lucky(st, p)) {
        const first = rel(st, f, x.to).envoy === undefined;
        drop();
        contact(st, f, x.to, x.ch);
        if (f === P) { flagAdd(st, 'fx_gui', `${x.to}|${x.ch ?? ''}|${first ? 1 : 0}`); log(st, `出使${facName(st, x.to)}的使者已归来`); }
        else if (!first) like(st, f, x.to, 4);
        continue;
      }
      const u = rand(st), sea = (road(st, f, x.to)?.sea ?? 0) > 0, who = ch?.name ?? '译长';
      if (u < 0.3) { x.until += 2; x.b = (x.b ?? 0) + 0.12; if (f === P) log(st, `${who}出使${facName(st, x.to)}，道路阻绝，逾期未归`); continue; }
      drop();
      if (u > 0.85 && ch) { kill(st, ch, sea ? '溺于风涛' : '殁于绝域', f !== P, undefined); if (f === P) tellWorld(st, '使者不返', `${who}出使${facName(st, x.to)}，${sea ? '海船遇风沉没，使者遇难。' : '途中染病，卒于道。'}随从数人辗转归国，携回其节杖。`, who, [], true); continue; }
      if (f === P) {
        log(st, `${who}出使${facName(st, x.to)}，道路不通，中途折返`);
        if (sea && !st.fired.includes('fx_danzhou') && rand(st) < 0.5) st.flags.fx_dan = x.ch ?? 'y';
      }
    }
    if (!F.trips?.length) F.trips = undefined;
  }
  // 互市的好处、来贡
  const spring = (st.turn - 1) % 4 === 0;
  for (const F of Object.values(st.facs)) {
    if (!F.alive || (isTribe(F.id) && !isFar(F.id))) continue;
    for (const t of martsOf(st, F.id)) if (strange(F.id, t)) addBuff(st, F, 'fxm_' + t, realmOf(t).boon.label, realmOf(t).boon.mods, 2);
    if (!spring) continue;
    const from: string[] = [];
    let coin = 0, pres = 0;
    for (const t of metList(st, F.id)) {
      const r = rel(st, F.id, t), fief = fiefOf(st, t) === F.id;
      if (r.war || !(fief ? r.opinion >= 0 : r.opinion >= 45) || !roadOpen(st, F.id, t)) continue;
      from.push(facName(st, t));
      coin += realmOf(t).tribute * (fief ? 1 : 0.5); pres += fief ? 2 : 1;
      if (fief) F.legit = Math.min(100, F.legit + 0.5);
    }
    if (!from.length) continue;
    F.coin += coin; F.prestige += pres;
    if (F.id === P) log(st, `${from.join('、')}遣使来贡`);
  }
}

/** 电脑诸侯：钱多名重，就往路近而稳的外国派人 */
export function aiForeign(st: GameState, f: FacId) {
  const F = st.facs[f];
  if (isTribe(f) || F.court || F.rebel || F.guest || F.minor) return;
  if (F.coin > 300 && F.prestige > 30 && !F.trips?.length && rand(st) < 0.05) {
    const ts = FAR_IDS.filter((t) => !whyTrip(st, f, t) && !met(st, f, t)).map((t) => ({ t, p: tripOdds(st, f, t, envoys(st, f, 1)[0]).p })).filter((x) => x.p >= 0.62).sort((a, b) => b.p - a.p).slice(0, 3);
    if (ts.length) sendTrip(st, f, ts[Math.floor(rand(st) * ts.length)].t, envoys(st, f, 1)[0]?.id);
  }
  if ((st.flags.emperor === f || F.rank >= 3) && F.coin > 260 && rand(st) < 0.1) {
    const t = metList(st, f).find((x) => !whyFief(st, f, x));
    if (t) enfeoff(st, f, t);
  }
}
/** 是不是可以打交道的外国（界面用） */
export const isRealm = (t: FacId) => isFar(t);
