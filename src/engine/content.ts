// 静态内容：地形、改良、建筑、兵种、方略（科技）、国策、使命。数值都是灰盒假设，待调。
import type { Mods } from './mods';
import type { BldId, ImpId, Terrain, UnitType } from './types';

export interface Yield { F?: number; P?: number; C?: number; S?: number; iron?: number; horse?: number; man?: number }

export const TERRAIN: Record<Terrain, { name: string; y: Yield; def: number; width: number; imps: ImpId[]; color: string }> = {
  plain: { name: '平原', y: { F: 2, P: 1 }, def: 0, width: 10, imps: ['farm', 'town', 'pasture', 'colony'], color: '#D9CE9E' },
  river: { name: '河谷', y: { F: 3, C: 1 }, def: 0, width: 9, imps: ['farm', 'town', 'colony'], color: '#B9CF9A' },
  hills: { name: '丘陵', y: { F: 1, P: 2 }, def: 0.15, width: 7, imps: ['mine', 'pasture', 'farm'], color: '#C4A77A' },
  mountain: { name: '山地', y: { P: 2 }, def: 0.35, width: 5, imps: ['mine'], color: '#9C8B74' },
  forest: { name: '林地', y: { F: 1, P: 2 }, def: 0.1, width: 7, imps: ['lumber'], color: '#8FA37A' },
  marsh: { name: '泽地', y: { F: 1, C: 1 }, def: 0.1, width: 6, imps: ['fishery', 'farm'], color: '#A9BDAA' },
  coast: { name: '湖海', y: { F: 1, C: 2 }, def: 0, width: 8, imps: ['fishery'], color: '#A9C1C3' },
  steppe: { name: '草原', y: { F: 1, P: 1 }, def: 0, width: 12, imps: ['pasture', 'colony'], color: '#CBC98E' },
  desert: { name: '荒漠', y: { P: 1 }, def: 0.05, width: 10, imps: ['pasture', 'mine'], color: '#DCC9A0' },
};
export const CENTER_YIELD: Yield = { F: 2, P: 2, C: 3, S: 1 };

export const IMPS: Record<ImpId, { name: string; per: Yield; max: number; cost: number[]; tech?: string; note: string }> = {
  farm: { name: '农田', per: { F: 2 }, max: 3, cost: [10, 24, 46], note: '开垦与水利，提高粮产' },
  pasture: { name: '牧场', per: { F: 1, horse: 1 }, max: 2, cost: [11, 30], note: '出产马匹，供骑兵使用' },
  mine: { name: '矿冶', per: { P: 2, iron: 1 }, max: 3, cost: [12, 30, 50], note: '出产铁与工，供弓弩手使用' },
  lumber: { name: '林场', per: { P: 2 }, max: 2, cost: [8, 24], note: '出产木材，加快建设' },
  fishery: { name: '渔盐', per: { F: 1, C: 2 }, max: 2, cost: [10, 26], note: '渔业与盐场，增加钱收入' },
  town: { name: '市镇', per: { C: 3 }, max: 3, cost: [13, 32, 54], note: '商旅聚集，增加钱收入' },
  colony: { name: '军屯', per: { F: 2, man: 0.15 }, max: 2, cost: [11, 30], tech: 'tuntian', note: '兵农合一，出产粮与兵源' },
};

export const BLDS: Record<BldId, { name: string; max: number; cost: number[]; note: string; tech?: string }> = {
  walls: { name: '城墙', max: 3, cost: [18, 38, 58], note: '每级守方战力 +12%，守备 +1 营（县城最多 2 级）' },
  barracks: { name: '军营', max: 2, cost: [18, 44], note: '每级每季兵源 +400 人，本郡每季可多征 1 营，新兵士气 +10' },
  market: { name: '市坊', max: 2, cost: [18, 44], note: '每级钱 +4' },
  granary: { name: '粮仓', max: 2, cost: [16, 36], note: '每级粮 +2，人口上限 +2' },
  academy: { name: '学宫', max: 2, cost: [20, 48], note: '每级学 +2，民心 +3', tech: 'chaju' },
  office: { name: '官署', max: 1, cost: [24], note: '民心 +10，太守加成提高五成' },
};

