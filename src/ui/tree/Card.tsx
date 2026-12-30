// 任务送到案前的弹窗：事件要裁定、任务完成、危机来了、路线结局；最终结局另有整屏的画。
import { TRIBE } from '../../data/tribes';
import type { GameEvent, GameState } from '../../engine/core/types';
import { modWord } from '../../engine/world/mods';
import { treeOf } from '../../engine/tree';
import { did, epilogue, keepsakes, keptOf, permSum, view } from '../../engine/tree/run';
import { useFit, Win } from '../kit/Win';
import { I } from '../kit/icons';
import { tip } from '../kit/tip';
import { Gains, Keeps, KIND, Mark, Pic, readGain, Tint } from './bits';

const backOf = (st: GameState) => (TRIBE[st.player] ? 'haidong' : 'sili');
export function TreeCard({ st, ev, l, r, high, onPick, onFold }: { st: GameState; ev: GameEvent; l: number; r: number; high?: boolean; onPick: (opt: string) => void; onFold?: () => void }) {
  const [box, fit] = useFit(), T = treeOf(st.player), d = ev.data ?? {}, n = T.by[String(d.node)], back = backOf(st), img = String(d.img || (n?.img ?? '')) || `r:${back}`, one = ev.options[0];
  if (d.end) {
    const next = T.vols[Number(d.vol)];
    return (
      <Win cls="tw turn" label={ev.title} l={0} r={0} high={high}>
        <div class="tw-pic"><Pic img={img} back={back} /></div>
        <div class="main">
          <div class="tw-t">
            <span class="t-kick">路线结局</span><h2 data-lit>{ev.title}</h2><p data-lit>{ev.body}</p>
            <Gains list={one.effects.map(readGain)} />
            {next && <p>{`游戏继续进行，第${next.no}卷「${next.name}」随即开放。`}</p>}
          </div>
          <div class="tw-f"><button class="btn pale" data-sfx="page" onClick={() => onPick('end')}>就此结束，进入结算</button><button class="btn" data-sfx="choose" onClick={() => onPick('ok')}>继续游戏</button></div>
        </div>
      </Win>
    );
  }
  const [kick, tone] = d.risk ? ['危机', 'red'] : d.late ? ['后续', 'blue'] : d.bad ? ['未能达成', 'red'] : d.fin ? ['任务完成', ''] : [n ? KIND[n.kind].n : '事件', 'blue'];
  return (
    <Win cls={'tw fit' + fit} label={ev.title} l={l} r={r} high={high}>
      <header class="bn" data-grip>
        <Pic img={img} back={back} />
        <span class={'bn-kick ' + tone}>{kick}</span>
        <div class="bn-t"><h2 data-lit>{ev.title}</h2>{n?.year && <small>{`公元 ${n.year} 年 · ${n.src === '演' ? '演义' : '史实'}`}</small>}</div>
        {onFold && <div class="bn-tools"><button data-sfx="page" onClick={onFold} aria-label="先看地图" {...tip({ h: '先看地图', b: '收起此事件，可点击右下角「待决事件」重新打开。' })}><I n="min" s={13} /></button></div>}
      </header>
      <div class="tw-b" ref={box}><p data-lit>{ev.body}</p>{ev.options.length === 1 && one.effects.length > 0 && <Gains list={one.effects.map(readGain)} />}</div>
      <div class="tw-f">
        {ev.options.length === 1 ? <button class="btn" data-sfx="choose" onClick={() => onPick(one.id)}>{one.label}</button>
          : <div class="tw-opts">{ev.options.map((o) => <button key={o.id} class="t-opt" data-sfx="choose" disabled={!!o.disabled} onClick={() => onPick(o.id)}><b data-lit>{o.label}</b><Gains list={o.effects.map(readGain)} />{o.disabled && <small class="bad">{o.disabled}</small>}</button>)}</div>}
      </div>
    </Win>
  );
}

/** 因任务收场：先铺满一屏的画 */
export function Grand({ st, onRecord, onGo }: { st: GameState; onRecord: () => void; onGo?: () => void }) {
  const T = treeOf(st.player), n = T.by[st.over!.node ?? ''], F = st.facs[st.player], back = backOf(st);
  return (
    <div class="grand" role="dialog" aria-label={st.over!.title}>
      <Pic img={n?.img ?? `r:${back}`} back={back} /><div class="veil" /><div class="rim" />
      <div class="big">
        <span class="t-kick">{n && !n.final ? '路线结局' : '最终结局'} · {F.name}</span>
        <h2 data-lit>{st.over!.title}</h2><p data-lit>{st.over!.text}</p>
        <div class="acts"><button data-sfx="page" onClick={onRecord}>查看史录</button>{onGo && <button class="pale" onClick={onGo}>继续经营</button>}</div>
      </div>
    </div>
  );
}
/** 结算里「任务」一页 */
export function TreeRecord({ st }: { st: GameState }) {
  const v = view(st, st.player), { T, S } = v, done = S.order.filter((id) => did(S, id)), ends = T.nodes.filter((n) => n.kind === '终' && did(S, n.id)), sum = permSum(v), notes = epilogue(v), keeps = keepsakes(v), k = keptOf(v);
  const picks = done.filter((id) => T.by[id] && (T.by[id].opts.length > 1 || T.by[id].kind === '岔')).length;
  return (
    <div class="end-tree">
      <div class="t-nums"><div><b>{`${done.length}/${T.nodes.length}`}</b><span>完成任务</span></div><div><b>{picks}</b><span>重大抉择</span></div><div><b>{k.claims.length}</b><span>永久宣称</span></div><div><b>{k.perm.length}</b><span>永久修正</span></div></div>
      {ends.length > 0 && <div class="t-chips">{ends.map((n) => <span key={n.id} class="t-chip done"><Mark k={n.kind} s={19} /><span data-lit>{n.name}</span><small>{n.final ? '最终结局' : '路线结局'}</small></span>)}</div>}
      {notes.length > 0 && <ul>{notes.map((t) => <li key={t} data-lit>{t}</li>)}</ul>}
      {keeps.length > 0 && <Keeps T={T} list={keeps.map((x) => x.text)} />}
      {sum.length > 0 && <div class="t-sum">{sum.map(([m, x]) => <div key={m}><Tint text={modWord(m, x)} /></div>)}</div>}
    </div>
  );
}
