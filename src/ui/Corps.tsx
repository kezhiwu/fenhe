// 精兵：这一国养得起哪几支有名有姓的兵，差什么条件，现在折了多少
import { CORPS_BY } from '../data/corps';
import { corpsCap, corpsCost, corpsFor, corpsFull, corpsGoal, corpsHeld, corpsText, raiseCorps, whyCorps } from '../engine/corps';
import { UNITS } from '../engine/content';
import type { Army, GameState } from '../engine/types';
import { char, county } from '../engine/util';
import { hz, men, q } from '../engine/units';
import { I } from './icons';
import type { ActFn } from './Panels';
import { tip } from './tip';
import { unitArt, unitStyle } from './unitart';

export function CorpsSheet({ st, act, onArmy }: { st: GameState; act: ActFn; onArmy: (id: string) => void }) {
  const me = st.player, F = st.facs[me], held = corpsHeld(st, me), cap = corpsCap(st, me);
  const list = corpsFor(st, me).map((d) => { const g = corpsGoal(d, me); return { d, g, ok: !g || g.test(st, me), at: held.get(d.id), lost: !!g?.fail?.(st, me) }; }).filter((x) => x.at || !x.lost).sort((a, b) => Number(!!b.at) - Number(!!a.at) || Number(b.ok) - Number(a.ok));
  if (!list.length) return null;
  return (
    <div class="corps">
      <div class="sub-h" {...tip('corps')}>精兵<small class="muted">已有{hz(held.size)}支，至多养{hz(cap)}支</small></div>
      <div class="crp-row">
        {list.map(({ d, g, ok, at }) => {
          const full = corpsFull(st, me, d), c = corpsCost(st, me, d), why = whyCorps(st, me, d), pic = unitArt(d, me);
          return (
            <div key={d.id} class={'crp' + (at ? ' on' : ok ? '' : ' no')} {...tip({ h: d.name, b: d.note, s: corpsText(d), g: 'corps' })}>
              {pic ? <i class="crp-pic u-pic" style={unitStyle(pic)} /> : <div class="crp-pic"><I n={d.u} s={30} /></div>}
              <div class="crp-b">
                <div class="crp-n"><b>{d.name}</b><small>{UNITS[d.u].name}</small></div>
                <div class="crp-x">{corpsText(d)}</div>
                {at ? <div class="crp-s"><span class="cc-bar"><b style={{ width: `${Math.min(100, (at.n / full) * 100)}%` }} /></span>{men(at.n)}<small>/{men(full)}人</small><a onClick={() => onArmy(at.at.id)}>{char(st, at.at.gen)?.name ?? '无主将'} · {county(st, at.at.loc).name}</a></div>
                  : ok ? <div class="crp-s"><button class="mini" data-sfx="muster" disabled={!!why} onClick={() => act((s) => { raiseCorps(s, me, d.id); })} {...tip({ h: `练成${d.name}`, s: `${men(c.n)}人，于集结地自成一营`, why: why ? [why] : undefined, g: 'corps' })}>成军</button>
                    <span class={F.coin < c.coin ? 'bad' : ''}><I n="coin" s={10} />{q('coin', c.coin)}</span><span class={F.manpower < c.man ? 'bad' : ''}><I n="man" s={10} />{q('manpower', c.man)}</span><span class={F.iron < c.iron ? 'bad' : ''}><I n="iron" s={10} />{q('iron', c.iron)}</span>{c.horse > 0 && <span class={F.horse < c.horse ? 'bad' : ''}><I n="horse" s={10} />{q('horse', c.horse)}</span>}</div>
                    : <div class="crp-s muted">{d.year && !g ? '时机未到' : `须${g?.text}`}</div>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
/** 军团面板里的一行：军中有哪几支精兵 */
export const CorpsLine = ({ a }: { a: Army }) => (a.corps?.length ? <div class="statrow">{a.corps.map((x) => { const d = CORPS_BY[x.id]; return d ? <span key={x.id} class="y crp-tag" {...tip({ h: d.name, b: d.note, s: corpsText(d), g: 'corps' })}><I n={d.u} s={12} />{d.name} {men(x.n)}</span> : null; })}</div> : null);
