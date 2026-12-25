// 客军：无城或只剩一城的人，可以投奔一家诸侯，借他边上一座小城屯驻，替他办差；
// 攒够名望与兵马，再决定体面告辞、据城自立，还是反客为主。电脑里无处容身的势力也照此行事。
import { setOwner } from './land';
import { strange } from '../data/tribes';
import { tell } from './evkit';
import { transfer } from './factions';
import { neighbors } from './map';
import type { County, FacId, GameState } from './types';
import { ageOf, armiesOf, atWar, char, countiesOf, county, enemiesOf, facName, log, rand, rel, size, wandering } from './util';

export const GUEST = { minHost: 4, need: 10, trust0: 30, standLegit: 8, usurpLegit: 15, usurpTrust: 45, usurpWait: 6, maxJun: 3 };
const batt = (st: GameState, f: FacId) => armiesOf(st, f).reduce((s, a) => s + size(a), 0);

/** 这家肯不肯收留：好感、名望、他正缺人手都管用；你兵马太盛他反而不放心 */
export function hostWill(st: GameState, host: FacId, me: FacId): { ok: boolean; v: number; why: string } {
  const H = st.facs[host], F = st.facs[me];
  const no = (why: string) => ({ ok: false, v: -99, why });
  if (!H?.alive || !F?.alive || host === me) return no('无效');
  if (F.overlord && st.facs[F.overlord]?.court) return no('身为朝廷命官，不能投奔诸侯');
  if (F.overlord) return no('已依附他人');
  if (countiesOf(st, me).length > 1) return no('仍据有城池，无须投奔');
  if (strange(host, me)) return no('外国不可投奔');
  if (H.court || H.rebel) return no('该势力不可投奔');
  if (H.overlord) return no('对方亦依附他人');
  if (countiesOf(st, host).length < GUEST.minHost) return no('对方疆域过小，无力收留');
  if (atWar(st, host, me)) return no('双方正在交战');
  const mine = batt(st, me), his = batt(st, host);
  const v = rel(st, host, me).opinion + Math.min(20, F.prestige * 0.25) + (enemiesOf(st, host).length ? 15 : 0) - (mine > his * 0.6 ? 25 : 0) + 5;
  return { ok: v >= GUEST.need, v, why: v >= GUEST.need ? (enemiesOf(st, host).length ? '对方人才不足，愿意收留' : '对方久闻其名，愿意收留') : `交情不足（需 ${GUEST.need}，现 ${Math.round(v)}）` };
}

/** 主人会借哪座城：边上的、小的、不是治所的 */
export function lendable(st: GameState, host: FacId, me: FacId): County | undefined {
  const cs = countiesOf(st, host);
  if (cs.length < GUEST.minHost) return undefined;
  const v = (c: County) => {
    const nb = neighbors(c.id).map((n) => county(st, n).owner);
    return (nb.some((o) => atWar(st, host, o)) ? 6 : nb.some((o) => o !== host) ? 3 : 0) - (c.kind === 'seat' ? 3 : 0) - c.pop * 0.5 + (c.kind === 'xian' ? 1.5 : 0) + (c.siege ? -9 : 0) + (c.governor ? -1 : 0);
  };
  void me;
  return cs.filter((c) => c.id !== st.facs[host].capital && c.kind !== 'tribe').sort((a, b) => v(b) - v(a))[0];
}

/** 投奔：认他为主人，借一城屯驻 */
export function joinHost(st: GameState, me: FacId, host: FacId, lend = true) {
  const F = st.facs[me], H = st.facs[host];
  if (!F?.alive || !H?.alive) return;
  const landless = !countiesOf(st, me).length;
  const site = lend && landless ? lendable(st, host, me) : undefined;
  F.overlord = host; F.vassalSince = st.turn; F.adrift = undefined;
  const r = rel(st, me, host);
  r.war = false; r.ally = false; r.score = 0; r.opinion = Math.max(r.opinion, 20);
  F.guest = { host, since: st.turn, site: site?.id, trust: GUEST.trust0, done: 0, next: st.turn + 2 };
  if (site) {
    transfer(st, site.id, me);
    site.core = host; // 借来的地，原主记着
    F.capital = site.id;
  }
  // 各军到落脚处会合
  const at = site?.id ?? (landless ? H.capital : undefined);
  if (at) for (const a of armiesOf(st, me)) { a.loc = at; a.order = { k: 'hold' }; a.dest = undefined; a.morale = Math.min(100, a.morale + 10); }
  // 主人的仇家便是客人的仇家，客人不再与主人的友邦为敌
  for (const e of Object.keys(st.facs)) if (e !== host && e !== me && atWar(st, me, e) && (rel(st, host, e).ally || st.facs[e].overlord === host)) rel(st, me, e).war = false;
  log(st, `${F.name}投奔${H.name}${site ? `，屯于${site.name}` : ''}`);
}

