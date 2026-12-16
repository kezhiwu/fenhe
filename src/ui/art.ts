// 正式立绘：半身像放在 public/portraits/<id>.webp；圆头像拼成图集 public/portraits/heads-<n>.webp（每张 10×10 格），
// 打包时原样复制到 dist，按相对路径加载，不内联进 HTML。新图用 scripts/portrait-import.py 导入，会同时重拼图集、更新 artlist.ts。
// 图集而不是一人一张小图：发布时文件数有上限，352 人各两张会超。
import { ART_IDS, HEAD_V } from './artlist';
import { PORTRAIT_ART } from './portrait';

export const ATLAS_N = 100, ATLAS_COLS = 10;
/** 圆头像在图集里的位置：图集地址、列、行 */
export const HEAD_ATLAS: Record<string, { f: string; c: number; r: number }> = {};

ART_IDS.forEach((id, i) => {
  PORTRAIT_ART[id] = `portraits/${id}.webp`;
  const k = i % ATLAS_N;
  HEAD_ATLAS[id] = { f: `portraits/heads-${Math.floor(i / ATLAS_N)}.webp?v=${HEAD_V}`, c: k % ATLAS_COLS, r: Math.floor(k / ATLAS_COLS) };
});

// 图集载入失败（比如单独打开 HTML、没带 portraits 文件夹）就不用它，之后的头像退回程序画像
if (typeof Image !== 'undefined') {
  for (const f of new Set(Object.values(HEAD_ATLAS).map((a) => a.f))) {
    const img = new Image();
    img.onerror = () => { for (const [id, a] of Object.entries(HEAD_ATLAS)) if (a.f === f) delete HEAD_ATLAS[id]; };
    img.src = f;
  }
}
