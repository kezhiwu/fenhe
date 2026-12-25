// 家室：女眷都是有名有姓、有脾气有本事的人。说媒看人选、讲名分、论聘礼；成婚牵动两家；生儿育女，孩子像父母。
// 女子平日的 status 是 'home'（内眷，不任官职）；许她出来做事的，转成 'active'，和旁人一样领兵治郡。
import { CULTS } from '../data/cultures';
import { F_NAMES, FAR_RANK, HOUSES, LADIES, MOTHERS, OLD_WED, WOMEN_KNOWN, type House } from '../data/ladies';
import { isFar, TRIBE } from '../data/tribes';
import { hash, neighbors } from './map';
import { addBuff, modsText, type Mods } from './mods';
import { bothFeel, feel, liking, temperOf, TEMPER } from './ties';
import type { Character, FacId, Faction, GameState, Suit, TemperId } from './types';
import { ageOf, atWar, char, countiesOf, county, facName, hasTrait, log, lucky, rand, rel, surnameOf, tale, yearOf } from './util';
import { apart, power } from './facts';
import { isF, living, wivesOf, mainWife, mateOf } from './family';

export const ADULT = 18;
const clampS = (v: number) => Math.max(1, Math.min(20, Math.round(v)));

// ———————— 谁是谁的谁 ————————
export const kidsOf = (st: GameState, id: string) => st.chars.filter((c) => (c.father === id || c.mother === id) && c.born <= yearOf(st.turn)).sort((a, b) => a.born - b.born);
export const sibsOf = (st: GameState, c: Character) => (c.father ? st.chars.filter((x) => x.father === c.father && x.id !== c.id && x.born <= yearOf(st.turn)) : []).sort((a, b) => a.born - b.born);
/** 还没成人的孩子（名册上记作 unborn，等到了年纪才出来） */
export const isKid = (st: GameState, c: Character) => c.status === 'unborn' && c.born <= yearOf(st.turn);
/** 能不能谈婚论嫁：成年、没有配偶（男子可再纳侧室，另算） */
export function single(st: GameState, c: Character | undefined): boolean {
  if (!living(c) || ageOf(st, c) < ADULT || c.wedTo) return false;
  return !mateOf(st, c);
}
/** 我能替谁做主：自己、儿女、兄弟姊妹，还有帐下的人 */
export function myKin(st: GameState, f: FacId): Character[] {
  const r = st.facs[f]?.ruler, R0 = char(st, r);
  if (!R0) return [];
  const all = st.chars.filter((c) => living(c) && c.id !== R0.id && (c.father === R0.id || c.mother === R0.id || (!!R0.father && c.father === R0.father)) && (c.fac === f || c.fac === 'none') && c.status !== 'captive' && c.status !== 'free');
  return [R0, ...all.sort((a, b) => a.born - b.born)];
}
export const kinWord = (st: GameState, f: FacId, c: Character): string => {
  const R0 = char(st, st.facs[f]?.ruler);
  if (!R0) return '';
  if (c.id === R0.id) return '自己';
  if (c.father === R0.id || c.mother === R0.id) { const L = kidsOf(st, R0.id).filter((x) => isF(x) === isF(c)); return `${'长次三四五六七八九'[L.indexOf(c)] ?? '幼'}${isF(c) ? '女' : '子'}`; }
  if (R0.father && c.father === R0.father) return isF(c) ? (c.born < R0.born ? '姊' : '妹') : c.born < R0.born ? '兄' : '弟';
  if (c.adopted === R0.id) return '义子';
  return '部下';
};

// ———————— 造一个人 ————————
interface Spec { id: string; name: string; sex?: 'f'; born: number; dies?: number; st: number[]; temper?: TemperId; traits?: string[]; house?: string; kinOf?: string; kinFac?: FacId; father?: string; mother?: string; note?: string; art?: string }
function make(o: Spec): Character {
  const [lead, war, wit, pol] = o.st.map(clampS);
  return { id: o.id, name: o.name, sex: o.sex, fac: 'none', status: o.sex ? 'home' : 'active', lead, war, wit, pol, loyalty: 70, loyMod: 10, born: o.born, dies: o.dies ?? o.born + 55 + Math.floor(hash(o.id + 'dies') * 22), traits: o.traits ?? [], temper: o.temper, house: o.house, kinOf: o.kinOf, kinFac: o.kinFac, father: o.father, mother: o.mother, note: o.note, art: o.art };
}

