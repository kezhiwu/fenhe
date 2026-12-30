// 一天走完交给界面的东西：要告诉玩家的话、打过的仗、要问的军议。
import type { BattleReport, Built } from './types';

/** 要告诉玩家的事。stop：2 停下来等人看（设置里可关）；1 只有“到下一件事”时才停；0 只报一声 */
export interface Note { k: 'home' | 'siege' | 'lost' | 'won' | 'arrive' | 'halt' | 'foe' | 'meet' | 'season' | 'fight' | 'built' | 'tier' | 'tech' | 'news' | 'mission'; text: string; at?: string; stop: 0 | 1 | 2 }
/** 要玩家亲自定打法的一仗 */
export interface Council { county: string; role: 'att' | 'def' }
export interface Beat { notes: Note[]; changed: boolean; councils?: Council[]; tac?: BattleReport[]; rounds: BattleReport[]; season?: boolean; month?: boolean; built?: Built[] }
export const newBeat = (): Beat => ({ notes: [], changed: false, rounds: [] });
