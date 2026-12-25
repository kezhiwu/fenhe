// 还没有专属任务树的势力用的通用任务：汉地的「天下之志」，海外的「立国之志」和各国旧有的几项。
// 这里只有内容和奖励的落实；怎么锁、怎么推行、怎么算完成，都在 tree/run.ts（由 tree/legacy.ts 换成同一种结构）。
import { TRIBE } from '../data/tribes';
import { spawnArmy } from './factions';
import { addBuff, modsText, type Mods } from './mods';
import { debut, genChar } from './life';
import type { FacId, GameState } from './types';
import { char, countiesOf, county, yearOf } from './util';
import { anfu } from './evkit';
import { cname, G, nameOf as charName, type Goal } from './goals';
import { outsider, realmy } from './spheres';
import { buildTrees } from './abroad/trees';
import { defect } from './posts';
export type { Goal } from './goals';

export interface Reward {
  grain?: number; coin?: number; man?: number; sci?: number; prestige?: number; legit?: number; horse?: number; iron?: number;
  buff?: { label: string; mods: Mods; turns: number };
  perm?: { label: string; mods: Mods; id?: string };
  chars?: string[];
  free?: number;
  army?: { name: string; inf: number; cav: number; arc: number; morale?: number; gen?: string };
  claims?: string[];
  land?: string[];
  order?: number;
  fn?: (st: GameState, f: FacId) => void;
  text?: string;
}
export interface MissionDef {
  id: string; tree: string; name: string; desc: string; x: number; y: number;
  req?: string[]; reqAny?: string[]; excl?: string[];
  turns: number; goal?: Goal; avail?: Goal; minYear?: number;
  reward: Reward; fantasy?: boolean;
}

const M = (id: string, tree: string, name: string, x: number, y: number, turns: number, desc: string, reward: Reward, o: Partial<MissionDef> = {}): MissionDef =>
  ({ id, tree, name, x, y, turns, desc, reward, ...o });

const JING = ['nanyang', 'xiangyang', 'nanjun', 'jiangxia', 'changsha', 'lingling', 'guiyang', 'wuling'];
const YI = ['shujun', 'guanghan', 'qianwei', 'baxi', 'bajun', 'badong', 'hanzhong'];
const SILI = ['henan', 'henei', 'hongnong', 'jingzhao', 'pingyi', 'fufeng'];

