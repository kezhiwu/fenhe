// 性情与交情：谁和谁合得来，谁记着谁的好、记着谁的仇，每一条都有缘由。
// 交情记在“看人的那一位”身上（ch.ties），不写死终身的六年里慢慢淡去；欠下的人情记在 owes，落在别人手里的短处记在 grip。
import { BONDS } from '../../data/bonds';
import { RIVALS } from '../../data/people';
import type { Character, Debt, GameState, TemperId, Tie } from '../core/types';
import { atWar, char, hasTrait, yearOf } from '../core/util';
import { hash } from '../world/map';

// ———————— 性情 ————————
export const TEMPER: Record<TemperId, { name: string; note: string; like: string; hate: string }> = {
  hao: { name: '豪爽', note: '性情豪放，直言不讳', like: '对酌、同猎、名马', hate: '言辞隐晦' },
  jing: { name: '沉静', note: '寡言少语，善于观察', like: '登门、求教、书卷', hate: '喧闹游猎' },
  gang: { name: '刚直', note: '秉公直言，不容私弊', like: '坦诚求教', hate: '私下馈赠与暗中手段' },
  yuan: { name: '圆融', note: '处事圆通，避免得罪他人', like: '各类往来均可接受', hate: '公开冲突' },
  ming: { name: '好名', note: '重视声望与体面', like: '登门拜访、当众求教、授予官爵', hate: '受到冷落' },
  tan: { name: '贪财', note: '重视财货', like: '重礼', hate: '没有实利的承诺' },
  ji: { name: '多忌', note: '言语谨慎，对人多有猜疑', like: '私下对酌、保守秘密', hate: '他人更受信任' },
  yi: { name: '重义', note: '重视恩义，有恩必报', like: '危难相助、共历艰险', hate: '背信弃义' },
};
const FIXED: Record<string, TemperId> = {
  caocao: 'ji', liubei: 'yi', sunce: 'hao', sunquan: 'ji', sunjian: 'hao', yuanshao: 'ming', yuanshu: 'tan', dongzhuo: 'tan', lvbu: 'tan', liubiao: 'ming', liuzhang: 'yuan', liuyan: 'ji', gongsunzan: 'ming', taoqian: 'yuan', mateng: 'hao', hansui: 'ji',
  guanyu: 'yi', zhangfei: 'hao', zhaoyun: 'gang', zhugeliang: 'jing', pangtong: 'ming', fazheng: 'ji', weiyan: 'ming', huangzhong: 'gang', machao: 'hao', masu: 'ming', maliang: 'jing', jiangwei: 'yi', yangyi: 'ji', feiyi: 'yuan', jiangwan: 'jing', liushan: 'yuan', mizhu: 'yi', mifang: 'tan', xushu: 'yi', liyan: 'tan', mengda: 'ji',
  xunyu: 'gang', xunyou: 'jing', guojia: 'hao', jiaxu: 'yuan', chengyu: 'gang', xiahoudun: 'yi', xiahouyuan: 'hao', caoren: 'yi', caohong: 'tan', zhangliao: 'yi', yujin: 'gang', xuchu: 'yi', dianwei: 'yi', simayi: 'ji', caopi: 'ji', caozhi: 'hao', caozhang: 'hao', caoang: 'yi', chenqun: 'gang', manchong: 'gang', zhonghui: 'ji', dengai: 'ming', xuyou: 'tan', chenlin: 'yuan', yangxiu: 'ming', kongrong: 'ming', cuiyan: 'gang',
  zhouyu: 'ming', lusu: 'hao', lvmeng: 'yi', luxun: 'jing', zhangzhao: 'gang', ganning: 'hao', taishici: 'yi', huanggai: 'gang', zhoutai: 'yi', zhugejin: 'yuan', zhugeke: 'ming', chengpu: 'ming', lingtong: 'yi', yufan: 'gang',
  tianfeng: 'gang', jushou: 'gang', shenpei: 'gang', guotu: 'ji', fengji: 'ji', zhanghe: 'jing', yanliang: 'ming', wenchou: 'hao', chengong: 'gang', gaoshun: 'yi', caimao: 'tan', kuaiyue: 'yuan', zhangsong: 'ming', zhangrang: 'tan', zhaozhong: 'tan', wangyun: 'gang', caiyong: 'jing', luzhi: 'gang', huangfusong: 'yi', menghuo: 'yi', shamoke: 'hao', zhangjiao: 'jing', diaochan: 'yi', zhurong: 'hao', beimihu: 'jing',
};
const ALL: TemperId[] = ['hao', 'jing', 'gang', 'yuan', 'ming', 'tan', 'ji', 'yi'];
/** 各人的命，按名字算出来的，算一次就够 */
const LOT = new Map<string, number>();
/** 此人的性情：史上有名的写定，其余看特质，再不然凭各人的命 */
export function temperOf(ch: Character): TemperId {
  if (ch.temper) return ch.temper;
  const f = FIXED[ch.id];
  if (f) return f;
  let h = LOT.get(ch.id);
  if (h === undefined) LOT.set(ch.id, (h = hash(ch.id + 'xq')));
  if (hasTrait(ch, '忠义') || hasTrait(ch, '仁德')) return h < 0.6 ? 'yi' : 'gang';
  if (hasTrait(ch, '骄傲')) return 'ming';
  if (hasTrait(ch, '野心') || hasTrait(ch, '多疑')) return h < 0.7 ? 'ji' : 'ming';
  if (hasTrait(ch, '勇猛')) return h < 0.5 ? 'hao' : h < 0.75 ? 'yi' : 'ming';
  if (hasTrait(ch, '治世') || hasTrait(ch, '奇谋')) return (['jing', 'yuan', 'gang', 'ming'] as TemperId[])[Math.floor(h * 4)];
  return ALL[Math.floor(h * ALL.length)];
}
/** 合不合得来 */
const FIT: Partial<Record<string, number>> = {
  'hao|hao': 10, 'hao|yi': 10, 'yi|yi': 12, 'jing|jing': 8, 'gang|yi': 8, 'gang|jing': 5, 'jing|yuan': 5, 'yuan|yuan': 5, 'tan|yuan': 5, 'ming|yuan': 5,
  'hao|ji': -10, 'gang|tan': -12, 'gang|yuan': -6, 'gang|ji': -10, 'ming|ming': -10, 'ji|ji': -12, 'ji|ming': -8, 'hao|jing': -5, 'tan|yi': -8, 'gang|gang': -4, 'tan|tan': -5,
};
const fit = (a: Character, b: Character) => { const x = temperOf(a), y = temperOf(b); return FIT[x < y ? `${x}|${y}` : `${y}|${x}`] ?? 0; };

