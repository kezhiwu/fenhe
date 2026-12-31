// 统一增益：方略、理念、理念组、组合、任务奖励（限时或永久）都折算成同一套加成，各处结算只查这里
import { TRAITS } from '../../data/abroad/traits';
import { EN } from '../../i18n/lang';
import { tr } from '../../i18n/tr';
import { COMBOS, IDEA_GROUP, IDEA_GROUPS, TECH } from '../core/content';
import { EST, EST_IDS, POL_RAMP, POLICY, TIER_NAME, tierOf } from '../core/estdata';
import { levelMods, levelOf } from '../core/level';
import { dropMods, modCache } from '../core/memo';
import { LIEGE, RIVAL } from '../core/rules';
import { GOOD_IDS, type GoodId, GOODS, WONDER } from '../core/tradedata';
import type { Faction, GameState } from '../core/types';
import { q, type Qty } from '../core/units';
import { countiesOf } from '../core/util';
import { officeSources } from './office';

/** 每种加成：名字、是不是百分比、正数是好是坏（-1 表示越低越好，如花费） */
export const MOD_INFO = {
  grain: { n: '粮', pct: true },
  coin: { n: '钱', pct: true },
  sci: { n: '学', pct: true },
  man: { n: '兵源', pct: true },
  build: { n: '建设速度', pct: true },
  housing: { n: '各郡人口上限', pct: false },
  growth: { n: '人口增长', pct: true },
  order: { n: '民心', pct: false },
  notCore: { n: '非故地民心', pct: false },
  farmF: { n: '农田每级粮', pct: false },
  colonyF: { n: '军屯每级粮', pct: false },
  riverF: { n: '河谷地块粮', pct: false },
  tradeC: { n: '矿冶渔盐钱', pct: false },
  townC: { n: '市镇每级钱', pct: false },
  tribe: { n: '部族产出', pct: true },
  iron: { n: '铁/季', pct: false },
  horse: { n: '马/季', pct: false },
  abroad: { n: '境外转运粮耗', pct: true, bad: true },
  tribute: { n: '附庸贡赋', pct: true },
  att: { n: '进攻战力', pct: true },
  def: { n: '防守战力', pct: true },
  inf: { n: '步兵战力', pct: true },
  cav: { n: '骑兵战力', pct: true },
  arc: { n: '弓兵战力', pct: true },
  siege: { n: '围城进度', pct: true },
  wallPierce: { n: '削弱敌方城墙', pct: true },
  flank: { n: '包抄加成', pct: false },
  river: { n: '渡河作战', pct: true },
  moraleRegen: { n: '士气恢复/季', pct: false },
  fresh: { n: '新兵士气', pct: false },
  recruit: { n: '征兵花钱', pct: true, bad: true },
  upkeep: { n: '军饷', pct: true, bad: true },
  forceLimit: { n: '兵额', pct: true },
  garrison: { n: '城中守备', pct: true },
  loot: { n: '每攻取一郡所得钱粮', pct: false },
  exhaustion: { n: '厌战增长', pct: true, bad: true },
  prestige: { n: '名望/季', pct: false },
  legit: { n: '大义/季', pct: false },
  loyalty: { n: '人物忠诚', pct: false },
  charCost: { n: '征辟花费', pct: true, bad: true },
  opinion: { n: '外交好感', pct: false },
  wary: { n: '他方戒心', pct: true, bad: true },
  scheme: { n: '计策胜算', pct: false, pp: true },
  vision: { n: '斥候视野', pct: false },
  idea: { n: '理念花费', pct: true, bad: true },
  tech: { n: '方略花费', pct: true, bad: true },
  route: { n: '商路数', pct: false },
  routeC: { n: '商路收益', pct: true },
  store: { n: '仓储上限', pct: true },
  // 任务树给的，管得更细的几样
  townP: { n: '市镇收入', pct: true },
  waterP: { n: '水利产量', pct: true },
  colonyP: { n: '军屯产量', pct: true },
  mineP: { n: '矿冶收入', pct: true },
  ironP: { n: '铁产量', pct: true },
  horseP: { n: '战马产量', pct: true },
  edict: { n: '政令费用', pct: true, bad: true },
  unrest: { n: '叛乱概率', pct: true, bad: true },
  speed: { n: '行军速度', pct: true },
  hill: { n: '山地战力', pct: true },
  kin: { n: '宗族人物忠诚', pct: false },
  foil: { n: '敌方计策成功率', pct: true, bad: true },
  calam: { n: '灾年损失', pct: true, bad: true },
  plague: { n: '疫病损失', pct: true, bad: true },
  turmoil: { n: '继承动荡', pct: true, bad: true },
  talent: { n: '每年来投人物', pct: false },
} as const satisfies Record<string, { n: string; pct: boolean; bad?: boolean; pp?: boolean }>;
export type ModKey = keyof typeof MOD_INFO;
export type Mods = Partial<Record<ModKey, number>>;
export interface Buff { id: string; label: string; mods: Mods; until?: number }
export interface ModSrc { label: string; kind: 'nation' | 'tech' | 'idea' | 'group' | 'combo' | 'buff' | 'vigor' | 'estate' | 'policy' | 'goods' | 'wonder' | 'office' | 'level'; mods: Mods }

