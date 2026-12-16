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
    return /\.(ts|tsx)$/.test(d.name) && !/\.test\./.test(d.name) && !/i18n[\\/]/.test(p) ? [p] : [];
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

for (const file of walk(path.join(ROOT, 'src'))) {
  const rel = path.relative(ROOT, file).replace(/\\/g, '/');
  const src = fs.readFileSync(file, 'utf8');
  const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const at = (n) => `${rel}:${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1}`;
  const exprText = (e) => e.getText().replace(/\s+/g, ' ').slice(0, 60);

  const visit = (node) => {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) return;
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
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
