// 显示时把中文换成英文。查找顺序：整句 → 模板（{0}{1} 占位，按字面最长的优先）→ 年号季节 → 拆句再译 → 人名拼音。
// 译文表 en.gen.json 由 scripts/i18n-build.cjs 从 i18n/en/*.json 生成：e 整句，p 模板，c 单字拼音（给随机生成的人名用）。
import CAT from './en.gen.json';
import { EN } from './lang';

const CJK = /[㐀-鿿]/;
export const hasCJK = (s: string) => CJK.test(s);

interface Pat { re: RegExp; parts: string[]; en: string; hint: string; spec: number }
const cat = CAT as unknown as { e: Record<string, string>; p: [string, string][]; c: Record<string, string>; s: string[]; n: string[] };
let PEOPLE: Set<string> | null = null;
const people = () => (PEOPLE ??= new Set(cat.n ?? []));
let PATS: Pat[] | null = null;
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function pats(): Pat[] {
  if (PATS) return PATS;
  PATS = [];
  for (const [zh, en] of cat.p) {
    const parts = zh.split(/\{\d+\}/);
    const spec = parts.join('').replace(/[^㐀-鿿]/g, '').length;
    if (!spec) continue;
    // 粗筛用的正则：字面部分都在、顺序对
    const re = new RegExp('^' + parts.map(esc).join('[\\s\\S]*') + '$');
    const hint = parts.slice().sort((a, b) => b.length - a.length)[0];
    PATS.push({ re, parts, en, hint, spec });
  }
  PATS.sort((a, b) => b.spec - a.spec || a.parts.length - b.parts.length); // 字面一样长时，空格少的模板更具体
  return PATS;
}

/** 按模板拆出插值并逐个译；“{0}{1}”这种相邻占位、字面在插值里重复出现的，挨个试切分点 */
function fill(parts: string[], t: string): string[] | null {
  const n = parts.length - 1;
  if (!t.startsWith(parts[0]) || !t.endsWith(parts[n]) || t.length < parts[0].length + parts[n].length) return null;
  const out: string[] = [];
  let tries = 0;
  const go = (i: number, pos: number): boolean => {
    if (i === n) return pos === t.length;
    if (++tries > 400) return false;
    const lit = parts[i + 1];
    const last = i === n - 1;
    const ends: number[] = [];
    if (last) { const j = t.length - lit.length; if (j >= pos) ends.push(j); }
    else if (lit) { for (let j = t.indexOf(lit, pos); j >= 0; j = t.indexOf(lit, j + 1)) ends.push(j); }
    else for (let j = pos; j <= t.length; j++) ends.push(j);
    for (const j of ends) {
      if (j - pos >= t.length) continue; // 插值就是整句：没意义，还会绕圈
      const a = arg(t.slice(pos, j));
      if (CJK.test(a)) continue;
      out[i] = a;
      if (go(i + 1, j + lit.length)) return true;
    }
    return false;
  };
  return go(0, parts[0].length) ? out : null;
}

const NUM = '〇一二三四五六七八九';
/** 汉字数目 → 阿拉伯数字（元年 = 1，两 = 2）；不是纯数目返回 null */
export function cnNum(s: string): number | null {
  if (s === '元') return 1;
  if (!/^[〇零一二两三四五六七八九十百]+$/.test(s)) return null;
  let total = 0, cur = 0;
  for (const ch of s) {
    const d = ch === '两' ? 2 : ch === '零' ? 0 : NUM.indexOf(ch);
    if (d >= 0) cur = d;
    else if (ch === '十') { total += (cur || 1) * 10; cur = 0; }
    else if (ch === '百') { total += (cur || 1) * 100; cur = 0; }
  }
  return total + cur;
}

const ERA: Record<string, string> = { 建安: "Jian'an", 兴平: 'Xingping', 初平: 'Chuping', 中平: 'Zhongping' };
const SEASON: Record<string, string> = { 春: 'Spring', 夏: 'Summer', 秋: 'Autumn', 冬: 'Winter' };

