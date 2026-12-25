// 大仗打法：本方打的大仗，开战前由玩家定一个打法，对面主将按他的性子应对；两边各看成不成，再折成战力。
// 电脑之间的仗、小仗不走这里。成算由主将（军师）本事、地形天时、兵种士气、对方可能的打法一起定，界面能逐条看到。
import { crossing } from './map';
import type { Army, Character, County, FacId, GameState } from './types';
import { armiesAt, allied, char, county, hasTrait, rand, size } from './util';
import { atGate, canEnter, garrison, onRoad, stormToday } from './field';

export type AttId = 'zheng' | 'ye' | 'duan' | 'you' | 'huo' | 'shui' | 'xin';
export type DefId = 'jian' | 'ying' | 'fu' | 'jie' | 'qing' | 'kong';
export type TacId = AttId | DefId;
export type Role = 'att' | 'def';

/** 一场大仗的两边 */
export interface Host { fac: FacId; armies: Army[]; n: number; inf: number; cav: number; arc: number; field: number; morale: number; gen?: Character; adv?: Character }
export interface Ctx { c: County; A: Host; D: Host; season: number; siege: number; river: boolean; cross: boolean; owner: FacId; spent: boolean }

export interface TacDef {
  id: TacId; role: Role; name: string; brief: string;
  /** 没有把握一说，用了就有这个效果 */
  sure?: boolean;
  base?: number;
  /** 比哪一样本事 */
  by?: 'war' | 'lead' | 'wit' | 'heart';
  /** 成了：自己战力、对方战力各乘多少；不成：自己战力乘多少 */
  me?: number; foe?: number; bad?: number;
  win: string; lose?: string;
  need?: (x: Ctx) => string | null;
  sway?: (st: GameState, x: Ctx) => { label: string; v: number }[];
}

const dry = (x: Ctx) => x.season >= 2;
const wooded = (x: Ctx) => ['forest', 'mountain', 'hills', 'marsh'].includes(x.c.terrain) || x.c.kind === 'pass';