// ———————— 看法 ————————
const FADE = 24; // 六年
/** 这条看法如今还剩多少 */
export const weight = (st: GameState, t: Tie) => (t.keep ? t.v : t.v * Math.max(0, 1 - (st.turn - t.t) / FADE));
/** a 对 b 添一条看法。同一缘由不重记，只把分量加深、日子拨新 */
export function feel(st: GameState, a: Character | undefined, b: Character | string | undefined, v: number, why: string, keep = false) {
  const to = typeof b === 'string' ? b : b?.id;
  if (!a || !to || a.id === to || a.status === 'dead' || !v) return;
  const L = (a.ties ??= []);
  const o = L.find((x) => x.to === to && x.why === why);
  if (o) { const w = weight(st, o); o.v = Math.sign(v) * Math.min(Math.abs(v) * 1.6, Math.abs(w + v)); o.t = st.turn; o.keep ||= keep; return; }
  L.push({ to, v, why, t: st.turn, keep: keep || undefined });
  if (L.length > 16) { // 记不下了，忘掉最淡的一条
    const i = L.reduce((m, x, k) => (Math.abs(weight(st, x)) < Math.abs(weight(st, L[m])) ? k : m), 0);
    L.splice(i, 1);
  }
}
/** 两人互相添一条 */
export const bothFeel = (st: GameState, a: Character | undefined, b: Character | undefined, v: number, why: string, keep = false) => { feel(st, a, b, v, why, keep); feel(st, b, a, v, why, keep); };
/** 只算记下来的那些事 */
export const deedsSum = (st: GameState, a: Character, to: string) => (a.ties ?? []).reduce((s, x) => (x.to === to ? s + weight(st, x) : s), 0);