export function addTrust(st: GameState, f: FacId, v: number) { const g = st.facs[f]?.guest; if (g) g.trust = Math.max(0, Math.min(100, g.trust + v)); }

/** 体面告辞：还了城，带着自己的人马走 */
export function leaveHost(st: GameState, me: FacId) {
  const F = st.facs[me], g = F?.guest;
  if (!g) return;
  const h = g.host;
  if (g.site && county(st, g.site).owner === me && st.facs[h]?.alive) { const c = county(st, g.site); setOwner(st, c, h); c.core = h; c.governor = undefined; c.queue = []; }
  F.guest = undefined; F.overlord = undefined; F.adrift = countiesOf(st, me).length ? undefined : st.turn;
  if (countiesOf(st, me).length && county(st, F.capital).owner !== me) F.capital = countiesOf(st, me)[0].id;
  const r = rel(st, me, h);
  r.opinion = Math.min(100, r.opinion + 10); r.truce = Math.max(r.truce, 8);
  F.prestige += 5;
  log(st, `${F.name}辞别${facName(st, h)}`);
}
/** 据城自立：借来的城不还了。主人多半要兴师问罪 */
export function standUp(st: GameState, me: FacId): boolean {
  const F = st.facs[me], g = F?.guest;
  if (!g) return false;
  const h = g.host;
  F.guest = undefined; F.overlord = undefined;
  F.legit = Math.max(0, F.legit - GUEST.standLegit); F.prestige += 5;
  const r = rel(st, me, h);
  r.opinion = Math.min(r.opinion - 50, -30);
  const war = rand(st) < 0.65;
  if (war) { r.war = true; r.since = st.turn; r.score = 0; r.truce = 0; }
  log(st, `${F.name}据${county(st, F.capital).name}自立${war ? `，${facName(st, h)}兴兵问罪` : `，${facName(st, h)}暂时无力追讨`}`);
  return war;
}