/** 开局：史上女子各归其家，补上母子、夫妻；没有家室的主公配一位夫人 */
export function seedHomes(st: GameState) {
  const y = yearOf(st.turn);
  for (const id of WOMEN_KNOWN) { const c = char(st, id); if (c) c.sex = 'f'; }
  for (const r of LADIES) {
    if (char(st, r.id)) continue;
    const c = make({ id: r.id, name: r.name, sex: 'f', born: r.born, dies: r.dies, st: r.st, temper: r.temper, traits: [...(r.traits ?? [])], house: r.house, kinOf: r.b, father: r.f, mother: r.m, note: r.note });
    c.zz = r.zz; c.yy = r.yy; c.wedTo = r.wedTo; c.hint = r.jun;
    st.chars.push(c);
    if (r.dies < y) c.status = 'dead';
    else if (r.born > y - ADULT) { c.status = 'unborn'; c.debut = r.born + ADULT; continue; }
    const man = r.wed && char(st, r.wed[1]);
    if (r.wed && man && r.wed[0] <= y) { c.spouse = man.id; c.rank = r.wed[2]; c.wedAt = (r.wed[0] - 184) * 4 + 1; }
    if (c.status !== 'dead') settleHome(st, c);
  }
  for (const [id, man, rank, since] of OLD_WED) { const c = char(st, id), m = char(st, man); if (c && living(m) && y - c.born >= ADULT && y >= (since ?? 0)) { c.spouse = man; c.rank = rank; } }
  for (const [kid, mo] of Object.entries(MOTHERS)) { const c = char(st, kid); if (c) c.mother = mo; }
  // 蔡琰没于南匈奴
  const cy = char(st, 'caiyan'), lb = char(st, 'liubao');
  if (y >= 195 && living(cy) && st.facs.xiongnu && lb) { cy.fac = 'xiongnu'; cy.spouse = lb.id; cy.rank = 'con'; cy.note = '流落南匈奴，未能归汉'; cy.loc = undefined; }
  for (const F of Object.values(st.facs)) ensureWife(st, F);
}
/** 女子住在谁家：夫君在哪跟到哪，没有夫君跟父兄 */
function settleHome(st: GameState, c: Character) {
  if (c.status !== 'home') return;
  const near = [char(st, c.spouse), char(st, c.father), char(st, c.kinOf), ...st.chars.filter((x) => x.mother === c.id)].find((x) => living(x) && x.status !== 'home' && (x.fac === 'none' || st.facs[x.fac]?.alive));
  if (near) { c.fac = near.fac; if (near.fac === 'none') c.loc ??= near.loc; else c.loc = undefined; return; }
  if (st.facs[c.fac]?.alive) return;
  c.fac = 'none';
  c.loc ??= c.hint && st.counties.some((x) => x.id === c.hint) ? c.hint : undefined;
}
/** 一家覆灭：记下留在府中的女眷，破城的人要安置她们 */
export function homeFall(st: GameState, f: FacId, by: FacId) {
  for (const c of st.chars) if (c.sex === 'f' && c.status === 'home' && c.fac === f) { st.flags[`fell_${c.id}`] = st.turn; st.flags[`fellby_${c.id}`] = by; if (c.spouse) st.flags[`late_${c.id}`] = c.spouse; }
}
/** 海外人家的名字，从当地常用名里取；汉地和没有国风的部族返回空 */
function farNames(f: string | undefined, girl: boolean): string[] {
  const C = f && TRIBE[f]?.cult ? CULTS[TRIBE[f].cult!] : null;
  if (!C) return [];
  const men = C.men.split(' ');
  return girl ? C.women.split(' ') : /^(ind|tam|ger)$/.test(TRIBE[f!].cult!) ? men.flatMap((a) => C.sur.split(' ').map((b) => a + b)) : men;
}
const farLady = (f: string, k: number) => { const l = farNames(f, true); return l[Math.floor(k * l.length)]; };
/** 史书没提到妻室的主公，补一位夫人（部族外国的写作“某王夫人”） */
function ensureWife(st: GameState, F: Faction) {
  const R0 = char(st, F.ruler), y = yearOf(st.turn);
  if (!F.alive || !living(R0) || R0.sex === 'f' || y - R0.born < 20 || wivesOf(st, R0.id).length || OLD_WED.some(([w, m]) => m === R0.id && (living(char(st, w)) || char(st, w)?.status === 'unborn'))) return;
  const h = (k: string) => hash(R0.id + k), T = TRIBE[F.id];
  const near = HOUSES.filter((x) => county(st, x.jun)?.zhou === county(st, F.capital)?.zhou && x.s !== surnameOf(R0.name));
  const H = near[Math.floor(h('h') * near.length)] ?? HOUSES[Math.floor(h('hh') * HOUSES.length)];
  const c = make({
    id: 'qi_' + R0.id, name: T ? farLady(F.id, h('n')) ?? `${T.chief}夫人` : `${H.s}氏`, sex: 'f', born: R0.born + 1 + Math.floor(h('b') * 7),
    st: [3 + h('l') * 5, 2 + h('w') * 4 + (T ? 4 : 0), 8 + h('i') * 8, 8 + h('p') * 8], house: T ? F.name : `${H.at}${H.s}氏`, kinFac: T ? F.id : undefined, note: `${R0.name}之妻`,
  });
  if (y - c.born < ADULT) c.born = y - ADULT;
  c.spouse = R0.id; c.rank = 'wife'; c.wedAt = st.turn - 20; c.fac = F.id;
  st.chars.push(c);
}

