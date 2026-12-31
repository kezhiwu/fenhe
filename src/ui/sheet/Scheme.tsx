// 计策页：上面是各处眼线，下面挑一计、挑一家，看胜算。
import type { GameState, SchemeId } from '../../engine/core/types';
import { odds, q } from '../../engine/core/units';
import { atWar, char, county, facName } from '../../engine/core/util';
import { netOn, waryOf } from '../../engine/world/wary';
import { schemeChance, SCHEMES, schemeValid } from '../../engine/realm/diplo';
import { I } from '../kit/icons';
import { tip } from '../kit/tip';
import { RingBoard } from '../panel/Spy';
import { ActFn } from '../state/live';

export function Scheme({ st, act, onFac }: { st: GameState; act: ActFn; onFac: (f: string) => void }) {
  const me = st.player;
  const F = st.facs[me];
  const enemies = Object.keys(st.facs).filter((f) => atWar(st, me, f) && st.facs[f].alive);
  const net = netOn(st, me);
  const targets = (id: SchemeId): { id: string; label: string }[] => {
    if (id === 'jianmeng') return (net?.by ?? []).map((f) => ({ id: f, label: `${facName(st, f)}（戒心 ${Math.round(waryOf(st, me, f))}）` }));
    if (id === 'jieliang') return enemies.map((f) => ({ id: f, label: `${facName(st, f)}（存粮 ${q('grain', st.facs[f].grain)}）` }));
    if (id === 'lijian') return st.chars.filter((c) => c.status === 'active' && enemies.includes(c.fac) && st.facs[c.fac].ruler !== c.id).sort((a, b) => a.loyalty - b.loyalty).slice(0, 12).map((c) => ({ id: c.id, label: `${c.name}（${facName(st, c.fac)}，忠诚 ${Math.round(c.loyalty)}）` }));
    return st.counties.filter((c) => c.owner !== me && c.owner !== 'none' && enemies.includes(c.owner)).sort((a, b) => a.order - b.order).slice(0, 14).map((c) => ({ id: c.id, label: `${c.name}（民心 ${Math.round(c.order)}）` }));
  };
  const adv = char(st, F.advisor) ?? char(st, F.ruler);
  return (
    <div>
      <RingBoard st={st} act={act} onFac={onFac} />
      <div class="cur"><I n="scheme" s={15} />{F.scheme ? <>本季施计：<b class="brush">{SCHEMES[F.scheme.id].name}</b> → {st.facs[F.scheme.target]?.name ?? char(st, F.scheme.target)?.name ?? county(st, F.scheme.target)?.name}，{odds(schemeChance(st, me, F.scheme.id, F.scheme.target))} <button class="mini ghost" onClick={() => act((s) => { s.facs[me].scheme = null; })}>作罢</button></> : '本季尚未施计'}<span class="info" {...tip('advisor')}>主谋 {adv?.name}（谋 {adv?.wit}）</span></div>
      {!enemies.length && !net && <div class="info">当前无可施计的对象。</div>}
      <div class="schemes">
        {(Object.keys(SCHEMES) as SchemeId[]).map((id) => {
          const d = SCHEMES[id];
          const ts = targets(id);
          return (
            <div key={id} class="scard" data-scheme={id}>
              <b {...tip({ h: d.name, b: d.desc, g: 'scheme' })}>{d.name}</b><span>{d.desc}</span>
              <span class="muted">{d.cost.coin ? <><I n="coin" s={10} />{q('coin', d.cost.coin)}</> : null}{d.cost.prestige ? <><I n="prestige" s={10} />{q('prestige', d.cost.prestige)}</> : null}</span>
              <div class="stgts">
                {ts.length ? ts.map((t) => {
                  const why = schemeValid(st, me, id, t.id);
                  const p = schemeChance(st, me, id, t.id);
                  return <button key={t.id} data-to={t.id} class="mini" disabled={!!why} onClick={() => act((s) => { s.facs[me].scheme = { id, target: t.id }; })} {...tip({ h: d.name, s: odds(p), why: why ? [why] : undefined, g: 'odds' })}>{t.label} · {odds(p)}</button>;
                }) : <span class="muted">无可选目标</span>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
