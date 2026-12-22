// 右侧详情面板：郡（文明 6 式的七块地）、军团、势力。任何郡、任何势力都能看，本方的才能操作。
import { SummonActs } from './Late';
import { Fragment } from 'preact';
import { useState } from 'preact/hooks';
import { BLDS, IMPS, TERRAIN, UNITS } from '../engine/content';
import { buildOptions, canRelief, canSettle, CENTER_BY_KIND, countyOut, dequeue, enqueue, housingOf, impMax, orderTarget, qName, relief, rush, rushCost, settle, tileYield } from '../engine/econ';
import { goodIncome, priceOf, WONDER_HELP } from '../engine/trade';
import { GOODS, WONDER } from '../engine/tradedata';
import { modsText } from '../engine/mods';
import { COURT, kinAcceptance, marryHouses } from '../engine/court';
import { allyAcceptance, apart, APART, borders, breakAlliance, callToArms, canDeclare, casusBelli, declareWar, gift, makeAlliance, peaceAcceptance, peaceWill, power, setGeneral, setGovernor } from '../engine/diplo';
import { neighbors } from '../engine/map';
import { PEACE, RULES } from '../engine/rules';
import type { Army, BldId, BuildTarget, County, GameState, PeaceTerm, UnitType } from '../engine/types';
import { ageOf, allied, armiesAt, armiesOf, atWar, char, countiesOf, county, enemiesOf, facName, govOf, isFree, junSites, rel, scoreOf, size, wholeJun } from '../engine/util';
import { annex, annexReqs, breakFree, heirCandidates, makeVassal, RANK_NAME, vassalAcceptance } from '../engine/life';
import { attackEstimate, canEnter, defenseEstimate, garrison, mergeArmies, recruitLimit, siteDef, splitArmy } from '../engine/war';
import { armyVisible, friendly, roughBatt, visibleSet } from '../engine/fog';
import { fill, planFill, UNIT_ORDER } from '../engine/muster';
import { demandAt, supplyMap } from '../engine/supply';
import { applyTerms, demandTerms, hasTerm, TERM_NAME, termCost, termsAcceptance, termsFrom, termText } from '../engine/peace';
import { HALT, route, setDest, toStorm } from '../engine/march';

export const KIND_NAME: Record<County['kind'], string> = { seat: '郡治', xian: '县城', pass: '关隘', fort: '营垒', tribe: '部族' };
/** 外国的城邑不叫部族 */
export const kindName = (c: County) => (FAR_SITE.has(c.id) ? '国邑' : KIND_NAME[c.kind]);
import { hostWill, joinHost, leaveHost, lendable, standUp, usurp, usurpOdds } from '../engine/guest';
import { whyWoo, wooCost, wooOdds } from '../engine/woo';
import { borrow, closeMart, incite, inciteOdds, inciteTarget, isTribe, lendable as lendableTribe, borrowCost, MART, martOf, moodOf, openMart, sendHome, TR, whyBorrow, whyIncite, whyMart } from '../engine/tribe';
import { isFar, TRIBE } from '../data/tribes';
import { REALM } from '../data/realms';
import { enfeoff, envoys, fiefOf, fiefTitle, sendTrip, tripAt, tripCost, tripOdds, tripSeasons, tripTo, whyFief, whyTrip } from '../engine/foreign';
import { roadTo } from '../engine/roads';
import { FAR_SITE } from '../data/sites';
import { CityHead } from './City';
import { capitalOf } from './cityart';
import { Act, Bar, Pips, RelBar, Seal, signed, Y } from './common';
import { big, dq, hz, joinSp, men, odds, q, sgn, troop, tx, type Qty } from '../engine/units';
import { tip } from './tip';
import { Face } from './Face';
import { I, RES_COLOR, YIELD_ICON } from './icons';
import { SEMI } from '../i18n/lang';

export type ActFn = (fn: (s: GameState) => void) => void;
const BLD_ICON: Record<BldId, string> = { walls: 'walls', barracks: 'barracks', market: 'market', granary: 'granary', academy: 'academy', office: 'office' };
const TER_GLYPH: Record<string, string> = {
  plain: 'M-6,3h4M2,3h4M-3,-1h6', river: 'M-8,0c3-3 5 3 8 0s5-3 8 0M-8,4c3-3 5 3 8 0s5-3 8 0', hills: 'M-8,4c3-6 6-6 8-2c2-5 6-5 8 0',
  mountain: 'M-8,5L-3,-4L1,2L4,-2L8,5', forest: 'M-5,5v-3M-5,2l-3,0l3-6l3,6zM4,5v-3M4,2l-3,0l3-6l3,6z', marsh: 'M-7,2h5M1,2h6M-4,-2v4M3,-2v4M-1,-3v5',
  coast: 'M-8,0c2-2 4 2 6 0s4-2 6 0s4 2 4 0M-8,4c2-2 4 2 6 0s4-2 6 0s4 2 4 0', steppe: 'M-6,4l1-4l1,4M-1,4l1-5l1,5M4,4l1-4l1,4', desert: 'M-8,4c4-3 8-3 16,0M-4,0c2-1 4-1 6,0',
};