// ———————— 人选 ————————
export type CandKind = 'house' | 'officer' | 'lord' | 'far' | 'kin';
export const CAND: Record<CandKind, { name: string; good: string; bad: string }> = {
  house: { name: '名门', good: '士族亲附，更易征辟名士', bad: '外戚势力增长' },
  officer: { name: '部将之家', good: '其父兄忠诚提高', bad: '其他将领可能不满' },
  lord: { name: '诸侯之家', good: '两家结好，关系稳固', bad: '其仍亲近娘家' },
  far: { name: '外族', good: '带来马匹，日后更易借兵', bad: '部分老臣反对' },
  kin: { name: '本家', good: '以骨肉相许，示以恩遇', bad: '成婚后归于夫家' },
};
/** 一位人选。已在名册上的带 id，还没登场的记下全部底细，成婚时才写进名册 */
export interface Cand { key: string; kind: CandKind; ch: Character; rank3?: number; who: string }
const zhouOf = (st: GameState, jun: string) => county(st, jun)?.zhou;
const femaleName = (s: string, seed: string) => {
  const a = F_NAMES[Math.floor(hash(seed + 'n1') * F_NAMES.length)];
  return s + a;
};
const statRoll = (seed: string, base: number[], span: number) => base.map((b, i) => b + hash(seed + 's' + i) * span);
/** 娘家的门风带出来的脾气和本事 */
function houseGirl(st: GameState, H: House, year: number, slot: number, sex: 'f' | undefined): Cand {
  const per = Math.floor(year / 2), key = `${sex ? 'nvh' : 'zgh'}_${H.jun}_${H.at.length}${HOUSES.indexOf(H)}_${per}`, h = (k: string) => hash(st.seed + key + k);
  const age = ADULT + Math.floor(h('age') * (sex ? 7 : 10));
  const mil = /将|武/.test(H.note), st0 = sex ? (mil ? [6, 7, 7, 7] : [2, 1, 9, 9]) : mil ? [9, 10, 6, 6] : [5, 3, 10, 10];
  const temper = Object.keys(TEMPER)[Math.floor(h('t') * 8)] as TemperId;
  const name = sex ? femaleName(H.s, key) : H.s + '宏安平靖康和泰肃嘉昭彦纂翊震恪质谦隆奋规整充辅弼统基绪'[Math.floor(h('n') * 27)];
  const traits = h('tr') < 0.25 ? [mil ? '勇猛' : h('tr2') < 0.4 ? '治世' : h('tr2') < 0.7 ? '仁德' : '奇谋'] : [];
  return { key, kind: 'house', rank3: H.rank, who: `${H.at}${H.s}氏`, ch: { ...make({ id: key, name, sex, born: year - age, st: statRoll(st.seed + key, st0, 5 + H.rank * 1.5), temper, traits, house: `${H.at}${H.s}氏`, note: H.note }), rank: undefined } };
}
/** 某位将吏待嫁的妹妹或女儿。人是固定的，过几年再看还是她 */
function kinGirl(st: GameState, o: Character): Cand | null {
  if (o.sex === 'f' || hash(o.id + 'sis') > 0.62 || !/^[\u4e00-\u9fff]{2,4}$/.test(o.name) || TRIBE[o.fac]) return null;
  const y = yearOf(st.turn), h = (k: string) => hash(o.id + k), key = 'nvo_' + o.id;
  if (char(st, key)) return null;
  const dau = y - o.born >= 40 && h('d') < 0.6, born = dau ? Math.max(o.born + 20, y - 19 - Math.floor(h('g') * 6)) : o.born + 2 + Math.floor(h('g') * 9);
  const age = y - born;
  if (age < ADULT || age > 34) return null;
  const s = surnameOf(o.name), t = h('t') < 0.4 ? temperOf(o) : (Object.keys(TEMPER)[Math.floor(h('t2') * 8)] as TemperId);
  return { key, kind: 'officer', who: `${o.name}之${dau ? '女' : '妹'}`, ch: make({ id: key, name: femaleName(s, key), sex: 'f', born, st: [o.lead * 0.35 + h('1') * 5, o.war * 0.4 + h('2') * 5, o.wit * 0.45 + 2 + h('3') * 6, o.pol * 0.4 + 3 + h('4') * 6], temper: t, traits: h('q') < 0.2 && o.traits[0] ? [o.traits[0]] : [], house: `${s}氏`, kinOf: o.id, father: dau ? o.id : undefined, note: `${o.name}之${dau ? '女' : '妹'}` }) };
}
/** 某位主公待嫁的妹妹或女儿 */
function lordGirl(st: GameState, F: Faction): Cand | null {
  const o = char(st, F.ruler);
  if (!living(o)) return null;
  const y = yearOf(st.turn), T = TRIBE[F.id], h = (k: string) => hash(o.id + 'l' + k), key = 'nvl_' + F.id + '_' + o.id;
  if (char(st, key)) return null;
  const dau = o.sex === 'f' || (y - o.born >= 38 && h('d') < 0.8), born = dau ? Math.max(o.born + 19, y - 19 - Math.floor(h('g') * 6)) : o.born + 2 + Math.floor(h('g') * 9), age = y - born;
  if (age < ADULT || age > 34) return null;
  const s = surnameOf(o.name);
  const name = T ? farLady(F.id, h('n')) ?? (F.id === 'xiongnu' ? '匈奴居次' : `${T.name}王${dau ? FAR_RANK[Math.floor(h('n') * 3)] : '妹'}`) : femaleName(s, key);
  return { key, kind: T ? 'far' : 'lord', who: T ? `${T.name}王家` : `${o.name}之${dau ? '女' : '妹'}`, ch: make({ id: key, name, sex: 'f', born, st: [(T ? 6 : 3) + h('1') * 6, (T ? 7 : 2) + h('2') * 7, 7 + h('3') * 8, 6 + h('4') * 8], temper: (Object.keys(TEMPER)[Math.floor(h('t') * 8)] as TemperId), traits: T && T.kind === 'qi' ? ['骑将'] : [], house: T ? T.name : `${s}氏`, kinOf: o.id, kinFac: F.id, father: dau && !T ? o.id : undefined, note: T ? `${T.name}王之${dau ? '女' : '妹'}` : `${o.name}之${dau ? '女' : '妹'}` }) };
}
/** 本家待嫁的宗女：没有亲女儿时，族中选一位 */
function clanGirl(st: GameState, f: FacId, slot: number): Cand {
  const R0 = char(st, st.facs[f].ruler)!, y = yearOf(st.turn), key = `nvk_${R0.id}_${Math.floor(y / 3)}_${slot}`, h = (k: string) => hash(key + k), T = TRIBE[f], s = surnameOf(R0.name);
  return { key, kind: 'kin', who: '族中宗女', ch: make({ id: key, name: T ? farLady(f, h('n')) ?? `${T.name}宗女` : femaleName(s, key), sex: 'f', born: y - ADULT - Math.floor(h('a') * 6), st: [3 + h('1') * 5, 2 + h('2') * 5, 7 + h('3') * 7, 7 + h('4') * 7], temper: (Object.keys(TEMPER)[Math.floor(h('t') * 8)] as TemperId), house: T ? facName(st, f) : `${s}氏`, kinOf: R0.id, note: `${R0.name}族女` }) };
}
const onRoll = (st: GameState, ch: Character, kind: CandKind, who: string): Cand => ({ key: ch.id, kind, ch, who });
/** 一等一的本事 */
export const bestOf = (c: Character) => Math.max(c.lead, c.war, c.wit, c.pol);

