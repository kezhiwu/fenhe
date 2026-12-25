// 物产与奇观的静态数据（不依赖其他引擎模块）
import type { Mods } from './mods';

export type GoodId = 'salt' | 'iron' | 'horse' | 'silk' | 'copper';
export const GOOD_IDS: GoodId[] = ['salt', 'iron', 'horse', 'silk', 'copper'];
export interface GoodDef { id: GoodId; name: string; icon: string; color: string; base: number; mods: Mods; note: string }
export const GOODS: Record<GoodId, GoodDef> = {
  salt: { id: 'salt', name: '盐', icon: 'salt', color: '#6F98AE', base: 3, mods: { order: 1, growth: 0.05 }, note: '海盐、池盐、井盐，民生所系' },
  iron: { id: 'iron', name: '铁', icon: 'iron', color: '#4E5A63', base: 4, mods: { att: 0.03, iron: 0.5 }, note: '铁官冶铸，兵甲农具所出' },
  horse: { id: 'horse', name: '马', icon: 'horse', color: '#A9774A', base: 3, mods: { cav: 0.06, horse: 0.5 }, note: '西凉、幽并与塞外的牧马' },
  silk: { id: 'silk', name: '丝', icon: 'silk', color: '#B5477A', base: 5, mods: { prestige: 0.1, opinion: 5 }, note: '蜀锦、齐纨、鲁缟、襄邑锦' },
  copper: { id: 'copper', name: '铜', icon: 'copper', color: '#C98A2B', base: 4, mods: { coin: 0.04 }, note: '丹阳、豫章、南中的铜，可铸钱' },
};
/** 各地特产（郡治、县城、部族的 id） */
export const GOOD_SITES: Record<GoodId, string[]> = {
  salt: ['hedong', 'qianwei', 'bajun', 'donglai', 'beihai', 'lean', 'bohai', 'langya', 'donghai', 'guangling', 'kuaiji', 'nanhai', 'hepu', 'liaodong'],
  iron: ['nanyang', 'zhaoguo', 'henei', 'hongnong', 'yingchuan', 'taishan', 'guiyang', 'yuyang', 'taiyuan'],
  horse: ['shanggu', 'liaoxi', 'shuofang', 'longxi', 'jincheng', 'xiping', 'wuwei', 'zhangye', 'jiuquan', 'dunhuang', 'yanmen', 'wuhuan_sg', 'wuhuan_yb', 'wuhuan_lx', 'huangzhong', 'qiang_bh', 'xianbei_e', 'xianbei_c', 'xianbei_w'],
  silk: ['shujun', 'guanghan', 'qiguo', 'chenliu', 'luguo', 'qinghe', 'wujun'],
  copper: ['danyang', 'yuzhang', 'yizhou', 'zhuti', 'jiaozhi'],
};

export interface WonderDef {
  id: string;
  name: string;
  site: string; // 地点 id；'@capital' 为本方治所
  ancient?: boolean; // 古迹：开局就有（1 级），可修缮到 2 级
  year?: number;
  rank?: number; // 要的爵位（3 = 称帝）
  cost: number; // 工
  coin: number; // 开工时付的钱
  lv: Mods[]; // 各级效果
  note: string;
}
export const WONDERS: WonderDef[] = [
  // 古迹
  { id: 'dujiangyan', name: '都江堰', site: 'shujun', ancient: true, cost: 140, coin: 150, lv: [{ grain: 0.05 }, { grain: 0.1, growth: 0.05 }], note: '李冰所筑，分岷江之水灌溉成都平原' },
  { id: 'zhengbaiqu', name: '郑白渠', site: 'pingyi', ancient: true, cost: 120, coin: 120, lv: [{ grain: 0.04 }, { grain: 0.08 }], note: '郑国渠与白渠，引泾水溉关中' },
  { id: 'lingqu', name: '灵渠', site: 'shian', ancient: true, cost: 110, coin: 120, lv: [{ route: 1 }, { route: 2, routeC: 0.1 }], note: '秦凿，沟通湘水漓水，南通交广' },
  { id: 'quebei', name: '芍陂', site: 'jiujiang', ancient: true, cost: 110, coin: 100, lv: [{ grain: 0.03 }, { grain: 0.06, colonyF: 0.5 }], note: '孙叔敖所造，刘馥修治以溉稻田' },
  { id: 'baimasi', name: '白马寺', site: 'henan', ancient: true, cost: 90, coin: 100, lv: [{ order: 1 }, { order: 2, prestige: 0.1 }], note: '汉明帝时以白马驮经而来' },
  { id: 'taixue', name: '太学', site: 'henan', ancient: true, cost: 130, coin: 180, lv: [{ sci: 0.04 }, { sci: 0.1, charCost: -0.1 }], note: '熹平石经立于门外，董卓之乱后荒废' },
  // 营造：天下只有一家能建成
  { id: 'tongquetai', name: '铜雀台', site: 'weijun', year: 208, cost: 260, coin: 300, lv: [{ prestige: 0.5, legit: 0.15, sci: 0.05 }], note: '临漳水而建，高十丈，文士登台作赋' },
  { id: 'jingxue', name: '荆州学宫', site: 'xiangyang', year: 192, cost: 180, coin: 200, lv: [{ sci: 0.08, charCost: -0.1 }], note: '立学官，博求儒士，撰定五经章句' },
  { id: 'jinguan', name: '锦官城', site: 'shujun', year: 205, cost: 200, coin: 250, lv: [{ coin: 0.06, routeC: 0.2 }], note: '置锦官督织，蜀锦行销天下' },
  { id: 'shitou', name: '石头城', site: 'moling', year: 211, cost: 220, coin: 200, lv: [{ def: 0.06, river: 0.1, garrison: 0.2 }], note: '因山为城，因江为池，扼建业西门' },
  { id: 'hefeixin', name: '合肥新城', site: 'hefei', year: 230, cost: 200, coin: 180, lv: [{ garrison: 0.25, siege: 0.1 }], note: '移城据险，引敌离水' },
  { id: 'guangcao', name: '广漕渠', site: 'yingchuan', year: 240, cost: 240, coin: 220, lv: [{ grain: 0.06, abroad: -0.2 }], note: '穿渠三百余里，溉田二万顷，淮颍漕运相通' },
  { id: 'lingyun', name: '陵云台', site: '@capital', rank: 3, cost: 320, coin: 500, lv: [{ prestige: 1, legit: 0.3, order: -2 }], note: '台高二十三丈，楼观精巧，工程耗费甚巨' },
];
export const WONDER: Record<string, WonderDef> = Object.fromEntries(WONDERS.map((w) => [w.id, w]));
