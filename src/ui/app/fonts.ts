// 正文字体：文鼎 PL 中楷（AR PL UKai，Arphic Public License，按游戏用字裁过，见 scripts/font-subset.py）
// 毛笔字（马善政体）只给标题、人名、势力名、年号，以及宴饮群臣、政令、计策、方略这类带历史味的名目
// 毛笔字随包本地加载（SIL OFL，按用字裁过），iPhone 离线也能显示；载不到就退回系统楷体
// 毛笔字只有常规一种字重（和原先 Google Fonts 一样），要粗体时由浏览器加粗
const LOCAL: [string, string, string][] = [
  ['UKai', 'ukai', '100 900'],
  ['Ma Shan Zheng', 'mashanzheng', '400'],
  ['Zhi Mang Xing', 'zhimangxing', '400'],
];
for (const [fam, file, weight] of LOCAL) {
  try {
    const ff = new FontFace(fam, `url(fonts/${file}.woff2)`, { weight, display: 'swap' });
    ff.load().then((f) => document.fonts.add(f)).catch(() => { /* 用系统楷体 */ });
  } catch { /* 不支持 FontFace 的老浏览器 */ }
}

// 英文界面：正文 EB Garamond，标题 Cormorant Garamond（都是 SIL OFL，文件在 public/fonts/en/）
import { EN } from '../../i18n/lang';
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
