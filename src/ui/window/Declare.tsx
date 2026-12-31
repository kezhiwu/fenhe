// 宣战窗：先定名目与目标，再看双方各有哪些人参战、要付什么代价，然后才宣战。
import { useState } from 'preact/hooks';
import { armiesOf } from '../../engine/core/armies';
import { RULES, SCORE } from '../../engine/core/rules';
import type { FacId, GameState } from '../../engine/core/types';
import { hz, men, q } from '../../engine/core/units';
import { alliesOf, atWar, char, county, dateOf, facName, rel, size } from '../../engine/core/util';
import { power } from '../../engine/world/facts';
import { known, roughBatt } from '../../engine/world/fog';
import { aimText, bareCauses, bestCause, type Cause, causes } from '../../engine/realm/cause';
import { callAnswer, callToArms, canDeclare, declareWar, defenders } from '../../engine/realm/diplo';
import { capitalOf, cityArt, cityUrl } from '../art/cityart';
import { useFit, Win } from '../kit/Win';
import { Seal } from '../kit/common';
import { I } from '../kit/icons';
import { tip } from '../kit/tip';
import type { ActFn } from '../state/live';
import { monthDay } from '../state/clock';
import { Fore } from '../panel/Wary';
import { Versus } from './Versus';

const keyOf = (x: Cause) => `${x.cb ?? ''}|${x.k}|${x.at ?? ''}`;
const troops = (st: GameState, f: FacId) => armiesOf(st, f).reduce((s, a) => s + size(a), 0);
/** 兵力：自家、友军和眼线已深的那几家是实数，别家是斥候的估计 */
const heads = (st: GameState, f: FacId) => (known(st, st.player, f) ? `${men(troops(st, f))}人` : `${roughBatt(troops(st, f))}人`);

