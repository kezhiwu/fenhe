// 任务书（参考钢铁雄心的国策树）：一次推行一项，推行要若干季，期满且目标达成即完成。
// 有前置、互斥分支；奖励有限时增益、永久增益、人物、钱粮、精兵、宣称与地盘。史实线与幻想线并存。
import { SITE_BY_ID } from '../data/sites';
import { defect } from './diplo';
import { spawnArmy } from './factions';
import { addBuff, modsText, type Mods } from './mods';
import { debut, seats } from './life';
import type { FacId, GameState } from './types';
import { allied, armiesOf, char, countiesOf, county, log, size, yearOf } from './util';
import { anfu, tell } from './evkit';
import { FAR_IDS, fiefOf, metList } from './foreign';
import { auxOf, martsOf } from './tribe';
import { isFar, TRIBE } from '../data/tribes';

/** test：现在是否达成；fail：是否已不可能达成（如所需人物已死），推行中遇到就取消任务 */
export interface Goal { text: string; test: (st: GameState, f: FacId) => boolean; prog?: (st: GameState, f: FacId) => [number, number]; fail?: (st: GameState, f: FacId) => boolean }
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

// —— 目标的写法 ——
const cname = (id: string) => SITE_BY_ID.get(id)?.name ?? id;
const own1 = (st: GameState, f: FacId, id: string) => st.counties.find((c) => c.id === id)?.owner === f;
const G = {
  seats: (n: number): Goal => ({ text: `据有 ${n} 郡`, test: (st, f) => seats(st, f) >= n, prog: (st, f) => [seats(st, f), n] }),
  own: (...ids: string[]): Goal => ({ text: `据有${ids.map(cname).join('、')}`, test: (st, f) => ids.every((id) => own1(st, f, id)), prog: (st, f) => [ids.filter((id) => own1(st, f, id)).length, ids.length] }),
  ownN: (n: number, ...ids: string[]): Goal => ({ text: `${ids.map(cname).join('、')}中据有 ${n} 处`, test: (st, f) => ids.filter((id) => own1(st, f, id)).length >= n, prog: (st, f) => [ids.filter((id) => own1(st, f, id)).length, n] }),
  zhou: (zhou: string): Goal => ({
    text: `${zhou}全境归一`,
    test: (st, f) => st.counties.filter((c) => c.kind === 'seat' && c.zhou === zhou).every((c) => c.owner === f),
    prog: (st, f) => { const all = st.counties.filter((c) => c.kind === 'seat' && c.zhou === zhou); return [all.filter((c) => c.owner === f).length, all.length]; },
  }),
  anyZhou: (): Goal => ({
    text: '占全某一州（至少 3 郡）',
    test: (st, f) => {
      const by = new Map<string, [number, number]>();
      for (const c of st.counties) if (c.kind === 'seat') { const x = by.get(c.zhou) ?? [0, 0]; x[1]++; if (c.owner === f) x[0]++; by.set(c.zhou, x); }
      return [...by.values()].some(([m, a]) => a >= 3 && m === a);
    },
  }),
  ally: (n = 1): Goal => ({ text: n === 1 ? '有一个盟友' : `有 ${n} 个盟友`, test: (st, f) => Object.keys(st.facs).filter((o) => o !== f && st.facs[o].alive && allied(st, f, o) && st.facs[o].overlord !== f && st.facs[f].overlord !== o).length >= n }),
  patron: (): Goal => ({ text: '依附一方诸侯，或与之结盟', test: (st, f) => !!st.facs[f].overlord || Object.keys(st.facs).some((o) => o !== f && st.facs[o].alive && allied(st, f, o)) }),
  vassals: (n: number): Goal => ({ text: `有 ${n} 个附庸`, test: (st, f) => Object.values(st.facs).filter((o) => o.alive && o.overlord === f).length >= n }),
  rank: (r: number): Goal => ({ text: ['', '进位为公', '进位为王', '即皇帝位'][r], test: (st, f) => st.facs[f].rank >= r }),
  emperor: (): Goal => ({ text: '天子在你手中', test: (st, f) => st.flags.emperor === f }),
  people: (n: number): Goal => ({ text: `麾下人物 ${n} 位`, test: (st, f) => people(st, f) >= n, prog: (st, f) => [people(st, f), n] }),
  has: (...ids: string[]): Goal => ({ text: `${ids.map((id) => nameOf(id)).join('、')}在麾下`, test: (st, f) => ids.every((id) => { const c = char(st, id); return !!c && c.status === 'active' && c.fac === f; }), fail: (st) => ids.some((id) => dead(st, id)) }),
  hasN: (n: number, ...ids: string[]): Goal => ({ text: `${ids.map((id) => nameOf(id)).join('、')}中有 ${n} 位在麾下`, test: (st, f) => ids.filter((id) => { const c = char(st, id); return !!c && c.status === 'active' && c.fac === f; }).length >= n, fail: (st) => ids.filter((id) => !dead(st, id)).length < n }),
  /** 某人尚在人世，且没有为别家所用（在野、未出仕或已在本方） */
  unclaimed: (id: string): Goal => ({ text: `${nameOf(id)}尚在、未仕他人`, test: (st, f) => { const c = char(st, id); return !!c && c.status !== 'dead' && (c.fac === f || c.fac === 'none' || c.status === 'free' || c.status === 'unborn'); } }),
  wins: (n: number): Goal => ({ text: `累计打赢 ${n} 仗`, test: (st, f) => st.facs[f].wins >= n, prog: (st, f) => [st.facs[f].wins, n] }),
  batt: (n: number): Goal => ({ text: `兵力达到 ${n} 营`, test: (st, f) => batt(st, f) >= n, prog: (st, f) => [Math.round(batt(st, f)), n] }),
  grain: (n: number): Goal => ({ text: `存粮 ${n}`, test: (st, f) => st.facs[f].grain >= n, prog: (st, f) => [Math.round(st.facs[f].grain), n] }),
  imps: (n: number, ...imps: string[]): Goal => ({ text: `拥有 ${n} 处${imps.map((i) => ({ farm: '农田', colony: '军屯', pasture: '牧场', town: '市镇', mine: '矿冶' } as Record<string, string>)[i]).join('或')}`, test: (st, f) => impN(st, f, imps) >= n, prog: (st, f) => [impN(st, f, imps), n] }),
  bld: (n: number, b: 'academy' | 'granary' | 'walls'): Goal => ({ text: `建成 ${n} 座${{ academy: '学宫', granary: '粮仓', walls: '城墙' }[b]}`, test: (st, f) => countiesOf(st, f).filter((c) => (c.blds[b] ?? 0) > 0).length >= n }),
  order: (n: number): Goal => ({ text: `各郡民心平均 ${n}`, test: (st, f) => avgOrder(st, f) >= n, prog: (st, f) => [Math.round(avgOrder(st, f)), n] }),
  gone: (fac: string, name: string): Goal => ({ text: `${name}覆灭或称臣`, test: (st, f) => !st.facs[fac]?.alive || st.facs[fac]?.overlord === f }),
  ruler: (id: string): Goal => ({ text: `${nameOf(id)}仍为主公`, test: (st, f) => st.facs[f].ruler === id && !dead(st, id), fail: (st, f) => st.facs[f].ruler !== id || dead(st, id) }),
  techs: (n: number): Goal => ({ text: `学成方略 ${n} 项`, test: (st, f) => st.facs[f].techs.length >= n, prog: (st, f) => [st.facs[f].techs.length, n] }),
  zhouN: (n: number): Goal => ({ text: `在 ${n} 个州据有郡城`, test: (st, f) => zhous(st, f) >= n, prog: (st, f) => [zhous(st, f), n] }),
  peace: (): Goal => ({ text: '没有在打仗', test: (st, f) => !Object.keys(st.facs).some((o) => st.rels[[f, o].sort().join('|')]?.war) }),
  // —— 异域之志用的 ——
  metAny: (n: number): Goal => ({ text: `与 ${n} 个外国通使`, test: (st, f) => metList(st, f).length >= n, prog: (st, f) => [metList(st, f).length, n] }),
  met: (n: number, ...ids: string[]): Goal => ({ text: ids.length === 1 ? `与${realmName(ids[0])}通使` : `${ids.map(realmName).join('、')}中与 ${n} 国通使`, test: (st, f) => metOf(st, f, ids) >= n, prog: (st, f) => [metOf(st, f, ids), n] }),
  marts: (n: number, ...ids: string[]): Goal => ({
    text: ids.length ? `与${realmName(ids[0])}或${realmName(ids[1])}互市` : `与 ${n} 个外国互市`,
    test: (st, f) => farMarts(st, f, ids) >= n, prog: (st, f) => [farMarts(st, f, ids), n],
  }),
  fiefs: (n: number): Goal => ({ text: `册封 ${n} 个外国`, test: (st, f) => fiefs(st, f) >= n, prog: (st, f) => [fiefs(st, f), n] }),
  farAux: (): Goal => ({ text: '军中有外国借来的兵', test: (st, f) => auxOf(st, f).some((a) => isFar(a.aux!.of)) }),
  and: (...gs: Goal[]): Goal => ({ text: gs.map((g) => g.text).join('，且'), test: (st, f) => gs.every((g) => g.test(st, f)), fail: (st, f) => gs.some((g) => !!g.fail?.(st, f)) }),
  or: (...gs: Goal[]): Goal => ({ text: gs.map((g) => g.text).join('，或'), test: (st, f) => gs.some((g) => g.test(st, f)), fail: (st, f) => gs.every((g) => !!g.fail?.(st, f)) }),
};
const NAMES: Record<string, string> = {
  zhugeliang: '诸葛亮', guanyu: '关羽', zhangfei: '张飞', zhaoyun: '赵云', machao: '马超', huangzhong: '黄忠', lvbu: '吕布',
  tianfeng: '田丰', jushou: '沮授', yuanshang: '袁尚', yuantan: '袁谭', zhouyu: '周瑜', sunce: '孙策',
};
const nameOf = (id: string) => NAMES[id] ?? id;
const realmName = (id: string) => TRIBE[id].name;
const metOf = (st: GameState, f: FacId, ids: string[]) => metList(st, f).filter((t) => ids.includes(t)).length;
const farMarts = (st: GameState, f: FacId, ids: string[]) => martsOf(st, f).filter((t) => isFar(t) && (!ids.length || ids.includes(t))).length;
const fiefs = (st: GameState, f: FacId) => FAR_IDS.filter((t) => fiefOf(st, t) === f).length;
const dead = (st: GameState, id: string) => { const c = char(st, id); return !c || c.status === 'dead'; };
const people = (st: GameState, f: FacId) => st.chars.filter((c) => c.fac === f && c.status === 'active').length;
const batt = (st: GameState, f: FacId) => armiesOf(st, f).reduce((s, a) => s + size(a), 0);
const impN = (st: GameState, f: FacId, imps: string[]) => countiesOf(st, f).reduce((s, c) => s + c.tiles.filter((t) => t.imp && imps.includes(t.imp) && t.lvl > 0).length, 0);
const zhous = (st: GameState, f: FacId) => new Set(countiesOf(st, f).filter((c) => c.kind === 'seat').map((c) => c.zhou)).size;
const avgOrder = (st: GameState, f: FacId) => { const cs = countiesOf(st, f); return cs.length ? cs.reduce((s, c) => s + c.order, 0) / cs.length : 0; };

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
  M('g_hold', '*', '立足之地', 2, 1, 2, '有了根据之地，才谈得上进取。', { coin: 150, perm: { label: '根据之地', mods: { forceLimit: 0.1 } } }, { req: ['g_bing'], goal: G.seats(6) }),
  M('g_xue', '*', '立学校官', 4, 1, 4, '郡国皆立学官，选明经者教授。', { perm: { label: '立学校官', mods: { sci: 0.1 } } }, { req: ['g_xian'], goal: G.bld(2, 'academy') }),
  M('g_cang', '*', '高筑墙，广积粮', 0, 2, 4, '仓廪实而后可图远略。', { perm: { label: '高筑墙广积粮', mods: { garrison: 0.2, grain: 0.05 } } }, { req: ['g_shuili'], goal: G.grain(1000) }),
  M('g_wangdao', '*', '王道', 1, 2, 6, '以德服人，中心悦而诚服。与“霸道”只能选一。', { legit: 10, perm: { label: '王道', mods: { order: 5, legit: 0.5 } } }, { req: ['g_hold'], excl: ['g_badao'] }),
  M('g_badao', '*', '霸道', 3, 2, 6, '以力假仁，兵强马壮者为天子。与“王道”只能选一。', { prestige: 10, perm: { label: '霸道', mods: { att: 0.05, exhaustion: -0.25 } } }, { req: ['g_hold'], excl: ['g_wangdao'] }),
  M('g_yang', '*', '养兵十万', 0, 3, 6, '兵精粮足，方可横行天下。', { perm: { label: '养兵之道', mods: { upkeep: -0.1 } } }, { req: ['g_cang'], goal: G.batt(40) }),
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

  // ———— 刘备：兴复汉室 ————
  M('lb_taoyuan', 'liubei', '桃园结义', 2, 0, 2, '“不求同年同月同日生，但愿同年同月同日死。”', { legit: 5, perm: { label: '桃园之义', mods: { loyalty: 5 } } }),
  M('lb_yiyong', 'liubei', '义勇讨贼', 1, 1, 4, '率乡勇从征，积功渐显。', { prestige: 15, army: { name: '涿郡义勇', inf: 2, cav: 1, arc: 0, morale: 70 } }, { req: ['lb_taoyuan'], goal: G.wins(3) }),
  M('lb_renyi', 'liubei', '仁义布于四海', 3, 1, 4, '宽仁厚德，民心归附。', { perm: { label: '仁义之名', mods: { order: 3, man: 0.1 } } }, { req: ['lb_taoyuan'], goal: G.order(55) }),
  M('lb_yiren', 'liubei', '寄人篱下', 0, 2, 4, '依附强援，韬光养晦，以待天时。与“自立门户”只能选一。', { prestige: 10, chars: ['zhaoyun'], perm: { label: '韬光养晦', mods: { prestige: 0.5 } } }, { req: ['lb_yiyong'], excl: ['lb_zili'], goal: G.patron() }),
  M('lb_xuzhou', 'liubei', '领徐州', 1, 2, 4, '陶谦病笃，三让徐州。', { coin: 300, chars: ['mizhu', 'sunqian'], perm: { label: '糜氏资财', mods: { coin: 0.05 } } }, { req: ['lb_yiyong'], goal: G.ownN(1, 'xiapi', 'pengcheng', 'donghai') }),
  M('lb_gumao', 'liubei', '三顾茅庐', 0, 3, 6, '闻卧龙之名，三往乃见。', { chars: ['zhugeliang'] }, { reqAny: ['lb_yiren', 'lb_xuzhou'], minYear: 198, avail: G.unclaimed('zhugeliang') }),
  M('lb_longzhong', 'liubei', '隆中对', 0, 4, 4, '“跨有荆、益，保其岩阻……”', { claims: [...JING, ...YI], perm: { label: '隆中之策', mods: { sci: 0.1 } } }, { req: ['lb_gumao'], goal: G.has('zhugeliang') }),
  M('lb_jing', 'liubei', '跨有荆州', 0, 5, 4, '荆州北据汉沔，利尽南海，用武之国。', { chars: ['huangzhong', 'weiyan'], perm: { label: '荆楚之众', mods: { man: 0.1 } } }, { req: ['lb_longzhong'], goal: G.ownN(3, ...JING) }),
  M('lb_yi', 'liubei', '取益州', 1, 5, 4, '益州险塞，沃野千里，天府之土。', { chars: ['fazheng'], perm: { label: '天府之国', mods: { coin: 0.1, grain: 0.05 } }, claims: ['hanzhong'] }, { req: ['lb_longzhong'], goal: G.own('shujun') }),
  M('lb_hanzhong', 'liubei', '汉中称王', 0, 6, 4, '夺汉中，进位汉中王。', { prestige: 30, perm: { label: '汉中王', mods: { att: 0.05, moraleRegen: 5 } } }, { reqAny: ['lb_jing', 'lb_yi'], goal: G.own('hanzhong', 'shujun') }),
  M('lb_wuhu', 'liubei', '五虎上将', 2, 5, 4, '关张赵马黄，并列五虎。', { perm: { label: '五虎上将', mods: { att: 0.08 } } }, { reqAny: ['lb_yi', 'lb_luoyang'], goal: G.hasN(4, 'guanyu', 'zhangfei', 'zhaoyun', 'machao', 'huangzhong') }),
  M('lb_zili', 'liubei', '自立门户', 3, 2, 4, '大丈夫岂能久居人下？据地自立。与“寄人篱下”只能选一。（幻想线）', { army: { name: '白毦兵', inf: 3, cav: 0, arc: 1, morale: 85, gen: 'chendao' }, chars: ['chendao'], perm: { label: '自立门户', mods: { def: 0.05 } } }, { req: ['lb_yiyong'], excl: ['lb_yiren'], goal: G.seats(4), fantasy: true }),
  M('lb_hebei', 'liubei', '北收幽冀', 3, 3, 4, '还乡涿郡，收燕赵之士。（幻想线）', { chars: ['tianyu', 'jianyong'], perm: { label: '燕赵骑士', mods: { cav: 0.1 } } }, { req: ['lb_zili'], goal: G.and(G.own('zhuojun'), G.ownN(2, 'zhongshan', 'hejian', 'bohai', 'changshan', 'anping')), fantasy: true }),
  M('lb_zhongyuan', 'liubei', '逐鹿中原', 3, 4, 4, '提兵南下，问鼎中原。（幻想线）', { prestige: 20, claims: SILI }, { req: ['lb_hebei'], goal: G.ownN(2, 'chenliu', 'yingchuan', 'henan', 'dongjun'), fantasy: true }),
  M('lb_luoyang', 'liubei', '还于旧都', 3, 5, 4, '扫清宫禁，还都洛阳。（幻想线）', { legit: 15, perm: { label: '还于旧都', mods: { legit: 1 } } }, { req: ['lb_zhongyuan'], goal: G.own('henan'), fantasy: true }),
  M('lb_zhongxing', 'liubei', '中兴汉室', 3, 6, 6, '光武之业，再见于今日。（幻想线）', { perm: { label: '中兴汉室', mods: { order: 5, loyalty: 10, legit: 1 } } }, { req: ['lb_luoyang'], goal: G.or(G.emperor(), G.rank(3)), fantasy: true }),

  // ———— 曹操：奉天子以令不臣 ————
  M('cc_qibing', 'cao', '陈留起兵', 2, 0, 2, '散家财，合义兵。', { man: 4, perm: { label: '散家财募兵', mods: { recruit: -0.1 } } }),
  M('cc_yanzhou', 'cao', '入主兖州', 1, 1, 4, '鲍信等迎曹操领兖州牧，击破青州黄巾，收其精锐。', { army: { name: '青州兵', inf: 6, cav: 0, arc: 0, morale: 70 } }, { req: ['cc_qibing'], goal: G.ownN(3, 'dongjun', 'chenliu', 'jiyin', 'shanyang', 'jibei', 'taishan') }),
  M('cc_hubao', 'cao', '虎豹骑', 2, 2, 4, '选天下骁锐，以宗族统之。', { army: { name: '虎豹骑', inf: 0, cav: 5, arc: 0, morale: 90, gen: 'caochun' } }, { req: ['cc_yanzhou'], goal: G.imps(2, 'pasture') }),
  M('cc_tianzi', 'cao', '奉迎天子', 1, 2, 4, '迎天子都许，挟天子以令诸侯。与“自取天下”只能选一。', { legit: 10, perm: { id: 'fengtianzi', label: '奉天子以令不臣', mods: { legit: 1 } }, text: '宣战有名' }, { req: ['cc_yanzhou'], excl: ['cc_ziqu'], goal: G.emperor() }),
  M('cc_tuntian', 'cao', '许下屯田', 0, 2, 4, '募民屯田许下，得谷百万斛。', { grain: 300, perm: { label: '许下屯田', mods: { grain: 0.1, colonyF: 1 } } }, { req: ['cc_yanzhou'], goal: G.imps(5, 'farm', 'colony') }),
  M('cc_qiuxian', 'cao', '求贤令', 0, 3, 4, '唯才是举，吾得而用之。', { free: 2, perm: { label: '唯才是举', mods: { charCost: -0.25 } } }, { req: ['cc_tuntian'], goal: G.people(15) }),
  M('cc_guandu', 'cao', '官渡之战', 1, 3, 4, '与袁绍决战于官渡。', { prestige: 30, perm: { label: '官渡之威', mods: { att: 0.05 } } }, { req: ['cc_tianzi'], goal: G.or(G.own('weijun'), G.gone('yuan', '袁绍')) }),
  M('cc_hebei', 'cao', '平定河北', 1, 4, 4, '扫平袁氏，尽得冀州。', { perm: { label: '河北之众', mods: { man: 0.15 } } }, { req: ['cc_guandu'], goal: G.zhou('冀州') }),
  M('cc_tongque', 'cao', '铜雀台', 0, 4, 8, '筑铜雀台于邺，文士云集。', { perm: { label: '建安风骨', mods: { prestige: 1, sci: 0.1 } } }, { req: ['cc_qiuxian'], avail: G.own('weijun') }),
  M('cc_wuhuan', 'cao', '北征乌桓', 0, 5, 4, '出卢龙塞，登白狼山，斩蹋顿。', { horse: 20, perm: { label: '乌桓突骑', mods: { cav: 0.1, horse: 2 } } }, { req: ['cc_hebei'], goal: G.or(G.own('wuhuan_lx'), G.gone('wuhuan', '乌桓')) }),
  M('cc_nanzheng', 'cao', '南征荆州', 1, 5, 4, '刘琮举州而降，得荆州水军。', { perm: { label: '荆州水军', mods: { river: 0.2 } } }, { req: ['cc_hebei'], goal: G.own('xiangyang', 'nanjun') }),
  M('cc_weiwang', 'cao', '魏公魏王', 2, 5, 4, '受魏公之封，加九锡。', { perm: { label: '魏国', mods: { coin: 0.1, loyalty: 5 } } }, { req: ['cc_hebei'], goal: G.rank(2) }),
  M('cc_ziqu', 'cao', '自取天下', 3, 2, 4, '“宁我负人，毋人负我。”不挟天子，径以兵威取天下。与“奉迎天子”只能选一。（幻想线）', { legit: -10, perm: { label: '自取天下', mods: { att: 0.08, exhaustion: -0.2 } } }, { req: ['cc_yanzhou'], excl: ['cc_tianzi'], goal: G.seats(10), fantasy: true }),
  M('cc_guanzhong', 'cao', '西取关中', 3, 3, 4, '先定关中，据崤函之固以临天下。（幻想线）', { chars: ['machao'], perm: { label: '西凉铁骑', mods: { cav: 0.1 } } }, { req: ['cc_ziqu'], goal: G.own('jingzhao', 'pingyi', 'fufeng'), fantasy: true }),
  M('cc_chengdi', 'cao', '魏武称帝', 3, 4, 4, '“若天命在吾”，便不做周文王。（幻想线）', { perm: { label: '魏武受命', mods: { legit: 1, order: 3 } } }, { req: ['cc_guanzhong'], goal: G.rank(3), fantasy: true }),

  // ———— 孙氏：江东基业 ————
  M('sc_yuxi', 'sunce', '传国玉玺', 2, 0, 2, '讨董入洛，于井中得传国玉玺。', { prestige: 15, perm: { label: '玉玺在手', mods: { legit: 0.5 } } }),
  M('sc_jiangdong', 'sunce', '平定江东', 1, 1, 4, '渡江转战，所向皆破。', { chars: ['zhouyu'], perm: { label: '江东子弟', mods: { man: 0.1 } } }, { req: ['sc_yuxi'], goal: G.ownN(2, 'danyang', 'wujun', 'kuaiji', 'jiujiang', 'lujiang') }),
  M('sc_shanyue', 'sunce', '讨伐山越', 0, 2, 4, '深入山险，括其精壮为兵。', { army: { name: '解烦兵', inf: 4, cav: 0, arc: 0, morale: 80 }, perm: { label: '山越精兵', mods: { man: 0.1 } } }, { req: ['sc_jiangdong'], goal: G.ownN(1, 'shanyue', 'shanyue_kj', 'minyue') }),
  M('sc_shuijun', 'sunce', '训练水军', 2, 2, 6, '造楼船斗舰，习水战。', { perm: { label: '长江天险', mods: { river: 0.25, def: 0.05 } } }, { req: ['sc_jiangdong'] }),
  M('sc_jiangxia', 'sunce', '攻取江夏', 1, 3, 4, '破黄祖，报父仇。', { chars: ['ganning'], prestige: 15 }, { req: ['sc_jiangdong'], goal: G.own('jiangxia') }),
  M('sc_chibi', 'sunce', '赤壁之战', 2, 3, 4, '火烧连船，北军大溃。', { prestige: 30, perm: { label: '赤壁之威', mods: { def: 0.1 } } }, { req: ['sc_shuijun'], goal: G.own('nanjun') }),
  M('sc_jiaozhou', 'sunce', '收服交州', 0, 3, 4, '遣步骘南下，士燮率兄弟奉承节度。', { perm: { label: '南海珠玑', mods: { coin: 0.1 } } }, { req: ['sc_shanyue'], goal: G.or(G.own('nanhai'), G.gone('shixie', '士燮')) }),
  M('sc_jingzhou', 'sunce', '全据荆州', 1, 4, 4, '袭取江陵，尽有荆州之地。', { perm: { label: '全据长江', mods: { grain: 0.1 } } }, { reqAny: ['sc_chibi', 'sc_jiangxia'], goal: G.ownN(4, ...JING) }),
  M('sc_yizhou', 'sunce', '浮海求夷洲', 0, 4, 8, '遣将浮海，求夷洲及亶洲。', { man: 10, perm: { label: '浮海', mods: { coin: 0.05, man: 0.05 } } }, { req: ['sc_jiaozhou'], avail: G.ownN(1, 'kuaiji', 'wujun') }),
  M('sc_wuwang', 'sunce', '吴王', 1, 5, 4, '受封吴王，割据江东。', { perm: { label: '吴国', mods: { coin: 0.05, loyalty: 5 } } }, { req: ['sc_jingzhou'], goal: G.rank(2) }),
  M('sc_xiaoba', 'sunce', '小霸王不死', 3, 1, 4, '严加护卫，孙策躲过许贡门客的刺杀。（幻想线，需孙策在位）', { text: '孙策不会遇刺，寿数延长', perm: { label: '小霸王', mods: { att: 0.05 } }, fn: (st) => { st.flags.sunceGuard = true; const c = char(st, 'sunce'); if (c) c.dies = Math.max(c.dies, 230); } }, { req: ['sc_yuxi'], avail: G.ruler('sunce'), fantasy: true }),
  M('sc_xudu', 'sunce', '奇袭许都', 3, 2, 4, '乘曹袁相持，阴袭许昌，迎汉帝。（幻想线）', { legit: 10, perm: { label: '奇袭许都', mods: { att: 0.05, siege: 0.15 } } }, { req: ['sc_xiaoba'], goal: G.own('yingchuan'), fantasy: true }),
  M('sc_zhongyuan', 'sunce', '饮马黄河', 3, 3, 4, '北渡淮泗，与群雄争衡中原。（幻想线）', { prestige: 20, claims: ['chenliu', 'dongjun', 'henan', 'liangguo', 'peiguo'] }, { req: ['sc_xudu'], goal: G.seats(25), fantasy: true }),
  M('sc_tianxia', 'sunce', '江东称帝', 3, 4, 4, '据江淮之地，建号称尊。（幻想线）', { perm: { label: '江东天命', mods: { legit: 1, order: 3 } } }, { req: ['sc_zhongyuan'], goal: G.rank(3), fantasy: true }),

  // ———— 袁绍：四世三公 ————
  M('ys_mengzhu', 'yuan', '关东盟主', 2, 0, 2, '关东州郡起兵讨董，推袁绍为盟主。', { prestige: 20, perm: { label: '四世三公', mods: { prestige: 0.5 } } }),
  M('ys_jizhou', 'yuan', '夺取冀州', 1, 1, 4, '胁韩馥让冀州。', { coin: 200, perm: { label: '冀州殷富', mods: { coin: 0.05 } } }, { req: ['ys_mengzhu'], goal: G.own('weijun') }),
  M('ys_heishan', 'yuan', '剿灭黑山', 0, 2, 4, '讨平黑山诸部。', { man: 8, perm: { label: '黑山余众', mods: { man: 0.1 } } }, { req: ['ys_jizhou'], goal: G.or(G.own('heishan'), G.gone('zhangyan', '张燕')) }),
  M('ys_yijing', 'yuan', '攻破易京', 1, 2, 4, '掘地道破易京，公孙瓒自焚。', { prestige: 20, perm: { label: '河北霸主', mods: { forceLimit: 0.1 } } }, { req: ['ys_jizhou'], goal: G.or(G.own('yijing'), G.gone('gongsunzan', '公孙瓒')) }),
  M('y_heir', 'yuan', '早定储嗣', 0, 3, 4, '早立嗣子，免兄弟阋墙。', { text: '袁氏分裂的可能大减', perm: { label: '储嗣已定', mods: { loyalty: 5 } } }, { req: ['ys_heishan'], goal: G.or(G.has('yuanshang'), G.has('yuantan')) }),
  M('ys_chijiu', 'yuan', '持久之计', 2, 2, 4, '用田丰、沮授之谋：分兵扰敌，三年可坐克。与“速战之策”只能选一。', { perm: { label: '持久之计', mods: { def: 0.1, upkeep: -0.1 } } }, { req: ['ys_jizhou'], excl: ['ys_suzhan'] }),
  M('ys_suzhan', 'yuan', '速战之策', 3, 2, 4, '用郭图、审配之议：以众击寡，一战而定。与“持久之计”只能选一。', { perm: { label: '速战之策', mods: { att: 0.08, siege: 0.15 } } }, { req: ['ys_jizhou'], excl: ['ys_chijiu'] }),
  M('ys_guandu', 'yuan', '兵临官渡', 1, 3, 4, '大军渡河，进逼官渡。', { legit: 5, coin: 150 }, { req: ['ys_yijing'], goal: G.own('chenliu', 'dongjun') }),
  M('ys_xudu', 'yuan', '奉迎天子', 1, 4, 4, '攻下许都，迎天子还邺。', { perm: { label: '奉天子', mods: { legit: 1 } } }, { req: ['ys_guandu'], goal: G.or(G.own('yingchuan'), G.emperor()) }),
  M('ys_qingzhou', 'yuan', '经营青州', 3, 3, 4, '以袁谭为青州刺史，东抚海岱。', { grain: 200, perm: { label: '青州之粟', mods: { grain: 0.05 } } }, { reqAny: ['ys_chijiu', 'ys_suzhan'], goal: G.ownN(2, 'pingyuan', 'jinan', 'beihai', 'qiguo', 'lean') }),
  M('ys_wuhuan', 'yuan', '抚和乌桓', 2, 3, 4, '矫诏赐乌桓单于印绶，以为外援。', { perm: { label: '乌桓骑兵', mods: { cav: 0.1, tribe: 0.2 } } }, { req: ['ys_yijing'], goal: G.or(G.ally(), G.vassals(1)) }),
  M('ys_tianxia', 'yuan', '天下归心', 1, 5, 4, '四世三公，天下归心。', { perm: { label: '天下归心', mods: { order: 5, loyalty: 5 } } }, { req: ['ys_xudu'], goal: G.seats(40) }),
  M('ys_dizhi', 'yuan', '袁氏帝业', 3, 4, 4, '“袁氏当王”的谶言应验。（幻想线）', { perm: { label: '袁氏帝业', mods: { legit: 1, prestige: 1 } } }, { req: ['ys_qingzhou'], goal: G.rank(3), fantasy: true }),

  // ———— 董卓：西凉铁骑 ————
  M('dz_jinjing', 'dong', '进京', 2, 0, 2, '应何进之召，引兵入洛。', { prestige: 10, perm: { label: '西凉铁骑', mods: { cav: 0.1 } } }),
  M('dz_feili', 'dong', '废立', 1, 1, 4, '废少帝，立陈留王。', { coin: 500, legit: -10, perm: { label: '专擅朝政', mods: { prestige: 0.5 } } }, { req: ['dz_jinjing'], goal: G.emperor() }),
  M('dz_qiandu', 'dong', '迁都长安', 1, 2, 4, '焚洛阳，挟天子西迁。', { coin: 300, perm: { label: '据关中之固', mods: { def: 0.1 } } }, { req: ['dz_feili'], excl: ['dz_dongchu'], goal: G.own('jingzhao') }),
  M('dz_meiwu', 'dong', '郿坞', 1, 3, 6, '筑坞于郿，积谷为三十年储。', { grain: 2000, perm: { label: '郿坞', mods: { garrison: 0.3 } } }, { req: ['dz_qiandu'], avail: G.own('fufeng') }),
  M('dz_lvbu', 'dong', '父子之义', 2, 2, 4, '厚待吕布，誓为父子，绝其二心。（幻想线）', { text: '吕布忠心大增', perm: { label: '飞将在侧', mods: { att: 0.05 } }, fn: (st) => { const c = char(st, 'lvbu'); if (c) { c.loyMod += 30; c.loyalty = Math.max(c.loyalty, 80); } st.flags.lvbuLoyal = true; } }, { req: ['dz_jinjing'], goal: G.has('lvbu'), fantasy: true }),
  M('dz_xiliang', 'dong', '西凉根本', 3, 1, 4, '安抚羌胡，经营凉州根本。', { horse: 15, perm: { label: '羌胡之众', mods: { man: 0.1, horse: 2 } } }, { req: ['dz_jinjing'], goal: G.ownN(3, 'hanyang', 'longxi', 'anding', 'beidi', 'jincheng', 'wuwei') }),
  M('dz_dongchu', 'dong', '东出函谷', 3, 2, 4, '不迁都，以铁骑东出，击破关东联军。与“迁都长安”只能选一。（幻想线）', { perm: { label: '东出函谷', mods: { att: 0.1 } } }, { req: ['dz_xiliang'], excl: ['dz_qiandu'], goal: G.ownN(1, 'chenliu', 'yingchuan', 'nanyang'), fantasy: true }),
  M('dz_cuanhan', 'dong', '篡汉自立', 3, 3, 4, '受禅于汉，自立为帝。（幻想线）', { perm: { label: '董氏天命', mods: { legit: 1, order: 2 } } }, { reqAny: ['dz_dongchu', 'dz_meiwu'], goal: G.rank(3), fantasy: true }),

  // ———— 黄巾：黄天当立 ————
  M('hj_taiping', 'huangjin', '太平道', 2, 0, 2, '符水治病，信众遍于八州。', { man: 10, perm: { label: '流民归附', mods: { man: 0.15 } } }),
  M('hj_sanshiliu', 'huangjin', '三十六方', 1, 1, 4, '大方万余人，小方六七千，各立渠帅。', { army: { name: '黄巾力士', inf: 6, cav: 0, arc: 0, morale: 70 } }, { req: ['hj_taiping'], goal: G.seats(8) }),
  M('hj_qingzhou', 'huangjin', '青州百万', 0, 2, 4, '青州黄巾众百万，转掠兖、冀。', { man: 20, army: { name: '青州之众', inf: 8, cav: 0, arc: 0, morale: 60 } }, { req: ['hj_sanshiliu'], goal: G.ownN(2, 'pingyuan', 'jinan', 'beihai', 'qiguo', 'lean', 'donglai') }),
  M('hj_huangtian', 'huangjin', '黄天当立', 2, 2, 6, '“苍天已死，黄天当立，岁在甲子，天下大吉。”与“受招安”只能选一。（幻想线）', { legit: 20, perm: { label: '黄天', mods: { legit: 0.5, order: 3 } } }, { req: ['hj_sanshiliu'], excl: ['hj_zhaoan'], goal: G.seats(15), fantasy: true }),
  M('hj_zhaoan', 'huangjin', '受招安', 1, 2, 4, '接受朝廷招安，改编为官军。与“黄天当立”只能选一。', { text: '不再是叛军，可与各方议和', legit: 25, fn: (st, f) => { st.facs[f].rebel = false; } }, { req: ['hj_sanshiliu'], excl: ['hj_huangtian'] }),
  M('hj_heishan', 'huangjin', '黑山之众', 3, 2, 4, '联络张燕，合黑山百万之众。', { man: 10, perm: { label: '黑山', mods: { def: 0.05 } } }, { req: ['hj_sanshiliu'], goal: G.or(G.own('heishan'), G.ally()) }),
  M('hj_jiandu', 'huangjin', '定都钜鹿', 2, 3, 4, '以钜鹿为都，立天公将军之号。（幻想线）', { perm: { label: '天公之都', mods: { order: 5 } } }, { req: ['hj_huangtian'], goal: G.own('julu'), fantasy: true }),
  M('hj_taiping2', 'huangjin', '太平世界', 2, 4, 6, '人人均平，天下太平。（幻想线）', { perm: { label: '太平世界', mods: { grain: 0.1, order: 5, legit: 1 } } }, { req: ['hj_jiandu'], goal: G.seats(30), fantasy: true }),

  // ———— 异域之志：和外国打交道，哪家都能走 ————
  M('w_yiguan', 'wai', '置译馆', 2, 0, 2, '通外国，先得有人听得懂外国话。募译长，备符节，在城南留出几间客舍。', { coin: 60, perm: { label: '译馆', mods: { opinion: 5 } } }),
  M('w_zaokong', 'wai', '凿空', 2, 1, 4, '张骞出使，十三年才回来，去时百余人，回来只剩两个。路总要有人先走一遍。', { prestige: 8, coin: 120 }, { req: ['w_yiguan'], goal: G.metAny(1) }),
  M('w_xiyu', 'wai', '西域故道', 1, 2, 4, '驿亭多已坍了，井还在。沿着旧路往西，看看还有谁记得汉家。', { horse: 6, perm: { label: '西域道通', mods: { horse: 1 } } }, { req: ['w_zaokong'], goal: G.met(2, 'wusun', 'dawan', 'kangju') }),
  M('w_zhanghai', 'wai', '涨海帆樯', 3, 2, 4, '候着北风出海，候着南风回来。海商走惯了的路，使者也走得。', { coin: 150, perm: { label: '涨海通航', mods: { routeC: 0.1 } } }, { req: ['w_zaokong'], goal: G.met(2, 'wo', 'linyi', 'funan') }),
  M('w_tianma', 'wai', '天马西来', 0, 3, 4, '孝武皇帝为了几十匹好马，两次兴兵大宛。如今不必打，拿丝绢去换便是。', { horse: 10, perm: { label: '天马', mods: { cav: 0.05 } } }, { req: ['w_xiyu'], goal: G.marts(1, 'dawan', 'wusun') }),
  M('w_fojing', 'wai', '白马驮经', 1, 3, 4, '永平年间，白马驮着佛经进了洛阳。再去西边问一问，那书里到底说了些什么。', { order: 5, perm: { label: '远来的经卷', mods: { order: 2 } } }, { req: ['w_xiyu'], goal: G.met(1, 'guishuang', 'tianzhu') }),
  M('w_mingzhu', 'wai', '明珠翠羽', 3, 3, 4, '象牙、明珠、翠羽、沉香，从前只在宫里见得到，如今要让它们上市。', { coin: 200, perm: { label: '远物入市', mods: { coin: 0.04 } } }, { req: ['w_zhanghai'], goal: G.marts(3) }),
  M('w_congzheng', 'wai', '诸国从征', 4, 3, 4, '班超在西域三十一年，手下的汉兵从没多过两千，仗大半是借诸国的兵打的。', { prestige: 10, perm: { label: '诸国从征', mods: { att: 0.03 } } }, { req: ['w_zhanghai'], goal: G.farAux() }),
  M('w_ganying', 'wai', '甘英未竟', 1, 4, 6, '永元九年，甘英走到条支海边，船家说这海顺风要走三个月，逆风要走两年，他便回来了。这一回，再往前走。（幻想线）', { prestige: 25, perm: { label: '亲见大秦', mods: { sci: 0.1 } } }, { reqAny: ['w_tianma', 'w_fojing'], goal: G.met(1, 'daqin'), fantasy: true }),
  M('w_shoufeng', 'wai', '诸国受封', 3, 4, 4, '刻金印，制紫绶，写明是哪一国的王。隔着几万里，他们也愿意要这一方印。', { prestige: 15, legit: 10, perm: { label: '外藩受封', mods: { legit: 0.5 } } }, { reqAny: ['w_mingzhu', 'w_congzheng'], goal: G.fiefs(3) }),
  M('w_tu', 'wai', '四海图成', 2, 5, 6, '使者们带回来的里数、山川、物产，拼在一张大帛上。帛的边上还空着，留给以后的人。', { prestige: 30, perm: { label: '四海图', mods: { sci: 0.1, coin: 0.05, routeC: 0.1 } } }, { reqAny: ['w_ganying', 'w_shoufeng'], goal: G.metAny(8) }),
];
export const MISSION = Object.fromEntries(MISSIONS.map((m) => [m.id, m])) as Record<string, MissionDef>;
/** 互斥是双向的 */
const EXCL = new Map<string, Set<string>>();
for (const m of MISSIONS) for (const x of m.excl ?? []) { (EXCL.get(m.id) ?? EXCL.set(m.id, new Set()).get(m.id)!).add(x); (EXCL.get(x) ?? EXCL.set(x, new Set()).get(x)!).add(m.id); }

