// 任务树的措辞。树里写着的话就是玩家看到的话，也就是实际发生的事：
// 「赋税收入 +5%」「宣称：陈留郡」「据有东郡、济阴」这类固定写法，在这里读成规则；数目以文字里写着的为准。
// 固定写法说不清的，文字后面跟一个花括号：里头写另一句固定写法，或写代号（verbs.ts）；{} 是单纯的说明，不带效果。
import { SITE_BY_ID, SITES } from '../../data/sites';
import { TRIBE } from '../../data/tribes';
import { armiesOf } from '../core/armies';
import { TECHS } from '../core/content';
import { EST, EST_IDS, type EstId } from '../core/estdata';
import { dropMods } from '../core/memo';
import { WONDERS } from '../core/tradedata';
import type { Character, County, FacId, GameState, ResId, UnitType } from '../core/types';
import { ageOf, allied, atWar, char, countiesOf, county, rel, yearOf } from '../core/util';
import { anfu, claim, endWar, makeWar } from '../world/evkit';
import { isKin } from '../world/family';
import { G, type Goal, NAMES } from '../world/goals';
import { MOD_INFO, MOD_WORD, type ModKey, type Mods } from '../world/mods';
import { leave } from '../world/staff';
import { kill } from '../people/life';
import { transfer } from '../realm/factions';
import { contact } from '../realm/foreign';
import { breakFree, makeVassal } from '../realm/liege';
import { openMart } from '../realm/tribe';
import { allRels, build, cap, cede, come, corpsNamed, drop, hitArmies, lucky, lure, moveCapital, people, reinforce, riot, setHeir, setRank, setState, splitOff, takeThrone, teach, unlock, wise, wonder, zhouSites } from './acts';
import type { Act, Item, Late, Meter } from './model';

// ———————— 数目 ————————
const CN = '〇一二三四五六七八九';
/** “十二” “两” “8” → 数 */
function num(s: string): number {
  if (/^[\d,]+$/.test(s)) return Number(s.replace(/,/g, ''));
  const t = s.replace('两', '二');
  if (t.includes('百')) { const [a, b] = t.split('百'); return (a ? num(a) : 1) * 100 + (b ? num(b.replace('零', '')) : 0); }
  if (t.includes('十')) { const [a, b] = t.split('十'); return (a ? num(a) : 1) * 10 + (b ? num(b) : 0); }
  return CN.indexOf(t);
}
const sg = (s: string) => (s === '+' ? 1 : -1);