/** 反客为主：看主人是否昏弱、自己是否得人心、兵马够不够 */
export function usurpOdds(st: GameState, me: FacId): { p: number; why: string | null; parts: { label: string; v: number }[]; sites: string[] } {
  const F = st.facs[me], g = F?.guest;
  const no = (why: string) => ({ p: 0, why, parts: [], sites: [] });
  if (!g || !st.facs[g.host]?.alive) return no('并非客居');
  const wait = GUEST.usurpWait - (st.turn - g.since);
  if (wait > 0) return no(`根基未稳，尚需 ${wait} 季`);
  if (g.trust < GUEST.usurpTrust) return no(`宾主之谊须达 ${GUEST.usurpTrust}（现 ${Math.round(g.trust)}）`);
  const H = st.facs[g.host], hr = char(st, H.ruler), mr = char(st, F.ruler);
  const parts: { label: string; v: number }[] = [{ label: '基础', v: 0.2 }];
  const add = (label: string, v: number) => { if (Math.abs(v) >= 0.005) parts.push({ label, v }); };
  add('名望高下', Math.max(-0.2, Math.min(0.25, (F.prestige - H.prestige) / 240)));
  add('军民相得', Math.min(0.2, (g.trust - 40) / 250));
  add('兵马强弱', Math.max(-0.2, Math.min(0.2, (batt(st, me) / Math.max(1, batt(st, g.host)) - 0.5) * 0.3)));
  if (hr && ageOf(st, hr) >= 55) add('主人年迈', 0.12);
  if (hr && mr) add('才具相较', Math.max(-0.12, Math.min(0.15, (mr.lead + mr.pol + mr.wit - hr.lead - hr.pol - hr.wit) * 0.008)));
  if (st.flags[`kj_in_${me}`]) add('城中有内应', 0.15);
  const jun = county(st, F.capital).jun;
  const near = new Set([F.capital, ...neighbors(F.capital)]);
  const sites = countiesOf(st, g.host).filter((c) => c.id !== H.capital && (c.jun === jun || near.has(c.id))).sort((a, b) => (b.kind === 'seat' ? 5 : 0) + b.pop - (a.kind === 'seat' ? 5 : 0) - a.pop).slice(0, GUEST.maxJun).map((c) => c.id);
  if (!sites.length) return no('附近没有宿主的城池可取');
  return { p: Math.max(0.05, Math.min(0.85, parts.reduce((s, x) => s + x.v, 0))), why: null, parts, sites };
}
export function usurp(st: GameState, me: FacId): boolean {
  const o = usurpOdds(st, me);
  const F = st.facs[me], g = F?.guest;
  if (o.why || !g) return false;
  const h = g.host, H = st.facs[h];
  const ok = rand(st) < o.p;
  F.guest = undefined; F.overlord = undefined; st.flags[`kj_in_${me}`] = undefined;
  F.legit = Math.max(0, F.legit - GUEST.usurpLegit);
  const r = rel(st, me, h);
  r.war = true; r.since = st.turn; r.score = 0; r.truce = 0; r.opinion = -80;
  if (ok) {
    for (const id of o.sites) { transfer(st, id, me); county(st, id).core = h; }
    F.prestige += 15;
    log(st, `${F.name}反客为主，取${H.name}${o.sites.map((id) => county(st, id).name).join('、')}`);
  } else {
    for (const a of armiesOf(st, me)) a.morale = Math.max(10, a.morale - 20);
    log(st, `${F.name}图谋${H.name}的城池，事泄未成`);
  }
  return ok;
}

// —— 失地出奔 ——
/** 这些人丢了最后一城也不肯散伙（电脑势力） */
const ROVERS = new Set(['liubei', 'lvbu', 'caocao', 'sunjian', 'sunce', 'yuanshu', 'zhangxiu', 'machao', 'gongsunzan', 'yuanshao']);
export function canDrift(st: GameState, f: FacId): boolean {
  const F = st.facs[f], R0 = char(st, F?.ruler);
  if (!F?.alive || F.court || F.rebel || !R0 || R0.status !== 'active' || F.adrift !== undefined) return false;
  return f === st.player ? F.prestige >= 5 : ROVERS.has(R0.id) && F.prestige >= 15;
}
/** 最后一城失守：主公带残部突围 */
export function drift(st: GameState, f: FacId, from: string) {
  const F = st.facs[f];
  const near = [...neighbors(from), ...neighbors(from).flatMap((n) => neighbors(n))].map((n) => county(st, n));
  const to = near.find((c) => c.owner !== 'none' && !atWar(st, f, c.owner)) ?? near.find((c) => c.owner === 'none') ?? county(st, from);
  F.adrift = st.turn; F.guest = undefined;
  if (F.overlord && !st.facs[F.overlord]?.alive) F.overlord = undefined;
  F.prestige = Math.max(0, F.prestige - 10);
  if (batt(st, f) < 1.5) st.armies.push({ id: 'a' + st.nextId++, fac: f, inf: 1.2, cav: 0.3, arc: 0, morale: 45, loc: to.id, order: { k: 'hold' }, gen: st.armies.some((a) => a.gen === F.ruler) ? undefined : F.ruler });
  log(st, `${char(st, F.ruler)?.name ?? F.name}失去最后一城，率残部突围出走`);
}

