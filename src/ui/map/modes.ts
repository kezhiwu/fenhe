// 图式：换一种法子看天下。每一种在 MODES 里登记一笔：归哪一组、图标、名字、快捷键、怎么画。
// 整张图照它算一遍（survey.ts），地块（Ground.tsx）、城名底下的数（Figures.tsx）、菜单和图例（app/MapModes.tsx）都用算好的那一份；指着一城时说什么，看 app/mapTip.ts。
// 添一种图式：MapMode 里添个名字，MODES 里添一条。
// 颜色守三条：有大小的，一种颜色由浅到深；有好坏的，坏的偏红、好的偏青、寻常的近纸色；分类的，图上另写着字，不单靠颜色。
import { SITE_SPHERE } from '../../data/sites';
import { sphereOf } from '../../data/tribes';
import { armyById } from '../../engine/core/armies';
import { TERRAIN } from '../../engine/core/content';
import { WARY } from '../../engine/core/rules';
import { GOOD_IDS, GOODS } from '../../engine/core/tradedata';
import type { County, FacId, GameState, Terrain } from '../../engine/core/types';
import { big, dqm, men, monthly, q, qm, sgn } from '../../engine/core/units';
import { atWar, claimed, county, govOf, junSites, rel } from '../../engine/core/util';
import { demandAt, supplyMap } from '../../engine/econ/supply';
import { devOf, tierOf, TIERS } from '../../engine/econ/tier';
import { netOut } from '../../engine/econ/yields';
import { apart, power } from '../../engine/world/facts';
import { garrison, recruitLimit } from '../../engine/world/field';
import { friendly, visibleSet } from '../../engine/world/fog';
import { holdOf, tameLeft, whyNoLevy } from '../../engine/world/hold';
import { gradeOf, liegeOf, MOODS, strayOf } from '../../engine/world/liege';
import { neighbors } from '../../engine/world/map';
import { depth, sees } from '../../engine/world/ring';
import { rivalry } from '../../engine/world/rival';
import { bound, heeds, netOn, waryOf } from '../../engine/world/wary';
import { landName } from '../kit/words';
import { tint, wash } from './geo';
import { facColor, type MapMode, type Sel } from './parts';

/** 图例的一格。bar：底色之外的斜纹；idle：只作说明（商路、奇观），不对应哪一类地块 */
export interface Key { t: string; c?: string; bar?: string; idle?: boolean }
/** 一处地方画成什么样。k：图例里第几格，−1 是不在图例里；fill：不照图例的底色；bar：斜纹；num：写在城名底下 */
export interface Spot { k: number; fill?: string; bar?: string; num?: string }
export interface Look {
  keys: Key[];
  of: (c: County) => Spot;
  /** 图上的数是什么 */
  title?: string;
  /** 一家一个的（好感、戒心），写在治所底下；镜头拉远以后写在势力名底下 */
  tag?: (f: FacId) => string | undefined;
  /** 一州一个的，写在州名底下；有它就把州名写重，势力名收起来 */
  zone?: (zhou: string) => string | undefined;
  /** 图例各格不论图上有没有，都列出来 */
  all?: boolean;
}
export type Group = 'land' | 'ties' | 'home' | 'war';
export const GROUPS: [Group, string][] = [['land', '疆域'], ['ties', '邦交'], ['home', '内政'], ['war', '军务']];
/** say：这一种画的是什么；view：照所选那一家的眼光画，没选就是本方；hot：电脑上的快捷键 */
interface Mode { g: Group; icon: string; name: string; hot?: string; view?: boolean; say: string; look: (st: GameState, f: FacId) => Look }

