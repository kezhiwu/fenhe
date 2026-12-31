// 收局：遣使招降、传檄天下、三种提前收官（大势已定、鼎足会盟、归命）。
import { isFar } from '../../data/tribes';
import { levelOf } from '../core/level';
import { memoLand } from '../core/memo';
import type { EndKind, FacId, GameState } from '../core/types';
import { atWar, char, countiesOf, facName, log, rand, rel, scoreOf, yearOf } from '../core/util';
import { note, tally } from '../world/annals';
import { alive, mergeInto } from '../world/evkit';
import { borders, isTribe, power, rankTitle } from '../world/facts';
import { PROUD } from '../world/liege';
import { grandHave, grandNeed, grandOf, hanSeat, realmy } from '../world/spheres';
import { nettedBy, waryOf } from '../world/wary';
import { popOf } from '../econ/works';
import { makeVassal } from './liege';

/** 汉地诸郡一趟数完：共有几郡，各家自己据有几郡 */
const seatRoll = memoLand((st) => {
  const of = new Map<FacId, number>(), L = st.counties.filter(hanSeat);
  for (const c of L) of.set(c.owner, (of.get(c.owner) ?? 0) + 1);
  return { all: L.length, of };
});
/** 一家及其附庸据有的郡（不含塞外部族）；海外之国算它大业里的城 */
export function blocSeats(st: GameState, f: FacId) {
  if (realmy(f)) return grandHave(st, f);
  const { of } = seatRoll(st);
  let n = of.get(f) ?? 0;
  for (const o of Object.values(st.facs)) if (o.overlord === f && o.id !== f) n += of.get(o.id) ?? 0;
  return n;
}
/** 天下有几郡；海外之国问的是自己那份大业 */
export const totalSeats = (st: GameState, f?: FacId) => (realmy(f) ? grandOf(f!).size : seatRoll(st).all);
export const shareOf = (st: GameState, f: FacId) => blocSeats(st, f) / totalSeats(st, f);
/** 除我之外、不依附于我的各家，按郡数从大到小（含其附庸；不算部族外国） */
export function rivals(st: GameState, me: FacId): { f: FacId; n: number }[] {
  return Object.values(st.facs).filter((o) => o.alive && o.id !== me && !o.overlord && !isTribe(o.id) && !isFar(o.id)).map((o) => ({ f: o.id, n: blocSeats(st, o.id) })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n);
}

