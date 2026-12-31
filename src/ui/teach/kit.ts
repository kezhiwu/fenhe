// 教程的零件：一步长什么样、看得见的局面、在舞台上找东西、怎样从眼下这一页走到该去的那一页。
import { armyById } from '../../engine/core/armies';
import type { Faction, GameState } from '../../engine/core/types';
import type { LessonId } from '../../engine/game/teach';
import type { MapMode, Sel } from '../map/parts';
import { groupOf, SheetId } from '../sheet/list';

/** 界面此刻停在哪里，由 Game.tsx 每次重画时交过来 */
export interface TeachUI {
  sel: Sel; sheet: SheetId | null; res: string | null; who: string | null; wed: string | null;
  menu: boolean; help: boolean; book: boolean; report: boolean; counsel: boolean; paper: boolean; war: boolean; scroll: boolean; declare: string | null; parley: string | null;
  ev: string | null; fold: boolean; // 待决事件的编号；fold：收起来先看地图
  mode: MapMode; modeOpen: boolean; outline: boolean; far: string | null; run: boolean; v: number; skip: boolean;
}
/** 教程能替玩家动的几样 */
export interface TeachDo { look: (id: string) => void; halt: () => void }

/** 教程眼里的局面 */
export interface View {
  st: GameState; F: Faction; ui: TeachUI;
  /** 舞台里头一个看得见的 */
  $: (sel: string) => Element | null;
  /** 进这一步以来过了几天 */
  day: number;
  /** 进这一步时记下的数，和现在比 */
  m: unknown;
  /** 进这一步以来点过没有 */
  hit: (sel: string) => boolean;
}

/** 鼠标和触屏说法一样就写一句，不一样写［鼠标，触屏］两句 */
export type Op = string | [string, string];
export type Gesture = 'tap' | 'dbl' | 'hover' | 'pick' | 'drag' | 'zoom' | 'type';
/** 在哪里做：地图、什么都没选中、事件窗、军议、战况、某城、某郡、某将的军团、某势力、向某势力宣战或议和的窗、某一页、某人的名帖…… */
type Place = 'map' | 'bare' | 'help' | 'menu' | 'report' | 'event' | 'counsel' | 'war' | 'scroll' | 'any' | `city:${string}` | `jun:${string}` | `army:${string}` | `fac:${string}` | `declare:${string}` | `parley:${string}` | `sheet:${SheetId}` | `who:${string}` | `wed:${string}`;
type At = string | string[] | ((v: View) => string | string[] | null);

export interface Step {
  t: string; // 题目
  b: string; // 正文，可带 [[词条]]
  op?: Op; // 要做的事；不写就是只看
  g?: Gesture; // 怎么点，默认点一下
  in?: Place; // 在哪一页做；走偏了就指回来
  at?: At; // 指着哪里
  look?: string; // 进这一步时地图飞到哪座城
  way?: (v: View) => Hint | null; // 除了走错页，这一步自己还可能要先做的事
  mark?: (v: View) => unknown; // 进这一步时记个数，done 里从 v.m 取
  done?: (v: View) => boolean; // 办成了没有
  auto?: (v: View, el: Element | null) => void; // 代为操作怎么做，默认点一下 at
  run?: boolean | 'on'; // 要让时间走起来，办成了自动停表；'on'：办成了接着走
  clear?: string; // 除了指示框，卡片还要让开哪些字
  keep?: boolean; // 办成了不自动翻页，留给人看
  skip?: string; // 有的局面里用不着这一步：说明为什么，可以直接翻过去
  lack?: (v: View) => boolean; // 前面该办的没办，这一步等不来结果
}
export interface Lesson { id: LessonId; name: string; sub: string[]; min: number; basic?: boolean; learn: string[]; steps: Step[] }

/** 走偏了时的指引：先点哪里，才能回到该去的地方 */
export interface Hint { at: string | string[]; op: Op; g?: Gesture; look?: string }


// —— 在舞台上找东西 ——
export const stageOf = () => document.querySelector('.stage') as HTMLElement | null;
/** 看得见：有大小、没藏起来、有一部分在舞台里面 */
function seen(el: Element): boolean {
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return false;
  const s = stageOf()?.getBoundingClientRect();
  if (!s || r.right < s.left + 2 || r.left > s.right - 2 || r.bottom < s.top + 2 || r.top > s.bottom - 2) return false;
  return (el as HTMLElement).checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) ?? true;
}
/** 旧浏览器不认得的写法（如 :has）当作没找到，用后备的那一个 */
const all = (sel: string): Iterable<Element> => { try { return stageOf()?.querySelectorAll(sel) ?? []; } catch { return []; } };
export function find(sel: string): Element | null {
  let hidden: Element | null = null;
  for (const el of all(sel)) { if (el.closest('.coach')) continue; if (seen(el)) return el; hidden ??= el; }
  return hidden && hidden.closest('.side-b, .sheet-body, .modal, .cx-l, .tp, .evw-b, .cc-b, .outline-drawer') ? hidden : null; // 在滚动区里、还没滚到
}

