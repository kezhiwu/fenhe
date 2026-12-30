// 归置英文译文：每一条放到和源码对应的文件里，照源码里的先后排，旁边写上中文；源码里已经没有的删掉，还没译的留一行空着等填。
// 用法：node scripts/i18n-sort.cjs。改完中文以后的次序：i18n-extract → i18n-sort → 填空着的英文 → i18n-build
const fs = require('fs');
const path = require('path');
const { EN, files, read, strings, homeOf, ROOT } = require('./i18n-en.cjs');

const { ids, bad } = read(), S = strings(), named = JSON.parse(fs.readFileSync(path.join(ROOT, 'i18n/names.json'), 'utf8'));
if (bad.length) { console.log('先改好格式不对的行：\n  ' + bad.join('\n  ')); process.exit(1); }
const books = new Map();
let blank = 0;
for (const s of S) {
  const en = ids.get(s.id);
  if (en === undefined && (named.people[s.zh] || named.places[s.zh])) continue; // 人名地名另有一张表
  if (en === undefined) blank++;
  const f = homeOf(s), L = books.get(f) ?? books.set(f, []).get(f), line = (x) => x.replace(/\n/g, '\\n');
  L.push(`${s.id}\t${en === undefined ? '' : line(en)}\t${line(s.zh)}`);
}
const live = new Set(S.map((s) => s.id)), gone = [...ids].filter(([id]) => !live.has(id));
for (const f of files()) if (!path.relative(EN, f).startsWith('patterns')) fs.rmSync(f);
for (const [f, L] of books) { const p = path.join(EN, f); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, L.join('\n') + '\n'); }
console.log(`${books.size} 个文件，${[...books.values()].reduce((n, L) => n + L.length, 0)} 条，空着待译 ${blank} 条，源码里已经没有、删掉 ${gone.length} 条`);
for (const [id, en] of gone) console.log(`  删 ${id} ${en.slice(0, 80)}`);
if (blank) for (const [f, L] of books) for (const l of L) if (/^\w+\t\t/.test(l)) console.log(`  待译 ${f}：${l.split('\t')[2].slice(0, 60)}`);
