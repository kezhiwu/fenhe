// 大变局：每隔十几年，天下有一场大事，各家都得选边，疆界随之改变。来的是哪一场，看当时的形势：
//   zheng 正统之争：最强的一家进位称尊，各家或称贺、或不奉诏
//   hui   诸侯会盟：弱的几家合力，去打最强的那家
//   huan  大国争立：大国主老子幼，两派相争，四邻各扶一边，取其边地为谢
//   bian  边塞南下：塞外一部合众南下，据有边郡
//   fu    小国归附：小的几家自知不能独立，择大国而附
// 先有两季的风声，再见分晓。玩家牵涉其中的，风声到时先拿主意（tales/era_tales.ts），选了什么记在 now.me 里。
// 汉地一处，玩家所在的那片天下一处，各有各的日子。
import { sphereOf, strange } from '../../data/tribes';
import { levelOf } from '../core/level';
import type { County, Era, EraKind, EraNow, FacId, GameState } from '../core/types';
import { ageOf, atWar, char, countiesOf, county, facName, log, rand, rel, stopWar, turnOf, yearOf } from '../core/util';
import { claim, makeWar, mergeInto, tellWorld } from '../world/evkit';
import { borders, isTribe, power, rankTitle, seats } from '../world/facts';
import { garrison } from '../world/field';
import { PROUD } from '../world/liege';
import { neighbors } from '../world/map';
import { addBuff } from '../world/mods';
import { extent, netOn, sway, waryOf, whyNotJoin } from '../world/wary';
import { promote } from '../people/life';
import { spawnArmy, transfer } from './factions';
import { claimant, sunder } from './house';
import { enter, form, NET, netPower, strike } from './league';
import { breakFree, makeVassal } from './liege';
import { ease, own } from './strain';

export const ERA = { first: 44, year: 206, gap: 46, vary: 18, omen: 2, small: 6, big: 10 };
export const ERA_NAME: Record<EraKind, string> = { zheng: '正统之争', hui: '诸侯会盟', huan: '大国争立', bian: '边塞南下', fu: '小国归附' };

/** 同一片天下里自己做主的各家，大的在前 */
export const peers = (st: GameState, s: string) => Object.keys(st.facs).filter((f) => own(st, f) && sphereOf(f) === s && (s !== 'han' || !isTribe(f))).map((f) => ({ f, n: extent(st, f) })).sort((a, b) => b.n - a.n).map((x) => x.f);
const lord = (st: GameState, f: FacId) => char(st, st.facs[f]?.ruler);
const list = (st: GameState, L: FacId[]) => L.map((f) => facName(st, f)).join('、');
const like = (st: GameState, a: FacId, b: FacId, v: number) => { const r = rel(st, a, b); r.opinion = Math.max(-100, Math.min(100, r.opinion + v)); };
const since = (st: GameState, k: string) => st.turn - Number(st.flags[k] ?? -99);
/** 与玩家相干没有：是当事的一家，或者挨着 */
const about = (st: GameState, ...L: (FacId | undefined)[]) => L.some((f) => f && (f === st.player || borders(st, st.player, f))) || undefined;
/** a 挨着 b 的城，守得薄的在前；都城不算 */
export const edge = (st: GameState, a: FacId, b: FacId): County[] => countiesOf(st, a).filter((c) => c.id !== st.facs[a].capital && !c.siege && neighbors(c.id).some((x) => county(st, x).owner === b)).sort((x, y) => garrison(st, x) - garrison(st, y));
/** 让出几城：原主记着这是故土 */
export function cede(st: GameState, from: FacId, to: FacId, n: number): string[] {
  const got = edge(st, from, to).slice(0, Math.max(0, Math.min(n, countiesOf(st, from).length - 3)));
  for (const c of got) { const core = c.core; transfer(st, c.id, to); c.core = core === to ? to : core; }
  return got.map((c) => c.name);
}

interface Shift {
  /** 眼下够不够条件，有几分可能；a 是当事的一家 */
  weigh: (st: GameState, L: FacId[]) => { w: number; a: FacId } | null;
  omen: (st: GameState, n: EraNow) => { title: string; body: string };
  go: (st: GameState, n: EraNow, L: FacId[]) => void;
}

