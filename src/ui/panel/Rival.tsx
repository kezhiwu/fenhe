// 宿敌与声势：外交页上的三个席位，势力面板上认定、解除的按钮。
import { RIVAL } from '../../engine/core/rules';
import type { FacId, GameState } from '../../engine/core/types';
import { hz, q } from '../../engine/core/units';
import { facName, rel } from '../../engine/core/util';
import { power } from '../../engine/world/facts';
import { type Mods, modsText, vigorMods } from '../../engine/world/mods';
import { ringIn } from '../../engine/world/ring';
import { isRival, poise, rivaledBy } from '../../engine/world/rival';
import { dropFame, dropRival, nameRival, neverRival, rivalPicks, whyNotRival } from '../../engine/realm/rival';
import { whyNever } from '../../engine/realm/spy';
import { Act, Seal } from '../kit/common';
import { I } from '../kit/icons';
import { tip, type TipData } from '../kit/tip';
import type { ActFn } from '../state/live';
import { RingBox } from './Spy';
import { useState } from 'preact/hooks';

/** o 的军力是 f 的几成 */
const ratio = (st: GameState, f: FacId, o: FacId) => `${Math.round((power(st, o) / Math.max(1, power(st, f))) * 100)}%`;
/** 折不出整数的好处先不写 */
const real = (m: Mods): Mods => Object.fromEntries(Object.entries(m).filter(([k, v]) => Math.abs(v) * (k === 'prestige' ? 10 : k === 'sci' || k === 'idea' ? 100 : 1) >= 0.5));

export function vigorTip(st: GameState, f: FacId): TipData {
  const v = st.facs[f].vigor ?? 0, base = poise(st, f), now = real(vigorMods(v));
  return {
    h: '声势', s: String(Math.round(v)), g: 'vigor', ok: Object.keys(now).length ? [modsText(now)] : undefined,
    rows: [['宿敌所系', String(base), ''], ['每季消长', v > base ? '−1' : v < base ? '+1' : '±0', v > base ? 'bad' : v < base ? 'good' : '']],
  };
}
/** 声势条：竖线在五十处，过了线另有好处 */
const Vigor = ({ v, w = 72 }: { v: number; w?: number }) => <span class="dread" style={{ width: `${w}px` }}><i style={{ width: `${v}%`, background: v >= RIVAL.high ? '#A8322A' : '#C98A2B' }} /><b style={{ left: `${RIVAL.high}%` }} /></span>;

const rivalTip = (st: GameState, o: FacId): TipData => {
  const me = st.player, x = st.facs[me].rivals?.find((r) => r.f === o);
  return { h: facName(st, o), g: 'rival', rows: [['军力为本方之', ratio(st, me, o), ''], ['好感', String(Math.round(rel(st, me, o).opinion)), rel(st, me, o).opinion < 0 ? 'bad' : ''], ...(x ? [['认定至今', `${hz(st.turn - x.at)}季`, ''] as [string, string, '']] : [])] };
};

/** 外交页：三个席位、声势，和谁把本方当作宿敌 */
export function RivalBoard({ st, act, onFac }: { st: GameState; act: ActFn; onFac: (f: FacId) => void }) {
  const [open, setOpen] = useState(false);
  const me = st.player, F = st.facs[me], L = F.rivals ?? [], by = rivaledBy(st, me), v = F.vigor ?? 0, free = RIVAL.most - L.length, picks = open && free > 0 ? rivalPicks(st, me).slice(0, 8) : [];
  return (
    <div class="netb rvb">
      <div class="netb-h"><span class="rv-t" {...tip('rival')}><I n="swords" s={14} /><b>宿敌</b></span><span class="rv-v" {...tip(vigorTip(st, me))}>声势 <Vigor v={v} /> {Math.round(v)}</span></div>
      <div class="netb-l">
        {L.map((x) => <button key={x.f} class="netb-x in" data-foe={x.f} onClick={() => onFac(x.f)} {...tip(rivalTip(st, x.f))}><Seal st={st} f={x.f} s={15} /><span class="nm">{facName(st, x.f)}</span><small>{`军力 ${ratio(st, me, x.f)}`}</small></button>)}
        {Array.from({ length: free }, (_, i) => <button key={'e' + i} class={'netb-x none' + (open ? ' on' : '')} data-foe="" disabled={!!F.overlord} onClick={() => setOpen(!open)} {...tip({ h: '认定宿敌', why: F.overlord ? ['依附他人期间不能自定宿敌'] : undefined, g: 'rival' })}><I n="plus" s={11} /><span class="nm">空缺</span></button>)}
      </div>
      {open && free > 0 && (picks.length ? <div class="chips">{picks.map((o) => <button key={o} class="chip btnchip" data-rival={o} onClick={() => { setOpen(false); act((s) => { nameRival(s, me, o); }); }} {...tip({ ...rivalTip(st, o), h: `以${facName(st, o)}为宿敌` })}><Seal st={st} f={o} s={13} />{facName(st, o)}<small>{`军力 ${ratio(st, me, o)}`}</small></button>)}</div>
        : <span class="muted">并无可认作宿敌者。对方须军力达本方四成，且与本方无盟约。</span>)}
      {by.length > 0 && <div class="rg-to"><span class="lbl">视本方为宿敌</span>{by.map((o) => <button key={o} class="chip btnchip" onClick={() => onFac(o)}><Seal st={st} f={o} s={13} />{facName(st, o)}</button>)}</div>}
    </div>
  );
}

/** 势力面板上认定、解除的按钮 */
function RivalAct({ st, f, act }: { st: GameState; f: FacId; act: ActFn }) {
  const me = st.player, on = isRival(st, me, f), k = dropFame(st, me, f);
  return on
    ? <Act icon="swords" label="解除宿敌" cost={k ? <><I n="prestige" s={10} />−{q('prestige', k)}</> : undefined} why={st.facs[me].prestige < k ? '名望不足' : null} tip={{ h: '解除宿敌', b: `认定未满${hz(RIVAL.keep / 4)}年而解除者，名望 −${q('prestige', RIVAL.fame)}。` }} onClick={() => act((s) => { dropRival(s, me, f); })} />
    : <Act icon="swords" label="认作宿敌" cost={`好感 −${RIVAL.sour}`} why={whyNotRival(st, me, f)} tip={{ ...rivalTip(st, f), h: '认作宿敌' }} onClick={() => act((s) => { nameRival(s, me, f); })} />;
}
/** 势力面板里的一段：在其境内的眼线，是否认作宿敌 */
export function CovertBox({ st, f, act }: { st: GameState; f: FacId; act: ActFn }) {
  const me = st.player, spy = !!ringIn(st, me, f) || !whyNever(st, me, f), foe = isRival(st, me, f) || !neverRival(st, me, f);
  return spy || foe ? <RingBox st={st} f={f} act={act} extra={foe && <RivalAct st={st} f={f} act={act} />} /> : null;
}