/** 任务树里的叫法 → 哪一种加成。per：写着的 1 折合引擎里的几（百分比一律折成小数，不在此列） */
export const MOD_WORD: Record<string, { k: ModKey; per?: number }> = {
  各郡民心: { k: 'order' }, 各地民心: { k: 'order' }, 新附郡县民心: { k: 'notCore' }, 新附之地民心: { k: 'notCore' },
  赋税收入: { k: 'coin' }, 粮食产量: { k: 'grain' }, 学识产出: { k: 'sci' }, 兵源: { k: 'man' }, 建造速度: { k: 'build' }, 人口增长: { k: 'growth' },
  各郡人口上限: { k: 'housing' }, 市镇收入: { k: 'townP' }, 水利产量: { k: 'waterP' }, 军屯产量: { k: 'colonyP' }, 矿冶收入: { k: 'mineP' }, 铁产量: { k: 'ironP' }, 战马产量: { k: 'horseP' },
  部族产出: { k: 'tribe' }, 境外补给消耗: { k: 'abroad' }, 附庸贡赋: { k: 'tribute' }, 仓储上限: { k: 'store' },
  进攻战力: { k: 'att' }, 防守战力: { k: 'def' }, 步兵战力: { k: 'inf' }, 骑兵战力: { k: 'cav' }, 弓兵战力: { k: 'arc' }, 水战战力: { k: 'river' }, 山地战力: { k: 'hill' },
  攻城速度: { k: 'siege' }, 敌方城防: { k: 'wallPierce', per: -1 }, 士气恢复: { k: 'moraleRegen' }, 新兵士气: { k: 'fresh' }, 行军速度: { k: 'speed' },
  募兵费用: { k: 'recruit' }, 军费: { k: 'upkeep' }, 兵额上限: { k: 'forceLimit' }, 守备兵力: { k: 'garrison' }, 厌战增长: { k: 'exhaustion' }, 攻克郡城所得钱粮: { k: 'loot' },
  每季名望: { k: 'prestige', per: 0.1 }, 每季大义: { k: 'legit', per: 0.1 }, 每季铁: { k: 'iron', per: 0.1 }, 每季战马: { k: 'horse', per: 0.002 },
  人物忠诚: { k: 'loyalty' }, 宗族人物忠诚: { k: 'kin' }, 征辟费用: { k: 'charCost' }, 外交好感: { k: 'opinion' }, 他方戒心: { k: 'wary' }, 计策成功率: { k: 'scheme' }, 敌方计策成功率: { k: 'foil' },
  斥候视野: { k: 'vision' }, 理念费用: { k: 'idea' }, 方略费用: { k: 'tech' }, 商路数量: { k: 'route' }, 商路收益: { k: 'routeC' },
  政令费用: { k: 'edict' }, 叛乱概率: { k: 'unrest' }, 灾年损失: { k: 'calam' }, 疫病损失: { k: 'plague' }, 继承动荡: { k: 'turmoil' }, 每年来投人物: { k: 'talent' },
};