// —— 从眼下这一页走到该去的那一页 ——
const CLOSE: Op = '点击「×」关闭当前页面，返回教程所在位置。';
/** 最上面压着的是哪一层，点哪里能合上 */
function topLayer(v: View): { k: string; hint: Hint } | null {
  const u = v.ui, x = (sel: string): Hint => ({ at: sel, op: CLOSE });
  if (u.menu) return { k: u.book ? 'book' : 'menu', hint: { at: u.book ? '.savebook .x' : '.pause .ts-mi.on', op: u.book ? CLOSE : '点击「返回游戏」。' } };
  if (u.help) return { k: 'help', hint: x('.codex .x') };
  if (u.scroll) return { k: 'scroll', hint: { at: ['.zk .btn', '.zk .x'], op: '合上战况，继续教程。' } };
  if (u.war) return { k: 'war', hint: { at: ['.jw-c .btn', '.jw .btn'], op: '先裁定战前军议。' } };
  if (u.declare) return { k: 'declare:' + u.declare, hint: x('.dw .bn-tools button') };
  if (u.parley) return { k: 'parley:' + u.parley, hint: x('.pl .bn-tools button') };
  if (u.report) return { k: 'report', hint: x('.report .x') };
  if (u.wed) return { k: 'wed:' + u.wed, hint: x('.match .x') };
  if (u.who) return { k: 'who:' + u.who, hint: x('.charcard .x') };
  if (u.ev && !u.fold && !u.sheet) return { k: 'event', hint: { at: ['.evw .ev-opt', '.tw-f .btn', '.tw-opts .t-opt'], op: '有一件待决之事，选择其中一项。' } };
  if (u.counsel) return { k: 'counsel', hint: x('.evw .bn-tools button:last-child') };
  if (u.paper) return { k: 'paper', hint: { at: '.evw .btn', op: '合上这条消息。' } };
  if (u.sheet) return { k: 'sheet:' + u.sheet, hint: x(u.sheet === 'mission' ? '.tp-h .x' : '.sheet-tabs .x') };
  return null;
}
const GRP: Record<string, string> = { zhi: '点击左下角的「志」。', zheng: '点击左下角的「政」。', jun: '点击左下角的「军」。', ren: '点击左下角的「人」。', lue: '点击左下角的「略」。' };
/** 要到 to 去，眼下该点哪里；已经在了返回 null */
export function wayTo(to: Place | undefined, v: View): Hint | null {
  if (!to || to === 'any') return null;
  const u = v.ui, top = topLayer(v), [kind, id] = to.split(/:(.*)/) as [string, string | undefined];
  if (top && top.k === to) return null;
  if (kind === 'event' && u.ev && !top) return { at: '.ck-go', op: '点击右下角的「待决事件」，重新打开。' };
  // 名帖从人物页点进去，做媒从家室页点进去
  if (kind === 'who') return wayTo('sheet:chars', v) ?? { at: `.ccard[data-tut="char-${id}"]`, op: '点击标出的人物卡。' };
  if (kind === 'wed') return wayTo('sheet:home', v) ?? { at: `[data-wed="${id}"]`, op: '点击标出的「做媒」。' };
  if (kind === 'counsel' && !top && v.st.counsels?.length) return { at: '[data-alert="report"]', op: '点击左上角标出的图标。' };
  if (['help', 'report', 'menu', 'event', 'counsel', 'war', 'scroll'].includes(kind)) return top?.hint ?? null;
  if (kind === 'sheet') {
    if (top && !top.k.startsWith('sheet:')) return top.hint;
    const g = groupOf(id as SheetId).id;
    if (top && u.sheet && groupOf(u.sheet).id === g && u.sheet !== 'mission') return { at: `[data-tut="sheet-${id}"]`, op: '切换到标出的页签。' };
    return { at: `[data-tut="grp-${g}"]`, op: GRP[g] };
  }
  // 宣战、议和的窗从势力面板上打开
  if (kind === 'declare' || kind === 'parley') return wayTo(`fac:${id}`, v) ?? (kind === 'declare' ? { at: '.side [data-act="war"]', op: '点击「宣战」。' } : { at: '.side [data-act="peace"]', op: '点击「议和」。' });
  // 势力的面板从外交页点进去；其余都在地图上
  if (kind === 'fac' && !(u.sel?.kind === 'fac' && u.sel.id === id)) return top?.k === 'sheet:diplo' ? { at: `tr[data-fac="${id}"] .cname`, op: '在表中点击标出的势力。' } : wayTo('sheet:diplo', v);
  if (top) return top.hint;
  if (u.far) return { at: '.farbar .mini.ghost:last-child', op: '取消当前的远行路线。' };
  if (u.modeOpen && to !== 'map') return { at: '.mode-cur', op: '收起地图模式列表。' };
  if (kind === 'map') return null;
  if (kind === 'bare') return u.sel ? { at: '.side .x', op: CLOSE } : null;
  if (kind === 'city') return u.sel?.kind === 'county' && u.sel.id === id ? null : u.sel?.kind === 'army' ? { at: '.side .x', op: CLOSE } : { at: `[data-town="${id}"]`, op: '在地图上点击标出的城池。', look: id };
  if (kind === 'jun') return u.sel?.kind === 'jun' && u.sel.id === id ? null : u.sel?.kind === 'army' ? { at: '.side .x', op: CLOSE } : { at: `[data-town="${id}"]`, op: '双击地图上标出的城池。', g: 'dbl', look: id };
  if (kind === 'army') {
    const cur = u.sel?.kind === 'army' ? armyById(v.st, u.sel!.id) : undefined, goal = v.st.armies.find((a) => a.gen === id);
    if (cur && cur === goal) return null;
    if (cur && goal && cur.loc === goal.loc) return { at: `.herearmies [data-lead="${id}"]`, op: '同城另有军团，点击标出的一支。' };
    return { at: `[data-gen~="${id}"]`, op: '在地图上点击标出的军旗。', look: goal?.loc };
  }
  return null;
}