// ———————— 底色 ————————
const NONE = '#E0D6BE', PLAIN = '#EFE6D0', UNKNOWN = '#D8CEB8';
const BAD = ['#A8372B', '#DE9478'], GOOD = ['#9CC7B0', '#3F8577'], FAIR = '#EDE4CE';
/** 由坏到好五档 */
const TONE = [...BAD, FAIR, ...GOOD];
/** 出了岔子的地方：浅底红斜纹，分不清红绿的人也认得出 */
const ILL = { c: '#F0CDB9', bar: '#A8372B' };
const AMBER = '#F0C75C', RUST = '#D9743F', BLOOD = '#8E1F1B', GOLD = '#B8862B', SLATE = '#4F7FA8', GREY = '#A79E8E';
const RAMP = {
  pop: ['#F2E2C2', '#DDB884', '#C08E5E', '#976440', '#6B442C'],
  dev: ['#ECE4C4', '#C1D08D', '#97B567', '#6B944F', '#456F37'],
  coin: ['#F4E6B8', '#E6C76C', '#CDA046', '#A6782C', '#77541D'],
  grain: ['#F1E9C0', '#D5D27F', '#AFB554', '#83913B', '#596A27'],
  fort: ['#E6E8E3', '#B2C2CC', '#86A0B3', '#5B7B95', '#385872'],
  food: ['#E9E7CB', '#BCCB9A', '#8FAB77', '#638A5A', '#3F663E'],
};
const LANDS: Record<Terrain, string> = { plain: '#F4EABF', river: '#A9D07A', hills: '#B9743C', mountain: '#6B5A4E', forest: '#3F7A55', marsh: '#7FC4BE', coast: '#5684BE', steppe: '#CDB93A', desert: '#E9A984' };

// ———————— 分档 ————————
/** 从几到几。cut 从小到大 */
const spans = (cut: number[], say: (v: number) => string) => [cut[0] < 0 ? `${say(cut[0])}以下` : `不足${say(cut[0])}`, ...cut.slice(1).map((v, i) => `${say(cut[i])}至${say(v)}`), `${say(cut[cut.length - 1])}以上`];
const step = (cut: number[], v: number) => { let i = 0; while (i < cut.length && v >= cut[i]) i++; return i; };
/** 几档用几种颜色：不足五档的，隔着取 */
const shades = (ramp: string[], n: number) => Array.from({ length: n }, (_, i) => ramp[n < 2 ? 2 : Math.round((i * (ramp.length - 1)) / (n - 1))]);
const NICE = [1, 1.5, 2, 3, 4, 5, 6, 8, 10];
const nice = (v: number) => { const e = 10 ** Math.floor(Math.log10(v)); return NICE.reduce((a, b) => (Math.abs(b - v / e) < Math.abs(a - v / e) ? b : a)) * e; };
/** 开局时人少地薄，几十年后翻几番，分界不能写死：照眼下各地的多少取四处分界，修成整数，挤在一起的并掉 */
export function cutsOf(vals: number[]): number[] {
  const L = vals.filter((v) => v > 0).sort((a, b) => a - b), top = L[L.length - 1] ?? 0, out: number[] = [];
  const add = (v: number) => { if (v > (out[out.length - 1] ?? L[0] ?? 0) && v <= top) out.push(v); };
  for (const p of [0.25, 0.5, 0.75, 0.92]) if (L.length) add(nice(L[Math.floor(p * (L.length - 1))]));
  if (out.length < 4) add(nice(((out[out.length - 1] ?? 0) + top) / 2)); // 大半挤在低处的（人口），上头再分一档
  return out;
}
/** 一座城一个数：照多少着色，城名底下写数。below：小于零的另作一格 */
function graded(st: GameState, f: FacId, title: string, ramp: string[], val: (c: County) => number, num: (c: County) => string, below?: Key): Look {
  const of = new Map(st.counties.map((c) => [c.id, val(c)])), home = sphereOf(f);
  const cut = cutsOf(st.counties.filter((c) => (SITE_SPHERE[c.id] ?? 'han') === home).map((c) => of.get(c.id)!)), tone = shades(ramp, cut.length + 1), d = below ? 1 : 0;
  return {
    title, all: true, keys: [...(below ? [below] : []), ...(cut.length ? spans(cut, big) : ['不分高下']).map((t, i) => ({ t, c: tone[i] }))],
    of: (c) => { const v = of.get(c.id)!; return below && v < 0 ? { k: 0, bar: below.bar, num: num(c) } : { k: step(cut, v) + d, num: num(c) }; },
  };
}

