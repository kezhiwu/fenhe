// 决议页：进位、立储、附庸，以及离收官还差什么。
import { TRAITS as NATION } from '../../data/abroad/traits';
import type { GameState } from '../../engine/core/types';
import { hz, q } from '../../engine/core/units';
import { ageOf, char, countiesOf, county, facName } from '../../engine/core/util';
import { RANK_NAME, rankTitle } from '../../engine/world/facts';
import { heirCandidates } from '../../engine/world/family';
import { grandHave, grandOf, realmy } from '../../engine/world/spheres';
import { rankUp, rankUpReqs, stateName } from '../../engine/people/life';
import { unifyNeed } from '../../engine/realm/closing';
import { Bar } from '../kit/common';
import { I } from '../kit/icons';
import { tip } from '../kit/tip';
import { ActFn } from '../state/live';
import { LiegeCard } from '../panel/Liege';
import { StrainCard } from '../panel/Strain';
import { Closings } from './Works';
import { Fragment } from 'preact';

// —— 决议：爵位、储君、天子、附庸、迁都 ——
export function Decide({ st, act, onFac, onCounty, onChar }: { st: GameState; act: ActFn; onFac: (f: string) => void; onCounty: (id: string) => void; onChar: (id: string) => void }) {
  const me = st.player;
  const F = st.facs[me];
  const ruler = char(st, F.ruler);
  const rq = rankUpReqs(st, me);
  const kin = ruler ? heirCandidates(st, me, ruler.id) : [];
  const sons = st.chars.filter((c) => c.status === 'active' && c.fac === me && ruler && (c.father === ruler.id || c.adopted === ruler.id || (ruler.father && c.father === ruler.father)) && c.id !== ruler.id);
  const kids = ruler ? st.chars.filter((c) => c.status === 'unborn' && c.father === ruler.id && ageOf(st, c) >= 0) : []; // 还没出世的不算
  const emp = st.flags.emperor;
  const mySeats = countiesOf(st, me).filter((c) => c.kind === 'seat' && c.id !== F.capital).sort((a, b) => b.pop - a.pop);
  const RANK_FX = ['', '钱、兵源 +5%，民心 +2，部下忠诚 +3', '钱、兵源再 +5%，民心 +2，忠诚 +3', '再进一级，并改元'];
  return (
    <div class="decide">
      {realmy(me) && NATION[me] && <div class="dcard dream">
        <b><I n="flag" s={14} />大业 · {grandHave(st, me)}/{unifyNeed(st)}</b>
        <span>{NATION[me].dream}。</span>
        <Bar v={grandHave(st, me)} max={unifyNeed(st)} tone="#A8322A" w={150} />
        <span class="muted">志在必得之地共 {grandOf(me).size} 处，据有 {unifyNeed(st)} 处、位至{rankTitle(me, 3)}，大业即成。</span>
        <span class="muted">还缺：{[...grandOf(me)].filter((x) => county(st, x).owner !== me && st.facs[county(st, x).owner]?.overlord !== me).slice(0, 9).map((x, i) => <Fragment key={x}>{i ? '、' : ''}{county(st, x).name}</Fragment>)}</span>
      </div>}
      <Closings st={st} act={act} />
      <div class="dcard" data-dc="rank">
        <b {...tip('rank')}><I n="prestige" s={14} />{realmy(me) ? <>位号 · {rankTitle(me, F.rank)}</> : <>爵位 · {F.rank ? `${F.title ?? stateName(st, me)}${RANK_NAME[F.rank]}` : RANK_NAME[0]}</>}</b>
        {rq ? <>
          <span>{realmy(me) ? `进称${rankTitle(me, rq.to)}` : `进位为${stateName(st, me)}${RANK_NAME[rq.to]}`}</span><span>{RANK_FX[rq.to]}</span>
          {rq.reqs.map((r, i) => <span key={i} class={r.ok ? 'good' : 'bad'}>{r.ok ? '✓' : '✗'} {r.label}</span>)}
          <button class="btn brush" data-sfx="triumph" disabled={!rq.reqs.every((r) => r.ok)} onClick={() => act((s) => rankUp(s, me))} {...tip({ g: 'rank', s: `名望 −${q('prestige', rq.cost)}` })}>进位</button>
        </> : <span class="muted">{F.overlord ? `依附于${facName(st, F.overlord)}，不得进位` : '已登大位'}</span>}
      </div>
      <StrainCard st={st} act={act} />
      <div class="dcard" data-dc="heir">
        <b {...tip('heir')}><I n="person" s={14} />储君</b>
        <span>主公{ruler?.name}，年{ruler ? hz(ageOf(st, ruler)) : '?'}{ruler && ageOf(st, ruler) >= 55 ? '，春秋已高' : ''}</span>
        <span>嗣位者：{kin[0] ? `${kin[0].name}（${ageOf(st, kin[0])} 岁${F.heir === kin[0].id ? '，已册立' : '，按长幼'}）` : <span class="bad">无人；主公去世后由众将推举</span>}</span>
        <div class="chips">{sons.map((c) => <button key={c.id} class={'chip btnchip' + (F.heir === c.id ? ' on' : '')} onClick={() => act((s) => { s.facs[me].heir = c.id; })} {...tip({ h: `立${c.name}为储`, g: 'heir' })}><I n="person" s={11} />立{c.name}<small>{ageOf(st, c)}岁 统{c.lead} 政{c.pol}</small></button>)}</div>
        {!sons.length && <span class="muted" {...tip('heir')}>尚无出仕的子弟兄弟</span>}
        {kids.length > 0 && <span>膝下：{kids.map((c, i) => <Fragment key={c.id}>{i ? '、' : ''}<a onClick={() => onChar(c.id)}>{c.name}（{Math.max(0, ageOf(st, c))} 岁）</a></Fragment>)}</span>}
      </div>
      {F.revenge && st.facs[F.revenge]?.alive && (
        <div class="dcard">
          <b {...tip('revenge')}><I n="war" s={14} />血仇</b>
          <span>主公誓报<a onClick={() => onFac(F.revenge!)}>{facName(st, F.revenge)}</a>之仇。</span>
        </div>
      )}
      <div class="dcard" data-dc="emperor">
        <b {...tip('emperor')}><I n="legit" s={14} />天子</b>
        <span>{emp === 'gone' ? '汉祚已绝。' : emp === me ? `汉帝在本方控制下（${county(st, String(st.flags.emperorAt ?? 'yingchuan')).name}）。` : emp ? `汉帝在${facName(st, emp)}控制下（${county(st, String(st.flags.emperorAt ?? 'yingchuan')).name}）。` : '汉帝下落不明。'}</span>
        {emp && emp !== 'gone' && emp !== me && <button class="mini" onClick={() => onCounty(String(st.flags.emperorAt ?? 'yingchuan'))}>查看{county(st, String(st.flags.emperorAt ?? 'yingchuan')).name}</button>}
      </div>
      <LiegeCard st={st} act={act} onFac={onFac} />
      <div class="dcard" data-dc="capital">
        <b {...tip('move_capital')}><I n="home" s={14} />迁都</b>
        <span>治所：{county(st, F.capital).name}</span>
        <div class="chips">{mySeats.slice(0, 10).map((c) => <button key={c.id} class="chip btnchip" disabled={F.prestige < 20} onClick={() => act((s) => { const G = s.facs[me]; G.prestige -= 20; G.capital = c.id; const cc = county(s, c.id); cc.blds.walls = Math.min(3, (cc.blds.walls ?? 0) + 1); s.log.unshift({ turn: s.turn, text: `${G.name}迁治所于${cc.name}` }); })} {...tip({ h: `迁都${c.name}`, s: `名望 −${q('prestige', 20)}`, why: F.prestige < 20 ? ['名望不足'] : undefined, g: 'move_capital' })}>{c.name}<small>{q('pop', c.pop)}口</small></button>)}</div>
      </div>
    </div>
  );
}
