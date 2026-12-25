// 海外诸国数据的写法。一国的疆土按行省写：每省第一处是省治，后面是省内别的城。
// name 用中国史书上的译名（《史记》《汉书》《后汉书》《魏略》……），史书没有的用通行译名；local 是当地叫法，玩海外之国时用它。
import type { EarlyRow } from '../people_early';

/** 谁和谁算同一片天下：同一片里的各国彼此知根知底，隔着天下就要先遣使 */
export type Sphere = 'han' | 'hai' | 'xi' | 'nan' | 'zhu' | 'west';
/** 国风：称号、朝中各派、政令、方略的叫法都跟着它走（data/cultures.ts） */
export type CultId = 'rome' | 'pers' | 'kush' | 'ind' | 'tam' | 'wa' | 'kor' | 'nan' | 'nomad' | 'ger' | 'arab' | 'xi';

/** [id, 史书译名或通行译名, 当地叫法（同前就写 ''）, 经, 纬, 人口, 注] */
export type CityRow = [id: string, name: string, local: string, lon: number, lat: number, pop: number, note?: string];
export interface Prov { zhou: string; name: string; tribal?: boolean; rows: CityRow[] }
export const P = (zhou: string, name: string, ...rows: CityRow[]): Prov => ({ zhou, name, rows });
/** 部落之地：没有城郭，各是一处 */
export const T = (zhou: string, ...rows: CityRow[]): Prov => ({ zhou, name: '', tribal: true, rows });

/** 各州属于哪一片天下 */
export const ZHOU_SPHERE: Record<string, Sphere> = {
  倭: 'hai', 三韩: 'hai', 南海: 'nan', 西南: 'nan', 乌孙: 'xi', 康居: 'xi', 粟特: 'xi', 大宛: 'xi', 漠北: 'xi', 西域: 'xi', 奄蔡: 'west', 贵霜: 'zhu', 天竺: 'zhu', 泰米尔: 'zhu', 师子国: 'zhu',
  安息: 'west', 波斯: 'west', 乌弋: 'west', 亚美尼亚: 'west', 阿拉伯: 'west', 埃塞俄比亚: 'west', 意大利: 'west', 高卢: 'west', 不列颠: 'west', 西班牙: 'west', 阿非利加: 'west', 多瑙: 'west', 希腊: 'west', 小亚细亚: 'west', 叙利亚: 'west', 埃及: 'west', 日耳曼: 'west', 萨尔马提亚: 'west',
};

export interface Region { provs: Prov[]; chars: EarlyRow[]; women?: string[] }