// ———————— 正统之争 ————————
/** 这一家肯不肯奉诏：正数是肯 */
export function stance(st: GameState, a: FacId, o: FacId): number {
  const r = rel(st, a, o), O = st.facs[o];
  return r.opinion * 0.5 - waryOf(st, a, o) * 0.6 + (power(st, o) < power(st, a) * 0.25 ? 15 : 0) - (PROUD.has(O.ruler) ? 25 : 0) - O.rank * 12 - (atWar(st, a, o) ? 40 : 0) + (r.ally ? 25 : 0);
}
/** 能不能再进一级（汉帝还在别人手里时，不能称帝） */
export const canCrown = (st: GameState, f: FacId) => { const F = st.facs[f], e = st.flags.emperor; return F.rank < 3 && !(F.rank === 2 && sphereOf(f) === 'han' && e && e !== 'gone' && e !== f); };
const zheng: Shift = {
  weigh: (st, L) => (L.length >= 4 && extent(st, L[0]) >= 0.22 && canCrown(st, L[0]) ? { w: 1 + st.facs[L[0]].rank * 0.3, a: L[0] } : null),
  omen: (st, n) => ({ title: `${facName(st, n.a)}群臣劝进`, body: `${facName(st, n.a)}据地最广，群臣联名上表，请${lord(st, n.a)?.name ?? '其主'}进称${rankTitle(n.a, st.facs[n.a].rank + 1)}。使者已分赴四方，询问各家是否奉诏。` }),
  go(st, n, L) {
    const a = n.a, A = st.facs[a], P = st.player;
    if (!canCrown(st, a)) return;
    if (a === P && n.me === 'ci') { // 辞让：不进位，换来名声与安心
      A.legit = Math.min(100, A.legit + 8); A.prestige += 15;
      for (const o of L) if (o !== a) sway(st, a, o, -12);
      log(st, `${facName(st, a)}之主辞让尊号`);
      return;
    }
    promote(st, a);
    const yes: FacId[] = [], no: FacId[] = [], rest = L.filter((o) => o !== a);
    for (const o of rest) {
      const v = o === P ? (n.me === 'ren' ? 99 : n.me === 'ju' || n.me === 'zi' ? -99 : NaN) : stance(st, a, o) + (rand(st) - 0.5) * 30;
      if (Number.isNaN(v)) continue;
      if (v >= 0) {
        yes.push(o); like(st, a, o, 20); sway(st, a, o, -15);
        const r = rel(st, a, o); if (!r.war) r.truce = Math.max(r.truce, 8);
        if (o !== P && v >= 15 && countiesOf(st, o).length <= ERA.small && borders(st, a, o) && !r.war) makeVassal(st, a, o);
      } else { no.push(o); like(st, a, o, -20); sway(st, a, o, 22); }
    }
    for (const x of yes) for (const y of no) like(st, x, y, -15);
    const rival = n.me === 'zi' && no.includes(P) ? P : no.filter((o) => o !== P).sort((x, y) => power(st, y) - power(st, x))[0];
    if (rival) { const B = st.facs[rival]; B.legit = Math.min(100, B.legit + 8); if ((rival === P || seats(st, rival) >= 12) && canCrown(st, rival) && B.rank < A.rank) promote(st, rival); }
    const by = no.filter((o) => !whyNotJoin(st, o, a, o === P ? 0 : 20)), net = netOn(st, a);
    if (net) for (const o of by) enter(st, net, o); else if (by.length >= 2) form(st, a, by, rival && by.includes(rival) ? rival : undefined).told = a !== P || undefined;
    log(st, `天下变局：${facName(st, a)}进称${rankTitle(a, A.rank)}，${yes.length ? `${list(st, yes)}奉诏` : '无人奉诏'}${no.length ? `，${list(st, no)}不奉诏` : ''}`);
    tellWorld(st, `${lord(st, a)?.name ?? facName(st, a)}进称${rankTitle(a, A.rank)}`, `${facName(st, a)}筑坛告天，进称${rankTitle(a, A.rank)}，诏告四方。${yes.length ? `${list(st, yes)}遣使称贺。` : ''}${no.length ? `${list(st, no)}拒受其诏，边境守军一律增兵。` : '各家均未公开反对。'}`, lord(st, a)?.name, [], true);
  },
};

