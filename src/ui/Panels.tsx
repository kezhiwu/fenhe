// 右侧详情面板：郡（文明 6 式的七块地）、军团、势力。任何郡、任何势力都能看，本方的才能操作。
import { CorpsLine } from './Corps';
import { SummonActs } from './Late';
import { Fragment } from 'preact';
import { useState } from 'preact/hooks';
import { BLDS, IMPS, TERRAIN, UNITS } from '../engine/content';
import { buildOptions, canRelief, canSettle, CENTER_BY_KIND, countyOut, dequeue, enqueue, housingOf, impMax, orderTarget, qName, relief, rush, rushCost, settle, tileYield, type BuildOpt } from '../engine/econ';
import { gainOf, headway, idleCities, queueDays, rankBuilds, tendCities, WANT, type Want } from '../engine/tend';
import { nextTier, tierOf, TIERS } from '../engine/tier';
import { CityScene, CityStage, type Mark } from './scene/CityScene';
import { goodIncome, priceOf, WONDER_HELP } from '../engine/trade';
import { GOODS, WONDER } from '../engine/tradedata';
import { modsText } from '../engine/mods';
import { COURT, kinAcceptance, marryHouses } from '../engine/court';
import { allyAcceptance, breakAlliance, callToArms, canDeclare, casusBelli, declareWar, gift, makeAlliance, peaceAcceptance, peaceWill } from '../engine/diplo';
import { neighbors } from '../engine/map';
import { PEACE, RULES } from '../engine/rules';
import { campaignCost, launch, whyCampaign } from '../engine/grand';
import type { Army, BldId, BuildTarget, County, Faction, GameState, PeaceTerm } from '../engine/types';
import { ageOf, allied, armiesAt, armiesOf, atWar, char, countiesOf, county, enemiesOf, facName, govOf, canLead, junSites, rel, scoreOf, size, wholeJun } from '../engine/util';
import { annex, annexReqs, breakFree, makeVassal, vassalAcceptance } from '../engine/life';
import { attackEstimate, defenseEstimate, mergeArmies, siteDef, splitArmy } from '../engine/war';
import { armyVisible, friendly, roughBatt, visibleSet } from '../engine/fog';
import { fill, planFill, UNIT_ORDER } from '../engine/muster';
import { demandAt, supplyMap } from '../engine/supply';
import { applyTerms, demandTerms, hasTerm, TERM_NAME, termCost, termsAcceptance, termsFrom, termText } from '../engine/peace';
import { HALT, route, setDest, toStorm } from '../engine/march';
import { daysLeft, legDays, pathDays, turning } from '../engine/clock';

export const KIND_NAME: Record<County['kind'], string> = { seat: '郡治', xian: '县城', pass: '关隘', fort: '营垒', tribe: '部落' };
/** 外国的城邑不叫部族 */
export const kindName = (c: County) => (FAR_SITE.has(c.id) ? '国邑' : KIND_NAME[c.kind]);
import { hostWill, joinHost, leaveHost, lendable, standUp, usurp, usurpOdds } from '../engine/guest';
import { whyWoo, wooCost, wooOdds } from '../engine/woo';
import { borrow, closeMart, incite, inciteOdds, inciteTarget, lendable as lendableTribe, borrowCost, moodOf, openMart, sendHome, whyBorrow, whyIncite, whyMart } from '../engine/tribe';
import { isFar, strange, TRIBE } from '../data/tribes';
import { TRAITS } from '../data/abroad/traits';
import { realmy } from '../engine/spheres';
import { realmOf } from '../data/realms';
import { enfeoff, envoys, fiefTitle, sendTrip, tripAt, tripCost, tripOdds, tripSeasons, tripTo, whyFief, whyTrip } from '../engine/foreign';
import { roadTo } from '../engine/roads';
import { FAR_SITE } from '../data/sites';
import { CityHead } from './City';
import { capitalOf, regionArt } from './cityart';
import { Act, Bar, Pips, RelBar, Seal, signed, Y } from './common';
import { dq, dqm, hz, joinSp, men, odds, q, qm, sgn, troop, tx, type Qty } from '../engine/units';
import { tip } from './tip';
import { Face } from './Face';
import { I, RES_COLOR, YIELD_ICON } from './icons';
import { SEMI } from '../i18n/lang';
import { apart, APART, borders, power, rankTitle, isTribe, MART, martOf, TR, fiefOf } from '../engine/facts';
import { setGeneral, setGovernor } from '../engine/posts';
import { heirCandidates } from '../engine/family';
import { canEnter, garrison, recruitLimit, atGate, nextStorm, onRoad } from '../engine/field';

export type ActFn = (fn: (s: GameState) => void) => void;
const BLD_ICON: Record<BldId, string> = { walls: 'walls', barracks: 'barracks', market: 'market', granary: 'granary', academy: 'academy', office: 'office' };
const YQ: Record<string, Qty> = { F: 'grain', P: 'prod', C: 'coin', S: 'sci', iron: 'iron', horse: 'horse', man: 'manpower' };
const YG: Record<string, string> = { F: 'grain', P: 'prod', C: 'coin', S: 'sci', iron: 'iron', horse: 'horse', man: 'manpower' };
function YieldList({ y, sign }: { y: Record<string, number>; sign?: boolean }) {
  return <span class="ylist">{['F', 'P', 'C', 'S', 'iron', 'horse', 'man'].map((k) => [k, sign ? dqm(YQ[k], y[k] ?? 0) : qm(YQ[k], y[k] ?? 0)] as const).filter(([, v]) => v !== '±0' && v !== '0').map(([k, v]) => <Y key={k} n={YIELD_ICON[k]} v={v} c={RES_COLOR[k]} t={YG[k]} />)}</span>;
}
/** 倍率写成百分比：1.25 → +25% */
const pctUp = (v: number) => { const p = Math.round((v - 1) * 100); return p === 0 ? '±0' : (p > 0 ? '+' : '−') + Math.abs(p) + '%'; };

function optNote(t: BuildTarget, lvl: number) {
  if (t.kind === 'bld') return BLDS[t.b].note;
  if (t.kind === 'wonder') { const W = WONDER[t.w]; return `${W.note}。${W.ancient ? '修缮后' : '建成后'}：${modsText(W.lv[lvl - 1])}。开工须付 ${q('coin', W.coin, true)}，营造期间各郡民夫协助（其余郡县工力的 ${Math.round(WONDER_HELP * 100)}%）。见[[wonder|奇观]]。`; }
  return IMPS[t.imp].note;
}

