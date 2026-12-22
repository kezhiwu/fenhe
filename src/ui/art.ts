// 正式立绘：全拼成大图放在 public/portraits/，打包时原样复制到 dist，按相对路径加载，不内联进 HTML。
//   圆头像 heads-<n>.webp，每张 10×10 格；半身像 p-<n>.webp，每张 2×2 格。拼图而不是一人一张：发布时文件数有上限。
// 新图用 scripts/portrait-import.py 导入，会同时重拼大图、更新 artlist.ts。
import { ART_IDS, HEAD_V } from './artlist';

export const ATLAS_N = 100, ATLAS_COLS = 10;
export const BUST_N = 4, BUST_COLS = 2, BUST_W = 360, BUST_H = 504;
interface Cell { f: string; c: number; r: number }
/** 圆头像、半身像各在哪张大图的第几列第几行 */
export const HEAD_ATLAS: Record<string, Cell> = {}, BUST_SHEET: Record<string, Cell> = {};

ART_IDS.forEach((id, i) => {
  const at = (name: string, n: number, cols: number): Cell => ({ f: `portraits/${name}-${Math.floor(i / n)}.webp?v=${HEAD_V}`, c: (i % n) % cols, r: Math.floor((i % n) / cols) });
  HEAD_ATLAS[id] = at('heads', ATLAS_N, ATLAS_COLS);
  BUST_SHEET[id] = at('p', BUST_N, BUST_COLS);
});

// 图集载入失败（比如单独打开 HTML、没带 portraits 文件夹）就不用它，之后的头像退回程序画像
if (typeof Image !== 'undefined') {
  for (const f of new Set(Object.values(HEAD_ATLAS).map((a) => a.f))) {
    const img = new Image();
    img.onerror = () => { for (const [id, a] of Object.entries(HEAD_ATLAS)) if (a.f === f) delete HEAD_ATLAS[id]; };
    img.src = f;
  }
}