// ———————— 地名、国名、人名 ————————
const bare = (s: string) => s.replace(/(郡|国|尹|县|城|府)$/, '');
let placeBook: Map<string, string> | undefined;
/** 有些地方史书上另有叫法；几处合称的也写在这里 */
const ALIAS: Record<string, string> = {
  邺: 'weijun', 邺城: 'weijun', 许县: 'yingchuan', 许都: 'yingchuan', 洛阳: 'henan', 长安: 'jingzhao', 寿春: 'jiujiang', 江陵: 'nanjun', 襄平: 'liaodong', 柳城: 'wuhuan_lx', 南皮: 'bohai', 蓟城: 'guangyang', 蓟: 'guangyang', 成都: 'shujun', 建业: 'danyang', 吴县: 'wujun', 姑臧: 'wuwei', 晋阳: 'taiyuan', 宛城: 'nanyang', 濮阳: 'dongjun', 番禺: 'nanhai', 龙编: 'jiaozhi', 武昌: 'jiangxia', 夏口: 'jiangxia',
  国内城: 'gaogouli', 丸都: 'gaogouli', 平壤: 'lelang', 新罗: 'chenhan', 百济: 'baiji', 加耶: 'bianhan', 濊地: 'huimo', 沃沮: 'woju',
  罗马: 'daqin', 罗马城: 'daqin', 迦太基: 'daqin_s', 亚历山大: 'wuchisan', 安条克: 'angu', 帕尔米拉: 'qielan', 泰西封: 'sibin', 塔拉科: 'daqin_w', 卢格杜努姆: 'daqin_n', 伦迪尼乌姆: 'daqin_nw', 帖撒罗尼迦: 'lvfen', 塔克西拉: 'zhachashiluo', 埃及: 'wuchisan', 达契亚: 'daqin_d',
};
function book(): Map<string, string> {
  if (placeBook) return placeBook;
  placeBook = new Map();
  const put = (k: string | undefined, id: string) => { if (k && !placeBook!.has(k)) placeBook!.set(k, id); };
  const L = [...SITES].sort((a, b) => (a.kind === 'seat' ? 0 : 1) - (b.kind === 'seat' ? 0 : 1));
  for (const s of L) put(s.name, s.id);
  for (const s of L) put(s.local, s.id); // 海外的城还有当地叫法，玩海外之国时地图上写的是它
  for (const s of L) { put(bare(s.name), s.id); put(s.junName, SITE_BY_ID.get(s.jun)?.id ?? s.id); put(bare(s.junName), SITE_BY_ID.get(s.jun)?.id ?? s.id); }
  for (const s of L) put(s.seat, s.id);
  return placeBook;
}
const zhous = new Set(SITES.map((s) => s.zhou));
const siteOf = (name: string): string | undefined => (SITE_BY_ID.has(name) ? name : ALIAS[name] ?? book().get(name) ?? book().get(bare(name)));
/** 国名、部族名、诸侯名 → 势力 */
const FAC: Record<string, FacId> = {
  曹操: 'cao', 曹操军: 'cao', 曹氏: 'cao', 魏: 'cao', 魏国: 'cao', 刘备: 'liubei', 刘备军: 'liubei', 蜀汉: 'liubei', 孙氏: 'sunce', 孙坚: 'sunce', 孙策: 'sunce', 孙权: 'sunce', 孙吴: 'sunce', 吴: 'sunce', 袁绍: 'yuan', 袁术: 'yuanshu', 董卓: 'dong', 公孙瓒: 'gongsunzan', 刘表: 'liubiao', 刘焉: 'liuzhang', 刘璋: 'liuzhang', 陶谦: 'taoqian', 韩馥: 'hanfu', 刘虞: 'liuyu',
  马腾: 'mateng', 韩遂: 'hansui', 公孙度: 'gongsundu', 公孙氏: 'gongsundu', 辽东公孙氏: 'gongsundu', 孔融: 'kongrong', 张鲁: 'zhanglu', 士燮: 'shixie', 臧霸: 'zangba', 张燕: 'zhangyan', 黑山军: 'zhangyan', 吕布: 'lvbu', 张绣: 'zhangxiu', 黄巾: 'huangjin', 青州黄巾: 'huangjin', 汉廷: 'han', 朝廷: 'han', 刘岱: 'liudai', 张邈: 'zhangmiao', 鲍信: 'baoxin', 白波军: 'baibo', 汉中张鲁: 'zhanglu', 张杨: 'zhangyang', 刘繇: 'liuyao', 王朗: 'wanglang',
  新罗: 'silu', 百济: 'baiji', 加耶: 'gouye', 倭: 'wo', 倭国: 'wo', 匈奴: 'xiongnu', 鲜卑: 'xianbei', 乌桓: 'wuhuan', 夫余: 'fuyu', 羌人: 'qiang', 氐人: 'di', 南中: 'nanman', 罗马: 'daqin', 大月氏: 'guishuang', 帕提亚: 'anxi', 萨珊: 'bosi', 哥特人: 'gete', 塞维鲁: 'rm_sev', 尼格尔: 'rm_nig', 阿尔比努斯: 'rm_alb', 帕尔米拉: 'h_palmyra', 高卢帝国: 'h_gallia',
};
let facBook: Map<string, FacId> | undefined;
function facId(name: string): FacId | undefined {
  if (!facBook) {
    facBook = new Map(Object.entries(FAC));
    for (const [id, t] of Object.entries(TRIBE)) for (const n of [t.name, t.native, id]) if (n && !facBook.has(n)) facBook.set(n, id);
  }
  return facBook.get(name) ?? facBook.get(name.replace(/(国|军|诸部|部)$/, ''));
}
let nameBook: Map<string, string> | undefined;
function whoIs(name: string): string | undefined {
  if (!nameBook) { nameBook = new Map(); for (const id of Object.keys(NAMES)) if (!nameBook.has(NAMES[id])) nameBook.set(NAMES[id], id); }
  return NAMES[name] ? name : nameBook.get(name);
}
/** 「陈留郡、济阴」「兖州全境」「乌桓诸部」→ 地点；认不出的放进 miss */
function places(s: string, miss: string[] = []): string[] {
  const out: string[] = [];
  // 先按顿号分；一整截不认得的，再从“与、及、和”处拆开（“比提尼亚与本都”“埃及”是一个地名）
  const known = (t: string) => zhous.has(t) || !!siteOf(t) || !!facId(t);
  for (const raw of s.split('、').flatMap((x) => (known(x.trim()) ? [x] : x.split(/[与及和]/)))) {
    const t = raw.trim();
    if (!t) continue;
    const z = t.replace(/(全境|各郡|诸郡|全州|各地)$/, '');
    if (zhous.has(z) && !siteOf(t)) { out.push(...SITES.filter((x) => x.zhou === z && x.kind === 'seat').map((x) => x.id), ...(SITES.some((x) => x.zhou === z && x.kind === 'seat') ? [] : SITES.filter((x) => x.zhou === z).map((x) => x.id))); continue; }
    const id = siteOf(t);
    if (id) { out.push(id); continue; }
    const f = facId(t.replace(/(诸部|诸国|故地|全境|之地)$/, ''));
    if (f && TRIBE[f]) { out.push(...TRIBE[f].sites); continue; }
    miss.push(t);
  }
  return [...new Set(out)];
}
const junOfSite = (id: string) => SITE_BY_ID.get(id)?.jun ?? id;

// ———————— 修正 ————————
/** 「赋税收入 +5%」→ 哪一种加成、多少 */
export function modSeg(s: string): { k: ModKey; v: number } | null {
  const m = /^(.+?) ([+−])([\d,]+)( 万)?(%?)$/.exec(s.trim());
  if (!m) return null;
  const w = MOD_WORD[m[1]] ?? MOD_WORD[m[1].replace(/^各省|^诸部|^各部|^诸国/, '各郡')];
  if (!w) return null;
  const d = MOD_INFO[w.k] as { pct: boolean; pp?: boolean }, pct = !!(d.pct || d.pp);
  if (pct !== (m[5] === '%')) return null;
  const n = sg(m[2]) * num(m[3]);
  if (pct) return { k: w.k, v: (n / 100) * (w.per ?? 1) };
  return { k: w.k, v: w.k === 'housing' ? n / 10 : n * (w.per ?? 1) };
}

