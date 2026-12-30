// 议婚的小窗：挑一门亲事，看两家怎么想。
import type { GameState } from '../../engine/core/types';
import { hz, q } from '../../engine/core/units';
import { absDay, ageOf, char } from '../../engine/core/util';
import { isF, mainWife } from '../../engine/world/family';
import { CAND, candidates, GIFTS, propose, SUIT_DAYS, suitCost, suitGains, suitOdds } from '../../engine/people/home';
import { TEMPER, temperOf } from '../../engine/people/ties';
import { Portrait } from '../kit/Face';
import { I } from '../kit/icons';
import { tip } from '../kit/tip';
import { chengShort } from '../kit/words';
import { ActFn } from '../state/live';
import { Stats, Temper } from '../panel/heart';
import { useState } from 'preact/hooks';

/** 议婚：左边一排人选，右边把账算清楚 */
export function MatchWin({ st, id, act, onClose, onChar }: { st: GameState; id: string; act: ActFn; onClose: () => void; onChar: (id: string) => void }) {
  const me = st.player, who = char(st, id), F = st.facs[me];
  const L = who ? candidates(st, me, id) : [];
  const [key, setKey] = useState(L[0]?.key ?? ''), [rank, setRank] = useState<'wife' | 'con'>(who && !isF(who) && mainWife(st, id) ? 'con' : 'wife'), [gift, setGift] = useState<0 | 1 | 2>(1), [kind, setKind] = useState('');
  if (!who) return null;
  const woman = isF(who), shown = kind ? L.filter((c) => c.kind === kind) : L, c = shown.find((x) => x.key === key) ?? shown[0];
  const kinds = [...new Set(L.map((x) => x.kind))];
  const o = c && suitOdds(st, me, id, c, rank, gift), g = c && suitGains(st, me, id, c, rank);
  const go = () => { let ok = false; act((s) => { ok = propose(s, me, id, c!.key, rank, gift, absDay(s)); }); if (ok) onClose(); };
  return (
    <div class="modal-back" onClick={onClose}>
      <div class="modal match" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="议婚">
        <div class="modal-h"><I n="order" s={16} /><span>{woman ? `为${who.name}择婿` : mainWife(st, id) ? `为${who.name}纳室` : `为${who.name}议婚`}</span>
          <div class="mt-tabs"><button class={kind ? '' : 'on'} onClick={() => setKind('')}>全部</button>{kinds.map((k) => <button key={k} class={kind === k ? 'on' : ''} onClick={() => setKind(k)} {...tip({ h: CAND[k].name, rows: [['收益', CAND[k].good, 'good'], ['代价', CAND[k].bad, 'bad']] })}>{CAND[k].name}</button>)}</div>
          <button class="x" onClick={onClose} aria-label="关闭"><I n="close" /></button></div>
        {!c ? <p class="info">暂无年貌相当的人家。一两年后可再查看，疆域与名望提高后人选增多。</p> : (
          <div class="mt">
            <div class="mt-l">
              {shown.map((x) => { const p = suitOdds(st, me, id, x, rank, gift); return (
                <button key={x.key} class={'cand' + (x.key === c.key ? ' on' : '')} onClick={() => setKey(x.key)}>
                  <Portrait st={st} ch={x.ch} cls="cand-img" />
                  <span class="cand-b">
                    <span class="cand-n"><b class="brush">{x.ch.name}</b><small>{ageOf(st, x.ch)}岁</small></span>
                    <span class="cand-w"><i class={'ck k-' + x.kind}>{CAND[x.kind].name}</i>{x.who}</span>
                    <span class="cand-t"><Temper ch={x.ch} /><Stats ch={x.ch} /></span>
                  </span>
                  <em class={p.block ? 'no' : p.p >= 0.6 ? 'hi' : p.p < 0.3 ? 'lo' : ''}>{p.block ? '不可' : chengShort(p.p)}</em>
                </button>
              ); })}
            </div>
            <div class="mt-r">
              <div class="pair">
                <figure onClick={() => onChar(who.id)}><Portrait st={st} ch={who} cls="pair-img" /><figcaption>{who.name}<small>{ageOf(st, who)}</small></figcaption></figure>
                <span class="pair-x"><I n="order" s={22} /></span>
                <figure><Portrait st={st} ch={c.ch} cls="pair-img" /><figcaption>{c.ch.name}<small>{ageOf(st, c.ch)}</small></figcaption></figure>
                <div class="pair-t">
                  <span><i class={'ck k-' + c.kind}>{CAND[c.kind].name}</i>{c.who}</span>
                  {c.ch.note && <span class="muted">{c.ch.note}</span>}
                  <span>性情{TEMPER[temperOf(c.ch)].name}：{TEMPER[temperOf(c.ch)].note}</span>
                  {c.ch.traits.length > 0 && <span>{c.ch.traits.map((t) => <i key={t} class="trait">{t}</i>)}</span>}
                </div>
              </div>
              <div class="mt-o">
                <div class="sgr"><span>名分</span>{(['wife', 'con'] as const).map((r) => <button key={r} class={rank === r ? 'on' : ''} onClick={() => setRank(r)}>{r === 'wife' ? '正室' : '侧室'}</button>)}</div>
                <div class="sgr"><span>{woman ? '嫁妆' : '聘礼'}</span>{GIFTS.map((x, i) => <button key={i} class={gift === i ? 'on' : ''} onClick={() => setGift(i as 0 | 1 | 2)} {...tip({ h: x.name, b: x.note })}>{x.name}<small>{q('coin', suitCost(c, i as 0 | 1 | 2))}</small></button>)}</div>
              </div>
              <div class="mt-g">
                {g!.good.map((x) => <span key={x} class="up">{x}</span>)}
                {g!.bad.map((x) => <span key={x} class="dn">{x}</span>)}
              </div>
              <div class="mt-f">
                <div class="oddbox"><b>{o!.block ? '—' : chengShort(o!.p)}</b><small>把握</small></div>
                <div class="oddparts">{o!.block ? <span class="bad">{o!.block}</span> : o!.parts.map((p) => <span key={p.label} class={p.v < 0 ? 'dn' : 'up'}>{p.label}</span>)}</div>
                <button class="btn" disabled={!!o!.block} data-sfx="choose" onClick={go}>遣媒<small>{hz(SUIT_DAYS[c.kind])}日有回音</small></button>
              </div>
            </div>
          </div>
        )}
        {F.coin < 20 && <p class="info bad">府库不足以支付聘礼。</p>}
      </div>
    </div>
  );
}