/** 给 who 说亲，有哪些人选。男子看女家，女子看夫家 */
export function candidates(st: GameState, f: FacId, whoId: string): Cand[] {
  const who = char(st, whoId), F = st.facs[f], R0 = char(st, F?.ruler);
  if (!who || !F || !R0) return [];
  const y = yearOf(st.turn), kin = myKin(st, f).some((c) => c.id === who.id), out: Cand[] = [];
  const cap = county(st, F.capital), mine = new Set(countiesOf(st, f).map((c) => c.jun)), zhou = new Set([...countiesOf(st, f).map((c) => c.zhou), cap?.zhou]);
  const taken = (k: string) => { const c = char(st, k); return !!c && !single(st, c); };
  const kinOf = (a: Character, b: Character) => a.id === b.id || (!!a.father && a.father === b.father) || a.father === b.id || b.father === a.id || a.mother === b.id || b.mother === a.id;
  // 名门：先看自家地面上的，再看同州的
  const hs = HOUSES.filter((x) => (mine.has(x.jun) || zhou.has(zhouOf(st, x.jun))) && x.s !== surnameOf(who.name))
    .map((x) => ({ x, v: (mine.has(x.jun) ? 0 : 1) + hash(`${st.seed}|${Math.floor(y / 2)}|${x.jun}${x.s}`) })).sort((a, b) => a.v - b.v).slice(0, kin ? 4 : 2);
  hs.forEach(({ x }, i) => { const c = houseGirl(st, x, y, i, isF(who) ? undefined : 'f'); if (!taken(c.key)) out.push(c); });
  const officers = st.chars.filter((c) => c.status === 'active' && c.fac === f && c.id !== R0.id && !kinOf(c, R0) && c.id !== who.id);
  const lords = Object.values(st.facs).filter((o) => o.alive && o.id !== f && !o.court && !o.rebel && !apart(st, f, o.id));
  const close = (o: Faction) => Math.abs(rel(st, f, o.id).opinion) + (countiesOf(st, f).some((c) => neighbors(c.id).some((n) => county(st, n).owner === o.id)) ? 60 : 0);
  if (!isF(who)) {
    // 史上女子：待字在家或寡居的
    for (const c of st.chars) {
      if (c.sex !== 'f' || c.status !== 'home' || !single(st, c) || c.id === who.id || kinOf(c, who) || Math.abs(ageOf(st, c) - ageOf(st, who)) > 24) continue;
      const pa = char(st, c.father) ?? char(st, c.kinOf);
      if (c.fac === f) { if (kinOf(c, R0) || c.kinOf === R0.id) { if (!kin) out.push(onRoll(st, c, 'kin', kinWord(st, f, c) || '族女')); } else out.push(onRoll(st, c, living(pa) && pa.fac === f ? 'officer' : 'house', c.house ?? '')); }
      else if (c.fac === 'none') { if (zhou.has(zhouOf(st, c.loc ?? c.hint ?? ''))) out.push(onRoll(st, c, 'house', c.house ?? '')); }
      else if (kin && st.facs[c.fac]?.alive && !apart(st, f, c.fac)) out.push(onRoll(st, c, TRIBE[c.fac] ? 'far' : 'lord', `${facName(st, c.fac)}${pa ? pa.name + '家' : ''}`));
    }
    officers.sort((a, b) => b.lead + b.war + b.wit + b.pol - a.lead - a.war - a.wit - a.pol).slice(0, 26).map((o) => kinGirl(st, o)).filter((c): c is Cand => !!c).slice(0, kin ? 5 : 3).forEach((c) => out.push(c));
    if (kin) {
      lords.filter((o) => !TRIBE[o.id]).sort((a, b) => close(b) - close(a)).slice(0, 7).map((o) => lordGirl(st, o)).filter((c): c is Cand => !!c).slice(0, 4).forEach((c) => out.push(c));
      lords.filter((o) => TRIBE[o.id]).sort((a, b) => close(b) - close(a)).slice(0, 6).map((o) => lordGirl(st, o)).filter((c): c is Cand => !!c).slice(0, 3).forEach((c) => out.push(c));
    } else for (let i = 0; i < 2; i++) { const c = clanGirl(st, f, i); if (!taken(c.key)) out.unshift(c); }
  } else {
    for (const c of officers.filter((x) => !isF(x) && single(st, x) && Math.abs(ageOf(st, x) - ageOf(st, who)) <= 18).sort((a, b) => b.lead + b.war + b.wit + b.pol - a.lead - a.war - a.wit - a.pol).slice(0, 6)) out.push(onRoll(st, c, 'officer', '帐下'));
    for (const o of lords.sort((a, b) => close(b) - close(a)).slice(0, 10)) {
      const L = char(st, o.ruler);
      const men = [L, ...st.chars.filter((c) => c.status === 'active' && c.fac === o.id && L && c.father === L.id)].filter((c): c is Character => living(c) && !isF(c) && ageOf(st, c) >= ADULT && Math.abs(ageOf(st, c) - ageOf(st, who)) <= 24 && !mainWife(st, c.id));
      if (men[0]) out.push(onRoll(st, men[0], TRIBE[o.id] ? 'far' : 'lord', men[0].id === o.ruler ? `${o.name}之主` : `${L!.name}之子`));
    }
  }
  // 同姓不婚；太夫人和年长的不在此列
  const s0 = surnameOf(who.name), han = !TRIBE[f];
  const seen = new Set<string>();
  return out.filter((c) => !seen.has(c.key) && !(han && !TRIBE[c.ch.kinFac ?? ''] && surnameOf(c.ch.name) === s0) && !(isF(c.ch) && (ageOf(st, c.ch) > 42 || st.chars.some((x) => x.mother === c.ch.id && st.facs[x.fac]?.ruler === x.id))) && !!seen.add(c.key));
}
/** 按记下的 key 找回那位人选 */
export const findCand = (st: GameState, f: FacId, who: string, key: string) => candidates(st, f, who).find((c) => c.key === key);

