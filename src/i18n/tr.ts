// 显示时把中文换成英文。查找顺序：整句 → 模板（{0}{1} 占位，按字面最长的优先）→ 年号季节 → 拆句再译 → 人名拼音。
// 译文表 en.gen.json 由 scripts/i18n-build.cjs 从 i18n/en/*.json 生成：e 整句，p 模板，c 单字拼音（给随机生成的人名用）。
import CAT from './en.gen.json';
import { foreignEn } from './foreign';
import { EN } from './lang';

const CJK = /[㐀-鿿]/;
export const hasCJK = (s: string) => CJK.test(s);

interface Pat { re: RegExp; parts: string[]; en: string; hint: string; spec: number }
const cat = CAT as unknown as { e: Record<string, string>; p: [string, string][]; c: Record<string, string>; s: string[]; n: string[] };
let PEOPLE: Set<string> | null = null;
const people = () => (PEOPLE ??= new Set(cat.n ?? []));
const REALM = new Set<string>();
const PLACE = new Set<string>();
/** 开局时登记：海外人物、女子的名字（认“人名 + 动作”用），各国的名字（认“某某人”用），各城的名字（认“某地 + 营建”用） */
export function knowNames(who: string[], realms: string[], places: string[] = []) {
  const P = people();
  for (const n of who) if (n.length > 1) P.add(n);
  for (const n of realms) if (!P.has(n)) REALM.add(n); // 剧本里拿主公的名字当国名的（袁术、孔融），还是当人名认
  for (const n of places) PLACE.add(n);
}
const known = (zh: string) => (people().has(zh) ? cat.e[zh] : undefined) ?? foreignEn(zh);
/** 名字清单：A, B and C。先记作 AND，译完整句再换成 and：后面紧接着又是 and 的（A, B and others）改用逗号 */
const AND = '\uE001', andList = (l: string[]) => l.slice(0, -1).join(', ') + AND + l[l.length - 1];
const ands = (s: string) => s.replaceAll(AND, ' and ');