// ———————— 一次性的效果 ————————
const put = (st: GameState, f: FacId, k: ResId, v: number) => { const F = st.facs[f]; F[k] = k === 'legit' ? cap(F.legit + v) : k === 'coin' ? F.coin + v : Math.max(0, F[k] + v); };
const res = (k: ResId, v: number): Act => (st, f) => put(st, f, k, v);
/** 界面上的 1 折合引擎里的多少 */
const RES: Record<string, [ResId, number]> = { 名望: ['prestige', 0.1], 大义: ['legit', 0.1], 学识: ['sci', 0.1], 铁: ['iron', 0.1], 存铁: ['iron', 0.1], 兵源: ['manpower', 0.001], 战马: ['horse', 0.002], 钱: ['coin', 1], 存钱: ['coin', 1], 粮: ['grain', 1], 存粮: ['grain', 1] };
/** 钱以万计、粮以万斛计；兵源、战马写着“万”的是一万 */
const amount = (word: string, n: string, unit = '') => num(n) * RES[word][1] * (unit === '亿' || (unit === '万' && (word === '兵源' || word === '战马' || word === '学识')) ? 10000 : 1);
const mine = (st: GameState, f: FacId) => st.chars.filter((c) => c.status === 'active' && c.fac === f);
const crowd: Record<string, (st: GameState, f: FacId, c: Character) => boolean> = {
  ...Object.fromEntries('全体人物 人物 众人 部下 五部 诸部 各部 诸加 大加 贵族 部众 诸王 诸侯 诸国 元老 总督 诸大人 酋长 祭司'.split(' ').map((k) => [k, () => true])), 宗族人物: (st, f, c) => isKin(st, c, st.facs[f].ruler), 诸将: (_s, _f, c) => c.lead >= 11, 军官: (_s, _f, c) => c.lead >= 11, 文士: (_s, _f, c) => c.wit + c.pol >= c.lead + c.war + 4,
};
const UNIT: Record<string, UnitType> = { 步兵: 'inf', 步卒: 'inf', 水军: 'inf', 舟师: 'inf', 甲士: 'inf', 边军: 'inf', 军团: 'inf', 长矛兵: 'inf', 骑兵: 'cav', 精骑: 'cav', 轻骑: 'cav', 铁骑: 'cav', 战象: 'cav', 驼骑: 'cav', 弓兵: 'arc', 弓骑: 'cav', 弓手: 'arc', 弩手: 'arc', 弩兵: 'arc', 射手: 'arc', 投石手: 'arc' };
const EST_WORD: Record<string, EstId> = { ...Object.fromEntries(EST_IDS.map((g) => [EST[g].name, g])), 宗亲: 'waiqi', 外戚: 'waiqi' };
const EVERY = /^(各郡|各地|各省|各州|诸部|各部|诸国|全境|境内|)$/;
/** 「徐州、下邳」指的是哪些城；写“各郡”的是全部 */
const spot = (w: string): ((c: County) => boolean) => { if (EVERY.test(w)) return () => true; const set = new Set(places(w).map(junOfSite)); return (c) => set.has(c.jun); };
const unknown = (w: string): string | null => { const miss: string[] = []; if (!EVERY.test(w)) places(w, miss); return miss.length ? `不认得：${miss.join('、')}` : null; };
/** 「成都之主」不写死是谁：记作 @城，用的时候再看那座城归哪一家 */
const lordAt = (name: string): FacId | undefined => { const m = /^(.+)之主$/.exec(name), id = m && siteOf(m[1]); return id ? `@${id}` : undefined; };
const now = (st: GameState, t: FacId): FacId => (t[0] === '@' ? county(st, t.slice(1))?.owner ?? 'none' : t);
const facs = (s: string): FacId[] | null => { const L = s.split(/[、和]/).map((x) => lordAt(x) ?? facId(x)); return L.every((x) => x) ? (L as FacId[]) : null; };
/** 这几句话里提到的「某地之主」，眼下各是谁（界面上注明） */
export function lordsIn(st: GameState, f: FacId, texts: string[]): [string, string][] {
  const L = new Set(texts.flatMap((t) => [...t.matchAll(/([^\s，；、：（）与向未和或]{1,7})之主/g)].map((m) => m[0])).filter(lordAt));
  return [...L].map((x) => { const t = now(st, lordAt(x)!); return [x, t === f ? '本方' : st.facs[t]?.alive ? st.facs[t].name : '无主']; });
}
const living = (st: GameState, f: FacId, t: FacId) => t !== f && !!st.facs[t]?.alive;
const forFacs = (s: string, go: (st: GameState, f: FacId, t: FacId) => void, bold = false): Made => { const L = facs(s); return L ? { bold, acts: [(st, f) => { for (const x of L) { const t = now(st, x); if (living(st, f, t)) go(st, f, t); } }] } : `不认得：${s}`; };
const forChars = (s: string, go: Act extends never ? never : (st: GameState, f: FacId, id: string, note: string[]) => void, bold = false): Made => { const L = s.split('、').map(whoIs); return L.every((x) => x) ? { bold, acts: [(st, f, _n, note) => { for (const id of L) go(st, f, id!, note); }] } : `不认得：${s}`; };
const STAT: Record<string, 'lead' | 'war' | 'wit' | 'pol'> = { 统率: 'lead', 武力: 'war', 智略: 'wit', 政务: 'pol' };
const BLD = { 学宫: 'academy', 粮仓: 'granary', 城墙: 'walls', 市场: 'market', 兵营: 'barracks', 官署: 'office' } as const;

