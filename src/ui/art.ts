// 正式立绘：图片放在 public/portraits/（半身像 <id>.webp、圆头像 h/<id>.webp），打包时原样复制到 dist，
// 按相对路径加载，不内联进 HTML。新图用 scripts/portrait-import.py 导入，会同时更新 artlist.ts。
import { ART_IDS } from './artlist';
import { HEAD_ART, PORTRAIT_ART } from './portrait';

for (const id of ART_IDS) {
  PORTRAIT_ART[id] = `portraits/${id}.webp`;
  HEAD_ART[id] = `portraits/h/${id}.webp`;
}
