// 英文界面开机时先认全人名、国名、地名：句子里夹着的名字才译得准
import { LADIES } from '../data/ladies';
import { SCENARIOS } from '../data/scenarios';
import { SITES } from '../data/sites';
import { TRIBE, TRIBE_CHARS } from '../data/tribes';
import { CHARS } from '../data/world';
import { GROUP_NAME } from '../engine/core/names';
import { knowNames } from './tr';

const PEOPLE = [...CHARS.map((c) => c[1]), ...TRIBE_CHARS.map((c) => c[1]), ...LADIES.map((l) => l.name)];
/** 不叫“某人军”的那几家：汉廷、黄巾、白波军 */
const HOUSES = [...Object.values(GROUP_NAME), ...SCENARIOS.flatMap((s) => s.facs.map((f) => f.name))].filter((n) => !PEOPLE.includes(n));

export function learnNames() {
  knowNames(
    [...PEOPLE, '陶商'], // 陶商：事件里才出场
    [...Object.values(TRIBE).flatMap((t) => (t.native ? [t.name, t.native] : [t.name])), ...HOUSES],
    SITES.flatMap((s) => [s.name, s.zhou, ...(s.local ? [s.local] : [])]),
  );
}