type Made = { acts: Act[]; bold?: boolean; pay?: [ResId, number][] } | string;
type Rule = [RegExp, (m: RegExpExecArray) => Made];
const RULES: Rule[] = [
  [/^(名望|大义|学识|铁|兵源|战马|钱|粮) ([+−])([\d,]+)(?: (万|亿)(?:斛)?)?$/, (m) => { const k = RES[m[1]][0], v = sg(m[2]) * amount(m[1], m[3], m[4]); return { acts: [res(k, v)], pay: v < 0 && (k === 'coin' || k === 'grain' || k === 'iron' || k === 'horse' || k === 'manpower') ? [[k, -v]] : undefined }; }],
  [/^厌战 ([+−])(\d+)$/, (m) => ({ acts: [(st, f) => { st.facs[f].exhaustion = Math.max(0, st.facs[f].exhaustion + sg(m[1]) * num(m[2])); }] })],
  [/^(.*?)人口 ([+−])([\d,]+) 万$/, (m) => unknown(m[1]) ?? { acts: [(st, f) => people(st, f, (sg(m[2]) * num(m[3])) / 10, spot(m[1]))] }],
  [/^(.*?)人口 ([+−])(\d+)%$/, (m) => unknown(m[1]) ?? { acts: [(st, f) => { const ok = spot(m[1]); for (const c of countiesOf(st, f)) if (ok(c)) c.pop = Math.max(0.5, c.pop * (1 + (sg(m[2]) * num(m[3])) / 100)); }] }],
  [/^(.+?)忠诚 ([+−])(\d+)$/, (m) => {
    const v = sg(m[2]) * num(m[3]), who = crowd[m[1]];
    if (who) return { acts: [(st, f) => { for (const c of mine(st, f)) if (c.id !== st.facs[f].ruler && who(st, f, c)) c.loyalty = cap(c.loyalty + v); }] };
    return forChars(m[1], (st, f, id) => { const c = char(st, id); if (c && c.fac === f) c.loyalty = cap(c.loyalty + v); });
  }],
  [/^(.*?)民心 ([+−])(\d+)$/, (m) => unknown(m[1]) ?? { acts: [(st, f) => { const ok = spot(m[1]); for (const c of countiesOf(st, f)) if (ok(c)) c.order = cap(c.order + sg(m[2]) * num(m[3])); }] }],
  [/^(主力|全军|)兵力 ([+−])(\d+)%$/, (m) => ({ acts: [(st, f) => hitArmies(st, f, m[1], sg(m[2]) * num(m[3]))] })],
  [/^(?:全军)?士气 ([+−])(\d+)$/, (m) => ({ acts: [(st, f) => { for (const a of armiesOf(st, f)) a.morale = Math.max(5, Math.min(100, a.morale + sg(m[1]) * num(m[2]))); }] })],
  // 别家的得失。算作搅动天下：电脑诸侯做到这一项时略过，别家的兵粮只由仗和史事来减
  [/^(.+?)兵力 ([+−])(\d+)%$/, (m) => forFacs(m[1], (st, _f, t) => hitArmies(st, t, '', sg(m[2]) * num(m[3])), true)],
  [/^(.+?)士气 ([+−])(\d+)$/, (m) => forFacs(m[1], (st, _f, t) => { for (const a of armiesOf(st, t)) a.morale = Math.max(5, Math.min(100, a.morale + sg(m[2]) * num(m[3]))); }, true)],
  [/^(.+?)(名望|大义|兵源|存钱|存粮|战马|铁) ([+−])([\d,]+)(?: (万|亿)(?:斛)?)?(%?)$/, (m) => forFacs(m[1], (st, _f, t) => { const k = RES[m[2]][0]; put(st, t, k, m[6] ? (st.facs[t][k] * sg(m[3]) * num(m[4])) / 100 : sg(m[3]) * amount(m[2], m[4], m[5])); }, true)],
  [/^获得(.+?)([〇一二三四五六七八九十两]+)营$/, (m) => {
    const n = num(m[2]), d = corpsNamed(m[1]);
    if (d) return { acts: [(st, f) => { unlock(st, f, d.id); reinforce(st, f, d.u, n, d.id); }] };
    const u = Object.entries(UNIT).find(([k]) => m[1].endsWith(k))?.[1];
    return u ? { acts: [(st, f) => { reinforce(st, f, u, n); }] } : `不认得的兵：${m[1]}`;
  }],
  // 人
  [/^统治者寿命 ([+−])(\d+) 年$/, (m) => ({ acts: [(st, f) => { const c = char(st, st.facs[f].ruler); if (c) c.dies = Math.max(yearOf(st.turn) + 1, c.dies + sg(m[1]) * num(m[2])); }] })],
  [/^(.+?)寿命 ([+−])(\d+) 年$/, (m) => forChars(m[1], (st, _f, id) => { const c = char(st, id); if (c && c.status !== 'dead') c.dies = Math.max(yearOf(st.turn) + 1, c.dies + sg(m[2]) * num(m[3])); })],
  [/^统治者(统率|武力|智略|政务) ([+−])(\d+)$/, (m) => ({ acts: [(st, f) => { const c = char(st, st.facs[f].ruler); if (c) c[STAT[m[1]]] = Math.max(1, Math.min(20, c[STAT[m[1]]] + sg(m[2]) * num(m[3]))); }] })],
  [/^(.+?)(统率|武力|智略|政务) ([+−])(\d+)$/, (m) => forChars(m[1], (st, _f, id) => { const c = char(st, id); if (c) c[STAT[m[2]]] = Math.max(1, Math.min(20, c[STAT[m[2]]] + sg(m[3]) * num(m[4]))); })],
  [/^(.+?)(战死|病故|病逝|处死|自尽|去世|阵亡|遇害|遇刺身亡|被处死|饮药而卒|被杀)$/, (m) => forChars(m[1], (st, f, id) => {
    const c = char(st, id);
    if (!c || c.status === 'dead') return;
    if (c.status === 'unborn') { c.status = 'dead'; return; }
    if (c.status === 'active' && c.fac !== f && st.facs[c.fac]?.alive && st.facs[c.fac].ruler === id) return; // 别家的主公不由这里定生死
    kill(st, c, m[2].replace(/^被/, ''), true);
  }, true)],
  [/^(.+?)率部自立$/, (m) => forChars(m[1], (st, f, id, note) => splitOff(st, f, id, 6, note), true)],
  [/^(.+?)离去$/, (m) => forChars(m[1], (st, f, id, note) => { const c = char(st, id); if (c?.fac === f && c.status === 'active' && st.facs[f].ruler !== id) { leave(st, c, st.facs[f].capital); note.push(`${c.name}去职。`); } }, true)],
  [/^(.+?)即位$/, (m) => forChars(m[1], (st, f, id, note) => takeThrone(st, f, id, note), true)],
  [/^立(.+?)为(?:太子|嗣|继承人|世子)$/, (m) => forChars(m[1], (st, f, id, note) => setHeir(st, f, id, note))],
  [/^(士族|豪强|将门|宗亲|外戚|道门)好感 ([+−])(\d+)$/, (m) => ({ acts: [(st, f) => { const F = st.facs[f], E = F.estates?.[EST_WORD[m[1]]]; if (E) { E.app = Math.max(-100, Math.min(100, E.app + sg(m[2]) * num(m[3]))); dropMods(F); } }] })],
  // 邦交
  [/^(?:与?(.+?)关系|(.+?)好感) ([+−])(\d+)$/, (m) => {
    const who = m[1] ?? m[2], v = sg(m[3]) * num(m[4]);
    if (/^(各国|诸国|邻国|各方|诸侯|各方势力)$/.test(who)) return { acts: [(st, f) => allRels(st, f, v)] };
    return forFacs(who, (st, f, t) => { const r = rel(st, f, t); r.opinion = Math.max(-100, Math.min(100, r.opinion + v)); });
  }],
  [/^(.+?)与(.+?)开战$/, (m) => { const a = facs(m[1]), b = facs(m[2]); return a && b ? { bold: true, acts: [(st) => { for (const x of a) for (const y of b) makeWar(st, now(st, x), now(st, y)); }] } : `不认得：${m[0]}`; }],
  /** 官军：朝廷和奉它号令的各家；电脑的事不替玩家罢兵 */
  [/^与官军停战(?: (\d+) 年)?$/, (m) => ({ bold: true, acts: [(st, f) => { for (const F of Object.values(st.facs)) if (F.alive && F.id !== f && !(F.id === st.player && f !== st.player) && (F.court || (F.overlord && st.facs[F.overlord]?.court))) endWar(st, f, F.id, (m[1] ? num(m[1]) : 2) * 4); }] })],
  [/^与(.+?)停战(?: (\d+) 年)?$/, (m) => forFacs(m[1], (st, f, t) => endWar(st, f, t, (m[2] ? num(m[2]) : 2) * 4), true)],
  [/^与(.+?)开战$/, (m) => forFacs(m[1], (st, f, t) => makeWar(st, f, t), true)],
  [/^与(.+?)结盟$/, (m) => forFacs(m[1], (st, f, t) => { endWar(st, f, t, 8); const r = rel(st, f, t); r.ally = true; r.opinion = Math.max(r.opinion, 50); }, true)],
  [/^(.+?)(?:成为附庸|成为朝贡国|称臣纳贡|称臣)$/, (m) => forFacs(m[1], (st, f, t) => { if (st.facs[f].overlord) return; endWar(st, f, t, 8); st.facs[t].overlord = undefined; makeVassal(st, f, t); }, true)],
  [/^向(.+?)称臣$/, (m) => forFacs(m[1], (st, f, t) => { if (st.facs[f].overlord || st.facs[t].overlord) return; endWar(st, f, t, 8); makeVassal(st, t, f); }, true)],
  [/^脱离宗主自立$/, () => ({ bold: true, acts: [(st, f) => { if (st.facs[f].overlord) breakFree(st, f); }] })],
  [/^与(.+?)(?:建立外交关系|通使)$/, (m) => forFacs(m[1], (st, f, t) => contact(st, f, t, undefined, 20))],
  [/^与(.+?)互市$/, (m) => forFacs(m[1], (st, f, t) => { const r = rel(st, f, t); r.envoy ??= st.turn; if (r.mart === undefined) { r.opinion = Math.max(r.opinion, 30); openMart(st, f, t); r.mart ??= st.turn; } })],
  [/^宣战不再需要开战理由$/, () => ({ acts: [(st, f) => { st.flags[`casus_${f}`] = '征伐自专'; }] })],
  // 地
  [/^(.+?)割让(.+)$/, (m) => { const t = facId(m[1]), bad = unknown(m[2]); return t && !bad ? { bold: true, acts: [(st, f) => cede(st, t, f, places(m[2]))] } : bad ?? `不认得：${m[1]}`; }],
  [/^(.+?)归附$/, (m) => unknown(m[1]) ?? { bold: true, acts: [(st, f) => { for (const id of places(m[1])) { const o = county(st, id).owner; if (o === 'none' || st.facs[o]?.overlord === f) transfer(st, id, f); } }] }],
  [/^(.+?)脱离治下$/, (m) => unknown(m[1]) ?? { bold: true, acts: [(st, f) => drop(st, f, places(m[1]))] }],
  [/^境内([〇一二三四五六七八九十两]+)处发生叛乱$/, (m) => ({ bold: true, acts: [(st, f, _n, note) => riot(st, f, num(m[1]), note)] })],
  [/^(.+?)发生叛乱$/, (m) => unknown(m[1]) ?? { bold: true, acts: [(st, f, _n, note) => riot(st, f, Math.min(4, places(m[1]).length), note, spot(m[1]))] }],
  [/^(?:迁都|定都|治所迁至)(.+)$/, (m) => { const id = places(m[1])[0]; return id ? { bold: true, acts: [(st, f) => moveCapital(st, f, id)] } : `不认得：${m[1]}`; }],
  [/^国号(?:改|定)?为「(.+?)」$/, (m) => ({ bold: true, acts: [(st, f) => setState(st, f, m[1])] })],
  [/^国家位阶升(?:为|至)「(公国|王国|帝国)」$/, (m) => ({ bold: true, acts: [(st, f) => setRank(st, f, RANK_WORD[m[1]])] })],
  [/^增建(学宫|粮仓|城墙|市场|兵营|官署)([〇一二三四五六七八九十两]+)处$/, (m) => ({ acts: [(st, f) => build(st, f, BLD[m[1] as '学宫'], num(m[2]))] })],
  [/^(?:建成|修缮)奇观「(.+?)」$/, (m) => { const W = WONDERS.find((w) => w.name === m[1]); return W ? { bold: true, acts: [(st, f, _n, note) => wonder(st, f, W.id, note)] } : `没有这处奇观：${m[1]}`; }],
  [/^学成方略「(.+?)」$/, (m) => { const T = TECHS.find((t) => t.name === m[1]); return T ? { acts: [(st, f) => teach(st, f, T.id)] } : `没有这项方略：${m[1]}`; }],
];