/** 人名、地名兜底：每个字查拼音；复姓连写 */
function pinyinName(s: string): string | null {
  if (!/^[㐀-鿿]{2,4}$/.test(s) || ![...s].every((c) => cat.c[c])) return null;
  const sur = cat.s.find((x) => s.startsWith(x)) ?? s[0];
  const py = (t: string) => [...t].map((c) => cat.c[c]).join('');
  const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
  return `${cap(py(sur))} ${cap(py(s.slice(sur.length)))}`;
}

function arg(a: string): string {
  if (!a || !CJK.test(a)) return a;
  const n = cnNum(a);
  if (n !== null) return String(n);
  // 中文界面里写进存档的人数：1万2千 → 12,000
  const w = a.match(/^(?:(\d+)万)?(?:(\d)千)?$/);
  if (w) return (Number(w[1] ?? 0) * 10000 + Number(w[2] ?? 0) * 1000).toLocaleString('en-US');
  return trCore(a, false);
}

const PUNCT: [RegExp, string][] = [
  [/，\s*/g, ', '], [/、\s*/g, ', '], [/；\s*/g, '; '], [/：\s*/g, ': '], [/。\s*/g, '. '], [/！\s*/g, '! '], [/？\s*/g, '? '],
  [/\s*（/g, ' ('], [/）/g, ')'], [/[“”「」『』]/g, '"'], [/[‘’]/g, "'"], [/《/g, '‹'], [/》/g, '›'], [/　/g, ' '], [/……/g, '…'],
];
function tidy(s: string): string {
  let t = s;
  for (const [re, r] of PUNCT) t = t.replace(re, r);
  return t.replace(/([A-Za-z0-9%])\(/g, '$1 (').replace(/ {2,}/g, ' ').replace(/ ([,.;:!?)])/g, '$1').replace(/\( /g, '(').replace(/\s+$/g, (m) => (s.match(/\s+$/) ? m : ''));
}

const FUNC = /^(Of|The|A|An|In|On|At|From|With|By|For|To|And|But|Who|Once|Now|Its|His|Her|Their|Our|Your|One|Some|All|Many|Few)\b/;
/** 插在句中的插值，开头的虚词改小写：“, Of a great family” → “, of a great family” */
function midCase(a: string, before: string): string {
  if (!/[a-z0-9,;:(]\s*$/i.test(before) || /[.!?]\s*$/.test(before)) return a;
  return FUNC.test(a) ? a.charAt(0).toLowerCase() + a.slice(1) : a;
}
/** 整句开头的插值（the warden…）首字母大写 */
const headCase = (a: string, en: string, off: number) => (/[.!?”]$/.test(en) && (off === 0 || /[.!?]\s$/.test(en.slice(0, off))) ? a.charAt(0).toUpperCase() + a.slice(1) : a);
const PUNCT_EN: Record<string, string> = { '。': '.', '！': '!', '？': '?', '；': ';', '，': ',', '、': ',', '：': ':' };
const OPEN = '（《“「『(', CLOSE = '）》”」』)';
/** 句末切分点：括号、书名号、引号里面的句号不算 */
function sentBounds(t: string): number[] {
  const b: number[] = [0];
  let depth = 0;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (OPEN.includes(ch)) depth++;
    else if (CLOSE.includes(ch)) { depth = Math.max(0, depth - 1); if (depth === 0 && /[。！？]/.test(t[i - 1] ?? '')) b.push(i + 1); }
    else if (depth === 0 && /[。！？；\n]/.test(ch)) b.push(i + 1);
  }
  if (b[b.length - 1] !== t.length) b.push(t.length);
  return [...new Set(b)];
}
function sentDP(t: string): string | null {
  const b = sentBounds(t);
  if (b.length < 3) return null;
  const k = b.length - 1;
  const dp: (string | undefined)[] = [''];
  for (let i = 0; i < k; i++) {
    if (dp[i] === undefined) continue;
    for (let j = k; j > i; j--) {
      if (dp[j] !== undefined) continue;
      if (i === 0 && j === k) continue; // 整句就是自己
      const seg = t.slice(b[i], b[j]).trim();
      if (!seg) { dp[j] = dp[i]; continue; }
      const r = trCore(seg, false);
      if (CJK.test(r)) continue;
      dp[j] = dp[i] ? dp[i] + ' ' + r : r;
    }
  }
  return dp[k] ?? null;
}

const cache = new Map<string, string>();
export const missing = new Set<string>();

const fail = new Set<string>();
const busy = new Set<string>(); // 正在译的句子：插值拆回自己时别绕圈
function trCore(s: string, record = true): string {
  const hit = cache.get(s);
  if (hit !== undefined) return hit;
  if (fail.has(s) || busy.has(s)) { if (record) missing.add(s); return s; }
  busy.add(s);
  let r: string | null;
  try { r = trRaw(s); } finally { busy.delete(s); }
  if (r === null) { fail.add(s); if (record) missing.add(s); return s; }
  cache.set(s, r);
  return r;
}

function trRaw(s: string): string | null {
  if (!CJK.test(s)) return s;
  const lead = s.match(/^\s*/)![0], tail = s.match(/\s*$/)![0];
  const t = s.trim();
  if (t !== s) { const r = trRaw(t); return r === null ? null : lead + r + tail; }
  const e = cat.e[t];
  if (e !== undefined) return e;
  // 句末标点不同：“……索贿。”查不到就查“……索贿”
  const endP = t.match(/^([\s\S]+?)([。！？；，、：])$/);
  if (endP) {
    const r = cat.e[endP[1]] ?? trCore(endP[1], false);
    if (!CJK.test(r)) return /[.!?;,:]$/.test(r) ? r : r + PUNCT_EN[endP[2]];
  }
  // 年号、季节
  let m = t.match(/^(建安|兴平|初平|中平)(元|[一二三四五六七八九十]+)年([春夏秋冬])?$/);
  if (m) return `${ERA[m[1]]} ${cnNum(m[2])}${m[3] ? ', ' + SEASON[m[3]] : ''}`;
  m = t.match(/^公元\s*(\d+)\s*年\s*·\s*([春夏秋冬])$/);
  if (m) return `${m[1]} CE · ${SEASON[m[2]]}`;
  m = t.match(/^公元\s*(\d+)\s*年?([春夏秋冬])?$/);
  if (m) return `${m[1]} CE${m[2] ? ', ' + SEASON[m[2]] : ''}`;
  if (SEASON[t]) return SEASON[t];
  // 模板
  for (const p of pats()) {
    if (p.hint && !t.includes(p.hint)) continue;
    if (!p.re.test(t)) continue;
    const args = fill(p.parts, t);
    if (!args) continue;
    return p.en.replace(/\{(\d+)\}/g, (_x, i, off: number) => headCase(midCase(args[+i] ?? '', p.en.slice(0, off)), p.en, off)).replace(/ {2,}/g, ' ').trim();
  }
  // 前缀：✗ ✓ · + 永久：
  m = t.match(/^([✗✓·•+]\s*|永久[：:]\s*)([\s\S]+)$/);
  if (m) { const r = trCore(m[2], false); if (!CJK.test(r)) return (m[1].startsWith('永久') ? 'Permanent: ' : m[1]) + r; }
  // 后缀：✓ ✗
  m = t.match(/^([\s\S]+?)\s*([✗✓])$/);
  if (m) { const r = trCore(m[1], false); if (!CJK.test(r)) return `${r} ${m[2]}`; }
  // 书名号、引号包着的名目：「屯田制」
  m = t.match(/^[「“『《]([^「」“”『』《》]+)[」”』》]$/);
  if (m) { const r = trCore(m[1], false); if (!CJK.test(r)) return `“${r}”`; }
  // 名目（说明）：马政（马/季 +500）
  m = t.match(/^([^（）]+?)\s*（([^（）]+)）$/);
  if (m) { const a = trCore(m[1], false), b = trCore(m[2], false); if (!CJK.test(a + b)) return `${a} (${b})`; }
  // “名目 + 数字”：骑兵战力 +10%、守方+10%、名望 50、城墙 1 级
  m = t.match(/^([\s\S]*?[㐀-鿿）)])\s*([+\-−±×]?\s*\d[\d,.]*\s*%?)$/);
  if (m) { const r = trCore(m[1], false); if (!CJK.test(r)) return `${r} ${m[2].replace(/\s+/g, '')}`; }
  // 年份·季节
  m = t.match(/^(\d+)\s*·\s*([春夏秋冬])$/);
  if (m) return `${m[1]} · ${SEASON[m[2]]}`;
  // 国号 + 爵号：魏公、渤海王、汉帝
  m = t.match(/^([㐀-鿿]{1,3})([公王帝])$/);
  if (m) {
    const z = m[1], c = cat.e[z] ?? (z.length === 1 && cat.c[z] ? cat.c[z].charAt(0).toUpperCase() + cat.c[z].slice(1) : '');
    if (/^[A-Z]/.test(c)) return `${{ 公: 'Duke', 王: 'King', 帝: 'Emperor' }[m[2]]} of ${c}`;
  }
  const nm = pinyinName(t);
  if (nm) return nm;
  // 名目：整句（大事记里的“事由：抉择”，抉择里可能还有逗号）
  m = t.match(/^([^：]{1,12})：([\s\S]+)$/);
  if (m) { const a = trCore(m[1], false), b = trCore(m[2], false); if (!CJK.test(a + b)) return `${a}: ${b}`; }
  // 拆句：先按句号分号，再按逗号顿号
  // 先按“ · ”分段（界面上常把几样东西用间隔号串起来）
  for (const [re, j] of [[/\s*·\s*/, ' · '], [/\s*→\s*/, ' → ']] as const) {
    const segs = t.split(re);
    if (segs.length < 2) continue;
    const out = segs.map((x) => (x ? trCore(x, false) : ''));
    if (!out.some((x) => CJK.test(x))) return out.join(j).trim();
  }
  // 多句：按句末切分点做动态规划，尽量用表里的整句（几句连成一条的原文也认得出）
  const sents = sentDP(t);
  if (sents !== null) return sents;
  // “人名 + 动作”：曹操病逝 → Cao Cao dies of illness（动作的动词形式写在 ~ 开头的条目里）
  for (const k of [4, 3, 2]) {
    if (t.length <= k) continue;
    const who = t.slice(0, k);
    if (!people().has(who)) continue;
    const restZh = t.slice(k);
    if (restZh.length < 2) continue;
    let rest = cat.e['~' + restZh] ?? cat.e[restZh];
    if (rest === undefined || CJK.test(rest)) continue;
    if (cat.e['~' + restZh] === undefined && /^[A-Z][a-z]/.test(rest)) rest = rest.charAt(0).toLowerCase() + rest.slice(1);
    return `${cat.e[who] ?? who} ${rest}`;
  }
  for (const sep of [/(?<=[，、：])/]) {
    const parts = t.split(sep).filter((x) => x);
    if (parts.length < 2) continue;
    const out = parts.map((x) => {
      const p = x.match(/^(.*?)([。！？；，、：\n]?)$/s)!;
      const body = p[1].trim();
      return (body ? trCore(body, false) : '') + p[2];
    });
    if (out.some((x) => CJK.test(x.replace(/[。！？；，、：]/g, '')))) return null;
    return out.join('');
  }
  return null;
}

/** 只换标点（没有汉字、只剩全角标点的零碎文字） */
export const FWP = /[，。：；、（）「」『』《》“”！？]/;
export const punctOnly = (s: string) => (EN && FWP.test(s) ? tidy(s) : s);

/** 译成当前语言：中文界面原样返回 */
export function tr(s: string): string {
  if (!EN || !s || !CJK.test(s)) return s;
  return tidy(trCore(s));
}
/** 不论界面语言都译（调试、测试用） */
export function trForce(s: string): string {
  return !s || !CJK.test(s) ? s : tidy(trCore(s));
}

/** 印章、军旗上的单字：中文取第一个字，英文取译名首字母 */
export function initial(zh: string): string {
  if (!EN) return zh.slice(0, 1);
  const en = tr(zh).replace(/^(the|a)\s+/i, '');
  const m = en.match(/[A-Za-z]/);
  return m ? m[0].toUpperCase() : zh.slice(0, 1);
}

/** 统武谋政四项能力的简称 */
export const STAT_ABBR: readonly [string, string, string, string] = EN ? ['CMD', 'VAL', 'WIT', 'POL'] : ['统', '武', '谋', '政'];
