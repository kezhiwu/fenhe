// 显示单位：游戏内部用抽象点数（1 营、1 粮……），界面上一律换算成汉末的计量，且不出现小数。
// 换算比例见《分合》第三轮调整方案：1 营 = 1000 人，1 粮 = 1 万斛，1 钱 = 1 万钱，1 马 = 500 匹，
// 人口 1 级 = 10 万口；铁、学、工、名望、大义没有对应实物，显示时乘 10 去掉小数。
// 引擎里的结算全部照旧用点数，只有给人看的文字经过这里。

import { EN } from '../../i18n/lang';
import { tr } from '../../i18n/tr';

export type Qty = 'grain' | 'coin' | 'manpower' | 'men' | 'horse' | 'iron' | 'sci' | 'prestige' | 'legit' | 'prod' | 'pop';

const UNIT: Record<Qty, { k: number; u: string; n: string }> = {
  grain: { k: 10000, u: '斛', n: '粮' },
  coin: { k: 10000, u: '钱', n: '钱' },
  manpower: { k: 1000, u: '人', n: '兵源' },
  men: { k: 1000, u: '人', n: '兵' },
  horse: { k: 500, u: '匹', n: '马' },
  iron: { k: 10, u: '', n: '铁' },
  sci: { k: 10, u: '', n: '学' },
  prestige: { k: 10, u: '', n: '名望' },
  legit: { k: 10, u: '', n: '大义' },
  prod: { k: 10, u: '', n: '工' },
  pop: { k: 100000, u: '口', n: '人口' },
};

/** 英文单位：斛 bushels，钱 cash（铜钱的通行英译），人 men，匹 horses，口 souls */
const UNIT_EN: Record<Qty, string> = { grain: 'bushels', coin: 'cash', manpower: 'men', men: 'men', horse: 'horses', iron: '', sci: '', prestige: '', legit: '', prod: '', pop: 'souls' };
const comma = (a: number) => String(a).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
/** 英文读法。界面上的光数字：十万以下照写（逢千加逗号），十万以上记千（2,660k），一亿以上记百万（140M），不出小数。
 *  带单位的句子（full）：一千万以下取到千位（424,000 cash），再大写 12 million */
function bigEn(n: number, full = false): string {
  const neg = n < 0;
  const a = Math.round(Math.abs(n));
  let s: string;
  if (full) {
    if (a < 10000) s = comma(a);
    else if (a < 10000000) s = comma(Math.round(a / 1000) * 1000);
    else s = `${comma(Math.round(a / 1000000))} million`;
  } else if (a < 100000) s = comma(a < 10000 ? a : Math.round(a / 100) * 100);
  else if (a < 100000000) s = `${comma(Math.round(a / 1000))}k`;
  else s = `${comma(Math.round(a / 1000000))}M`;
  return (neg ? '−' : '') + s;
}

/** 整数读法：一万以下照写；一万到百万写“几万几千”；百万以上写“几百万”；一亿以上写“几亿几千万” */
export function big(n: number): string {
  if (EN) return bigEn(n);
  const neg = n < 0;
  let a = Math.round(Math.abs(n));
  let s: string;
  if (a < 10000) s = String(a);
  else if (a < 1000000) {
    let w = Math.floor(a / 10000), r = Math.round((a % 10000) / 1000);
    if (r === 10) { w += 1; r = 0; }
    s = `${w}万${r ? r + '千' : ''}`;
  } else if (a < 100000000) s = `${Math.round(a / 10000)}万`;
  else {
    a = Math.round(a / 10000) * 10000;
    const y = Math.floor(a / 100000000), w = Math.round((a % 100000000) / 10000);
    s = `${y}亿${w ? w + '万' : ''}`;
  }
  return (neg ? '−' : '') + s;
}

