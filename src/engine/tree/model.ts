// 任务树长什么样。文字写在 data/trees/，由 parse.ts 读成这里的结构；规则（run.ts）和界面都只认这一份。
import type { OfficeDef } from '../../data/offices';
import type { Goal } from '../goals';
import type { Mods } from '../mods';
import type { FacId, GameState, ResId } from '../types';

/** 志：开局即有；政：推行若干月；功：条件达成即完成；事：到时候送到案前，择一而行；岔：几样里只能走一样；劫：到期看守没守住；暗：条件到了才露面；诗：得一首诗作；终：结局 */
export type Kind = '志' | '政' | '功' | '事' | '岔' | '劫' | '暗' | '诗' | '终';
export type Gift = '宣称' | '解锁' | '人物' | '永久' | '限时' | '';

/** 一条奖励或代价落到实处的做法。note 里添的话会写进完成的窗口 */
export type Act = (st: GameState, f: FacId, n: Node, note: string[]) => void;
/** 往后才来的效果：几个月后，说的是什么，怎么做 */
export interface Late { months: number; text: string; acts: Act[] }
export interface Item {
  /** 在这一项里的编号，记「往后才来的」和修正都靠它 */
  key: string;
  type: Gift; text: string; name?: string; turns?: number; mods?: Mods;
  acts: Act[]; late?: Late[]; flags: string[];
  /** 要付出的钱粮等（引擎点数），付不起就不能选 */
  pay?: [ResId, number][];
  /** 会改动天下大势的（电脑诸侯推行时略过） */
  bold?: boolean;
  /** 解锁的是哪一样行动、官职 */
  opens?: string;
  bad?: string;
  /** 文字是为这一项单写的（带着代号的），不是现成的说法：译成英文时要单给一句 */
  own?: boolean;
}
/** 一条完成条件：expr 是树里头的（属性、别的任务、做过的选择），goal 是天下的；两样都写的，有一样满足就算 */
export interface Need { text: string; expr?: string; goal?: Goal; bad?: string; own?: boolean }
export interface Opt { text: string; items: Item[]; flags: string[]; need?: Need }
export interface Node {
  id: string; name: string; kind: Kind; x: number; y: number; vol: number; desc: string;
  src?: '史' | '演' | '想'; year?: string; img?: string;
  req: string[][]; flags: string[]; excl: string[];
  conds: Need[]; opts: Opt[]; gains: Item[]; costs: Item[]; keeps: string[];
  crisis: boolean; hidden: boolean; final: boolean;
  /** 要几个月；花多少钱粮；哪一年以后；危机给几个月，是守到期满还是期内做成 */
  time: number; coin: number; grain: number; from?: number; term?: { months: number; hold: boolean };
  /** 危机一开始就落下来的事 */
  onset: Item[];
  /** 轮到这一项时，若它说的事已经无从发生（对手早已覆灭之类），就略过，后面的照常 */
  skip?: Need;
  /** 略过时仍然给出的记号 */
  skipFlags: string[];
}
/** 本国的属性。mods 是每高出 50 十点的影响；deed 是随时可做的那件提高它的事 */
export interface Meter { id: string; name: string; start: number; text: string; mods: Mods; modText: string; /** 做成这一项以后才有 */ at?: string }
/** 任务树之外、隔几年可以做一次的事。opens 空着的一开始就能做，其余要由任务解锁 */
export interface Deed { id: string; name: string; text: string; costs: Item[]; gains: Item[]; years: number; locked: boolean }
export interface Vol { no: string; name: string; years: string; line: string }
export interface Route { name: string; end: string; picks: Record<string, number> }
export interface Tree {
  id: string; name: string; seal: string; title: string; about: string; color: string; cols: number;
  vols: Vol[]; nodes: Node[]; by: Record<string, Node>;
  meters: Meter[]; deeds: Deed[]; posts: OfficeDef[]; keep?: { seal: string; name: string; text: string };
  routes: Route[]; notes: { flag: string; node?: string; text: string }[];
  /** 哪个记号由哪几处给出（opt −1 是完成即得） */
  from: Record<string, { id: string; opt: number }[]>;
  /** 各剧本开局时已经走过的 */
  starts: Record<string, Record<string, number>>;
  /** 由这棵树接管的旧日历事件：玩家推行这棵树时，这些事件不再自己来 */
  takes: string[];
  /** 旧任务书里的哪一项对应这里的哪一项（读旧存档用） */
  olds: Record<string, string>;
  /** 没有专属史料的势力用的通用任务书 */
  plain?: boolean;
}

export interface TreeState {
  id: string;
  /** 做过的：−1 没有选项，0 起是选了第几项，−2 是危机没有守住，−3 是略过 */
  done: Record<string, number>;
  /** 每一项是哪一天做成的 */
  at: Record<string, number>;
  order: string[];
  m: Record<string, number>;
  run: { id: string; opt: number; days: number; need: number } | null;
  /** 到时候自己来的那几项，哪一天到 */
  due: Record<string, number>;
  /** 正在熬的危机 */
  risk: Record<string, { from: number; till: number; /** 开始时有几郡 */ seats: number }>;
  later: { at: number; node: string; key: string; i: number }[];
  /** 日常行动上次是哪一年做的 */
  acts: Record<string, number>;
  /** 提醒过可以推行的 */
  told?: string[];
}