/** 一家能看到的任务：自家的树 + 通用树 + 异域之志 */
export const treesOf = (f: FacId) => [...(MISSIONS.some((m) => m.tree === f) ? [f] : []), '*', 'wai'];
export type MStatus = 'done' | 'active' | 'open' | 'locked' | 'excluded' | 'unavail';
export function missionStatus(st: GameState, f: FacId, id: string): MStatus {
  const F = st.facs[f];
  const m = MISSION[id];
  if (F.missions.includes(id)) return 'done';
  if (F.mission?.id === id) return 'active';
  for (const x of EXCL.get(id) ?? []) if (F.missions.includes(x) || F.mission?.id === x) return 'excluded';
  if (m.req && !m.req.every((r) => F.missions.includes(r))) return 'locked';
  if (m.reqAny && !m.reqAny.some((r) => F.missions.includes(r))) return 'locked';
  if ((m.minYear && yearOf(st.turn) < m.minYear) || (m.avail && !m.avail.test(st, f))) return 'unavail';
  return 'open';
}
/** 推行中的任务是否已经推行不下去：前提不再满足，或目标已不可能达成 */
export function missionBroken(st: GameState, f: FacId, m: MissionDef): string | null {
  if (m.avail && !m.avail.test(st, f)) return `前提不再满足：${m.avail.text}`;
  if (m.goal?.fail?.(st, f)) return `目标已不可能达成：${m.goal.text}`;
  return null;
}
export function whyNotStart(st: GameState, f: FacId, id: string): string | null {
  const s = missionStatus(st, f, id);
  const m = MISSION[id];
  if (s === 'done') return '已完成';
  if (s === 'active') return '正在推行';
  if (s === 'excluded') return '与已选的分支互斥';
  if (s === 'locked') return '先完成前置任务';
  if (s === 'unavail') return m.minYear && yearOf(st.turn) < m.minYear ? `${m.minYear} 年后才可推行` : `需要：${m.avail!.text}`;
  if (st.facs[f].mission) return '一次只能推行一项任务';
  if (m.goal?.fail?.(st, f)) return `目标已不可能达成：${m.goal.text}`;
  return null;
}
export function startMission(st: GameState, f: FacId, id: string): boolean {
  if (whyNotStart(st, f, id)) return false;
  st.facs[f].mission = { id, left: MISSION[id].turns, since: st.turn };
  return true;
}
export function cancelMission(st: GameState, f: FacId) { st.facs[f].mission = null; }