/** 百分比加成的明细行 */
const pctRows = (parts: { label: string; v: number }[]) => parts.map((x) => [x.label, (x.v >= 0 ? '+' : '−') + Math.abs(Math.round(x.v * 100)) + '%', x.v < 0 ? 'bad' : 'good'] as [string, string, 'good' | 'bad']);
/** 无主之城、塞外部落：遣使招抚 */
function WooBox({ st, c, act }: { st: GameState; c: County; act: ActFn }) {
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
function TribeBox({ st, f, act }: { st: GameState; f: string; act: ActFn }) {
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
function ForeignBox({ st, f, act, onLook }: { st: GameState; f: string; act: ActFn; onLook: (id: string) => void }) {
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
function GuestActs({ st, f, act }: { st: GameState; f: string; act: ActFn }) {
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
export function CountyPanel({ st, id, act, onFac, onArmy, onCounty, onJun, onClose, onMuster }: { onJun: () => void; st: GameState; id: string; act: ActFn; onFac: (f: string) => void; onArmy: (id: string) => void; onCounty: (id: string) => void; onClose: () => void; onMuster: (at: string) => void }) {
  const c = county(st, id);
  const me = st.player;
  const mine = c.owner === me;
  const o = countyOut(st, c);
  const ranked = mine ? rankBuilds(st, c, c.tend) : [];
  const tileOf = (t: BuildTarget) => (t.kind === 'imp' ? t.tile : 0);
  const [tile, setTile] = useState<number>(() => (mine && !c.queue.length && ranked[0] ? tileOf(ranked[0].t) : 0));
  const [big, setBig] = useState(false), [inn, setIn] = useState<number | null>(null);
  const ot = orderTarget(st, c);
  const isSeat = c.kind === 'seat' || c.kind === 'tribe';
  const gov = govOf(st, c);
  const vis = visibleSet(st, me);
  const here = armiesAt(st, c.id).filter((a) => armyVisible(st, me, a, vis));
  const fogged = !vis.has(c.id);
  const jun = junSites(st, c.jun);
  const whole = wholeJun(st, c);
  const sdef = siteDef(c);
  const F = st.facs[me];
  const yNet = { F: o.surplus, P: o.P, C: o.C, S: o.S, iron: o.iron, horse: o.horse, man: o.man };
  const wonders = Object.entries(c.wonders ?? {}).filter(([w, lv]) => lv > 0 && WONDER[w]);
  const freeChars = st.chars.filter((x) => x.fac === me && x.status === 'active' && (canLead(st, x.id) || x.id === c.governor) && x.id !== F.ruler).sort((a, b) => b.pol - a.pol);
  // 图上的小圆：哪块在修、哪块能修、哪块最该修
  const marks: Record<number, Mark> = {};
  if (mine) {
    if (c.queue.length < RULES.queueMax) for (const r of ranked) marks[tileOf(r.t)] ??= { k: 'can' };
    if (!c.queue.length && ranked[0]) marks[tileOf(ranked[0].t)] = { k: 'best' };
    c.queue.forEach((x, i) => { marks[tileOf(x.target)] = { k: 'busy', p: i ? 0 : headway(st, c) }; });
  }
  const sm = supplyMap(st, me).get(c.id), raided = c.raided && c.raided > st.turn;
  const need = RULES.growthBase + RULES.growthPerPop * c.pop, room = housingOf(st, c);
  const perM = o.surplus > 0 ? (o.surplus * (1 - RULES.grainTax)) / 3 : 0, popM = c.pop >= room ? Infinity : perM > 0 ? Math.max(1, Math.ceil((need - c.growth) / perM)) : Infinity;
  const tier = TIERS[tierOf(c)], nx = nextTier(c);
  return (
    <div class="side cty">
      <CityHead st={st} c={c}>
        <button class="seal-btn" onClick={() => c.owner !== 'none' && onFac(c.owner)} {...tip({ h: facName(st, c.owner), b: '点击查看该势力。' })}><Seal st={st} f={c.owner} s={22} /></button>
        <div class="side-t"><b>{c.name}<small class="tier" {...tip({ h: tier.name, s: tier.out ? `产出 +${Math.round(tier.out * 100)}%，民心 +${tier.order}` : '', b: nx ? `再${nx.dev ? `开垦营建${hz(nx.dev)}级` : ''}${nx.dev && nx.pop ? '、' : ''}${nx.pop ? `添${q('pop', nx.pop, true)}` : ''}，便是${nx.name}。` : '已达最高等第。', g: 'tier' })}>{tier.name}</small></b><span>{kindName(c)}{c.kind === 'tribe' ? ` · ${c.zhou}` : c.kind === 'seat' ? ` · ${c.zhou} · 治${c.seat}` : ` · 属${junTitle(c)} · ${c.zhou}`}{st.facs[c.owner]?.capital === c.id ? ' · 治所' : ''}{c.core !== c.owner && c.core !== 'none' ? ` · 原属${facName(st, c.core)}` : ''}</span></div>
        <button class="x" onClick={onClose} aria-label="关闭"><I n="close" /></button>
      </CityHead>
      <div class="side-b">
        <div class="statrow county-s">
          <Y n="pop" v={`${q('pop', c.pop)}/${q('pop', room)}`} t={{ h: '人口', s: `${q('pop', c.pop, true)}，上限 ${q('pop', room, true)}`, rows: [['添丁', c.pop >= room ? '已达上限，修建粮仓可提高' : o.surplus <= 0 ? '余粮不足，人口停止增长' : `约${hz(popM)}个月后增加${q('pop', 1, true)}`, o.surplus <= 0 ? 'bad' : 'good']], g: 'pop' }} />
          <span class="y" {...tip({ h: '民心', s: `${Math.round(c.order)}，趋向 ${Math.round(ot.v)}`, rows: ot.parts.map((p) => [p.label, sgn(p.v), p.v < 0 ? 'bad' : 'good']), g: 'order' })}><I n="order" s={12} />{Math.round(c.order)}<Bar v={c.order} w={24} /></span>
          <Y n="shield" v={men(garrison(st, c))} t={{ h: '守备', s: `${men(garrison(st, c))}人`, rows: sdef > 1 ? [['地势', `+${Math.round((sdef - 1) * 100)}%`, 'good']] : undefined, g: 'garrison' }} />
          {c.siege && c.siege.p > 0 && <span class="y bad" {...tip({ h: '被围', s: `围城 ${Math.round(c.siege.p * 100)}%，${storm(st, c.id)}`, g: 'siege' })}><I n="swords" s={12} />{Math.round(c.siege.p * 100)}%</span>}
        </div>
        {c.owner === 'none' && <WooBox st={st} c={c} act={act} />}
        <div class="farm-box">
          <CityScene st={st} c={c} sel={tile} worked={o.worked} marks={marks} onSel={setTile} pause={big} />
          <button class="mini into" onClick={() => { setBig(true); setIn(null); }} {...tip({ h: '入城', b: '全屏查看此城，点击地块即可动工。' })}><I n="eye" s={12} />入城</button>
          <div class="farm-y" {...tip({ h: '每月净得', b: '已扣除人口食用，月底结算。' })}><small>每月</small><YieldList y={yNet} sign /></div>
        </div>
        {big && (
          <CityStage st={st} c={c} sel={inn} worked={o.worked} marks={marks} onSel={(i) => { setIn(i < 0 || i === inn ? null : i); if (i >= 0) setTile(i); }} onClose={() => setBig(false)}
            head={<><span class="y"><I n="pop" s={12} />{q('pop', c.pop)}</span><span class="y"><I n="order" s={12} />{Math.round(c.order)}</span><small>每月</small><YieldList y={yNet} sign /></>}>
            {inn !== null && <TileCard st={st} c={c} tile={inn} mine={mine} worked={o.worked} best={!c.queue.length ? ranked[0]?.t : undefined} act={act} />}
            {mine && <BuildQueue st={st} c={c} act={act} />}
          </CityStage>
        )}
        <TileCard st={st} c={c} tile={tile} mine={mine} worked={o.worked} best={!c.queue.length ? ranked[0]?.t : undefined} act={act} />
        {mine && <BuildQueue st={st} c={c} act={act} />}
        {mine && <TendRow st={st} c={c} act={act} onCounty={onCounty} />}
        {mine && (
          <div class="acts2">
            <Act brush icon="relief" label="赈济" cost={<><I n="grain" s={10} />{q('grain', RULES.reliefGrain)} → 民心 +{RULES.reliefOrder}</>} why={canRelief(st, c)} tip="relief" onClick={() => act((s) => relief(s, county(s, id)))} />
            <Act brush icon="settle" label="募民" cost={<><I n="grain" s={10} />{q('grain', RULES.settleGrain)} <I n="coin" s={10} />{q('coin', RULES.settleCoin)} → 人口 +{q('pop', 1)}</>} why={canSettle(st, c)} tip="settle" onClick={() => act((s) => settle(s, county(s, id)))} />
          </div>
        )}
        {jun.length > 1 && (
          <div class="junrow" {...tip({ g: 'whole_jun', ok: whole ? ['已全郡归一'] : undefined })}>
            <button class={'lbl' + (whole ? ' good' : '')} onClick={onJun}>{junTitle(c)}{whole ? ' ✓' : ''}</button>
            {jun.map((x) => <a key={x.id} class={x.id === c.id ? 'on' : ''} onClick={() => x.id !== c.id && onCounty(x.id)}><Seal st={st} f={x.owner} s={10} />{x.name}</a>)}
          </div>
        )}
        {(c.good || wonders.length > 0 || sm) && (
          <div class="statrow goodsrow">
            {c.good && <span class="y good-chip" style={{ borderColor: GOODS[c.good].color }} {...tip({ h: `特产 · ${GOODS[c.good].name}`, s: `行情 ${priceOf(st, c.good)}`, b: `${GOODS[c.good].note}。据有产地即获：${modsText(GOODS[c.good].mods)}。`, g: 'goods' })}><I n={GOODS[c.good].icon} s={12} />{GOODS[c.good].name}<small>{dqm('coin', goodIncome(st, c))}钱/月</small></span>}
            {wonders.map(([w, lv]) => <span key={w} class="y wonder-chip" {...tip({ h: WONDER[w].name, b: `${WONDER[w].note}。${modsText(WONDER[w].lv[Math.min(lv, WONDER[w].lv.length) - 1])}。`, g: 'wonder' })}><I n="wonder" s={12} />{WONDER[w].name}{WONDER[w].ancient && lv > 1 ? '（修缮）' : ''}</span>)}
            {sm && <span class={'y' + (raided ? ' bad' : '')} {...tip({ h: '粮道', s: `此地可养${men(sm.cap)}人`, rows: [['就地', men(sm.local) + '人', ''], ['粮道转运', men(sm.cap - sm.local) + '人', ''], ...(sm.hops < 99 ? [['离粮源', `${hz(sm.hops)}程`, ''] as [string, string, '']] : [])], g: 'supply' })}><I n="cart" s={12} />{raided ? '粮道被劫，' : ''}可养{men(sm.cap)}人</span>}
          </div>
        )}
        {mine && (
          <div class="recruit">
            <span class="lbl" {...tip('muster')}><I n="man" s={12} />征兵</span>
            <button class="mini" disabled={!!(c.siege && c.siege.p > 0)} onClick={() => onMuster(c.id)} {...tip({ h: '在此集结', b: '打开军务，按[[template|编制]]征兵，于本郡成军。', why: c.siege && c.siege.p > 0 ? ['城被围，不能集结'] : undefined })}><I n="barracks" s={13} />在此集结</button>
            <span class="info">本季可出{men(Math.max(0, recruitLimit(c) - (c.rec ?? 0)))}人</span>
          </div>
        )}
        {mine && !isSeat && (
          <div class="govrow">
            <span class="lbl" {...tip('governor')}><I n="office" s={12} />太守</span>
            <span class="info">{gov ? `${gov.name}兼领（政 ${gov.pol}）` : '空缺'} · <a onClick={() => onCounty(c.jun)}>往{c.junName}任命</a></span>
          </div>
        )}
        {mine && isSeat && (
          <div class="govrow">
            <span class="lbl" {...tip('governor')}><I n="office" s={12} />太守</span>
            <select value={c.governor ?? ''} onChange={(e) => { const v = (e.target as HTMLSelectElement).value || undefined; act((s) => setGovernor(s, id, v)); }}>
              <option value="">空缺</option>
              {freeChars.map((x) => <option key={x.id} value={x.id}>{x.name} 政{x.pol}</option>)}
            </select>
            {gov && <span class="info">产出 {signed((gov.pol - 10) * 2 * (c.blds.office ? 1.5 : 1))}% · 民心 {signed(Math.round((gov.pol - 10) * 0.8 * (c.blds.office ? 1.5 : 1)))}</span>}
          </div>
        )}
        {!mine && (
          <div class="foreign">
            {c.owner !== 'none' ? (
              <button class="mini" onClick={() => onFac(c.owner)}><Seal st={st} f={c.owner} s={14} />{facName(st, c.owner)} · {relText(st, c.owner)}</button>
            ) : <span class="info" {...tip({ h: '无主之地', b: '派兵攻取即可占领，无需宣战。' })}>无主之地 · 守备{men(garrison(st, c))}人</span>}
            {gov && <span class="info">太守 {gov.name}（政 {gov.pol}）</span>}
          </div>
        )}
        {fogged && <div class="info" {...tip('fog')}><I n="eye" s={11} /> 斥候未至，驻军不明</div>}
        {here.length > 0 && (
          <div class="herearmies">
            {here.map((a) => <button key={a.id} class="mini" onClick={() => onArmy(a.id)}><Seal st={st} f={a.fac} s={13} />{char(st, a.gen)?.name ?? '无主将'} {men(size(a))}人</button>)}
          </div>
        )}
        <details class="why">
          <summary>民心与产出细目</summary>
          <table class="ledger"><tbody>
            {ot.parts.map((p, i) => <tr key={i}><td>民心·{p.label}</td><td class={p.v < 0 ? 'bad' : 'good'}>{sgn(p.v)}</td></tr>)}
            {o.parts.map((p, i) => <tr key={'p' + i}><td>{p.label}</td><td><YieldList y={p.y} /></td></tr>)}
            <tr><td>民心、太守与等第</td><td>{pctUp(o.mult)}</td></tr>
            <tr><td>百姓口粮</td><td class="bad">{dqm('grain', -o.food)}</td></tr>
            <tr><td>添丁</td><td>{c.pop >= room ? '已住满' : popM === Infinity ? '余粮不足' : `约${hz(popM)}个月`}</td></tr>
          </tbody></table>
        </details>
      </div>
    </div>
  );
}

const BLD_GOOD: Record<BldId, string> = { walls: '守备增强', barracks: '兵源增加', market: '钱收入增加', granary: '人口上限提高', academy: '学增加', office: '民心提高' };
const icon = (t: BuildTarget) => (t.kind === 'bld' ? BLD_ICON[t.b] : t.kind === 'wonder' ? 'wonder' : t.imp);
/** 天数说成“二十日”“约三个月” */
const span = (d: number) => (!isFinite(d) ? '无可用之工' : d <= 30 ? `${hz(d)}日` : `约${hz(Math.round(d / 30))}个月`);

/** 选中的那块地：现在每月得多少，再修一级能多多少，点一下就动工 */
function TileCard({ st, c, tile, mine, worked, best, act }: { st: GameState; c: County; tile: number; mine: boolean; worked: number[]; best?: BuildTarget; act: ActFn }) {
  const t = c.tiles[tile], opts = buildOptions(st, c, tile), full = c.queue.length >= RULES.queueMax;
  const now = tile === 0 ? CENTER_BY_KIND[c.kind] as Record<string, number> : tileYield(st, c, tile);
  const title = tile === 0 ? `${c.kind === 'seat' ? '郡城' : c.kind === 'tribe' && !FAR_SITE.has(c.id) ? '部落' : kindName(c)} · ${c.seat}` : `${TERRAIN[t.t].name}${t.imp ? ` · ${IMPS[t.imp].name}${hz(t.lvl)}级` : ' · 未开垦'}`;
  const shown = mine ? opts.filter((x) => (tile ? !t.imp || (x.target.kind === 'imp' && x.target.imp === t.imp) : true)) : [];
  const first = (x: BuildOpt) => (best && JSON.stringify(best) === JSON.stringify(x.target) ? 0 : x.ok ? 1 : 2);
  const main = shown.filter((x) => x.target.kind !== 'wonder').sort((a, b) => first(a) - first(b)), won = shown.filter((x) => x.target.kind === 'wonder');
  const Card = (op: BuildOpt) => {
    const done = op.why === '已满级', g = op.ok ? gainOf(st, c, op.target) : null;
    const d = op.ok ? queueDays(st, c, { t: op.target, cost: op.cost }).pop()! : 0;
    const why = op.why ? [op.why] : full ? ['营建已排满三项'] : undefined, isBest = !!best && JSON.stringify(best) === JSON.stringify(op.target);
    const cur = op.target.kind === 'bld' ? c.blds[op.target.b] ?? 0 : op.target.kind === 'imp' && t.imp === op.target.imp ? t.lvl : 0;
    const max = op.target.kind === 'bld' ? BLDS[op.target.b].max : op.target.kind === 'imp' ? impMax(c, tile, op.target.imp) : 0;
    const W = op.target.kind === 'wonder' ? WONDER[op.target.w] : null;
    return (
      <button key={op.name} class={'bd' + (isBest ? ' best' : '') + (done ? ' done' : '') + (W ? ' won' : '')} data-b={op.target.kind === 'bld' ? op.target.b : op.target.kind === 'imp' ? op.target.imp : op.target.w} data-sfx="build" disabled={!op.ok || full} onClick={() => act((s) => { enqueue(s, county(s, c.id), op.target); })}
        {...tip({ h: op.name, s: op.ok ? `用工 ${q('prod', op.cost)}${op.coin ? `，钱 ${q('coin', op.coin, true)}` : ''}` : '', b: tx(optNote(op.target, op.lvl)), rows: g?.idle ? [['暂无人口耕作', '人口增加后方有产出', 'bad']] : undefined, why })}>
        <span class="bd-i"><I n={icon(op.target)} s={18} /></span>
        <span class="bd-n"><b>{op.name}</b>{isBest && <i class="yi">最宜</i>}</span>
        <span class="bd-g">{done ? <small>已达最高级</small> : op.why && !g ? <small class="no">{op.why}</small> : W ? <small>{modsText(W.lv[op.lvl - 1])}</small> : g?.idle ? <small class="no">暂无人口耕作</small> : g ? <><YieldList y={g.y} sign />{op.target.kind === 'bld' && (g.room > 0 || g.order > 0 || g.guard > 0) && <small>{[g.room > 0 && `可多住${q('pop', g.room)}`, g.order > 0 && `民心 +${g.order}`, g.guard > 0 && `守兵 +${men(g.guard)}`].filter(Boolean).join('，')}</small>}</> : null}</span>
        <span class="bd-t">{done ? '' : op.ok ? span(d) : ''}</span>
        <span class="bd-p">{op.coin ? <em><I n="coin" s={10} />{q('coin', op.coin)}</em> : max > 0 ? <Pips n={cur} max={max} /> : null}</span>
      </button>
    );
  };
  return (
    <div class="tcard">
      <div class="tc-h"><b>{title}</b><YieldList y={now as Record<string, number>} />{tile > 0 && !worked.includes(tile) && <small class="no" {...tip('tiles')}>人口不足，暂无人耕作</small>}</div>
      {!mine && tile === 0 && <div class="blds">{(Object.keys(BLDS) as BldId[]).filter((b) => c.blds[b]).map((b) => <span key={b} class="bld on" {...tip({ h: BLDS[b].name, s: `${hz(c.blds[b]!)}级`, b: tx(BLDS[b].note) })}><I n={BLD_ICON[b]} s={13} />{BLDS[b].name}<Pips n={c.blds[b]!} max={BLDS[b].max} /></span>)}</div>}
      {main.length > 0 && <div class={'bds' + (tile === 0 ? ' town' : main.length > 1 ? ' two' : '')}>{main.map(Card)}</div>}
      {won.length > 0 && <div class="bds">{won.map(Card)}</div>}
    </div>
  );
}

/** 正在修的几样：进度天天走，可以花钱赶工、可以撤下 */
function BuildQueue({ st, c, act }: { st: GameState; c: County; act: ActFn }) {
  if (!c.queue.length) return null;
  const F = st.facs[c.owner], days = queueDays(st, c), rc = rushCost(c);
  return (
    <div class="bq">
      {c.queue.map((x, i) => (
        <div key={i} class={'bq-i' + (i ? '' : ' on')}>
          <I n={icon(x.target)} s={15} />
          <span class="bq-n"><b>{qName(x.target, c)}</b>{x.target.kind === 'imp' && <small>{TERRAIN[c.tiles[x.target.tile].t].name}</small>}</span>
          <span class="bq-b"><i style={{ width: `${Math.round((i ? 0 : headway(st, c)) * 100)}%` }} /><em {...tip({ h: '工期', b: '每日投入本城之工，月底结算进度。', g: 'build' })}>{i ? `排队，${span(days[i])}后成` : `${span(days[i])}后成`}</em></span>
          {i === 0 && <button class="mini" data-sfx="coin" disabled={F.coin < rc} onClick={() => act((s) => { rush(s, county(s, c.id)); })} {...tip({ h: '赶工', s: `花钱 ${q('coin', rc, true)}，即刻完工`, why: F.coin < rc ? ['钱不足'] : undefined })}>赶工 {q('coin', rc)}</button>}
          <button class="bq-x" onClick={() => act((s) => { dequeue(s, county(s, c.id), i); })} aria-label="撤下" {...tip(x.target.kind === 'wonder' ? { h: '撤下营造', b: '退还开工费用，已投入的工不退还。' } : { h: '撤下' })}><I n="close" s={10} /></button>
        </div>
      ))}
    </div>
  );
}

/** 省心的两个办法：把这座城托付给太守；或者跳到下一座闲着的城 */
function TendRow({ st, c, act, onCounty }: { st: GameState; c: County; act: ActFn; onCounty: (id: string) => void }) {
  const idle = idleCities(st, c.owner).filter((x) => x.id !== c.id);
  const set = (w?: Want) => act((s) => { const x = county(s, c.id); x.tend = w; if (w) tendCities(s, s.player); });
  return (
    <div class="tend">
      <span class="lbl" {...tip({ h: '托付营建', b: '选定方针后，无工程时自行开工。仅用本城之工，不动用府库。', g: 'tend' })}><I n="auto" s={12} />托付</span>
      <span class="seg sm">{(Object.keys(WANT) as Want[]).map((w) => <button key={w} class={c.tend === w ? 'on' : ''} onClick={() => set(c.tend === w ? undefined : w)} {...tip({ h: WANT[w].name, b: WANT[w].note + '。再次点击可收回。' })}>{WANT[w].name}</button>)}</span>
      {idle.length > 0 && <button class="mini next" onClick={() => onCounty(idle[0].id)} {...tip({ h: '有城池闲置', rows: idle.slice(0, 8).map((x) => [x.name, '', '']) })}>去{idle[0].name} ›</button>}
    </div>
  );
}

function relText(st: GameState, f: string) {
  const me = st.player;
  if (f === me) return '本方';
  if (atWar(st, me, f)) return '交战';
  if (allied(st, me, f)) return '同盟';
  const r = rel(st, me, f);
  return r.truce > 0 ? `停战${hz(r.truce)}季` : `好感 ${sgn(r.opinion)}`;
}

/** 下一阵在几天后 */
const storm = (st: GameState, id: string) => { const n = nextStorm(st, id); return n ? `${hz(n)}日后再攻` : '今日攻城'; };

// —— 军团 ——
export function ArmyPanel({ st, id, act, onCounty, onArmy, onClose }: { st: GameState; id: string; act: ActFn; onCounty: (id: string) => void; onArmy: (id: string) => void; onClose: () => void }) {
  const a = st.armies.find((x) => x.id === id);
  if (!a) return null;
  const me = st.player;
  const mine = a.fac === me;
  const g = char(st, a.gen);
  const loc = county(st, a.loc);
  const n = size(a);
  const others = armiesAt(st, a.loc).filter((x) => x.fac === a.fac && x.id !== a.id);
  const kin = others.filter((x) => x.aux?.of === a.aux?.of && !onRoad(x) && !onRoad(a)); // 番兵自成一营，不与本部合兵
  const F = st.facs[a.fac];
  const gens = st.chars.filter((x) => x.fac === me && x.status === 'active' && (canLead(st, x.id) || x.id === a.gen || x.id === F.ruler)).sort((x, y) => y.lead - x.lead);
  const moves = mine ? neighbors(a.loc).map((nid) => ({ c: county(st, nid), how: canEnter(st, a, nid) })).filter((x) => x.how) : [];
  const ord = atGate(a) ? `正攻${county(st, a.leg!.to).name}，${storm(st, a.leg!.to)}` : turning(a) ? `折返${loc.name}，${hz(daysLeft(a))}日可至` : a.order.k === 'hold' ? '固守' : `${a.order.k === 'attack' ? '进攻' : '移往'}${county(st, a.order.to).name}${a.leg ? `，余${hz(daysLeft(a))}日` : ''}`;
  const path = mine && a.dest ? route(st, a, a.dest) : null;
  return (
    <div class="side">
      <div class="side-h">
        <Seal st={st} f={a.fac} s={22} />{g && <Face st={st} ch={g} s={32} />}
        <div class="side-t"><b>{g ? g.name : '无主将'}{g && F.ruler === g.id ? '（主公）' : ''}</b><span>{onRoad(a) ? '发自' : '驻'} <a onClick={() => onCounty(a.loc)}>{loc.name}</a> · {facName(st, a.fac)}</span></div>
        <button class="x" onClick={onClose} aria-label="关闭"><I n="close" /></button>
      </div>
      <div class="side-b">
        <div class="statrow big">
          <Y n="inf" v={men(a.inf)} t="inf" s={15} /><Y n="arc" v={men(a.arc)} t="arc" s={15} /><Y n="cav" v={men(a.cav)} t="cav" s={15} />
          <span class="y" {...tip('ying')}><b>{men(n)}</b>人</span>
        </div>
        <CorpsLine a={a} />
        <div class="statrow">
          <span class="y" {...tip('morale')}><I n="morale" s={12} />{Math.round(a.morale)}<Bar v={a.morale} w={40} /></span>
          {g && <span class="y" {...tip('general')}>统 {g.lead} · 武 {g.war}</span>}
          {!g && <span class="y bad" {...tip('general')}>无主将</span>}
        </div>
        {mine && (() => {
          const cap = supplyMap(st, me).get(a.loc)?.cap ?? 0, dem = demandAt(st, me, a.loc);
          const r = dem > 0 ? cap / dem : 1;
          return <div class="statrow"><span class={'y' + (r < 1 ? ' bad' : '')} {...tip({ h: '补给', s: `此地可养${men(cap)}人，驻${men(dem)}人`, why: r < 1 ? ['驻军缺粮'] : undefined, g: r < 1 ? 'starve' : 'supply' })}><I n="granary" s={12} />补给 {Math.min(150, Math.round(r * 100))}%</span>{r < 1 && <span class="bad">缺粮</span>}</div>;
        })()}
        <div class="statrow"><span class="y"><I n={a.order.k === 'hold' ? 'hold' : a.order.k === 'attack' ? 'swords' : 'arrow'} s={12} />军令：{ord}</span>
          {mine && (a.order.k !== 'hold' || a.dest) && <button class="mini" onClick={() => act((s) => setDest(s, id, undefined))}>改为固守</button>}
        </div>
        {a.aux && <div class="info" {...tip('borrow')}><I n="flag" s={12} /> {facName(st, a.aux.of)}所借番兵{mine ? (a.aux.until > st.turn ? `，余${hz(a.aux.until - st.turn)}季归部` : '，期满待归') : ''}</div>}
        {mine && (a.dest
          ? <div class="info march-info" {...tip('march')}><I n="flag" s={12} /> 远行往<a onClick={() => onCounty(a.dest!)}>{county(st, a.dest).name}</a>{path ? ` · 约${hz(pathDays(st, a, path))}日` : ''}{path && toStorm(st, me, path).length ? `，须破${hz(toStorm(st, me, path).length)}城` : ''}{a.halt ? `（${HALT[a.halt]}）` : ''}</div>
          : <div class="info" {...tip('march')}>点击地图上的远处城池，可命此军前往。</div>)}
        {mine && moves.length > 0 && (
          <div class="moves">
            {moves.map(({ c, how }) => {
              const att = how === 'attack' ? attackEstimate(st, [a, ...st.armies.filter((x) => x.fac === me && x.id !== a.id && x.order.k === 'attack' && x.order.to === c.id)], c) : 0;
              const def = how === 'attack' ? Math.max(0.3, defenseEstimate(st, c, me)) : 1;
              const r = att / def;
              const on = a.order.k !== 'hold' && a.order.to === c.id;
              return (
                <button key={c.id} class={'mv ' + how + (on ? ' on' : '')} onClick={() => act((s) => { const x = s.armies.find((y) => y.id === id); if (x) { x.order = { k: how!, to: c.id }; x.dest = undefined; x.halt = undefined; } })} {...tip(how === 'attack' ? { h: `攻${c.name}`, rows: [['本军战力', String(Math.round(att * 10)), ''], ['守军战力', String(Math.round(def * 10)), '']], g: 'power' } : { h: `移往${c.name}` })}>
                  <I n={how === 'attack' ? 'swords' : 'arrow'} s={12} />{c.name}<small class="mv-d">{hz(legDays(st, a, a.loc, c.id))}日</small>
                  {how === 'attack' && <small class={r >= 1.15 ? 'good' : r >= 0.9 ? '' : 'bad'}>{c.owner === 'none' ? '无主 · ' : ''}{r >= 1.5 ? '本军兵力远胜' : r >= 1.15 ? '本军占优' : r >= 0.9 ? '势均力敌' : '敌军占优'}</small>}
                </button>
              );
            })}
          </div>
        )}
        {mine && (
          <div class="govrow">
            <span class="lbl" {...tip('general')}><I n="person" s={12} />主将</span>
            <select value={a.gen ?? ''} onChange={(e) => { const v = (e.target as HTMLSelectElement).value || undefined; act((s) => setGeneral(s, id, v)); }}>
              <option value="">无</option>
              {g && g.fac !== me && <option key={g.id} value={g.id}>{g.name} 统{g.lead} 武{g.war}</option>}
              {gens.map((x) => <option key={x.id} value={x.id}>{x.name} 统{x.lead} 武{x.war}</option>)}
            </select>
          </div>
        )}
        {mine && (
          <div class="acts2">
            {kin.length > 0 && <Act icon="merge" label="合兵" cost={`并同郡${hz(kin.length)}军`} tip={{ h: '合兵', b: '将同郡的本方军团并入此军。' }} onClick={() => act((s) => { const x = s.armies.find((y) => y.id === id)!; for (const o of s.armies.filter((y) => y.loc === x.loc && y.fac === x.fac && y.id !== id)) mergeArmies(s, x, o); })} />}
            <Act icon="split" label="分兵" cost="分出一半" why={n < 2 ? '兵力太少' : null} tip={{ h: '分兵', b: '分出一半兵马，另成一军。' }} onClick={() => act((s) => { const x = s.armies.find((y) => y.id === id); if (x) splitArmy(s, x); })} />
            {a.aux ? <Act icon="peace" label="放还番兵" cost="好感 +5" tip="borrow" onClick={() => { act((s) => { const x = s.armies.find((y) => y.id === id); if (x) sendHome(s, x, 5); }); onClose(); }} /> :
            <Act icon="disband" label="遣散" cost={`兵源 +${men(n * 0.5)}`} tip={{ h: '遣散', b: '解散此军，一半兵员退回[[manpower|兵源]]。' }} onClick={() => { act((s) => { const x = s.armies.find((y) => y.id === id); if (x) { s.facs[x.fac].manpower += size(x) * 0.5; s.armies = s.armies.filter((y) => y !== x); } }); onClose(); }} />}
          </div>
        )}
        {mine && loc.owner === me && (
          <div class="recruit">
            <span class="lbl" {...tip('template')}><I n="man" s={12} />补满</span>
            {st.facs[me].templates.map((t) => {
              const p = planFill(st, a, t);
              const add = joinSp(UNIT_ORDER.filter((u) => p.need[u] > 0).map((u) => troop(UNITS[u].name, p.need[u])));
              return <button key={t.id} data-tpl={t.id} class="mini rec" disabled={!!p.why} onClick={() => act((s) => { const x = s.armies.find((y) => y.id === id); if (x) fill(s, x, t); })} {...tip({ h: `按「${t.name}」补满`, s: p.n ? `自全境征${men(p.n)}人补入` : '已满编', why: p.why ? [p.why] : undefined })}>
                <b>{t.name}</b><small>{add ? `+${add}` : '已满编'}{p.cost.coin ? <> <I n="coin" s={9} />{q('coin', p.cost.coin)}</> : null}</small>
              </button>;
            })}
          </div>
        )}
        {others.length > 0 && <div class="herearmies">{others.map((o) => <button key={o.id} data-lead={o.gen} class="mini" onClick={() => onArmy(o.id)}>{char(st, o.gen)?.name ?? '无主将'} {men(size(o))}人</button>)}</div>}
        {!mine && <div class="info" {...tip('power')}>{atWar(st, me, a.fac) ? '敌军 · ' : ''}守此地战力约 {Math.round(defenseEstimate(st, loc, me) * 10)}</div>}
      </div>
    </div>
  );
}

// —— 势力 ——
/** 郡名写全：九江郡、河南尹、沛国；三辅和部族照原名 */
const junTitle = (c: County) => (c.kind === 'tribe' || /[国尹郡]$|^(京兆|冯翊|扶风|黑山)$/.test(c.junName) ? c.junName : c.junName + '郡');

/** 整个郡：郡下各城并列，合计人口、守备和产出。双击地图上任一城打开 */
export function JunPanel({ st, id, act, onCounty, onFac, onChar, onClose }: { st: GameState; id: string; act: ActFn; onCounty: (id: string) => void; onFac: (f: string) => void; onChar: (id: string) => void; onClose: () => void }) {
  const seat = county(st, id), sites = junSites(st, id), me = st.player, whole = wholeJun(st, seat);
  const vis = visibleSet(st, me), seen = sites.filter((c) => vis.has(c.id));
  const sum = (f: (c: County) => number) => sites.reduce((a, c) => a + f(c), 0);
  const outs = sites.map((c) => countyOut(st, c)), add = (f: (o: (typeof outs)[number]) => number) => outs.reduce((a, o) => a + f(o), 0);
  const y = { F: add((o) => o.surplus), P: add((o) => o.P), C: add((o) => o.C), S: add((o) => o.S), iron: add((o) => o.iron), horse: add((o) => o.horse), man: add((o) => o.man) };
  const owners = [...new Set(sites.map((c) => c.owner))], gov = govOf(st, seat);
  const lack = sites.filter((c) => c.owner !== me);
  const todo = sites.filter((c) => c.owner === me && !c.queue.length).map((c) => ({ c, t: rankBuilds(st, c, c.tend)[0]?.t })).filter((x): x is { c: County; t: BuildTarget } => !!x.t);
  return (
    <div class="side jun">
      <CityHead st={st} c={seat} wide={regionArt(seat)}>
        <button class="seal-btn" onClick={() => seat.owner !== 'none' && onFac(seat.owner)} {...tip({ h: facName(st, seat.owner), b: '点击查看该势力。' })}><Seal st={st} f={seat.owner} s={22} /></button>
        <div class="side-t"><b>{junTitle(seat)}</b><span>{`${seat.zhou} · 全郡${hz(sites.length)}处`}</span></div>
        <button class="x" onClick={onClose} aria-label="关闭"><I n="close" /></button>
      </CityHead>
      <div class="side-b">
        <div class="statrow">
          <Y n="pop" v={q('pop', sum((c) => c.pop))} t={{ h: '人口', s: `全郡 ${q('pop', sum((c) => c.pop), true)}`, g: 'pop' }} />
          <Y n="shield" v={men(sum((c) => garrison(st, c)))} t={{ h: '守备', s: `全郡 ${men(sum((c) => garrison(st, c)))}人`, g: 'garrison' }} />
          <span class="y" {...tip({ h: '太守', g: 'governor' })}><I n="person" s={12} />{gov ? <a onClick={() => onChar(gov.id)}>{gov.name}</a> : '无太守'}</span>
        </div>
        <div class="statrow yields"><YieldList y={y} sign /></div>
        <div class="jun-list">
          {sites.map((c) => {
            const here = armiesAt(st, c.id).filter((a) => armyVisible(st, me, a, vis));
            return (
              <button key={c.id} class="jun-row" onClick={() => onCounty(c.id)}>
                <Seal st={st} f={c.owner} s={18} />
                <span class="jun-n"><b>{c.name}<small class="tier2">{TIERS[tierOf(c)].name}</small></b><small>{c.owner !== me ? `${kindName(c)} · ${facName(st, c.owner)}` : c.queue.length ? `修${qName(c.queue[0].target, c)}，${span(queueDays(st, c)[0])}后成` : c.tend ? `已托付，${WANT[c.tend].name}` : '闲置，点击安排营建'}</small></span>
                <span class="jun-v"><span><I n="pop" s={11} />{q('pop', c.pop)}</span><span><I n="order" s={11} />{Math.round(c.order)}</span>{here.length > 0 && <span class={here.some((a) => atWar(st, me, a.fac)) ? 'bad' : ''}><I n="flag" s={11} />{men(here.reduce((a, x) => a + size(x), 0))}</span>}{c.siege && c.siege.p > 0 && <span class="bad"><I n="swords" s={11} />{Math.round(c.siege.p * 100)}%</span>}</span>
              </button>
            );
          })}
        </div>
        {todo.length > 0 && (
          <button class="bd best jun-go" data-sfx="build" onClick={() => act((s) => { for (const x of todo) enqueue(s, county(s, x.c.id), x.t); })} {...tip({ h: '合郡动工', b: '为各闲置城池安排当前最需要的一项营建。', rows: todo.map((x) => [x.c.name, qName(x.t, x.c), '']) })}>
            <span class="bd-i"><I n="prod" s={18} /></span>
            <span class="bd-n"><b>合郡动工</b><i class="yi">{hz(todo.length)}城闲着</i></span>
            <span class="bd-g"><small>{todo.map((x) => `${x.c.name}修${qName(x.t, x.c)}`).join('，')}</small></span>
          </button>
        )}
        <p class="info" {...tip('whole_jun')}>{whole ? '全郡归一：产出 +10%，民心 +5。' : lack.length < sites.length ? `再取得${lack.map((c) => c.name).join('、')}即可全郡归一：产出 +10%，民心 +5。` : owners.length > 1 ? `此郡分属${owners.map((f) => facName(st, f)).join('、')}。` : ''}</p>
        {seen.length < sites.length && !sites.some((c) => c.owner === me) && <p class="info">城中驻军可能未全部探明。</p>}
      </div>
    </div>
  );
}

export function FacPanel({ st, f, act, onCounty, onLook, onChar, onClose }: { st: GameState; f: string; act: ActFn; onCounty: (id: string) => void; onLook: (id: string) => void; onChar: (id: string) => void; onClose: () => void }) {
  const [deal, setDeal] = useState<PeaceTerm[] | null>(null);
  const F = st.facs[f];
  if (!F) return null;
  const me = st.player;
  const self = f === me;
  const remote = !self && apart(st, me, f); // 远在天边，还说不上话
  const abroad = strange(me, f) && !borders(st, me, f); // 通了使，还隔着千山万水
  const cs = countiesOf(st, f);
  const batt = armiesOf(st, f).reduce((s, a) => s + size(a), 0);
  const known = self || friendly(st, me, f);
  const r = rel(st, me, f);
  const ruler = char(st, F.ruler);
  const gens = st.chars.filter((x) => x.fac === f && x.status === 'active').sort((a, b) => b.lead + b.wit - a.lead - a.wit).slice(0, 5);
  const enemies = enemiesOf(st, f);
  const pa = !self && r.war ? peaceAcceptance(st, f, me) : null;
  const aa = !self && !r.war && !r.ally ? allyAcceptance(st, f, me) : null;
  const dw = self ? null : canDeclare(st, me, f);
  const cb = self ? null : casusBelli(st, me, f), camp = campaignCost(st, me);
  const subs = Object.values(st.facs).filter((o) => o.alive && o.overlord === f);
  const heir = ruler ? heirCandidates(st, f, ruler.id)[0] : undefined;
  const va = !self && F.alive && !F.overlord ? vassalAcceptance(st, me, f) : null;
  const ar = F.overlord === me ? annexReqs(st, me, f) : null;
  const ka = !self && F.alive && !r.war && !r.kin ? kinAcceptance(st, f, me) : null;
  return (
    <div class="side">
      <CityHead key={f} st={st} c={capitalOf(st, f)}>
        <Seal st={st} f={f} s={24} />{ruler && <Face st={st} ch={ruler} s={32} onClick={() => onChar(ruler.id)} />}
        <div class="side-t"><b>{F.name}{F.rank ? <small class="rank">{rankTitle(f, F.rank)}</small> : null}</b><span>{ruler ? <>{isTribe(f) && !realmy(f) ? '首领' : isTribe(f) && f !== me ? '国主' : '主公'} <a onClick={() => onChar(ruler.id)}>{ruler.name}</a>{`（${ageOf(st, ruler)} 岁） · 治所 `}</> : '治所 '}<a onClick={() => onCounty(F.capital)}>{county(st, F.capital).name}</a>{strange(me, f) ? ' · 外国' : isTribe(f) && !realmy(f) ? ' · 部族' : F.minor ? ' · 小势力' : ''}</span></div>
        <button class="x" onClick={onClose} aria-label="关闭"><I n="close" /></button>
      </CityHead>
      <div class="side-b">
        {!F.alive && <div class="bad">此势力已覆灭</div>}
        <div class="statrow">
          <Y n="county" v={cs.length} t="county" /><Y n="pop" v={q('pop', cs.reduce((s, c) => s + c.pop, 0))} t="pop" /><Y n="shield" v={known ? men(batt) : roughBatt(batt)} t={known ? { h: '兵力', s: `${men(batt)}人` } : { h: '兵力', s: `斥候估计${roughBatt(batt)}`, g: 'fog' }} />
          <Y n="prestige" v={q('prestige', F.prestige)} t="prestige" /><Y n="legit" v={q('legit', F.legit)} t="legit" /><Y n="sci" v={F.techs.length} t={{ h: '已得方略', s: `${F.techs.length} 项`, g: 'tech' }} />
        </div>
        {!remote && <div class="statrow"><Y n="grain" v={q('grain', F.grain)} t="grain" /><Y n="coin" v={q('coin', F.coin)} t="coin" /><Y n="iron" v={q('iron', F.iron)} t="iron" /><Y n="horse" v={q('horse', F.horse)} t="horse" /><span class="y" {...tip('exhaustion')}>厌战 {Math.round(F.exhaustion)}</span>{(F.threat ?? 0) >= 1 && <span class={'y' + ((F.threat ?? 0) >= PEACE.coalitionThreat ? ' bad' : '')} {...tip('threat')}><I n="war" s={12} />威胁 {Math.round(F.threat ?? 0)}</span>}</div>}
        <div class="statrow">
          {st.flags.emperor === f && <span class="y good" {...tip('emperor')}><I n="legit" s={12} />天子在此</span>}
          {F.guest && <span class="y" {...tip('guest')}>客居<a onClick={() => onCounty(st.facs[F.guest!.host].capital)}>{facName(st, F.guest.host)}</a> · 宾主之谊 {Math.round(F.guest.trust)}</span>}
          {F.overlord && !F.guest && <span class="y" {...tip('vassal')}>依附<a onClick={() => onCounty(st.facs[F.overlord!].capital)}>{facName(st, F.overlord)}</a></span>}
          {subs.length > 0 && <span class="y" {...tip('vassal')}>附庸 {subs.map((o) => o.name).join('、')}</span>}
          {!remote && <span class="y" {...tip('heir')}>储 {heir ? <a onClick={() => onChar(heir.id)}>{heir.name}（{ageOf(st, heir)} 岁）</a> : <span class="bad">无</span>}</span>}
          {F.revenge && st.facs[F.revenge]?.alive && <span class="y bad" {...tip('revenge')}>誓报血仇：{facName(st, F.revenge)}</span>}
        </div>
        {!self && (
          <div class="relrow">
            <span class="y">{r.war ? <><I n="war" s={13} c="#A8322A" />交战</> : r.ally ? <><I n="ally" s={13} c="#2F6B3A" />同盟</> : r.truce > 0 ? <><I n="truce" s={13} />停战 {r.truce} 季</> : <><I n="peace" s={13} />和平</>}</span>
            {r.kin && <span class="y good" {...tip('kin')}><I n="order" s={12} />姻亲</span>}
            <span class="y" {...tip('opinion')}>好感 <RelBar v={r.opinion} /> {Math.round(r.opinion)}</span>
            {[[st.facs[me], f], [F, me]].map(([X, o]) => { const c = (X as Faction).campaign; return c && c.foe === o && <span class="y" {...tip({ h: `${(X as Faction).name}${c.name}`, b: `出征${c.camps}营，${hz(c.until - st.turn)} 季后判定成败。`, s: `已下 ${c.goals.filter((x) => county(st, x)?.owner === (X as Faction).id).length} 城` })}><I n="swords" s={12} />{(X as Faction).name}{c.name}·余{hz(c.until - st.turn)}季</span>; })}
            {r.war && <span class="y" {...tip('warscore')}>战争分 {sgn(scoreOf(st, me, f))}</span>}
            {!remote && <span class="y" {...tip({ h: '军力对比', b: '本方军力与对方之比，依营数、士气与郡数折算。' })}>军力对比 {Math.round((power(st, me) / Math.max(1, power(st, f))) * 100)}%</span>}
            {r.hostage && r.hostage.until > st.turn && <span class="y" {...tip('hostage')}><I n="person" s={12} />{char(st, r.hostage.ch)?.name}在{facName(st, r.hostage.by)}为质（{hz(r.hostage.until - st.turn)}季）</span>}
          </div>
        )}
        {!self && r.war && deal && <PeaceDeal st={st} f={f} deal={deal} setDeal={setDeal} onDone={(terms) => { act((s) => applyTerms(s, me, f, terms)); setDeal(null); }} />}
        {!self && F.alive && strange(me, f) && !r.war && <ForeignBox st={st} f={f} act={act} onLook={onLook} />}
        {!self && F.alive && isTribe(f) && !isFar(f) && !r.war && <TribeBox st={st} f={f} act={act} />}
        {!self && F.alive && !remote && (
          <div class="acts2 wrap">
            {!r.war && !abroad && <Act icon="war" label="宣战" sfx="war" cost={cb ? `名正：${cb}` : <>师出无名 <I n="legit" s={10} />−{q('legit', RULES.declareLegitCost)}</>} why={dw} tip={{ g: cb ? 'war' : 'cb', s: cb ? `出师之名：${cb}` : '师出无名' }} onClick={() => act((s) => declareWar(s, me, f))} />}
            {!r.ally && !abroad && F.overlord !== me && borders(st, me, f) && countiesOf(st, me).length >= 5 && <Act icon="swords" sfx="war" label="大举出征" cost={<><I n="coin" s={10} />{q('coin', camp.coin)} <I n="grain" s={10} />{q('grain', camp.grain)}</>} why={whyCampaign(st, me, f)}
              tip={{ h: '大举出征', b: `投入储备的钱粮与兵源：立即征募${camp.camps}营，部署于边境要城，两年内进攻战力 +12%，围城 +30%。到期判定成败：攻取数城则名望与大义提高；攻取不足则名望、大义与部下忠诚下降，边将可能叛离。`, s: r.war ? '双方已在交战' : '同时向对方宣战' }} onClick={() => act((s) => { launch(s, me, f); })} />}
            {r.war && <Act icon="peace" label={deal ? '收起和约' : '议和'} why={pa && pa.why === '朝廷不与叛逆往来' ? pa.why : null} tip="peace" onClick={() => setDeal(deal ? null : [])} />}
            {!r.war && !r.ally && !abroad && <Act icon="ally" label="结盟" why={aa?.ok ? null : aa?.why} tip={{ g: 'ally', ok: aa?.ok ? [aa.why] : undefined }} onClick={() => act((s) => makeAlliance(s, me, f))} />}
            {r.ally && <Act icon="close" label="断盟" cost={<><I n="prestige" s={10} />−{q('prestige', 10)}</>} tip={{ h: '断盟', b: '名望受损，对方好感 −40。' }} onClick={() => act((s) => breakAlliance(s, me, f))} />}
            <Act icon="gift" label="赠礼" cost={<><I n="coin" s={10} />{q('coin', RULES.giftCoin)}</>} why={st.facs[me].coin < RULES.giftCoin ? '钱不足' : null} tip="gift" onClick={() => act((s) => { gift(s, me, f); })} />
            {ka && <Act brush icon="order" label="联姻" cost={<><I n="coin" s={10} />{q('coin', COURT.kin.coin)}</>} why={st.facs[me].coin < COURT.kin.coin ? '钱不足' : ka.ok ? null : ka.why} tip="kin" onClick={() => act((s) => marryHouses(s, me, f))} />}
            {va && !abroad && <Act icon="county" label="劝其归附" why={va.ok ? null : va.why} tip={{ g: 'vassal', ok: va.ok ? [va.why] : undefined }} onClick={() => act((s) => makeVassal(s, me, f))} />}
            {!abroad && !isTribe(f) && !isTribe(me) && !F.court && F.overlord !== me && <SummonActs st={st} f={f} act={act} />}
            {F.overlord === me && <Act brush icon="merge" label="吞并" cost={<><I n="prestige" s={10} />{q('prestige', 30)}</>} why={ar} tip="annex" onClick={() => act((s) => annex(s, me, f))} />}
            {!abroad && <GuestActs st={st} f={f} act={act} />}
            {st.facs[me].overlord === f && !st.facs[me].guest && <Act icon="war" label="自立" tip={{ h: '举兵自立', b: '与宗主开战，摆脱附庸身份。' }} onClick={() => act((s) => breakFree(s, me))} />}
            {r.ally && enemiesOf(st, me).filter((e) => !atWar(st, f, e)).map((e) => (
              <Act key={e} icon="swords" label={`请其攻${facName(st, e)}`} tip="calltoarms" onClick={() => act((s) => { const res = callToArms(s, me, f, e); if (!res.ok) s.log.unshift({ turn: s.turn, text: `${facName(s, f)}：${res.why}` }); })} />
            ))}
          </div>
        )}
        {TRAITS[f] && <div class="trait" {...tip({ h: `国本 · ${TRAITS[f].name}`, s: TRAITS[f].text, ok: [modsText(TRAITS[f].mods)], b: `志在：${TRAITS[f].dream}。` })}><b>{TRAITS[f].name}</b><span>{TRAITS[f].text}</span></div>}
        {enemies.length > 0 && <div class="info">其敌：{enemies.map((e) => facName(st, e)).join('、')}</div>}
        <div class="chars">
          {gens.map((x) => <a key={x.id} class="chip btnchip" onClick={() => onChar(x.id)} {...tip({ h: x.name, s: `统${x.lead} 武${x.war} 谋${x.wit} 政${x.pol}`, b: x.note ?? '' })}><I n="person" s={11} />{x.name}<small>统{x.lead} 武{x.war} 谋{x.wit} 政{x.pol}</small></a>)}
        </div>
        <div class="clist">{cs.map((c) => <a key={c.id} onClick={() => onCounty(c.id)}>{c.name}</a>)}</div>
      </div>
    </div>
  );
}

export function armyTargets(st: GameState, a: Army | undefined): Map<string, 'move' | 'attack'> {
  const m = new Map<string, 'move' | 'attack'>();
  if (!a || a.fac !== st.player) return m;
  for (const n of neighbors(a.loc)) { const h = canEnter(st, a, n); if (h) m.set(n, h); }
  return m;
}

/** 和约：勾选双方条款，看对方肯不肯 */
function PeaceDeal({ st, f, deal, setDeal, onDone }: { st: GameState; f: string; deal: PeaceTerm[]; setDeal: (d: PeaceTerm[]) => void; onDone: (d: PeaceTerm[]) => void }) {
  const me = st.player;
  const take = termsFrom(st, f, me), give = termsFrom(st, me, f);
  const acc = termsAcceptance(st, f, me, deal);
  const will = peaceWill(st, f, me);
  const toggle = (t: PeaceTerm) => {
    if (hasTerm(deal, t)) setDeal(deal.filter((x) => JSON.stringify(x) !== JSON.stringify(t)));
    else setDeal([...deal.filter((x) => !(t.k === 'pay' && x.k === 'pay' && x.by === t.by)), t]);
  };
  const chip = (t: PeaceTerm, to: string) => (
    <button key={JSON.stringify(t)} class={'mini term' + (hasTerm(deal, t) ? ' on' : '')} onClick={() => toggle(t)} {...tip({ h: TERM_NAME[t.k], s: `折战争分 ${Math.round(termCost(st, t, to))}`, g: t.k === 'hostage' ? 'hostage' : 'peace' })}>
      {t.k === 'cede' ? county(st, t.c).name : t.k === 'pay' ? `钱 ${q('coin', t.coin)}` : t.k === 'hostage' ? `${char(st, t.ch)?.name}入质` : TERM_NAME[t.k]}<small>{Math.round(termCost(st, t, to))}</small>
    </button>
  );
  const suggest = () => {
    const sc = scoreOf(st, me, f);
    if (sc >= 0 && will > 0) setDeal(demandTerms(st, me, f, will, 0) ?? []);
    else if (will < 0) setDeal(demandTerms(st, f, me, -will + 4, -will) ?? []);
    else setDeal([]);
  };
  return (
    <div class="pact">
      <div class="sub-h" {...tip({ h: '和约', b: '各条款旁的数字为折算的[[warscore|战争分]]。“罢兵之意”为正时，表示对方仍可让步的数额。', g: 'peace' })}><I n="peace" s={12} />和约 <small class="muted">罢兵之意 {sgn(will)}</small></div>
      <div class="pact-col"><span class="lbl">要{facName(st, f)}让出</span>{take.length ? take.map((t) => chip(t, me)) : <span class="muted">无</span>}</div>
      <div class="pact-col"><span class="lbl">本方让出</span>{give.length ? give.map((t) => chip(t, f)) : <span class="muted">无</span>}</div>
      <div class="pact-sum">
        {deal.length ? deal.map((t) => tx(termText(st, t, t.by === me ? f : me))).join(SEMI) : '白和：各守现有地盘'}
        <b class={acc.ok ? 'good' : 'bad'}>{acc.why}</b>
      </div>
      <div class="acts2">
        <button class="mini" onClick={suggest}>按对方底线拟定</button>
        <button class="mini" disabled={!acc.ok} data-sfx="choose" onClick={() => onDone(deal)}>{deal.length ? '提出和约' : '提出白和'}</button>
      </div>
    </div>
  );
}