/** 每季：客居的谊分渐淡；漂泊太久又没了兵马的散伙；电脑里无处容身的去投人 */
export function guestTick(st: GameState, aiAll = false) {
  for (const F of Object.values(st.facs)) {
    if (!F.alive || F.court) continue;
    const g = F.guest;
    if (g && (F.overlord !== g.host || !st.facs[g.host]?.alive)) { F.guest = undefined; }
    if (F.guest) F.guest.trust = Math.max(0, F.guest.trust - 0.5);
    if (countiesOf(st, F.id).length) { F.adrift = undefined; continue; }
    if (batt(st, F.id) < 0.5) regroup(st, F.id, aiAll);
    // 电脑里无城的小股人马：沿途收些乡勇，不至于一仗打光
    if ((F.id !== st.player || aiAll) && !F.rebel) { const a = armiesOf(st, F.id).sort((x, y) => size(y) - size(x))[0]; if (a && batt(st, F.id) < 4) a.inf += 0.4; }
    if (F.id === st.player && !aiAll) { if (wandering(st, F.id)) F.adrift ??= st.turn; continue; }
    if (!wandering(st, F.id)) continue;
    F.adrift ??= st.turn;
    const n = batt(st, F.id);
    const hosts = Object.keys(st.facs).map((h) => ({ h, w: hostWill(st, h, F.id) })).filter((x) => x.w.ok).sort((a, b) => b.w.v - a.w.v);
    const best = hosts[0];
    // 投到玩家门下的，由事件来问
    if (best && (best.h !== st.player || aiAll)) { joinHost(st, F.id, best.h); continue; }
    const next = hosts.find((x) => x.h !== st.player);
    if (best && next && Number(st.flags[`kj_lai_${F.id}`] ?? 0)) { joinHost(st, F.id, next.h); continue; }
    if (n < 0.5 || st.turn - F.adrift > 6) scatter(st, F.id);
  }
}
/** 无城又打光了兵：主公潜归，收拢旧部，从头来过（至多两回） */
function regroup(st: GameState, f: FacId, aiAll: boolean) {
  const F = st.facs[f], R0 = char(st, F.ruler), k = `gui_${f}`;
  const n = Number(st.flags[k] ?? 0);
  if (n >= 2 || !R0 || R0.status !== 'active' || F.rebel || (f !== st.player && !ROVERS.has(R0.id))) return;
  const seat = county(st, F.capital);
  const open = (c: County | undefined) => !!c && (c.owner === 'none' || (!!st.facs[c.owner] && !atWar(st, f, c.owner)));
  const at = open(seat) ? seat : st.counties.filter((c) => c.kind !== 'tribe' && open(c)).sort((a, b) => Math.hypot(a.lon - seat.lon, a.lat - seat.lat) - Math.hypot(b.lon - seat.lon, b.lat - seat.lat))[0];
  if (!at) return;
  st.flags[k] = n + 1;
  st.armies = st.armies.filter((a) => a.fac !== f);
  st.armies.push({ id: 'a' + st.nextId++, fac: f, inf: 1.6, cav: 0.4, arc: 0, morale: 60, loc: at.id, order: { k: 'hold' }, gen: F.ruler });
  F.coin = Math.max(30, F.coin); F.prestige = Math.max(0, F.prestige - 8);
  log(st, `${R0.name}兵败，潜归${at.name}，收拢旧部`);
  if (f === st.player && !aiAll) tell(st, f, '收拢旧部', `本军战败溃散，主公率少数亲随昼伏夜行，潜至${at.name}。旧部闻讯陆续来归，人数不多，皆可信赖。`, R0.name, ['在此重新集结两营人马', '名望 −8', n ? '若再次战败，势力即告覆灭' : '此类机会至多再有一次']);
}
/** 兵马散尽：部众流散，人物下野 */
export function scatter(st: GameState, f: FacId) {
  const F = st.facs[f];
  F.alive = false; F.overlord = undefined; F.guest = undefined;
  st.armies = st.armies.filter((a) => a.fac !== f);
  for (const ch of st.chars) if (ch.fac === f && ch.status === 'active') { ch.fac = 'none'; ch.status = 'free'; ch.loc = F.capital; }
  for (const k of Object.keys(st.rels)) if (k.split('|').includes(f)) { st.rels[k].war = false; st.rels[k].ally = false; }
  for (const o of Object.values(st.facs)) if (o.overlord === f) o.overlord = undefined;
  log(st, `${F.name}无处容身，部众离散`);
}
