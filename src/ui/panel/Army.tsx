// 右侧栏：一支军团。编成、粮道、行军、下令，拆分与合并。
import { CORPS_BY } from '../../data/corps';
import { armiesAt, armyById, dropArmy } from '../../engine/core/armies';
import { UNITS } from '../../engine/core/content';
import type { Army, GameState } from '../../engine/core/types';
import { hz, joinSp, men, q, troop } from '../../engine/core/units';
import { atWar, char, county, facName, readyOf, size } from '../../engine/core/util';
import { atGate, canEnter, onRoad } from '../../engine/world/field';
import { neighbors } from '../../engine/world/map';
import { demandAt, supplyMap } from '../../engine/econ/supply';
import { setGeneral } from '../../engine/people/posts';
import { sendHome } from '../../engine/realm/tribe';
import { corpsText } from '../../engine/war/corps';
import { HALT, route, setDest, toStorm } from '../../engine/war/march';
import { fill, planFill, UNIT_ORDER } from '../../engine/war/muster';
import { daysLeft, legDays, pathDays, turning } from '../../engine/war/road';
import { attackEstimate, defenseEstimate, mergeArmies, splitArmy } from '../../engine/war/war';
import { Choose } from '../kit/Choose';
import { Face } from '../kit/Face';
import { Act, Bar, Seal, Y } from '../kit/common';
import { I } from '../kit/icons';
import { tip } from '../kit/tip';
import { stormIn } from '../kit/words';
import { ActFn } from '../state/live';