// ———————— 几样要先问的 ————————
/** 占据之地：底色是占着的人，斜纹是原主 */
const heldBar = (st: GameState, c: County) => (holdOf(st, c) === 'held' ? facColor(st, c.held!.of) : undefined);
/** 以谁的眼光看：选中的那一家（城、郡、军团都算其主人），没选就是本方。相距过远、尚未通使的，看不到它的邦交 */
export function eyeOf(st: GameState, sel: Sel): FacId {
  const me = st.player, f = !sel ? me : sel.kind === 'fac' ? sel.id : sel.kind === 'army' ? armyById(st, sel.id)?.fac : county(st, sel.id)?.owner, F = f ? st.facs[f] : undefined;
  return F?.alive && F.id !== me && !apart(st, me, F.id) ? F.id : me;
}
/** 一家算一次的东西 */
function perRealm<T>(make: (f: FacId) => T): (f: FacId) => T {
  const m = new Map<FacId, T>();
  return (f) => { if (!m.has(f)) m.set(f, make(f)); return m.get(f)!; };
}
/** 自家的地方染自家的颜色，无主的、没通使的各有一色；都不是才往下问 */
const aside = (st: GameState, f: FacId, o: FacId): Spot | null => (o === f ? { k: -1, fill: tint(facColor(st, f), 0.3) } : o === 'none' ? { k: -1, fill: NONE } : apart(st, f, o) ? { k: -1, fill: UNKNOWN } : null);

/** 两家的名分，次序就是图例的次序。先看交战，再看主从、盟约、宿敌、停战、姻亲 */
export const TIES: Key[] = [{ t: '交战', c: '#A8372B' }, { t: '附庸', c: '#2F7F86' }, { t: '宗主', c: '#4F4378' }, { t: '同盟', c: '#8CC28A' }, { t: '宿敌', c: '#D98B2B' }, { t: '停战', c: '#7F7868' }, { t: '姻亲', c: '#DFA3BE' }, { t: '尚未通使', c: UNKNOWN }];
export function tieOf(st: GameState, f: FacId, o: FacId): number {
  const r = rel(st, f, o);
  if (atWar(st, f, o)) return 0;
  if (st.facs[o]?.overlord === f) return 1;
  if (st.facs[f]?.overlord === o) return 2;
  if (r.ally) return 3;
  if (rivalry(st, f, o)) return 4;
  if (r.truce > 0) return 5;
  if (r.kin) return 6;
  return apart(st, f, o) ? 7 : -1;
}

/** 州郡图的底色：六种颜色，挨着的两州不同色 */
let ZHOU: Map<string, string> | null = null;
function zhouColor(st: GameState): Map<string, string> {
  if (ZHOU) return ZHOU;
  const HUES = ['#D2A84E', '#7FB069', '#5F86B8', '#C9705F', '#B79BD0', '#4E9A94'], near = new Map<string, Set<string>>(), out = new Map<string, string>();
  for (const c of st.counties) { let s = near.get(c.zhou); if (!s) near.set(c.zhou, (s = new Set())); for (const n of neighbors(c.id)) { const z = county(st, n).zhou; if (z !== c.zhou) s.add(z); } }
  for (const [z, s] of [...near].sort((a, b) => b[1].size - a[1].size)) { const used = new Set([...s].map((x) => out.get(x))); out.set(z, HUES.find((h) => !used.has(h)) ?? HUES[out.size % HUES.length]); }
  return (ZHOU = out);
}