export const TACTICS: TacDef[] = [
  {
    id: 'zheng', role: 'att', name: '正攻', sure: true, brief: '列阵正面进攻。',
    win: '依双方实力决定胜负',
  },
  {
    id: 'ye', role: 'att', name: '夜袭', base: 0.46, by: 'war', me: 1.3, bad: 0.82, brief: '挑选精锐，夜间袭击敌营。',
    win: '本军战力 +30%，敌军士气 −10', lose: '遭遇埋伏，本军战力 −18%',
    sway: (_st, x) => [{ label: '冬夜长', v: x.season === 3 ? 0.06 : 0 }, { label: '敌军疲惫', v: x.D.morale < 50 ? 0.1 : 0 }, { label: '夏夜短', v: x.season === 1 ? -0.05 : 0 }],
  },
  {
    id: 'duan', role: 'att', name: '断粮', base: 0.5, by: 'lead', foe: 0.84, bad: 0.92, brief: '暂缓攻城，遣轻骑截断敌军粮道。',
    win: '敌军战力 −16%，士气 −12，围城进度 +12%', lose: '分兵无功，本军战力 −8%',
    sway: (_st, x) => [{ label: '骑兵多', v: x.A.cav / Math.max(1, x.A.n) >= 0.2 ? 0.1 : x.A.cav < 0.5 ? -0.12 : 0 }, { label: '城中兵马众多，耗粮较快', v: x.D.field >= 6 ? 0.1 : 0 }, { label: '敌军缺粮', v: x.D.armies.some((a) => (a.supply ?? 1) < 0.8) ? 0.12 : 0 }],
  },
  {
    id: 'you', role: 'att', name: '诱敌', base: 0.42, by: 'wit', bad: 0.86, brief: '佯装败退，诱敌离开城墙。',
    win: '城墙与关隘的加成失效', lose: '佯败失控，本军战力 −14%',
    need: (x) => (x.D.field < 1 ? '城中仅有守备，不会出城' : null),
    sway: (_st, x) => [{ label: '敌将勇猛好战', v: hasTrait(x.D.gen, '勇猛') ? 0.12 : 0 }, { label: '敌将骄傲', v: hasTrait(x.D.gen, '骄傲') ? 0.12 : 0 }, { label: '敌将善守，不肯轻出', v: hasTrait(x.D.gen, '善守') ? -0.14 : 0 }, { label: '敌军兵力占优，倾向追击', v: x.D.n > x.A.n ? 0.08 : 0 }],
  },
  {
    id: 'huo', role: 'att', name: '火攻', base: 0.4, by: 'wit', me: 1.36, bad: 0.84, brief: '待顺风时纵火，焚烧敌军营栅与粮草。',
    win: '本军战力 +36%，敌军伤亡 +30%', lose: '风向逆转，火势反及本军，战力 −16%',
    need: (x) => (x.season === 1 ? '夏季多雨，难以引火' : x.c.terrain === 'desert' ? '沙漠之地，无可燃之物' : null),
    sway: (_st, x) => [{ label: '秋冬干燥', v: dry(x) ? 0.08 : 0 }, { label: '草木茂密', v: ['forest', 'steppe'].includes(x.c.terrain) ? 0.1 : 0 }, { label: '敌军连营而处', v: x.D.field >= 6 ? 0.08 : 0 }, { label: '隔水作战，可用火船', v: x.cross ? 0.06 : 0 }],
  },
  {
    id: 'shui', role: 'att', name: '水攻', base: 0.44, by: 'lead', foe: 0.76, bad: 0.94, brief: '壅河筑堰，决水灌城。',
    win: '敌军战力 −24%，围城进度 +30%；民心 −15，大义 −2', lose: '引水未成，本军战力 −6%',
    need: (x) => (!x.river ? '附近无河可引' : x.season === 3 ? '冬日水浅' : null),
    sway: (_st, x) => [{ label: '夏秋水涨', v: x.season === 1 || x.season === 2 ? 0.1 : 0 }, { label: '人手充足', v: x.A.n >= 12 ? 0.06 : x.A.n < 5 ? -0.1 : 0 }],
  },
  {
    id: 'xin', role: 'att', name: '攻心', base: 0.3, by: 'heart', foe: 0.8, bad: 0.95, brief: '放还俘虏，射书入城，动摇守军斗志。',
    win: '敌军士气 −20，双方伤亡减半，围城进度 +15%', lose: '劝降无果，本军战力 −5%',
    sway: (st, x) => [{ label: '城中民心不附', v: x.c.order < 50 ? 0.12 : x.c.order > 75 ? -0.08 : 0 }, { label: '敌军士气低落', v: x.D.morale < 55 ? 0.12 : 0 }, { label: '围城已久', v: x.siege >= 0.5 ? 0.12 : 0 }, { label: '本方大义较高', v: (st.facs[x.A.fac]?.legit ?? 0) >= 60 ? 0.06 : 0 }, { label: '敌将忠义', v: hasTrait(x.D.gen, '忠义') ? -0.12 : 0 }],
  },
  {
    id: 'jian', role: 'def', name: '坚守', sure: true, brief: '深沟高垒，坚守不出。',
    win: '守军战力 +6%，伤亡 −15%',
  },
  {
    id: 'ying', role: 'def', name: '出城迎战', base: 0.45, by: 'war', me: 1.24, bad: 0.8, brief: '趁敌军立足未稳，出城迎战。',
    win: '守军战力 +24%；获胜则围城进度清零', lose: '失去城墙掩护，守军战力 −20%',
    need: (x) => (x.D.field < 1.5 ? '城中无可野战之兵' : null),
    sway: (_st, x) => [{ label: '敌军远来疲惫', v: x.A.morale < 60 ? 0.12 : 0 }, { label: '骑兵多', v: x.D.cav > x.A.cav ? 0.08 : 0 }, { label: '寡不敌众', v: x.D.n < x.A.n * 0.6 ? -0.12 : 0 }],
  },
  {
    id: 'fu', role: 'def', name: '设伏', base: 0.44, by: 'wit', me: 1.34, bad: 0.9, brief: '伏兵于山谷林间，待敌军半渡或半过时出击。',
    win: '守军战力 +34%', lose: '伏兵未遇敌军，守军战力 −10%',
    need: (x) => (x.D.field < 1 ? '城中仅有守备，无兵可设伏' : !wooded(x) && !x.cross ? '地势平旷，无法设伏' : x.siege > 0.3 ? '城已被围，伏兵无法出城' : null),
    sway: (_st, x) => [{ label: '山深林密', v: ['mountain', 'forest'].includes(x.c.terrain) || x.c.kind === 'pass' ? 0.1 : 0 }, { label: '敌军须渡水', v: x.cross ? 0.08 : 0 }, { label: '敌将骄傲', v: hasTrait(x.A.gen, '骄傲') ? 0.1 : 0 }, { label: '敌将勇猛，常冒进', v: hasTrait(x.A.gen, '勇猛') ? 0.06 : 0 }],
  },
  {
    id: 'jie', role: 'def', name: '劫营', base: 0.44, by: 'war', me: 1.12, foe: 0.88, bad: 0.85, brief: '夜间缒城而出，突袭敌军中军。',
    win: '守军战力 +12%，敌军战力 −12%、士气 −15', lose: '敌营已有防备，守军战力 −15%',
    need: (x) => (x.D.field < 1 ? '城中仅有守备，无法出城' : null),
    sway: (_st, x) => [{ label: '敌军疲惫', v: x.A.morale < 55 ? 0.1 : 0 }, { label: '围城已久，敌军懈怠', v: x.siege >= 0.4 ? 0.1 : 0 }, { label: '冬夜长', v: x.season === 3 ? 0.05 : 0 }],
  },
  {
    id: 'qing', role: 'def', name: '坚壁清野', sure: true, foe: 0.88, brief: '填井割麦，迁城外百姓入城。',
    win: '敌军战力 −12%，围城进度 −10%；此地民心 −12，人口增长清零',
  },
  {
    id: 'kong', role: 'def', name: '空城计', base: 0.26, by: 'wit', bad: 0.55, brief: '大开城门，登楼抚琴，使敌军疑有伏兵。',
    win: '敌军退兵，本军无伤亡', lose: '计策被识破，守军战力 −45%',
    need: (x) => (x.D.n > x.A.n * 0.45 ? '兵力足以守城，无须冒险' : (x.D.gen?.wit ?? 0) < 14 ? '主将谋略不足 14' : x.spent ? '此计已用过，不再有效' : null),
    sway: (_st, x) => [{ label: '敌将多疑', v: hasTrait(x.A.gen, '多疑') ? 0.25 : 0 }, { label: '敌将善用奇谋，易生疑虑', v: hasTrait(x.A.gen, '奇谋') ? 0.1 : 0 }, { label: '敌将勇猛，不为所动', v: hasTrait(x.A.gen, '勇猛') ? -0.12 : 0 }],
  },
];
export const TAC = Object.fromEntries(TACTICS.map((t) => [t.id, t])) as Record<TacId, TacDef>;