const YQ: Record<string, Qty> = { F: 'grain', P: 'prod', C: 'coin', S: 'sci', iron: 'iron', horse: 'horse', man: 'manpower' };
const YG: Record<string, string> = { F: 'grain', P: 'prod', C: 'coin', S: 'sci', iron: 'iron', horse: 'horse', man: 'manpower' };
function YieldList({ y, sign }: { y: Record<string, number>; sign?: boolean }) {
  return <span class="ylist">{['F', 'P', 'C', 'S', 'iron', 'horse', 'man'].map((k) => [k, sign ? dq(YQ[k], y[k] ?? 0) : q(YQ[k], y[k] ?? 0)] as const).filter(([, v]) => v !== '±0' && v !== '0').map(([k, v]) => <Y key={k} n={YIELD_ICON[k]} v={v} c={RES_COLOR[k]} t={YG[k]} />)}</span>;
}
/** 倍率写成百分比：1.25 → +25% */
const pctUp = (v: number) => { const p = Math.round((v - 1) * 100); return p === 0 ? '±0' : (p > 0 ? '+' : '−') + Math.abs(p) + '%'; };

// —— 七块地的六边形视图 ——
function HexView({ st, c, sel, onSel, worked }: { st: GameState; c: County; sel: number; onSel: (i: number) => void; worked: number[] }) {
  const R = 19, D = R * Math.sqrt(3);
  const pos = (i: number): [number, number] => {
    if (i === 0) return [0, 0];
    const a = ((i - 1) * 60 * Math.PI) / 180;
    return [Math.cos(a) * D, -Math.sin(a) * D];
  };
  const hex = (x: number, y: number) => Array.from({ length: 6 }, (_, k) => { const a = ((60 * k + 30) * Math.PI) / 180; return `${(x + Math.cos(a) * R).toFixed(1)},${(y + Math.sin(a) * R).toFixed(1)}`; }).join(' ');
  return (
    <svg class="hexview" viewBox={`${-D - R - 2} ${-D - R + 2} ${2 * (D + R) + 4} ${2 * (D + R) - 4}`} width="132" height="122">
      {c.tiles.map((t, i) => {
        const [x, y] = pos(i);
        const isW = worked.includes(i);
        return (
          <g key={i} class={'hex' + (sel === i ? ' sel' : '')} onClick={() => onSel(i)}>
            <polygon points={hex(x, y)} fill={i === 0 ? '#E9DCC0' : TERRAIN[t.t].color} />
            {i > 0 && <path d={TER_GLYPH[t.t]} transform={`translate(${x} ${y + 9}) scale(.7)`} fill="none" stroke="#1E1A16" stroke-width="1" opacity=".45" />}
            {i === 0 ? (
              <g transform={`translate(${x - 8} ${y - 10}) scale(.68)`} fill="none" stroke="#1E1A16" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21V9h3v2h3V9h3v2h3V9h3v2h3V9M3 21h18V9M10 21v-4a2 2 0 0 1 4 0v4" /></g>
            ) : t.imp ? (
              <g transform={`translate(${x - 7} ${y - 10}) scale(.58)`} fill="none" stroke="#1E1A16" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><IconPath n={t.imp} /></g>
            ) : null}
            {i > 0 && t.imp && <g transform={`translate(${x} ${y + 7})`}>{Array.from({ length: impMax(c, i, t.imp) }, (_, k) => <circle key={k} cx={(k - (impMax(c, i, t.imp!) - 1) / 2) * 4} cy="0" r="1.4" fill={k < t.lvl ? '#A8322A' : 'none'} stroke="#1E1A16" stroke-width=".6" />)}</g>}
            {i === 0 && <text x={x} y={y + 10} class="hex-seat" text-anchor="middle">{c.seat}</text>}
            {isW && i > 0 && <circle cx={x + 10} cy={y - 9} r="2.6" fill="#2F6B3A" stroke="#F4ECDA" stroke-width=".8" />}
            {c.queue.some((q) => (q.target.kind === 'imp' ? q.target.tile === i : i === 0)) && <circle cx={x - 10} cy={y - 9} r="2.6" fill="#D9A441" stroke="#1E1A16" stroke-width=".6" />}
          </g>
        );
      })}
    </svg>
  );
}
function IconPath({ n }: { n: string }) {
  // 与 icons.tsx 同名图标的简化版，直接画进六边形
  const d: Record<string, string> = {
    farm: 'M3 8l9-4 9 4-9 4zM3 8v8l9 4 9-4V8', pasture: 'M3 12h18M3 17h18M5 9v11M12 9v11M19 9v11', mine: 'M4 8c4-4 12-4 16 0M12 6v15M3 21h6l3-4 3 4h6',
    lumber: 'M12 3l-6 9h4l-4 6h12l-4-6h4zM12 18v3', fishery: 'M3 12c4-6 11-6 15 0-4 6-11 6-15 0zM18 12l3-3v6z', town: 'M3 20V11l5-4 5 4v9M13 20v-7l4-3 4 3v7M2 20h20',
    colony: 'M3 14l9-4 9 4-9 4zM14 3v11M14 3l2 2-2 2',
  };
  return <path d={d[n] ?? ''} />;
}