// ———————— 诸侯会盟 ————————
const hui: Shift = {
  weigh(st, L) {
    const a = L[0], n = a ? netOn(st, a) : undefined;
    if (!a || extent(st, a) < 0.33 || n?.war !== undefined || (a === st.player && !levelOf(st).net) || L.filter((o) => o !== a && waryOf(st, a, o) >= 20).length < 3) return null;
    return { w: 1 + (extent(st, a) - 0.33) * 8, a };
  },
  omen: (st, n) => ({ title: '各方使者往来频繁', body: `${facName(st, n.a)}据地日广。与之相邻的各家近来使者往来不绝，商议会盟共讨。会期定在半年之后。` }),
  go(st, n, L) {
    const a = n.a, P = st.player, by = L.filter((o) => o !== a && (o !== P || n.me === 'jia') && !whyNotJoin(st, o, a, o === P ? 0 : 20));
    let net = netOn(st, a);
    if (by.length + (net?.by.length ?? 0) < 2) { log(st, `各家会盟共讨${facName(st, a)}，未能成约`); tellWorld(st, '会盟未成', `各家使者如期会于边境，然而主盟、出兵、分地三事均无定议，各自散去。`, undefined, [], about(st, a)); return; }
    if (net) for (const o of by) enter(st, net, o); else net = form(st, a, by);
    net.told = true;
    for (const o of net.by) { const O = st.facs[o]; O.manpower += 4 + countiesOf(st, o).length * 0.2; O.coin += 60; }
    log(st, `天下变局：${list(st, net.by)}会盟，共讨${facName(st, a)}`);
    if (netPower(st, a, net.by) >= power(st, a) * 0.75) { net.t = Math.min(net.t, st.turn - NET.wait); strike(st, net); if (a === P) net.warn = undefined; }
    else tellWorld(st, '诸侯会盟', `${list(st, net.by)}歃血为盟，约定共防${facName(st, a)}。因兵力尚不足以深入，先各守其境。`, lord(st, net.head)?.name, [], about(st, a, ...net.by));
  },
};

// ———————— 大国争立 ————————
const aged = (st: GameState, f: FacId) => { const R = lord(st, f), y = R ? ageOf(st, R) : 40; return y >= 52 || y < 20 || since(st, `reign_${f}`) <= 8; };
/** 四邻里头帮这一边的：交情好、或者忌着另一边的，兵多的在前 */
const backers = (st: GameState, side: FacId, other: FacId) => Object.keys(st.facs).filter((o) => o !== side && o !== other && o !== st.player && own(st, o) && borders(st, o, side) && !strange(o, side) && !rel(st, o, side).war && !rel(st, o, other).ally)
  .sort((x, y) => power(st, y) + rel(st, y, side).opinion + waryOf(st, other, y) - power(st, x) - rel(st, x, side).opinion - waryOf(st, other, x))[0];
/** 一家出面扶持某一边：得几处边城为谢，与另一边开战 */
export function sponsor(st: GameState, o: FacId, side: FacId, other: FacId, n: number): string[] {
  const got = cede(st, side, o, n);
  const r = rel(st, o, side); stopWar(r); r.ally = true; r.opinion = Math.max(50, r.opinion);
  st.facs[side].coin += 60; st.facs[side].manpower += 6; // 所助的一方得些军资
  if (!atWar(st, o, other)) makeWar(st, o, other);
  return got;
}
const huan: Shift = {
  weigh(st, L) {
    const a = L.slice(0, 2).find((f) => extent(st, f) >= 0.24 && countiesOf(st, f).length >= 14 && since(st, `split_${f}`) >= 12 && (aged(st, f) || (st.facs[f].strain ?? 0) >= 40));
    return a ? { w: 0.8 + (st.facs[a].strain ?? 0) / 50, a } : null;
  },
  omen: (st, n) => ({ title: `${facName(st, n.a)}朝中生隙`, body: `${facName(st, n.a)}疆域虽广，${aged(st, n.a) ? '储位未安' : '政令不一'}，朝臣分为两派。宗亲与外镇将领往来书信日密，邻国使者亦各有所托。` }),
  go(st, n) {
    const a = n.a, P = st.player;
    if (a === P && n.me !== 'fen') return; // 玩家自家的事，选的时候就办了（era_tales）
    const who = claimant(st, a), x = sunder(st, a, who.id, 'zheng', 0.34 + rand(st) * 0.1);
    if (!x) return;
    st.flags.gd_split = '';
    ease(st, a, -25);
    const old = facName(st, a), at = county(st, st.facs[x].capital).name, words: string[] = [];
    for (const [side, other] of [[x, a], [a, x]] as const) {
      const me = side !== P && other !== P && ((n.me === 'jiu' && side === a) || (n.me === 'xin' && side === x)) && borders(st, P, side) ? P : undefined, o = me ?? backers(st, side, other);
      if (!o || (o === P && n.me === undefined)) continue;
      const got = sponsor(st, o, side, other, 3);
      words.push(`${facName(st, o)}支持${facName(st, side)}${got.length ? `，得${got.join('、')}` : ''}`);
    }
    // 玩家许诺了的那一边不与本方接壤，割不来地：改许对方的边郡
    const [side, other] = n.me === 'jiu' ? [a, x] : n.me === 'xin' ? [x, a] : [];
    if (side && other && side !== P && other !== P && !borders(st, P, side) && borders(st, P, other)) {
      sponsor(st, P, side, other, 0);
      claim(st, P, [...new Set(edge(st, other, P).map((c) => c.jun))].slice(0, 3));
      words.push(`${facName(st, P)}支持${facName(st, side)}，获许取${facName(st, other)}边郡`);
    }
    if (n.me === 'qu' && a !== P) { const near = borders(st, P, x) ? x : a; claim(st, P, [...new Set(edge(st, near, P).map((c) => c.jun))].slice(0, 4)); addBuff(st, st.facs[P], 'era_qu', '乘隙取地', { att: 0.1, siege: 0.15 }, 8); }
    log(st, `天下变局：${who.name}据${at}自立，${old}分为两国${words.length ? `；${words.join('；')}` : ''}`);
    tellWorld(st, `${old}分裂`, `${who.name}据${at}自立，${countiesOf(st, x).length}城归附，与旧都互不承认。${words.length ? `${words.join('。')}。` : '四邻尚在观望。'}`, who.name, [], about(st, a, x));
  },
};