// —— 奖励 ——
export function rewardLines(r: Reward): string[] {
  const out: string[] = [];
  const res: [keyof Reward, string][] = [['grain', '粮'], ['coin', '钱'], ['man', '兵源'], ['sci', '学'], ['prestige', '名望'], ['legit', '大义'], ['horse', '马'], ['iron', '铁']];
  const rs = res.filter(([k]) => r[k]).map(([k, n]) => `${n} ${(r[k] as number) > 0 ? '+' : ''}${r[k]}`);
  if (rs.length) out.push(rs.join('，'));
  if (r.buff) out.push(`${r.buff.turns} 季内：${modsText(r.buff.mods)}`);
  if (r.perm) out.push(`永久：${modsText(r.perm.mods)}`);
  if (r.chars?.length) out.push(`人物来投：${r.chars.map(charName).join('、')}`);
  if (r.free) out.push(`在野名士${'〇一二三四五六七八九十'[Math.min(10, r.free)]}人来投`);
  if (r.army) out.push(`精兵：${r.army.name}（${[r.army.inf && `${r.army.inf}营步卒`, r.army.arc && `${r.army.arc}营弓弩手`, r.army.cav && `${r.army.cav}营骑`].filter(Boolean).join('、')}）`);
  if (r.claims?.length) out.push(`宣称 ${r.claims.length} 郡：${r.claims.slice(0, 4).map(cname).join('、')}${r.claims.length > 4 ? '等' : ''}（宣战有名，攻下即为故地）`);
  if (r.land?.length) out.push(`宣称${r.land.map(cname).join('、')}，两年内当地招抚更易成`);
  if (r.order) out.push(`各郡民心 +${r.order}`);
  if (r.text) out.push(r.text);
  return out;
}
let CHAR_NAMES: Map<string, string> | null = null;
export function setCharNames(m: Map<string, string>) { CHAR_NAMES = m; }
const charName = (id: string) => CHAR_NAMES?.get(id) ?? NAMES[id] ?? id;