// ———————— 说媒 ————————
export const GIFTS = [{ name: '薄礼', note: '雁一对，帛数匹', k: 0.5 }, { name: '常礼', note: '束帛与鹿皮一对', k: 1 }, { name: '厚聘', note: '黄金百斤，马十二匹', k: 1.8 }] as const;
const BASE_COIN: Record<CandKind, number> = { house: 40, officer: 30, lord: 90, far: 60, kin: 20 };
export const suitCost = (c: Cand, gift: 0 | 1 | 2) => Math.round((BASE_COIN[c.kind] + (c.rank3 ? (c.rank3 - 1) * 20 : 0)) * GIFTS[gift].k);
export const SUIT_DAYS: Record<CandKind, number> = { house: 20, officer: 10, lord: 35, far: 50, kin: 6 };
export interface Odds { p: number; parts: { label: string; v: number }[]; block?: string }
/** 几成把握，一条条列出来 */
export function suitOdds(st: GameState, f: FacId, whoId: string, c: Cand, rank: 'wife' | 'con', gift: 0 | 1 | 2): Odds {
  const who = char(st, whoId)!, F = st.facs[f], parts: Odds['parts'] = [], add = (label: string, v: number) => { if (Math.abs(v) >= 0.005) parts.push({ label, v }); };
  const groom = isF(who) ? c.ch : who, bride = isF(who) ? who : c.ch;
  if ((F.spurn?.[c.key] ?? 0) > st.turn) return { p: 0, parts, block: `近期遭到拒绝，${F.spurn![c.key] - st.turn} 季后可再次提出` };
  if (F.suits?.some((s) => s.who === whoId)) return { p: 0, parts, block: '媒人已经出发，等候答复' };
  if (F.suits?.some((s) => s.key === c.key)) return { p: 0, parts, block: '正在为他人与此家议婚' };
  if (rank === 'wife' && mainWife(st, groom.id)) return { p: 0, parts, block: `${groom.name}已有正室` };
  if (rank === 'con' && wivesOf(st, groom.id).length >= 4) return { p: 0, parts, block: '妻妾已达四人' };
  const other = c.ch.kinFac ?? (c.ch.fac !== f && c.ch.fac !== 'none' ? c.ch.fac : undefined);
  if (c.kind === 'house') {
    add('门第', c.rank3 === 3 ? 0.35 : c.rank3 === 2 ? 0.55 : 0.72);
    add('主公名望', Math.min(0.25, F.prestige / 500));
    add('大义', (F.legit - 50) / 250);
    if (F.rank) add('爵位', F.rank * 0.08);
    const a = F.estates?.shizu?.app ?? 0; add(a >= 0 ? '士族归心' : '士族不满', Math.max(-0.15, Math.min(0.15, a / 300)));
  } else if (c.kind === 'officer') {
    const o = char(st, c.ch.kinOf) ?? char(st, c.ch.father) ?? c.ch;
    add('本方部属', 0.55); add(`${o.name}的忠诚`, (o.loyalty - 50) / 120);
  } else if (c.kind === 'kin') add('由主公决定', 0.9);
  else {
    if (!other || !st.facs[other]?.alive) add('无人可作决定', 0.5);
    else {
      if (atWar(st, f, other)) return { p: 0, parts, block: `正与${facName(st, other)}交战` };
      const r = rel(st, f, other), mateOfRuler = [groom.id, bride.id].includes(st.facs[other].ruler) || myKin(st, f).some((k) => k.id === whoId);
      add('两家相安', c.kind === 'far' ? 0.4 : 0.3); add(r.opinion >= 0 ? '交情' : '旧怨', r.opinion / 130);
      if (r.ally) add('同盟', 0.2);
      if (Object.keys(st.facs).some((e) => st.facs[e].alive && atWar(st, f, e) && atWar(st, other, e))) add('有共同的敌人', 0.12);
      const pw = Math.log2(Math.max(0.2, power(st, f) / Math.max(1, power(st, other)))) * 0.07; add(pw >= 0 ? '本方兵力较强' : '本方兵力较弱', Math.max(-0.2, Math.min(0.2, pw)));
      if (r.kin) add('已为姻亲', -0.1);
      if (!mateOfRuler) add('并非主公骨肉', -0.25);
    }
  }
  if (rank === 'con') add('只许侧室', c.kind === 'lord' ? -0.5 : c.kind === 'far' ? -0.3 : c.rank3 === 3 ? -0.45 : c.kind === 'kin' ? -0.35 : -0.22);
  if (F.coin < suitCost(c, gift)) return { p: 0, parts, block: '钱不足' };
  const t = temperOf(char(st, c.ch.kinOf) ?? c.ch);
  add(GIFTS[gift].name, gift === 0 ? (t === 'tan' ? -0.25 : t === 'gang' ? 0 : -0.1) : gift === 2 ? (t === 'tan' ? 0.25 : t === 'gang' ? 0.02 : 0.14) : 0);
  const gap = Math.abs(ageOf(st, who) - ageOf(st, c.ch)); if (gap > 12) add('年纪不当', -Math.min(0.25, (gap - 12) * 0.02));
  if (bestOf(who) >= 16) add(isF(who) ? '以才学闻名' : '才能出众', 0.08);
  return { p: Math.max(0.03, Math.min(0.97, parts.reduce((s, x) => s + x.v, 0))), parts };
}
/** 这门亲事成了，会带来什么 */
export function suitGains(st: GameState, f: FacId, whoId: string, c: Cand, rank: 'wife' | 'con'): { good: string[]; bad: string[] } {
  const who = char(st, whoId)!, F = st.facs[f], R0 = char(st, F.ruler)!, blood = myKin(st, f).some((k) => k.id === whoId), good: string[] = [], bad: string[] = [];
  const bride = isF(who) ? who : c.ch, groom = isF(who) ? c.ch : who, other = c.kind === 'lord' || c.kind === 'far' ? c.ch.kinFac ?? (c.ch.fac !== f ? c.ch.fac : undefined) : undefined;
  if (groom.id === R0.id && rank === 'wife') { const m = wifeMods(bride); if (Object.keys(m).length) good.push(`持家：${modsText(m)}`); }
  if (c.kind === 'house') { good.push(`士族好感 +${(rank === 'wife' ? 6 : 2) + (c.rank3 ?? 1) * (blood ? 4 : 1)}`); if (isF(who)) good.push(`${groom.name}出仕本方`); if (blood && groom.id === R0.id) bad.push('成为外戚之家，影响力提高'); }
  if (c.kind === 'officer') {
    const pa = isF(who) ? c.ch : char(st, c.ch.kinOf) ?? char(st, c.ch.father);
    if (pa && living(pa) && pa.fac === f) good.push(isF(who) ? `${pa.name}忠诚 +15，长期更高` : blood ? `${pa.name}忠诚 +12，与${groom.name}结为姻亲` : `${pa.name}与${groom.name}结为姻亲`);
    if (blood) bad.push('性情多忌或好名的将领可能不满');
  }
  if (other && st.facs[other]) {
    good.push(`与${facName(st, other)}结为姻亲，好感 +${rank === 'wife' ? 30 : 12}`);
    if (c.kind === 'far') { good.push(`得马 ${isF(who) ? 8 : 5}`); bad.push('士族好感 −6'); }
    bad.push(isF(who) ? `${bride.name}远嫁他方` : '日后与其娘家开战，大义 −10，夫人交情下降');
  }
  if (!blood) good.push(`${who.name}忠诚 +${c.kind === 'kin' ? 12 : 8}`);
  if (rank === 'con') bad.push(isF(who) ? '在夫家为侧室' : '其子为庶出，继承次序在嫡子之后');
  const rivals = groom.fac === f || !isF(who) ? wivesOf(st, groom.id) : [];
  if (rivals.length) bad.push(`${rivals[0].name}可能不满`);
  return { good, bad };
}
/** 遣媒：付聘礼，过些日子有回话 */
export function propose(st: GameState, f: FacId, whoId: string, key: string, rank: 'wife' | 'con', gift: 0 | 1 | 2, now: number): boolean {
  const F = st.facs[f], c = findCand(st, f, whoId, key);
  if (!c) return false;
  const o = suitOdds(st, f, whoId, c, rank, gift);
  if (o.block) return false;
  F.coin -= suitCost(c, gift);
  (F.suits ??= []).push({ who: whoId, key, c, rank, gift, d0: now, due: now + SUIT_DAYS[c.kind], p: o.p });
  return true;
}
export interface SuitEnd { ok: boolean; s: Suit; who: Character; c?: Cand; text: string }
/** 媒人回话。钱已经付过；成了当场定下 */
export function suitTick(st: GameState, f: FacId, now: number): SuitEnd[] {
  const F = st.facs[f], due = F?.suits?.filter((s) => s.due <= now) ?? [];
  if (!due.length) return [];
  F.suits = F.suits!.filter((s) => s.due > now);
  if (!F.suits.length) F.suits = undefined;
  return due.flatMap((s): SuitEnd[] => {
    const who = char(st, s.who), on = char(st, s.key), c = on ? { ...s.c, ch: on } : s.c;
    if (!living(who)) return [];
    if ((on && (!living(on) || !(single(st, on) || (isF(who) && s.rank === 'con')))) || (s.rank === 'wife' && mainWife(st, (isF(who) ? c.ch : who).id))) { F.coin += Math.round(suitCost(c, s.gift) / 2); return [{ ok: false, s, who, c, text: '人事有变，婚事取消，聘礼退还一半' }]; }
    if (lucky(st, s.p)) { wed(st, f, who, c, s.rank); return [{ ok: true, s, who, c, text: `${who.name}与${c.ch.name}成婚` }]; }
    (F.spurn ??= {})[s.key] = st.turn + 4;
    const kin = char(st, c.ch.kinOf);
    if (s.rank === 'con' && kin) feel(st, kin, F.ruler, -10, '仅应允为侧室');
    log(st, `${who.name}求${isF(who) ? '配' : '娶'}${c.who}${c.ch.name}，未成`);
    return [{ ok: false, s, who, c, text: `${c.who}婉言谢绝` }];
  });
}
/** 写进名册 */
function enroll(st: GameState, c: Cand): Character {
  const x = char(st, c.key);
  if (x) return x;
  const n = structuredClone(c.ch);
  st.chars.push(n);
  return char(st, n.id)!;
}
/** 成婚：两个人从此是一家，牵动两边的亲戚 */
export function wed(st: GameState, f: FacId, who: Character, cand: Cand, rank: 'wife' | 'con') {
  const x = enroll(st, cand), [man, woman] = isF(who) ? [x, who] : [who, x], F = st.facs[f], R0 = char(st, F.ruler)!;
  const away = isF(who) && (cand.kind === 'lord' || cand.kind === 'far');
  if (isF(who) && cand.kind === 'house') { man.fac = f; man.status = 'active'; man.loyalty = 75; man.inlaw = R0.id; man.note = `${man.house}子弟，${R0.name}之婿`; }
  tie(st, man, woman, rank);
  const blood = myKin(st, f).some((k) => k.id === who.id);
  // 两家的亲戚
  const pa = char(st, woman.kinOf) ?? char(st, woman.father);
  if (living(pa) && pa.id !== man.id) {
    bothFeel(st, pa, man, 15, '结为姻亲', true);
    if (blood && !isF(who) && pa.fac === f && pa.id !== R0.id) { pa.inlaw = R0.id; pa.loyalty = Math.min(100, pa.loyalty + 12); if (man.id !== R0.id) feel(st, pa, R0, 15, '两家联姻'); }
  }
  if (isF(who) && man.fac === f && man.id !== R0.id) { man.inlaw = R0.id; man.loyalty = Math.min(100, man.loyalty + 15); feel(st, man, R0, 20, '以亲族相许', true); }
  if (!blood && !isF(who)) { feel(st, man, R0, cand.kind === 'kin' ? 25 : 18, cand.kind === 'kin' ? '以宗室女相许' : '促成婚事', true); man.loyalty = Math.min(100, man.loyalty + (cand.kind === 'kin' ? 12 : 8)); if (cand.kind === 'kin') man.inlaw = R0.id; }
  if (cand.kind === 'house' && F.estates?.shizu) F.estates.shizu.app = Math.min(100, F.estates.shizu.app + (rank === 'wife' ? 6 : 2) + (cand.rank3 ?? 1) * (blood ? 4 : 1));
  if (cand.kind === 'officer' && blood) { // 别的大将看着眼热
    const jealous = st.chars.filter((c) => c.status === 'active' && c.fac === f && c.id !== R0.id && c.id !== pa?.id && c.id !== man.id && c.inlaw !== R0.id && ['ji', 'ming'].includes(temperOf(c)) && bestOf(c) >= 15).slice(0, 2);
    for (const j of jealous) { feel(st, j, R0, -8, '偏宠姻亲'); if (pa) feel(st, j, pa, -10, '借姻亲得势'); }
  }
  const other = away ? man.fac : cand.kind === 'lord' || cand.kind === 'far' ? woman.kinFac ?? (woman.fac !== f ? woman.fac : undefined) : undefined;
  if (other && other !== f && st.facs[other]?.alive && blood) {
    const r = rel(st, f, other); r.kin = true; r.opinion = Math.min(100, r.opinion + (rank === 'wife' ? 30 : 12));
    if (cand.kind === 'far') { F.horse += away ? 8 : 5; if (F.estates?.shizu) F.estates.shizu.app -= 6; }
  }
  if (away) { woman.fac = man.fac; if (woman.status === 'active') woman.status = 'home'; }
  F.prestige += cand.rank3 === 3 ? 6 : 2;
  log(st, `${man.name}${rank === 'wife' ? '娶' : '纳'}${cand.kind === 'kin' ? '宗女' : (isF(who) || (woman.name.endsWith('氏') && cand.who.endsWith(woman.name)) || woman.name.startsWith(cand.who) ? '' : cand.who)}${isF(who) || cand.kind === 'kin' || !cand.who.endsWith(woman.name) ? woman.name : cand.who}${rank === 'wife' ? '为妻' : '为侧室'}${other ? `，与${facName(st, other)}结为姻亲` : ''}`);
}
/** 只把两个人系在一处，不动两家的事 */
export function tie(st: GameState, man: Character, woman: Character, rank: 'wife' | 'con') {
  woman.spouse = man.id; woman.rank = rank; woman.wedAt = st.turn; woman.wedTo = undefined;
  if (woman.status !== 'active' && woman.status !== 'captive') { woman.status = 'home'; woman.captor = undefined; }
  woman.fac = man.fac; woman.loc = undefined;
  bothFeel(st, man, woman, 12, '新婚');
  if (rank === 'wife') for (const o of wivesOf(st, man.id)) if (o.id !== woman.id) feel(st, o, woman, -8, '后至而位居其上');
  tale(st, man, `${rank === 'wife' ? '娶' : '纳'}${woman.name}`); tale(st, woman, `${woman.house && woman.house !== woman.name ? '自' + woman.house : ''}归于${man.name}`);
}
/** 离异：她回娘家 */
export function part(st: GameState, woman: Character, why: string) {
  const man = char(st, woman.spouse);
  woman.spouse = undefined; woman.rank = undefined;
  bothFeel(st, man, woman, -30, why);
  const pa = char(st, woman.kinOf) ?? char(st, woman.father);
  if (living(pa)) { feel(st, pa, man, -20, `${woman.name}被遣归`); woman.fac = pa.fac; }
  else if (woman.kinFac && st.facs[woman.kinFac]?.alive) woman.fac = woman.kinFac;
  tale(st, woman, why);
}

