// 外交页：天下各家，一家一行。
import { isFar, strange } from '../../data/tribes';
import { armiesOf } from '../../engine/core/armies';
import type { GameState } from '../../engine/core/types';
import { hz, men, sgn } from '../../engine/core/units';
import { allied, atWar, countiesOf, facName, rel, scoreOf, size } from '../../engine/core/util';
import { apart, isTribe } from '../../engine/world/facts';
import { known, roughBatt } from '../../engine/world/fog';
import { tripTo } from '../../engine/realm/foreign';
import { isRival } from '../../engine/world/rival';
import { waryOf } from '../../engine/world/wary';
import { RelBar, Seal } from '../kit/common';
import { I } from '../kit/icons';
import { tip } from '../kit/tip';
import { RivalBoard } from '../panel/Rival';
import { Dread, dreadTip, NetBoard } from '../panel/Wary';
import type { ActFn } from '../state/live';
import { Fragment } from 'preact';

export function Diplo({ st, act, onFac }: { st: GameState; act: ActFn; onFac: (f: string) => void }) {
  const me = st.player;
  const fs = Object.values(st.facs).filter((f) => f.id !== me && f.alive).sort((a, b) => countiesOf(st, b.id).length - countiesOf(st, a.id).length);
  return <>
    <NetBoard st={st} onFac={onFac} />
    <RivalBoard st={st} act={act} onFac={onFac} />
    <table class="tbl tbl2">
      <thead><tr><td>势力</td><td {...tip('county')}><I n="county" s={11} />郡县</td><td {...tip({ h: '兵力', b: '盟友、附庸与[[spy|眼线]]已深之方，兵力为实数；其余为[[fog|斥候]]估计值。' })}><I n="shield" s={11} />兵力</td><td>关系</td><td {...tip('opinion')}>好感</td><td {...tip('wary')}>戒心</td><td {...tip('warscore')}>战争分</td><td>其战事</td></tr></thead>
      <tbody>
        {((isFar(me) ? [['诸侯', (f) => !strange(me, f)], ['外国', (f) => strange(me, f)]] : [['诸侯', (f) => !isTribe(f)], ['部族', (f) => isTribe(f) && !isFar(f)], ['外国', isFar]]) as [string, (f: string) => boolean][]).map(([label, of]) => {
          const rows = fs.filter((f) => of(f.id));
          return rows.length ? <Fragment key={label}>
        <tr class="tgrp"><td colSpan={8} {...tip(label === '外国' ? 'foreign' : label === '部族' ? 'tribe' : 'opinion')}>{label} {rows.length}</td></tr>
        {rows.map((f) => {
          const r = rel(st, me, f.id);
          if (strange(me, f.id) && apart(st, me, f.id)) return (
            <tr key={f.id} data-fac={f.id} onClick={() => onFac(f.id)} class="clickrow">
              <td class="nowrap cname"><Seal st={st} f={f.id} s={16} /> {f.name}</td>
              <td>{countiesOf(st, f.id).length}</td>
              <td colSpan={6} class="muted">{tripTo(st, me, f.id) ? `使者在途，${Math.max(1, tripTo(st, me, f.id)!.until - st.turn)} 季后归` : '未曾通使'}</td>
            </tr>
          );
          const wars = Object.keys(st.facs).filter((o) => o !== f.id && atWar(st, f.id, o));
          const n = armiesOf(st, f.id).reduce((s, a) => s + size(a), 0);
          return (
            <tr key={f.id} data-fac={f.id} onClick={() => onFac(f.id)} class="clickrow">
              <td class="nowrap cname"><Seal st={st} f={f.id} s={16} /> {f.name}{isRival(st, me, f.id) && <i class="hold-m held rv-m">{isRival(st, f.id, me) ? '互为宿敌' : '本方宿敌'}</i>}</td>
              <td>{countiesOf(st, f.id).length}</td>
              <td class="nowrap">{known(st, me, f.id) ? men(n) : <span class="muted">{roughBatt(n)}</span>}</td>
              <td class="nowrap">{r.war ? <span class="bad"><I n="war" s={12} />交战</span> : allied(st, me, f.id) ? <span class="good"><I n="ally" s={12} />同盟</span> : r.truce > 0 ? <span {...tip('truce')}><I n="truce" s={12} />停战{hz(r.truce)}季</span> : <span class="muted">和平</span>}</td>
              <td class="nowrap"><RelBar v={r.opinion} /> {Math.round(r.opinion)}</td>
              <td class="nowrap">{waryOf(st, me, f.id) >= 1 && <span {...tip(dreadTip(st, me, f.id))}><Dread v={waryOf(st, me, f.id)} w={36} /> {Math.round(waryOf(st, me, f.id))}</span>}</td>
              <td>{r.war ? sgn(scoreOf(st, me, f.id)) : ''}</td>
              <td>{wars.map((w) => facName(st, w)).join('、')}</td>
            </tr>
          );
        })}
          </Fragment> : null;
        })}
      </tbody>
    </table>
  </>;
}
