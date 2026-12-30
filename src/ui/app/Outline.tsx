// 左边的大纲：军团、往来、战事、近事。收着的时候不画里头的东西。
import { armiesOf } from '../../engine/core/armies';
import type { GameState } from '../../engine/core/types';
import { men } from '../../engine/core/units';
import { atWar, char, county, dateOf, facName, size } from '../../engine/core/util';
import { Face } from '../kit/Face';
import { Linked, useLinker } from '../kit/Linked';
import { Seal } from '../kit/common';
import { I } from '../kit/icons';
import { Doings } from '../sheet/Home';
import type { DeskCtl } from './desk';

export function Outline({ st, desk }: { st: GameState; desk: DeskCtl }) {
  const open = desk.outline;
  return <>
    <button class="tab left" onClick={() => desk.set({ outline: !open })} style={{ left: open ? '190px' : '0' }}>{open ? '收' : '大纲'}</button>
    <div class={'outline-drawer' + (open ? '' : ' closed')}>{open && <Rows st={st} desk={desk} />}</div>
  </>;
}

function Rows({ st, desk }: { st: GameState; desk: DeskCtl }) {
  const me = st.player, F = st.facs[me], lk = useLinker(st);
  const armies = armiesOf(st, me).sort((a, b) => size(b) - size(a));
  const wars = Object.keys(st.facs).filter((f) => st.facs[f].alive && f !== me && atWar(st, me, f));
  return <>
    <div class="ol-h"><I n="shield" s={12} />军团 {armies.length}</div>
    {armies.map((a) => (
      <button key={a.id} class={'ol-row' + (desk.sel?.id === a.id ? ' on' : '')} onClick={() => desk.army(a.id)}>
        <I n={a.order.k === 'hold' ? 'hold' : a.order.k === 'attack' ? 'swords' : 'arrow'} s={11} />
        <Face st={st} ch={char(st, a.gen)} s={15} /><span class="ol-n">{char(st, a.gen)?.name ?? '无主将'}</span>
        <span class="ol-v">{men(size(a))}</span>
        <span class="ol-l">{county(st, a.loc).name}{a.dest ? `→${county(st, a.dest).name}` : ''}</span>
      </button>
    ))}
    {(F.deeds || F.suits) && <div class="ol-h"><I n="order" s={12} />往来</div>}
    <Doings st={st} onChar={(id) => desk.set({ who: id })} />
    {wars.length > 0 && <><div class="ol-h"><I n="war" s={12} />战事</div>{wars.map((f) => <button key={f} class="ol-row" onClick={() => desk.fac(f)}><Seal st={st} f={f} s={12} /><span class="ol-n">{facName(st, f)}</span></button>)}</>}
    <div class="ol-h"><I n="report" s={12} />近事</div>
    {st.log.slice(0, 14).map((l, i) => <div key={i} class="ol-log"><span class="muted">{dateOf(l.turn).year % 100}·{dateOf(l.turn).season}</span> <Linked text={l.text} lk={lk} go={{ county: desk.city, char: (id) => desk.set({ who: id }), fac: desk.fac }} /></div>)}
  </>;
}
