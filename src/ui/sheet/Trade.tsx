// 工商页：物产行情、商路、奇观
import { RULES } from '../../engine/core/rules';
import { GOOD_IDS, GOODS, type WonderDef, WONDERS } from '../../engine/core/tradedata';
import type { GameState } from '../../engine/core/types';
import { dq, hz, q } from '../../engine/core/units';
import { county, facName } from '../../engine/core/util';
import { modsText } from '../../engine/world/mods';
import { enqueue } from '../../engine/econ/build';
import { closeRoute, goodCounties, goodsOf, MAX_HOPS, openRoute, priceOf, routeCandidates, routeRaided, routeSlots, routesOf, routeValue, siteOf, tradeLedger, whyOpen, whyWonder, wonderAt } from '../../engine/econ/trade';
import { Seal } from '../kit/common';
import { I } from '../kit/icons';
import { tip } from '../kit/tip';
import { ActFn } from '../state/live';

export function TradeSheet({ st, act, onCounty }: { st: GameState; act: ActFn; onCounty: (id: string) => void }) {
  const me = st.player;
    const held = goodsOf(st, me);
  const lines = tradeLedger(st, me);
  const rs = routesOf(st, me);
  const slots = routeSlots(st, me);
  const cands = routeCandidates(st, me, 6);
  const markets = st.counties.filter((c) => c.owner === me).reduce((a, c) => a + (c.blds.market ?? 0), 0);
  const Go = ({ id }: { id: string }) => { const c = county(st, id); return <a class="tr-c" onClick={() => onCounty(id)}><Seal st={st} f={c.owner} s={10} />{c.name}</a>; };
  return (
    <div>
      <div class="cur">
        <I n="trade" s={16} /><span style={{ flex: '1 1 300px' }}>工商岁入</span>
        <span class="tr-sum">{lines.length ? lines.map((l) => <span key={l.label}>{l.label} <b>{dq('coin', l.v)}</b></span>) : <span class="muted">尚无工商收入</span>}<small>钱/季</small></span>
      </div>

      <div class="sub-h" {...tip({ h: '物产行情', b: '价格随供需变动：产地越集中、需求越多，价格越高。', g: 'goods' })}>物产行情</div>
      <div class="goods">
        {GOOD_IDS.map((g) => {
          const d = GOODS[g];
          const all = goodCounties(st).filter((c) => c.good === g);
          const mine = all.filter((c) => c.owner === me);
          const p = priceOf(st, g);
          return (
            <div key={g} class={'gd' + (held.has(g) ? ' on' : '')} data-good={g} style={{ borderColor: d.color }}>
              <div class="good-h" {...tip({ h: d.name, b: d.note, g: 'goods' })}><I n={d.icon} s={16} c={d.color} /><b>{d.name}</b><span class="good-p" {...tip({ h: '行情', s: `现价 ${p}，常价 ${d.base}` })}><I n="coin" s={10} />{p}<small class={p > d.base ? 'up' : p < d.base ? 'down' : ''}>{p > d.base ? '▲' : p < d.base ? '▼' : ''}</small></span></div>
              <div class="good-r">产地{hz(all.length)}处 · 本方 <b>{mine.length}</b></div>
              <div class={'good-fx' + (held.has(g) ? ' on' : ' muted')}>{modsText(d.mods)}</div>
              <div class="good-src">{mine.slice(0, 4).map((c) => <a key={c.id} onClick={() => onCounty(c.id)}>{c.name}</a>)}{mine.length > 4 && <small>等</small>}{!mine.length && <small class="muted">{d.note}</small>}</div>
            </div>
          );
        })}
      </div>

      <div class="sub-h" {...tip({ g: 'route', s: `市坊共 ${markets} 级，最远 ${hz(MAX_HOPS)}程` })}>商路 <b>{rs.length}/{slots}</b></div>
      <div class="routes">
        {rs.map((r, i) => {
          const v = routeValue(st, me, r.from, r.to);
          const raided = routeRaided(st, me, r);
          return (
            <div key={r.from + r.to} class={'route on' + (raided ? ' raided' : '')}>
              <Go id={r.from} /><span class="tr-arrow">→</span><Go id={r.to} />
              <span class="tr-meta">{hz(v.hops)}程{v.foreign ? ` · ${facName(st, county(st, r.to).owner)}` : ' · 境内'}</span>
              <span class="tr-ex">{v.exports.map((g) => <I key={g} n={GOODS[g].icon} s={12} c={GOODS[g].color} t={`运去${GOODS[g].name}`} />)}</span>
              <span class={'tr-v' + (raided ? ' bad' : '')}>{raided ? '敌军压境，本季不通' : <><I n="coin" s={10} />{dq('coin', v.v)}</>}</span>
              <button class="mini ghost" onClick={() => act((s) => closeRoute(s, me, i))} {...tip({ h: '撤去商路' })}><I n="close" s={10} /></button>
            </div>
          );
        })}
        {!rs.length && <div class="muted">尚无商路。</div>}
        {cands.length > 0 && <div class="tr-cand-h">可开商路</div>}
        {cands.map((x) => {
          const why = whyOpen(st, me, x.from, x.to);
          return (
            <div key={x.from + x.to} class="route">
              <Go id={x.from} /><span class="tr-arrow">→</span><Go id={x.to} />
              <span class="tr-meta">{hz(x.val.hops)}程{x.val.foreign ? ` · ${facName(st, county(st, x.to).owner)}，彼得 ${q('coin', x.val.partner)}` : ' · 境内'}</span>
              <span class="tr-ex">{x.val.exports.map((g) => <I key={g} n={GOODS[g].icon} s={12} c={GOODS[g].color} t={`运去${GOODS[g].name}`} />)}</span>
              <span class="tr-v"><I n="coin" s={10} />{dq('coin', x.val.v)}</span>
              <button class="mini" data-sfx="coin" disabled={!!why} onClick={() => act((s) => { openRoute(s, me, x.from, x.to); })} {...tip({ h: '开通商路', why: why ? [why] : undefined, g: 'route' })}><I n="trade" s={11} />开通</button>
            </div>
          );
        })}
        {!cands.length && <div class="muted">{markets ? '当前无可开设的商路。' : '须先修建市坊。'}</div>}
      </div>

      <div class="sub-h" {...tip('wonder')}>奇观与古迹</div>
      <div class="wonders">
        {WONDERS.map((W) => <WonderCard key={W.id} st={st} W={W} act={act} onCounty={onCounty} />)}
      </div>
    </div>
  );
}

