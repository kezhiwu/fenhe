// 兵种图：拼在 public/unit/u<n>.webp 里，6 列 6 行。新图用 scripts/unit-import.py 导入（会更新 unitlist.ts），文件名对得上就自动用上。
// 精兵先找本人的图，没有就借 corps.ts 里写的 art，再没有就用同一国风、同一兵种的寻常兵；寻常兵按国风找，没有的界面上用小图标。
import type { CorpsDef } from '../../data/corps';
import { TRIBE } from '../../data/tribes';
import type { UnitType } from '../../engine/core/types';
import { UNIT_IDS } from './unitlist';

const AT = new Map(UNIT_IDS.map((id, i) => [id, i]));
const first = (...ids: (string | undefined)[]) => ids.find((x) => x && AT.has(x));
/** 国风 → 兵种图的字头 */
const HOUSE: Record<string, string> = { rome: 'rome', pers: 'pers', arab: 'arab', kush: 'kush', ind: 'ind', tam: 'tam', kor: 'kor', wa: 'wa', nan: 'nan', nomad: 'nomad', ger: 'ger', xi: 'xi' };
const houseOf = (f: string) => { const T = TRIBE[f]; return !T ? 'han' : f === 'sarmat' ? 'sar' : T.cult ? HOUSE[T.cult] : T.kind === 'qi' || T.kind === 'qiang' ? 'nomad' : 'han'; };
/** 泰米尔诸国没有自己的弓手、骑兵图，借天竺的 */
const kin = (f: string) => (houseOf(f) === 'tam' ? 'ind' : houseOf(f));
/** 这一家的步、弓、骑长什么样 */
export const troopArt = (f: string, u: UnitType) => first(`${houseOf(f)}_${u}`, `${kin(f)}_${u}`);
/** 这支精兵用哪张图 */
export const unitArt = (d: CorpsDef, f: string) => first(d.id, d.art?.replace(/^unit_/, ''), `${houseOf(f)}_${d.u}`, `${kin(f)}_${d.u}`);
/** 图集里的位置，直接当 style 用 */
export const unitStyle = (id: string) => { const i = AT.get(id)!, k = i % 36; return { backgroundImage: `url(./unit/u${Math.floor(i / 36)}.webp)`, backgroundPosition: `${(k % 6) * 20}% ${Math.floor(k / 6) * 20}%` }; };
