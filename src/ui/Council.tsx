// 战前军议（大仗开打前定打法）和战况（打完一段写下来的经过）
import { useState } from 'preact/hooks';
import { TERRAIN } from '../engine/content';
import { outcome } from '../engine/tale';
import { advise, councilCtx, decide, foresee, leanings, odds, TAC, tacsOf, TACTICS, type Council, type Host, type TacId } from '../engine/tactics';
import type { BattleReport, GameState } from '../engine/types';
import { char, county, dateOf, facName, SEASONS } from '../engine/util';
import { cheng, hz, men, sgn, tx } from '../engine/units';
import { EN } from '../i18n/lang';
import { CityBand } from './City';
import { cityArt } from './cityart';
import { Seal } from './common';
import { Portrait } from './Face';
import { I } from './icons';
import { initial } from '../i18n/tr';
import { sfx } from './audio';
import { setCouncil } from './Prefs';

/** 一边的主将：半身像、名字、人马 */
function Side({ st, h, own, tag }: { st: GameState; h: Host; own: boolean; tag: string }) {
  return (
    <div class={'jy-side' + (own ? ' ours' : '')}>
      {h.gen ? <Portrait st={st} ch={h.gen} /> : <div class="ev2-noimg"><span>{initial(facName(st, h.fac))}</span></div>}
      <i class="jy-tag">{tag}</i>
      <div class="jy-who"><b>{h.gen?.name ?? '守备'}</b><small><Seal st={st} f={h.fac} s={10} />{`${men(h.n)}人`}</small></div>
    </div>
  );
}

