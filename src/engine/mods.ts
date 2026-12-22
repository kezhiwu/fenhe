// 统一增益：方略、理念、理念组、组合、任务奖励（限时或永久）都折算成同一套加成，各处结算只查这里
import { COMBOS, IDEA_GROUP, IDEA_GROUPS, TECH } from './content';
import { EST, EST_IDS, POL_RAMP, POLICY, TIER_NAME, tierOf } from './estdata';
import { GOOD_IDS, GOODS, WONDER, type GoodId } from './tradedata';
import type { Faction, GameState } from './types';
import { q, type Qty } from './units';
import { EN } from '../i18n/lang';
import { tr } from '../i18n/tr';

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
  loot: { n: '每克一郡得粮钱', pct: false },
  exhaustion: { n: '厌战增长', pct: true, bad: true },
  prestige: { n: '名望/季', pct: false },
  legit: { n: '大义/季', pct: false },
  loyalty: { n: '人物忠诚', pct: false },
  charCost: { n: '征辟花费', pct: true, bad: true },
  opinion: { n: '外交好感', pct: false },
  scheme: { n: '计策胜算', pct: false, pp: true },
  vision: { n: '斥候视野', pct: false },
  idea: { n: '理念花费', pct: true, bad: true },
  tech: { n: '方略花费', pct: true, bad: true },
  route: { n: '商路数', pct: false },
  routeC: { n: '商路收益', pct: true },
  store: { n: '仓储上限', pct: true },
} as const satisfies Record<string, { n: string; pct: boolean; bad?: boolean; pp?: boolean }>;
export type ModKey = keyof typeof MOD_INFO;
export type Mods = Partial<Record<ModKey, number>>;
export interface Buff { id: string; label: string; mods: Mods; until?: number }
export interface ModSrc { label: string; kind: 'tech' | 'idea' | 'group' | 'combo' | 'buff' | 'estate' | 'policy' | 'goods' | 'wonder'; mods: Mods }

/** 非百分比的加成按哪种单位显示（见 units.ts）；没列的按整数 */
const MOD_Q: Partial<Record<ModKey, Qty>> = { farmF: 'grain', colonyF: 'grain', riverF: 'grain', tradeC: 'coin', townC: 'coin', loot: 'coin', iron: 'iron', horse: 'horse', prestige: 'prestige', legit: 'legit', housing: 'pop' };
/** 一条加成的文字，如“粮 +5%”“士气恢复/季 +3”，不出现小数 */
export function modText(k: ModKey, v: number): string {
  const d = MOD_INFO[k] as { n: string; pct: boolean; pp?: boolean };
  const sign = v > 0 ? '+' : '−';
  const n = EN ? tr(d.n) : d.n;
  if (d.pct || d.pp || k === 'flank') return `${n} ${sign}${Math.abs(Math.round(v * 100))}%`;
  const u = MOD_Q[k];
  return `${n} ${sign}${u ? q(u, Math.abs(v)) : Math.max(1, Math.round(Math.abs(v)))}`;
}
export const modsText = (m: Mods) => (Object.entries(m) as [ModKey, number][]).map(([k, v]) => modText(k, v)).join(EN ? ', ' : '，');
/** 这条加成对玩家是好是坏 */
export const modGood = (k: ModKey, v: number) => ((MOD_INFO[k] as { bad?: boolean }).bad ? v < 0 : v > 0);

/** 理念组是否学满 */
export const groupDone = (F: Faction, g: string) => (F.ideas?.[g] ?? 0) >= (IDEA_GROUP[g]?.ideas.length ?? 99);
function staticSources(F: Faction): ModSrc[] {
  const out: ModSrc[] = [];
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
  for (const c of st.counties) {
    if (c.owner !== F.id) continue;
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
  return [...staticSources(F), ...buffSources(st, F), ...estateSources(st, F), ...landSources(st, F)];
}


const cache = new WeakMap<Faction, { key: string; m: Mods }>();
const keyOf = (st: GameState, F: Faction) => `${st.turn}|${F.techs.length}|${Object.values(F.ideas ?? {}).reduce((s, n) => s + n, 0)}|${(F.groups ?? []).join(',')}|${(F.buffs ?? []).length}`;
/** 集团好感、影响力或政令变了：丢掉这一家的加成缓存 */
export const dropMods = (F: Faction) => { cache.delete(F); };
/** 一家的全部加成之和 */
export function modsOf(st: GameState, F: Faction | undefined): Mods {
  if (!F) return {};
  const key = keyOf(st, F);
  const hit = cache.get(F);
  if (hit && hit.key === key) return hit.m;
  const m: Mods = {};
  for (const s of modSources(st, F)) for (const [k, v] of Object.entries(s.mods) as [ModKey, number][]) m[k] = (m[k] ?? 0) + v;
  cache.set(F, { key, m });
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
}
export const hasBuff = (st: GameState, F: Faction | undefined, id: string) => !!F?.buffs?.some((b) => b.id === id && (b.until === undefined || b.until > st.turn));
export function expireBuffs(st: GameState, F: Faction) {
  if (F.buffs?.length) F.buffs = F.buffs.filter((b) => b.until === undefined || b.until > st.turn);
}