/** 一句里的几样，用「，」隔开；认不出的返回缘由 */
interface Deed { acts: Act[]; late?: Late[]; pay?: [ResId, number][]; bold?: boolean; bad?: string }
type Ctx = { meters: Meter[] };
function segments(text: string, ctx: Ctx): Deed {
  const out: Deed = { acts: [] };
  for (const seg of text.split('，')) {
    const s = seg.trim(), mt = /^(.+?)(?:支持度)? ([+−])(\d+)$/.exec(s), M = mt && ctx.meters.find((x) => x.name === mt[1]);
    if (M) { const by = sg(mt[2]) * num(mt[3]); out.acts.push((st, f) => { const T = st.facs[f].tree; if (T) T.m[M.id] = cap((T.m[M.id] ?? M.start) + by); }); continue; }
    let hit: Made | null = null;
    for (const [re, make] of RULES) { const m = re.exec(s); if (m) { hit = make(m); if (typeof hit !== 'string') break; } }
    if (!hit) return { acts: [], bad: `没有这种写法：${s}` };
    if (typeof hit === 'string') return { acts: [], bad: hit };
    out.acts.push(...hit.acts); out.bold ||= hit.bold; if (hit.pay) (out.pay ??= []).push(...hit.pay);
  }
  return out;
}
const chance = (tenth: number, yes: Act[], no: Act[] = []): Act => (st, f, n, note) => { for (const a of lucky(st, tenth) ? yes : no) a(st, f, n, note); };
/** 一条一次性的效果。「两年后……」是往后的事；「有五成可能……」「胜算六成：成功则……，失败则……」要看运气 */
export function deed(text: string, ctx: Ctx): Deed {
  let m = /^([〇一二三四五六七八九十两\d]+) ?(年|个月)后，?(.+)$/.exec(text);
  if (m) { const x = deed(m[3], ctx); return { acts: [], late: [{ months: num(m[1]) * (m[2] === '年' ? 12 : 1), text: m[3].replace(/^有.成可能，?/, ''), acts: x.acts }], bold: x.bold, bad: x.bad }; }
  m = /^有([一二三四五六七八九])成可能，?(.+)$/.exec(text);
  if (m) { const x = deed(m[2], ctx); return { ...x, acts: [chance(num(m[1]), x.acts)] }; }
  m = /^胜算([一二三四五六七八九])成：成功则(.+)，失败则(.+)$/.exec(text);
  if (m) { const a = segments(m[2], ctx), b = segments(m[3], ctx); return { acts: [chance(num(m[1]), a.acts, b.acts)], bold: a.bold || b.bold, bad: a.bad ?? b.bad }; }
  return segments(text, ctx);
}