export const MISSIONS: MissionDef[] = [
  // ———— 天下之志（各家通用）————
  M('g_nong', '*', '劝课农桑', 0, 0, 4, '遣使巡行郡县，督民耕种。', { grain: 100, buff: { label: '劝课农桑', mods: { grain: 0.15 }, turns: 8 } }),
  M('g_bing', '*', '整军经武', 2, 0, 4, '简练士卒，修缮器械。', { man: 4, buff: { label: '整军经武', mods: { att: 0.1, moraleRegen: 5 }, turns: 8 } }),
  M('g_xian', '*', '招贤纳士', 4, 0, 4, '筑台招贤，虚席以待。', { prestige: 5, free: 1 }),
  M('g_shuili', '*', '兴修水利', 0, 1, 4, '开渠引水，变斥卤为良田。', { perm: { label: '兴修水利', mods: { grain: 0.05, riverF: 1 } } }, { req: ['g_nong'], goal: G.imps(8, 'farm', 'colony') }),
  M('g_hold', '*', '立足之地', 2, 1, 2, '据有稳固的根据之地，方可图谋进取。', { coin: 150, perm: { label: '根据之地', mods: { forceLimit: 0.1 } } }, { req: ['g_bing'], goal: G.seats(6) }),
  M('g_xue', '*', '立学校官', 4, 1, 4, '郡国皆立学官，选明经者教授。', { perm: { label: '立学校官', mods: { sci: 0.1 } } }, { req: ['g_xian'], goal: G.bld(2, 'academy') }),
  M('g_cang', '*', '缮城积谷', 0, 2, 4, '仓廪充实之后，方可规划远略。', { perm: { label: '高筑墙广积粮', mods: { garrison: 0.2, grain: 0.05 } } }, { req: ['g_shuili'], goal: G.grain(1000) }),
  M('g_wangdao', '*', '王道', 1, 2, 6, '以德行使四方归服。与“霸道”互斥。', { legit: 10, perm: { label: '王道', mods: { order: 5, legit: 0.5 } } }, { req: ['g_hold'], excl: ['g_badao'] }),
  M('g_badao', '*', '霸道', 3, 2, 6, '以兵威使四方归服。与“王道”互斥。', { prestige: 10, perm: { label: '霸道', mods: { att: 0.05, exhaustion: -0.25 } } }, { req: ['g_hold'], excl: ['g_wangdao'] }),
  M('g_yang', '*', '养兵十万', 0, 3, 6, '精兵足食，为出兵四方作准备。', { perm: { label: '养兵之道', mods: { upkeep: -0.1 } } }, { req: ['g_cang'], goal: G.batt(40) }),
  M('g_12', '*', '割据一方', 2, 3, 4, '跨州连郡，一方之雄。', { legit: 5, man: 10, perm: { label: '割据一方', mods: { forceLimit: 0.1 } } }, { reqAny: ['g_wangdao', 'g_badao'], goal: G.seats(12) }),
  M('g_meng', '*', '远交近攻', 4, 2, 4, '结好远方，以制近敌。', { prestige: 10, perm: { label: '远交近攻', mods: { opinion: 10 } } }, { req: ['g_xian'], goal: G.ally() }),
  M('g_zhou', '*', '一州之主', 1, 4, 4, '一州之地，尽在掌握。', { prestige: 15, perm: { label: '一州之主', mods: { order: 3 } } }, { req: ['g_12'], goal: G.anyZhou() }),
  M('g_gong', '*', '开国称公', 2, 4, 2, '建国立社稷，开府置百官。', { perm: { label: '开国', mods: { prestige: 0.5, loyalty: 5 } } }, { req: ['g_12'], goal: G.rank(1) }),
  M('g_tianzi', '*', '奉迎天子', 3, 4, 2, '天子所在，即大义所在。', { perm: { label: '天子在侧', mods: { legit: 1 } } }, { req: ['g_12'], goal: G.emperor() }),
  M('g_chao', '*', '诸侯来朝', 4, 3, 4, '诸侯奉贡称臣。', { perm: { label: '诸侯来朝', mods: { tribute: 0.25 } } }, { req: ['g_meng'], goal: G.vassals(2) }),
  M('g_34', '*', '三分天下有其一', 1, 5, 4, '据天下三分之一，可与争衡。', { perm: { label: '三分有其一', mods: { forceLimit: 0.15, order: 5 } } }, { req: ['g_zhou'], goal: G.seats(34) }),
  M('g_wang', '*', '南面称王', 2, 5, 4, '加九锡，建王号。', { prestige: 20, perm: { label: '王业', mods: { coin: 0.05 } } }, { req: ['g_gong'], goal: G.rank(2) }),
  M('g_di', '*', '承天受命', 2, 6, 4, '受禅登坛，改元建号。', { perm: { label: '天命', mods: { legit: 1, loyalty: 5 } } }, { req: ['g_wang'], goal: G.rank(3) }),
  M('g_tong', '*', '混一宇内', 1, 6, 4, '四海一家，天下归心。', { perm: { label: '混一宇内', mods: { grain: 0.1, coin: 0.1 } } }, { req: ['g_34'], goal: G.seats(60) }),
  // 后期大目标（v1.7）：称帝、坐大以后还有事可做
  M('g_jiuzhou', '*', '囊括九州', 0, 6, 6, '包举宇内，囊括四海，并吞八荒。', { prestige: 20, perm: { label: '囊括九州', mods: { forceLimit: 0.1, notCore: 5 } } }, { req: ['g_34'], goal: G.zhouN(9), minYear: 205 }),
  M('g_lvling', '*', '修订律令', 3, 5, 6, '删繁就简，定新律十八篇，天下有法可依。', { legit: 10, perm: { label: '新律', mods: { order: 5, coin: 0.05 } } }, { reqAny: ['g_tianzi', 'g_gong'], goal: G.and(G.techs(24), G.bld(6, 'academy')), minYear: 210 }),
  M('g_wanguo', '*', '万国来朝', 4, 4, 6, '四夷宾服，远国重译而至。', { prestige: 30, perm: { label: '万国来朝', mods: { tribute: 0.25, opinion: 10 } } }, { req: ['g_chao'], goal: G.vassals(4) }),
  M('g_wenzhi', '*', '偃武修文', 3, 6, 8, '天下渐定，归马于华山之阳，放牛于桃林之野。', { perm: { label: '偃武修文', mods: { sci: 0.15, upkeep: -0.15, order: 5 } } }, { req: ['g_di'], goal: G.and(G.peace(), G.order(65)) }),
  M('g_fengshan', '*', '封禅泰山', 2, 7, 4, '登泰山，筑坛祭天；降禅梁父，祭地。告成功于天地。', { prestige: 60, legit: 20, perm: { label: '封禅', mods: { legit: 1, loyalty: 5, order: 5 } } }, { req: ['g_di'], goal: G.and(G.own('taishan'), G.seats(50)) }),
  M('g_dazhi', '*', '天下大治', 1, 7, 8, '仓廪实而知礼节，衣食足而知荣辱。', { perm: { label: '天下大治', mods: { growth: 0.2, grain: 0.1, coin: 0.1 } } }, { reqAny: ['g_tong', 'g_wenzhi'], goal: G.and(G.order(75), G.grain(5000)) }),
];
MISSIONS.push(...buildTrees());
/** 一家的任务由哪几页合成：自家旧有的几项，加上通用的一页 */
const BY_TREE = new Map<string, MissionDef[]>();
for (const m of MISSIONS) (BY_TREE.get(m.tree) ?? BY_TREE.set(m.tree, []).get(m.tree)!).push(m);
/** 海外之国有自己的“立国之志”，不走汉地的天下之志 */
export const treesOf = (f: FacId) => [...(BY_TREE.has(TRIBE[f]?.of ?? f) ? [TRIBE[f]?.of ?? f] : []), realmy(f) ? 'r*' : '*'];
export const missionsIn = (tree: string) => BY_TREE.get(tree) ?? [];
/** 推行要几季：要先做到什么才开得了头的，减半 */
export const turnsOf = (m: MissionDef) => (m.goal ? Math.max(1, Math.ceil(m.turns / 2)) : m.turns);