function WonderCard({ st, W, act, onCounty }: { st: GameState; W: WonderDef; act: ActFn; onCounty: (id: string) => void }) {
  const me = st.player;
  const at = W.ancient ? county(st, W.site) : wonderAt(st, W.id);
  const lv = at?.wonders?.[W.id] ?? 0;
  const building = st.counties.filter((c) => c.queue.some((q) => q.target.kind === 'wonder' && q.target.w === W.id));
  const site = W.site === '@capital' ? undefined : county(st, W.site);
  const mySite = siteOf(st, me, W);
  const myC = mySite ? county(st, mySite) : undefined;
  const why = myC && myC.owner === me ? whyWonder(st, myC, W) : null;
  const canHere = myC && myC.owner === me && (lv < W.lv.length || W.site === '@capital') && !(lv > 0 && !W.ancient);
  const state = W.ancient ? (lv > 1 ? '已修缮' : '古迹') : lv > 0 ? '已建成' : building.length ? '营造中' : '未建';
  const effLv = Math.max(1, Math.min(W.lv.length, W.ancient ? lv + (lv < W.lv.length ? 1 : 0) : 1));
  return (
    <div class={'wonder' + (lv > 0 && at?.owner === me ? ' mine' : '') + (lv > 0 && !W.ancient ? ' built' : '')} data-wonder={W.id}>
      <div class="w-h" {...tip({ h: W.name, b: W.note, g: 'wonder' })}><I n="wonder" s={15} /><b>{W.name}</b><span class={'w-s' + (state === '营造中' ? ' warn' : lv > 0 && !W.ancient ? ' bad' : '')}>{state}</span></div>
      <div class="w-site">{site ? <a onClick={() => onCounty(site.id)}><Seal st={st} f={site.owner} s={10} />{site.name}</a> : <span>称帝者的治所</span>}{W.year ? <small> · {W.year} 年后</small> : null}{lv > 0 && at && !W.ancient && W.site === '@capital' ? <small> · 在{at.name}</small> : null}</div>
      <div class="w-fx">{W.ancient && lv <= 1 ? <>现有：{modsText(W.lv[0])}<br />修缮后：{modsText(W.lv[1])}</> : modsText(W.lv[effLv - 1])}</div>
      <div class="w-note muted">{W.note}</div>
      {building.map((c) => { const q = c.queue.find((x) => x.target.kind === 'wonder' && x.target.w === W.id)!; return <div key={c.id} class="w-prog"><Seal st={st} f={c.owner} s={10} />{facName(st, c.owner)} <span class="est-sh"><i style={{ width: `${Math.round((q.done / q.cost) * 100)}%`, background: '#7A5230' }} /></span>{Math.round((q.done / q.cost) * 100)}%</div>; })}
      {canHere && (W.ancient ? lv < W.lv.length : lv === 0) && (
        <button class="mini w-go" data-sfx="build" disabled={!!why || myC!.queue.length >= RULES.queueMax} onClick={() => act((s) => { enqueue(s, county(s, myC!.id), { kind: 'wonder', w: W.id }); })} {...tip({ h: W.ancient ? '修缮' : '营造', s: `工 ${q('prod', W.cost)}，开工先付 ${q('coin', W.coin, true)}`, why: why ? [why] : myC!.queue.length >= RULES.queueMax ? ['此城营建已排满'] : undefined, g: 'wonder' })}>
          <I n="prod" s={10} />{q('prod', W.cost)} <I n="coin" s={10} />{q('coin', W.coin)} {W.ancient ? '修缮' : '营造'}
        </button>
      )}
    </div>
  );
}