export const UNITS: Record<UnitType, { name: string; atk: number; def: number; coin: number; iron: number; horse: number; note: string }> = {
  inf: { name: '步', atk: 1.0, def: 1.15, coin: 8, iron: 0, horse: 0, note: '步卒，攻守平均' },
  cav: { name: '骑', atk: 1.4, def: 0.9, coin: 14, iron: 0, horse: 2, note: '于平原与草原冲击力最强，于山林泽地减弱' },
  arc: { name: '弓', atk: 0.8, def: 1.35, coin: 10, iron: 1, horse: 0, note: '弓弩手，守城最强' },
};
export const OPEN_TERRAIN = new Set<Terrain>(['plain', 'steppe', 'desert', 'river']);
/** 山岳、丘陵、林地：习于山地的兵在这里占便宜 */
export const HILLY = new Set<Terrain>(['mountain', 'hills', 'forest']);

// —— 方略（科技树）：三支各十二级，每级对应一个年份，从 184 排到 266。提前研究越早越贵，落后了会便宜些 ——
export type Branch = 'agri' | 'mil' | 'civ';
export interface TechDef { id: string; name: string; branch: Branch; tier: number; year: number; mods?: Mods; note?: string; boost?: string; bld?: BldId; imp?: ImpId }
export const TIER_YEAR = [184, 188, 192, 196, 200, 206, 213, 221, 230, 240, 252, 266];
export const TIER_COST = [30, 55, 90, 140, 210, 300, 420, 570, 760, 1000, 1300, 1700];
export const BRANCH_NAME: Record<Branch, string> = { agri: '农政', mil: '军略', civ: '治术' };
const T = (branch: Branch, tier: number, id: string, name: string, mods: Mods | undefined, boost?: string, extra: Partial<TechDef> = {}): TechDef =>
  ({ id, name, branch, tier, year: TIER_YEAR[tier - 1], mods, boost, ...extra });
export const TECHS: TechDef[] = [
  T('agri', 1, 'daitian', '代田', { grain: 0.05 }, '拥有 2 处农田'),
  T('agri', 2, 'tuntian', '屯田', { man: 0.05 }, '拥有 5 处农田', { imp: 'colony', note: '可建军屯' }),
  T('agri', 3, 'shuili', '陂塘水利', { riverF: 1 }, '于河谷开垦农田'),
  T('agri', 4, 'hudiao', '户调', { coin: 0.08 }, '总人口达到 60'),
  T('agri', 5, 'changping', '常平仓', { housing: 1, growth: 0.1 }, '建成 3 座粮仓'),
  T('agri', 6, 'yantie', '盐铁官营', { tradeC: 1, iron: 1 }, '拥有 3 处矿冶'),
  T('agri', 7, 'fanche', '翻车', { farmF: 1 }, '拥有 12 处农田'),
  T('agri', 8, 'caoyun', '漕运', { build: 0.1, coin: 0.05 }, '拥有 4 处渔盐或市镇'),
  T('agri', 9, 'wuzhu', '复行五铢', { coin: 0.1 }, '钱攒到 1500'),
  T('agri', 10, 'mintun', '民屯', { grain: 0.08, man: 0.1 }, '拥有 6 处军屯'),
  T('agri', 11, 'zhantian', '占田', { housing: 1, growth: 0.15 }, '总人口达到 300'),
  T('agri', 12, 'ketian', '课田', { grain: 0.1, coin: 0.1 }),
  T('mil', 1, 'lianbing', '练兵', { moraleRegen: 5 }, '赢得一场战斗'),
  T('mil', 2, 'nuzhen', '强弩', { arc: 0.12 }, '拥有 6 营弓兵'),
  T('mil', 3, 'qishe', '骑射', { cav: 0.12 }, '拥有 2 处牧场'),
  T('mil', 4, 'gongcheng', '攻城器械', { siege: 0.3, wallPierce: 0.25 }, '攻下一座有城墙的城'),
  T('mil', 5, 'qizheng', '奇正', { flank: 0.15 }, '一场战斗中包抄成功'),
  T('mil', 6, 'piliche', '霹雳车', { siege: 0.15, wallPierce: 0.25 }, '累计攻下 10 座城'),
  T('mil', 7, 'tongxiu', '筒袖铠', { def: 0.08, inf: 0.05 }, '铁攒到 60'),
  T('mil', 8, 'liannu', '连弩', { arc: 0.12 }, '拥有 15 营弓兵'),
  T('mil', 9, 'bazhen', '八阵', { def: 0.08, flank: 0.1 }, '累计胜仗 20'),
  T('mil', 10, 'mingguang', '明光铠', { att: 0.08 }, '铁攒到 150'),
  T('mil', 11, 'juzhuang', '具装骑', { cav: 0.15 }, '拥有 20 营骑兵'),
  T('mil', 12, 'jiangwu', '讲武', { att: 0.05, def: 0.05, moraleRegen: 5 }),
  T('civ', 1, 'chaju', '察举', undefined, '任命 2 位太守', { bld: 'academy', note: '可建学宫' }),
  T('civ', 2, 'lvling', '律令', { order: 4 }, '建成一座官署'),
  T('civ', 3, 'yizhan', '驿传', { abroad: -0.5, vision: 1 }, '累计攻下 3 座城'),
  T('civ', 4, 'wenjiao', '文教', { sci: 0.15 }, '建成 2 座学宫'),
  T('civ', 5, 'mufu', '开府', { loyalty: 5, charCost: -0.15 }, '进位为公'),
  T('civ', 6, 'kelin', '科令', { order: 3, exhaustion: -0.15 }, '各郡平均民心达到 60'),
  T('civ', 7, 'lizhi', '礼制', { prestige: 1 }, '名望达到 100'),
  T('civ', 8, 'jiupin', '九品官人', { charCost: -0.25, loyalty: 5 }, '麾下人物达到 20 位'),
  T('civ', 9, 'taixue', '太学', { sci: 0.15 }, '建成 6 座学宫'),
  T('civ', 10, 'xinlv', '新律', { order: 4, notCore: 5 }, '据有 25 郡'),
  T('civ', 11, 'xuanxue', '玄学清谈', { idea: -0.15 }, '已学 20 条理念'),
  T('civ', 12, 'taishi', '泰始律令', { legit: 1, order: 5 }),
];
export const TECH = Object.fromEntries(TECHS.map((t) => [t.id, t])) as Record<string, TechDef>;
/** 同一支的上一级 */
export const techReq = (t: TechDef) => TECHS.find((x) => x.branch === t.branch && x.tier === t.tier - 1);