/** 攻方打法碰上守方打法：给攻方成算加多少（正攻、坚守、清野没有成算，不减自己） */
const MEET: Record<AttId, Partial<Record<DefId, number>>> = {
  zheng: { fu: 0.1, jie: -0.15 }, // 正攻自己不看成算，这两项反过来加给守方（见 meet）
  ye: { jian: -0.12, ying: 0.14, fu: -0.16, jie: 0.06 },
  duan: { jian: 0.14, ying: -0.04, fu: -0.08, jie: -0.08, qing: -0.22 },
  you: { jian: -0.22, ying: 0.26, fu: 0.08, jie: 0.08, qing: -0.18 },
  huo: { jian: 0.05, fu: 0.18, jie: -0.08, qing: -0.12 },
  shui: { jian: 0.14, ying: -0.12, fu: -0.08, jie: -0.18 },
  xin: { jian: 0.08, ying: -0.1, fu: -0.08, jie: -0.08, qing: 0.04 },
};
/** 两个打法相遇，对 role 一方成算的影响 */
export function meet(role: Role, a: AttId, d: DefId): number {
  const v = MEET[a][d] ?? 0;
  if (a === 'zheng') return role === 'def' ? v : 0;
  return role === 'att' ? v : d === 'jian' || d === 'qing' || d === 'kong' ? 0 : -v;
}