const FOES = new Map<string, Set<string>>();
for (const [a, b] of RIVALS) for (const [x, y] of [[a, b], [b, a]]) { const s = FOES.get(x); if (s) s.add(y); else FOES.set(x, new Set([y])); }
const isRival = (st: GameState, a: string, b: string) => !!FOES.get(a)?.has(b) && !st.flags[`reconciled_${[a, b].sort().join('_')}`];
interface View { v: number; parts: { label: string; v: number; keep?: boolean }[] }
/** a 怎么看 b，一条条列明白 */
export function view(st: GameState, a: Character, b: Character): View {
  const p: View['parts'] = [];
  const add = (label: string, v: number, keep = true) => { if (Math.round(v)) p.push({ label, v: Math.round(v), keep }); };
  if (a.father === b.id || b.father === a.id) add('父子', 35);
  else if (a.mother === b.id || b.mother === a.id) add('母子', 40);
  else if (a.father && a.father === b.father) add(a.mother && b.mother && a.mother !== b.mother ? '异母手足' : '手足', a.mother && b.mother && a.mother !== b.mother ? 8 : 20);
  if (a.spouse === b.id || b.spouse === a.id) add('夫妻', (a.sex === 'f' ? a : b).rank === 'con' ? 15 : 22);
  else if (a.sex === 'f' && b.sex === 'f' && a.spouse && a.spouse === b.spouse) add('同事一夫', temperOf(a) === 'ji' ? -30 : temperOf(a) === 'yi' || temperOf(a) === 'yuan' ? -4 : -14);
  if (a.sworn === b.id || b.sworn === a.id || (a.sworn && a.sworn === b.sworn)) add('结义', 45);
  if (a.adopted === b.id || b.adopted === a.id) add('义父子', 25);
  if (a.inlaw === b.id || b.inlaw === a.id) add('姻亲', 12);
  if (a.regent === b.id || b.regent === a.id) add('受托之重', 20);
  if (a.tutor === b.id || b.tutor === a.id) add('师生', 20);
  if (isRival(st, a.id, b.id)) add('素来不和', -35);
  if (st.facs[a.fac]?.ruler === b.id && a.status === 'active') add('君臣之分', (a.loyalty - 55) / 3);
  add('性情' + (fit(a, b) > 0 ? '相投' : '不合'), fit(a, b));
  if (a.fac !== b.fac && a.fac !== 'none' && b.fac !== 'none' && atWar(st, a.fac, b.fac)) add('各为其主', -10);
  for (const x of a.ties ?? []) if (x.to === b.id) add(x.why, weight(st, x), !!x.keep);
  return { v: Math.max(-100, Math.min(100, p.reduce((s, x) => s + x.v, 0))), parts: p };
}
export const liking = (st: GameState, a: Character, b: Character) => view(st, a, b).v;
export const tieName = (v: number) => (v >= 70 ? '生死之交' : v >= 40 ? '知交' : v >= 15 ? '相善' : v > -15 ? '泛泛' : v > -40 ? '不睦' : '仇隙');
/** 同在一家的人里，与此人最好和最坏的几位 */
export function circle(st: GameState, ch: Character, n = 4): { good: { c: Character; v: number }[]; bad: { c: Character; v: number }[] } {
  const ids = new Set([...(ch.ties ?? []).map((t) => t.to), ...st.chars.filter((c) => c.status !== 'dead' && c.status !== 'unborn' && c.fac === ch.fac && c.fac !== 'none').map((c) => c.id)]);
  ids.delete(ch.id);
  const L = [...ids].map((i) => char(st, i)).filter((c): c is Character => !!c && c.status !== 'dead' && c.status !== 'unborn').map((c) => ({ c, v: liking(st, ch, c) }));
  return { good: L.filter((x) => x.v >= 15).sort((a, b) => b.v - a.v).slice(0, n), bad: L.filter((x) => x.v <= -15 && view(st, ch, x.c).parts.some((p) => p.v < 0 && !p.label.startsWith('性情'))).sort((a, b) => a.v - b.v).slice(0, n) };
}
/** 有没有渊源：血亲、姻亲、结义、师生、君臣。没有渊源、也没有旧事的，再投脾气也到不了知交 */
const bound = (st: GameState, a: Character, b: Character) => a.father === b.id || b.father === a.id || a.mother === b.id || b.mother === a.id || (!!a.father && a.father === b.father)
  || a.spouse === b.id || b.spouse === a.id || a.sworn === b.id || b.sworn === a.id || (!!a.sworn && a.sworn === b.sworn) || a.adopted === b.id || b.adopted === a.id
  || a.inlaw === b.id || b.inlaw === a.id || a.regent === b.id || b.regent === a.id || a.tutor === b.id || b.tutor === a.id || st.facs[a.fac]?.ruler === b.id;
/** 最要好的那位知交（交情四十以上），没有就算了 */
export function confidant(st: GameState, ch: Character): Character | undefined {
  const tied = new Set((ch.ties ?? []).map((t) => t.to));
  let best: Character | undefined, top = 39.999;
  const look = (c: Character | undefined) => { if (!c || c === ch || c.status === 'dead' || c.status === 'unborn') return; const v = liking(st, ch, c); if (v > top) { top = v; best = c; } };
  for (const id of tied) look(char(st, id));
  if (ch.fac !== 'none') for (const c of st.chars) if (c.fac === ch.fac && !tied.has(c.id) && bound(st, ch, c)) look(c);
  return best;
}
/** 心里记恨到不能同列的同僚（史上不和的由 court.ts 另算） */
export const feudsOf = (st: GameState, ch: Character): Character[] => [...new Set((ch.ties ?? []).filter((t) => t.v < 0).map((t) => t.to))]
  .map((i) => char(st, i)).filter((x): x is Character => !!x && x.status === 'active' && x.fac === ch.fac && ch.fac !== 'none' && st.facs[ch.fac]?.ruler !== x.id && liking(st, ch, x) <= -30);