// —— 军团 ——
export function ArmyPanel({ st, id, act, onCounty, onArmy, onClose }: { st: GameState; id: string; act: ActFn; onCounty: (id: string) => void; onArmy: (id: string) => void; onClose: () => void }) {
  const a = armyById(st, id);
  if (!a) return null;
  const me = st.player;
  const mine = a.fac === me;
  const g = char(st, a.gen);
  const loc = county(st, a.loc);
  const n = size(a);
  const others = armiesAt(st, a.loc).filter((x) => x.fac === a.fac && x.id !== a.id);
  const kin = others.filter((x) => x.aux?.of === a.aux?.of && !onRoad(x) && !onRoad(a)); // 番兵自成一营，不与本部合兵
  const F = st.facs[a.fac];
  const gens = () => { const l = readyOf(st, me), lord = char(st, F.ruler); if (lord?.status === 'active') l.push(lord); return l.sort((x, y) => y.lead - x.lead); };
  const moves = mine ? neighbors(a.loc).map((nid) => ({ c: county(st, nid), how: canEnter(st, a, nid) })).filter((x) => x.how) : [];
  const ord = atGate(a) ? `正攻${county(st, a.leg!.to).name}，${stormIn(st, a.leg!.to)}` : turning(a) ? `折返${loc.name}，${hz(daysLeft(a))}日可至` : a.order.k === 'hold' ? '固守' : `${a.order.k === 'attack' ? '进攻' : '移往'}${county(st, a.order.to).name}${a.leg ? `，余${hz(daysLeft(a))}日` : ''}`;
  const path = mine && a.dest ? route(st, a, a.dest) : null;
  return (
    <div class="side">
      <div class="side-h">
        <Seal st={st} f={a.fac} s={22} />{g && <Face st={st} ch={g} s={32} />}
        <div class="side-t"><b>{g ? g.name : '无主将'}{g && F.ruler === g.id ? '（主公）' : ''}</b><span>{onRoad(a) ? '发自' : '驻'} <a onClick={() => onCounty(a.loc)}>{loc.name}</a> · {facName(st, a.fac)}</span></div>
        <button class="x" onClick={onClose} aria-label="关闭"><I n="close" /></button>
      </div>
      <div class="side-b">
        <div class="statrow big">
          <Y n="inf" v={men(a.inf)} t="inf" s={15} /><Y n="arc" v={men(a.arc)} t="arc" s={15} /><Y n="cav" v={men(a.cav)} t="cav" s={15} />
          <span class="y" {...tip('ying')}><b>{men(n)}</b>人</span>
        </div>
        <CorpsLine a={a} />
        <div class="statrow">
          <span class="y" {...tip('morale')}><I n="morale" s={12} />{Math.round(a.morale)}<Bar v={a.morale} w={40} /></span>
          {g && <span class="y" {...tip('general')}>统 {g.lead} · 武 {g.war}</span>}
          {!g && <span class="y bad" {...tip('general')}>无主将</span>}
        </div>
        {mine && (() => {
          const cap = supplyMap(st, me).get(a.loc)?.cap ?? 0, dem = demandAt(st, me, a.loc);
          const r = dem > 0 ? cap / dem : 1;
          return <div class="statrow"><span class={'y' + (r < 1 ? ' bad' : '')} {...tip({ h: '补给', s: `此地可养${men(cap)}人，驻${men(dem)}人`, why: r < 1 ? ['驻军缺粮'] : undefined, g: r < 1 ? 'starve' : 'supply' })}><I n="granary" s={12} />补给 {Math.min(150, Math.round(r * 100))}%</span>{r < 1 && <span class="bad">缺粮</span>}</div>;
        })()}
        <div class="statrow"><span class="y"><I n={a.order.k === 'hold' ? 'hold' : a.order.k === 'attack' ? 'swords' : 'arrow'} s={12} />军令：{ord}</span>
          {mine && (a.order.k !== 'hold' || a.dest) && <button class="mini" onClick={() => act((s) => setDest(s, id, undefined))}>改为固守</button>}
        </div>
        {a.aux && <div class="info" {...tip('borrow')}><I n="flag" s={12} /> {facName(st, a.aux.of)}所借番兵{mine ? (a.aux.until > st.turn ? `，余${hz(a.aux.until - st.turn)}季归部` : '，期满待归') : ''}</div>}
        {mine && (a.dest
          ? <div class="info march-info" {...tip('march')}><I n="flag" s={12} /> 远行往<a onClick={() => onCounty(a.dest!)}>{county(st, a.dest).name}</a>{path ? ` · 约${hz(pathDays(st, a, path))}日` : ''}{path && toStorm(st, me, path).length ? `，须破${hz(toStorm(st, me, path).length)}城` : ''}{a.halt ? `（${HALT[a.halt]}）` : ''}</div>
          : <div class="info" {...tip('march')}>点击地图上的远处城池，可命此军前往。</div>)}
        {mine && moves.length > 0 && (
          <div class="moves">
            {moves.map(({ c, how }) => {
              const att = how === 'attack' ? attackEstimate(st, [a, ...st.armies.filter((x) => x.fac === me && x.id !== a.id && x.order.k === 'attack' && x.order.to === c.id)], c) : 0;
              const def = how === 'attack' ? Math.max(0.3, defenseEstimate(st, c, me)) : 1;
              const r = att / def;
              const on = a.order.k !== 'hold' && a.order.to === c.id;
              return (
                <button key={c.id} class={'mv ' + how + (on ? ' on' : '')} onClick={() => act((s) => { const x = armyById(s, id); if (x) { x.order = { k: how!, to: c.id }; x.dest = undefined; x.halt = undefined; } })} {...tip(how === 'attack' ? { h: `攻${c.name}`, rows: [['本军战力', String(Math.round(att * 10)), ''], ['守军战力', String(Math.round(def * 10)), '']], g: 'power' } : { h: `移往${c.name}` })}>
                  <I n={how === 'attack' ? 'swords' : 'arrow'} s={12} />{c.name}<small class="mv-d">{hz(legDays(st, a, a.loc, c.id))}日</small>
                  {how === 'attack' && <small class={r >= 1.15 ? 'good' : r >= 0.9 ? '' : 'bad'}>{c.owner === 'none' ? '无主 · ' : ''}{r >= 1.5 ? '本军兵力远胜' : r >= 1.15 ? '本军占优' : r >= 0.9 ? '势均力敌' : '敌军占优'}</small>}
                </button>
              );
            })}
          </div>
        )}
        {mine && (
          <div class="govrow">
            <span class="lbl" {...tip('general')}><I n="person" s={12} />主将</span>
            <Choose now={g} none="无" list={gens} say={(x) => <>{x.name} 统{x.lead} 武{x.war}</>} set={(v) => act((s) => setGeneral(s, id, v))} />
          </div>
        )}
        {mine && (
          <div class="acts2">
            {kin.length > 0 && <Act icon="merge" label="合兵" cost={`并同郡${hz(kin.length)}军`} tip={{ h: '合兵', b: '将同郡的本方军团并入此军。' }} onClick={() => act((s) => { const x = armyById(s, id)!; for (const o of s.armies.filter((y) => y.loc === x.loc && y.fac === x.fac && y.id !== id)) mergeArmies(s, x, o); })} />}
            <Act icon="split" label="分兵" cost="分出一半" why={n < 2 ? '兵力太少' : null} tip={{ h: '分兵', b: '分出一半兵马，另成一军。' }} onClick={() => act((s) => { const x = armyById(s, id); if (x) splitArmy(s, x); })} />
            {a.aux ? <Act icon="peace" label="放还番兵" cost="好感 +5" tip="borrow" onClick={() => { act((s) => { const x = armyById(s, id); if (x) sendHome(s, x, 5); }); onClose(); }} /> :
            <Act icon="disband" label="遣散" cost={`兵源 +${men(n * 0.5)}`} tip={{ h: '遣散', b: '解散此军，一半兵员退回[[manpower|兵源]]。' }} onClick={() => { act((s) => { const x = armyById(s, id); if (x) { s.facs[x.fac].manpower += size(x) * 0.5; dropArmy(s, x); } }); onClose(); }} />}
          </div>
        )}
        {mine && loc.owner === me && (
          <div class="recruit">
            <span class="lbl" {...tip('template')}><I n="man" s={12} />补满</span>
            {st.facs[me].templates.map((t) => {
              const p = planFill(st, a, t);
              const add = joinSp(UNIT_ORDER.filter((u) => p.need[u] > 0).map((u) => troop(UNITS[u].name, p.need[u])));
              return <button key={t.id} data-tpl={t.id} class="mini rec" disabled={!!p.why} onClick={() => act((s) => { const x = armyById(s, id); if (x) fill(s, x, t); })} {...tip({ h: `按「${t.name}」补满`, s: p.n ? `自全境征${men(p.n)}人补入` : '已满编', why: p.why ? [p.why] : undefined })}>
                <b>{t.name}</b><small>{add ? `+${add}` : '已满编'}{p.cost.coin ? <> <I n="coin" s={9} />{q('coin', p.cost.coin)}</> : null}</small>
              </button>;
            })}
          </div>
        )}
        {others.length > 0 && <div class="herearmies">{others.map((o) => <button key={o.id} data-lead={o.gen} class="mini" onClick={() => onArmy(o.id)}>{char(st, o.gen)?.name ?? '无主将'} {men(size(o))}人</button>)}</div>}
        {!mine && <div class="info" {...tip('power')}>{atWar(st, me, a.fac) ? '敌军 · ' : ''}守此地战力约 {Math.round(defenseEstimate(st, loc, me) * 10)}</div>}
      </div>
    </div>
  );
}

export function armyTargets(st: GameState, a: Army | undefined): Map<string, 'move' | 'attack'> {
  const m = new Map<string, 'move' | 'attack'>();
  if (!a || a.fac !== st.player) return m;
  for (const n of neighbors(a.loc)) { const h = canEnter(st, a, n); if (h) m.set(n, h); }
  return m;
}

/** 军团面板里的一行：军中有哪几支精兵 */
export const CorpsLine = ({ a }: { a: Army }) => (a.corps?.length ? <div class="statrow">{a.corps.map((x) => { const d = CORPS_BY[x.id]; return d ? <span key={x.id} class="y crp-tag" {...tip({ h: d.name, b: d.note, s: corpsText(d), g: 'corps' })}><I n={d.u} s={12} />{d.name} {men(x.n)}</span> : null; })}</div> : null);