// ———————— 边塞南下 ————————
const HORDES = ['xianbei', 'xiongnu', 'wuhuan', 'qiang', 'di', 'nanman'];
/** 受其兵锋的那一家：与它接壤、城最多的 */
export const victimOf = (st: GameState, t: FacId): FacId | undefined => Object.keys(st.facs).filter((o) => own(st, o) && !isTribe(o) && borders(st, o, t) && countiesOf(st, o).length >= 8).sort((x, y) => edge(st, y, t).length - edge(st, x, t).length)[0];
const bian: Shift = {
  weigh(st, L) {
    if (!L.length || sphereOf(L[0]) !== 'han') return null;
    const t = HORDES.filter((f) => st.facs[f]?.alive && victimOf(st, f)).sort((x, y) => power(st, y) + countiesOf(st, y).length * 2 - power(st, x) - countiesOf(st, x).length * 2)[0];
    return t ? { w: yearOf(st.turn) >= 215 ? 0.9 : 0.5, a: t } : null;
  },
  omen: (st, n) => ({ title: `${facName(st, n.a)}诸部合众`, body: `${facName(st, n.a)}各部会于草原，推${lord(st, n.a)?.name ?? '大人'}总领其众。边吏报告，其牧群连年向南迁移，近塞水草已尽为所占。` }),
  go(st, n) {
    const t = n.a, T = st.facs[t], P = st.player;
    if (T.overlord) breakFree(st, t);
    for (const o of HORDES) if (o !== t && st.facs[o]?.alive && !st.facs[o].overlord && borders(st, o, t) && power(st, o) < power(st, t) && rand(st) < 0.5) mergeInto(st, o, t);
    const v = victimOf(st, t);
    if (!v) return;
    const camps = 14 + countiesOf(st, v).length * 0.25, name = facName(st, t), peace = v === P && (n.me === 'he' || n.me === 'qi');
    const at = countiesOf(st, t).find((c) => neighbors(c.id).some((x) => county(st, x).owner === v)) ?? county(st, T.capital);
    spawnArmy(st, t, at.id, camps * 0.35, camps * 0.55, camps * 0.1, st.chars.find((c) => c.fac === t && c.status === 'active' && c.id !== T.ruler)?.id, 88);
    addBuff(st, T, 'era_bian', '合众南下', { att: 0.15, siege: 0.3, upkeep: -0.4, moraleRegen: 4 }, 12);
    const got = v === P && n.me ? [] : cede(st, v, t, 4); // 玩家选了哪一条，边城的去留在选的时候已经定了
    if (peace) { const r = rel(st, t, v); stopWar(r); r.truce = Math.max(r.truce, 12); } else makeWar(st, t, v);
    log(st, `天下变局：${name}合众南下${got.length ? `，据有${got.join('、')}` : ''}`);
    tellWorld(st, `${name}南下`, `${name}合诸部之众南下，${got.length ? `${facName(st, v)}边境的${got.join('、')}相继为其所据` : `前锋已至${facName(st, v)}边塞`}。${peace ? '双方约定以边墙为界。' : '沿边各郡一律戒严。'}`, lord(st, t)?.name, [], about(st, t, v));
  },
};

