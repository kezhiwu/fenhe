// 课目表：十三课，前六课为基础，其余为进阶
import type { LessonId } from '../../engine/game/teach';
import type { Lesson } from './kit';
import { L_BASIC } from './l_basic';
import { L_END } from './l_end';
import { L_HOME } from './l_home';
import { L_STATE } from './l_state';
import { L_WAR } from './l_war';

export const LESSONS: Lesson[] = [...L_BASIC, ...L_HOME, ...L_WAR, ...L_STATE, ...L_END];
export const LESSON = Object.fromEntries(LESSONS.map((x) => [x.id, x])) as Record<LessonId, Lesson>;
