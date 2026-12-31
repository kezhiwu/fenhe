// 戒心与包围网：各家对本方存着多少戒心、从哪里来、怎么消；谁在哪张网里，怎么入、怎么退、怎么拆。
// 凡要说“这一步会惹谁”的地方（城池、全郡、和约、吞并），都用这里的 Fore；要画戒心的，都用 Dread。
import { WARY } from '../../engine/core/rules';
import type { FacId, GameState, Net } from '../../engine/core/types';
import { hz, q } from '../../engine/core/units';
import { atWar, countiesOf, facName } from '../../engine/core/util';
import { power } from '../../engine/world/facts';
import { extent, fadeOf, foretell, type Gain, heeds, homesHeld, type How, netOn, netWith, waryOf, warySet, whyNotJoin } from '../../engine/world/wary';
import { answerers, appease, appeaseCost, appeaseGain, backGain, enter, envoyOf, giveBack, homesOf, leave, netPower, propose, PROPOSE, standing, urge, wariness, whyAppease, whyEnter, whyPropose, whyUrge } from '../../engine/realm/league';
import { Act, Seal } from '../kit/common';
import { I } from '../kit/icons';
import { tip, type TipData } from '../kit/tip';
import type { ActFn } from '../state/live';
import { useState } from 'preact/hooks';

const tone = (v: number) => (v >= WARY.join ? '#A8322A' : v >= 30 ? '#C98A2B' : '#8A7F6A');
/** 戒心条：五十处一道竖线，过了线便肯入网；add 是这一步要添的 */
export function Dread({ v, add = 0, w = 64 }: { v: number; add?: number; w?: number }) {
  const a = Math.max(0, Math.min(100, v)), b = Math.min(100 - a, add);
  return <span class="dread" style={{ width: `${w}px` }}><i style={{ width: `${a}%`, background: tone(v) }} />{b > 0 && <em style={{ left: `${a}%`, width: `${b}%` }} />}<b style={{ left: `${WARY.join}%` }} /></span>;
}
/** o 对 f 的戒心从哪里来、眼下入不入网 */
export function dreadTip(st: GameState, f: FacId, o: FacId): TipData {
  const w = wariness(st, f, o), why = whyNotJoin(st, o, f), n = homesHeld(st, f, o), r = (v: number) => String(Math.round(v)), inNet = netOn(st, f)?.by.includes(o);
  return {
    h: '戒心', s: `${facName(st, o)}对${facName(st, f)}：${r(w.v)}`, g: 'wary',
    rows: ([['疆域过广', w.big], [`占其故土 ${n} 处`, w.home], ['近来取地', w.fresh]] as [string, number][]).filter((x) => x[1] >= 0.5).map(([a, v]) => [a, r(v), 'bad'] as [string, string, 'bad']).concat(w.fresh >= 0.5 ? [['每年消退', `−${Math.max(1, Math.round(fadeOf(st, f, o) * 4))}`, ''] as unknown as [string, string, 'bad']] : []),
    why: inNet ? ['已加入包围网'] : undefined,
    ok: !inNet && why ? [`暂不加入包围网：${why}`] : undefined,
  };
}
/** 提示框里的预估：劝其归附、吞并、招降之前，各家戒心从几到几 */
export const foreRows = (st: GameState, f: FacId, how: How): [string, string, 'bad' | ''][] => foretell(st, st.player, countiesOf(st, f).map((c) => ({ c, from: f })), how).slice(0, 5)
  .map((x) => [`${facName(st, x.o)}戒心`, `${Math.round(x.now)} → ${Math.round(Math.min(100, x.now + x.add))}`, x.now + x.add >= WARY.join ? 'bad' : '']);
/** 动手之前先看一眼：取得这几处，谁的戒心添多少 */
export function Fore({ st, gains, how, label }: { st: GameState; gains: Gain[]; how: How; label: string }) {
  const me = st.player, L = gains.length ? foretell(st, me, gains, how) : [];
  if (!L.length) return null;
  const over = L.filter((x) => x.now < WARY.join && x.now + x.add >= WARY.join);
  return (
    <div class="fore" {...tip({ h: '戒心预估', b: '取得土地会引起各家的[[wary|戒心]]，满 50 者可加入[[net|包围网]]。', rows: L.slice(0, 10).map((x) => [facName(st, x.o), `${Math.round(x.now)} → ${Math.round(Math.min(100, x.now + x.add))}`, x.now + x.add >= WARY.join ? 'bad' : ''] as [string, string, 'bad' | '']) })}>
      <span class="fore-l"><I n="eye" s={12} />{label}</span>
      {L.slice(0, 3).map((x) => <span key={x.o} class={'fore-x' + (x.now + x.add >= WARY.join ? ' bad' : '')}><Seal st={st} f={x.o} s={13} />{facName(st, x.o)} +{Math.max(1, Math.round(Math.min(100, x.now + x.add) - x.now))}</span>)}
      {L.length > 3 && <span class="muted">等 {L.length} 家</span>}
      {over.length > 0 && <span class="bad">{hz(over.length)}家将满五十</span>}
    </div>
  );
}

