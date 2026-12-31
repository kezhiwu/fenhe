// 郡县页：钱粮四本账，和一城一行的总表。
import { RULES } from '../../engine/core/rules';
import type { GameState } from '../../engine/core/types';
import { dqm, q, qm } from '../../engine/core/units';
import { char, countiesOf } from '../../engine/core/util';
import { total } from '../../engine/world/facts';
import { qName } from '../../engine/econ/build';
import { trade } from '../../engine/econ/grain';
import { ledger } from '../../engine/econ/ledger';
import { netOut } from '../../engine/econ/yields';
import { Act } from '../kit/common';
import { I, RES_COLOR, RES_ICON, RES_NAME } from '../kit/icons';
import { tip } from '../kit/tip';
import { ActFn } from '../state/live';
import { HoldMark, SettleBox } from '../panel/Hold';
import { useState } from 'preact/hooks';

const YQ = { grain: 'grain', coin: 'coin', manpower: 'manpower', sci: 'sci' } as const;

export function Realm({ st, act, onCounty }: { st: GameState; act: ActFn; onCounty: (id: string) => void }) {
  const me = st.player;
  const F = st.facs[me];
  const rep = ledger(st, me);
  const cs = countiesOf(st, me).sort((a, b) => b.pop - a.pop);
  const [book, setBook] = useState<string | null>(null); // 手机上四本账只露总数，点一本展开一本
  return (
    <div>
      <div class="ledgers">
        {(['grain', 'coin', 'manpower', 'sci'] as const).map((k) => {
          const rows = rep[k].map((l) => ({ ...l, s: dqm(YQ[k], l.v) })).filter((l) => l.s !== '±0');
          return (
            <div key={k} class={'lg' + (book === k ? ' on' : '')}>
              <div class="lg-h" style={{ color: RES_COLOR[k] }} onClick={() => setBook(book === k ? null : k)} {...tip(k)}><I n={RES_ICON[k]} s={14} />{RES_NAME[k]} <b>{q(YQ[k], F[k])}</b><span class={total(rep[k]) < 0 ? 'bad' : 'good'}>{dqm(YQ[k], total(rep[k]))}<i class="per">/月</i></span></div>
              <div class="lg-b">{rows.map((l, i) => <div key={i} class="lg-r"><span>{l.label}</span><span class={l.v < 0 ? 'bad' : ''}>{l.s}</span></div>)}</div>
            </div>
          );
        })}
      </div>
      <SettleBox st={st} act={act} />
      <div class="acts2">
        <Act icon="trade" label="粜" cost={<><I n="grain" s={10} />{q('grain', RULES.sellGrain)} → <I n="coin" s={10} />{q('coin', RULES.sellCoin)}</>} why={F.grain < RULES.sellGrain ? '存粮不足' : null} tip="trade_grain" onClick={() => act((s) => { trade(s, me, 'sell'); })} />
        <Act icon="trade" label="籴" cost={<><I n="coin" s={10} />{q('coin', RULES.buyCoin)} → <I n="grain" s={10} />{q('grain', RULES.sellGrain)}</>} why={F.coin < RULES.buyCoin ? '钱不足' : null} tip="trade_grain" onClick={() => act((s) => { trade(s, me, 'buy'); })} />
        <Act icon="auto" label={st.auto ? '自动营建：开' : '自动营建：关'} on={!!st.auto} tip="auto" onClick={() => act((s) => { s.auto = !s.auto; })} />
      </div>
      <table class="tbl tbl2">
        <thead><tr><td>郡县</td><td {...tip('pop')}><I n="pop" s={11} />人口</td><td {...tip('order')}><I n="order" s={11} />民心</td><td {...tip({ h: '余粮', b: '扣除人口食用后每月所余之粮，见[[grain|粮]]。' })}><I n="grain" s={11} />余粮</td><td {...tip('prod')}><I n="prod" s={11} />工</td><td {...tip('coin')}><I n="coin" s={11} />钱</td><td {...tip('sci')}><I n="sci" s={11} />学</td><td {...tip('governor')}>太守</td><td {...tip('build')}>营建</td></tr></thead>
        <tbody>
          {cs.map((c) => {
            const o = netOut(st, c);
            return (
              <tr key={c.id} class="clickrow" onClick={() => onCounty(c.id)}>
                <td class="cname">{c.name}<HoldMark st={st} c={c} /></td>
                <td>{q('pop', c.pop)}</td>
                <td><span class={c.order < 35 ? 'bad' : ''}>{Math.round(c.order)}</span></td>
                <td class={o.F < 0 ? 'bad' : ''}>{dqm('grain', o.F)}</td>
                <td>{qm('prod', o.P)}</td><td>{qm('coin', o.C)}</td><td>{qm('sci', o.S)}</td>
                <td>{char(st, c.governor)?.name ?? <span class="muted">空缺</span>}</td>
                <td>{c.queue.length ? `${qName(c.queue[0].target, c)} ${Math.round((c.queue[0].done / c.queue[0].cost) * 100)}%` : <span class="idle">闲置 · 安排营建</span>}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