export const MODES: Record<MapMode, Mode> = {
  // ———— 疆域 ————
  owner: { g: 'land', icon: 'legit', name: '势力', hot: 'Q', say: '各色代表各方疆域。斜纹为占据之地，斜纹之色为原主。', look: (st) => {
    const by = perRealm((f) => (f === 'none' ? '#E8E0CB' : wash(facColor(st, f), f === st.player ? 0.5 : 0.58, 0.85)));
    return { keys: [], of: (c) => ({ k: -1, fill: by(c.owner), bar: heldBar(st, c) }) };
  } },
  hold: { g: 'land', icon: 'flag', name: '归属', hot: 'W', say: '本方各地的名分：已治、编户中、占据，以及故土与宣称之地所在。', look: (st) => {
    const me = st.player, mine = new Set([...st.facs[me].claims, ...Object.keys(st.facs[me].forged ?? {})].filter((j) => claimed(st, me, j)));
    return {
      keys: [{ t: '已治', c: '#8FBF8A' }, { t: '编户中', c: AMBER }, { t: '占据', c: RUST }, { t: '民变将起', c: BLOOD }, { t: '故土在他方', c: SLATE }, { t: '宣称之地', c: '#A5BEDD' }],
      of: (c) => {
        const h = holdOf(st, c), riot = Math.round(c.riot ?? 0);
        if (c.owner === me) return { k: riot >= 60 ? 3 : h === 'held' ? 2 : h === 'new' ? 1 : 0, bar: heldBar(st, c), num: riot >= 30 ? `民变${riot}` : h === 'new' ? `余${tameLeft(st, c)}季` : undefined };
        if (c.core === me || c.held?.of === me) return { k: 4, bar: heldBar(st, c) };
        return mine.has(c.jun) ? { k: 5, bar: heldBar(st, c) } : { k: -1, fill: c.owner === 'none' ? NONE : PLAIN, bar: heldBar(st, c) };
      },
    };
  } },
  liege: { g: 'land', icon: 'merge', name: '附庸', say: '附庸以宗主之色标出，斜纹标明离心的程度，数字为离心。', look: (st) => {
    const over = new Set(Object.keys(st.facs).map((s) => liegeOf(st, s))), stray = perRealm((s) => Math.round(strayOf(st, s))), BARS = [undefined, AMBER, RUST, BLOOD], me = facColor(st, st.player);
    return {
      title: '附庸之离心',
      keys: [{ t: '宗主', c: tint(me, 0.1) }, ...MOODS.map((t, i): Key => ({ t, c: tint(me, 0.5), bar: BARS[i] })), { t: '朝廷之臣', c: '#E6D7A8' }],
      of: (c) => {
        const o = liegeOf(st, c.owner), F = st.facs[c.owner];
        if (o) { const g = gradeOf(stray(c.owner)); return { k: 1 + g, fill: tint(facColor(st, o), 0.5), bar: BARS[g] }; }
        if (over.has(c.owner)) return { k: 0, fill: tint(facColor(st, c.owner), 0.1) };
        return F?.overlord && st.facs[F.overlord]?.court ? { k: 5 } : { k: -1, fill: c.owner === 'none' ? NONE : PLAIN };
      },
      tag: (f) => (liegeOf(st, f) ? String(stray(f)) : undefined),
    };
  } },
  zhou: { g: 'land', icon: 'county', name: '州郡', say: '各州以颜色区分，深色为本方全郡据有之地。州名之下为本方所据郡数。', look: (st) => {
    const me = st.player, hue = zhouColor(st), had = new Map<string, [number, number]>();
    const whole = new Map<string, [number, number]>();
    for (const c of st.counties) if (!had.has(c.jun)) {
      const L = junSites(st, c.jun), n = L.filter((x) => x.owner === me).length, z = whole.get(c.zhou) ?? [0, 0];
      had.set(c.jun, [n, L.length]); whole.set(c.zhou, [z[0] + (n === L.length ? 1 : 0), z[1] + 1]);
    }
    return {
      title: '本方所据',
      keys: [{ t: '全郡在手', c: '#8A8071' }, { t: '据有其中', c: '#B9AF9D' }, { t: '他方之地', c: '#DCD3C0' }],
      of: (c) => {
        const [n, all] = had.get(c.jun)!, k = c.owner !== me ? 2 : n === all ? 0 : 1;
        return { k, fill: tint(hue.get(c.zhou)!, [0, 0.4, 0.68][k]), num: c.id === c.jun && n > 0 && n < all ? `${n}/${all}` : undefined };
      },
      zone: (z) => { const [n, all] = whole.get(z) ?? [0, 0]; return n ? `${n}/${all}郡` : undefined; },
    };
  } },
  terrain: { g: 'land', icon: 'terrain', name: '地形', say: '各地地形，以及守城一方的加成。', look: () => {
    const ids = Object.keys(TERRAIN) as Terrain[];
    // 河谷与草原、丘陵与林地的颜色有人分不清，名字也写上；百分数是守城一方的好处
    const say = (t: Terrain) => { const T = TERRAIN[t]; return t === 'plain' ? undefined : T.def >= 0.1 ? `${landName(t)} +${Math.round(T.def * 100)}%` : landName(t); };
    return { title: '守方加成', keys: ids.map((t) => ({ t: landName(t), c: LANDS[t] })), of: (c) => ({ k: ids.indexOf(c.terrain), num: say(c.terrain) }) };
  } },

  // ———— 邦交：照所选那一家的眼光 ————
  diplo: { g: 'ties', icon: 'ally', name: '外交', hot: 'E', view: true, say: '所选一方与各方的关系。斜纹标明其宣称之地，以及在他方手中的故土。', look: (st, f) => {
    const tie = perRealm((o) => tieOf(st, f, o));
    return {
      title: `${st.facs[f].name}之邦交`,
      keys: [...TIES, { t: '宣称之地', bar: GOLD }, { t: '故土在他方', bar: SLATE }],
      of: (c) => {
        const bar = c.owner === f ? undefined : c.core === f || c.held?.of === f ? SLATE : claimed(st, f, c.jun) ? GOLD : undefined;
        if (c.owner === f || c.owner === 'none') return { ...aside(st, f, c.owner)!, bar };
        const k = tie(c.owner);
        return { k, bar, ...(k < 0 && { fill: PLAIN }) };
      },
      tag: (o) => { if (o === f) return undefined; const k = tie(o); return k < 0 || k > 6 ? undefined : k === 5 ? `停战${rel(st, f, o).truce}季` : TIES[k].t; },
    };
  } },
  love: { g: 'ties', icon: 'gift', name: '好感', view: true, say: '所选一方与各方的好感。', look: (st, f) => {
    const CUT = [-50, -15, 15, 50];
    return {
      title: `与${st.facs[f].name}之好感`, all: true, keys: spans(CUT, sgn).map((t, i) => ({ t, c: TONE[i] })),
      of: (c) => aside(st, f, c.owner) ?? { k: step(CUT, rel(st, f, c.owner).opinion) },
      tag: (o) => { if (o === f || apart(st, f, o)) return undefined; const v = Math.round(rel(st, f, o).opinion); return Math.abs(v) >= 5 ? sgn(v) : undefined; },
    };
  } },
  wary: { g: 'ties', icon: 'eye', name: '戒心', hot: 'R', view: true, say: '各方对所选一方的戒心。满五十者达三家，即可能结成包围网。', look: (st, f) => {
    const net = netOn(st, f), CUT = [25, WARY.join];
    return {
      title: `对${st.facs[f].name}之戒心`, keys: [{ t: '不足25', c: '#F3DDA6' }, { t: '25至50', c: '#E09A4C' }, { t: '满50，可结网', c: '#C4553F' }, { t: '已在包围网中', c: '#6E1F19' }],
      of: (c) => aside(st, f, c.owner) ?? (net?.by.includes(c.owner) ? { k: 3 } : bound(st, f, c.owner) || !heeds(st, c.owner, f) ? { k: -1, fill: bound(st, f, c.owner) ? tint(facColor(st, f), 0.6) : PLAIN } : waryOf(st, f, c.owner) < 1 ? { k: -1, fill: PLAIN } : { k: step(CUT, waryOf(st, f, c.owner)) }),
      tag: (o) => { const v = Math.round(waryOf(st, f, o)); return o !== f && v >= 1 && heeds(st, o, f) ? String(v) : undefined; },
    };
  } },
  might: { g: 'ties', icon: 'swords', name: '强弱', view: true, say: '各方军力与所选一方之比。红为强于该方，绿为弱于该方。', look: (st, f) => {
    const own = Math.max(1, power(st, f)), of = perRealm((o) => power(st, o) / own), CUT = [0.4, 0.75, 1.33, 2], pct = (v: number) => `${Math.round(v * 100)}%`;
    return {
      title: `军力与${st.facs[f].name}相较`, all: true, keys: spans(CUT, pct).map((t, i) => ({ t, c: [...TONE].reverse()[i] })),
      of: (c) => aside(st, f, c.owner) ?? { k: step(CUT, of(c.owner)) },
      tag: (o) => (o === f || apart(st, f, o) ? undefined : pct(of(o))),
    };
  } },

  // ———— 内政 ————
  order: { g: 'home', icon: 'order', name: '民心', hot: 'T', say: '各地民心。红为低，绿为高。', look: () => {
    const CUT = [25, 40, 60, 80];
    return { title: '民心', all: true, keys: spans(CUT, big).map((t, i) => ({ t, c: TONE[i] })), of: (c) => (c.owner === 'none' ? { k: -1, fill: NONE } : { k: step(CUT, c.order), num: String(Math.round(c.order)) }) };
  } },
  pop: { g: 'home', icon: 'pop', name: '人口', say: '各地人口，颜色越深，人口越多。', look: (st, f) => graded(st, f, '人口', RAMP.pop, (c) => Math.floor(c.pop) * 100000, (c) => q('pop', Math.floor(c.pop))) },
  dev: { g: 'home', icon: 'farm', name: '开发', hot: 'Y', say: '各地开垦与营建的总级数。等第依此与人口评定。', look: () => ({ title: '开垦营建之级数', all: true, keys: TIERS.map((t, i) => ({ t: t.name, c: RAMP.dev[i] })), of: (c) => { const n = devOf(c); return { k: tierOf(c), num: n ? String(n) : undefined }; } }) },
  coin: { g: 'home', icon: 'coin', name: '赋税', hot: 'U', say: '各地每月上缴的钱，已计入民心、太守与归属。', look: (st, f) => {
    const out = new Map(st.counties.map((c) => [c.id, c.owner === 'none' ? 0 : netOut(st, c).C]));
    return graded(st, f, '每月赋税', RAMP.coin, (c) => monthly('coin', out.get(c.id)!), (c) => qm('coin', out.get(c.id)!));
  } },
  grain: { g: 'home', icon: 'grain', name: '余粮', say: '各地每月余粮，已扣除百姓口粮。斜纹为入不敷出之地。', look: (st, f) => {
    const out = new Map(st.counties.map((c) => [c.id, c.owner === 'none' ? 0 : netOut(st, c).F]));
    return graded(st, f, '每月余粮', RAMP.grain, (c) => monthly('grain', out.get(c.id)!), (c) => dqm('grain', out.get(c.id)!), { t: '入不敷出', ...ILL });
  } },
  gov: { g: 'home', icon: 'office', name: '太守', say: '本方各郡太守的政务能力。红为空缺。', look: (st) => {
    const me = st.player;
    return {
      title: '太守之政', keys: [{ t: '十五以上', c: GOOD[1] }, { t: '十至十四', c: GOOD[0] }, { t: '不足十', c: AMBER }, { t: '空缺', c: '#C4553F' }, { t: '郡治不在手中', c: GREY }],
      of: (c) => {
        if (c.owner !== me) return { k: -1, fill: c.owner === 'none' ? NONE : PLAIN };
        const g = govOf(st, c), seat = c.kind === 'seat' || c.kind === 'tribe';
        if (!g) return { k: !seat && county(st, c.jun)?.owner !== me ? 4 : 3 };
        return { k: g.pol >= 15 ? 0 : g.pol >= 10 ? 1 : 2, num: seat ? g.name : undefined };
      },
    };
  } },
  trade: { g: 'home', icon: 'trade', name: '商路', hot: 'P', say: '各地特产，以及本方商路与奇观所在。', look: (st) => ({
    all: true, keys: [...GOOD_IDS.map((g): Key => ({ t: GOODS[g].name, c: GOODS[g].color })), { t: '本方商路', c: '#C9A13B', idle: true }, { t: '奇观', c: '#A8322A', idle: true }],
    of: (c) => { const me = c.owner === st.player; return c.good ? { k: GOOD_IDS.indexOf(c.good), fill: tint(GOODS[c.good].color, me ? 0.25 : 0.55) } : { k: -1, fill: me ? '#D8CCAE' : '#E6DDC6' }; },
  }) },

  // ———— 军务 ————
  fort: { g: 'war', icon: 'walls', name: '城防', hot: 'O', say: '各城守备兵力。斜纹为正被围攻之城。', look: (st, f) => {
    const n = new Map(st.counties.map((c) => [c.id, garrison(st, c)])), L = graded(st, f, '守备', RAMP.fort, (c) => Math.round(n.get(c.id)! * 1000), (c) => men(n.get(c.id)!));
    return { ...L, keys: [...L.keys, ...(st.counties.some((c) => c.siege && c.siege.p > 0) ? [{ t: '正被围攻', bar: BAD[0] }] : [])], of: (c) => ({ ...L.of(c), bar: c.siege && c.siege.p > 0 ? BAD[0] : undefined }) };
  } },
  levy: { g: 'war', icon: 'barracks', name: '征兵', say: '本方各城本季尚可征募的兵力。', look: (st) => ({
    title: '本季可征', keys: [{ t: '已征满', c: '#F0DDB8' }, { t: men(1), c: '#E0AE74' }, { t: men(2), c: '#C47B45' }, { t: `${men(3)}以上`, c: '#8F4A26' }, { t: '不能征兵', c: GREY }],
    of: (c) => {
      if (c.owner !== st.player) return { k: -1, fill: c.owner === 'none' ? NONE : PLAIN };
      if (whyNoLevy(st, c) || (c.siege && c.siege.p > 0)) return { k: 4 };
      const n = Math.max(0, Math.floor(recruitLimit(c) - (c.rec ?? 0)));
      return { k: Math.min(3, n), num: n ? men(n) : undefined };
    },
  }) },
  supply: { g: 'war', icon: 'cart', name: '补给', hot: 'I', say: '本方粮道在各地可供养的兵力。红斜纹为驻军缺粮，灰斜纹为粮道被劫。', look: (st) => {
    const me = st.player, sup = supplyMap(st, me), need = new Map([...sup.keys()].map((id) => [id, demandAt(st, me, id)])), cut = cutsOf([...sup.values()].map((x) => Math.round(x.cap * 1000))), tone = shades(RAMP.food, cut.length + 1);
    return {
      title: '可供养兵力', all: true, keys: [{ t: '驻军缺粮', ...ILL }, { t: '粮道被劫', c: '#DDD2BA', bar: '#6E6252' }, ...(cut.length ? spans(cut, big) : ['粮道可及']).map((t, i) => ({ t, c: tone[i] }))],
      of: (c) => {
        const x = sup.get(c.id), d = need.get(c.id) ?? 0;
        if (!x) return { k: -1, fill: c.owner === 'none' ? NONE : UNKNOWN };
        if (d > x.cap) return { k: 0, bar: ILL.bar, num: `缺${men(d - x.cap)}` };
        return c.raided && c.raided > st.turn ? { k: 1, bar: '#6E6252', num: men(x.cap) } : { k: 2 + step(cut, Math.round(x.cap * 1000)), num: men(x.cap) };
      },
    };
  } },
  sight: { g: 'war', icon: 'eye', name: '军情', say: '本方可见军情的范围。数字为眼线深浅。', look: (st) => {
    const me = st.player, vis = visibleSet(st, me), spied = perRealm((o) => sees(st, me, o)), ours = perRealm((o) => o !== 'none' && friendly(st, me, o));
    return {
      title: '眼线', keys: [{ t: '本方与友方', c: GOOD[0] }, { t: '眼线所及', c: '#5F8FC4' }, { t: '斥候所及', c: FAIR }, { t: '未探知', c: '#9A9080' }],
      of: (c) => ({ k: ours(c.owner) ? 0 : spied(c.owner) ? 1 : vis.has(c.id) ? 2 : 3 }),
      tag: (o) => { const n = Math.floor(depth(st, me, o)); return n >= 1 ? String(n) : undefined; },
    };
  } },
};
export const MODE_IDS = Object.keys(MODES) as MapMode[];
/** 看的是地、不是兵：军旗淡下去，让出城名底下的数 */
export const calm = (m: MapMode) => MODES[m].g === 'home' || m === 'zhou' || m === 'terrain';
