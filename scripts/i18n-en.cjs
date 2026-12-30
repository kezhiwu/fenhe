// 英文译文的读写（i18n-build.cjs、i18n-sort.cjs、测试共用）。译文放在 i18n/en/，文件夹和 src/ 对得上：
//   i18n/en/engine/war/road.txt ← src/engine/war/road.ts      每行：编号<TAB>英文<TAB>中文原文（原文只为看着方便，不读）
//   i18n/en/patterns/*.txt      手写的说法，不对应某一条源码：=中文<TAB>英文；人名后面接的动作写成 =~病逝
//   i18n/en/trees/<国>.txt      任务树，另有一套写法（tree-en.cjs）
// 英文空着就是还没译；写 @skip 是不上界面、不用译的字
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..'), EN = path.join(ROOT, 'i18n/en');

/** 除任务树以外的全部译文文件，按路径排好 */
function files(dir = EN) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = path.join(dir, d.name);
    return d.isDirectory() ? (p === path.join(EN, 'trees') ? [] : files(p)) : d.name.endsWith('.txt') ? [p] : [];
  }).sort();
}
/** 读进来：ids 编号 → 英文，hand 手写的说法（照原先后），bad 格式不对的行，dup 两处译得不一样的 */
function read() {
  const ids = new Map(), hand = [], bad = [], dup = [];
  for (const f of files()) {
    const at = path.relative(EN, f);
    fs.readFileSync(f, 'utf8').split('\n').forEach((ln, i) => {
      if (!ln.trim() || ln.startsWith('#')) return;
      const [k, en, ...more] = ln.split('\t');
      if (k.startsWith('=') && k.length > 1 && en && !more.length) { hand.push([k.slice(1), en.replace(/\\n/g, '\n')]); return; }
      if (!/^[0-9a-f]{8}$/.test(k) || en === undefined) { bad.push(`${at}:${i + 1} ${ln.slice(0, 60)}`); return; }
      if (!en.trim()) return;
      if (ids.has(k) && ids.get(k) !== en) dup.push(`${at}:${i + 1} ${k}`);
      ids.set(k, en.replace(/\\n/g, '\n').replace(/\s+$/, ''));
    });
  }
  return { ids, hand, bad, dup };
}
const strings = () => JSON.parse(fs.readFileSync(path.join(ROOT, 'i18n/strings.json'), 'utf8'));
/** 这一条的译文该在哪个文件里 */
const homeOf = (s) => s.at.split(' ')[0].split(':')[0].replace(/^src\//, '').replace(/\.tsx?$/, '.txt');
module.exports = { ROOT, EN, files, read, strings, homeOf };