/** 开头是不是人名、地名、国名：接在“且、或”和标点后面时，译文不改小写 */
function proper(zh: string): boolean {
  for (let k = Math.min(12, zh.length); k > 1; k--) { const s = zh.slice(0, k); if (known(s) || PLACE.has(s) || REALM.has(s)) return true; }
  return false;
}
/** 是不是一家势力的名字：各国各部、分家后的东某国、“某人军”；建了号的单字国名、拿地名当国号的，只在后面跟着认得的人名时才算 */
const host = (zh: string) => zh.length > 2 && zh.endsWith('军') && (REALM.has(zh) || !!(cat.e[zh] ?? cat.e[zh.slice(0, -1)]));
const isRealm = (zh: string) => REALM.has(zh) || !!partName(zh) || (zh.length > 1 && zh.endsWith('军') && !!(cat.e[zh] ?? cat.e[zh.slice(0, -1)] ?? foreignEn(zh.slice(0, -1)) ?? (host(zh.slice(1)) ? null : pinyinName(zh.slice(0, -1))))); // “向刘璋军宣战”里的“向”不是姓
const maybeRealm = (zh: string) => '魏汉吴蜀燕仲晋陈'.includes(zh) || PLACE.has(zh) || !!cat.e[zh + '郡'];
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
  const lit = (x: Pat) => x.parts.join('').length;
  PATS.sort((a, b) => b.spec - a.spec || a.parts.length - b.parts.length || lit(b) - lit(a)); // 汉字一样多时，空少的更具体；再一样，连标点空格都写着的更具体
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
    else {
      // 两个插值挨着写的：前一个正好是人名、国名、地名的先试（“孙策”+“由众人推举”），不然照旧从空的试起
      for (let j = Math.min(t.length, pos + 12); j > pos + 1; j--) { const x = t.slice(pos, j); if (!/^[、，]/.test(t.slice(j)) && (known(x) || isRealm(x) || PLACE.has(x))) ends.push(j); }
      for (let j = pos; j <= t.length; j++) ends.push(j);
    }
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
function cnNum(s: string): number | null {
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
const SIDE: Record<string, string> = { 东: 'Eastern', 西: 'Western', 南: 'Southern', 北: 'Northern' };
const STEM = ['Wood', 'Fire', 'Earth', 'Metal', 'Water'];
const BRANCH = ['Rat', 'Ox', 'Tiger', 'Rabbit', 'Dragon', 'Snake', 'Horse', 'Goat', 'Monkey', 'Rooster', 'Dog', 'Pig'];
const SEASON: Record<string, string> = { 春: 'Spring', 夏: 'Summer', 秋: 'Autumn', 冬: 'Winter' };

/** 作姓时另有读法的字 */
const SUR: Record<string, string> = { 乐: 'yue', 单: 'shan', 盖: 'ge' };
/** 人名、地名兜底：每个字查拼音；复姓连写 */
function pinyinName(s: string): string | null {
  if (!/^[㐀-鿿]{2,4}$/.test(s) || ![...s].every((c) => cat.c[c])) return null;
  const two = cat.s.find((x) => s.startsWith(x)), sur = two ?? s[0];
  if (s.length > 3 && !two) return null; // 四个字的名字只有复姓才有（“魏向刘表”不是人名）
  const py = (t: string) => [...t].map((c) => cat.c[c]).join('');
  const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
  return `${cap(SUR[sur] ?? py(sur))} ${cap(py(s.slice(sur.length)))}`;
}

function arg(a: string): string {
  if (/^\d{4,9}$/.test(a)) return Number(a).toLocaleString('en-US'); // 9388人 → 9,388 men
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
  [/\s*（/g, ' ('], [/）/g, ')'], [/[「『]/g, '“'], [/[」』]/g, '”'], [/《/g, '‹'], [/》/g, '›'], [/　/g, ' '], [/……/g, '…'],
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

/** 郡望和娘家：颍川钟氏、平原华氏华琬、袁术之妹袁淑、帕提亚王家某某；也认“某人娶某氏为妻” */
function kinPhrase(t: string): string | null {
  const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
  const clan = (x: string): [place: string, sur: string] | null => {
    const had = cat.e[x + '氏']?.match(/^[Tt]he (\S+) of (.+)$/);
    if (had) return [had[2], had[1]];
    for (const n of [1, 2]) { const p = cat.e[x.slice(0, -n)], z = [...x.slice(-n)]; if (p && x.length - n > 1 && (n === 1 || cat.s.includes(x.slice(-n))) && z.every((c) => cat.c[c])) return [p, cap(z.map((c) => cat.c[c]).join(''))]; }
    return null;
  };
  // 只有姓的：马氏。得照姓来读，不然成了“马”这样物产
  const sur = (x: string) => (x.length === 1 || cat.s.includes(x)) && [...x].every((c) => cat.c[c]) ? cap(SUR[x] ?? [...x].map((c) => cat.c[c]).join('')) : '';
  let m = t.match(/^(自)?([㐀-鿿]{1,2})氏(?:归于(.+))?$/);
  if (m && sur(m[2]) && !m[1] === !m[3]) return m[3] ? `leaves the ${sur(m[2])} family for the house of ${trCore(m[3], false)}` : `Lady ${sur(m[2])}`;
  m = t.match(/^(.+?)(娶|纳)([㐀-鿿]{3,6})氏(为妻|为侧室)$/);
  if (m) { const c = clan(m[3]), a = trCore(m[1], false); if (c && !CJK.test(a)) return m[2] === '娶' ? `${a} marries Lady ${c[1]} of ${c[0]}` : `${a} takes Lady ${c[1]} of ${c[0]} as a second consort`; }
  m = t.match(/^([㐀-鿿]{3,6})氏([㐀-鿿]{2,3})?$/);
  if (m) { const c = clan(m[1]); if (c && !m[2]) return `the ${c[1]} of ${c[0]}`; const n = c && m[2] ? trCore(m[2], false) : ''; if (c && n && !CJK.test(n)) return `${n} of ${c[0]}`; }
  m = t.match(/^([㐀-鿿·]{2,12})(之女|之妹|王家)([㐀-鿿·]{2,8})$/);
  if (m) { const a = known(m[1]) ?? (m[2] === '王家' && REALM.has(m[1]) ? trCore(m[1], false) : ''), n = known(m[3]) ?? pinyinName(m[3]) ?? ''; if (a && n && !CJK.test(a + n)) return m[2] === '王家' ? `${n} of the house of ${a}` : `${n}, ${m[2] === '之女' ? 'daughter' : 'sister'} of ${a}`; }
  m = t.match(/^宗女([㐀-鿿]{2,4})$/);
  const n = m && (known(m[1]) ?? pinyinName(m[1]));
  if (n) return `${n}, a royal kinswoman`;
  m = t.match(/^([㐀-鿿·]{2,14})家([㐀-鿿·]{2,8})?$/); // 袁谭军夏侯渊家夏侯氏
  const pa = m ? known(m[1]) ?? manOf(m[1]) : null, girl = m?.[2] ? trCore(m[2], false) : '';
  return pa && !CJK.test(girl) ? `${girl ? `${girl} of ` : ''}the family of ${pa}` : null;
}

/** 一家分成几家时的叫法：东大秦 → Eastern Daqin，小亚细亚大秦 → Daqin of Asia Minor */
function partName(t: string): string | null {
  for (let k = 1; k < t.length - 1; k++) {
    if (!REALM.has(t.slice(k))) continue;
    const base = (cat.e[t.slice(k)] ?? t.slice(k)).replace(/^The /, ''), at = t.slice(0, k);
    if (SIDE[at]) return `${SIDE[at]} ${base}`;
    if (PLACE.has(at) && cat.e[at]) return `${base} of ${cat.e[at]}`;
  }
  return null;
}
/** 有现成整句的（{0}西讨），不当“某家的某人”拆 */
let whole: Set<string> | null = null;
const asSentence = (tail: string) => (whole ??= new Set(cat.p.map(([zh]) => zh))).has('{0}' + tail);
/** 某家的某人：袁绍军文丑 → Wen Chou of Yuan Shao's Host */
function manOf(t: string): string | null {
  for (let k = Math.min(12, t.length - 2); k > 0; k--) {
    const of = t.slice(0, k), name = t.slice(k), who = isRealm(of) ? known(name) ?? (asSentence(name) ? undefined : pinyinName(name) ?? cat.e[name]) : maybeRealm(of) ? known(name) : undefined, r = who ? trCore(of, false) : '';
    if (who && !CJK.test(r)) return `${who} of ${r.replace(/^The /, 'the ')}`;
  }
  return null;
}
/** 照模板译：挑出字面字数合要求的，从具体到宽泛挨个试 */
function byPats(t: string, want: (spec: number) => boolean): string | null {
  for (const p of pats()) {
    if (!want(p.spec) || (p.hint && !t.includes(p.hint)) || !p.re.test(t)) continue;
    const args = fill(p.parts, t);
    if (!args || args.some((a, i) => !a && p.en.includes(`'s {${i}}`))) continue; // “某国王”后面没人名：不能译成 King's
    let out = '', at = 0;
    for (const m of p.en.matchAll(/\{(\d+)\}/g)) {
      let x = headCase(midCase(args[+m[1]] ?? '', p.en.slice(0, m.index)), p.en, m.index);
      if (/^,? and\b/.test(p.en.slice(m.index + m[0].length))) x = x.replaceAll(AND, ', ');
      out += p.en.slice(at, m.index);
      if (at === m.index && /^and\b/.test(x)) out = out.replaceAll(AND, ', ');
      if (at && at === m.index && /[a-z.!?,;:)”]$/i.test(out) && /^[a-z“(]/i.test(x)) out += ' '; // 中文里两个插值挨着写，英文中间要空一格
      out += x;
      at = m.index + m[0].length;
    }
    return (out + p.en.slice(at)).replace(/ {2,}/g, ' ').trim();
  }
  return null;
}
/** 紧跟在人名后面时，开头要改小写的身份说法：“Rudrasimha, great satrap” */
const WHO_IS = /^(A|An|The|One|Lord|King|Queen|Son|Daughter|Grandson|Granddaughter|Nephew|Brother|Sister|Heir|Chief|First|Second|Once) |^Great satrap\b/;

function trRaw(s: string): string | null {
  if (!CJK.test(s)) return s;
  const lead = s.match(/^\s*/)![0], tail = s.match(/\s*$/)![0];
  const t = s.trim();
  if (t !== s) { const r = trRaw(t); return r === null ? null : lead + r + tail; }
  const e = cat.e[t];
  if (e !== undefined) return e;
  // 整个包在引号里、里面有定译的，先于模板：「屯田制」「奉袁氏之约」
  const q = t.match(/^[「“『《]([^「」“”『』《》]+)[」”』》]$/);
  if (q && cat.e[q[1]]) return `“${cat.e[q[1]]}”`;
  const far = foreignEn(t);
  if (far) return far;
  // 句末标点不同：“……索贿。”查不到就查“……索贿”
  const endP = t.match(/^([\s\S]+?)([。！？；，、：])$/);
  if (endP) {
    const r = cat.e[endP[1]] ?? byPats(t, (k) => k > 3) ?? trCore(endP[1], false); // 有整句模板的先用：去了句号就对不上了，会落到“某王某”这种宽的上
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
  // 干支纪年：癸酉年 → Water Rooster
  m = t.match(/^([甲乙丙丁戊己庚辛壬癸])([子丑寅卯辰巳午未申酉戌亥])年$/);
  if (m) return `${STEM['甲乙丙丁戊己庚辛壬癸'.indexOf(m[1]) >> 1]} ${BRANCH['子丑寅卯辰巳午未申酉戌亥'.indexOf(m[2])]}`;
  // 精兵的长处：攻 +55%，守 +25%，平野再 +15%
  m = t.match(/^攻 \+(\d+%)，守 \+(\d+%)(?:，(.+))?$/);
  if (m) { const r = (m[3] ?? '').split('，').filter(Boolean).map((x) => trCore(x, false)).join(', '); if (!CJK.test(r)) return `Attack +${m[1]}, Defense +${m[2]}${r ? ', ' + r : ''}`; }
  // 逗号起头的半句：“，正中下怀” → , exactly the right thing
  m = t.match(/^([，；：、])([\s\S]+)$/);
  if (m) { const r = trCore(m[2], false); if (!CJK.test(r)) return `${PUNCT_EN[m[1]]} ${/^[A-Z][a-z]+(,| [a-z])/.test(r) && !proper(m[2]) ? r.charAt(0).toLowerCase() + r.slice(1) : r}`; }
  // 某国人 → of Rome
  if (t.length > 1 && t.endsWith('人') && REALM.has(t.slice(0, -1))) { const r = trCore(t.slice(0, -1), false); if (!CJK.test(r)) return `Of ${r.replace(/^The /, 'the ')}`; }
  const man = manOf(t);
  if (man) return man;
  // 月日：七月二十四 → 7th month, day 24
  m = t.match(/^(正|[二三四五六七八九十]|十一|十二|腊|冬)月初?([一二三四五六七八九十]{1,3})$/);
  if (m) { const mo = m[1] === '正' ? 1 : m[1] === '冬' ? 11 : m[1] === '腊' ? 12 : cnNum(m[1])!; return `${mo}${['', 'st', 'nd', 'rd'][mo] ?? 'th'} month, day ${cnNum(m[2])}`; }
  // 纪年连着季节：罗马建城 953 年夏
  m = t.match(/^(.*(?:年|回|冬天))([春夏秋冬])$/);
  if (m) { const r = trCore(m[1], false); if (!CJK.test(r)) return `${r}, ${SEASON[m[2]]}`; }
  // 人名带一项本事：尼格尔 统14、尼格尔 CMD14（有职）
  m = t.match(/^(.+?)\s*(统|武|谋|政|CMD|VAL|WIT|POL)\s?(\d+)(（有职）)?$/);
  if (m) { const r = trCore(m[1], false); if (!CJK.test(r)) return `${r} ${{ 统: 'CMD', 武: 'VAL', 谋: 'WIT', 政: 'POL' }[m[2]] ?? m[2]} ${m[3]}${m[4] ? ' (in office)' : ''}`; }
  // 数目带着万、亿：钱 +100 万、粮 −50 万斛、人口 +5 万
  m = t.match(/^([\s\S]*?)\s*([+−-]?)([\d,]+)\s*([万亿])\s*([斛人匹口钱]?)$/);
  if (m) {
    const r = m[1] ? trCore(m[1], false) : '', n = Number(m[3].replace(/,/g, '')) * (m[4] === '亿' ? 1e8 : 1e4);
    if (!CJK.test(r)) return `${r ? r + ' ' : ''}${m[2]}${n < 1e7 ? n.toLocaleString('en-US') : `${Math.round(n / 1e6).toLocaleString('en-US')} million`}${{ 斛: ' bushels', 人: ' men', 匹: ' horses', 口: ' souls', 钱: ' cash' }[m[5]] ?? ''}`;
  }
  // 某郡、属某郡：用得着的郡名都在表里，海外的只差一个“郡”字
  m = t.match(/^(属)?([㐀-鿿·]{2,12})郡$/);
  if (m) { const r = cat.e[m[2]]; if (r && /^[A-Z]/.test(r)) return `${m[1] ? 'In ' : ''}${/ Commandery$/.test(r) ? r : `${r} Commandery`}`; }
  // 某家好感 +5 → Favor +5 with Yuan Shang's Host；前面带着别的话的（设醮施粥：道门好感 +25）照旧
  m = t.match(/^([㐀-鿿·]{1,14})好感 ([+−]\d+)$/);
  if (m?.[1] === '外交') return `Diplomatic favor ${m[2]}`;
  if (m && (isRealm(m[1]) || known(m[1]) || maybeRealm(m[1]))) { const r = trCore(m[1], false); if (!CJK.test(r)) return `Favor ${m[2]} with ${r.replace(/^The /, 'the ')}`; }
  const kin = kinPhrase(t);
  if (kin) return kin;
  // 前缀：✗ ✓ · 先摘下来，不然会被当成模板里的插值（“✗ 230 年之后方可提出”）
  m = t.match(/^([✗✓·•]\s*)([\s\S]+)$/);
  if (m) { const r = trCore(m[2], false); if (!CJK.test(r)) return m[1] + r; }
  // 模板：字面只有两三个字的（{0}王{1}、{0}之子）太宽，放到“某人，何许人也”和名字清单后面再试
  const byPat = byPats(t, (n) => n > 3);
  if (byPat !== null) return byPat;
  const part = partName(t);
  if (part) return part;
  // 并列的条件：“甲，且乙”“甲，或乙”
  m = t.match(/^([\s\S]+?)，([且或])([\s\S]+)$/);
  if (m) { const a = trCore(m[1], false), b = trCore(m[3], false); if (!CJK.test(a + b)) return `${a}, ${m[2] === '且' ? 'and' : 'or'} ${proper(m[3]) ? b : b.charAt(0).toLowerCase() + b.slice(1)}`; }
  // “某人，何许人也”：康茂德，马可·奥勒留之子……
  const cm = t.indexOf('，');
  if (cm > 1 && cm < 14) { const who = known(t.slice(0, cm)); if (who) { const b = trCore(t.slice(cm + 1), false); if (!CJK.test(b)) return `${who}, ${WHO_IS.test(b) ? b.charAt(0).toLowerCase() + b.slice(1) : b}`; } }
  // 名字清单：女王国、伊都国、投马国
  const list = t.includes('、') && !/[，。；：\s]/.test(t) ? t.split('、').map((x) => cat.e[x] ?? known(x) ?? (isRealm(x) ? trCore(x, false) : '')) : [];
  if (list.length > 1 && list.every((x) => x && !CJK.test(x))) return andList(list.map((x) => x.replace(/^The /, 'the ')));
  const loose = byPats(t, (n) => n < 4);
  if (loose !== null) return loose;
  // 表里的那一条带着句号，这里没带
  if (!/[。！？；，、：]$/.test(t)) { const r = cat.e[t + '。'] ?? byPats(t + '。', (n) => n > 2); if (r && !CJK.test(r)) return r.replace(/\.$/, ''); }
  // 前缀：+ 永久：
  m = t.match(/^(\+\s*|永久[：:]\s*)([\s\S]+)$/);
  if (m) { const r = trCore(m[2], false); if (!CJK.test(r)) return (m[1].startsWith('永久') ? 'Permanent: ' : m[1]) + r; }
  // 后缀：✓ ✗
  m = t.match(/^([\s\S]+?)\s*([✗✓])$/);
  if (m) { const r = trCore(m[1], false); if (!CJK.test(r)) return `${r} ${m[2]}`; }
  // 书名号、引号包着的名目：「屯田制」
  m = t.match(/^[「“『《]([^「」“”『』《》]+)[」”』》]$/);
  if (m) { const r = trCore(m[1], false); if (!CJK.test(r)) return `“${r}”`; }
  // 名目（说明）：马政（马/季 +500）
  m = t.match(/^([^（）]+?)\s*（([^（）]+)）$/);
  if (m) { const a = trCore(m[1], false), b = trCore(m[2], false); if (!CJK.test(a + b)) return a === b ? a : `${a} (${b})`; }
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
  for (const [re, j] of [[/\s+·\s*|\s*·\s+/, ' · '], [/\s*·\s*/, ' · '], [/\s*→\s*/, ' → ']] as const) {
    const segs = t.split(re);
    if (segs.length < 2) continue;
    const out = segs.map((x) => (x ? trCore(x, false) : ''));
    // 间隔号前后没有空格、各段又都是一个词的，是译名（昆图斯·埃米利），英文里用空格
    if (!out.some((x) => CJK.test(x))) return out.join(!/\s·|·\s/.test(t) && j === ' · ' && out.every((x) => /^[A-Z][a-zà-ÿ’'-]+$/.test(x)) ? ' ' : j).trim();
  }
  // 多句：按句末切分点做动态规划，尽量用表里的整句（几句连成一条的原文也认得出）
  const sents = sentDP(t);
  if (sents !== null) return sents;
  // “地名 + 营建”：河南尹矿冶、邺城墙二级 → Henan mines and forges
  for (let k = Math.min(14, t.length - 2); k > 0; k--) {
    if (!PLACE.has(t.slice(0, k))) continue;
    const w = t.slice(k).match(/^(.+?)(?:([一二三四五六七八九十]+)级)?$/), what = w && cat.e[w[1]];
    const at = what ? trCore(t.slice(0, k), false) : '';
    if (w && what && !CJK.test(what + at)) return `${at} ${what.charAt(0).toLowerCase()}${what.slice(1)}${w[2] ? ` (level ${cnNum(w[2])})` : ''}`;
  }
  // “人名 + 动作”：曹操病逝 → Cao Cao dies of illness（动作的动词形式写在 ~ 开头的条目里）
  for (let k = Math.min(12, t.length - 2); k > 1; k--) {
    const who = t.slice(0, k), name = known(who);
    if (!name) continue;
    const restZh = t.slice(k);
    if (restZh.length < 2) continue;
    let rest = cat.e['~' + restZh] ?? cat.e[restZh];
    if (rest === undefined || CJK.test(rest)) continue;
    if (cat.e['~' + restZh] === undefined && /^[A-Z][a-z]/.test(rest)) rest = rest.charAt(0).toLowerCase() + rest.slice(1);
    return `${name} ${rest}`;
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
    // 只用顿号隔开的几样：甲、乙和丙
    if (!/[，：]/.test(t) && !t.endsWith('、')) return andList(out.map((x) => x.replace(/、$/, '')));
    return out.join('');
  }
  return null;
}

/** 登记一批整句译文（各国任务树的文字，用到哪一国才登记哪一国）。人名已有定译的不动 */
export function learn(zh: string[], en: string[]) {
  // 地名、国名在地图上早有译名：只差一个 The 的也不动
  const same = (z: string, e: string) => z in cat.e && (people().has(z) || ((PLACE.has(z) || REALM.has(z)) && e.replace(/^The /, '') === cat.e[z]));
  zh.forEach((z, i) => { if (en[i] && !same(z, en[i])) cat.e[z.trim()] = en[i]; });
  cache.clear(); fail.clear();
}

/** 只换标点（没有汉字、只剩全角标点的零碎文字） */
export const FWP = /[，。：；、（）「」『』《》“”！？]/;
export const punctOnly = (s: string) => (EN && FWP.test(s) ? tidy(s) : s);

/** 1 matters waiting → 1 matter waiting */
const NOT_PLURAL = /^(is|was|has|as|its|this|us|his|across|less|always|perhaps)$|(ss|us)$/;
const one = (s: string) => s.replace(/(^|[^\d.,−+-])1 ([a-z]{3,})\b/g, (m, a: string, w: string) => (!w.endsWith('s') || NOT_PLURAL.test(w) ? m : `${a}1 ${w === 'horses' ? 'horse' : w.replace(/ies$/, 'y').replace(/(ch|sh|x)es$/, '$1').replace(/s$/, '')}`)).replace(/\bthe 1 nearest places\b/g, 'the nearest place').replace(/(^|[^\d.,−+-])1 ([a-z]+) were\b/g, '$11 $2 was');

/** 部落、王国这类名字，句子里要带 the，单用（地图、名单）不带：make peace with Wuhuan → with the Wuhuan */
const FOLK = '(?:(?:Southern|Northern|Western|Eastern|Central) )?(?:Xiongnu|Xianbei|Qiang)|Wuhuan|Shanyue|(?:Southern|Wuxi) Man|Di of Wudu|(?:\\w+ Province )?Yellow Turbans|(?:White Wave|Black Mountain) Army|Marcomanni|Goths|Suebi|Iazyges|Shan Kingdom|Black Mountains|Han Court|Western Satraps|Wusun|Dingling';
const FOLK_MID = new RegExp(`\\b(to|against|of|from|with|by|between|on|over|among|and|for|joins?|attacks?|towards?|regards?|exposes) (${FOLK})(?=$|[.,;:!?)]| \\(| (?:in|to|at|on|as|and|or|with|who|that|which|for|from|by|is|are|has|have|makes?|opens?|meets?|takes?|took|declares?|against|can|may|will)\\b)`, 'g');
const FOLK_TOP = new RegExp(`(^|[.!?] )(${FOLK}|(?:King|Queen) of [A-Z][\\w’'-]+)(?= (?:is|are|was|were|has|have|had|will|commands?|sends?|sent|declares?|makes?|shares?|offers?|asks?|proposes?|accepts?|refuses?|takes?|took|ends?|launches|goes|cedes?|joins?|leaves?|holds?|raids?|withdraws?|marches|attacks?|honors?|breaks?|opens?|regards?|claims?|lays?|exposes?|and .{2,40} (?:form an|break their) alliance|and .{2,40} make peace)\\b)`, 'g');
/** 部落之名算复数：The Wusun declares → The Wusun declare */
const FOLKS = new RegExp(`(^|[.!?] )(The (?:${FOLK.replace(/\|\(\?:White.*?Army/, '').replace(/\|Shan Kingdom.*?Han Court/, '')}|Germans)) (is|was|has|goes|[a-z]+s)\\b`, 'g');
const AGREE: Record<string, string> = { is: 'are', was: 'were', has: 'have', goes: 'go', launches: 'launch', marches: 'march' };
const folk = (s: string) => s.replace(FOLK_MID, '$1 the $2').replace(FOLK_TOP, '$1The $2').replace(FOLKS, (m, a: string, who: string, v: string) => (/ss$|^(across|towards|besides)$/.test(v) ? m : `${a}${who} ${AGREE[v] ?? v.slice(0, -1)}`));

/** 英文排印：直的引号、撇号换成弯的 */
const curl = (s: string) => s.replace(/(^|[\s(“‘/])"/g, '$1“').replace(/"/g, '”').replace(/([\p{L}\p{N}.)%])'/gu, '$1’');

/** 译成当前语言：中文界面原样返回 */
export function tr(s: string): string {
  if (!EN || !s || !CJK.test(s)) return s;
  return curl(folk(one(ands(tidy(trCore(s))))));
}
/** 不论界面语言都译（调试、测试用） */
export function trForce(s: string): string {
  return !s || !CJK.test(s) ? s : folk(ands(tidy(trCore(s))));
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