function giveChar(st: GameState, f: FacId, id: string): string | null {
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
export function applyReward(st: GameState, f: FacId, m: MissionDef) {
  const F = st.facs[f];
  const r = m.reward;
  F.grain += r.grain ?? 0; F.coin += r.coin ?? 0; F.manpower += r.man ?? 0; F.sci += r.sci ?? 0;
  F.prestige += r.prestige ?? 0; F.horse += r.horse ?? 0; F.iron += r.iron ?? 0;
  if (r.legit) F.legit = Math.max(0, Math.min(100, F.legit + r.legit));
  if (r.buff) addBuff(st, F, 'm_' + m.id, r.buff.label, r.buff.mods, r.buff.turns);
  if (r.perm) addBuff(st, F, r.perm.id ?? 'm_' + m.id, r.perm.label, r.perm.mods);
  const came: string[] = [];
  for (const id of r.chars ?? []) { const n = giveChar(st, f, id); if (n) came.push(n); }
  if (r.chars?.length && !came.length) F.prestige += 10; // 人没来，名声还在
  for (let i = 0; i < (r.free ?? 0); i++) {
    const c = st.chars.filter((x) => x.status === 'free').sort((a, b) => b.pol + b.wit + b.lead - a.pol - a.wit - a.lead)[0];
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
  if (r.order) for (const c of countiesOf(st, f)) c.order = Math.min(100, c.order + r.order);
  r.fn?.(st, f);
  if (f === st.player) {
    log(st, `任务完成：「${m.name}」`);
    tell(st, f, `任务完成：${m.name}`, m.desc + (came.length ? `\n\n${came.join('、')}前来投效。` : ''), undefined, rewardLines(r));
  }
}

/** 每季：推进各家的任务 */
export function missionTick(st: GameState) {
  for (const F of Object.values(st.facs)) {
    if (!F.alive || !F.mission) continue;
    const m = MISSION[F.mission.id];
    if (!m) { F.mission = null; continue; }
    // 推行中前提不再满足、或目标已不可能达成：任务取消
    const broke = missionBroken(st, F.id, m);
    if (broke) {
      F.mission = null;
      if (F.id === st.player) {
        log(st, `任务取消：「${m.name}」（${broke}）`);
        tell(st, F.id, `任务取消：${m.name}`, `${broke}，「${m.name}」无法再推行下去，已经取消。条件重新满足后可以再推行。`);
      }
      continue;
    }
    if (F.mission.left > 0) F.mission.left -= 1;
    if (F.mission.left > 0) continue;
    if (m.goal && !m.goal.test(st, F.id)) {
      // 电脑等太久就放弃
      if (F.id !== st.player && st.turn - F.mission.since > m.turns + 16) F.mission = null;
      continue;
    }
    F.missions.push(m.id);
    F.mission = null;
    applyReward(st, F.id, m);
  }
}

/** 电脑选任务：先选目标已达成或没有目标的，史实线优先 */
export function aiMission(st: GameState, f: FacId) {
  const F = st.facs[f];
  if (F.mission || F.court) return;
  const open = MISSIONS.filter((m) => m.tree !== 'wai' && treesOf(f).includes(m.tree) && missionStatus(st, f, m.id) === 'open' && !m.fantasy); // 电脑不走幻想线，免得挡住史实事件；异域之志也只留给玩家
  if (!open.length) return;
  const score = (m: MissionDef) => (m.goal ? (m.goal.test(st, f) ? 3 : m.goal.prog ? (m.goal.prog(st, f)[0] / Math.max(1, m.goal.prog(st, f)[1])) * 2 : 0.5) : 2.5) + (m.tree === f ? 0.5 : 0) - m.y * 0.05;
  open.sort((a, b) => score(b) - score(a));
  if (score(open[0]) < 1) return;
  startMission(st, f, open[0].id);
}
