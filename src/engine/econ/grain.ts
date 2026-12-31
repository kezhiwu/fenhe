// 粮的去处：赈济、募民、粜籴。
import { RULES as R } from '../core/rules';
import type { County, FacId, GameState } from '../core/types';
import { tally } from '../world/annals';
import { whyNoWorks } from '../world/hold';
import { housingOf } from './yields';

export function canRelief(st: GameState, c: County): string | null {
  const f = st.facs[c.owner];
  if (!f) return '无主';
  if (c.relief === st.turn) return '本季已赈济';
  if (f.grain < R.reliefGrain) return '粮不足';
  if (c.order >= 95) return '民心已满';
  return null;
}
export function relief(st: GameState, c: County) {
  if (canRelief(st, c)) return;
  st.facs[c.owner].grain -= R.reliefGrain;
  if (c.owner === st.player) tally(st, 'relief', 0.25);
  c.order = Math.min(100, c.order + R.reliefOrder);
  c.relief = st.turn;
}
export function canSettle(st: GameState, c: County): string | null {
  const f = st.facs[c.owner];
  if (!f) return '无主';
  const no = whyNoWorks(st, c);
  if (no) return no;
  if (c.settled !== undefined && st.turn - c.settled < R.settleCooldown) return `${R.settleCooldown - (st.turn - c.settled)} 季后可再次募民`;
  if (c.pop >= housingOf(st, c)) return '人口已达上限（修建粮仓可提高）';
  if (f.grain < R.settleGrain) return '粮不足';
  if (f.coin < R.settleCoin) return '钱不足';
  return null;
}
export function bringSettlers(st: GameState, c: County) {
  if (canSettle(st, c)) return;
  const f = st.facs[c.owner];
  f.grain -= R.settleGrain; f.coin -= R.settleCoin;
  c.pop += 1; c.settled = st.turn;
}
export function trade(st: GameState, fid: FacId, how: 'sell' | 'buy'): boolean {
  const f = st.facs[fid];
  if (how === 'sell') { if (f.grain < R.sellGrain) return false; f.grain -= R.sellGrain; f.coin += R.sellCoin; }
  else { if (f.coin < R.buyCoin) return false; f.coin -= R.buyCoin; f.grain += R.sellGrain; }
  return true;
}