/** 名目前头有类别的：宣称、解锁、人物、永久、限时 */
export function typed(text: string): Partial<Item> | null {
  let m = /^宣称：(.+)$/.exec(text);
  if (m) {
    const miss: string[] = [], ids = [...new Set(places(m[1], miss).map(junOfSite))];
    return { type: '宣称', text: m[1], acts: [(st, f) => claim(st, f, ids.filter((j) => !holdsJun(st, f, j)))], bad: miss.length ? `不认得的地方：${miss.join('、')}` : undefined };
  }
  m = /^人物：(.+)$/.exec(text);
  if (m) {
    const L = m[1].split('、'), ids: string[] = [], bad: string[] = [];
    let free = 0, away = 0;
    for (const x of L) {
      const t = x.replace(/（.*）$/, ''), q = /^(在野|他方)?(?:名士|贤才|人物|文士|学者|将领)([〇一二三四五六七八九十两]+)[名人位]$/.exec(t), id = whoIs(t);
      if (q) { if (q[1] === '他方') away += num(q[2]); else free += num(q[2]); } else if (id) ids.push(id); else bad.push(t);
    }
    return { type: '人物', text: m[1], acts: [(st, f, _n, note) => { come(st, f, ids, note); wise(st, f, free, note); for (let i = 0; i < away; i++) lure(st, f, note); }], bad: bad.length ? `不认得的人：${bad.join('、')}` : undefined };
  }
  m = /^解锁：兵种「(.+?)」$/.exec(text);
  if (m) { const d = corpsNamed(m[1]); return { type: '解锁', text: text.slice(3), acts: d ? [(st, f) => unlock(st, f, d.id)] : [], bad: d ? undefined : `没有这一支兵：${m[1]}` }; }
  m = /^解锁：方略「(.+?)」$/.exec(text);
  if (m) { const T = TECHS.find((t) => t.name === m![1]); return { type: '解锁', text: text.slice(3), acts: T ? [(st, f) => teach(st, f, T.id)] : [], bad: T ? undefined : `没有这项方略：${m[1]}` }; }
  m = /^解锁：(行动|官职)「(.+?)」$/.exec(text);
  if (m) { const k = `${m[1] === '行动' ? 'deed' : 'post'}_${m[2]}`; return { type: '解锁', text: text.slice(3), opens: m[2], acts: [(st, f) => { st.flags[`${k}_${f}`] = 1; dropMods(st.facs[f]); }] }; }
  m = /^解锁：(.+)$/.exec(text);
  if (m) return { type: '解锁', text: m[1], acts: [], bad: '解锁什么要写代号' };
  m = /^(?:永久|(\d+) 年)「(.+?)」：(.+)$/.exec(text);
  if (m) {
    const mods: Mods = {}, turns = m[1] ? Number(m[1]) * 4 : undefined, acts: Act[] = [];
    let bad: string | undefined;
    for (const s of m[3].split('，')) {
      const x = modSeg(s), z = /^(.+?)招抚成功率 \+(\d+)%$/.exec(s);
      if (x) mods[x.k] = (mods[x.k] ?? 0) + x.v;
      else if (z && turns && z[1].split('、').every((q) => zhous.has(q))) acts.push((st, f) => { for (const q of z[1].split('、')) anfu(st, f, q, turns); });
      else bad = `没有这种修正：${s}`;
    }
    return { type: turns ? '限时' : '永久', name: m[2], text: m[3], mods, turns, acts, bad };
  }
  return null;
}
const holdsJun = (st: GameState, f: FacId, jun: string) => county(st, jun)?.owner === f;

