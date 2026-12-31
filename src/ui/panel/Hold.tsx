// 新得之地归没归心：占据、编户、民变。城池、全郡、郡县页都用这里的说法，编户之策也在这里定。
import { HOLD } from '../../engine/core/rules';
import type { County, GameState } from '../../engine/core/types';
import { hz, men, q, sgn } from '../../engine/core/units';
import { facName } from '../../engine/core/util';
import { freshOf, glutDrag, glutOf, holdOf, tameFame, tameLeft, tameRate } from '../../engine/world/hold';
import { mobOf, riotRate, riotTo } from '../../engine/realm/settle';
import { Bar } from '../kit/common';
import { I } from '../kit/icons';
import { tip, type TipData } from '../kit/tip';
import type { ActFn } from '../state/live';

const pct = (v: number) => `${Math.round(v * 100)}%`;
const up = (m: number) => `${m >= 1 ? '+' : '−'}${Math.abs(Math.round((m - 1) * 100))}%`;

export function holdTip(st: GameState, c: County): TipData | null {
  const h = holdOf(st, c);
  if (h === 'held') return { h: '占据', s: `原属${facName(st, c.held!.of)}`, rows: [['赋税、粮、学识', pct(HOLD.held), 'bad'], ['征兵、营建', '不可', 'bad']], b: '和约议定之前，名分仍属原主。写入和约者归占据一方，其余各归旧主。', g: 'held' };
  if (h !== 'new') return null;
  const { parts } = tameRate(st, c);
  return { h: '编户', s: `已办 ${pct(c.tame ?? 0)}，约${hz(tameLeft(st, c))}季后完成`, rows: [['赋税、粮、学识', pct(HOLD.fresh), 'bad'], ...parts.map((p) => [p.label, up(p.v), p.v < 1 ? 'bad' : 'good'] as [string, string, 'good' | 'bad'])], g: 'tame' };
}
export function riotTip(st: GameState, c: County): TipData {
  const { v, parts } = riotRate(st, c), to = riotTo(st, c);
  return { h: '民变', s: `${Math.round(c.riot ?? 0)}，每季 ${sgn(v)}`, rows: parts.map((p) => [p.label, sgn(p.v), p.v > 0 ? 'bad' : 'good']), b: `满 100 即起事，约${men(mobOf(c))}人。驻军不及此数，则${to === 'none' ? '此地脱离治下' : `此地复归${facName(st, to)}`}。`, g: 'riot' };
}
/** 一小枚：占据、编户几成。已治之地没有 */
export function HoldMark({ st, c }: { st: GameState; c: County }) {
  const h = holdOf(st, c);
  return h === 'own' ? null : <i class={'hold-m ' + h}>{h === 'held' ? '占据' : `编户 ${pct(c.tame ?? 0)}`}</i>;
}

/** 城池面板里的一行：占据的可以就近议和，编户的看还要几季，民变酿到几分 */
export function HoldRow({ st, c, onParley }: { st: GameState; c: County; onParley: (f: string) => void }) {
  const h = holdOf(st, c), mine = c.owner === st.player, r = Math.round(c.riot ?? 0);
  if (h === 'own' && !(mine && r >= 1)) return null;
  if (!mine && h !== 'held') return null;
  return (
    <div class={'holdrow ' + h}>
      {h === 'held' && <span class="y" {...tip(holdTip(st, c))}><I n="flag" s={12} />{`占据之地，原属${facName(st, c.held!.of)}`}</span>}
      {h === 'new' && <span class="y" {...tip(holdTip(st, c))}><I n="ledger" s={12} />编户 {pct(c.tame ?? 0)}<Bar v={(c.tame ?? 0) * 100} w={54} tone="#C98A2B" />{`约${hz(tameLeft(st, c))}季`}</span>}
      {mine && r >= 1 && <span class={'y' + (r >= 60 ? ' bad' : '')} {...tip(riotTip(st, c))}><I n="war" s={12} />民变 {r}<Bar v={r} w={30} tone={r >= 60 ? '#A8322A' : '#C98A2B'} /></span>}
      {h === 'held' && mine && <button class="mini" onClick={() => onParley(c.held!.of)}>议和</button>}
    </div>
  );
}

const PACE = ['缓办', '照办', '急办'] as const;
/** 郡县页的一段：未治之地有多少、顾得过来多少，编户缓办还是急办 */
export function SettleBox({ st, act }: { st: GameState; act: ActFn }) {
  const me = st.player, F = st.facs[me], g = glutOf(st, me), n = freshOf(st, me).length, fame = tameFame(st, me), now = F.settle ?? 1, drag = glutDrag(g.k);
  if (g.load < 0.05) return null;
  return (
    <div class="setb">
      <span class="y" {...tip({ h: '未治之地', s: `${g.load.toFixed(0)}，官吏可理 ${g.room.toFixed(0)}`, rows: g.parts.map((p) => [p.label, sgn(p.v), 'good']), g: 'glut' })}><I n="county" s={13} />未治之地 <Bar v={g.k * 100} w={90} tone={g.k > 1 ? '#A8322A' : g.k > HOLD.from ? '#C98A2B' : '#4F7A45'} /><b class={g.k > 1 ? 'bad' : ''}>{pct(g.k)}</b></span>
      {drag > 0 && <span class="bad">各地民心 −{drag}</span>}
      <span class="sp" />
      {n > 0 && <span class="y" {...tip('tame')}>{`编户${hz(n)}处`}</span>}
      {n > 0 && <span class="seg sm">{PACE.map((x, i) => <button key={x} class={now === i ? 'on' : ''} onClick={() => act((s) => { s.facs[me].settle = i as 0 | 1 | 2; })}
        {...tip({ h: x, s: i === 1 ? undefined : `进度 ${up(HOLD.pace[i])}`, b: i === 2 ? '各地编户加快，名望耗费随之增加，另按各城赋税付钱。' : i === 0 ? '各地编户放慢，名望耗费随之减少。' : '编户的寻常办法。', g: 'tame' })}>{x}</button>)}</span>}
      {n > 0 && <span class="y" {...tip('prestige')}><I n="prestige" s={12} />{`每季 −${q('prestige', fame)}`}</span>}
    </div>
  );
}
