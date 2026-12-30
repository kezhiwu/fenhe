// 任务树的图：卡片上用小图（scripts/thumb-atlas.py 拼好的），详情和弹窗用原图。
// 写法 类:名 —— e 事件、c 城池、r 州郡、i 界面、x 专图、p 人物半身像、u 兵种。
import { BUST_COLS, BUST_SHEET } from '../art/art';
import { THUMBS } from '../art/thumblist';
import { unitStyle } from '../art/unitart';

const PER = 100, COLS = 10;
const AT = new Map(THUMBS.map((t, i) => [t, i]));
const DIR: Record<string, string> = { e: 'events/', c: 'cities/', r: 'regions/', i: 'ui/', x: 'thumbs/' };

/** 小图在拼图里的位置，直接当 style 用；没有这张就不给 */
export function thumb(img: string | undefined): Record<string, string> | undefined {
  const i = img === undefined ? undefined : AT.get(img);
  if (i === undefined) return undefined;
  const k = i % PER, rows = Math.ceil(Math.min(PER, THUMBS.length - (i - k)) / COLS);
  return {
    backgroundImage: `url(./thumbs/t${Math.floor(i / PER)}.webp)`, backgroundSize: `${COLS * 100}% ${rows * 100}%`,
    backgroundPosition: `${((k % COLS) / (COLS - 1)) * 100}% ${rows > 1 ? (Math.floor(k / COLS) / (rows - 1)) * 100 : 0}%`,
  };
}
type Hero = { src: string } | { cell: Record<string, string>; bust: boolean };
/** 详情里的大图：整张的给地址；人物、兵种在拼图里，给出位置 */
export function hero(img: string): Hero | null {
  const [t, id] = img.split(':');
  if (DIR[t]) return { src: `${DIR[t]}${id}.webp` };
  if (t === 'u') return { cell: unitStyle(id) as Record<string, string>, bust: false };
  const b = BUST_SHEET[id];
  return b ? { cell: { backgroundImage: `url(./${b.f})`, backgroundSize: `${BUST_COLS * 100}% ${BUST_COLS * 100}%`, backgroundPosition: `${(b.c / (BUST_COLS - 1)) * 100}% ${(b.r / (BUST_COLS - 1)) * 100}%` }, bust: true } : null;
}
