// 任务树的英文稿：对齐、检查、合成。
//   node scripts/tree-en.cjs                 把 i18n/en/trees/*.txt 合成 src/i18n/trees.gen.json，并报告哪里对不上
//   node scripts/tree-en.cjs --todo cao      列出这一棵要译的文字（照英文稿的样子，译的时候一行对一行）
//   node scripts/tree-en.cjs --auto cao      列出走模板的那些现成说法里还译不出来的
// 英文稿的写法：一行对一行，竖线分段；开头的记号同 --todo 列出来的一样（# M A O S == * " ? = 1 + - ! & V）。
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');

/** 把要用的几个源文件打成一个包再引进来（打包器就用 vite 带的 rolldown） */
async function load() {
  const { rolldown } = await import('rolldown');
  const dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'tree-en-')), src = (x) => JSON.stringify(path.join(root, 'src', x));
  const entry = path.join(dir, 'in.ts'), file = path.join(dir, 'out.cjs');
  fs.writeFileSync(entry, `export { treeWords, treeAuto } from ${src('i18n/trees')};\nexport { treeOf } from ${src('engine/tree')};\nexport { TREE_SRC } from ${src('data/trees')};\nexport { trForce as tr, learn, hasCJK } from ${src('i18n/tr')};\n`);
  const b = await rolldown({ input: entry, platform: 'node', logLevel: 'silent' });
  await b.write({ file, format: 'cjs', codeSplitting: false });
  const m = require(file);
  fs.rmSync(dir, { recursive: true });
  return m;
}
const MARK = /^(#|M|A|O|S|==|\*|"|\?|=|\d|\+|-|!|&|V)(?: (.*))?$/;
function readEn(file) {
  const rows = [];
  let at = '';
  fs.readFileSync(file, 'utf8').split('\n').forEach((l, i) => {
    if (!l.trim() || l.startsWith('//')) return;
    const m = MARK.exec(l.trim());
    if (!m) { console.log(`${path.basename(file)}:${i + 1} 看不懂：${l.slice(0, 60)}`); return; }
    let [, mark, body = ''] = m;
    if (mark === '*') { const h = /^([a-z]\d+) (.*)$/.exec(body); if (!h) { console.log(`${path.basename(file)}:${i + 1} 缺编号`); return; } at = h[1]; body = h[2]; } else if (!['"', '?', '=', '+', '-', '!', '&'].includes(mark) && !/^\d$/.test(mark)) at = '';
    rows.push({ mark, at, en: mark === '"' || mark === '#' || mark === '&' || mark === 'V' ? [body] : body.split(' | ').map((x) => x.trim()), line: i + 1 });
  });
  return rows;
}

(async () => {
  const M = await load(), args = process.argv.slice(2), dir = path.join(root, 'i18n/en/trees');
  if (args[0] === '--todo') {
    for (const id of args.slice(1)) {
      const T = M.treeOf(id);
      for (const r of M.treeWords(T)) console.log(`${r.mark}${r.mark === '*' ? ' ' + r.at : ''} ${r.zh.join(' | ')}`);
    }
    return;
  }
  const out = {};
  let bad = 0, n = 0;
  for (const id of Object.keys(M.TREE_SRC)) {
    const file = path.join(dir, id + '.txt');
    if (!fs.existsSync(file)) { console.log(`${id}：还没有英文稿`); bad++; continue; }
    const zh = M.treeWords(M.treeOf(id)), en = readEn(file), list = [];
    let j = 0;
    for (let i = 0; i < zh.length; i++) {
      const z = zh[i], e = en[j];
      if (!e || e.mark !== z.mark || (z.mark === '*' && e.at !== z.at) || e.en.length !== z.zh.length) {
        console.log(`${id} 对不上：${z.at} ${z.mark} ${z.zh.join(' | ').slice(0, 60)} ← 第 ${e ? e.line : '末'} 行 ${e ? e.mark + ' ' + e.en.join(' | ').slice(0, 60) : ''}`);
        bad++;
        // 从下一项重新对起
        while (i + 1 < zh.length && zh[i + 1].mark !== '*') { list.push(...zh[i].zh.map(() => '')); i++; }
        list.push(...zh[i].zh.map(() => ''));
        const next = zh[i + 1];
        if (next) { const k = en.findIndex((x) => x.mark === '*' && x.at === next.at); if (k >= 0) j = k; else break; }
        continue;
      }
      if (e.en.some((x) => M.hasCJK(x) || !x)) { console.log(`${id}:${e.line} 空着或有中文：${e.en.join(' | ').slice(0, 80)}`); bad++; }
      list.push(...e.en);
      j++;
    }
    out[id] = list;
    n += list.length;
  }
  if (args[0] !== '--auto') { fs.writeFileSync(path.join(root, 'src/i18n/trees.gen.json'), JSON.stringify(out)); console.log(`${Object.keys(out).length} 棵，${n} 条，${bad} 处不对`); }
  if (args[0] === '--auto' || args.includes('--report')) {
    for (const id of args[0] === '--auto' && args.length > 1 ? args.slice(1) : Object.keys(out)) {
      const T = M.treeOf(id);
      if (out[id]) M.learn(M.treeWords(T).flatMap((r) => r.zh), out[id]);
      const miss = new Set(M.treeAuto(T).filter((s) => M.hasCJK(M.tr(s))));
      if (miss.size) console.log(`${id} 译不出 ${miss.size} 条：\n  ${[...miss].join('\n  ')}`);
    }
  }
})();