/** 反过来：一条加成用任务树的措辞怎么写；没有固定叫法的照旧 */
export function modWord(k: ModKey, v: number): string {
  const hit = Object.entries(MOD_WORD).find(([, w]) => w.k === k), d = MOD_INFO[k] as { pct: boolean; pp?: boolean };
  if (!hit) return modText(k, v);
  const pct = d.pct || d.pp, n = pct ? Math.round((v / (hit[1].per ?? 1)) * 100) : Math.round((k === 'housing' ? v * 10 : v) / (hit[1].per ?? 1));
  return `${hit[0]} ${n > 0 ? '+' : '−'}${Math.abs(n)}${k === 'housing' || k === 'loot' ? ' 万' : ''}${pct ? '%' : ''}`;
}

/** 非百分比的加成按哪种单位显示（见 units.ts）；没列的按整数 */
const MOD_Q: Partial<Record<ModKey, Qty>> = { farmF: 'grain', colonyF: 'grain', riverF: 'grain', tradeC: 'coin', townC: 'coin', loot: 'coin', iron: 'iron', horse: 'horse', prestige: 'prestige', legit: 'legit', housing: 'pop' };
/** 一条加成的文字，如“粮 +5%”“士气恢复/季 +3”，不出现小数 */
function modText(k: ModKey, v: number): string {
  const d = MOD_INFO[k] as { n: string; pct: boolean; pp?: boolean };
  const sign = v > 0 ? '+' : '−';
  const n = EN ? tr(d.n) : d.n;
  if (d.pct || d.pp || k === 'flank') return `${n} ${sign}${Math.abs(Math.round(v * 100))}%`;
  const u = MOD_Q[k];
  return `${n} ${sign}${u ? q(u, Math.abs(v)) : Math.max(1, Math.round(Math.abs(v)))}`;
}
export const modsText = (m: Mods) => (Object.entries(m) as [ModKey, number][]).map(([k, v]) => modText(k, v)).join(EN ? ', ' : '，');

/** 理念组是否学满 */
export const groupDone = (F: Faction, g: string) => (F.ideas?.[g] ?? 0) >= (IDEA_GROUP[g]?.ideas.length ?? 99);
function staticSources(F: Faction): ModSrc[] {
  const out: ModSrc[] = [];
  const N = TRAITS[F.id];
  if (N) out.push({ label: `国本「${N.name}」`, kind: 'nation', mods: N.mods });
  for (const id of F.techs) { const t = TECH[id]; if (t?.mods) out.push({ label: `方略「${t.name}」`, kind: 'tech', mods: t.mods }); }
  for (const g of IDEA_GROUPS) {
    const n = F.ideas?.[g.id] ?? 0;
    for (let i = 0; i < n && i < g.ideas.length; i++) out.push({ label: `理念「${g.ideas[i].name}」`, kind: 'idea', mods: g.ideas[i].mods });
    if (n >= g.ideas.length) out.push({ label: `${g.name}理念学成`, kind: 'group', mods: g.done });
  }
  for (const c of COMBOS) if (groupDone(F, c.a) && groupDone(F, c.b)) out.push({ label: `组合「${c.name}」`, kind: 'combo', mods: c.mods });
  return out;
}
function buffSources(st: GameState, F: Faction): ModSrc[] {
  return (F.buffs ?? []).filter((b) => b.until === undefined || b.until > st.turn).map((b) => ({ label: b.label, kind: 'buff' as const, mods: b.mods }));
}
const scaled = (m: Mods, k: number): Mods => Object.fromEntries((Object.entries(m) as [ModKey, number][]).map(([a, v]) => [a, v * k]));
/** 声势折成的好处：按成数缩放，过了五十另有几样 */
export const vigorMods = (v: number): Mods => ({ ...scaled(RIVAL.full, v / 100), ...(v >= RIVAL.high ? RIVAL.more : {}) });
const vigorSources = (F: Faction): ModSrc[] => ((F.vigor ?? 0) >= 1 ? [{ label: `声势 ${Math.round(F.vigor!)}`, kind: 'vigor', mods: vigorMods(F.vigor!) }] : []);
const shieldSources = (F: Faction): ModSrc[] => (F.bond?.tax === 'shield' && F.bond.of === F.overlord ? [{ label: '藩屏', kind: 'policy', mods: LIEGE.shield }] : []);
/** 集团的拥戴加成、不满减益（按影响力缩放），以及现行政令（推行期间按进度生效） */
function estateSources(st: GameState, F: Faction): ModSrc[] {
  const out: ModSrc[] = [];
  if (F.estates) for (const g of EST_IDS) {
    const E = F.estates[g];
    if (!E) continue;
    const t = tierOf(E.app);
    if (t === 'calm') continue;
    const k = Math.max(0.4, Math.min(2, E.sh * 5)) * (t === 'rebel' ? 1.5 : 1);
    out.push({ label: `${EST[g].name}${TIER_NAME[t]}`, kind: 'estate', mods: scaled(t === 'loyal' ? EST[g].boon : EST[g].bane, k) });
  }
  if (F.policies) for (const P of Object.values(F.policies)) {
    const d = P && POLICY[P.id];
    if (!d || !Object.keys(d.mods).length) continue;
    const r = Math.max(0, Math.min(1, (st.turn - P.at) / POL_RAMP));
    if (r > 0) out.push({ label: `政令「${d.name}」${r < 1 ? `（推行 ${Math.round(r * 100)}%）` : ''}`, kind: 'policy', mods: scaled(d.mods, r) });
  }
  return out;
}
/** 境内的特产（有一处产地就有）和奇观古迹 */
function landSources(st: GameState, F: Faction): ModSrc[] {
  const out: ModSrc[] = [];
  const held = new Set<GoodId>();
  for (const c of countiesOf(st, F.id)) {
    if (c.good) held.add(c.good);
    if (c.wonders) for (const [w, lv] of Object.entries(c.wonders)) {
      const W = WONDER[w];
      if (!W || lv <= 0) continue;
      out.push({ label: W.ancient ? `古迹「${W.name}」${lv > 1 ? '（已修缮）' : ''}` : `奇观「${W.name}」`, kind: 'wonder', mods: W.lv[Math.min(lv, W.lv.length) - 1] });
    }
  }
  for (const g of GOOD_IDS) if (held.has(g)) out.push({ label: `物产「${GOODS[g].name}」`, kind: 'goods', mods: GOODS[g].mods });
  return out;
}
export function modSources(st: GameState, F: Faction): ModSrc[] {
  const lv = levelMods(st, F.id);
  return [...(lv ? [{ label: `难度「${levelOf(st).name}」`, kind: 'level' as const, mods: lv }] : []), ...staticSources(F), ...officeSources(st, F), ...buffSources(st, F), ...vigorSources(F), ...shieldSources(F), ...estateSources(st, F), ...landSources(st, F)];
}


