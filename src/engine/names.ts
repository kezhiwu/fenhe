// 势力名：割据势力叫“主公＋军”（曹操军、刘备军），朝廷、起义军、部族用史书原称（汉廷、黄巾、南匈奴），
// 建号以后用国号（见 life.ts stateName）。主公换人时用 refreshName 跟着改。
import type { Faction, GameState } from './types';
import { char } from './util';

/** 史书上的固定叫法，不随主公改名 */
export const GROUP_NAME: Record<string, string> = { han: '汉廷', baibo: '白波军', zhangyan: '黑山军', nanman: '南中', chenwang: '陈国' };
export const armyName = (person: string) => person + '军';

/** 开局时定下的固定名：表里有的用表里的；剧本里写的名字不是主公本人（黄巾、南匈奴、凉州叛军……）就照写 */
export function fixedName(id: string, specName: string, rulerName?: string): string | undefined {
  if (GROUP_NAME[id]) return GROUP_NAME[id];
  if (rulerName && specName !== rulerName) return specName;
  return undefined;
}
/** 新建或剧本重排后调用：按剧本名定下固定名，再刷新显示名 */
export function initName(st: GameState, F: Faction, specName: string) {
  F.fixed = fixedName(F.id, specName, char(st, F.ruler)?.name);
  refreshName(st, F);
}
/** 主公、国号变了以后刷新显示名 */
export function refreshName(st: GameState, F: Faction) {
  const r = char(st, F.ruler);
  F.name = (F.court ? F.fixed ?? F.title : F.title ?? F.fixed) ?? (r ? armyName(r.name) : F.name);
}
