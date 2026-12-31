// 战况：打完一仗，照战报一段一段演出来，下面逐句写明经过；两边的打法、兵力、优劣随之变化
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { TAC } from '../../engine/war/tactics';
import type { BattleReport, GameState } from '../../engine/core/types';
import { men, tx } from '../../engine/core/units';
import { char, county, dateOf, facName } from '../../engine/core/util';
import { fought, outcome } from '../../engine/war/tale';
import { initial } from '../../i18n/tr';
import { Portrait } from '../kit/Face';
import { Seal } from '../kit/common';
import { I } from '../kit/icons';
import { Win } from '../kit/Win';
import type { Beat } from '../scene/battle/acts';
import { BattleScene, type Hand } from '../scene/battle/BattleScene';
import { din, sfx } from '../sound/audio';
import { monthDay } from '../state/clock';
import { playOn } from '../state/Prefs';

const calm = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export function BattleScroll({ st, b: rec, n, of, r = 0, top, onClose }: { st: GameState; r?: number; top?: boolean; b: BattleReport; n: number; of: number; onClose: () => void }) {
  const b = useMemo(() => fought(rec), [rec]), t = b.tac!, me = st.player, c = county(st, b.county), old = !!st.report?.battles.includes(rec), turn = old ? st.report!.turn : st.turn, d = dateOf(turn, st.flags.emperor === 'gone');
  const [round, setRound] = useState(0), [still, setStill] = useState(calm || !playOn());
  const [now, setNow] = useState<{ i: number; beats: Beat[] }>({ i: -1, beats: [] }), [over, setOver] = useState(false);
  const hand = useRef<Hand>(null), story = useRef<HTMLDivElement>(null), end = outcome(b, me), last = t.story.length - 1, at = over ? last : now.i, beat = now.beats[at];
  // 新的一句出来，跟着往下滚；演完回到头一句，从头看得到尾
  useEffect(() => { const e = story.current; if (e && !still) e.scrollTo({ top: e.scrollHeight, behavior: 'smooth' }); }, [at]);
  useEffect(() => { if (!over || still) return; din('seal'); const id = window.setTimeout(() => sfx(end.good ? 'victory' : 'defeat'), 120); return () => clearTimeout(id); }, [over]);
  const camp = (side: 0 | 1) => {
    const f = side ? b.def : b.att, gen = char(st, side ? t.genD : t.genA), tac = TAC[side ? t.def : t.att], ok = side ? t.okD : t.okA, loss = side ? t.lossD : t.lossA;
    const from = now.beats.findIndex((x) => x.cry?.side === side), told = over || (from >= 0 && at >= from), left = f.n - loss * (over ? 1 : beat?.lost[side] ?? 0);
    return (
      <div class={`zk-c s${side}` + (f.fac === me ? ' ours' : '')}>
        <div class="vs-p">{gen ? <Portrait st={st} ch={gen} /> : <span class="vs-no">{initial(facName(st, f.fac))}</span>}<i>{side ? '守' : '攻'}</i></div>
        <div class="zk-n"><b>{gen?.name ?? (side ? '守将' : '军司马')}{over && <em>{`折${men(loss)}`}</em>}</b><span><Seal st={st} f={f.fac} s={11} />{`${men(left)}人`}</span></div>
        <div class={'zk-k' + (told ? ' on' : '')}><b>{tac.name}</b>{ok !== null && <em class={ok ? 'good' : 'bad'}>{ok ? '成功' : '失败'}</em>}</div>
      </div>
    );
  };
  return (
    <Win cls="zk" label={`${c.name}之战`} r={r} top={top} high onClose={onClose}>
      <header class="zk-h" data-grip>
        {camp(0)}
        <div class="zk-m"><h2>{`${c.name}之战`}</h2><small>{`${d.era} · ${old ? d.season : monthDay(st.turn, st.day)}`}{of > 1 ? ` · ${n}/${of}` : ''}</small></div>
        {camp(1)}
      </header>
      <BattleScene key={round} st={st} b={b} turn={turn} still={still} hand={hand} onBeat={(i, beats) => setNow({ i, beats })} onEnd={() => setOver(true)}>
        {over && <i class={'zk-res ' + (end.good ? 'g' : 'b')}>{end.t}</i>}
      </BattleScene>
      <div class="zk-bar"><i style={{ width: `${over ? Math.round((1 + b.d) * 50) : beat?.bar ?? 50}%` }} /></div>
      <div class="zk-f">
        <div class="zk-story" ref={story}>{t.story.slice(0, at + 1).map((s, i) => <p key={i} class={(i === last ? 'zk-end' : '') + (i === at && !over ? ' new' : '')}>{tx(s)}</p>)}</div>
        <div class="jw-foot">
          <button class="btn on" onClick={onClose}>{n < of ? '下一场' : '关闭'}</button>
          {over ? <button class="mini ghost" onClick={() => { setStill(false); setOver(false); setNow({ i: -1, beats: [] }); setRound(round + 1); }}><I n="again" s={12} />再看一遍</button>
            : <button class="mini ghost" onClick={() => hand.current?.skip()}>跳过</button>}
        </div>
      </div>
    </Win>
  );
}