export function CouncilModal({ st, k, n, of, onDone }: { st: GameState; k: Council; n: number; of: number; onDone: (rest?: boolean) => void }) {
  const x = councilCtx(st, k)!;
  const att = k.role === 'att', us = att ? x.A : x.D, foe = att ? x.D : x.A;
  const [rec] = useState(() => advise(st, x, k.role));
  const [id, setId] = useState<TacId>(rec.id);
  const ok = new Set(tacsOf(x, k.role).map((t) => t.id));
  const T = TAC[id], o = odds(st, x, id);
  const lean = leanings(st, x, att ? 'def' : 'att').slice(0, 2);
  const d = dateOf(st.turn, st.flags.emperor === 'gone');
  const place = county(st, k.county);
  const go = (t: TacId | 'off' | 'auto') => { decide(st, k, t); sfx(t === 'off' ? 'march' : 'charge'); onDone(); };
  const foeName = foe.gen?.name ?? '敌军';
  const sly = foresee(foe, us);
  const terr = TERRAIN[place.terrain];
  return (
    <div class="modal-back ev-back">
      <div class="modal event2 jy">
        <div class="jy-l">
          <div class="jy-vs"><Side st={st} h={x.A} own={att} tag="攻" /><Side st={st} h={x.D} own={!att} tag="守" /></div>
          <div class="jy-facts">
            <span><I n="terrain" s={12} />{terr.name}</span>
            <span><I n="walls" s={12} />{place.blds.walls ? `城墙${hz(place.blds.walls)}级` : '无城墙'}</span>
            <span>{SEASONS[x.season]}</span>
            {x.siege > 0.01 && <span>{`围城 ${Math.round(x.siege * 100)}%`}</span>}
          </div>
          <div class="jy-facts"><span>{`攻军士气 ${Math.round(x.A.morale)}`}</span><span>{`守军士气 ${Math.round(x.D.morale)}`}</span></div>
          <p class="jy-spy"><b>探报</b>{lean.length > 1 && lean[1].w > 0.15 ? `${foeName}多半${TAC[lean[0].id].name}，也可能${TAC[lean[1].id].name}。` : `${foeName}多半${TAC[lean[0].id].name}。`}{sly >= 0.12 ? <span class="bad">{`对方多谋，用计约有${cheng(sly)}会被看破。`}</span> : null}</p>
        </div>
        <div class="jy-r">
          <div class="jy-h pic">
            <CityBand id={cityArt(st, place)} />
            <h2>{`${place.name}军议`}</h2>
            <small>{`${d.era} · ${d.season}`}{of > 1 ? <em>{`第 ${n} 仗，共 ${of} 仗`}</em> : null}</small>
          </div>
          <div class="jy-grid">
            {TACTICS.filter((t) => t.role === k.role).map((t) => {
              const can = ok.has(t.id), why = can ? null : t.need?.(x) ?? '此时用不得';
              const p = can ? odds(st, x, t.id).p : 0;
              return (
                <button key={t.id} class={'jy-c' + (id === t.id ? ' on' : '') + (can ? '' : ' no')} disabled={!can} data-sfx="choose" onClick={() => setId(t.id)}>
                  <b>{t.name}</b>
                  {can && <i class={t.sure ? '' : p >= 0.55 ? 'good' : p < 0.4 ? 'bad' : ''}>{t.sure ? '稳' : EN ? `${Math.round(p * 10)}/10` : cheng(p)}</i>}
                  <small>{why ?? t.brief}</small>
                  {rec.id === t.id && <em class="jy-rec">荐</em>}
                </button>
              );
            })}
          </div>
          <div class="jy-d">
            <p><b class="good">{T.sure ? '必有此效' : '成则'}</b>{tx(T.win)}</p>
            {T.lose && <p><b class="bad">败则</b>{tx(T.lose)}</p>}
            {o.parts.length > 0 && <div class="jy-parts">{o.parts.map((y, i) => <span key={y.label} class={i === 0 ? '' : y.v > 0 ? 'good' : 'bad'}>{y.label}<b>{i === 0 ? `${Math.round(y.v * 100)}%` : `${sgn(y.v * 100)}%`}</b></span>)}</div>}
            {rec.by && <p class="jy-say">{rec.id === id ? `${rec.by.name}也以为当${T.name}。` : `${rec.by.name}以为，不如${TAC[rec.id].name}。`}</p>}
          </div>
          <div class="jy-foot">
            <button class="mini ghost" data-sfx="none" onClick={() => { setCouncil(false); decide(st, k, 'auto'); sfx('charge'); onDone(true); }}>以后都由主将自决</button>
            <span class="sp" />
            {att && <button class="mini" data-sfx="none" onClick={() => go('off')}>暂且收兵</button>}
            <button class="mini" data-sfx="none" onClick={() => go('auto')}>主将自决</button>
            <button class="btn on" data-sfx="none" onClick={() => go(id)}>{`就用${T.name}`}</button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** 战况：两边的打法、成败、经过、折损 */
export function BattleScroll({ st, b, n, of, onClose }: { st: GameState; b: BattleReport; n: number; of: number; onClose: () => void }) {
  const t = b.tac!, me = st.player, c = county(st, b.county), d = dateOf(st.report!.turn, st.flags.emperor === 'gone');
  const A = char(st, t.genA), D = char(st, t.genD), r = outcome(b, me);
  const share = Math.round((1 + b.d) * 50);
  const mark = (ok: boolean | null) => (ok === null ? null : <em class={ok ? 'good' : 'bad'}>{ok ? '得手' : '不成'}</em>);
  const half = (ch: typeof A, f: string, tag: string, tac: TacId, okk: boolean | null, own: boolean) => (
    <div class={'jy-side' + (own ? ' ours' : '')}>
      {ch ? <Portrait st={st} ch={ch} /> : <div class="ev2-noimg"><span>{initial(facName(st, f))}</span></div>}
      <i class="jy-tag">{tag}</i>
      <div class="jy-who"><b>{ch?.name ?? '守备'}</b><small>{TAC[tac].name}{mark(okk)}</small></div>
    </div>
  );
  return (
    <div class="modal-back ev-back zk-back" onClick={(e) => { e.stopPropagation(); if (e.target === e.currentTarget) onClose(); }}>
      <div class="modal event2 jy zk">
        <div class="jy-l">
          <div class="jy-vs">{half(A, b.att.fac, '攻', t.att, t.okA, b.att.fac === me)}{half(D, b.def.fac, '守', t.def, t.okD, b.def.fac === me)}</div>
          <div class="zk-bar"><i style={{ width: `${share}%` }} /></div>
          <div class="jy-facts"><span>{`攻军 ${men(b.att.n)}人`}</span><span>{`折 ${men(t.lossA)}`}</span></div>
          <div class="jy-facts"><span>{`守军 ${men(b.def.n)}人`}</span><span>{`折 ${men(t.lossD)}`}</span></div>
        </div>
        <div class="jy-r">
          <div class="jy-h pic"><CityBand id={t.att === 'shui' && t.okA ? 'xiapi' : cityArt(st, c)} /><h2>{`${c.name}之战`}</h2><small>{`${d.era} · ${d.season}`}{of > 1 ? <em>{`第 ${n} 仗，共 ${of} 仗`}</em> : null}</small><i class={'zk-res ' + (r.good ? 'g' : 'b')}>{r.t}</i></div>
          <div class="zk-story">{t.story.slice(0, -1).map((s, i) => <p key={i}>{tx(s)}</p>)}<p class="zk-end">{tx(t.story[t.story.length - 1])}</p></div>
          <div class="jy-foot"><span class="sp" /><button class="btn on" onClick={onClose}>{n < of ? '再看下一仗' : '收卷'}</button></div>
        </div>
      </div>
    </div>
  );
}
