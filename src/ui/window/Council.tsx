// 战前军议：大仗开打前定打法
import { useState } from 'preact/hooks';
import { EN } from '../../i18n/lang';
import type { Council } from '../../engine/core/beat';
import { TERRAIN } from '../../engine/core/content';
import type { GameState } from '../../engine/core/types';
import { cheng, hz, men, sgn, tx } from '../../engine/core/units';
import { county, dateOf, SEASONS } from '../../engine/core/util';
import { advise, councilCtx, foresee, leanings, odds, TAC, type TacId, tacsOf, TACTICS } from '../../engine/war/tactics';
import { cityArt, cityUrl } from '../art/cityart';
import { useFit, Win } from '../kit/Win';
import { sfx } from '../sound/audio';
import { setCouncil } from '../state/Prefs';
import { monthDay } from '../state/clock';
import { Versus } from './Versus';

export function CouncilModal({ st, k, n, of, l, r, onDone }: { st: GameState; l: number; r: number; k: Council; n: number; of: number; onDone: (t: TacId | 'off' | 'auto') => void }) {
  const x = councilCtx(st, k)!;
  const att = k.role === 'att', us = att ? x.A : x.D, foe = att ? x.D : x.A;
  const [rec] = useState(() => advise(st, x, k.role));
  const [id, setId] = useState<TacId>(rec.id);
  const ok = new Set(tacsOf(x, k.role).map((t) => t.id));
  const T = TAC[id], able = ok.has(id), o = able ? odds(st, x, id) : null;
  const lean = leanings(st, x, att ? 'def' : 'att').slice(0, 2);
  const d = dateOf(st.turn, st.flags.emperor === 'gone');
  const place = county(st, k.county);
  const go = (t: TacId | 'off' | 'auto') => { sfx(t === 'off' ? 'march' : 'charge'); onDone(t); };
  const foeName = foe.gen?.name ?? '敌军';
  const sly = foresee(foe, us);
  const terr = TERRAIN[place.terrain];
  const [box, fit] = useFit(id);
  return (
    <Win cls={'jw jw' + fit} label={`${place.name}军议`} l={l} r={r}>
      <Versus st={st} src={cityUrl(cityArt(st, place))} title={`${place.name}军议`} sub={`${d.era} · ${monthDay(st.turn, st.day)}`}
        l={{ gen: x.A.gen, none: '守备', fac: x.A.fac, n: `${men(x.A.n)}人`, own: att, note: `士气 ${Math.round(x.A.morale)}` }} r={{ gen: x.D.gen, none: '守备', fac: x.D.fac, n: `${men(x.D.n)}人`, own: !att, note: `士气 ${Math.round(x.D.morale)}` }}>
        <p class="vs-f">
          <span>{terr.name}</span><span>{place.blds.walls ? `城墙${hz(place.blds.walls)}级` : '无城墙'}</span><span>{SEASONS[x.season]}</span>
          {x.siege > 0.01 && <span>{`围城 ${Math.round(x.siege * 100)}%`}</span>}
          {of > 1 && <span>{`第 ${n} 仗，共 ${of} 仗`}</span>}
        </p>
      </Versus>
      <p class="jw-spy"><b>探报</b>{lean.length > 1 && lean[1].w > 0.15 ? `${foeName}可能选择${TAC[lean[0].id].name}，其次为${TAC[lean[1].id].name}。` : `${foeName}可能选择${TAC[lean[0].id].name}。`}{sly >= 0.12 ? <span class="bad">{`对方谋略较高，计策被识破的可能约为${cheng(sly)}。`}</span> : null}</p>
      <div class="jw-grid">
        {TACTICS.filter((t) => t.role === k.role).map((t) => {
          const can = ok.has(t.id), p = can ? odds(st, x, t.id).p : 0;
          return (
            <button key={t.id} class={'jw-c' + (id === t.id ? ' on' : '') + (can ? '' : ' no')} data-sfx="choose" onClick={() => setId(t.id)}>
              <b>{t.name}</b>
              {can && <i class={t.sure ? '' : p >= 0.55 ? 'good' : p < 0.4 ? 'bad' : ''}>{t.sure ? '稳' : EN ? `${Math.round(p * 10)}/10` : cheng(p)}</i>}
              {rec.id === t.id && <em class="jy-rec">荐</em>}
            </button>
          );
        })}
      </div>
      <div class="jw-d" ref={box}>
        <p>{T.brief}{!able && <span class="bad">{` ${T.need?.(x) ?? '当前不可用'}`}</span>}</p>
        <p><b class="good">{T.sure ? '必定生效' : '成功：'}</b>{tx(T.win)}</p>
        {T.lose && <p><b class="bad">失败：</b>{tx(T.lose)}</p>}
        {o && o.parts.length > 0 && <div class="jy-parts">{o.parts.map((y, i) => <span key={y.label} class={i === 0 ? '' : y.v > 0 ? 'good' : 'bad'}>{y.label}<b>{i === 0 ? `${Math.round(y.v * 100)}%` : `${sgn(y.v * 100)}%`}</b></span>)}</div>}
        {rec.by && <p class="jy-say">{rec.id === id ? `${rec.by.name}亦主张${T.name}。` : `${rec.by.name}主张${TAC[rec.id].name}。`}</p>}
      </div>
      <div class="jw-foot">
        {!st.tutorial && <button class="mini ghost" data-sfx="none" onClick={() => { setCouncil(false); go('auto'); }}>以后都由主将自决</button>}
        <span class="sp" />
        {att && <button class="mini" data-sfx="none" onClick={() => go('off')}>暂且收兵</button>}
        <button class="mini" data-sfx="none" onClick={() => go('auto')}>主将自决</button>
        <button class="btn on" data-sfx="none" disabled={!able} onClick={() => go(id)}>{`采用${T.name}`}</button>
      </div>
    </Win>
  );
}