// ———————— 电脑和旧入口用的省事办法 ————————
/** 主公把族中女子许给部下（没有亲女儿就选宗女） */
export function giveKin(st: GameState, f: FacId, man: Character) {
  const own = myKin(st, f).filter((c) => isF(c) && single(st, c) && Math.abs(ageOf(st, c) - ageOf(st, man)) <= 15);
  const c = own.length ? onRoll(st, own[0], 'kin', kinWord(st, f, own[0])) : clanGirl(st, f, 0);
  const x = enroll(st, char(st, c.key) && !own.length ? clanGirl(st, f, 1) : c);
  if (x.spouse) return;
  tie(st, man, x, mainWife(st, man.id) ? 'con' : 'wife');
}
/** 两家联姻：各挑一位年貌相当的，成其好事。返回新人 */
export function matchHouses(st: GameState, a: FacId, b: FacId): [Character, Character] | null {
  const men = (f: FacId) => myKin(st, f).filter((c) => !isF(c) && ageOf(st, c) >= ADULT && ageOf(st, c) <= 60);
  for (const [f, g] of [[a, b], [b, a]] as const) {
    const groom = men(f).sort((x, y) => (mainWife(st, x.id) ? 1 : 0) - (mainWife(st, y.id) ? 1 : 0) || ageOf(st, x) - ageOf(st, y))[0];
    const girls = myKin(st, g).filter((c) => isF(c) && single(st, c)).map((c) => onRoll(st, c, 'lord', ''));
    const L = lordGirl(st, st.facs[g]);
    const bride = girls[0] ?? L ?? clanGirl(st, g, 0);
    if (!groom || (char(st, bride.key) && !single(st, char(st, bride.key)))) continue;
    const x = enroll(st, bride);
    x.kinFac = g;
    tie(st, groom, x, mainWife(st, groom.id) ? 'con' : 'wife');
    return [groom, x];
  }
  return null;
}
/** 电脑主公替自己和成年子弟张罗：没有正室的，娶一位合适的 */
function aiMatch(st: GameState, f: FacId) {
  const F = st.facs[f];
  if (F.coin < 60 || rand(st) > 0.12) return;
  const who = myKin(st, f).find((c) => !isF(c) && ageOf(st, c) >= 20 && ageOf(st, c) <= 50 && !mainWife(st, c.id));
  if (!who) return;
  const L = candidates(st, f, who.id).filter((c) => c.kind !== 'far' && c.ch.fac !== st.player && c.ch.kinFac !== st.player).map((c) => ({ c, v: suitOdds(st, f, who.id, c, 'wife', 1) })).filter((x) => !x.v.block && x.v.p >= 0.5);
  const x = L.sort((a, b) => b.v.p + b.c.ch.pol / 40 - a.v.p - a.c.ch.pol / 40)[0];
  if (!x) return;
  F.coin -= suitCost(x.c, 1);
  wed(st, f, who, x.c, 'wife');
}

