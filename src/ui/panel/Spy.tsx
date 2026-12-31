// 眼线：在一国经营得多深、由谁主持、眼下能拿来办什么事。势力面板和计策页用的是同一块（RingBox）。
// 一块里至多摊开一层：派谁去、宣称哪一郡、煽动哪一城，点了按钮才出来。
import { RIOT, SPY } from '../../engine/core/rules';
import type { FacId, GameState } from '../../engine/core/types';
import { hz, q, sgn } from '../../engine/core/units';
import { atWar, char, facName } from '../../engine/core/util';
import { borders, power } from '../../engine/world/facts';
import { GUEST, inside, ringIn, ringsInto, sees, whisper } from '../../engine/world/ring';
import { waryOf } from '../../engine/world/wary';
import { agentName, agents, forge, forgeables, forgeCost, recallSpy, ringRate, riskOf, sendSpy, setGuard, smear, smeared, spiesOut, spyMost, stir, stirables, whyForge, whyNever, whySmear, whySpy, whyStir } from '../../engine/realm/spy';
import { Face } from '../kit/Face';
import { Act, Seal } from '../kit/common';
import { I } from '../kit/icons';
import { tip, type TipData } from '../kit/tip';
import type { ActFn } from '../state/live';
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';

type Row = [string, string, 'good' | 'bad' | ''];
const pct = (v: number) => `${v > 0 ? '+' : ''}${Math.round(v * 100)}%`;
/** 深浅条：竖线在二十处，过了线便看得见其军情 */
const Depth = ({ n, w = 64 }: { n: number; w?: number }) => <span class="dread" style={{ width: `${w}px` }}><i style={{ width: `${n}%`, background: n >= SPY.see ? '#40566B' : '#8A7F6A' }} /><b style={{ left: `${SPY.see}%` }} /></span>;

/** 眼线多深、每季长几分、有什么用、会不会露馅 */
function ringTip(st: GameState, f: FacId): TipData {
  const me = st.player, r = ringIn(st, me, f), { v, parts } = ringRate(st, me, f), cold = (r?.cold ?? 0) - st.turn, p = riskOf(st, me, f), n = r?.n ?? 0;
  return {
    h: '眼线', s: `${facName(st, f)}境内，深度 ${Math.round(n)}`, g: 'spy',
    rows: [
      ...parts.map((x): Row => [x.label, sgn(x.v), x.v < 0 ? 'bad' : 'good']), ...(parts.length > 1 ? [['每季合计', sgn(v), v < 0 ? 'bad' : 'good'] as Row] : []),
      ...(p ? [['每季事泄之险', pct(p).slice(1), 'bad'] as Row] : []),
      ...(n >= 5 ? [['围城速度', pct(inside(st, me, f)), 'good'], ['计策胜算', pct(whisper(st, me, f)), 'good']] as Row[] : []),
    ],
    ok: sees(st, me, f) ? ['其兵力与军队所在，皆可得知'] : undefined,
    why: cold > 0 ? [`事泄未久，${hz(cold)}季之内不再增长`] : undefined,
  };
}

/** 挑人：赋闲而多谋的几位，外加门客，长得快的在前 */
function Agents({ st, f, onPick }: { st: GameState; f: FacId; onPick: (id?: string) => void }) {
  const me = st.player;
  return (
    <div class="chips envoys">
      {[...agents(st, me), undefined].map((c) => ({ c, ...ringRate(st, me, f, c?.id ?? GUEST) })).sort((a, b) => b.v - a.v).map(({ c, v, parts }) => (
        <button key={c?.id ?? GUEST} class="chip btnchip" data-agent={c?.id ?? GUEST} onClick={() => onPick(c?.id)} {...tip({ h: c?.name ?? '门客', s: `每季 ${sgn(v)}`, rows: parts.map((x): Row => [x.label, sgn(x.v), x.v < 0 ? 'bad' : 'good']), b: c ? '经营期间不能兼任他职；一旦事泄，可能被对方擒获。' : '募集无名之士主持其事，不占用本方人物。' })}>
          {c ? <Face st={st} ch={c} s={18} /> : null}{c?.name ?? '门客'}<small>{`每季 ${sgn(v)}`}</small>
        </button>
      ))}
    </div>
  );
}