// —— 理念（参考欧陆风云的理念组）：方略越多，理念槽越多；一组五条学满有组奖励，特定两组都学满还有组合奖励 ——
export type IdeaCat = 'eco' | 'mil' | 'civ';
export interface IdeaDef { name: string; mods: Mods }
export interface IdeaGroup { id: string; name: string; cat: IdeaCat; icon: string; desc: string; ideas: IdeaDef[]; done: Mods }
const I = (name: string, mods: Mods): IdeaDef => ({ name, mods });
export const IDEA_GROUPS: IdeaGroup[] = [
  { id: 'nongzhan', name: '农战', cat: 'eco', icon: 'grain', desc: '耕战为本，兵出于农', done: { grain: 0.05, man: 0.1 },
    ideas: [I('力田', { grain: 0.05 }), I('军屯', { colonyF: 1, man: 0.05 }), I('劝农', { farmF: 1 }), I('编户', { man: 0.1 }), I('耕战', { recruit: -0.1 })] },
  { id: 'shanggu', name: '商贾', cat: 'eco', icon: 'coin', desc: '通关市，平物价', done: { coin: 0.1 },
    ideas: [I('关市', { coin: 0.05 }), I('通商', { townC: 1 }), I('盐铁', { tradeC: 1, iron: 1 }), I('平准', { coin: 0.05 }), I('均输', { abroad: -0.25 })] },
  { id: 'yingzao', name: '营造', cat: 'eco', icon: 'prod', desc: '修城郭，兴水利', done: { housing: 1, growth: 0.15 },
    ideas: [I('工官', { build: 0.1 }), I('陂塘', { riverF: 1 }), I('城郭', { garrison: 0.15 }), I('仓廪', { housing: 1 }), I('道路', { build: 0.1 })] },
  { id: 'huairou', name: '怀柔', cat: 'eco', icon: 'gift', desc: '羁縻四夷，互市和亲', done: { notCore: 5, order: 2 },
    ideas: [I('羁縻', { tribe: 0.25 }), I('和亲', { opinion: 10 }), I('互市', { horse: 1, coin: 0.03 }), I('安边', { notCore: 5 }), I('胡汉一家', { man: 0.05, tribe: 0.25 })] },
  { id: 'bingfa', name: '兵法', cat: 'mil', icon: 'swords', desc: '攻其无备，出其不意', done: { att: 0.05, fresh: 10 },
    ideas: [I('奇袭', { att: 0.05 }), I('校阅', { moraleRegen: 3 }), I('将略', { flank: 0.1 }), I('攻具', { siege: 0.2 }), I('重赏', { loot: 40 })] },
  { id: 'shouyu', name: '守御', cat: 'mil', icon: 'shield', desc: '深沟高垒，以逸待劳', done: { def: 0.05, forceLimit: 0.1 },
    ideas: [I('深沟', { def: 0.05 }), I('高垒', { garrison: 0.2 }), I('强弩', { arc: 0.1 }), I('坚壁', { def: 0.05 }), I('戍卒', { upkeep: -0.1 })] },
  { id: 'qishe', name: '骑射', cat: 'mil', icon: 'horse', desc: '驰射突击，进退迅速', done: { cav: 0.05, moraleRegen: 3 },
    ideas: [I('马政', { horse: 1 }), I('突骑', { cav: 0.1 }), I('游骑', { vision: 1 }), I('胡骑', { tribe: 0.2 }), I('骑射', { cav: 0.1 })] },
  { id: 'zhoushi', name: '舟师', cat: 'mil', icon: 'fishery', desc: '楼船斗舰，据守江河', done: { river: 0.15, def: 0.05 },
    ideas: [I('楼船', { river: 0.15 }), I('漕挽', { abroad: -0.25 }), I('渔盐', { tradeC: 1 }), I('斗舰', { river: 0.2 }), I('水寨', { def: 0.05 })] },
  { id: 'mouluo', name: '谋略', cat: 'civ', icon: 'scheme', desc: '用间设伏，伐谋伐交', done: { scheme: 0.1, vision: 1 },
    ideas: [I('间谍', { vision: 1 }), I('反间', { scheme: 0.1 }), I('伏兵', { def: 0.05 }), I('离间', { scheme: 0.1 }), I('奇谋', { att: 0.05 })] },
  { id: 'lijiao', name: '礼教', cat: 'civ', icon: 'legit', desc: '崇礼乐，行仁政', done: { legit: 0.5, loyalty: 5 },
    ideas: [I('孝廉', { legit: 0.5 }), I('礼乐', { order: 3 }), I('教化', { notCore: 5 }), I('名教', { prestige: 0.5 }), I('仁政', { order: 3, exhaustion: -0.15 })] },
  { id: 'yongren', name: '用人', cat: 'civ', icon: 'person', desc: '唯才是举，推心置腹', done: { prestige: 0.5, sci: 0.1 },
    ideas: [I('求贤', { charCost: -0.25 }), I('恩信', { loyalty: 5 }), I('考课', { sci: 0.1 }), I('不拘一格', { charCost: -0.25 }), I('推心置腹', { loyalty: 5 })] },
  { id: 'zongheng', name: '纵横', cat: 'civ', icon: 'ally', desc: '合纵连横，远交近攻', done: { tribute: 0.25, prestige: 0.5 },
    ideas: [I('遣使', { opinion: 10 }), I('合纵', { opinion: 10 }), I('宾服', { tribute: 0.25 }), I('辩士', { prestige: 0.5 }), I('远交', { opinion: 10 })] },
];
export const IDEA_GROUP = Object.fromEntries(IDEA_GROUPS.map((g) => [g.id, g])) as Record<string, IdeaGroup>;
export const IDEA_CAT: Record<IdeaCat, string> = { eco: '经济', mil: '军事', civ: '治术' };
export interface Combo { a: string; b: string; name: string; mods: Mods }
export const COMBOS: Combo[] = [
  { a: 'nongzhan', b: 'shouyu', name: '屯田固守', mods: { forceLimit: 0.1, def: 0.05 } },
  { a: 'nongzhan', b: 'yingzao', name: '水利兴邦', mods: { grain: 0.1 } },
  { a: 'shanggu', b: 'zongheng', name: '通商万国', mods: { coin: 0.1, opinion: 10 } },
  { a: 'shanggu', b: 'zhoushi', name: '漕运四通', mods: { abroad: -0.5, coin: 0.05 } },
  { a: 'bingfa', b: 'qishe', name: '铁骑突阵', mods: { cav: 0.1, flank: 0.1 } },
  { a: 'bingfa', b: 'mouluo', name: '奇正相生', mods: { att: 0.1 } },
  { a: 'shouyu', b: 'yingzao', name: '金城汤池', mods: { garrison: 0.3, def: 0.05 } },
  { a: 'lijiao', b: 'yongren', name: '德才兼备', mods: { loyalty: 10, sci: 0.1 } },
  { a: 'huairou', b: 'qishe', name: '以夷制夷', mods: { tribe: 0.3, horse: 2 } },
  { a: 'lijiao', b: 'huairou', name: '王化远播', mods: { notCore: 10, legit: 0.5 } },
  { a: 'mouluo', b: 'zongheng', name: '合纵连横', mods: { scheme: 0.15, opinion: 15 } },
  { a: 'zhoushi', b: 'shouyu', name: '长江天堑', mods: { def: 0.1 } },
];
/** 第 i 个理念槽要多少项方略才解锁 */
export const SLOT_AT = [2, 6, 10, 14, 18, 23, 28, 33];