/** 史书、演义里各人的拿手好戏 */
export const FORTE: Record<string, TacId[]> = {
  caocao: ['duan', 'shui', 'you'], xunyou: ['you', 'duan'], guojia: ['shui'], jiaxu: ['jie', 'xin'], chengyu: ['fu'], zhangliao: ['ying', 'ye'], xuhuang: ['duan'], caoren: ['jian', 'jie'], manchong: ['jian', 'huo'], lidian: ['fu'], xuchu: ['jie'],
  zhangxiu: ['jie'], simayi: ['jian', 'ye'], zhanghe: ['duan', 'fu'], haozhao: ['jian'], wenpin: ['kong', 'jian'], dengai: ['ye', 'duan'], chentai: ['jian'], zhugedan: ['jian'], duyu: ['you'], yanghu: ['xin'], wangjun: ['huo'],
  liubei: ['fu', 'xin'], guanyu: ['shui', 'ying'], zhangfei: ['ying', 'you'], zhaoyun: ['kong', 'jie'], huangzhong: ['ye'], machao: ['ying'], weiyan: ['ye', 'fu'], zhugeliang: ['kong', 'fu', 'huo', 'xin'], pangtong: ['ye', 'huo'], fazheng: ['you'], masu: ['xin'], wangping: ['jian'], jiangwei: ['you', 'duan'], xushu: ['fu'],
  zhouyu: ['huo', 'you'], huanggai: ['huo'], lvmeng: ['ye', 'xin'], luxun: ['huo', 'jian'], lukang: ['shui', 'jian'], ganning: ['ye', 'jie'], dingfeng: ['ye', 'jie'], sunce: ['ying', 'ye'], taishici: ['ying'], xusheng: ['kong', 'jian'], panzhang: ['fu'],
  huangfusong: ['huo', 'ye'], zhujun: ['you'], luzhi: ['jian'], lvbu: ['ying'], gaoshun: ['ying', 'ye'], quyi: ['fu'], zhangren: ['fu'], jushou: ['duan'], tianfeng: ['duan'], yanliang: ['ying'],
};

const stat = (h: Host, by: TacDef['by']): number => {
  const g = h.gen, a = h.adv;
  if (by === 'war') return g ? g.war * 0.6 + g.lead * 0.4 : 7;
  if (by === 'lead') return g ? g.lead : 7;
  if (by === 'heart') return Math.max(g ? (g.wit + g.pol) / 2 : 6, a ? (a.wit + a.pol) / 2 - 1.5 : 0);
  return Math.max(g ? g.wit : 6, a ? a.wit - 1.5 : 0);
};
const STAT_LABEL = { war: '主将的武勇', lead: '主将的统率', wit: '主将、军师的谋略', heart: '主将、军师的口才' };

/** 近来对同一家用过几回同样的打法（八季以内） */
export const worn = (st: GameState, f: FacId, foe: FacId, id: TacId) => (st.tacLog ?? []).filter((x) => x[0] > st.turn - 8 && x[1] === f && x[2] === foe && x[3] === id).length;