/** 势力面板里的一段：对方的戒心、它身上的网，和眼下能做的几件事 */
export function WaryBox({ st, f, act }: { st: GameState; f: FacId; act: ActFn }) {
  const [open, setOpen] = useState(false);
  const me = st.player, cares = heeds(st, f, me), v = waryOf(st, me, f), on = netOn(st, f), at = netWith(st, f), inMine = !!at && at.on === me, homes = homesOf(st, me, f);
  const k = appeaseCost(st, me), envoy = envoyOf(st, me), wide = !on && (extent(st, f) >= 0.2 || warySet(st, f, PROPOSE.min).length > 0) && heeds(st, me, f), call = wide ? answerers(st, me, f) : [];
  if (!cares && !on && !at) return null;
  const joined = !!on?.by.includes(me);
  return (
    <div class="wbox">
      {cares && <div class="wrow"><span class="y" {...tip(dreadTip(st, me, f))}><I n="eye" s={12} />对本方戒心 <Dread v={v} /> {Math.round(v)}</span>{inMine && <span class="bad">{at!.war !== undefined ? '正与各方共讨本方' : '已加入共防本方的包围网'}</span>}</div>}
      {at && !inMine && <div class="wrow"><span class="y" {...tip('net')}><I n="ally" s={12} />{at.head === f ? `在共防${facName(st, at.on)}的包围网中，为盟主` : `在共防${facName(st, at.on)}的包围网中`}</span></div>}
      {on && <div class="wrow"><span class="y" {...tip('net')}><I n="ally" s={12} />{`${hz(on.by.length)}家结网共防其国：${on.by.map((o) => facName(st, o)).join('、')}`}</span></div>}
      <div class="acts2 wrap">
        {cares && v >= 5 && !atWar(st, me, f) && <Act icon="gift" label="遣使解释" cost={<><I n="coin" s={10} />{q('coin', k.coin)} <I n="prestige" s={10} />{q('prestige', k.prestige)}</>} why={whyAppease(st, me, f)}
          tip={{ h: '遣使解释', s: `戒心 −${appeaseGain(st, me)}`, b: `${envoy ? `由${envoy.name}` : '由使者'}携礼前往，说明本方并无他意。使者谋略、政事越高，效果越大。同一家须隔六季方可再遣。`, g: 'wary' }} onClick={() => act((s) => appease(s, me, f))} />}
        {homes.length > 0 && !atWar(st, me, f) && <Act icon="county" label={open ? '收起' : '归还故土'} tip={{ h: '归还故土', b: '归还原属对方的城池，戒心与好感立即改善，大义略增。郡城的效果约为县城的两倍。', g: 'wary' }} onClick={() => setOpen(!open)} />}
        {on && !joined && <Act icon="ally" label="加入包围网" why={whyEnter(st, me, on)} tip={{ h: '加入包围网', b: '各方受到攻击，须一同应战；本方受到攻击，各方亦来援。在网期间守备战力 +18%，钱粮收入 +10%。', g: 'net' }} onClick={() => act((s) => { const n = netOn(s, f); if (n) enter(s, n, me); })} />}
        {on && joined && on.head === me && <Act icon="swords" sfx="war" label="传檄共讨" why={whyUrge(st, me, on)} tip={{ h: '传檄共讨', s: `各方兵力合计为对方的 ${Math.round((netPower(st, f, on.by) / Math.max(1, power(st, f))) * 100)}%`, b: '本方与网中各方同时对其开战。共讨期间进攻、守备战力 +12%，攻城 +25%，各方不单独议和。', g: 'net' }} onClick={() => act((s) => urge(s, me))} />}
        {on && joined && <Act icon="close" label="退出包围网" why={atWar(st, me, f) ? '正在共讨' : null} cost={<><I n="prestige" s={10} />−{q('prestige', 10)}</>} tip={{ h: '退出包围网', b: '网中各方好感 −15，两年内不得再入。', g: 'net' }} onClick={() => act((s) => leave(s, me))} />}
        {wide && !bothNear(st, me, f) && <Act icon="ally" label="倡议共防" cost={<><I n="coin" s={10} />{q('coin', PROPOSE.coin)} <I n="prestige" s={10} />{q('prestige', PROPOSE.prestige)}</>} why={whyPropose(st, me, f)}
          tip={{ h: '倡议共防', b: '传书各方，结成共防其国的包围网，由本方任盟主。对其戒心较深、且与本方无仇者响应。', rows: call.map((o) => [facName(st, o), `戒心 ${Math.round(waryOf(st, f, o))}`]), g: 'net' }} onClick={() => act((s) => propose(s, me, f))} />}
      </div>
      {open && homes.length > 0 && <div class="chips">{homes.slice(0, 8).map((c) => <button key={c.id} class="chip btnchip" onClick={() => { act((s) => giveBack(s, me, c.id)); if (homes.length < 2) setOpen(false); }} {...tip({ h: `归还${c.name}`, s: `戒心 −${backGain(c)}` })}><I n="county" s={11} />{c.name}<small>戒心 −{backGain(c)}</small></button>)}</div>}
    </div>
  );
}
/** 有盟约的不必再倡议 */
const bothNear = (st: GameState, me: FacId, f: FacId) => whyPropose(st, me, f) === '与对方有盟约';

