// 后半局的界面：国之大役一页、决议里的收官一栏、招降的胜算提示
import { closeGame, closings, PROCLAIM, proclaim, proclaimCost, shareOf, summonCost, summonOdds, whyProclaim, whySummon } from '../engine/closing';
import { proclaimed } from '../engine/late_tales';
import { modsText } from '../engine/mods';
import type { GameState } from '../engine/types';
import { hz, odds, q } from '../engine/units';
import { facName } from '../engine/util';
import { startWork, stopWork, whyWork, WORK, workCost, workGoing, workLv, workMods, workPay, WORK_ORDER, WORK_ORDER_FAST, WORK_TOP, WORKS } from '../engine/works';
import { Act, Bar } from './common';
import { I } from './icons';
import type { ActFn } from './Panels';
import { tip } from './tip';
import { useState } from 'preact/hooks';

export function WorksSheet({ st, act }: { st: GameState; act: ActFn }) {
  const me = st.player, F = st.facs[me], cur = F.work, W0 = cur && WORK[cur.id], pay = workPay(F);
  const [ask, setAsk] = useState(false);
  return (
    <div>
      {W0 && cur && pay ? (
        <div class="wk-now">
          <I n={W0.icon} s={22} />
          <div class="wk-l">
            <b class="wk-t">{workLv(F, cur.id) ? `${W0.name}第${hz(workLv(F, cur.id) + 1)}期` : W0.name}</b>
            <span>{W0.note}</span>
            <span class="wk-bar"><Bar v={cur.done} max={cur.turns} w={170} />{workGoing(F) ? `还需${hz(Math.ceil((cur.turns - cur.done) / cur.pace))}季` : <em class="bad">钱粮不足，工程暂停</em>}</span>
          </div>
          <div class="wk-r">
            <span>每季 <I n="coin" s={11} />{q('coin', pay.coin)}　<I n="grain" s={11} />{q('grain', pay.grain)}</span>
            <span class="muted">{`各郡民心 −${cur.pace > 1 ? WORK_ORDER_FAST : WORK_ORDER}`}</span>
            <div class="chips">
              <button class={'mini' + (cur.pace === 1 ? ' on' : '')} onClick={() => act((s) => { s.facs[me].work!.pace = 1; })} {...tip({ h: '缓办', b: '避开农时，花费不变。' })}>缓办</button>
              <button class={'mini' + (cur.pace === 2 ? ' on' : '')} onClick={() => act((s) => { s.facs[me].work!.pace = 2; })} {...tip({ h: '急办', b: '工期减半，每季花费加倍，民心下降更多。' })}>急办</button>
              <button class="mini ghost" onClick={() => (ask ? act((s) => stopWork(s, me)) : setAsk(true))} {...tip({ h: '罢役', b: '已支付的钱粮不退还，民心不再受影响。' })}>{ask ? '确定罢役' : '罢役'}</button>
            </div>
          </div>
        </div>
      ) : <div class="wk-none" {...tip('works')}>同时限办一项。钱粮分季支付，不足则停工；建成后效果永久，并可逐期续修。</div>}
      <div class="wks">
        {WORKS.map((W) => {
          const c = workCost(st, me, W), why = whyWork(st, me, W), lv = workLv(F, W.id), done = lv > 0;
          return (
            <div key={W.id} class={'wk' + (done ? ' done' : cur?.id === W.id ? ' going' : '')}>
              <div class="wk-h"><I n={W.icon} s={15} /><b>{W.name}</b>{done ? <span class="tag">{lv > 1 ? `已修${hz(lv)}期` : '已成'}</span> : <small>{hz(W.turns)}季</small>}</div>
              <div class="wk-n">{W.note}</div>
              <div class="wk-m">{modsText(workMods(W, lv))}</div>
              {lv < WORK_TOP && (
                <div class="wk-f">
                  <span><I n="coin" s={10} />{q('coin', c.coin)}　<I n="grain" s={10} />{q('grain', c.grain)}</span>
                  {cur?.id !== W.id && <button class="mini brush" data-sfx="build" disabled={!!why} onClick={() => act((s) => startWork(s, me, W.id))} {...tip({ h: done ? `${W.name}第${hz(lv + 1)}期` : W.name, s: `工期${hz(W.turns)}季`, b: done ? `修成后：${modsText(workMods(W, lv + 1))}` : undefined, why: why ? [why] : undefined, g: 'works' })}>{done ? '再修一期' : '动工'}</button>}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** 决议页：天下大势——传檄与三种收官 */
export function Closings({ st, act }: { st: GameState; act: ActFn }) {
  const me = st.player, list = closings(st), share = shareOf(st, me), why = whyProclaim(st, me);
  const [ask, setAsk] = useState<string | null>(null);
  return (
    <div class="dcard wide">
      <b {...tip('closing')}><I n="flag" s={14} />天下形势</b>
      <span class="dc-share">{`本方连同附庸据有天下${Math.round(share * 100)}%的郡`}<Bar v={share * 100} max={100} w={150} /></span>
      <div class="cls">
        <div class="cl">
          <b>传檄天下</b>
          <span class="muted">招谕各方：小国或举国归降，大国或奉表称臣，部族或遣使内附。</span>
          <button class="mini brush" data-sfx="triumph" disabled={!!why} onClick={() => act((s) => proclaimed(s, proclaim(s, me)))} {...tip({ h: '传檄天下', s: `名望 −${q('prestige', PROCLAIM.prestige)}，钱 −${q('coin', proclaimCost(st, me))}`, why: why ? [why] : undefined, g: 'closing' })}>传檄</button>
        </div>
        {list.map((c) => (
          <div key={c.id} class={'cl' + (c.ok ? ' ok' : '')}>
            <b>{c.name}</b>
            <span class="muted">{c.note}</span>
            {c.reqs.map((r, i) => <span key={i} class={r.ok ? 'good' : 'bad'}>{r.ok ? '✓' : '✗'} {r.label}</span>)}
            <button class="mini" disabled={!c.ok} onClick={() => (ask === c.id ? act((s) => closeGame(s, c.id)) : setAsk(c.id))}>{ask === c.id ? '确定，结束本局' : '就此收官'}</button>
          </div>
        ))}
      </div>
    </div>
  );
}

/** 势力面板里的招降按钮（两种：寻常遣使，重赂左右） */
export function SummonActs({ st, f, act }: { st: GameState; f: string; act: ActFn }) {
  const me = st.player, F = st.facs[me], s0 = F.summon?.to === f ? F.summon : null;
  return (
    <>
      {([false, true] as const).map((bribe) => {
        const why = whySummon(st, me, f, bribe), o = summonOdds(st, me, f, bribe), on = !!s0 && s0.bribe === bribe;
        if (bribe && whySummon(st, me, f, false) && !on) return null;
        return (
          <Act key={String(bribe)} brush icon="scheme" label={on ? '使者在途' : bribe ? '重赂招降' : '遣使招降'} on={on} why={on ? null : why}
            cost={<><I n="coin" s={10} />{q('coin', summonCost(st, me, f, bribe))}</>}
            tip={{ h: bribe ? '重赂招降' : '遣使招降', s: `${odds(o.p)}，季末判定`, rows: o.parts.map((p) => [p.label, `${p.v > 0 ? '+' : '−'}${Math.abs(Math.round(p.v * 100))}%`, p.v < 0 ? 'bad' : 'good']), b: `成功则${facName(st, f)}举国归降，疆域、兵马与人物均归本方。` }}
            onClick={() => act((s) => { const G = s.facs[me]; G.summon = on ? undefined : { to: f, bribe }; })} />
        );
      })}
    </>
  );
}