// ———————— 招降 ————————
const SUMMON = { ratio: 4, power: 2.5, cooldown: 6, bribe: 0.15, most: 10, broken: 40 };
const income = (st: GameState, f: FacId) => st.facs[f].income?.coin ?? 60;
export function summonCost(st: GameState, f: FacId, t: FacId, bribe = false) {
  return Math.round((popOf(st, t) * 10 + income(st, f) * 0.4 + 60) * (bribe ? 2 : 1) / 5) * 5;
}
const coolKey = (f: FacId, t: FacId) => `sumc_${f}_${t}`;
export function whySummon(st: GameState, f: FacId, t: FacId, bribe = false): string | null {
  const F = st.facs[f], B = st.facs[t];
  if (!F?.alive || !B?.alive || f === t) return '无效';
  if (isTribe(t) || isFar(t)) return '部族须以招抚方式处理';
  if (B.court) return '朝廷不受招降';
  if (F.overlord) return '本方亦为附庸';
  if (B.overlord === f) return '已为本方附庸';
  if (B.overlord && alive(st, B.overlord)) return `有${facName(st, B.overlord)}为其宗主`;
  const mine = blocSeats(st, f), his = Math.max(1, blocSeats(st, t));
  if (mine < his * SUMMON.ratio) return `疆域须是对方的 ${SUMMON.ratio} 倍（现 ${mine} 对 ${his}）`;
  if (his >= SUMMON.most && !(atWar(st, f, t) && scoreOf(st, f, t) >= SUMMON.broken)) return `对方据地尚有 ${his} 郡，非兵败势穷不肯举国来降`;
  if (power(st, f) < power(st, t) * SUMMON.power) return '兵力优势不足';
  if (!borders(st, f, t) && !atWar(st, f, t)) return '疆界不相接';
  const left = Number(st.flags[coolKey(f, t)] ?? 0) - st.turn;
  if (left > 0) return `前次使者被拒，${left} 季后可再遣`;
  if (F.summon && F.summon.to !== t) return '本季已向他方遣使';
  if (F.coin < summonCost(st, f, t, bribe)) return '钱不足';
  return null;
}
export function summonOdds(st: GameState, f: FacId, t: FacId, bribe = false): { p: number; parts: { label: string; v: number }[] } {
  const F = st.facs[f], B = st.facs[t];
  const parts: { label: string; v: number }[] = [];
  const add = (label: string, v: number) => { if (Math.abs(v) >= 0.005) parts.push({ label, v }); };
  const ratio = blocSeats(st, f) / Math.max(1, blocSeats(st, t)), k = power(st, f) / Math.max(1, power(st, t));
  add('疆域悬殊', Math.min(0.35, 0.05 + (ratio - 4) * 0.025));
  add('兵力对比', Math.min(0.25, (k - 2.5) * 0.03));
  add('天下形势', Math.max(0, shareOf(st, f) - 0.45) * 0.7);
  add('双方关系', Math.max(-0.15, Math.min(0.15, rel(st, f, t).opinion / 400)));
  if (atWar(st, f, t)) add('兵临城下', Math.max(-0.05, Math.min(0.2, scoreOf(st, f, t) / 200)));
  add('大义', Math.max(-0.12, Math.min(0.12, (F.legit - 50) / 300)));
  add('对本方的戒心', -waryOf(st, f, t) / 250);
  if (nettedBy(st, t, f)) add('身在包围网中', -0.15);
  if (bribe) add('厚赠其左右', SUMMON.bribe);
  if (PROUD.has(B.ruler)) add('其主志在天下', -0.2);
  if (B.rank) add('已称公称王', -0.08 * B.rank);
  if (st.flags[`xiang_kill_${f}`]) add('本方曾杀降者', -0.2);
  if (st.flags[`xiang_hou_${f}`]) add('本方善待降者', 0.08);
  return { p: Math.max(0.03, Math.min(0.9, parts.reduce((s, x) => s + x.v, 0))), parts };
}
/** 举国来降：地盘、兵马、人物尽归；玩家另有一张卡片，议如何安置其主 */
function surrender(st: GameState, t: FacId, f: FacId) {
  const B = st.facs[t], ruler = B.ruler, name = B.name, cap = B.capital;
  mergeInto(st, t, f);
  for (const c of st.counties) if (c.owner === f && c.captured === st.turn) c.order = Math.min(c.order, 55);
  log(st, `${name}举众降于${facName(st, f)}`);
  if (f === st.player) {
    note(st, 'join', name); tally(st, 'xiang');
    st.flags.lt_xiang = [...String(st.flags.lt_xiang ?? '').split(';').filter(Boolean), `${ruler}|${t}|${cap}`].join(';');
  }
}
export function summonTick(st: GameState, f: FacId) {
  const F = st.facs[f], s = F?.summon;
  if (!F) return;
  F.summon = undefined;
  if (!s || !F.alive || whySummon(st, f, s.to, s.bribe)) return;
  const { p } = summonOdds(st, f, s.to, s.bribe);
  F.coin -= summonCost(st, f, s.to, s.bribe);
  if (s.to === st.player) { st.flags.lt_quan = f; st.flags[coolKey(f, s.to)] = st.turn + SUMMON.cooldown * 2; return; }
  if (rand(st) < p) { surrender(st, s.to, f); return; }
  st.flags[coolKey(f, s.to)] = st.turn + SUMMON.cooldown;
  if (f === st.player) log(st, `${facName(st, s.to)}不受招降，使者空还`);
}
/** 电脑：地广兵强之后，也懂得不战而屈人之兵 */
export function aiSummon(st: GameState, f: FacId) {
  const F = st.facs[f];
  if (F.court || F.rebel || F.overlord || shareOf(st, f) < 0.35 || rand(st) > 0.25) return;
  const c = rivals(st, f).filter((x) => !whySummon(st, f, x.f)).map((x) => ({ t: x.f, p: summonOdds(st, f, x.f).p })).sort((a, b) => b.p - a.p)[0];
  if (c && c.p > 0.25) F.summon = { to: c.t, bribe: false };
}