const age = (st: GameState, n: Net) => (st.turn > n.t ? `结成 ${st.turn - n.t} 季` : '本季结成');
const stage = (st: GameState, n: Net) => (n.end ? '胜负已分，和约待定' : n.war !== undefined ? `共讨第 ${st.turn - n.war + 1} 季` : n.warn !== undefined ? '已传檄，下季出兵' : `${age(st, n)}，互为援助`);
/** 外交页顶上：防着本方的网和各家的戒心，以及别处的网 */
export function NetBoard({ st, onFac }: { st: GameState; onFac: (f: FacId) => void }) {
  const me = st.player, n = netOn(st, me), L = warySet(st, me, 8), rest = (st.nets ?? []).filter((x) => x.on !== me), ripe = L.filter((x) => !whyNotJoin(st, x.o, me)).length;
  if (!n && !L.length && !rest.length) return null;
  const mine = power(st, me), theirs = n ? netPower(st, me, n.by) : 0, lost = n?.war !== undefined ? (n.had ?? 0) - countiesOf(st, me).length : 0;
  return (
    <div class={'netb' + (n ? ' hot' : '')}>
      {n ? <>
        <div class="netb-h" {...tip('net')}><I n="ally" s={14} /><b>{hz(n.by.length)}家结网共防本方</b><span>{stage(st, n)}{lost > 0 ? `，本方已失 ${lost} 城` : ''}</span></div>
        <div class="netb-vs" {...tip({ h: '兵力对比', b: '本方兵力与网中各方合计。不接壤者按六成计。各方超出本方一成时，可能先行出兵；本方正与他方交战时，达到本方九成即可。' })}><span>本方 {Math.round(mine)}</span><span class="nvs"><i style={{ width: `${Math.round((mine / Math.max(1, mine + theirs)) * 100)}%` }} /></span><span>各方 {Math.round(theirs)}</span></div>
      </> : L.length > 0 && <div class="netb-h" {...tip('wary')}><I n="eye" s={14} /><b>各方对本方的戒心</b><span>{ripe ? `${hz(ripe)}家可加入包围网` : '尚不足以结网'}</span></div>}
      {(n || L.length > 0) && <div class="netb-l">{[...new Set([...(n?.by ?? []), ...L.map((x) => x.o)])].slice(0, 10).map((o) => (
        <button key={o} class={'netb-x' + (n?.by.includes(o) ? ' in' : '')} data-net={o} onClick={() => onFac(o)} {...tip(dreadTip(st, me, o))}>
          <Seal st={st} f={o} s={15} /><span class="nm">{facName(st, o)}</span><Dread v={waryOf(st, me, o)} w={46} /><b>{Math.round(waryOf(st, me, o))}</b>{n?.head === o && <small>盟主</small>}{n?.war !== undefined && n.by.includes(o) && <small class="bad">{atWar(st, me, o) ? '交战' : '未出兵'}</small>}
        </button>
      ))}</div>}
      {rest.map((x) => <button key={x.on} class="netb-o" onClick={() => onFac(x.on)} {...tip('net')}><Seal st={st} f={x.on} s={14} />{`${x.by.map((o) => facName(st, o)).join('、')}共防${facName(st, x.on)}`}<small>盟主{facName(st, x.head)} · {x.war !== undefined ? `共讨第 ${st.turn - x.war + 1} 季${standing(st, x).lost > 0.01 ? `，其地已失 ${Math.round(standing(st, x).lost * 100)}%` : ''}` : age(st, x)}{x.by.includes(me) ? ' · 本方在网中' : ''}</small></button>)}
    </div>
  );
}