/** 不算对方打法时的成算，逐条列出 */
export function oddsBase(st: GameState, x: Ctx, id: TacId): { p: number; parts: { label: string; v: number }[] } {
  const T = TAC[id];
  if (T.sure) return { p: 1, parts: [] };
  const [me, foe] = T.role === 'att' ? [x.A, x.D] : [x.D, x.A];
  const parts: { label: string; v: number }[] = [{ label: '基础胜算', v: T.base! }];
  const add = (label: string, v: number) => { if (Math.abs(v) >= 0.005) parts.push({ label, v }); };
  add(STAT_LABEL[T.by!], Math.max(-0.2, Math.min(0.2, (stat(me, T.by) - stat(foe, T.by === 'heart' ? 'wit' : T.by)) * 0.025)));
  if (me.gen && FORTE[me.gen.id]?.includes(id)) add(`${me.gen.name}擅长此法`, 0.14);
  if (hasTrait(me.gen, '奇谋') && T.by === 'wit') add(`${me.gen!.name}善用奇谋`, 0.05);
  if (hasTrait(me.gen, '骑将') && (id === 'duan' || id === 'ying')) add(`${me.gen!.name}善用骑兵`, 0.06);
  for (const s of T.sway?.(st, x) ?? []) add(s.label, s.v);
  const w = worn(st, me.fac, foe.fac, id);
  if (w) add('此法近期已用，敌军有备', -0.12 * w);
  return { p: parts.reduce((s, y) => s + y.v, 0), parts };
}
const clamp = (p: number) => Math.max(0.05, Math.min(0.92, p));
export const okTac = (x: Ctx, T: TacDef) => T.need?.(x) ?? null;
export const tacsOf = (x: Ctx, role: Role) => TACTICS.filter((T) => T.role === role && !okTac(x, T));

/** 某个打法对战局的大致好坏（战力比的对数），给电脑挑打法用 */
function worth(T: TacDef, p: number, x: Ctx): number {
  if (T.sure) return T.id === 'jian' ? 0.06 + (x.D.n < x.A.n * 0.7 ? 0.05 : 0) : T.id === 'qing' ? 0.08 : 0;
  let g = Math.log((T.me ?? 1) / (T.foe ?? 1));
  if (T.id === 'you') g = Math.log(1 + 0.12 * (x.c.blds.walls ?? 0) + (x.c.kind === 'pass' ? 0.35 : x.c.kind === 'fort' ? 0.2 : 0)) + 0.12;
  if (T.id === 'kong') g = 1.6;
  if (T.id === 'xin') g += 0.08;
  return p * g + (1 - p) * Math.log(T.bad ?? 1);
}
/** 一方会用各个打法的分量：看成算，也看主将的性子 */
export function leanings(st: GameState, x: Ctx, role: Role): { id: TacId; w: number }[] {
  const me = role === 'att' ? x.A : x.D, foe = role === 'att' ? x.D : x.A, g = me.gen, wit = stat(me, 'wit');
  // 对方近来爱用什么：照着防
  const seen = (st.tacLog ?? []).filter((y) => y[0] > st.turn - 8 && y[1] === foe.fac && y[2] === me.fac).map((y) => y[3]);
  const L = tacsOf(x, role).map((T) => {
    let v = worth(T, clamp(oddsBase(st, x, T.id).p), x);
    for (const s of seen.slice(-3)) v += TAC[s].role === role ? 0 : 0.5 * (role === 'att' ? meet('att', T.id as AttId, s as DefId) : -meet('att', s as AttId, T.id as DefId)) * Math.min(1, wit / 14);
    let w = Math.exp(v * 7);
    if (T.id === 'ying' && (hasTrait(g, '勇猛') || hasTrait(g, '骄傲'))) w *= 1.8;
    if (T.id === 'jian' && hasTrait(g, '善守')) w *= 1.8;
    if (T.by === 'wit' && hasTrait(g, '奇谋')) w *= 1.5;
    if (g && FORTE[g.id]?.includes(T.id)) w *= 1.5;
    if (!T.sure && wit < 8) w *= 0.5;
    if (T.id === 'qing') w *= 0.35;
    if (T.id === 'shui') w *= 0.7;
    return { id: T.id, w };
  });
  const s = L.reduce((a, y) => a + y.w, 0) || 1;
  return L.map((y) => ({ id: y.id, w: y.w / s })).sort((a, b) => b.w - a.w);
}
/** 界面上的成算：按对方各种应对的可能性折算 */
export function odds(st: GameState, x: Ctx, id: TacId): { p: number; parts: { label: string; v: number }[] } {
  const T = TAC[id], b = oddsBase(st, x, id);
  if (T.sure) return { p: 1, parts: [] };
  const foes = leanings(st, x, T.role === 'att' ? 'def' : 'att');
  const m = foes.reduce((s, f) => s + f.w * (T.role === 'att' ? meet('att', id as AttId, f.id as DefId) : meet('def', f.id as AttId, id as DefId)), 0);
  const parts = Math.abs(m) >= 0.005 ? [...b.parts, { label: '敌方可能的应对', v: m }] : b.parts;
  return { p: clamp(b.p + m), parts };
}
const draw = (st: GameState, L: { id: TacId; w: number }[]): TacId => { let r = rand(st); for (const y of L) { r -= y.w; if (r <= 0) return y.id; } return L[0].id; };
/** 主将自决 */
export const autoTac = (st: GameState, x: Ctx, role: Role): TacId => draw(st, leanings(st, x, role));
/** 军师（或主将）推荐哪一个 */
export function advise(st: GameState, x: Ctx, role: Role): { id: TacId; by?: Character } {
  const me = role === 'att' ? x.A : x.D;
  const best = tacsOf(x, role).map((T) => ({ id: T.id, v: worth(T, odds(st, x, T.id).p, x) })).sort((a, b) => b.v - a.v)[0];
  const by = me.adv && (!me.gen || me.adv.wit > me.gen.wit) ? me.adv : me.gen;
  return { id: best.id, by };
}

