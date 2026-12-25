// 汉地近海的两座大岛、到不了的地方、史书里有路可走的山口与海道。海外诸国的城在 data/abroad/。
export type LandRow = [id: string, name: string, lon: number, lat: number, pop: number, note?: string, zhou?: string];

/** 近海的大岛 */
export const NEAR_LANDS: LandRow[] = [
  ['yizhoudao', '夷洲', 121.0, 23.7, 1, '在临海东南，众山夷所居，不奉号令', '南海'],
  ['zhuya', '珠崖', 109.8, 19.3, 1, '武帝置郡，元帝罢弃，出明珠、广幅布', '南海'],
];

/** 到不了的地方：雪山、流沙、大漠、绝海（只画斜线，不能占） */
export const FAR_WILDS: [name: string, lon: number, lat: number][] = [
  ['', 71.6, 53.4], ['', 66, 48.6], ['羌中', 94.0, 34.2], ['发羌以西', 92.0, 30.5], ['', 87.0, 33.6], ['', 82.4, 32.6], ['', 94.6, 27.6], ['流沙', 84.2, 39.2], ['', 98.0, 46.6], ['大漠', 102.8, 44.2],
  ['勿吉', 126.0, 48.6], ['', 116.0, 49.6], ['', 134.4, 47.0], ['', 134.5, 52], ['', 122.4, 53.4], ['', 110, 53.2], ['', 98, 54], ['', 84, 53], ['', 86.5, 49.0], ['', 74, 50], ['', 64, 51.6], ['', 73.4, 46.2],
  ['', 47, 53.6], ['', 44, 50.5], ['', 34, 52], ['', 24, 53], 
  ['', 44.5, 24.6], ['', 50.6, 20.6], ['', 56, 21.6], ['', 20, 23.5], ['', 6, 25], ['', -8, 25.5], ['', 36, 13], ['', 22, 12], ['', 6, 12], ['', -8, 12], ['', 40, 6], ['', 46, 7],
  ['', 141.0, 39.6], ['', 142.6, 43.4], ['', 143, 49.6], ['亶洲', 121.2, 16.4], ['', 124, 12.0], ['裸国', 125.2, 7.6], ['', 118.4, 9.8], ['', 114.4, 5.0], ['', 97.0, 4.6],
  
];

/** 地图自动连不上、史书里有路可走的：山口、栈道、渡海 */
export const LAND_ADJ: [string, string, string?][] = [
  ['dongye', 'yizhoudao', '海'], ['hepu', 'zhuya', '海'],
  // 海东：从狗邪渡海，历对马、一支而至伊都
  ['bianhan', 'duima', '海'], ['duima', 'yizhi', '海'], ['yizhi', 'yidu', '海'], ['yidu', 'touma', '海'], ['touma', 'yiyo', '海'], ['bumi', 'yiyo', '海'], ['xinmi', 'zhouhu', '海'], ['ganma', 'zhouhu', '海'],
  // 西域与草原
  ['gumo', 'shule'], ['chigu', 'qiuci'], ['yanqi', 'yilie'], ['hude', 'jiankun'], ['hude', 'beitian'], ['jiankun', 'dingling'], ['jiankun', 'wusun_e'],
  // 南海、天竺
  ['dunxun', 'jiuzhi'], ['tangming', 'funan'], ['dunxun', 'zhitong'], ['eo', 'dunxun', '海'], ['eo', 'jiuzhi', '海'], ['huangzhi', 'dunxun', '海'], ['puhar', 'jiuzhi', '海'], ['tamolidi', 'zhitong', '海'],
  ['korkai', 'mahatittha', '海'], ['puhar', 'mahatittha', '海'], ['sakala', 'moduluo'], ['girnar', 'xitian'],
  // 西海：红海、阿拉伯海的季风航路
  ['barbarikon', 'omana', '海'], ['muziris', 'qana', '海'], ['xitian', 'omana', '海'], ['ormuz', 'omana', '海'], ['omana', 'sumhuram'], ['omana', 'gerrha'], ['gerrha', 'tiaozhi'], ['gerrha', 'dumatha'],
  ['muza', 'adulis', '海'], ['aden', 'avalites', '海'], ['berenice', 'adulis', '海'],
  // 大秦的内海
  ['brundisium', 'lvfen', '海'], ['brundisium', 'corinthus', '海'], ['brundisium', 'salona', '海'], ['puteoli', 'syracusae', '海'], ['syracusae', 'daqin_s', '海'], ['syracusae', 'corinthus', '海'], ['daqin', 'caralis', '海'], ['caralis', 'cirta', '海'],
  ['lvfen', 'athenae'], ['athenae', 'corinthus'], ['athenae', 'ephesus', '海'], ['corinthus', 'gortyna', '海'], ['gortyna', 'ephesus', '海'], ['gortyna', 'haidong', '海'], ['gortyna', 'wuchisan', '海'],
  ['paphos', 'tarsus', '海'], ['paphos', 'angu', '海'], ['paphos', 'wuchisan', '海'], ['tarsus', 'angu'], ['byzantium', 'nicomedia', '海'], ['philippopolis', 'pergamum', '海'], ['byzantium', 'lvfen'],
  ['leptis', 'thysdrus'], ['leptis', 'haidong'], ['haidong', 'wuchisan'], ['gades', 'daqin_sw', '海'], ['daqin_nw', 'durocortorum', '海'], ['narbo', 'toletum'],
  ['pantikapaion', 'tanais'], ['pantikapaion', 'sinope', '海'],
];
/** 图上挨着、其实走不通的 */
export const LAND_CUT: [string, string][] = [
  ['bianhan', 'yidu'], ['jibin', 'yutian'], ['aksum', 'muza'], ['daqin_nw', 'burdigala'], ['phasis', 'tanais'], ['phasis', 'alan'], ['daqin_s', 'daqin_sw'], ['garama', 'haidong'], ['yucheng', 'yuniu'],
];