// —— 奖励 ——
export function rewardLines(r: Reward): string[] {
  const out: string[] = [];
  const res: [keyof Reward, string][] = [['grain', '粮'], ['coin', '钱'], ['man', '兵源'], ['sci', '学'], ['prestige', '名望'], ['legit', '大义'], ['horse', '马'], ['iron', '铁']];
  const rs = res.filter(([k]) => r[k]).map(([k, n]) => `${n} ${(r[k] as number) > 0 ? '+' : '−'}${Math.abs(r[k] as number)}`);
  if (rs.length) out.push(rs.join('，'));
  if (r.buff) out.push(`${r.buff.turns} 季内：${modsText(r.buff.mods)}`);
  if (r.perm) out.push(`永久：${modsText(r.perm.mods)}`);
  if (r.chars?.length) out.push(`人物来投：${r.chars.map(charName).join('、')}`);
  if (r.free) out.push(`在野名士${'〇一二三四五六七八九十'[Math.min(10, r.free)]}人来投`);
  if (r.army) out.push(`精兵：${r.army.name}（${[r.army.inf && `${r.army.inf}营步卒`, r.army.arc && `${r.army.arc}营弓弩手`, r.army.cav && `${r.army.cav}营骑`].filter(Boolean).join('、')}）`);
  if (r.claims?.length) out.push(`宣称 ${r.claims.length} 郡：${r.claims.slice(0, 4).map(cname).join('、')}${r.claims.length > 4 ? '等' : ''}（宣战有名，攻下即为故地）`);
  if (r.land?.length) out.push(`宣称${r.land.map(cname).join('、')}，两年内当地招抚更易成功`);
  if (r.order) out.push(`各郡民心 ${r.order > 0 ? '+' : '−'}${Math.abs(r.order)}`);
  if (r.text) out.push(r.text);
  return out;
}

