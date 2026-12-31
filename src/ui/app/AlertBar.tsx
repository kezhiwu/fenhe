// 提醒图标：一排，长按（悬停）看是什么事，点一下前往。右边另有一列，是正在打的仗。
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { GameState } from '../../engine/core/types';
import { sgn } from '../../engine/core/units';
import { atWar, chiefOf, countiesOf, enemiesOf, facName, scoreOf } from '../../engine/core/util';
import { Seal } from '../kit/common';
import { addSpare } from '../kit/frame';
import { I } from '../kit/icons';
import { tip } from '../kit/tip';
import { LIVE, today } from '../state/live';
import { warTip } from '../window/Parley';
import { type Alert, alertsOf, RULE_COUNT, ruleAt } from './alerts';
import type { Jump } from './desk';

/** 停着的时候当场看一遍；日子走着的时候趁空一条一条地看，看完一轮有变化才换，不耽误画面 */
function useAlerts(st: GameState, run: boolean): Alert[] {
  const seen = useRef<Alert[][]>([]);
  const [, redraw] = useState(0);
  const now = useMemo(() => (run ? null : alertsOf(st)), [run, run ? 0 : st]);
  if (now) seen.current = [now];
  useEffect(() => {
    if (!run) return;
    let i = 0, was = JSON.stringify(seen.current.flat());
    const next: Alert[][] = [];
    return addSpare(() => {
      const s = LIVE.st;
      if (!s) return;
      // 一天的账做到一半，局面可能前后对不上：这一条看不成就先跳过
      try { next[i] = ruleAt(s, i); } catch (e) { if (!today()) throw e; }
      if (++i < RULE_COUNT) return;
      i = 0;
      const all = next.flat(), sig = JSON.stringify(all);
      if (sig !== was) { was = sig; seen.current = [all]; redraw((n) => n + 1); }
    });
  }, [run]);
  return seen.current.flat();
}

/** 正在打的仗：一家一枚，写着战争分，点开就能议和。随宗主参战的附庸不另列 */
export function Wars({ st, right, onJump }: { st: GameState; right: number; onJump: (j: Jump) => void }) {
  const me = st.player, L = enemiesOf(st, me).filter((f) => { const o = chiefOf(st, f); return o === f || !atWar(st, me, o); }).sort((a, b) => countiesOf(st, b).length - countiesOf(st, a).length).slice(0, 4);
  return <div class="wars" style={{ right: `${right}px` }}>{L.map((f) => {
    const v = Math.round(scoreOf(st, me, f)), t = warTip(st, me, f);
    return <button key={f} class="warchip" data-war={f} onClick={() => onJump({ to: 'parley', id: f })} {...tip({ ...t, h: `与${facName(st, f)}交战` })}><Seal st={st} f={f} s={18} /><b class={v < 0 ? 'bad' : v > 0 ? 'good' : ''}>{sgn(v)}</b></button>;
  })}</div>;
}

export function AlertBar({ st, run, left, onJump }: { st: GameState; run: boolean; left: number; onJump: (j: Jump) => void }) {
  return (
    <div class="alerts" style={{ left: `${left}px` }}>
      {useAlerts(st, run).map((a, i) => (
        <button key={i} class={'alert ' + a.tone} data-alert={a.icon} onClick={() => onJump(a.to)} {...tip({ h: a.h, b: a.b, rows: a.rows?.map(([x, y]) => [x, y, '']) })}>
          <span class="alert-i"><I n={a.icon} s={16} /></span>
          {a.n && a.n > 1 ? <span class="alert-c">{a.n}</span> : null}
        </button>
      ))}
    </div>
  );
}
