// 右侧栏：一个郡。郡里各城并排看，太守一处任命。
import { armiesAt } from '../../engine/core/armies';
import type { BuildTarget, County, GameState } from '../../engine/core/types';
import { hz, men, q } from '../../engine/core/units';
import { atWar, county, facName, govOf, junSites, size, wholeJun } from '../../engine/core/util';
import { garrison } from '../../engine/world/field';
import { armyVisible, visibleSet } from '../../engine/world/fog';
import { whyNoWorks } from '../../engine/world/hold';
import { enqueue, qName } from '../../engine/econ/build';
import { queueDays, rankBuilds, WANT } from '../../engine/econ/tend';
import { tierOf, TIERS } from '../../engine/econ/tier';
import { netOut } from '../../engine/econ/yields';
import { regionArt } from '../art/cityart';
import { Seal, Y } from '../kit/common';
import { I } from '../kit/icons';
import { tip } from '../kit/tip';
import { junTitle, siteKind, spanOf } from '../kit/words';
import { ActFn } from '../state/live';
import { CityHead } from '../scene/City';
import { HoldMark } from './Hold';
import { Fore } from './Wary';
import { YieldList } from './yields';

/** 整个郡：郡下各城并列，合计人口、守备和产出。双击地图上任一城打开 */
export function JunPanel({ st, id, act, onCounty, onFac, onChar, onClose }: { st: GameState; id: string; act: ActFn; onCounty: (id: string) => void; onFac: (f: string) => void; onChar: (id: string) => void; onClose: () => void }) {
  const seat = county(st, id), sites = junSites(st, id), me = st.player, whole = wholeJun(st, seat);
  const vis = visibleSet(st, me), seen = sites.filter((c) => vis.has(c.id));
  const sum = (f: (c: County) => number) => sites.reduce((a, c) => a + f(c), 0);
  const outs = sites.map((c) => netOut(st, c)), add = (f: (o: (typeof outs)[number]) => number) => outs.reduce((a, o) => a + f(o), 0);
  const y = { F: add((o) => o.F), P: add((o) => o.P), C: add((o) => o.C), S: add((o) => o.S), iron: add((o) => o.iron), horse: add((o) => o.horse), man: add((o) => o.man) };
  const owners = [...new Set(sites.map((c) => c.owner))], gov = govOf(st, seat);
  const lack = sites.filter((c) => c.owner !== me);
  const todo = sites.filter((c) => c.owner === me && !c.queue.length).map((c) => ({ c, t: rankBuilds(st, c, c.tend)[0]?.t })).filter((x): x is { c: County; t: BuildTarget } => !!x.t);
  return (
    <div class="side jun">
      <CityHead st={st} c={seat} wide={regionArt(seat)}>
        <button class="seal-btn" onClick={() => seat.owner !== 'none' && onFac(seat.owner)} {...tip({ h: facName(st, seat.owner), b: '点击查看该势力。' })}><Seal st={st} f={seat.owner} s={22} /></button>
        <div class="side-t"><b>{junTitle(seat)}</b><span>{`${seat.zhou} · 全郡${hz(sites.length)}处`}</span></div>
        <button class="x" onClick={onClose} aria-label="关闭"><I n="close" /></button>
      </CityHead>
      <div class="side-b">
        <div class="statrow">
          <Y n="pop" v={q('pop', sum((c) => c.pop))} t={{ h: '人口', s: `全郡 ${q('pop', sum((c) => c.pop), true)}`, g: 'pop' }} />
          <Y n="shield" v={men(sum((c) => garrison(st, c)))} t={{ h: '守备', s: `全郡 ${men(sum((c) => garrison(st, c)))}人`, g: 'garrison' }} />
          <span class="y" {...tip({ h: '太守', g: 'governor' })}><I n="person" s={12} />{gov ? <a onClick={() => onChar(gov.id)}>{gov.name}</a> : '无太守'}</span>
        </div>
        <div class="statrow yields"><YieldList y={y} sign /></div>
        <div class="jun-list">
          {sites.map((c) => {
            const here = armiesAt(st, c.id).filter((a) => armyVisible(st, me, a, vis));
            return (
              <button key={c.id} class="jun-row" onClick={() => onCounty(c.id)}>
                <Seal st={st} f={c.owner} s={18} />
                <span class="jun-n"><b>{c.name}<small class="tier2">{TIERS[tierOf(c)].name}</small><HoldMark st={st} c={c} /></b><small>{c.owner !== me ? `${siteKind(c)} · ${facName(st, c.owner)}` : c.queue.length ? `修${qName(c.queue[0].target, c)}，${spanOf(queueDays(st, c)[0])}后成` : c.tend ? `已托付，${WANT[c.tend].name}` : whyNoWorks(st, c) ? `原属${facName(st, c.held!.of)}，和约未定` : '闲置，点击安排营建'}</small></span>
                <span class="jun-v"><span><I n="pop" s={11} />{q('pop', c.pop)}</span><span><I n="order" s={11} />{Math.round(c.order)}</span>{here.length > 0 && <span class={here.some((a) => atWar(st, me, a.fac)) ? 'bad' : ''}><I n="flag" s={11} />{men(here.reduce((a, x) => a + size(x), 0))}</span>}{c.siege && c.siege.p > 0 && <span class="bad"><I n="swords" s={11} />{Math.round(c.siege.p * 100)}%</span>}</span>
              </button>
            );
          })}
        </div>
        <Fore st={st} gains={lack.filter((c) => st.facs[c.owner]?.overlord !== me).map((c) => ({ c, from: c.owner }))} how="take" label="攻取全郡" />
        {todo.length > 0 && (
          <button class="bd best jun-go" data-sfx="build" onClick={() => act((s) => { for (const x of todo) enqueue(s, county(s, x.c.id), x.t); })} {...tip({ h: '合郡动工', b: '为各闲置城池安排当前最需要的一项营建。', rows: todo.map((x) => [x.c.name, qName(x.t, x.c), '']) })}>
            <span class="bd-i"><I n="prod" s={18} /></span>
            <span class="bd-n"><b>合郡动工</b><i class="yi">{hz(todo.length)}城闲着</i></span>
            <span class="bd-g"><small>{todo.map((x) => `${x.c.name}修${qName(x.t, x.c)}`).join('，')}</small></span>
          </button>
        )}
        <p class="info" {...tip('whole_jun')}>{whole ? '全郡归一：产出 +10%，民心 +5。' : !lack.length ? '各处均已在本方手中，占据之地写入和约之后即为全郡归一。' : lack.length < sites.length ? `再取得${lack.map((c) => c.name).join('、')}即可全郡归一：产出 +10%，民心 +5。` : owners.length > 1 ? `此郡分属${owners.map((f) => facName(st, f)).join('、')}。` : ''}</p>
        {seen.length < sites.length && !sites.some((c) => c.owner === me) && <p class="info">城中驻军可能未全部探明。</p>}
      </div>
    </div>
  );
}