// ———————— 生儿育女 ————————
const BOY = ['宏', '安', '平', '靖', '康', '和', '泰', '肃', '嘉', '昭', '彦', '翊', '震', '恪', '质', '谦', '隆', '奋', '规', '整', '充', '浚', '辅', '弼', '统', '基', '绪', '延', '衡', '桓', '恢', '勋'];
/** 孩子随谁的姓：母亲是一家之主的随母姓 */
const headOf = (st: GameState, father: Character, mother?: Character) => (mother && st.facs[mother.fac]?.ruler === mother.id ? mother : father);
/** 起名：三个备选，不与家中重名 */
export function babyNames(st: GameState, father: Character, girl: boolean, mother?: Character): string[] {
  const far = farNames(father.fac === 'none' ? mother?.fac : father.fac, girl), s = far.length ? '' : surnameOf(headOf(st, father, mother).name), used = new Set(st.chars.map((c) => c.name)), pool = far.length ? far : girl ? F_NAMES : BOY, out: string[] = [];
  const h0 = Math.floor(hash(`${st.seed}${st.turn}${father.id}`) * pool.length);
  for (let i = 0; i < pool.length && out.length < 3; i++) { const n = s + pool[(h0 + i * 7) % pool.length]; if (!used.has(n) && !out.includes(n)) out.push(n); }
  return out.length ? out : [s + pool[h0]];
}
/** 孩子像父母：每样本事取两人之间，再加一点造化；脾气和特质也会传 */
export function bear(st: GameState, father: Character, mother: Character | undefined, name?: string, girl = rand(st) < 0.5): Character {
  const year = yearOf(st.turn), r = () => rand(st);
  const mix = (a: number, b: number) => clampS((a * 0.55 + b * 0.45) * 0.55 + (3 + r() * 12) * 0.5);
  const m = mother ?? ({ lead: 6, war: 5, wit: 10, pol: 10, traits: [] as string[] } as unknown as Character);
  const c = make({
    id: 'g' + st.nextId++, name: name ?? babyNames(st, father, girl, mother)[0], sex: girl ? 'f' : undefined, born: year, dies: year + 55 + Math.floor(r() * 20),
    st: [mix(father.lead, m.lead), mix(father.war, m.war), mix(father.wit, m.wit), mix(father.pol, m.pol)],
    temper: r() < 0.35 ? temperOf(father) : mother && r() < 0.5 ? temperOf(mother) : (Object.keys(TEMPER)[Math.floor(r() * 8)] as TemperId),
    father: father.id, mother: mother?.id, house: TRIBE[father.fac] ? facName(st, father.fac) : `${surnameOf(headOf(st, father, mother).name)}氏`, note: `${father.name}之${girl ? '女' : '子'}${mother ? `，${mother.name}所出` : ''}`,
  });
  const got = [...father.traits, ...(mother?.traits ?? [])].filter((t) => r() < 0.28);
  c.traits = [...new Set(got)].slice(0, 2);
  c.status = 'unborn'; c.fac = 'none'; c.debut = year + (girl ? ADULT : 16); c.hint = father.fac;
  st.chars.push(c);
  return char(st, c.id)!;
}
export interface Birth { father: Character; mother?: Character; girl: boolean }
/** 每年春天：谁家添丁。玩家家里的先不落名，交回去让他取名 */
export function birthsTick(st: GameState): Birth[] {
  const year = yearOf(st.turn), mine: Birth[] = [];
  const houseOf = (F: Faction): Character[] => {
    const R0 = char(st, F.ruler);
    const top = isF(R0) ? mateOf(st, R0!) : R0; // 女主当家：孩子是她和夫婿的
    if (!R0 || !top) return [];
    if (F.id !== st.player) return [top];
    return [top, ...st.chars.filter((c) => c.status === 'active' && c.fac === F.id && c.id !== top.id && !isF(c) && wivesOf(st, c.id).length > 0)];
  };
  for (const F of Object.values(st.facs)) {
    if (!F.alive || TRIBE[F.id]) continue;
    for (const man of houseOf(F)) {
      if (isF(man) || !living(man)) continue;
      const age = year - man.born, own = man.id === F.ruler || wivesOf(st, man.id).some((w) => w.id === F.ruler), me = F.id === st.player;
      if (age < ADULT || age > 60) continue;
      const kids = st.chars.filter((c) => c.father === man.id && c.status !== 'dead'), sons = kids.filter((c) => !isF(c)).length;
      const cap = me && own ? 9 : me ? 2 : 3;
      if (!me && sons >= 3) continue;
      if (kids.length >= cap + (me ? 0 : 2)) continue;
      const wives = wivesOf(st, man.id).filter((w) => w.status === 'home' || w.status === 'active');
      const can = wives.filter((w) => year - w.born >= ADULT && year - w.born <= 42 && year > yearOf(w.wedAt ?? 0));
      if (!can.length) {
        if (wives.length || me || !own || age < 20 || age > 50 || rand(st) > 0.18) continue; // 没有家室的电脑主公照旧添丁
        const c = bear(st, man, undefined); log(st, `${man.name}得${isF(c) ? '女' : '子'}${c.name}`); continue;
      }
      for (const w of can) {
        const n = kids.filter((c) => c.mother === w.id && c.born <= year).length, p = (own ? 0.2 : 0.1) / (1 + 0.45 * n) * (liking(st, w, man) >= 30 ? 1.35 : liking(st, w, man) < 0 ? 0.4 : 1);
        if (rand(st) >= p) continue;
        const girl = rand(st) < 0.5;
        if (me && own) { mine.push({ father: man, mother: w, girl }); break; }
        const c = bear(st, man, w, undefined, girl);
        if (me) { log(st, `${man.name}得${girl ? '女' : '子'}${c.name}`); feel(st, w, man, 6, '生儿育女'); }
        break;
      }
    }
  }
  return mine;
}
/** 六岁到十七岁：跟着师傅学。一年长进一点，长在师傅最拿手的那一门 */
export function schooling(st: GameState) {
  for (const c of st.chars) {
    if (c.status !== 'unborn' || c.born > yearOf(st.turn) || !c.tutor) continue;
    const age = ageOf(st, c), t = char(st, c.tutor);
    if (age < 6 || !living(t)) continue;
    const k = (['lead', 'war', 'wit', 'pol'] as const).reduce((a, b) => (t[b] > t[a] ? b : a));
    if (c[k] < t[k] && rand(st) < 0.35 + (t[k] - c[k]) * 0.03) c[k] = clampS(c[k] + 1);
    if (age >= 12 && t.traits.length && !c.traits.includes(t.traits[0]) && c.traits.length < 2 && rand(st) < 0.07) c.traits.push(t.traits[0]);
    if (age >= 10 && rand(st) < 0.12) c.temper = temperOf(t);
  }
}
/** 女子长到十八：从此是大人，住在父亲那里 */
export function comeOfAge(st: GameState, c: Character) {
  c.status = 'home';
  const fa = char(st, c.father), mo = char(st, c.mother), up = [fa, mo].find(living);
  c.fac = up ? up.fac : c.hint && st.facs[c.hint]?.alive ? c.hint : 'none';
  settleHome(st, c);
}

