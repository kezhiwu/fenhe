// 理引用：搬动、拆分文件以后跑一次。每个名字指到真正定义它的那个文件，同一处来的并成一条，按层次从下到上排好。
//   node scripts/dev/imports.mjs          改
//   node scripts/dev/imports.mjs --check  只看有没有要改的
import fs from 'node:fs';
import path from 'node:path';
import ts from 'ts5';

const ROOT = path.resolve(import.meta.dirname, '../..'), CHECK = process.argv.includes('--check');
// 层次写在 tests/layers.test.ts 里，这里照着读，不另记一份
const layers = fs.readFileSync(path.join(ROOT, 'tests/layers.test.ts'), 'utf8');
const dirs = (top) => [...new RegExp(`${top}: \\[([^\\]]*)\\]`).exec(layers)[1].matchAll(/'(\w+)'/g)].map((m) => `src/${top}/${m[1]}/`);
const ORDER = ['src/data/', 'src/i18n/', ...dirs('engine'), ...dirs('ui'), 'src/'];
const rank = (f) => ORDER.findIndex((o) => f.startsWith(o));

const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const files = ['src', 'tests', 'scripts'].flatMap((d) => walk(path.join(ROOT, d))).filter((f) => /\.tsx?$/.test(f) && !f.endsWith('.d.ts'));
const rel = (f) => path.relative(ROOT, f), bare = (f) => f.replace(/\.tsx?$/, '');
const have = new Map(files.map((f) => [bare(f), f]));
const find = (from, spec) => { const p = path.resolve(path.dirname(from), spec); return have.get(p) ?? have.get(p + '/index'); };
const parse = (f) => ts.createSourceFile(f, fs.readFileSync(f, 'utf8'), ts.ScriptTarget.Latest, true, f.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);

// 谁定义了什么
const trees = new Map(files.map((f) => [f, parse(f)])), out = new Map(), home = new Map();
for (const [f, sf] of trees) {
  const names = new Set();
  const bind = (n) => (ts.isIdentifier(n) ? names.add(n.text) : n.elements.forEach((e) => e.name && bind(e.name)));
  for (const s of sf.statements) {
    if (ts.isExportDeclaration(s) && s.exportClause && ts.isNamedExports(s.exportClause)) s.exportClause.elements.forEach((e) => names.add(e.name.text));
    if (!s.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)) continue;
    if (ts.isVariableStatement(s)) s.declarationList.declarations.forEach((d) => bind(d.name)); else if (s.name) names.add(s.name.text);
  }
  out.set(f, names);
  if (rel(f).startsWith('src/')) for (const n of names) home.set(n, [...(home.get(n) ?? []), f]);
}

const bad = [];
let changed = 0;
for (const [f, sf] of trees) {
  const text = sf.text, cuts = [], want = new Map();
  const spec = (t) => { let r = path.relative(path.dirname(f), bare(t)); if (!r.startsWith('.')) r = './' + r; return r.replace(/\/index$/, ''); };
  for (const s of sf.statements) {
    if (!ts.isImportDeclaration(s) || !s.moduleSpecifier.text.startsWith('.') || !s.importClause) continue;
    const was = find(f, s.moduleSpecifier.text), cl = s.importClause;
    if (!was && path.extname(s.moduleSpecifier.text)) continue; // json、css
    const get = (t) => { let w = want.get(t); if (!w) want.set(t, (w = { names: new Map() })); return w; };
    if (cl.name) get(was).def = cl.name.text;
    if (cl.namedBindings && ts.isNamespaceImport(cl.namedBindings)) get(was).ns = cl.namedBindings.name.text;
    if (cl.namedBindings && ts.isNamedImports(cl.namedBindings)) for (const e of cl.namedBindings.elements) {
      const name = (e.propertyName ?? e.name).text, local = e.name.text, type = cl.isTypeOnly || e.isTypeOnly;
      let t = was && out.get(was).has(name) ? was : null;
      if (!t) { const L = home.get(name) ?? []; if (L.length === 1) t = L[0]; else { bad.push(`${rel(f)}：${name} ${L.length ? `有 ${L.length} 处同名（${L.map(rel).join('、')}）` : '没有人定义'}`); t = was; } }
      if (t === f || !t) continue;
      const w = get(t).names, o = w.get(local);
      w.set(local, { name, local, type: type && (o?.type ?? true) });
    }
    let end = s.getEnd();
    if (text[end] === '\n') end += 1; else if (text.slice(end, text.indexOf('\n', end)).trim()) { bad.push(`${rel(f)}：引用后面跟着字`); }
    cuts.push([s.getStart(sf), end]);
  }
  if (!cuts.length) continue;
  const lines = [...want].sort(([a], [b]) => rank(rel(a)) - rank(rel(b)) || (rel(a) < rel(b) ? -1 : 1)).flatMap(([t, w]) => {
    const N = [...w.names.values()].sort((a, b) => (a.local.toLowerCase() < b.local.toLowerCase() ? -1 : 1)), all = !w.def && N.every((x) => x.type), L = [];
    if (w.ns) L.push(`import * as ${w.ns} from '${spec(t)}';`);
    if (w.def || N.length) L.push(`import ${all ? 'type ' : ''}${[w.def, N.length ? `{ ${N.map((x) => `${!all && x.type ? 'type ' : ''}${x.name === x.local ? x.local : `${x.name} as ${x.local}`}`).join(', ')} }` : ''].filter(Boolean).join(', ')} from '${spec(t)}';`);
    return L;
  });
  let t = text;
  cuts.reverse().forEach(([a, b], i) => { t = t.slice(0, a) + (i === cuts.length - 1 ? lines.join('\n') + '\n' : '') + t.slice(b); });
  if (t === text) continue;
  changed++;
  if (CHECK) console.log('要理：' + rel(f)); else fs.writeFileSync(f, t);
}
if (bad.length) console.log(bad.join('\n'));
console.log(CHECK ? `${changed} 个文件的引用要理` : `理了 ${changed} 个文件`);
if (bad.length || (CHECK && changed)) process.exitCode = 1;