// ———————— 传檄天下 ————————
export const PROCLAIM = { prestige: 30, cooldown: 12, share: 0.55 };
export function whyProclaim(st: GameState, f: FacId): string | null {
  const F = st.facs[f];
  if (F.overlord) return '附庸不能传檄';
  if (shareOf(st, f) < PROCLAIM.share) return `须据有天下过半（${Math.ceil(totalSeats(st, f) * PROCLAIM.share)} 郡）`;
  const left = Number(st.flags[`chuanxi_${f}`] ?? 0) - st.turn;
  if (left > 0) return `前檄方下，${left} 季后再议`;
  if (F.prestige < PROCLAIM.prestige) return '名望不足';
  if (F.coin < proclaimCost(st, f)) return '钱不足';
  return null;
}
export const proclaimCost = (st: GameState, f: FacId) => Math.round(income(st, f) / 10) * 10;
/** 檄文一下，各家自行掂量：小的举众来降，大的称臣，部族遣使内附 */
export function proclaim(st: GameState, f: FacId): { came: string[]; stay: string[] } {
  const F = st.facs[f], came: string[] = [], stay: string[] = [];
  F.prestige -= PROCLAIM.prestige; F.coin -= proclaimCost(st, f);
  st.flags[`chuanxi_${f}`] = st.turn + PROCLAIM.cooldown;
  const list = Object.values(st.facs).filter((o) => o.alive && o.id !== f && !isFar(o.id) && !o.court && o.id !== st.player && o.overlord !== f);
  for (const o of list) {
    if (!o.alive) continue;
    const n = blocSeats(st, o.id), p = isTribe(o.id) ? 0.35 + Math.max(0, rel(st, f, o.id).opinion) / 200 : summonOdds(st, f, o.id).p + 0.1 - (o.overlord ? 0.2 : 0);
    if (rand(st) < p) {
      came.push(o.name);
      if (isTribe(o.id) || n > 8) { o.overlord = undefined; makeVassal(st, f, o.id); } else surrender(st, o.id, f);
    } else if (n > 0) stay.push(o.name);
  }
  log(st, `${F.name}传檄天下，招谕四方`);
  if (f === st.player) note(st, 'war', '');
  return { came, stay };
}