// ———————— 小国归附 ————————
const meek = (st: GameState, f: FacId) => { const F = st.facs[f]; return f !== st.player && !F.rank && !PROUD.has(F.ruler) && seats(st, f) <= ERA.small; };
/** 谁投奔谁：最强的一家若已占去三成，小国忌惮它，另择别家 */
export function drift(st: GameState, L: FacId[]): { o: FacId; to: FacId }[] {
  const hosts = L.filter((f, i) => !meek(st, f) && seats(st, f) + countiesOf(st, f).length * 0.2 >= ERA.big && !(i === 0 && extent(st, f) >= 0.3)), out: { o: FacId; to: FacId }[] = [];
  for (const o of L) {
    if (!meek(st, o)) continue;
    const to = hosts.filter((h) => borders(st, h, o) && !strange(h, o)).map((h) => ({ h, v: rel(st, h, o).opinion * 0.5 - waryOf(st, h, o) * 0.4 + power(st, h) * 0.2 - (atWar(st, h, o) ? 15 : 0) })).sort((x, y) => y.v - x.v)[0];
    if (to) out.push({ o, to: to.h });
  }
  return out.slice(0, 3);
}
const fu: Shift = {
  weigh(st, L) { const D = drift(st, L); return D.length >= 2 ? { w: 0.6 + D.length * 0.25, a: D[0].to } : null; },
  omen: () => ({ title: '小国自危', body: '连年兼并之后，据地不过数城的几家自知难以独立，各遣使者往来于大国之间，商议归附的条件。' }),
  go(st, n, L) {
    const P = st.player, done: string[] = [];
    let mine = false;
    for (const { o, to } of drift(st, L)) {
      if (to === P && n.me === 'que') { st.facs[P].legit = Math.min(100, st.facs[P].legit + 3); continue; }
      const nm = facName(st, o), ends = rel(st, o, to);
      if (ends.war) stopWar(ends);
      mine ||= to === P;
      if (countiesOf(st, o).length <= 6 && !(to === P && n.me === 'feng')) { mergeInto(st, o, to); done.push(`${nm}举地并入${facName(st, to)}`); } else { makeVassal(st, to, o); done.push(`${nm}奉${facName(st, to)}为宗主`); }
    }
    if (!done.length) return;
    log(st, `天下变局：${done.join('；')}`);
    tellWorld(st, '小国归附', `${done.join('。')}。数家疆界就此改易。`, undefined, [], mine || undefined);
  },
};

export const SHIFTS: Record<EraKind, Shift> = { zheng, hui, huan, bian, fu };
const ORDER: EraKind[] = ['zheng', 'hui', 'huan', 'bian', 'fu'];

/** 眼下正在酝酿的那一场（给事件和界面看） */
export const eraOf = (st: GameState, s: string): Era | undefined => st.eras?.[s];
export const myEra = (st: GameState): EraNow | undefined => st.eras?.[sphereOf(st.player)]?.now;
const plan = (st: GameState, from: number) => Math.round(from + ERA.gap + rand(st) * ERA.vary);
/** 每季一回 */
export function eraTick(st: GameState) {
  const all = (st.eras ??= {});
  for (const s of new Set(['han', sphereOf(st.player)])) {
    const E = (all[s] ??= { next: Math.max(st.t0 + ERA.first, turnOf(ERA.year, 0)) + Math.floor(rand(st) * 8) });
    if (E.now) {
      if (st.turn < E.now.due) continue;
      const n = E.now;
      E.now = undefined; E.last = n.k; E.next = plan(st, st.turn);
      if (st.facs[n.a]?.alive) SHIFTS[n.k].go(st, n, peers(st, s));
      continue;
    }
    if (st.turn < E.next) continue;
    const L = peers(st, s), C = ORDER.flatMap((k) => { const x = k === E.last ? null : SHIFTS[k].weigh(st, L); return x ? [{ k, ...x }] : []; });
    if (!C.length) { E.next = st.turn + 4; continue; } // 眼下没有够得上的大事，过一年再看
    let r = rand(st) * C.reduce((x, c) => x + c.w, 0);
    const c = C.find((x) => (r -= x.w) < 0) ?? C[C.length - 1];
    E.now = { k: c.k, a: c.a, t: st.turn, due: st.turn + ERA.omen };
    const o = SHIFTS[c.k].omen(st, E.now);
    tellWorld(st, o.title, o.body, lord(st, c.a)?.name, [], false);
  }
}