/** 某项资源的数量，如 q('grain', 42.4) → “42万4千”；unit 为真时带“斛”“人”等单位 */
export const q = (k: Qty, v: number, unit = false) => (EN ? bigEn(v * UNIT[k].k, unit && !!UNIT_EN[k]) : big(v * UNIT[k].k)) + (unit ? (EN ? (UNIT_EN[k] ? ' ' + UNIT_EN[k] : '') : UNIT[k].u) : '');
/** 带正负号的增减，零写 ±0 */
export function dq(k: Qty, v: number, unit = false): string {
  const s = EN ? bigEn(Math.abs(v) * UNIT[k].k, unit && !!UNIT_EN[k]) : big(Math.abs(v) * UNIT[k].k);
  if (s === '0') return '±0';
  return (v > 0 ? '+' : '−') + s + (unit ? (EN ? (UNIT_EN[k] ? ' ' + UNIT_EN[k] : '') : UNIT[k].u) : '');
}
/** 一季的数折成一月的，只留两位有效数字：每季 2 粮 → 6千7百斛写成 6700 */
function perMonth(k: Qty, v: number): number {
  const a = (v / 3) * UNIT[k].k, m = Math.abs(a);
  const step = m >= 1000 ? 100 : m >= 100 ? 10 : 1;
  return (Math.round(a / step) * step) / UNIT[k].k;
}
/** 每季的点数折成每月的实数（几个钱、几斛粮），地图上分档用 */
export const monthly = (k: Qty, v: number) => perMonth(k, v) * UNIT[k].k;
/** 带正负号的每月增减 */
export const dqm = (k: Qty, v: number, unit = false) => dq(k, perMonth(k, v), unit);
export const qm = (k: Qty, v: number, unit = false) => q(k, perMonth(k, v), unit);
/** 营数折成人数 */
export const men = (ying: number) => big(ying * 1000);
export function sgn(v: number): string {
  const r = Math.round(v);
  return r === 0 ? '±0' : (r > 0 ? '+' : '−') + big(Math.abs(r));
}

/** 概率说成“胜算几成” */
export function odds(p: number): string {
  if (EN) {
    if (p >= 0.995) return 'Certain';
    if (p < 0.05) return 'Odds under 1 in 10';
    return `Odds ${Math.min(9, Math.max(1, Math.round(p * 10)))} in 10`;
  }
  if (p >= 0.995) return '必成';
  if (p < 0.05) return '胜算不足一成';
  const n = Math.min(9, Math.max(1, Math.round(p * 10)));
  return `胜算${'〇一二三四五六七八九十'[n]}成`;
}
/** 只要几成：“七成” */
export const cheng = (p: number) => EN ? `${Math.min(10, Math.max(0, Math.round(p * 10)))} in 10` : `${'〇一二三四五六七八九十'[Math.min(10, Math.max(0, Math.round(p * 10)))]}成`;

// —— 引擎生成的文字（事件效果、日志、提醒）里的点数，在显示时换算 ——
const NAME_K: Record<string, Qty> = { 粮: 'grain', 钱: 'coin', 兵源: 'manpower', 马: 'horse', 铁: 'iron', 学: 'sci', 名望: 'prestige', 大义: 'legit', 人口: 'pop' };
const RE_RES = /(兵源|名望|大义|人口|粮|钱|马|铁|学)(\s*)(达到|不足|攒到|至少|：|:)?(\s*)([+−\-]?)\s*(\d+(?:\.\d+)?)(?![\d.]*\s*(?:%|％|成|倍|级|季|年|岁|处|郡|座|项|条|人|营|位|次|×|万|千))/g;
const RE_YING = /(\d+(?:\.\d+)?)\s*营(骑兵|骑|步卒|步兵|弓兵|弓弩手|弓手|弩手)?(?!垒|寨|造|建|中|门)/g;
const CAV: Record<string, string> = { 骑兵: '骑', 骑: '骑', 步卒: '步卒', 步兵: '步卒', 弓兵: '弓弩手', 弓弩手: '弓弩手', 弓手: '弓弩手', 弩手: '弓弩手' };