/** 一国一块。onFac：列在计策页里时写明是哪一家；extra：另外并排放的按钮 */
export function RingBox({ st, f, act, onFac, extra }: { st: GameState; f: FacId; act: ActFn; onFac?: (f: FacId) => void; extra?: ComponentChildren }) {
  const [open, setOpen] = useState<'' | 'who' | 'jun' | 'city'>(''), flip = (x: typeof open) => setOpen(open === x ? '' : x);
  const me = st.player, r = ringIn(st, me, f), n = r?.n ?? 0, rate = ringRate(st, me, f).v, cold = Math.max(0, (r?.cold ?? 0) - st.turn), spy = !r?.by && !whyNever(st, me, f);
  const k = forgeCost(st, me), jun = r ? whyForge(st, me, f) : '', city = r ? whyStir(st, me, f) : '', word = r ? whySmear(st, me, f) : '';
  const go = (fn: (s: GameState) => void) => { setOpen(''); act(fn); };
  return (
    <div class="wbox ringb" data-ring={f}>
      {(r || onFac) && <div class="wrow">
        {onFac && <a class="rg-n" onClick={() => onFac(f)}><Seal st={st} f={f} s={16} />{facName(st, f)}</a>}
        {r && <span class="y" {...tip(ringTip(st, f))}><I n="eye" s={12} />眼线 <Depth n={n} /> {Math.round(n)}</span>}
        {r && <span class={rate < 0 || cold ? 'bad' : ''}>{cold ? `事泄，${hz(cold)}季内不再增长` : `每季 ${sgn(rate)}`}</span>}
        {r && <span class={r.by ? 'muted' : 'bad'}>{r.by === GUEST ? '门客主持' : r.by ? `${agentName(st, r.by)}主持` : '无人主持，逐季消散'}</span>}
      </div>}
      <div class="acts2 wrap">
        {spy && <Act icon="eye" label={r ? '另遣细作' : '遣细作'} on={open === 'who'} cost={<><I n="coin" s={10} />{q('coin', SPY.coin)}</>} why={whySpy(st, me, f)} tip="spy" onClick={() => flip('who')} />}
        {r && <Act icon="ledger" label="造作名目" on={open === 'jun'} cost={`耗眼线 ${k}`} why={jun} tip="forge" onClick={() => flip('jun')} />}
        {r && <Act icon="order" label="煽动民变" on={open === 'city'} cost={`耗眼线 ${SPY.stir}`} why={city} tip={{ h: '煽动民变', b: `择其一城散布流言：[[riot|民变]] +${SPY.riot}，民心 −${SPY.order}。民心低于 ${RIOT.at} 之城，民变将继续累积，满 100 即起事。治所与被围之城不在此列。` }} onClick={() => flip('city')} />}
        {r && <Act icon="report" label="伪造边报" cost={`耗眼线 ${SPY.smear}`} why={word} onClick={() => go((s) => { smear(s, me, f); })}
          tip={{ h: '伪造边报', b: `称其将大举用兵，使与之接壤的各方对其[[wary|戒心]] +${SPY.dread}。同一方须隔${hz(SPY.smearGap)}季方可再用。`, rows: smeared(st, me, f).slice(0, 8).map((x): Row => { const v = waryOf(st, f, x); return [facName(st, x), `${Math.round(v)} → ${Math.round(Math.min(100, v + SPY.dread))}`, '']; }) }} />}
        {r?.by && <Act icon="close" label="召回" tip={{ h: '召回', b: `主持者归还赋闲，眼线无人经营，每季 −${SPY.rot}。` }} onClick={() => go((s) => recallSpy(s, me, f))} />}
        {extra}
      </div>
      {open === 'who' && spy && <Agents st={st} f={f} onPick={(id) => go((s) => { sendSpy(s, me, f, id); })} />}
      {open === 'jun' && !jun && <div class="chips">{forgeables(st, me, f).slice(0, 8).map((x) => (
        <button key={x.jun} class="chip btnchip" data-jun={x.jun} onClick={() => go((s) => { forge(s, me, f, x.jun); })} {...tip({ h: `宣称${x.name}`, s: `耗眼线 ${k}`, b: `对方据有其中${hz(x.L.length)}处：${x.L.map((c) => c.name).join('、')}。` })}><I n="flag" s={11} />{x.name}<small>{hz(x.L.length)}处</small></button>
      ))}</div>}
      {open === 'city' && !city && <div class="chips">{stirables(st, f).slice(0, 8).map((c) => {
        const a = Math.round(c.riot ?? 0), b = Math.min(100, a + SPY.riot), o = Math.max(0, c.order - SPY.order), grows = o < RIOT.at;
        return <button key={c.id} class={'chip btnchip' + (grows ? '' : ' faint')} data-stir={c.id} onClick={() => go((s) => { stir(s, me, c.id); })}
          {...tip({ h: `煽动${c.name}`, s: `耗眼线 ${SPY.stir}`, rows: [['民变', `${a} → ${b}`, 'good'], ['民心', `${Math.round(c.order)} → ${Math.round(o)}`, 'good']], ok: grows ? ['民心低落，民变将继续累积'] : undefined, why: grows ? undefined : ['民心尚安，民变将逐季消退'] })}><I n="county" s={11} />{c.name}<small>{`民变 ${b}`}</small></button>;
      })}</div>}
    </div>
  );
}