/** 远方的大山 */
export const FAR_MOUNTAINS: { name?: string; label?: [number, number]; pts: [number, number][] }[] = [
  { name: '葱岭', label: [74.2, 37.6], pts: [[72.2, 36.4], [73.6, 37.6], [74.2, 38.8], [74.0, 40.4]] },
  { name: '北山', label: [83.2, 43.2], pts: [[75.6, 41.4], [79.6, 42.6], [82.6, 42.9], [86.0, 43.2], [88.4, 43.5]] },
  { name: '南山', label: [83.0, 35.4], pts: [[76.4, 36.2], [79.4, 35.6], [83.0, 36.0], [87.0, 36.4], [91.0, 36.2]] },
  { name: '悬度', pts: [[74.4, 35.2], [77.4, 32.4], [80.4, 30.4], [84.4, 28.6], [88.4, 27.9], [92.4, 28.0]] },
  { pts: [[90.0, 47.6], [94.0, 46.4], [98.0, 45.2]] },
  { pts: [[45.4, 36.6], [48.4, 33.8], [51.4, 31.4], [54.4, 29.0]] },
  { pts: [[49.6, 36.6], [53.0, 36.0], [57.0, 37.2]] },
  { pts: [[40.6, 43.2], [44.4, 42.6], [47.6, 41.6]] },
  { pts: [[30.4, 37.2], [34.4, 37.4], [38.4, 38.4]] },
  { pts: [[6.8, 44.6], [8.4, 46.2], [12.0, 46.8], [15.0, 46.6]] },
  { pts: [[11.0, 44.2], [13.6, 42.6], [15.8, 40.8]] },
  { pts: [[-1.4, 43.0], [2.0, 42.5]] },
  { pts: [[21.0, 41.6], [24.6, 42.6]] },
  { pts: [[-7.0, 31.6], [-2.0, 34.0], [4.6, 35.8]] },
  { pts: [[74.0, 20.6], [74.8, 16.0], [76.6, 11.0]] },
  { pts: [[94.0, 25.6], [93.6, 22.6], [94.4, 19.8]] },
  { pts: [[128.2, 37.9], [128.6, 37.0], [127.8, 35.8]] },
  { pts: [[137.4, 35.6], [138.2, 36.6], [139.6, 38.0]] },
  { pts: [[107.4, 15.4], [108.0, 13.6]] },
];
