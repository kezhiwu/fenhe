// 势力栏里因人而异的那几组事：招降、和部族打交道、和外国通使、寄人篱下。
import { realmOf } from '../../data/realms';
import { strange, TRIBE } from '../../data/tribes';
import type { County, GameState } from '../../engine/core/types';
import { dq, hz, men, odds, q } from '../../engine/core/units';
import { char, countiesOf, county, facName, rel } from '../../engine/core/util';
import { apart, APART, fiefOf, isTribe, MART, martOf, TR } from '../../engine/world/facts';
import { modsText } from '../../engine/world/mods';
import { roadTo } from '../../engine/world/roads';
import { realmy } from '../../engine/world/spheres';
import { summonCost, summonOdds, whySummon } from '../../engine/realm/closing';
import { enfeoff, envoys, fiefTitle, sendTrip, tripAt, tripCost, tripOdds, tripSeasons, tripTo, whyFief, whyTrip } from '../../engine/realm/foreign';
import { hostWill, joinHost, leaveHost, lendable, standUp, usurp, usurpOdds } from '../../engine/realm/guest';
import { borrow, borrowCost, closeMart, incite, inciteOdds, inciteTarget, lendable as lendableTribe, moodOf, openMart, whyBorrow, whyIncite, whyMart } from '../../engine/realm/tribe';
import { whyWoo, wooCost, wooOdds } from '../../engine/realm/woo';
import { Face } from '../kit/Face';
import { Act } from '../kit/common';
import { I } from '../kit/icons';
import { tip } from '../kit/tip';
import { pctRows } from '../kit/words';
import { ActFn } from '../state/live';
import { Fragment } from 'preact';
import { useState } from 'preact/hooks';
import { foreRows } from './Wary';

/** 无主之城、塞外部落：遣使招抚 */
export function WooBox({ st, c, act }: { st: GameState; c: County; act: ActFn }) {
  const me = st.player, F = st.facs[me];
  const on = F.woo === c.id;
  const why = whyWoo(st, me, c.id);
  const k = wooCost(st, me, c);
  const o = wooOdds(st, me, c.id);
  return (
    <div class="woo">
      <span class="info">{c.kind === 'tribe' ? '部众由酋豪统领，不奉号令。' : '此城无主，守卒闭门自保。'}</span>
      <Act brush icon="gift" label={on ? '召回使者' : '遣使招抚'} on={on}
        cost={on ? '使者已出发，季末回报' : <><I n="prestige" s={10} />{q('prestige', k.prestige)} <I n="coin" s={10} />{q('coin', k.coin)} · {odds(o.p)}</>}
        why={on ? null : why} tip={{ g: 'woo', s: odds(o.p), rows: pctRows(o.parts) }}
        onClick={() => act((s) => { s.facs[me].woo = on ? undefined : c.id; })} />
    </div>
  );
}

/** 抚夷：互市、借兵、煽动。部族有自己的脾气，先看亲疏 */
export function TribeBox({ st, f, act }: { st: GameState; f: string; act: ActFn }) {
  const me = st.player, d = TRIBE[f], r = rel(st, me, f), m = MART[d.kind];
  if (isTribe(me)) return null;
  const e = inciteTarget(st, me, f), n = lendableTribe(st, f);
  const gain = [m.coin ? `钱 ${dq('coin', m.coin)}` : '', m.horse ? `马 ${dq('horse', m.horse)}` : '', m.iron ? `铁 ${dq('iron', m.iron)}` : ''].filter(Boolean).join(' · ');
  return (
    <div class="tribe">
      <div class="tribe-h" {...tip('tribe')}><b class={r.opinion >= 20 ? 'good' : r.opinion <= -10 ? 'bad' : ''}>{moodOf(r.opinion)}</b><span class="info">{d.note}</span></div>
      <div class="acts2 wrap">
        {r.mart === undefined
          ? <Act icon="coin" label="开关互市" cost={<><I n="coin" s={10} />{q('coin', TR.mart.coin)}</>} why={whyMart(st, me, f)} tip={{ g: 'mart', s: `所产：${m.good}`, ok: [`每季 ${gain}`] }} onClick={() => act((s) => openMart(s, me, f))} />
          : <Act icon="coin" label="罢市" cost={gain} on tip={{ g: 'mart', s: `所产：${m.good}` }} onClick={() => act((s) => closeMart(s, me, f))} />}
        <Act icon="flag" label="借兵" cost={<><I n="coin" s={10} />{q('coin', TR.borrow.coin)} · {men(n)}</>} why={whyBorrow(st, me, f)} tip={{ g: 'borrow', s: `可借${men(n)}人，为期八季` }} onClick={() => act((s) => borrow(s, me, f))} />
        <Act icon="war" label={e ? `煽其攻${facName(st, e)}` : '煽其犯边'} cost={e ? <><I n="coin" s={10} />{q('coin', TR.incite.coin)} · {odds(inciteOdds(st, me, f))}</> : undefined} why={whyIncite(st, me, f)} tip={{ g: 'incite' }} onClick={() => act((s) => { incite(s, me, f); })} />
      </div>
    </div>
  );
}

