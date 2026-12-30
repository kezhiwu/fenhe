// 把中文原文（i18n/strings.json）、英文译文（i18n/en/，写法见 i18n-en.cjs）、人名地名（i18n/names.json）
// 合成 src/i18n/en.gen.json，供 tr.ts 在显示时查。用法：node scripts/i18n-build.cjs
const fs = require('fs');
const path = require('path');
const { ROOT, homeOf, read, strings } = require('./i18n-en.cjs');

const { ids, hand, bad, dup } = read(), S = strings(), names = JSON.parse(fs.readFileSync(path.join(ROOT, 'i18n/names.json'), 'utf8'));
const slots = (x) => [...new Set(x.match(/\{\d+\}/g) ?? [])].sort().join();
const e = { ...names.places, ...names.people }; // 整句
const p = [['{0}军', "{0}'s Host"]]; // 模板：先手写的，后源码里带插值的；字面一样长时，排在前面的先用
const miss = [], off = [];
for (const [zh, en] of hand) if (slots(zh)) p.push([zh, en]);
for (const s of S) {
  const en = ids.get(s.id);
  if (en === undefined) { if (!(s.zh in e)) miss.push(s); continue; }
  if (en === '@skip') continue;
  if (slots(s.zh) !== slots(en)) off.push(`${homeOf(s)} ${s.id}：${s.zh.slice(0, 40)} → ${en.slice(0, 40)}`);
  // 正文里的 {王} {都} 到游戏里已经换成了名字，按插值来配
  const tok = [...new Set(s.zh.match(/\{[王都城将邻]\}/g) ?? [])];
  if (tok.length) p.push([s.zh, en].map((x) => tok.reduce((a, k, i) => a.split(k).join(`{${i}}`), x)));
  else if (slots(s.zh)) p.push([s.zh, en]);
  else e[s.zh] = en;
}
for (const [zh, en] of hand) if (!slots(zh)) e[zh] = en;

// 前后空白不进表：tr.ts 查表前先去掉原文首尾空白，译完再按原文补回。
// 开头的句读（“。寄人篱下”这种拼接碎片）也去掉，好跟拆句后的片段对上
const bare = (zh, en) => {
  if (!/^[。，；：、]/.test(zh)) return [zh, en];
  const t = en.replace(/^[.,;:]\s*/, '').trim();
  return [zh.replace(/^[。，；：、]+/, '').trim(), t.charAt(0).toUpperCase() + t.slice(1)];
};
const eT = {};
for (const [zh0, en0] of Object.entries(e)) { const [zh, en] = bare(zh0.trim(), en0.trim()); if (zh) eT[zh] ??= en; }
const pT = p.map(([zh, en]) => [zh.trim(), en.trim()]).filter(([zh]) => zh);
fs.writeFileSync(path.join(ROOT, 'src/i18n/en.gen.json'), JSON.stringify({ e: eT, p: pT, c: names.chars, s: names.surnames, n: Object.keys(names.people) }));

const live = new Set(S.map((s) => s.id)), gone = [...ids.keys()].filter((id) => !live.has(id));
console.log(`译文 ${ids.size} 条（整句 ${Object.keys(eT).length}，模板 ${pT.length}），未译 ${miss.length} 条${gone.length ? `，作废 ${gone.length} 条（跑 i18n-sort 会清掉）` : ''}`);
for (const [what, L] of [['格式不对', bad], ['两处译得不一样', dup], ['占位符不符', off], ['未译', miss.map((s) => `${homeOf(s)} ${s.id}：${s.zh.slice(0, 60)}`)]]) for (const x of L.slice(0, 40)) console.log(`  ${what} ${x}`);