/** 季、方略数、理念数、增益数有一样变了，就要重算 */
const keyOf = (st: GameState, F: Faction) => { let n = 0; for (const g in F.ideas ?? {}) n += F.ideas[g]; return (((st.turn * 64 + F.techs.length) * 128 + n) * 16 + (F.groups?.length ?? 0)) * 512 + (F.buffs?.length ?? 0); };
/** 一家的全部加成之和 */
const NONE: Mods = {};
export function modsOf(st: GameState, F: Faction | undefined): Mods {
  if (!F) return NONE;
  const key = keyOf(st, F);
  const hit = modCache.get(F);
  if (hit && hit.key === key) return hit.m;
  const m: Mods = {};
  for (const s of modSources(st, F)) for (const [k, v] of Object.entries(s.mods) as [ModKey, number][]) m[k] = (m[k] ?? 0) + v;
  modCache.set(F, { key, m });
  return m;
}
/** 取一项加成 */
export const mod = (st: GameState, F: Faction | undefined, k: ModKey) => modsOf(st, F)[k] ?? 0;
/** 某项加成的来源明细（长按看明细用） */
export function modParts(st: GameState, F: Faction | undefined, k: ModKey): { label: string; v: number }[] {
  if (!F) return [];
  return modSources(st, F).filter((s) => s.mods[k]).map((s) => ({ label: s.label, v: s.mods[k]! }));
}

/** 给一家加一个增益；turns 不填是永久 */
export function addBuff(st: GameState, F: Faction, id: string, label: string, mods: Mods, turns?: number) {
  F.buffs ??= [];
  F.buffs = F.buffs.filter((b) => b.id !== id);
  F.buffs.push({ id, label, mods, until: turns ? st.turn + turns : undefined });
  dropMods(F); // 换掉同名的增益，个数没变，也要重算
}
export function expireBuffs(st: GameState, F: Faction) {
  if (F.buffs?.length) F.buffs = F.buffs.filter((b) => b.until === undefined || b.until > st.turn);
}