/** 外国：遣使、通商、册封、借兵。还没通使的，只能先派人去 */
export function ForeignBox({ st, f, act, onLook }: { st: GameState; f: string; act: ActFn; onLook: (id: string) => void }) {
  const [choose, setChoose] = useState(false);
  const me = st.player, d = TRIBE[f], r = rel(st, me, f), R = realmOf(f), trip = tripTo(st, me, f), foreign = isTribe(me); // 自己就是海外之国
  if (foreign && !realmy(me)) return null;
  const known = r.envoy !== undefined || !apart(st, me, f);
  const road = roadTo(st, me, st.facs[me].capital, st.facs[f].capital), k = tripCost(st, me, f), why = whyTrip(st, me, f), n = tripSeasons(st, me, f);
  // 路上挑三处有名的地方说给人听
  const via = road ? road.path.slice(1, -1).map((id) => county(st, id)).filter((c) => c.kind !== 'xian') : [];
  const show = via.length > 3 ? [via[Math.floor(via.length * 0.35)], via[Math.floor(via.length * 0.65)], via[via.length - 1]] : via;
  const fief = fiefOf(st, f), m = martOf(f);
  const gain = [m.coin ? `钱 ${dq('coin', m.coin)}` : '', m.horse ? `马 ${dq('horse', m.horse)}` : ''].filter(Boolean).join(' · ');
  const boon = strange(me, f) ? [`${R.boon.label}：${modsText(R.boon.mods)}`] : [];
  const send = (id?: string) => { setChoose(false); act((s) => { sendTrip(s, me, f, id); }); };
  return (
    <div class="tribe">
      <div class="tribe-h far" {...tip('foreign')}>
        <b class={!known ? '' : r.opinion >= 20 ? 'good' : r.opinion <= -10 ? 'bad' : ''}>{known ? moodOf(r.opinion) : APART}</b>
        {fief && <span class="fief">{fief === me ? fiefTitle(st, me, f) : `受${facName(st, fief)}册封`}</span>}
        <span class="info">{d?.note ?? '丝国。出产丝绸、漆器与铁，城郭相望，正处于战乱。'}</span>
      </div>
      {show.length > 0 && <div class="info road" {...tip('envoy')}>取道{show.map((c, i) => <Fragment key={c.id}>{i ? '、' : null}<a onClick={() => onLook(c.id)}>{c.name}</a></Fragment>)}{`，往返${hz(n)}季`}{road!.foes.length ? <b class="bad">，途经{[...new Set(road!.foes)].map((o) => facName(st, o)).join('、')}之境</b> : null}</div>}
      {trip ? <div class="info">{tripAt(st, trip).back ? `${char(st, trip.ch)?.name ?? '译长'}已在归途，现至` : `${char(st, trip.ch)?.name ?? '译长'}正往其国，现至`}<a onClick={() => onLook(tripAt(st, trip).id)}>{county(st, tripAt(st, trip).id).name}</a>{`，还有${hz(Math.max(1, trip.until - st.turn))}季`}</div> : null}
      {choose && !trip && (
        <div class="chips envoys">
          {[...envoys(st, me), undefined].map((c) => { const o = tripOdds(st, me, f, c); return <button key={c?.id ?? 'yi'} class="chip btnchip" onClick={() => send(c?.id)} {...tip({ g: 'envoy', h: c?.name ?? '译长', s: c ? `谋${c.wit} 政${c.pol} · ${odds(o.p)}` : odds(o.p), rows: pctRows(o.parts) })}>{c ? <Face st={st} ch={c} s={18} /> : null}{c?.name ?? '译长'}<small>{odds(o.p)}</small></button>; })}
        </div>
      )}
      <div class="acts2 wrap">
        {!trip && <Act brush icon="flag" label={r.envoy === undefined ? '遣使通好' : '再遣使节'} on={choose} cost={<><I n="coin" s={10} />{q('coin', k.coin)} <I n="prestige" s={10} />{q('prestige', k.prestige)}</>} why={why} tip={{ g: 'envoy', s: `往返${n}季` }} onClick={() => setChoose(!choose)} />}
        {known && (r.mart === undefined
          ? <Act icon="coin" label="开关互市" cost={<><I n="coin" s={10} />{q('coin', TR.mart.coin)}</>} why={whyMart(st, me, f)} tip={{ g: 'mart', s: `所产：${m.good}`, ok: [`每季 ${gain}`, ...boon] }} onClick={() => act((s) => openMart(s, me, f))} />
          : <Act icon="coin" label="罢市" cost={gain} on tip={{ g: 'mart', s: `所产：${m.good}`, ok: boon }} onClick={() => act((s) => closeMart(s, me, f))} />)}
        {known && !foreign && fief !== me && <Act brush icon="legit" label="册封" cost={R?.wang ? fiefTitle(st, me, f) : undefined} why={whyFief(st, me, f)} tip={{ g: 'fief' }} onClick={() => act((s) => enfeoff(s, me, f))} />}
        {known && R?.lend && <Act icon="flag" label="借兵" cost={<><I n="coin" s={10} />{q('coin', borrowCost(f))} · {men(lendableTribe(st, f))}</>} why={whyBorrow(st, me, f)} tip={{ g: 'borrow', s: `可借${men(lendableTribe(st, f))}人，为期八季` }} onClick={() => act((s) => borrow(s, me, f))} />}
      </div>
    </div>
  );
}