function optNote(t: BuildTarget, lvl: number) {
  if (t.kind === 'bld') return BLDS[t.b].note;
  if (t.kind === 'wonder') { const W = WONDER[t.w]; return `${W.note}。${W.ancient ? '修缮后' : '建成后'}：${modsText(W.lv[lvl - 1])}。开工先付 ${q('coin', W.coin, true)}，营造时各郡民夫来助（其余郡县工力的 ${Math.round(WONDER_HELP * 100)}%）。见[[wonder|奇观]]。`; }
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
      <span class="info">{c.kind === 'tribe' ? '部众自有酋豪，不奉号令。' : '城中无主，守卒闭门自保。'}</span>
      <Act brush icon="gift" label={on ? '召回使者' : '遣使招抚'} on={on}
        cost={on ? '使者已上路，季末见分晓' : <><I n="prestige" s={10} />{q('prestige', k.prestige)} <I n="coin" s={10} />{q('coin', k.coin)} · {odds(o.p)}</>}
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
  const gain = [m.coin ? `钱 ${dq('coin', m.coin)}` : '', m.horse ? `马 ${dq('horse', m.horse)}` : '', m.iron ? `铁 ${dq('iron', m.iron)}` : ''].filter(Boolean).join(' ');
  return (
    <div class="tribe">
      <div class="tribe-h" {...tip('tribe')}><b class={r.opinion >= 20 ? 'good' : r.opinion <= -10 ? 'bad' : ''}>{moodOf(r.opinion)}</b><span class="info">{d.note}</span></div>
      <div class="acts2 wrap">
        {r.mart === undefined
          ? <Act icon="coin" label="开关互市" cost={<><I n="coin" s={10} />{q('coin', TR.mart.coin)}</>} why={whyMart(st, me, f)} tip={{ g: 'mart', s: `所产：${m.good}`, ok: [`每季 ${gain}`] }} onClick={() => act((s) => openMart(s, me, f))} />
          : <Act icon="coin" label="罢市" cost={gain} on tip={{ g: 'mart', s: `所产：${m.good}` }} onClick={() => act((s) => closeMart(s, me, f))} />}
        <Act icon="flag" label="借兵" cost={<><I n="coin" s={10} />{q('coin', TR.borrow.coin)} · {men(n)}</>} why={whyBorrow(st, me, f)} tip={{ g: 'borrow', s: `可借${men(n)}人，留八季` }} onClick={() => act((s) => borrow(s, me, f))} />
        <Act icon="war" label={e ? `煽其攻${facName(st, e)}` : '煽其犯边'} cost={e ? <><I n="coin" s={10} />{q('coin', TR.incite.coin)} · {odds(inciteOdds(st, me, f))}</> : undefined} why={whyIncite(st, me, f)} tip={{ g: 'incite' }} onClick={() => act((s) => { incite(s, me, f); })} />
      </div>
    </div>
  );
}
/** 外国：遣使、通商、册封、借兵。还没通使的，只能先派人去 */
function ForeignBox({ st, f, act, onLook }: { st: GameState; f: string; act: ActFn; onLook: (id: string) => void }) {
  const [choose, setChoose] = useState(false);
  const me = st.player, d = TRIBE[f], r = rel(st, me, f), R = REALM[f], trip = tripTo(st, me, f);
  if (isTribe(me) || !R) return null;
  const known = r.envoy !== undefined || !apart(st, me, f);
  const road = roadTo(st, me, st.facs[me].capital, st.facs[f].capital), k = tripCost(st, me, f), why = whyTrip(st, me, f), n = tripSeasons(st, me, f);
  // 路上挑三处有名的地方说给人听
  const via = road ? road.path.slice(1, -1).map((id) => county(st, id)).filter((c) => c.kind !== 'xian') : [];
  const show = via.length > 3 ? [via[Math.floor(via.length * 0.35)], via[Math.floor(via.length * 0.65)], via[via.length - 1]] : via;
  const fief = fiefOf(st, f), m = martOf(f);
  const gain = [m.coin ? `钱 ${dq('coin', m.coin)}` : '', m.horse ? `马 ${dq('horse', m.horse)}` : ''].filter(Boolean).join(' ');
  const send = (id?: string) => { setChoose(false); act((s) => { sendTrip(s, me, f, id); }); };
  return (
    <div class="tribe">
      <div class="tribe-h far" {...tip('foreign')}>
        <b class={!known ? '' : r.opinion >= 20 ? 'good' : r.opinion <= -10 ? 'bad' : ''}>{known ? moodOf(r.opinion) : APART}</b>
        {fief && <span class="fief">{fief === me ? fiefTitle(st, me, f) : `受${facName(st, fief)}册封`}</span>}
        <span class="info">{d.note}</span>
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
          ? <Act icon="coin" label="开关互市" cost={<><I n="coin" s={10} />{q('coin', TR.mart.coin)}</>} why={whyMart(st, me, f)} tip={{ g: 'mart', s: `所产：${m.good}`, ok: [`每季 ${gain}`, `${R.boon.label}：${modsText(R.boon.mods)}`] }} onClick={() => act((s) => openMart(s, me, f))} />
          : <Act icon="coin" label="罢市" cost={gain} on tip={{ g: 'mart', s: `所产：${m.good}`, ok: [`${R.boon.label}：${modsText(R.boon.mods)}`] }} onClick={() => act((s) => closeMart(s, me, f))} />)}
        {known && fief !== me && <Act brush icon="legit" label="册封" cost={R.wang ? fiefTitle(st, me, f) : undefined} why={whyFief(st, me, f)} tip={{ g: 'fief' }} onClick={() => act((s) => enfeoff(s, me, f))} />}
        {known && R.lend && <Act icon="flag" label="借兵" cost={<><I n="coin" s={10} />{q('coin', borrowCost(f))} · {men(lendableTribe(st, f))}</>} why={whyBorrow(st, me, f)} tip={{ g: 'borrow', s: `可借${men(lendableTribe(st, f))}人，留八季` }} onClick={() => act((s) => borrow(s, me, f))} />}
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
      <Act icon="peace" label="辞行" cost="还城，领本部兵马离去" tip={{ g: 'guest', h: '辞行' }} onClick={() => act((s) => leaveHost(s, me))} />
      <Act icon="war" label="据城自立" cost={<><I n="legit" s={10} />−{q('legit', 8)}</>} tip={{ g: 'guest', h: '据城自立' }} onClick={() => act((s) => { standUp(s, me); })} />
      <Act icon="swords" label="反客为主" cost={u.why ? undefined : <>{odds(u.p)} <I n="legit" s={10} />−{q('legit', 15)}</>} why={u.why} tip={{ g: 'usurp', rows: pctRows(u.parts), b: u.sites.length ? `可取${u.sites.map((id) => county(st, id).name).join('、')}` : undefined }} onClick={() => act((s) => { usurp(s, me); })} />
    </>;
  }
  if (F.overlord || F.court || countiesOf(st, me).length > 1) return null;
  const w = hostWill(st, f, me);
  const site = lendable(st, f, me);
  return <Act icon="hall" label="投奔" cost={w.ok ? (countiesOf(st, me).length ? '带城归附，替他办差' : site ? `借${site.name}屯驻` : '随军安置') : undefined} why={w.ok ? null : w.why} tip={{ g: 'guest', h: '投奔', ok: w.ok ? [w.why] : undefined }} onClick={() => act((s) => joinHost(s, me, f))} />;
}
export function CountyPanel({ st, id, act, onFac, onArmy, onCounty, onClose, onMuster }: { st: GameState; id: string; act: ActFn; onFac: (f: string) => void; onArmy: (id: string) => void; onCounty: (id: string) => void; onClose: () => void; onMuster: (at: string) => void }) {
  const c = county(st, id);
  const me = st.player;
  const mine = c.owner === me;
  const o = countyOut(st, c);
  const [tile, setTile] = useState(0);
  const t = c.tiles[tile];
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
  const opts = buildOptions(st, c, tile);
  const ty = tileYield(st, c, tile);
  const wonderHelp = c.queue.some((q) => q.target.kind === 'wonder') ? WONDER_HELP * Math.max(0, countiesOf(st, c.owner).reduce((a, x) => a + (x === c ? 0 : countyOut(st, x).P), 0)) : 0;
  const wonders = Object.entries(c.wonders ?? {}).filter(([w, lv]) => lv > 0 && WONDER[w]);
  const freeChars = st.chars.filter((x) => x.fac === me && x.status === 'active' && (isFree(st, x.id) || x.id === c.governor) && x.id !== F.ruler).sort((a, b) => b.pol - a.pol);
  return (
    <div class="side">
      <CityHead st={st} c={c}>
        <button class="seal-btn" onClick={() => c.owner !== 'none' && onFac(c.owner)} {...tip({ h: facName(st, c.owner), b: '点开看这一家。' })}><Seal st={st} f={c.owner} s={22} /></button>
        <div class="side-t"><b>{c.name}</b><span>{kindName(c)}{c.kind === 'tribe' ? ` · ${c.zhou}` : c.kind === 'seat' ? ` · ${c.zhou} · 治${c.seat}` : ` · 属${c.junName} · ${c.zhou}`}{st.facs[c.owner]?.capital === c.id ? ' · 治所' : ''}{c.core !== c.owner && c.core !== 'none' ? ` · 原属${facName(st, c.core)}` : ''}</span></div>
        <button class="x" onClick={onClose} aria-label="关闭"><I n="close" /></button>
      </CityHead>
      <div class="side-b">
        <div class="statrow">
          <Y n="pop" v={`${q('pop', c.pop)}/${q('pop', housingOf(st, c))}`} t={{ h: '人口', s: `${q('pop', c.pop, true)}，上限 ${q('pop', housingOf(st, c), true)}`, g: 'pop' }} />
          <span class="y" {...tip({ h: '民心', s: `${Math.round(c.order)}，趋向 ${Math.round(ot.v)}`, rows: ot.parts.map((p) => [p.label, sgn(p.v), p.v < 0 ? 'bad' : 'good']), g: 'order' })}><I n="order" s={12} />{Math.round(c.order)}<Bar v={c.order} w={26} /></span>
          <Y n="shield" v={men(garrison(st, c))} t={{ h: '守备', s: `${men(garrison(st, c))}人`, g: 'garrison' }} />
          <span class="y" {...tip({ h: '城墙', s: `${hz(c.blds.walls ?? 0)}级`, g: 'walls' })}><I n="walls" s={12} /><Pips n={c.blds.walls ?? 0} max={3} /></span>
          {sdef > 1 && <span class="y" {...tip('pass')}><I n="shield" s={12} />+{Math.round((sdef - 1) * 100)}%</span>}
          {c.siege && c.siege.p > 0 && <span class="y bad" {...tip({ h: '被围', s: `围城 ${Math.round(c.siege.p * 100)}%`, g: 'siege' })}><I n="swords" s={12} />{Math.round(c.siege.p * 100)}%</span>}
        </div>
        <div class="statrow yields"><YieldList y={yNet} sign /></div>
        {(c.good || wonders.length > 0) && (
          <div class="statrow goodsrow">
            {c.good && <span class="y good-chip" style={{ borderColor: GOODS[c.good].color }} {...tip({ h: `特产 · ${GOODS[c.good].name}`, s: `行情 ${priceOf(st, c.good)}`, b: `${GOODS[c.good].note}。占有产地即得：${modsText(GOODS[c.good].mods)}。`, g: 'goods' })}><I n={GOODS[c.good].icon} s={12} />{GOODS[c.good].name}<small>{dq('coin', goodIncome(st, c))}钱</small></span>}
            {wonders.map(([w, lv]) => <span key={w} class="y wonder-chip" {...tip({ h: WONDER[w].name, b: `${WONDER[w].note}。${modsText(WONDER[w].lv[Math.min(lv, WONDER[w].lv.length) - 1])}。`, g: 'wonder' })}><I n="wonder" s={12} />{WONDER[w].name}{WONDER[w].ancient && lv > 1 ? '（修缮）' : ''}</span>)}
          </div>
        )}
        {(() => {
          const sm = supplyMap(st, me).get(c.id);
          const raided = c.raided && c.raided > st.turn;
          return <>
            {sm && <div class="statrow" {...tip({ h: '粮道', s: `此地可养${men(sm.cap)}人`, rows: [['就地', men(sm.local) + '人', ''], ['粮道转运', men(sm.cap - sm.local) + '人', ''], ...(sm.hops < 99 ? [['离粮源', `${hz(sm.hops)}程`, ''] as [string, string, '']] : [])], g: 'supply' })}>
              <span class="y"><I n="cart" s={12} />可养{men(sm.cap)}人</span>
              {raided && <span class="y bad">粮道被劫</span>}
            </div>}
          </>;
        })()}
        {jun.length > 1 && (
          <div class="junrow" {...tip({ g: 'whole_jun', ok: whole ? ['已全郡归一'] : undefined })}>
            <span class={'lbl' + (whole ? ' good' : '')}>{c.junName}{whole ? ' ✓' : ''}</span>
            {jun.map((x) => <a key={x.id} class={x.id === c.id ? 'on' : ''} onClick={() => x.id !== c.id && onCounty(x.id)}><Seal st={st} f={x.owner} s={10} />{x.name}</a>)}
          </div>
        )}
        {c.owner === 'none' && <WooBox st={st} c={c} act={act} />}
        <div class="hexwrap">
          <HexView st={st} c={c} sel={tile} onSel={setTile} worked={o.worked} />
          <div class="hexinfo">
            <div class="hexinfo-h">{tile === 0 ? `${c.kind === 'seat' ? '郡城' : c.kind === 'tribe' && !FAR_SITE.has(c.id) ? '部落' : kindName(c)} · ${c.seat}` : `${TERRAIN[t.t].name}${t.imp ? ` · ${IMPS[t.imp].name} ${t.lvl} 级` : ''}`}</div>
            <div class="hexinfo-y"><YieldList y={tile === 0 ? CENTER_BY_KIND[c.kind] as Record<string, number> : ty} /></div>
            {tile === 0 ? (
              <div class="blds">{(Object.keys(BLDS) as BldId[]).map((b) => <span key={b} class={'bld' + (c.blds[b] ? ' on' : '')} {...tip({ h: BLDS[b].name, s: c.blds[b] ? `${hz(c.blds[b]!)}级` : '未修', b: tx(BLDS[b].note) })}><I n={BLD_ICON[b]} s={13} />{c.blds[b] ? <Pips n={c.blds[b]!} max={BLDS[b].max} /> : null}</span>)}</div>
            ) : (
              <div class="info" {...tip('tiles')}>{o.worked.includes(tile) ? '有人耕作' : '无人耕作'}{TERRAIN[t.t].def ? ` · 守方 +${Math.round(TERRAIN[t.t].def * 100)}%` : ''}</div>
            )}
          </div>
        </div>
        {mine && (
          <div class="opts">
            {opts.map((op) => {
              const per = op.target.kind === 'imp' ? IMPS[op.target.imp].per : null;
              return (
                <button key={op.name} class={'opt' + (op.target.kind === 'wonder' ? ' opt-w' : '')} data-sfx="build" disabled={!op.ok || c.queue.length >= RULES.queueMax} onClick={() => act((s) => { enqueue(s, county(s, id), op.target); })} {...tip({ h: op.name, s: `工 ${q('prod', op.cost)}${op.coin ? `，钱 ${q('coin', op.coin, true)}` : ''}`, b: tx(optNote(op.target, op.lvl)), why: op.why ? [op.why] : c.queue.length >= RULES.queueMax ? ['营建已排满三项'] : undefined })}>
                  <I n={op.target.kind === 'bld' ? BLD_ICON[op.target.b] : op.target.kind === 'wonder' ? 'wonder' : op.target.imp} s={15} />
                  <span class="opt-n">{op.name}<small>{op.ok && op.lvl > 1 && op.target.kind !== 'wonder' ? ` ${op.lvl}级` : ''}</small></span>
                  <span class="opt-y">{per ? <YieldList y={per as Record<string, number>} sign /> : <small>{op.target.kind === 'bld' ? tx(BLDS[op.target.b].note.split('，')[0]) : op.target.kind === 'wonder' ? modsText(WONDER[op.target.w].lv[op.lvl - 1]) : ''}</small>}</span>
                  <span class="opt-c"><I n="prod" s={11} />{q('prod', op.cost)}{op.coin ? <> <I n="coin" s={11} />{q('coin', op.coin)}</> : null}</span>
                </button>
              );
            })}
          </div>
        )}
        {c.queue.length > 0 && (
          <div class="queue">
            {c.queue.map((qq, i) => (
              <div key={i} class="qi">
                <I n={qq.target.kind === 'bld' ? BLD_ICON[qq.target.b] : qq.target.kind === 'wonder' ? 'wonder' : qq.target.imp} s={13} />
                <span class="qi-n">{qName(qq.target, c)}</span>
                <Bar v={qq.done} max={qq.cost} tone="#7A5230" w={50} />
                {(() => { const p = o.P + (qq.target.kind === 'wonder' ? wonderHelp : 0); return <span class="qi-t" {...tip({ h: '工期', s: `每季工力 ${q('prod', p)}`, rows: qq.target.kind === 'wonder' ? [['本城', q('prod', o.P), ''], ['各郡民夫', q('prod', wonderHelp), '']] : undefined, g: 'build' })}>{p > 0 ? `${hz(Math.max(1, Math.ceil((qq.cost - qq.done) / p)))}季` : '—'}</span>; })()}
                {mine && i === 0 && <button class="mini" data-sfx="coin" disabled={F.coin < rushCost(c)} onClick={() => act((s) => { rush(s, county(s, id)); })} {...tip({ h: '赶工', s: `花钱 ${q('coin', rushCost(c), true)}，即刻完工`, why: F.coin < rushCost(c) ? ['钱不足'] : undefined })}><I n="coin" s={11} />{q('coin', rushCost(c))}</button>}
                {mine && <button class="mini ghost" onClick={() => act((s) => { dequeue(s, county(s, id), i); })} aria-label="取消" {...tip(qq.target.kind === 'wonder' ? { h: '撤下营造', b: '退还开工钱，已用的工不退。' } : { h: '撤下' })}><I n="close" s={10} /></button>}
              </div>
            ))}
          </div>
        )}
        {mine && (
          <div class="acts2">
            <Act brush icon="relief" label="赈济" cost={<><I n="grain" s={10} />{q('grain', RULES.reliefGrain)} → 民心 +{RULES.reliefOrder}</>} why={canRelief(st, c)} tip="relief" onClick={() => act((s) => relief(s, county(s, id)))} />
            <Act brush icon="settle" label="募民" cost={<><I n="grain" s={10} />{q('grain', RULES.settleGrain)} <I n="coin" s={10} />{q('coin', RULES.settleCoin)} → 人口 +{q('pop', 1)}</>} why={canSettle(st, c)} tip="settle" onClick={() => act((s) => settle(s, county(s, id)))} />
          </div>
        )}
        {mine && (
          <div class="recruit">
            <span class="lbl" {...tip('muster')}><I n="man" s={12} />征兵</span>
            <button class="mini" disabled={!!(c.siege && c.siege.p > 0)} onClick={() => onMuster(c.id)} {...tip({ h: '在此集结', b: '打开军务，按[[template|编制]]征兵，在本郡成军。', why: c.siege && c.siege.p > 0 ? ['城被围，不能集结'] : undefined })}><I n="barracks" s={13} />在此集结</button>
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
            ) : <span class="info" {...tip({ h: '无主之地', b: '派兵进攻即可占领，无需宣战。' })}>无主之地 · 守备{men(garrison(st, c))}人</span>}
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
            <tr><td>民心与太守</td><td>{pctUp(o.mult)}</td></tr>
            <tr><td>人口口粮</td><td class="bad">{dq('grain', -o.food)}</td></tr>
            <tr><td>生息</td><td>{Math.round(c.growth)} / {RULES.growthBase + RULES.growthPerPop * c.pop}</td></tr>
          </tbody></table>
        </details>
      </div>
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
  const kin = others.filter((x) => x.aux?.of === a.aux?.of); // 番兵自成一营，不与本部合兵
  const F = st.facs[a.fac];
  const gens = st.chars.filter((x) => x.fac === me && x.status === 'active' && (isFree(st, x.id) || x.id === a.gen || x.id === F.ruler)).sort((x, y) => y.lead - x.lead);
  const moves = mine ? neighbors(a.loc).map((nid) => ({ c: county(st, nid), how: canEnter(st, a, nid) })).filter((x) => x.how) : [];
  const ord = a.order.k === 'hold' ? '固守' : `${a.order.k === 'attack' ? '进攻' : '移往'}${county(st, a.order.to).name}`;
  const path = mine && a.dest ? route(st, a, a.dest) : null;
  return (
    <div class="side">
      <div class="side-h">
        <Seal st={st} f={a.fac} s={22} />{g && <Face st={st} ch={g} s={32} />}
        <div class="side-t"><b>{g ? g.name : '无主将'}{g && F.ruler === g.id ? '（主公）' : ''}</b><span>驻 <a onClick={() => onCounty(a.loc)}>{loc.name}</a> · {facName(st, a.fac)}</span></div>
        <button class="x" onClick={onClose} aria-label="关闭"><I n="close" /></button>
      </div>
      <div class="side-b">
        <div class="statrow big">
          <Y n="inf" v={men(a.inf)} t="inf" s={15} /><Y n="arc" v={men(a.arc)} t="arc" s={15} /><Y n="cav" v={men(a.cav)} t="cav" s={15} />
          <span class="y" {...tip('ying')}><b>{men(n)}</b>人</span>
        </div>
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
        {a.aux && <div class="info" {...tip('borrow')}><I n="flag" s={12} /> {facName(st, a.aux.of)}借来的番兵{mine ? (a.aux.until > st.turn ? `，余${hz(a.aux.until - st.turn)}季归部` : '，期满待归') : ''}</div>}
        {mine && (a.dest
          ? <div class="info march-info" {...tip('march')}><I n="flag" s={12} /> 远行往<a onClick={() => onCounty(a.dest!)}>{county(st, a.dest).name}</a>{path ? ` · 余${hz(path.length)}程` : ''}{path && toStorm(st, me, path).length ? `，须破${hz(toStorm(st, me, path).length)}城` : ''}{a.halt ? `（${HALT[a.halt]}）` : ''}</div>
          : <div class="info" {...tip('march')}>在地图上点远处一城，可命此军前往。</div>)}
        {mine && moves.length > 0 && (
          <div class="moves">
            {moves.map(({ c, how }) => {
              const att = how === 'attack' ? attackEstimate(st, [a, ...st.armies.filter((x) => x.fac === me && x.id !== a.id && x.order.k === 'attack' && x.order.to === c.id)], c) : 0;
              const def = how === 'attack' ? Math.max(0.3, defenseEstimate(st, c, me)) : 1;
              const r = att / def;
              const on = a.order.k !== 'hold' && a.order.to === c.id;
              return (
                <button key={c.id} class={'mv ' + how + (on ? ' on' : '')} onClick={() => act((s) => { const x = s.armies.find((y) => y.id === id); if (x) { x.order = { k: how!, to: c.id }; x.dest = undefined; x.halt = undefined; } })} {...tip(how === 'attack' ? { h: `攻${c.name}`, rows: [['我军战力', String(Math.round(att * 10)), ''], ['守军战力', String(Math.round(def * 10)), '']], g: 'power' } : { h: `移往${c.name}` })}>
                  <I n={how === 'attack' ? 'swords' : 'arrow'} s={12} />{c.name}
                  {how === 'attack' && <small class={r >= 1.15 ? 'good' : r >= 0.9 ? '' : 'bad'}>{c.owner === 'none' ? '无主 · ' : ''}{r >= 1.5 ? '我众敌寡' : r >= 1.15 ? '我军占优' : r >= 0.9 ? '势均力敌' : '敌强我弱'}</small>}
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
            {kin.length > 0 && <Act icon="merge" label="合兵" cost={`并同郡${hz(kin.length)}军`} tip={{ h: '合兵', b: '把同郡的本方军团并入此军。' }} onClick={() => act((s) => { const x = s.armies.find((y) => y.id === id)!; for (const o of s.armies.filter((y) => y.loc === x.loc && y.fac === x.fac && y.id !== id)) mergeArmies(s, x, o); })} />}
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
              return <button key={t.id} class="mini rec" disabled={!!p.why} onClick={() => act((s) => { const x = s.armies.find((y) => y.id === id); if (x) fill(s, x, t); })} {...tip({ h: `按「${t.name}」补满`, s: p.n ? `从全境征${men(p.n)}人补入` : '已满编', why: p.why ? [p.why] : undefined })}>
                <b>{t.name}</b><small>{add ? `+${add}` : '已满编'}{p.cost.coin ? <> <I n="coin" s={9} />{q('coin', p.cost.coin)}</> : null}</small>
              </button>;
            })}
          </div>
        )}
        {others.length > 0 && <div class="herearmies">{others.map((o) => <button key={o.id} class="mini" onClick={() => onArmy(o.id)}>{char(st, o.gen)?.name ?? '无主将'} {men(size(o))}人</button>)}</div>}
        {!mine && <div class="info" {...tip('power')}>{atWar(st, me, a.fac) ? '敌军 · ' : ''}守此地战力约 {Math.round(defenseEstimate(st, loc, me) * 10)}</div>}
      </div>
    </div>
  );
}

// —— 势力 ——
export function FacPanel({ st, f, act, onCounty, onLook, onChar, onClose }: { st: GameState; f: string; act: ActFn; onCounty: (id: string) => void; onLook: (id: string) => void; onChar: (id: string) => void; onClose: () => void }) {
  const [deal, setDeal] = useState<PeaceTerm[] | null>(null);
  const F = st.facs[f];
  if (!F) return null;
  const me = st.player;
  const self = f === me;
  const remote = !self && apart(st, me, f); // 远在天边，还说不上话
  const abroad = isFar(f) && !borders(st, me, f); // 通了使，还隔着千山万水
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
  const cb = self ? null : casusBelli(st, me, f);
  const subs = Object.values(st.facs).filter((o) => o.alive && o.overlord === f);
  const heir = ruler ? heirCandidates(st, f, ruler.id)[0] : undefined;
  const va = !self && F.alive && !F.overlord ? vassalAcceptance(st, me, f) : null;
  const ar = F.overlord === me ? annexReqs(st, me, f) : null;
  const ka = !self && F.alive && !r.war && !r.kin ? kinAcceptance(st, f, me) : null;
  return (
    <div class="side">
      <CityHead key={f} st={st} c={capitalOf(st, f)}>
        <Seal st={st} f={f} s={24} />{ruler && <Face st={st} ch={ruler} s={32} onClick={() => onChar(ruler.id)} />}
        <div class="side-t"><b>{F.name}{F.rank ? <small class="rank">{RANK_NAME[F.rank]}</small> : null}</b><span>{ruler ? <>{isFar(f) ? '国主' : isTribe(f) ? '首领' : '主公'} <a onClick={() => onChar(ruler.id)}>{ruler.name}</a>（{ageOf(st, ruler)} 岁）</> : ''} · 治所 <a onClick={() => onCounty(F.capital)}>{county(st, F.capital).name}</a>{isFar(f) ? ' · 外国' : isTribe(f) ? ' · 部族' : F.minor ? ' · 小势力' : ''}</span></div>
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
            {r.war && <span class="y" {...tip('warscore')}>战争分 {sgn(scoreOf(st, me, f))}</span>}
            {!remote && <span class="y" {...tip({ h: '军力对比', b: '我方军力是对方的几成：营数、士气、郡数折算。' })}>军力 我/彼 {Math.round((power(st, me) / Math.max(1, power(st, f))) * 100)}%</span>}
            {r.hostage && r.hostage.until > st.turn && <span class="y" {...tip('hostage')}><I n="person" s={12} />{char(st, r.hostage.ch)?.name}在{facName(st, r.hostage.by)}为质（{hz(r.hostage.until - st.turn)}季）</span>}
          </div>
        )}
        {!self && r.war && deal && <PeaceDeal st={st} f={f} deal={deal} setDeal={setDeal} onDone={(terms) => { act((s) => applyTerms(s, me, f, terms)); setDeal(null); }} />}
        {!self && F.alive && isFar(f) && !r.war && <ForeignBox st={st} f={f} act={act} onLook={onLook} />}
        {!self && F.alive && isTribe(f) && !isFar(f) && !r.war && <TribeBox st={st} f={f} act={act} />}
        {!self && F.alive && !remote && (
          <div class="acts2 wrap">
            {!r.war && !abroad && <Act icon="war" label="宣战" sfx="war" cost={cb ? `名正：${cb}` : <>师出无名 <I n="legit" s={10} />−{q('legit', RULES.declareLegitCost)}</>} why={dw} tip={{ g: cb ? 'war' : 'cb', s: cb ? `出师之名：${cb}` : '师出无名' }} onClick={() => act((s) => declareWar(s, me, f))} />}
            {r.war && <Act icon="peace" label={deal ? '收起和约' : '议和'} why={pa && pa.why === '朝廷与叛逆势不两立' ? pa.why : null} tip="peace" onClick={() => setDeal(deal ? null : [])} />}
            {!r.war && !r.ally && !abroad && <Act icon="ally" label="结盟" why={aa?.ok ? null : aa?.why} tip={{ g: 'ally', ok: aa?.ok ? [aa.why] : undefined }} onClick={() => act((s) => makeAlliance(s, me, f))} />}
            {r.ally && <Act icon="close" label="断盟" cost={<><I n="prestige" s={10} />−{q('prestige', 10)}</>} tip={{ h: '断盟', b: '名望受损，对方好感 −40。' }} onClick={() => act((s) => breakAlliance(s, me, f))} />}
            <Act icon="gift" label="赠礼" cost={<><I n="coin" s={10} />{q('coin', RULES.giftCoin)}</>} why={st.facs[me].coin < RULES.giftCoin ? '钱不足' : null} tip="gift" onClick={() => act((s) => { gift(s, me, f); })} />
            {ka && <Act brush icon="order" label="联姻" cost={<><I n="coin" s={10} />{q('coin', COURT.kin.coin)}</>} why={st.facs[me].coin < COURT.kin.coin ? '钱不足' : ka.ok ? null : ka.why} tip="kin" onClick={() => act((s) => marryHouses(s, me, f))} />}
            {va && !abroad && <Act icon="county" label="劝其归附" why={va.ok ? null : va.why} tip={{ g: 'vassal', ok: va.ok ? [va.why] : undefined }} onClick={() => act((s) => makeVassal(s, me, f))} />}
            {!abroad && !isTribe(f) && !F.court && F.overlord !== me && <SummonActs st={st} f={f} act={act} />}
            {F.overlord === me && <Act brush icon="merge" label="吞并" cost={<><I n="prestige" s={10} />{q('prestige', 30)}</>} why={ar} tip="annex" onClick={() => act((s) => annex(s, me, f))} />}
            {!abroad && <GuestActs st={st} f={f} act={act} />}
            {st.facs[me].overlord === f && !st.facs[me].guest && <Act icon="war" label="自立" tip={{ h: '举兵自立', b: '与宗主开战，摆脱附庸身份。' }} onClick={() => act((s) => breakFree(s, me))} />}
            {r.ally && enemiesOf(st, me).filter((e) => !atWar(st, f, e)).map((e) => (
              <Act key={e} icon="swords" label={`请其攻${facName(st, e)}`} tip="calltoarms" onClick={() => act((s) => { const res = callToArms(s, me, f, e); if (!res.ok) s.log.unshift({ turn: s.turn, text: `${facName(s, f)}：${res.why}` }); })} />
            ))}
          </div>
        )}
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
    <div class="deal">
      <div class="sub-h" {...tip({ h: '和约', b: '各条款旁的数字是折合的[[warscore|战争分]]。“罢兵之意”为正，表示对方还肯让出这么多。', g: 'peace' })}><I n="peace" s={12} />和约 <small class="muted">罢兵之意 {sgn(will)}</small></div>
      <div class="deal-col"><span class="lbl">要{facName(st, f)}让出</span>{take.length ? take.map((t) => chip(t, me)) : <span class="muted">无</span>}</div>
      <div class="deal-col"><span class="lbl">我方让出</span>{give.length ? give.map((t) => chip(t, f)) : <span class="muted">无</span>}</div>
      <div class="deal-sum">
        {deal.length ? deal.map((t) => tx(termText(st, t, t.by === me ? f : me))).join(SEMI) : '白和：各守现有地盘'}
        <b class={acc.ok ? 'good' : 'bad'}>{acc.why}</b>
      </div>
      <div class="acts2">
        <button class="mini" onClick={suggest}>按对方底线拟一份</button>
        <button class="mini" disabled={!acc.ok} data-sfx="choose" onClick={() => onDone(deal)}>{deal.length ? '提出和约' : '提出白和'}</button>
      </div>
    </div>
  );
}
