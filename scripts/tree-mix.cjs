// 写任务树用的：中文、英文写在同一个 .mix 里，由它拆成 src/data/trees/<国>.ts 和 i18n/en/trees/<国>.txt。
// 用法：node scripts/tree-mix.cjs a.mix [b.mix …]
// 写法：中文照 docs/任务树写法.md；要译的那一行下面紧跟一行“> 英文”，不带行首记号；“//”开头的是文件头注明的出处。
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const root = path.join(__dirname, '..');
const mark = (l) => (/^(==|@@)/.test(l) ? l.slice(0, 2) : l[0]);
const blockOf = (l, now) => (l[0] === '*' ? l.split(/\s+/)[1] : l.startsWith('== ') ? '==' : l.startsWith('@@') ? '@@' : now);
const all = [];
for (const file of process.argv.slice(2)) {
  const lines = fs.readFileSync(file, 'utf8').split('\n');
  const id = lines.find((l) => l.startsWith('# ')).slice(2).split('|')[0].trim();
  const head = [], zh = [], en = {};
  let block = '#', last = '';
  for (const l of lines) {
    if (l.startsWith('//')) { head.push(l); continue; }
    if (l.startsWith('> ')) { ((en[block] ??= {})[mark(last)] ??= []).push(l.slice(2).trim()); continue; }
    if (l.trim()) { block = blockOf(l, block); last = l; }
    zh.push(l);
  }
  const name = /^\d/.test(id) ? `t_${id}` : id;
  fs.writeFileSync(path.join(root, `src/data/trees/${id}.ts`), `${head.join('\n')}\nexport const ${name} = \`\n${zh.join('\n').trim()}\n\`;\n`);
  all.push({ id, en });
}
// 登记
const dir = path.join(root, 'src/data/trees'), idx = path.join(dir, 'index.ts');
const old = fs.readFileSync(idx, 'utf8'), order = [...(/TREE_SRC[^{]*\{([^}]*)\}/.exec(old)?.[1] ?? '').matchAll(/\w+/g)].map((m) => m[0]);
for (const { id } of all) if (!order.includes(id)) order.push(id);
const rows = [];
for (let i = 0, row = '  '; i < order.length; i++) { row += `${order[i]}, `; if (row.length > 110 || i === order.length - 1) { rows.push(row.trimEnd()); row = '  '; } }
fs.writeFileSync(idx, `// 各家自己的任务树。一家一套；没有写在这里的，用通用的那一套（engine/tree/legacy.ts）。\n${[...order].sort().map((k) => `import { ${k} } from './${k}';`).join('\n')}\n\nexport const TREE_SRC: Record<string, string> = {\n${rows.join('\n')}\n};\n`);
// 英文照待译清单的次序排好
let bad = 0;
for (const { id, en } of all) {
  const todo = execFileSync('node', [path.join(__dirname, 'tree-en.cjs'), '--todo', id], { encoding: 'utf8' }).split('\n').filter((l) => l.trim());
  const out = [];
  let block = '#';
  for (const l of todo) {
    block = l[0] === 'V' ? '@@' : blockOf(l, block);
    const m = mark(l), got = en[block]?.[m]?.shift();
    if (got === undefined) { console.log(`${id} ${block} 缺英文：${l}`); bad++; continue; }
    out.push(l[0] === '*' ? `* ${block} ${got}` : `${m} ${got}`);
  }
  for (const [b, x] of Object.entries(en)) for (const [m, L] of Object.entries(x)) for (const t of L) { console.log(`${id} ${b} ${m} 多出英文：${t}`); bad++; }
  fs.writeFileSync(path.join(root, `i18n/en/trees/${id}.txt`), `${out.join('\n')}\n`);
}
console.log(`${all.map((x) => x.id).join('、')}：${bad} 处不对`);
