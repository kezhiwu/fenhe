// 从源码里抽出所有给人看的中文：字符串、模板字符串（插值记作 {0}{1}…）、JSX 文本。
// 输出 i18n/strings.json：[{ id, zh, at, args? }]。id 是中文原文的短哈希，英文译文按 id 写在 i18n/en/*.json。
// 用法：node scripts/i18n-extract.cjs
const ts = require('ts5');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..');
const CJK = /[㐀-鿿]/;
const idOf = (zh) => crypto.createHash('sha1').update(zh).digest('hex').slice(0, 8);

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = path.join(dir, d.name);
    if (d.isDirectory()) return walk(p);
    // 任务树（data/trees）另有一套，见 tree-en.cjs
    return /\.(ts|tsx)$/.test(d.name) && !/\.test\./.test(d.name) && !/i18n[\\/]|data[\\/]trees[\\/]/.test(p) ? [p] : [];
  });
}

const out = new Map();
function add(zh, at, args) {
  if (!CJK.test(zh)) return;
  const id = idOf(zh);
  const e = out.get(id);
  if (e) { if (!e.at.includes(at.split(':')[0])) e.at += ' ' + at; return; }
  out.set(id, { id, zh, at, ...(args && args.length ? { args } : {}) });
}

/** JSX 文本按 React 规则折叠空白 */
function jsxText(s) {
  const lines = s.split(/\r?\n/);
  if (lines.length === 1) return s;
  return lines.map((l, i) => {
    let t = l.replace(/\t/g, ' ');
    if (i > 0) t = t.replace(/^\s+/, '');
    if (i < lines.length - 1) t = t.replace(/\s+$/, '');
    return t;
  }).filter((t) => t).join(' ');
}

/** 好处代号里的名目：+名目:加成、~名目:加成、A军名:步,骑,弓、N年纪:来历 */
const inCode = (code, at) => { for (const t of code.split(/\s+/)) { const m = /^[+~A]([^:]*[㐀-鿿][^:]*):/.exec(t) ?? /^N\d*:(.+)$/.exec(t); if (m) add(m[1], at); } };
const hole = (t) => { let i = 0; return t.replace(/\{[王都城将邻]\}/g, () => `{${i++}}`); };
/** 海外的大事和任务树写成一整段，按显示出来的样子拆开：标题、正文、选项、附言、名目 */
function dsl(text, at, tree) {
  if (tree) {
    for (const line of text.trim().split('\n')) { const [head, gain, desc] = line.split('|').map((x) => x.trim()); if (!desc) continue; add(head.split(/\s+/)[1], at); inCode(gain, at); add(desc, at); }
    return;
  }
  for (const seg of text.trim().split(/\n\s*\n/)) {
    const [head, ...rest] = seg.trim().split('\n');
    add(head.split(' | ')[1].trim(), at); add(hole(rest.filter((l) => !l.startsWith('>')).join('')), at);
    for (const l of rest.filter((x) => x.startsWith('>'))) { const [label, code = '', note = ''] = l.slice(1).split('|').map((x) => x.trim()); add(hole(label), at); inCode(code, at); if (note) add(note, at); }
  }
}

for (const file of walk(path.join(ROOT, 'src'))) {
  const rel = path.relative(ROOT, file).replace(/\\/g, '/');
  const src = fs.readFileSync(file, 'utf8');
  const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const at = (n) => `${rel}:${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1}`;
  const exprText = (e) => e.getText().replace(/\s+/g, ' ').slice(0, 60);

  const visit = (node) => {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) return;
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
      const t = node.text, D = /data\/(?:abroad\/)?(tales|trees)\//.exec(rel);
      if (/data\/abroad\/visits/.test(rel)) { // 见 visits.ts 开头：一行一国，竖线分栏
        for (const ln of t.split('\n')) {
          const x = ln.split('|').map((y) => y.trim());
          if (x.length < 6) continue;
          const plain = (y) => y.replace(/\b[hi]?[\d.]+\b|\bL\b/g, ' ').trim();
          for (const y of [plain(x[1]), x[2].split(':')[0], plain(x[3]), x[4].split(':')[0], x[5]]) if (y) add(y, at(node));
        }
        return;
      }
      if (D && t.includes(' | ')) { dsl(t, at(node), D[1] === 'trees'); return; }
      if (/data\/cultures/.test(rel) && t.split(' ').length > 5 && !/[，。]/.test(t)) { for (const w of t.split(' ')) add(w, at(node)); return; } // 方略名、人名：一格一个
      if (/^[a-zA-Z]\d*:/.test(t)) return; // 条件代号
      // 对象的中文键名当作数据，不译
      if (!(ts.isPropertyAssignment(node.parent) && node.parent.name === node)) add(node.text, at(node));
      return;
    }
    if (ts.isTemplateExpression(node)) {
      let zh = node.head.text; const args = [];
      node.templateSpans.forEach((sp, i) => { zh += `{${i}}` + sp.literal.text; args.push(exprText(sp.expression)); });
      add(zh, at(node), args);
      node.templateSpans.forEach((sp) => visit(sp.expression));
      return;
    }
    if (ts.isJsxElement(node) || ts.isJsxFragment(node)) {
      const kids = node.children;
      const hasEl = kids.some((k) => ts.isJsxElement(k) || ts.isJsxSelfClosingElement(k) || ts.isJsxFragment(k));
      const hasExpr = kids.some((k) => ts.isJsxExpression(k) && k.expression);
      const texts = kids.filter((k) => ts.isJsxText(k) && CJK.test(k.text));
      if (!hasEl && hasExpr && texts.length) {
        // 整段只有文字和插值：运行时也是一串相邻的文本节点，整句一起译
        let zh = ''; const args = [];
        for (const k of kids) {
          if (ts.isJsxText(k)) zh += jsxText(k.text);
          else if (ts.isJsxExpression(k) && k.expression) { zh += `{${args.length}}`; args.push(exprText(k.expression)); }
        }
        add(zh.trim(), at(node), args);
      } else {
        for (const k of texts) add(jsxText(k.text).trim(), at(k));
      }
      if (ts.isJsxElement(node)) visit(node.openingElement);
      for (const k of kids) if (!ts.isJsxText(k)) visit(k);
      return;
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
}

const list = [...out.values()];
fs.mkdirSync(path.join(ROOT, 'i18n'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'i18n/strings.json'), JSON.stringify(list, null, 1));
const chars = list.reduce((s, e) => s + (e.zh.match(/[㐀-鿿]/g) || []).length, 0);
console.log(`${list.length} 条，${chars} 个汉字 → i18n/strings.json`);