/** 计策页顶上：各处眼线、还能往哪里派、国中有没有人缉捕 */
export function RingBoard({ st, act, onFac }: { st: GameState; act: ActFn; onFac: (f: FacId) => void }) {
  const [to, setTo] = useState(''), [ward, setWard] = useState(false);
  const me = st.player, F = st.facs[me], L = Object.keys(F.ring ?? {}), G = char(st, F.guard), into = G ? ringsInto(st, me) : [];
  const near = Object.keys(st.facs).filter((o) => !F.ring?.[o] && borders(st, me, o) && !whyNever(st, me, o))
    .map((o) => ({ o, v: power(st, o) * (atWar(st, me, o) ? 3 : 1) })).sort((a, b) => b.v - a.v).slice(0, 10).map((x) => x.o);
  const pick = near.includes(to) && !whySpy(st, me, to) ? to : '', men = agents(st, me);
  return (
    <div class="netb ringl">
      <div class="netb-h" {...tip('spy')}><I n="eye" s={14} /><b>各处眼线</b><span>{spiesOut(F) ? `经营${hz(spiesOut(F))}家，至多${hz(spyMost(F))}家` : `尚未经营，至多${hz(spyMost(F))}家`}</span></div>
      {L.length > 0 && <div class="ringl-g">{L.map((o) => <RingBox key={o} st={st} f={o} act={act} onFac={onFac} />)}</div>}
      {near.length > 0 && <div class="rg-to"><span class="lbl">可遣往</span>{near.map((o) => { const why = whySpy(st, me, o); return (
        <button key={o} class={'chip btnchip' + (pick === o ? ' on' : '')} data-spy={o} disabled={!!why} onClick={() => setTo(pick === o ? '' : o)} {...tip({ h: `遣细作往${facName(st, o)}`, s: `钱 ${q('coin', SPY.coin)}`, why: why ? [why] : undefined, g: 'spy' })}><Seal st={st} f={o} s={14} />{facName(st, o)}</button>
      ); })}</div>}
      {pick && <Agents st={st} f={pick} onPick={(id) => { setTo(''); act((s) => { sendSpy(s, me, pick, id); }); }} />}
      <div class="rg-to">
        <span class="lbl" {...tip({ h: '专司缉捕', b: '命一人在国中缉捕他方[[spy|细作]]：他方眼线增长减半，事泄之险大增，并可查知其深浅。', g: 'spy' })}>专司缉捕</span>
        {G ? <><span class="y"><Face st={st} ch={G} s={18} />{G.name}</span><button class="mini" onClick={() => act((s) => { setGuard(s, me); })}>撤去</button></>
          : <button class={'mini' + (ward ? ' on' : '')} data-ward="1" disabled={!men.length} onClick={() => setWard(!ward)} {...tip({ h: '委任', why: men.length ? undefined : ['无赋闲之人可用'], b: '谋略越高，破获越易。' })}>委任</button>}
        {G ? into.length ? <span class="rg-to">境内查得：{into.sort((a, b) => b.r.n - a.r.n).slice(0, 5).map(({ f, r }) => <button key={f} class="chip btnchip" onClick={() => onFac(f)}><Seal st={st} f={f} s={13} />{facName(st, f)}<small>{`深 ${Math.round(r.n)}`}</small></button>)}</span> : <span class="muted">境内未见他方眼线</span>
          : <span class="muted">未设专人，他方眼线不明</span>}
      </div>
      {ward && !G && <div class="chips envoys">{men.map((c) => <button key={c.id} class="chip btnchip" data-agent={c.id} onClick={() => { setWard(false); act((s) => { setGuard(s, me, c.id); }); }}><Face st={st} ch={c} s={18} />{c.name}<small>{`谋 ${c.wit}`}</small></button>)}</div>}
    </div>
  );
}