/** 开局的旧交旧怨。人后来才出仕的，到登场那年再补 */
export function seedBonds(st: GameState) {
  const y = yearOf(st.turn), by = new Map<string, Character>();
  for (const c of st.chars) if (!by.has(c.name) || by.get(c.name)!.status === 'dead') by.set(c.name, c);
  for (const [i, [an, bn, v, why, at, one]] of BONDS.entries()) {
    const a = by.get(an), b = by.get(bn);
    if (at > y || st.flags[`bd${i}`] || !a || !b || [a, b].some((c) => c.status === 'dead' || c.status === 'unborn')) continue;
    if (at > st.t0 / 4 + 184 && a.fac !== b.fac) continue; // 开局以后的事，得两人真在一处才会发生
    st.flags[`bd${i}`] = 1;
    feel(st, a, b, v, why, true);
    if (!one) feel(st, b, a, v, why, true);
  }
}

// ———————— 人情 ————————
export function owe(st: GameState, who: Character | undefined, to: Character | undefined, why: string) {
  if (!who || !to || who.id === to.id) return;
  const L = (who.owes ??= []);
  const o = L.find((d) => d.to === to.id);
  if (o) { o.why = why; o.t = st.turn; return; }
  L.push({ to: to.id, why, t: st.turn });
  if (L.length > 4) L.shift();
}
export const debtTo = (who: Character | undefined, to: string | undefined): Debt | undefined => (to ? who?.owes?.find((d) => d.to === to) : undefined);
export function repay(who: Character, to: string) { who.owes = who.owes?.filter((d) => d.to !== to); if (!who.owes?.length) who.owes = undefined; }

// ———————— 短处 ————————
export const SECRETS: Record<string, { name: string; note: string }> = {
  tanmo: { name: '贪墨军粮', note: '仓中存粮较账目短少三成' },
  tongdi: { name: '私通外敌', note: '长期与敌方暗通书信' },
  maogong: { name: '冒领军功', note: '所报首级实为部下小校斩获' },
  nihu: { name: '隐匿户口', note: '家中荫庇的客户为上报数目的十倍' },
  jiuzhu: { name: '心怀旧主', note: '每逢朔望，仍向旧主所在方向遥拜' },
  xianhai: { name: '构陷同僚', note: '昔日诬告同僚的匿名文书出自其手' },
  sibing: { name: '私藏甲兵', note: '田庄的地窖里，藏着三百领甲' },
};
const SID = Object.keys(SECRETS);
/** 此人有没有见不得人的事。人人天生注定，查得出来才算数 */
export function secretOf(ch: Character): string | null {
  if (ch.sex === 'f' || hasTrait(ch, '忠义') || ch.status === 'unborn') return null;
  const t = temperOf(ch), h = hash(ch.id + 'bb');
  const p = t === 'tan' ? 0.75 : t === 'ji' ? 0.5 : hasTrait(ch, '野心') ? 0.6 : t === 'gang' || t === 'yi' ? 0.12 : 0.3;
  if (h >= p) return null;
  if (t === 'tan') return h < p / 2 ? 'tanmo' : 'nihu';
  return SID[Math.floor((h / p) * SID.length)];
}

/** 新来的一季：淡得看不出的旧事忘掉 */
export function fadeTies(st: GameState) {
  for (const c of st.chars) {
    if (!c.ties) continue;
    if (c.status === 'dead') { c.ties = undefined; continue; }
    c.ties = c.ties.filter((t) => t.keep || Math.abs(weight(st, t)) >= 1);
    if (!c.ties.length) c.ties = undefined;
  }
}
/** 某人死于某家之手：至交记下这笔账 */
export function mourn(st: GameState, dead: Character, by: Character | undefined, how: string) {
  if (!by) return;
  for (const c of st.chars) {
    if (c.status === 'dead' || c.status === 'unborn' || c.id === dead.id || c.id === by.id) continue;
    if (!(c.ties?.some((t) => t.to === dead.id && t.v > 0) || c.spouse === dead.id || dead.spouse === c.id || c.father === dead.id || dead.father === c.id || c.sworn === dead.id || dead.sworn === c.id)) continue;
    const v = liking(st, c, dead);
    if (v < 35) continue;
    feel(st, c, by, -Math.min(60, 15 + v * 0.5), how, v >= 60);
    if (c.status === 'active' && st.facs[c.fac]?.ruler === by.id) c.loyalty = Math.max(0, c.loyalty - v * 0.3);
  }
}
