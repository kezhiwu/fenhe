// 内忧与分封：国中积了多少内忧、从哪几样来，可以划出哪一方去。
import type { FacId, GameState } from '../../engine/core/types';
import { q, sgn } from '../../engine/core/units';
import { char, county } from '../../engine/core/util';
import { fiefCost, fiefs, grant, whyGrant } from '../../engine/realm/house';
import { ease, heldBy, own, STRAIN, strainOf } from '../../engine/realm/strain';
import { Bar } from '../kit/common';
import { I } from '../kit/icons';
import { tip, type TipData } from '../kit/tip';
import type { ActFn } from '../state/live';

/** 逐项列出内忧的来历，和它正往哪边走 */
export function strainTip(st: GameState, f: FacId): TipData {
  const now = Math.round(st.facs[f].strain ?? 0), { goal, parts } = strainOf(st, f), to = Math.round(goal);
  return { h: '内忧', s: to === now ? String(now) : to > now ? `${now}，渐升至 ${to}` : `${now}，渐降至 ${to}`, g: 'strain', rows: parts.map((p) => [p.label, sgn(p.v), p.v > 0 ? 'bad' : 'good']) };
}

/** 决议页的一张：内忧几何，分封何处 */
export function StrainCard({ st, act }: { st: GameState; act: ActFn }) {
  const me = st.player, F = st.facs[me], v = F.strain ?? 0;
  if (!own(st, me)) return null;
  const { goal, parts } = strainOf(st, me), why = whyGrant(st, me), L = fiefs(st, me, 4), cost = fiefCost(st, me);
  const say = v < 20 ? '各地安定，政令通行。' : v < STRAIN.heed - 5 ? '边远郡县渐有离心，尚无大患。' : v < 65 ? '边远郡县可能截留赋税。' : '外镇将领可能据地自立。';
  return (
    <div class="dcard" data-dc="strain">
      <b {...tip(strainTip(st, me))}><I n="order" s={14} />内忧<span class="n">{Math.round(v)}</span></b>
      <Bar v={v} max={100} tone={v >= 65 ? '#A8322A' : v >= 45 ? '#C98A2B' : '#6F7A4A'} w={150} />
      <span>{say}{Math.round(goal) === Math.round(v) ? '' : goal > v ? `内忧正上升至 ${Math.round(goal)}。` : `内忧正下降至 ${Math.round(goal)}。`}</span>
      {parts.length > 0 && <span class="muted">{parts.map((p) => `${p.label} ${sgn(p.v)}`).join('，')}</span>}
      <span {...tip('feng')}>直辖天下 {Math.round(heldBy(st, me) * 100)}%。分封一方，可减少直辖之地。</span>
      {L.length ? <div class="chips">{L.map((p) => { const c = char(st, p.who)!, s = county(st, p.seat); return (
        <button key={p.who + p.seat} class="chip btnchip" data-fief={p.who} disabled={!!why} onClick={() => act((x) => { if (grant(x, me, p)) ease(x, me, -8); })}
          {...tip({ h: `封${c.name}于${s.name}`, s: `钱 −${q('coin', cost)}`, b: `${p.sites.map((x) => county(st, x).name).join('、')}，共 ${p.sites.length} 城，立为[[vassal|附庸]]。每季缴纳赋税，并随本方出战。`, ok: [p.kin ? '宗亲受封，大义 +3' : '将领受封，大义 +1'], why: why ? [why] : undefined, g: 'feng' })}><I n="flag" s={11} />{`封${c.name}于${s.name}`}<small>{p.sites.length} 城</small></button>
      ); })}</div> : <span class="muted">{why ?? '暂无可受封之人或可分之地'}</span>}
    </div>
  );
}
