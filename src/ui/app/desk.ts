// 案头：选中了什么、开着哪一页、哪几扇小窗。棋局画面上的开关全在这一份里，各处只管读它、改它。
// 添一扇窗：Desk 里添一项，EMPTY 里给它关着时的值；开着要停钟的，在 busy 里添上；再到 Windows.tsx 把它画出来。
import { armyById } from '../../engine/core/armies';
import type { Council } from '../../engine/core/beat';
import type { BattleReport, GameState, News, ResId } from '../../engine/core/types';
import { atWar } from '../../engine/core/util';
import type { MapMode, Sel } from '../map/parts';
import { groupOf, SheetId } from '../sheet/list';
import { useState } from 'preact/hooks';

export interface Desk {
  // 地图
  sel: Sel;
  far: string | null; // 远行：点了哪一处，还没下令
  mode: MapMode; modeOpen: boolean;
  only: number | null; // 只看图例里的哪一格
  focus: { id: string; n: number } | null; // 让地图飞到哪座城
  outline: boolean; // 左边的大纲
  // 整页和小窗
  sheet: SheetId | null;
  res: ResId | null; // 点开了哪一样钱粮的账
  who: string | null; // 名帖
  wed: string | null; // 正替谁议婚
  paper: News | null; // 点开看的一条天下大事
  counsel: number | null; // 正在看第几条献策
  report: boolean; // 季报
  declare: string | null; parley: string | null; // 正向谁宣战、正与谁议和
  war: { q: Council[]; i: number } | null; // 大仗之前的军议
  scroll: { list: BattleReport[]; i: number } | null; // 正在看哪几场战况
  fold: string; // 收起来先看地图的那件事
  gaze: boolean; // 终局之后回头看地图
  // 菜单那一层
  menu: boolean; help: string | false; book: boolean;
  lessons: boolean; // 课目表
}
const EMPTY: Desk = {
  sel: null, far: null, mode: 'owner', modeOpen: false, only: null, focus: null, outline: false,
  sheet: null, res: null, who: null, wed: null, paper: null, counsel: null, report: false, declare: null, parley: null, war: null, scroll: null, fold: '', gaze: false,
  menu: false, help: false, book: false, lessons: false,
};
/** 案上有东西挡着，钟先不走，合上再走 */
export const busy = (d: Desk) => !!(d.sheet || d.menu || d.paper || d.who || d.wed || d.help || d.book || d.report || d.counsel !== null || d.declare || d.parley || d.war || d.scroll || d.lessons);

/** 去处：提醒、消息、人名地名的链接，点了去哪里都说成这个，怎么去由 jump 一处管 */
export type Jump =
  | { to: 'event' | 'report' } | { to: 'counsel'; i: number } | { to: 'paper'; n: News } | { to: 'fight'; b: BattleReport }
  | { to: 'city' | 'army' | 'fac' | 'char' | 'parley'; id: string } | { to: 'res'; id: ResId } | { to: 'sheet'; id: SheetId };

export function useDesk(st: GameState) {
  const [d, put] = useState(EMPTY);
  const [last] = useState<Record<string, SheetId>>({}); // 每一类页面上次停在哪一页
  const set = (x: Partial<Desk> | ((d: Desk) => Partial<Desk>)) => put((o) => ({ ...o, ...(typeof x === 'function' ? x(o) : x) }));
  const look = (id: string) => set({ focus: { id, n: Date.now() } });
  const pick = (sel: Sel) => set({ sel, modeOpen: false });
  /** 换一种图式看；开着整页的先合上 */
  const view = (mode: MapMode) => set({ mode, modeOpen: false, only: null, sheet: null });
  /** 换了一局（读档、回到上季）：旧局里开着的窗、选中的东西都收走，只留看图的习惯 */
  const clear = () => put((o) => ({ ...EMPTY, mode: o.mode, outline: o.outline }));
  const page = (id: SheetId | null) => { if (id) last[groupOf(id).id] = id; set({ sheet: id }); };
  /** 选中一城，地图飞过去 */
  const city = (id: string) => { pick({ kind: 'county', id }); look(id); };
  const army = (id: string) => { pick({ kind: 'army', id }); const a = armyById(st, id); if (a) look(a.loc); };
  const fac = (id: string) => pick({ kind: 'fac', id });
  const jump = (j: Jump) => {
    switch (j.to) {
      case 'event': return set({ fold: '' });
      case 'report': return set({ report: true });
      case 'counsel': return set({ counsel: j.i });
      case 'paper': return set({ paper: j.n });
      case 'fight': return set({ scroll: { list: [j.b], i: 0 } });
      case 'city': return city(j.id);
      case 'army': return army(j.id);
      case 'fac': return fac(j.id);
      case 'char': return set({ who: j.id });
      case 'parley': return set({ parley: j.id });
      case 'res': return set({ res: j.id });
      case 'sheet': return page(j.id);
    }
  };
  // 仗已经打起来、已经停下的，那扇窗就算合上了
  const on = (f: string | null, war: boolean) => (f && st.facs[f]?.alive && atWar(st, st.player, f) === war ? f : null);
  return { ...d, declare: on(d.declare, false), parley: on(d.parley, true), set, clear, look, pick, view, page, city, army, fac, jump, last };
}
export type DeskCtl = ReturnType<typeof useDesk>;