// ———————— 完成条件 ————————
const RANK_WORD: Record<string, number> = { 公国: 1, 王国: 2, 帝国: 3 };
const IMP: Record<string, string[]> = { 农田: ['farm', 'colony'], 军屯: ['colony'], 牧场: ['pasture'], 市镇: ['town'], 矿冶: ['mine'] };
type Test = [RegExp, (m: RegExpExecArray) => Goal | string];
const own = (s: string, make: (ids: string[]) => Goal): Goal | string => { const miss: string[] = [], ids = places(s, miss); return miss.length ? `不认得的地方：${miss.join('、')}` : make(ids); };
const g = (text: string, test: Goal['test'], more: Partial<Goal> = {}): Goal => ({ text, test, ...more });
const withFacs = (s: string, make: (L: FacId[]) => Goal): Goal | string => {
  const L = facs(s.replace(/或/g, '、'));
  if (!L) return `不认得：${s}`;
  const G0 = make(L);
  if (!L.some((x) => x[0] === '@')) return G0;
  const at = (st: GameState) => make(L.map((x) => now(st, x))); // 换了主人就跟着换；说死了的话（fail）不算数，那座城还会有下一个主人
  return { ...G0, test: (st, f) => at(st).test(st, f), prog: G0.prog && ((st, f) => at(st).prog!(st, f)), fail: undefined };
};
const withChars = (s: string, make: (L: string[]) => Goal): Goal | string => { const L = s.split('、').map(whoIs); return L.every((x) => x) ? make(L as string[]) : `不认得：${s}`; };
const gone = (st: GameState, id: string) => { const c = char(st, id); return !c || c.status === 'dead'; };
const TESTS: Test[] = [
  [/^据有(.+?)全境$/, (m) => (m[1].split('、').every((z) => zhous.has(z)) ? (m[1].includes('、') ? G.and(...m[1].split('、').map((z) => G.zhou(z))) : zhouSites(m[1]).length && G.zhou(m[1])) || G.zhou(m[1]) : own(m[1], (ids) => G.own(...ids)))],
  [/^据有 ?([\d]+) 郡$/, (m) => G.seats(num(m[1]))],
  [/^据有 ?([\d]+) 处(?:城邑|之地|城池)$/, (m) => G.sites(num(m[1]))],
  [/^(.+?)(?:([〇一二三四五六七八九十]+)(?:郡|处|城|地))?(?:中)?据有其([〇一二三四五六七八九十两]+)$/, (m) => own(m[1], (ids) => G.ownN(num(m[3]), ...ids))],
  [/^(.+?)据有 ?(\d+) 处$/, (m) => (zhous.has(m[1]) ? G.inZhou(num(m[2]), m[1]) : own(m[1], (ids) => G.ownN(num(m[2]), ...ids)))],
  [/^据有(.+)或(.+)$/, (m) => own(m[1], (a) => { const b = places(m[2]); return G.ownN(1, ...a, ...b); })],
  [/^(?:据有|守住)(.+)$/, (m) => own(m[1], (ids) => G.own(...ids))],
  [/^累计取得 ?([\d〇一二三四五六七八九十两]+) ?场胜利$/, (m) => G.wins(num(m[1]))],
  [/^(.+?)(?:覆灭|灭亡)(?:，?或称臣)?$/, (m) => withFacs(m[1], (L) => (L.length > 1 ? G.and(...L.map((x) => G.gone(x))) : G.gone(L[0])))],
  [/^与(.+?)(?:建立外交关系|通使)$/, (m) => withFacs(m[1], (L) => G.met(1, ...L))],
  [/^与 ?(\d+) 国(?:建立外交关系|通使)$/, (m) => G.metAny(num(m[1]))],
  [/^与 ?(\d+) 家互市$/, (m) => G.tradeN(num(m[1]))],
  [/^与(.+?)互市$/, (m) => withFacs(m[1], (L) => g(m[0], (st, f) => L.some((t) => rel(st, f, t).mart !== undefined)))],
  [/^与(.+?)结盟$/, (m) => withFacs(m[1], (L) => g(m[0], (st, f) => L.some((t) => !!st.facs[t]?.alive && allied(st, f, t)), { fail: (st) => L.every((t) => !st.facs[t]?.alive) }))],
  [/^与(.+?)交战$/, (m) => withFacs(m[1], (L) => g(m[0], (st, f) => L.some((t) => atWar(st, f, t)), { fail: (st) => L.every((t) => !st.facs[t]?.alive) }))],
  [/^未与(.+?)交战$/, (m) => withFacs(m[1], (L) => g(m[0], (st, f) => !L.some((t) => atWar(st, f, t))))],
  [/^与(.+?)关系达到 (\d+)$/, (m) => withFacs(m[1], (L) => g(m[0], (st, f) => L.some((t) => rel(st, f, t).opinion >= num(m[2])), { prog: (st, f) => [Math.round(Math.max(...L.map((t) => rel(st, f, t).opinion))), num(m[2])], fail: (st) => L.every((t) => !st.facs[t]?.alive) }))],
  [/^(.+?)(?:为我方附庸|成为附庸)$/, (m) => withFacs(m[1], (L) => g(m[0], (st, f) => L.some((t) => !!st.facs[t]?.alive && st.facs[t].overlord === f)))],
  [/^(.+?)在麾下$/, (m) => withChars(m[1], (L) => G.has(...L))],
  [/^(.+?)在位$/, (m) => withChars(m[1], (L) => g(m[0], (st, f) => L.includes(st.facs[f].ruler), { fail: (st, f) => !L.includes(st.facs[f].ruler) && L.every((id) => gone(st, id)) }))],
  [/^(.+?)尚在世$/, (m) => withChars(m[1], (L) => g(m[0], (st) => L.every((id) => !gone(st, id)), { fail: (st) => L.some((id) => gone(st, id)) }))],
  [/^(.+?)已去世$/, (m) => withChars(m[1], (L) => g(m[0], (st) => L.every((id) => gone(st, id))))],
  [/^统治者年满 (\d+) 岁$/, (m) => g(m[0], (st, f) => { const c = char(st, st.facs[f].ruler); return !!c && ageOf(st, c) >= num(m[1]); }, { prog: (st, f) => { const c = char(st, st.facs[f].ruler); return [c ? ageOf(st, c) : 0, num(m[1])]; } })],
  [/^(?:奉有天子|献帝在我方境内)$/, () => G.emperor()],
  [/^献帝未为他方控制$/, () => g('献帝未为他方控制', (st, f) => { const e = st.flags.emperor; return !!e && e !== 'gone' && (e === f || !!st.flags.donggui || !st.facs[String(e)]?.alive || !!st.facs[String(e)]?.court); }, { fail: (st) => st.flags.emperor === 'gone' })],
  [/^国家位阶达到「?(公国|王国|帝国)」?$/, (m) => ({ ...G.rank(RANK_WORD[m[1]]), text: m[0] })],
  [/^(?:境内无战事|没有交战)$/, () => ({ ...G.peace(), text: '境内无战事' })],
  [/^未依附他国$/, () => g('未依附他国', (st, f) => !st.facs[f].overlord)],
  [/^(?:各郡|各地|各省|诸部)民心平均达到 (\d+)$/, (m) => G.order(num(m[1]))],
  [/^名望达到 ([\d,]+)$/, (m) => G.fame(num(m[1]) / 10)],
  [/^大义达到 ([\d,]+)$/, (m) => G.just(num(m[1]) / 10)],
  [/^存粮达到 ([\d,]+) 万斛$/, (m) => G.grain(num(m[1]))],
  [/^存钱达到 ([\d,]+) (万|亿)$/, (m) => G.coin(num(m[1]) * (m[2] === '亿' ? 10000 : 1))],
  [/^总兵力达到 ([\d,]+)( 万)? ?人$/, (m) => G.batt((num(m[1]) * (m[2] ? 10000 : 1)) / 1000)],
  [/^麾下人物达到 (\d+) 人$/, (m) => G.people(num(m[1]))],
  [/^附庸达到 (\d+) 个$/, (m) => G.vassals(num(m[1]))],
  [/^盟友达到 (\d+) 个$/, (m) => G.ally(num(m[1]))],
  [/^册封 (\d+) 国$/, (m) => G.fiefs(num(m[1]))],
  [/^建成(学宫|粮仓|城墙) (\d+) 处$/, (m) => G.bld(num(m[2]), BLD[m[1] as '学宫'] as 'academy')],
  [/^拥有(农田|军屯|牧场|市镇|矿冶) (\d+) 处$/, (m) => G.imps(num(m[2]), ...IMP[m[1]])],
  [/^学成方略 (\d+) 项$/, (m) => G.techs(num(m[1]))],
  [/^存铁达到 ([\d,]+)$/, (m) => G.store(num(m[1]) / 10, 'iron')],
  [/^战马达到 ([\d,]+) 匹$/, (m) => G.store(num(m[1]) / 500, 'horse')],
];
export function condOf(text: string, ctx: Ctx): { goal?: Goal; expr?: string; bad?: string } {
  const mt = /^(.+?)(?:支持度)?(不低于|达到|低于|不高于) (\d+)$/.exec(text), M = mt && ctx.meters.find((x) => x.name === mt[1]);
  if (M) return { expr: `${M.id}${{ 不低于: '>=', 达到: '>=', 低于: '<', 不高于: '<=' }[mt[2]]}${mt[3]}` };
  let bad = `没有这种条件：${text}`;
  for (const [re, make] of TESTS) { const m = re.exec(text); if (m) { const x = make(m); if (typeof x !== 'string') return { goal: x }; bad = x; } }
  return { bad };
}