// ———————— 哪些仗要问 ————————
function host(st: GameState, fac: FacId, armies: Army[], gar: number): Host {
  let inf = 0, cav = 0, arc = 0, m = 0, gen: Character | undefined;
  for (const a of armies) { inf += a.inf; cav += a.cav; arc += a.arc; m += a.morale * size(a); const g = char(st, a.gen); if (g && (!gen || g.lead > gen.lead)) gen = g; }
  const field = inf + cav + arc, n = field + gar;
  const F = st.facs[fac];
  return { fac, armies, n, inf: inf + gar * 0.6, cav, arc: arc + gar * 0.4, field, morale: n > 0 ? (m + gar * 70) / n : 70, gen, adv: char(st, F?.advisor) };
}
export function ctxOf(st: GameState, c: County, attackers: Army[]): Ctx {
  const m = new Map<FacId, number>();
  for (const a of attackers) m.set(a.fac, (m.get(a.fac) ?? 0) + size(a));
  const af = [...m.entries()].sort((p, q) => q[1] - p[1])[0][0];
  const defs = armiesAt(st, c.id).filter((a) => (a.fac === c.owner || allied(st, a.fac, c.owner)) && a.order.k !== 'attack' && !onRoad(a) && size(a) > 0.05);
  const A = host(st, af, attackers, 0), D = host(st, c.owner, defs, garrison(st, c));
  if (!D.gen) { const g = char(st, c.governor); if (g?.status === 'active' && g.fac === c.owner) D.gen = g; } // 没有野战军，太守上城
  return { c, A, D, season: (st.turn - 1) % 4, siege: c.siege?.by === af ? c.siege.p : 0, river: c.terrain === 'river' || c.tiles.some((t) => t.t === 'river'), cross: attackers.some((a) => !!crossing(a.loc, c.id)), owner: c.owner, spent: !!D.gen && st.flags[`kong_${D.gen.id}`] !== undefined };
}
export const BIG = { foe: 3, me: 3, lo: 8, hi: 18, share: 0.25, max: 2, gap: 3 };
/** 够不够得上一场大仗：两边都有些人马，胜负也不是一眼看到底 */
export function isBig(st: GameState, x: Ctx): boolean {
  if (x.owner === 'none' || x.A.n < BIG.me || x.D.n < BIG.foe) return false;
  // 家底越厚，要惊动主公的仗就得越大：八千人起，最多一万八
  const mine = st.armies.reduce((s, a) => s + (a.fac === st.player ? size(a) : 0), 0);
  if (x.A.n + x.D.n < Math.max(BIG.lo, Math.min(BIG.hi, mine * BIG.share))) return false;
  const r = x.A.n / x.D.n;
  return r < 5 && r > 0.3 && !!st.facs[x.owner];
}
/** 本季（日历制是今天）要开打的地方 */
function clashes(st: GameState): Ctx[] {
  const by = new Map<string, Army[]>();
  for (const a of st.armies) {
    if (a.order.k !== 'attack' && a.order.k !== 'move') continue;
    const to = a.order.to;
    if (st.day !== undefined && !(atGate(a) && stormToday(st, to))) continue; // 日历制：兵到城下、轮到这座城的日子才算
    if (canEnter(st, a, to) !== 'attack' || size(a) < 0.3 || a.morale < 15) continue;
    by.set(to, [...(by.get(to) ?? []), a]);
  }
  return [...by.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([id, L]) => ctxOf(st, county(st, id), L));
}
export interface Council { county: string; role: Role }
/** 玩家要亲自定打法的仗：最大的几场，同一处隔两季再问 */
export function councils(st: GameState): Council[] {
  if (st.tutorial && !st.tutorial.open?.includes('council')) return [];
  const me = st.player;
  // 守城只剩坚守一途的，不必惊动主公
  return clashes(st).filter((x) => (x.A.fac === me || (x.owner === me && tacsOf(x, 'def').some((t) => !t.sure))) && isBig(st, x) && st.turn - Number(st.flags[`jy_${x.c.id}`] ?? -9) >= BIG.gap)
    .sort((a, b) => b.A.n + b.D.n + (b.c.kind === 'seat' ? 4 : 0) - (a.A.n + a.D.n + (a.c.kind === 'seat' ? 4 : 0))).slice(0, BIG.max)
    .map((x) => ({ county: x.c.id, role: x.A.fac === me ? 'att' : 'def' }));
}
export const councilCtx = (st: GameState, k: Council): Ctx | undefined => clashes(st).find((x) => x.c.id === k.county);
/** 定下打法（off：收兵不战；auto：由主将自决） */
export function decide(st: GameState, k: Council, id: TacId | 'off' | 'auto') {
  const x = councilCtx(st, k);
  if (!x) return;
  st.flags[`jy_${k.county}`] = st.turn;
  if (id === 'off') { for (const a of x.A.armies) if (a.fac === st.player) { a.order = { k: 'hold' }; a.dest = undefined; a.morale = Math.max(0, a.morale - 5); } return; }
  (st.tactics ??= {})[k.county] = id === 'auto' ? autoTac(st, x, k.role) : id;
}