// ———————— 内助 ————————
/** 正室持家：擅长什么，家里就得什么好处 */
export function wifeMods(w: Character): Mods {
  const m: Mods = {};
  if (w.pol >= 13) m.coin = Math.min(0.06, (w.pol - 11) * 0.008);
  if (w.wit >= 14) m.scheme = (w.wit - 12) * 0.01;
  if (w.war >= 12) m.moraleRegen = 1;
  if (hasTrait(w, '仁德')) m.order = 2;
  if (hasTrait(w, '治世')) m.grain = 0.03;
  if (hasTrait(w, '奇谋')) m.sci = 0.04;
  if (hasTrait(w, '忠义')) m.loyalty = 2;
  return m;
}
/** 每季：女眷随夫君、父兄搬家；内助、慈母的好处续上；电脑张罗婚事 */
export function homeTick(st: GameState, aiAll = false) {
  for (const c of st.chars) {
    if (c.sex !== 'f' || c.status === 'dead' || c.status === 'unborn') continue;
    const man = char(st, c.spouse), late = man?.name ?? '夫君';
    if (c.spouse && !living(man)) { tale(st, c, `${late}故去`); c.spouse = undefined; c.rank = undefined; }
    if (c.status === 'home') settleHome(st, c);
  }
  for (const F of Object.values(st.facs)) {
    const R0 = char(st, F.ruler);
    if (!F.alive || !R0) continue;
    const w = isF(R0) ? undefined : mainWife(st, R0.id);
    if (w && w.fac === F.id) { const m = wifeMods(w); if (Object.keys(m).length) addBuff(st, F, 'neizhu', `${w.name}持家`, m, 2); }
    const mo = char(st, R0.mother);
    if (living(mo) && mo.fac === F.id && mo.wit + mo.pol >= 24) addBuff(st, F, 'cimu', `${mo.name}在堂`, { loyalty: 2, legit: 0.05 }, 2);
    if ((F.id !== st.player || aiAll) && !isFar(F.id)) aiMatch(st, F.id);
  }
}
/** 每年春天：史上该成亲的，若两人还在一家、都未婚配，便成其好事 */
export function fatedWeds(st: GameState) {
  const y = yearOf(st.turn);
  for (const [id, man, rank, since] of OLD_WED) { const w = char(st, id), m = char(st, man); if (living(w) && living(m) && ageOf(st, w) >= ADULT && y >= (since ?? 0) && !w.spouse && !w.wedAt && w.fac === m.fac && st.facs[st.player]?.ruler !== m.id) tie(st, m, w, mainWife(st, m.id) ? 'con' : rank); }
  for (const r of LADIES) {
    if (!r.wed || y < r.wed[0] || y > r.wed[0] + 6) continue;
    const w = char(st, r.id), m = char(st, r.wed[1]);
    if (!w || !m || !living(m) || m.status === 'captive' || !single(st, w) || w.status !== 'home' || w.wedAt) continue;
    const pa = char(st, r.f) ?? char(st, r.b);
    if (living(pa) && pa.fac !== m.fac && !(pa.fac === 'none' || m.fac === 'none')) continue;
    if (st.facs[m.fac]?.ruler === m.id && m.fac === st.player) continue; // 玩家自己的亲事自己定
    tie(st, m, w, mainWife(st, m.id) ? 'con' : r.wed[2]);
    if (m.fac === st.player) log(st, `${m.name}娶${w.name}`);
  }
}
/** 能不能请她出来做事 */
export function whyServe(st: GameState, id: string): string | null {
  const c = char(st, id), F = c && st.facs[c.fac];
  if (!c || !F || c.status !== 'home' || !isF(c)) return '无效';
  if (F.ruler === id) return '已为一家之主';
  if (bestOf(c) < 11) return '其人无意出仕';
  if (F.legit < 5) return '大义不足';
  return null;
}
/** 许她出来领兵治郡：老臣会摇头 */
export function serve(st: GameState, id: string) {
  if (whyServe(st, id)) return;
  const c = char(st, id)!, F = st.facs[c.fac], R0 = char(st, F.ruler);
  c.status = 'active'; c.loyalty = Math.max(70, c.loyalty); F.legit = Math.max(0, F.legit - 3);
  if (F.estates?.shizu) F.estates.shizu.app -= 5;
  feel(st, c, R0, 20, '获准参与军政', true);
  tale(st, c, '参与军政');
  log(st, `${c.name}开始参与军政，部分老臣反对`);
}
export const goHome = (st: GameState, id: string) => { const c = char(st, id); if (c && isF(c) && c.status === 'active') { c.status = 'home'; feel(st, c, st.facs[c.fac]?.ruler, -12, '被解除军政职务'); } };
