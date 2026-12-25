// 把 i18n/strings.json（中文原文）+ i18n/en/*.txt（译文，每行“id<TAB>英文”）+ i18n/names.json（人名地名）
// 合成 src/i18n/en.gen.json，供 tr.ts 在显示时查。用法：node scripts/i18n-build.cjs [--report]
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const strings = JSON.parse(fs.readFileSync(path.join(root, 'i18n/strings.json'), 'utf8'));
const names = JSON.parse(fs.readFileSync(path.join(root, 'i18n/names.json'), 'utf8'));
const dir = path.join(root, 'i18n/en');
const tr = {};
const extraE = [], extraP = [];
const dup = [];
for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.txt')).sort()) {
  const lines = fs.readFileSync(path.join(dir, f), 'utf8').split('\n');
  lines.forEach((ln, i) => {
    if (!ln.trim() || ln.startsWith('#')) return;
    const x = ln.match(/^=(.+?)\t(.*)$/);
    if (x) { (/\{\d+\}/.test(x[1]) ? extraP : extraE).push([x[1], x[2].replace(/\\n/g, '\n')]); return; }
    const m = ln.match(/^([0-9a-f]{8})\t(.*)$/);
    if (!m) { console.warn(`${f}:${i + 1} 格式不对：${ln.slice(0, 60)}`); return; }
    if (tr[m[1]] !== undefined && tr[m[1]] !== m[2]) dup.push(`${f}:${i + 1} ${m[1]}`);
    tr[m[1]] = m[2].replace(/\\n/g, '\n').replace(/\s+$/, '');
  });
}
const byId = new Map(strings.map((s) => [s.id, s]));
const e = {}, p = [];
const nameSet = new Set([...Object.keys(names.people), ...Object.keys(names.places)]);
for (const [zh, en] of Object.entries(names.places)) e[zh] = en;
for (const [zh, en] of Object.entries(names.people)) e[zh] = en;
const miss = {};
let unknown = 0;
// 手写的通用模板（不对应某条源码字面量）
const EXTRA = [
  ['{0}军', "{0}'s Host"],
];
for (const x of EXTRA) p.push(x);
for (const x of extraP) p.push(x);
for (const [id, en] of Object.entries(tr)) {
  const s = byId.get(id);
  if (!s) { unknown++; continue; }
  if (en === '@skip') continue;
  const want = (s.zh.match(/\{\d+\}/g) || []).sort().join();
  const got = (en.match(/\{\d+\}/g) || []).filter((v, i, a) => a.indexOf(v) === i).sort().join();
  const wantU = [...new Set(s.zh.match(/\{\d+\}/g) || [])].sort().join();
  if (wantU !== got) console.warn(`占位符不符 ${id}: ${s.zh.slice(0, 40)} → ${en.slice(0, 40)}`);
  void want;
  // 正文里的 {王} {都} 到游戏里已经换成了名字，按插值来配
  const tok = [...new Set(s.zh.match(/\{[王都城将邻]\}/g) || [])];
  if (tok.length) p.push([s.zh, en].map((x) => tok.reduce((a, k, i) => a.split(k).join(`{${i}}`), x)));
  else if (/\{\d+\}/.test(s.zh)) p.push([s.zh, en]);
  else e[s.zh] = en;
}
for (const [zh, en] of extraE) e[zh] = en;
for (const s of strings) {
  if (tr[s.id] !== undefined || nameSet.has(s.zh)) continue;
  const f = s.at.split(' ')[0].split(':')[0].replace('src/', '');
  (miss[f] ??= []).push(s);
}
// 前后空白不进表：tr.ts 查表前先去掉原文首尾空白，译完再按原文补回
const eT = {};
// 开头的句读（“。寄人篱下”这种拼接碎片）也去掉，好跟拆句后的片段对上
const lead = (zh, en) => { if (!/^[。，；：、]/.test(zh)) return [zh, en]; const t = en.replace(/^[.,;:]\s*/, '').trim(); return [zh.replace(/^[。，；：、]+/, '').trim(), t.charAt(0).toUpperCase() + t.slice(1)]; };
for (const [zh0, en0] of Object.entries(e)) { const [zh, en] = lead(zh0.trim(), en0.trim()); if (zh && eT[zh] === undefined) eT[zh] = en; }
const pT = p.map(([zh, en]) => [zh.trim(), en.trim()]).filter(([zh]) => zh);
const out = { e: eT, p: pT, c: names.chars, s: names.surnames, n: Object.keys(names.people) };
fs.writeFileSync(path.join(root, 'src/i18n/en.gen.json'), JSON.stringify(out));
const nMiss = Object.values(miss).reduce((a, b) => a + b.length, 0);
console.log(`译文 ${Object.keys(tr).length} 条（整句 ${Object.keys(e).length}，模板 ${p.length}），未译 ${nMiss} 条${unknown ? `，作废 ${unknown} 条` : ''}${dup.length ? `，重复 ${dup.length}` : ''}`);
if (process.argv.includes('--report')) for (const [f, l] of Object.entries(miss).sort((a, b) => b[1].length - a[1].length)) console.log(`  ${f} ${l.length}`);
if (process.argv.includes('--work')) {
  // 生成待译清单：/tmp/i18n/work/<文件>.tsv
  const wd = '/tmp/i18n/work';
  fs.mkdirSync(wd, { recursive: true });
  for (const [f, l] of Object.entries(miss)) {
    const name = f.replace(/[\/.]/g, '_');
    fs.writeFileSync(path.join(wd, name + '.tsv'), l.map((s) => `${s.id}\t${s.zh.replace(/\n/g, '\\n')}${s.args ? `\t«${s.args.join(' | ')}»` : ''}`).join('\n') + '\n');
  }
}
