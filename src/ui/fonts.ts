// 正文字体：文鼎 PL 中楷（AR PL UKai，Arphic Public License，按游戏用字裁过，见 scripts/font-subset.py）
// 毛笔字（马善政体）只给标题、人名、势力名、年号，以及宴饮群臣、政令、计策、方略这类带历史味的名目
try {
  const ff = new FontFace('UKai', 'url(fonts/ukai.woff2)', { weight: '100 900', display: 'swap' });
  ff.load().then((f) => document.fonts.add(f)).catch(() => { /* 载不到就用系统楷体 */ });
} catch { /* 不支持 FontFace 的老浏览器 */ }

// 英文界面：正文 EB Garamond，标题 Cormorant Garamond（都是 SIL OFL，文件在 public/fonts/en/）
import { EN } from '../i18n/lang';
if (EN) {
  const faces: [string, string, string, string][] = [
    ['Garamond EN', 'eb-garamond-latin-400-normal', '400', 'normal'],
    ['Garamond EN', 'eb-garamond-latin-400-italic', '400', 'italic'],
    ['Garamond EN', 'eb-garamond-latin-600-normal', '600', 'normal'],
    ['Garamond EN', 'eb-garamond-latin-700-normal', '700', 'normal'],
    ['Cormorant EN', 'cormorant-garamond-latin-600-normal', '600', 'normal'],
    ['Cormorant EN', 'cormorant-garamond-latin-700-normal', '700', 'normal'],
  ];
  for (const [fam, file, weight, style] of faces) {
    try {
      const ff = new FontFace(fam, `url(fonts/en/${file}.woff2)`, { weight, style, display: 'swap' });
      ff.load().then((f) => document.fonts.add(f)).catch(() => { /* 用系统衬线体 */ });
    } catch { /* ignore */ }
  }
}
