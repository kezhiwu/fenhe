// 招抚：无主之城与塞外部落不必都靠刀兵。遣使带着钱帛印绶上路，季末见分晓：
// 名望、大义、宣称、州中人心、陈兵境上都管用；城里守备越厚越不肯低头。各家同守一套规矩。
import { armiesOf } from '../core/armies';
import { HOLD } from '../core/rules';
import type { County, FacId, GameState } from '../core/types';
import { char, claimed, countiesOf, county, log, lucky, rand, size } from '../core/util';
import { anfuOn } from '../world/evkit';
import { garrison } from '../world/field';
import { neighbors } from '../world/map';
import { mod } from '../world/mods';
import { transfer } from './factions';

const WOO = { prestige: 8, coin: 40, coinPerPop: 15, cooldown: 4, order: 45, more: 3 };

/** 近两年招抚成了几处：来得太容易，后来者便抬高价码 */
const recent = (st: GameState, f: FacId) => String(st.flags[`woon_${f}`] ?? '').split(',').filter((t) => t && st.turn - Number(t) < 8).length;
export const wooCost = (st: GameState, f: FacId, c: County) => ({ prestige: WOO.prestige + (c.kind === 'seat' ? 4 : 0) + recent(st, f) * WOO.more, coin: Math.round(WOO.coin + c.pop * WOO.coinPerPop) });

const coolKey = (f: FacId, id: string) => `wooc_${f}_${id}`;
/** 能不能遣使去招抚；能则返回 null */
export function whyWoo(st: GameState, f: FacId, id: string): string | null {
  const c = county(st, id), F = st.facs[f];
  if (!F?.alive || c.owner !== 'none') return '已有其主';
  if (!neighbors(id).some((n) => county(st, n).owner === f)) return '须与本方疆域相接';
  const left = Number(st.flags[coolKey(f, id)] ?? 0) - st.turn;
  if (left > 0) return `前次使者被拒，${left} 季后可再遣`;
  if (F.woo && F.woo !== id) return '本季已向他方遣使';
  const k = wooCost(st, f, c);
  if (F.prestige < k.prestige) return '名望不足';
  if (F.coin < k.coin) return '钱不足';
  return null;
}
/** 招抚的胜算与缘由 */
export function wooOdds(st: GameState, f: FacId, id: string): { p: number; parts: { label: string; v: number }[] } {
  const c = county(st, id), F = st.facs[f];
  const parts: { label: string; v: number }[] = [{ label: '基础', v: 0.25 }];
  const add = (label: string, v: number) => { if (Math.abs(v) >= 0.005) parts.push({ label, v }); };
  add('名望', Math.min(0.25, F.prestige / 400));
  add('大义', Math.max(-0.15, Math.min(0.2, (F.legit - 45) / 150)));
  if (claimed(st, f, c.jun)) add('宣称其地', 0.12);
  if (anfuOn(st, f, c.zhou)) add('州中民望所归', 0.25);
  const near = armiesOf(st, f).filter((a) => neighbors(id).includes(a.loc)).reduce((s, a) => s + size(a), 0);
  add('陈兵境上', Math.min(0.18, near * 0.018));
  const all = st.counties.filter((x) => x.jun === c.jun && x.id !== id);
  if (all.length && all.some((x) => x.owner === f)) add('同郡已附', 0.1);
  const pol = Math.max(0, char(st, F.steward)?.pol ?? 0, (char(st, F.ruler)?.pol ?? 0) - 2);
  add('善于安民', Math.min(0.1, Math.max(0, (pol - 10) * 0.012)));
  add('城中守备', -Math.min(0.3, garrison(st, c) * 0.03));
  if (c.kind === 'tribe') add('化外之民', -0.08);
  add('方略理念', mod(st, F, 'opinion') / 200);
  const p = Math.max(0.05, Math.min(0.92, parts.reduce((s, x) => s + x.v, 0)));
  return { p, parts };
}

/** 季末：使者到了，成与不成 */
export function wooTick(st: GameState, f: FacId) {
  const F = st.facs[f];
  const id = F?.woo;
  if (!F) return;
  F.woo = undefined;
  if (!id || !F.alive || whyWoo(st, f, id)) return;
  const c = county(st, id), k = wooCost(st, f, c);
  F.prestige -= k.prestige; F.coin -= k.coin;
  if (lucky(st, wooOdds(st, f, id).p)) {
    transfer(st, id, f);
    c.order = WOO.order; c.core = 'none'; c.tame = HOLD.meek; // 自愿来附，编户省一半工夫；编完即是故土
    if (c.kind === 'tribe') st.flags[`az_${id}`] = st.turn; // 自愿来附的，不必再议安置
    st.flags[`woon_${f}`] = [...String(st.flags[`woon_${f}`] ?? '').split(',').filter((t) => t && st.turn - Number(t) < 8), st.turn].join(',');
    log(st, `${c.name}士民开城归附${F.name}`);
  } else {
    st.flags[coolKey(f, id)] = st.turn + WOO.cooldown;
    if (f === st.player) log(st, `招抚${c.name}未成，城中拒绝来使`);
  }
}

/** 电脑：名望有余就去招抚近处最有把握的一处 */
export function aiWoo(st: GameState, f: FacId) {
  const F = st.facs[f];
  if (F.court || F.rebel || F.prestige < 25 || F.coin < 150 || rand(st) > (F.minor ? 0.12 : 0.35)) return;
  let best: { id: string; v: number } | null = null;
  const seen = new Set<string>();
  for (const m of countiesOf(st, f)) for (const n of neighbors(m.id)) {
    if (seen.has(n)) continue;
    seen.add(n);
    if (county(st, n).owner !== 'none' || whyWoo(st, f, n)) continue;
    const { p } = wooOdds(st, f, n);
    if (p < 0.4) continue;
    const c = county(st, n);
    const v = p * (2 + c.pop * 0.5 + (c.kind === 'seat' ? 2 : 0) + (claimed(st, f, c.jun) ? 1 : 0));
    if (!best || v > best.v) best = { id: n, v };
  }
  if (best) F.woo = best.id;
}