/** 投奔、辞行、自立、反客为主 */
export function GuestActs({ st, f, act }: { st: GameState; f: string; act: ActFn }) {
  const me = st.player, F = st.facs[me];
  if (F.guest?.host === f) {
    const u = usurpOdds(st, me);
    return <>
      <Act icon="peace" label="辞行" cost="归还城池，率本部兵马离去" tip={{ g: 'guest', h: '辞行' }} onClick={() => act((s) => leaveHost(s, me))} />
      <Act icon="war" label="据城自立" cost={<><I n="legit" s={10} />−{q('legit', 8)}</>} tip={{ g: 'guest', h: '据城自立' }} onClick={() => act((s) => { standUp(s, me); })} />
      <Act icon="swords" label="反客为主" cost={u.why ? undefined : <>{odds(u.p)} <I n="legit" s={10} />−{q('legit', 15)}</>} why={u.why} tip={{ g: 'usurp', rows: pctRows(u.parts), b: u.sites.length ? `可取${u.sites.map((id) => county(st, id).name).join('、')}` : undefined }} onClick={() => act((s) => { usurp(s, me); })} />
    </>;
  }
  if (F.overlord || F.court || countiesOf(st, me).length > 1) return null;
  const w = hostWill(st, f, me);
  const site = lendable(st, f, me);
  return <Act icon="hall" label="投奔" cost={w.ok ? (countiesOf(st, me).length ? '携城归附，承担差事' : site ? `借${site.name}屯驻` : '随军安置') : undefined} why={w.ok ? null : w.why} tip={{ g: 'guest', h: '投奔', ok: w.ok ? [w.why] : undefined }} onClick={() => act((s) => joinHost(s, me, f))} />;
}

/** 势力面板里的招降按钮（两种：寻常遣使，重赂左右） */
export function SummonActs({ st, f, act }: { st: GameState; f: string; act: ActFn }) {
  const me = st.player, F = st.facs[me], s0 = F.summon?.to === f ? F.summon : null;
  return (
    <>
      {([false, true] as const).map((bribe) => {
        const why = whySummon(st, me, f, bribe), o = summonOdds(st, me, f, bribe), on = !!s0 && s0.bribe === bribe;
        if (bribe && whySummon(st, me, f, false) && !on) return null;
        return (
          <Act key={String(bribe)} brush icon="scheme" label={on ? '使者在途' : bribe ? '重赂招降' : '遣使招降'} on={on} why={on ? null : why}
            cost={<><I n="coin" s={10} />{q('coin', summonCost(st, me, f, bribe))}</>}
            tip={{ h: bribe ? '重赂招降' : '遣使招降', s: `${odds(o.p)}，季末判定`, rows: [...o.parts.map((p): [string, string, 'good' | 'bad' | ''] => [p.label, `${p.v > 0 ? '+' : '−'}${Math.abs(Math.round(p.v * 100))}%`, p.v < 0 ? 'bad' : 'good']), ...foreRows(st, f, 'yield')], b: `成功则${facName(st, f)}举国归降，疆域、兵马与人物均归本方。` }}
            onClick={() => act((s) => { const G = s.facs[me]; G.summon = on ? undefined : { to: f, bribe }; })} />
        );
      })}
    </>
  );
}