export function giveChar(st: GameState, f: FacId, id: string): string | null {
  const c = char(st, id);
  if (!c || c.status === 'dead') return null;
  const F = st.facs[f];
  if (c.fac === f && c.status === 'active') return null;
  if (c.status === 'unborn') {
    if (yearOf(st.turn) - c.born < 15) return null;
    debut(st, c);
  }
  if (c.status === 'free' || c.fac === 'none') { c.fac = f; c.status = 'active'; c.loyalty = 70; return c.name; }
  if (c.status === 'captive') return null;
  const O = st.facs[c.fac];
  if (O && O.ruler === c.id) return null;
  if (c.loyalty < 75 || (c.sworn && c.sworn === F.ruler)) { defect(st, c.id, f); c.loyalty = 70; return c.name; }
  return null;
}
/** 把好处（或代价）落到实处，返回前来投效的人。key 用来记增益 */
export function grant(st: GameState, f: FacId, key: string, r: Reward): string[] {
  const F = st.facs[f];
  F.grain = Math.max(0, F.grain + (r.grain ?? 0)); F.coin += r.coin ?? 0; F.manpower = Math.max(0, F.manpower + (r.man ?? 0)); F.sci += r.sci ?? 0;
  F.prestige += r.prestige ?? 0; F.horse = Math.max(0, F.horse + (r.horse ?? 0)); F.iron = Math.max(0, F.iron + (r.iron ?? 0));
  if (r.legit) F.legit = Math.max(0, Math.min(100, F.legit + r.legit));
  if (r.buff) addBuff(st, F, 'm_' + key, r.buff.label, r.buff.mods, r.buff.turns);
  if (r.perm) addBuff(st, F, r.perm.id ?? 'm_' + key, r.perm.label, r.perm.mods);
  const came: string[] = [];
  for (const id of r.chars ?? []) { const n = giveChar(st, f, id); if (n) came.push(n); }
  if (r.chars?.length && !came.length) F.prestige += 10; // 人没来，名声还在
  for (let i = 0; i < (r.free ?? 0); i++) {
    const c = st.chars.filter((x) => x.status === 'free' && !outsider(f, x)).sort((a, b) => b.pol + b.wit + b.lead - a.pol - a.wit - a.lead)[0];
    if (!c && realmy(f)) { const g = genChar(st, f, { age: 30 }); g.wit = Math.min(18, g.wit + 4); g.pol = Math.min(18, g.pol + 4); g.note = '应召而来'; came.push(g.name); }
    if (c) { c.fac = f; c.status = 'active'; c.loyalty = 70; came.push(c.name); }
  }
  if (r.army && F.capital) {
    const g = r.army.gen && char(st, r.army.gen)?.fac === f && char(st, r.army.gen)?.status === 'active' && !st.armies.some((a) => a.gen === r.army!.gen) ? r.army.gen : undefined;
    const loc = county(st, F.capital).owner === f ? F.capital : countiesOf(st, f)[0]?.id;
    if (loc) spawnArmy(st, f, loc, r.army.inf, r.army.cav, r.army.arc, g, r.army.morale ?? 75);
  }
  for (const id of r.claims ?? []) if (!F.claims.includes(id)) F.claims.push(id);
  // 任务不白送城：给的是名分（宣称）和人心（该州招抚更易成）
  for (const id of r.land ?? []) {
    const c = county(st, id);
    if (c.owner === f) continue;
    if (!F.claims.includes(c.jun)) F.claims.push(c.jun);
    anfu(st, f, c.zhou, 8);
  }
  if (r.order) for (const c of countiesOf(st, f)) c.order = Math.max(0, Math.min(100, c.order + r.order));
  r.fn?.(st, f);
  return came;
}