// ———————— 开打 ————————
export interface Clash { att: AttId; def: DefId; okA: boolean | null; okD: boolean | null; pA: number; pD: number; why?: 'foil' | 'seen' | 'luck' }
export interface Impact { x: Ctx; k: Clash; Ea: number; Ed: number; labels: { label: string; v: number }[]; lossA: number; lossD: number; morA: number; morD: number; siege: number; retreat: boolean }
/** 两边亮出打法，折成战力。没有玩家参与的仗、小仗返回 null */
export function engage(st: GameState, c: County, attackers: Army[], edge: number): Impact | null {
  const me = st.player, chosen = st.tactics?.[c.id];
  const x = ctxOf(st, c, attackers);
  if ((x.A.fac !== me && x.owner !== me) || (!chosen && !isBig(st, x))) return null;
  const mine: Role = x.A.fac === me ? 'att' : 'def', other: Role = mine === 'att' ? 'def' : 'att';
  const pick = chosen && TAC[chosen]?.role === mine && !okTac(x, TAC[chosen]) ? chosen : autoTac(st, x, mine);
  // 对面主将：多半按性子来；谋略高的，有时能料到你的打法，挑一个克你的
  let reply = autoTac(st, x, other), seen = false;
  const foe = mine === 'att' ? x.D : x.A, us = mine === 'att' ? x.A : x.D;
  if (!TAC[pick].sure && rand(st) < foresee(foe, us)) {
    const pool = tacsOf(x, other).filter((T) => T.id !== 'kong');
    const score = (T: TacDef) => (mine === 'att' ? -meet('att', pick as AttId, T.id as DefId) : -meet('def', T.id as AttId, pick as DefId));
    const best = pool.sort((p, q) => score(q) - score(p))[0];
    if (best && score(best) > 0.05) { reply = best.id; seen = true; }
  }
  const a = (mine === 'att' ? pick : reply) as AttId, d = (mine === 'att' ? reply : pick) as DefId;
  const pA = clamp(oddsBase(st, x, a).p + meet('att', a, d)), pD = clamp(oddsBase(st, x, d).p + meet('def', a, d));
  const roll = (T: TacDef, p: number) => (T.sure ? null : st.mode === 'random' ? rand(st) < p : p >= 0.5);
  const okD = roll(TAC[d], pD), okA = d === 'kong' && okD ? null : roll(TAC[a], pA);
  const k: Clash = { att: a, def: d, okA, okD, pA, pD };
  const bad = mine === 'att' ? okA === false : okD === false;
  if (bad) k.why = seen ? 'seen' : (mine === 'att' ? meet('att', a, d) : meet('def', a, d)) < -0.05 ? 'foil' : 'luck';
  const o: Impact = { x, k, Ea: 1, Ed: 1, labels: [], lossA: 1, lossD: 1, morA: 0, morD: 0, siege: 0, retreat: false };
  const put = (label: string, v: number, who: Role) => { if (who === 'att') o.Ea *= v; else o.Ed *= v; o.labels.push({ label, v }); };
  const T = TAC[a], U = TAC[d];
  if (okA) {
    if (T.me) put(`攻方${T.name}得手`, T.me, 'att');
    if (T.foe) put(`攻方${T.name}得手`, T.foe, 'def');
    if (a === 'you') put('攻方诱敌成功', 1 / Math.max(1.12, edge), 'def');
    if (a === 'ye') o.morD -= 10;
    if (a === 'duan') { o.morD -= 12; o.siege += 0.12; }
    if (a === 'huo') o.lossD *= 1.3;
    if (a === 'shui') { o.siege += 0.3; c.order = Math.max(0, c.order - 15); const F = st.facs[x.A.fac]; if (F) F.legit = Math.max(0, F.legit - 2); }
    if (a === 'xin') { o.morD -= 20; o.siege += 0.15; o.lossA *= 0.5; o.lossD *= 0.5; }
  } else if (okA === false) { put(`攻方${T.name}不成`, T.bad!, 'att'); if (a === 'huo') o.lossA *= 1.1; }
  if (d === 'jian') { put('守方坚守', 1.06, 'def'); o.lossD *= 0.85; }
  if (d === 'qing') { put('守方坚壁清野', U.foe!, 'att'); o.siege -= 0.1; c.order = Math.max(0, c.order - 12); c.growth = 0; }
  if (okD) {
    if (d === 'kong') { o.retreat = true; o.siege = 0; }
    if (U.me) put(`守方${U.name}得手`, U.me, 'def');
    if (U.foe && d !== 'qing') put(`守方${U.name}得手`, U.foe, 'att');
    if (d === 'jie') o.morA -= 15;
  } else if (okD === false) put(`守方${U.name}不成`, U.bad!, 'def');
  // 记下来：用过的招，对方下回会防
  const log = (st.tacLog ??= []);
  log.push([st.turn, x.A.fac, x.owner, a], [st.turn, x.owner, x.A.fac, d]);
  if (log.length > 60) log.splice(0, log.length - 60);
  if (d === 'kong' && x.D.gen) st.flags[`kong_${x.D.gen.id}`] = st.turn;
  return o;
}
/** 对面主将料到打法的机会 */
export const foresee = (foe: Host, us: Host) => Math.max(0, Math.min(0.45, (stat(foe, 'wit') - 12) * 0.05 + (stat(foe, 'wit') - stat(us, 'wit')) * 0.02));