// 英文：先整句译（tr），再把译文里的“Grain +15”“2 battalions of cavalry”换算成实数
const EN_K: Record<string, Qty> = { Grain: 'grain', Coin: 'coin', Manpower: 'manpower', Horses: 'horse', Iron: 'iron', Learning: 'sci', Prestige: 'prestige', Legitimacy: 'legit', Population: 'pop', Works: 'prod' };
const RE_RES_EN = /\b(Grain|Coin|Manpower|Horses|Iron|Learning|Prestige|Legitimacy|Population|Works)(\s*)(reaches|below|at least|of|:)?(\s*)([+−\-]?)\s*(\d+(?:\.\d+)?)(?![\d.]*\s*(?:%|in 10|×|x\b|seasons?|years?|counties|commanderies|men|battalions?|bushels|cash|horses|souls))(?!,\d)/g;
const RE_YING_EN = /(\d+(?:\.\d+)?)\s+battalions?(?:\s+of\s+(cavalry|horse|infantry|foot|archers|crossbowmen))?/g;
const KIND_EN: Record<string, string> = { cavalry: 'cavalry', horse: 'cavalry', infantry: 'foot', foot: 'foot', archers: 'archers', crossbowmen: 'archers' };
function txEn(s: string): string {
  return tr(s)
    .replace(RE_YING_EN, (_m, n: string, kind?: string) => `${men(parseFloat(n))} ${kind ? KIND_EN[kind] : 'men'}`)
    .replace(RE_RES_EN, (_m, name: string, sp1: string, qual: string | undefined, sp2: string, sign: string, num: string) => {
      const sg = sign === '-' ? '−' : sign;
      return `${name}${sp1}${qual ?? ''}${sp2}${sg}${q(EN_K[name], parseFloat(num))}`;
    });
}

export function tx(s: string): string {
  if (!s) return s;
  if (EN) return txEn(s);
  return s
    .replace(RE_YING, (_m, n: string, kind?: string) => `${men(parseFloat(n))}${kind ? CAV[kind] : '人'}`)
    .replace(RE_RES, (_m, name: string, sp1: string, qual: string | undefined, sp2: string, sign: string, num: string) => {
      const k = NAME_K[name];
      const v = parseFloat(num);
      const sg = sign === '-' ? '−' : sign;
      return `${name}${sp1}${qual ?? ''}${sp2}${sg}${q(k, v)}`;
    });
}

/** 小数目写汉字：3 → 三，12 → 十二，53 → 五十三，100 以上照写数字 */
export function hz(n: number): string {
  if (EN) return String(Math.round(n));
  const D = '〇一二三四五六七八九';
  const v = Math.round(n);
  if (v < 0 || v >= 100) return String(v);
  if (v < 10) return D[v];
  const t = Math.floor(v / 10), o = v % 10;
  return (t === 1 ? '' : D[t]) + '十' + (o ? D[o] : '');
}

/** 兵种 + 人数：中文“步3000”，英文“Foot 3,000” */
export const troop = (name: string, ying: number) => (EN ? `${tr(name)} ${men(ying)}` : `${name}${men(ying)}`);
/** 几样东西并排：中文空格隔开，英文逗号 */
export const joinSp = (xs: string[]) => xs.join(EN ? ', ' : ' ');

/** 顶栏用的短写法：英文十万以上记千（1,407k），一亿以上记百万（140M），不出小数 */
function shortEn(a: number): string {
  if (a < 100000) return comma(a);
  if (a < 100000000) return `${comma(Math.round(a / 1000))}k`;
  return `${comma(Math.round(a / 1000000))}M`;
}
/** 顶栏中文短写：二十万以上只到万，一亿以上只到千万，十亿以上只到亿 */
function shortZh(a: number): string {
  if (a < 200000) return big(a);
  if (a < 100000000) return `${Math.round(a / 10000)}万`;
  const z = Math.round(a / 10000000), y = Math.floor(z / 10), r = z % 10;
  return y >= 10 || !r ? `${y >= 10 ? Math.round(z / 10) : y}亿` : `${y}亿${r}千万`;
}
export function qs(k: Qty, v: number): string {
  if (!EN) { const a = Math.round(v * UNIT[k].k); return (a < 0 ? '−' : '') + shortZh(Math.abs(a)); }
  const a = Math.round(v * UNIT[k].k);
  return (a < 0 ? '−' : '') + shortEn(Math.abs(a));
}
export function dqs(k: Qty, v: number): string {
  const a = Math.round(Math.abs(v) * UNIT[k].k);
  if (a === 0) return '±0';
  return (v > 0 ? '+' : '−') + (EN ? shortEn(a) : shortZh(a));
}