export function DeclareWin({ st, f, l, r, act, onClose }: { st: GameState; f: FacId; l: number; r: number; act: ActFn; onClose: () => void }) {
  const me = st.player, M = st.facs[me], F = st.facs[f], named = causes(st, me, f), best = bestCause(st, me, f);
  // 最值得打的排在头里
  const list = (named.length ? named : bareCauses(st, me, f)).sort((a, b) => Number(!!best && keyOf(b) === keyOf(best)) - Number(!!best && keyOf(a) === keyOf(best))).slice(0, 12);
  const [on, setOn] = useState(best ? keyOf(best) : ''), cause = list.find((x) => keyOf(x) === on) ?? list[0];
  const friends = alliesOf(st, me).filter((x) => x !== f && st.facs[x]?.alive && !atWar(st, x, f)).map((x) => ({ x, say: callAnswer(st, me, x, f) }));
  const [call, setCall] = useState(() => friends.filter((o) => o.say.ok && st.facs[o.x].overlord === me).map((o) => o.x));
  const foes = [f, ...defenders(st, me, f)], ours = [me, ...call], sum = (L: FacId[]) => L.reduce((s, x) => s + power(st, x), 0), us = sum(ours), them = sum(foes), share = us / Math.max(1, us + them);
  const why = canDeclare(st, me, f), R = rel(st, me, f), d = dateOf(st.turn, st.flags.emperor === 'gone'), cap = capitalOf(st, f);
  const [box, fit] = useFit(on);
  const cost = [
    ...(cause?.cb ? [] : [`师出无名，大义 −${q('legit', RULES.declareLegitCost)}`]),
    ...(R.kin ? [`背弃姻亲，大义 −${q('legit', 10)}`] : []),
    ...(R.hostage && R.hostage.by === me ? [`扣留质子而兴兵，大义 −${q('legit', 10)}`] : []),
  ];
  const go = () => { act((s) => { declareWar(s, me, f, cause); if (atWar(s, me, f)) for (const x of call) callToArms(s, me, x, f); }); onClose(); };
  const where = cause && cause.k !== 'win' ? cause.ids.map((id) => county(st, id).name).join('、') : '';
  // 只有一个名目时，目标一句写在它右边，省下一行
  const aim = cause && (
    <p class="dw-aim" {...tip({ h: '战争目标', s: aimText(st, cause), b: where ? `包括${where}。` : undefined, g: 'aim' })}>
      <I n="flag" s={12} />{cause.k === 'win' ? '野战与攻守的战功足够，即为得手。' : cause.k === 'cap' ? '据有治所一带的六成以上，即为得手。' : '据有该郡的六成以上，即为得手。'}{`得手之后，每季战争分 +${SCORE.aim}。`}
    </p>
  );
  return (
    <Win cls={'jw dw jw' + fit} label={`向${F.name}宣战`} l={l} r={r} top onClose={onClose}>
      <Versus st={st} src={cityUrl(cap ? cityArt(st, cap) : 'g_xian')} title={`向${F.name}宣战`} sub={`${d.era} · ${monthDay(st.turn, st.day)}`} tags={['我', '敌']}
        tools={<button onClick={onClose} aria-label="关闭"><I n="close" s={13} /></button>}
        l={{ gen: char(st, M.ruler), fac: me, n: heads(st, me), own: true, note: M.name }} r={{ gen: char(st, F.ruler), fac: f, n: heads(st, f), own: false, note: F.name }} />
      <div class="dw-b" ref={box}>
        <div class="dw-h" {...tip('cb')}>{named.length ? '名目与目标' : list.length ? '师出无名，目标仅限接壤之郡' : '师出无名，且与对方并不接壤，无可指定之目标'}</div>
        <div class="dw-list">
          {list.map((x) => (
            <button key={keyOf(x)} class={'dw-c' + (cause && keyOf(x) === keyOf(cause) ? ' on' : '')} data-sfx="choose" onClick={() => setOn(keyOf(x))}>
              <b>{x.cb ?? '师出无名'}</b><small>{aimText(st, x)}{x.k !== 'win' && x.ids.length > 1 ? `，共${hz(x.ids.length)}处` : ''}</small>
            </button>
          ))}
          {list.length === 1 && aim}
        </div>
        {list.length !== 1 && aim}
        <div class="dw-sides">
          <div class="dw-side"><span class="lbl">本方</span><span class="dw-p"><Seal st={st} f={me} s={14} />{M.name}</span>
            {friends.map(({ x, say }) => <button key={x} class={'dw-p btnchip' + (call.includes(x) ? ' on' : '')} disabled={!say.ok} onClick={() => setCall(call.includes(x) ? call.filter((y) => y !== x) : [...call, x])}
              {...tip({ h: facName(st, x), s: heads(st, x), b: say.ok ? '点击选定是否请其一同出兵。请出兵者，对本方好感 −10。' : undefined, why: say.ok ? undefined : [say.why], g: 'calltoarms' })}><Seal st={st} f={x} s={14} />{facName(st, x)}</button>)}
          </div>
          <div class="dw-side foe"><span class="lbl">敌方</span>
            {foes.map((x) => <span key={x} class="dw-p" {...tip({ h: facName(st, x), s: heads(st, x), b: x === f ? undefined : '依盟约或附庸之义，将一同参战。' })}><Seal st={st} f={x} s={14} />{facName(st, x)}</span>)}
          </div>
          <div class="dw-vs" {...tip({ h: '军力对比', b: '依营数、士气与郡数折算，计入双方参战各家。' })}><span class="nvs"><i style={{ width: `${Math.round(share * 100)}%` }} /></span><span>{`本方占${hz(Math.round(share * 10))}成`}</span></div>
        </div>
      </div>
      {/* 代价和戒心不随正文滚动，名目再多也看得见 */}
      <div class="pl-c dw-fore">{cause && cause.k !== 'win' && <Fore st={st} gains={cause.ids.map((id) => ({ c: county(st, id), from: f }))} how="take" label="取得目标之地" />}</div>
      <div class="jw-foot">
        <span class="sp dw-cost">
          {cost.length ? <span class="bad">{cost.join('；')}</span> : <span class="good">师出有名，大义无损</span>}
          {why && <span class="bad">{why}</span>}
        </span>
        <button class="mini" onClick={onClose}>暂不宣战</button>
        <button class="btn on" data-sfx="war" disabled={!!why} onClick={go}>宣战</button>
      </div>
    </Win>
  );
}