// ———————— 收官 ————————
interface Req { ok: boolean; label: string }
interface Closing { id: 'settle' | 'tripod' | 'submit'; name: string; note: string; reqs: Req[]; ok: boolean }
const SETTLE = { share: 0.65, rival: 0.25 }, TRIPOD = { year: 230, seats: 15, other: 12, cap: 0.5, prestige: 40 }, SUBMIT = { seats: 8, share: 0.5 };
/** 鼎足会盟的另外一家或两家 */
const tripodWith = (st: GameState, me: FacId) => rivals(st, me).filter((x) => x.n >= TRIPOD.other).slice(0, 2);
export function closings(st: GameState): Closing[] {
  const me = st.player, F = st.facs[me], all = totalSeats(st, me), mine = blocSeats(st, me), rv = rivals(st, me), top = rv[0];
  const free: Req[] = F.overlord ? [{ ok: false, label: `不依附于${facName(st, F.overlord)}` }] : [];
  const need = Math.ceil(all * SETTLE.share);
  const tw = tripodWith(st, me), foes = tw.filter((x) => atWar(st, me, x.f));
  const out: Omit<Closing, 'ok'>[] = [
    {
      id: 'settle', name: '大势已定', note: '各方实力均已远不及本方，可就此宣告大业完成，由史录作出评定。',
      reqs: [...free, { ok: mine >= need, label: `据有 ${need} 郡（现 ${mine}）` }, { ok: !top || top.n <= mine * SETTLE.rival, label: top ? `最强对手不及本方四分之一（${facName(st, top.f)} ${top.n} 郡）` : '已无敌手' }],
    },
    {
      id: 'tripod', name: '三国会盟', note: '与并立之国分疆立约，停战休养，各传子孙。',
      reqs: [...free, { ok: yearOf(st.turn) >= TRIPOD.year, label: `${TRIPOD.year} 年之后方可提出` }, { ok: mine >= TRIPOD.seats, label: `据有 ${TRIPOD.seats} 郡（现 ${mine}）` },
        { ok: tw.length > 0 && Math.max(mine, tw[0]?.n ?? 0) < all * TRIPOD.cap, label: tw.length ? `与${tw.map((x) => facName(st, x.f)).join('、')}实力相当，互不能兼并` : '另有一至两国并立' },
        { ok: tw.length > 0 && !foes.length, label: foes.length ? `须先与${foes.map((x) => facName(st, x.f)).join('、')}停战` : '与并立之国没有战事' }, { ok: F.prestige >= TRIPOD.prestige, label: `名望须达 ${TRIPOD.prestige}（现 ${Math.round(F.prestige)}）` }],
    },
    {
      id: 'submit', name: '归降', note: '败局已定，可奉图籍出降，保全境内百姓。',
      reqs: [{ ok: mine <= SUBMIT.seats, label: `疆域不过 ${SUBMIT.seats} 郡（现 ${mine}）` }, { ok: !!top && top.n >= all * SUBMIT.share, label: top ? `有人据天下之半（${facName(st, top.f)} ${top.n} 郡）` : '有人据天下之半' }],
    },
  ];
  return out.map((c) => ({ ...c, ok: c.reqs.every((r) => r.ok) }));
}
/** 就此收官 */
export function closeGame(st: GameState, id: Closing['id'], force = false) {
  const c = closings(st).find((x) => x.id === id);
  if (!c || (!c.ok && !force) || st.over) return;
  const me = st.player, F = st.facs[me], y = yearOf(st.turn), n = blocSeats(st, me), all = totalSeats(st, me), rv = rivals(st, me);
  if (id === 'settle') {
    const left = rv.slice(0, 3).map((x) => facName(st, x.f)).join('、');
    end(st, 'settle', true, '大势已定', left ? `公元 ${y} 年，${F.name}据有天下 ${n} 郡（共 ${all} 郡），其余仅存${left}，已不足为敌。` : `公元 ${y} 年，${F.name}据有天下 ${n} 郡（共 ${all} 郡），已无敌手。`);
  } else if (id === 'tripod') {
    F.prestige -= TRIPOD.prestige;
    const w = tripodWith(st, me).map((x) => facName(st, x.f)).join('、');
    end(st, 'tripod', true, '鼎足而立', `公元 ${y} 年，${F.name}据有 ${n} 郡，与${w}会盟，分疆立约，各守其土，天下停战。`);
  } else {
    const t = rv[0];
    end(st, 'submit', false, '归降', `公元 ${y} 年，${F.name}奉图籍归降${t ? facName(st, t.f) : '新朝'}。${char(st, F.ruler)?.name ?? '主公'}出城请降，境内百姓得以保全。`);
  }
}
export function end(st: GameState, kind: EndKind, win: boolean, title: string, text: string) { st.over = { win, title, text, kind }; }
/** 得胜之后不想停：撤下结局，接着经营 */
export function goOn(st: GameState) { if (st.over?.win) st.over = undefined; }
/** 一统天下，或海外之国的大业已成 */
export function unifyEnd(st: GameState) {
  const me = st.player, F = st.facs[me], all = totalSeats(st, me), n = blocSeats(st, me), y = yearOf(st.turn - 1), used = `用时 ${st.turn - st.t0} 季。`;
  if (realmy(me)) end(st, 'unify', true, '大业告成', `公元 ${y} 年，${F.name}称${rankTitle(me, 3)}，大业之地 ${all} 处已据有 ${n} 处，四邻宾服。${used}`);
  else end(st, 'unify', true, '一统天下', `公元 ${y} 年，${F.name}据有天下 ${n} 郡（共 ${all} 郡），天下归于一统。${used}`);
}
/** 我要据有几处才算收局（随难度变） */
export const unifyNeed = (st: GameState) => (realmy(st.player) ? grandNeed(st.player, levelOf(st).share) : Math.ceil(totalSeats(st) * levelOf(st).share));
export const popShare = (st: GameState, f: FacId) => countiesOf(st, f).reduce((s, c) => s + c.pop, 0) / Math.max(1, st.counties.reduce((s, c) => s + c.pop, 0));
