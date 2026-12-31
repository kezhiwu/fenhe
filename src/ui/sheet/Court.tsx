// 朝堂页：五个集团的影响力、好感、赏赐借重抑制，以及五类政令
import { EST, EST_IDS, type EstId, POL_CATS, POL_COOLDOWN, POLICIES, TIER_NAME, tierOf } from '../../engine/core/estdata';
import type { GameState } from '../../engine/core/types';
import { hz, q, sgn } from '../../engine/core/units';
import { type Mods, modsText } from '../../engine/world/mods';
import { ask, ASK_APP, curb, CURB_LEGIT, CURB_TURNS, estateTarget, gift, GIFT_APP, giftCost, policyCost, policyRamp, polOf, setPolicy, whyAsk, whyCurb, whyGift, whyPolicy } from '../../engine/people/estates';
import { estateOf } from '../../engine/people/posts';
import { RelBar } from '../kit/common';
import { I } from '../kit/icons';
import { tip } from '../kit/tip';
import { ActFn } from '../state/live';
import { useState } from 'preact/hooks';

const scaled = (m: Mods, k: number): Mods => Object.fromEntries(Object.entries(m).map(([a, v]) => [a, (v as number) * k]));
const TIER_CLS = { loyal: 'good', calm: '', angry: 'warn', rebel: 'bad' } as const;

export function CourtSheet({ st, act, onChar }: { st: GameState; act: ActFn; onChar: (id: string) => void }) {
  const me = st.player;
  const F = st.facs[me];
  const [open, setOpen] = useState<EstId | null>(null);
  if (!F.estates) return <div class="info">{F.court || F.rebel ? '朝廷与义军不设世家豪族。' : '世家豪族自下季开始结算。'}</div>;
  const pc = policyCost(st, me);
  const mem = st.chars.filter((c) => c.fac === me && c.status === 'active' && c.id !== F.ruler);
  return (
    <div>
      <div class="estates">
        {EST_IDS.map((g) => {
          const d = EST[g], E = F.estates![g]!;
          const t = tierOf(E.app);
          const tgt = estateTarget(st, me, g);
          const k = Math.max(0.4, Math.min(2, E.sh * 5));
          const fx = t === 'loyal' ? modsText(scaled(d.boon, k)) : t === 'calm' ? '' : modsText(scaled(d.bane, k * (t === 'rebel' ? 1.5 : 1)));
          const gc = giftCost(st, me, g);
          const n = mem.filter((c) => estateOf(st, c) === g);
          const wG = whyGift(st, me, g), wA = whyAsk(st, me, g), wC = whyCurb(st, me, g);
          return (
            <div key={g} class={'est ' + t} data-est={g}>
              <div class="est-h" {...tip({ h: d.name, b: d.note, g: 'estates' })}><I n={d.icon} s={15} /><b>{d.name}</b><span class={'est-t ' + TIER_CLS[t]}>{TIER_NAME[t]}</span></div>
              <div class="est-r" {...tip('clout')}><I n="prestige" s={10} />影响 <span class="est-sh"><i style={{ width: `${Math.round(E.sh * 100)}%` }} /></span><b>{Math.round(E.sh * 100)}%</b>{(E.curb ?? 0) > st.turn && <small class="bad">受抑</small>}</div>
              <div class="est-r" {...tip({ h: '好感', s: `${sgn(E.app)}，趋向 ${sgn(tgt.v)}`, rows: tgt.parts.map((p) => [p.label, sgn(p.v), p.v < 0 ? 'bad' : 'good']), g: 'estate_app' })}><I n="order" s={10} />好感 <RelBar v={E.app} /><b class={E.app < 0 ? 'bad' : ''}>{sgn(E.app)}</b><small>→{Math.round(tgt.v)}</small></div>
              <div class={'est-fx ' + TIER_CLS[t]}>{fx || <span class="muted">暂无动向</span>}</div>
              <button class="est-more" onClick={() => setOpen(open === g ? null : g)}>{hz(n.length)}人{open === g ? '▴' : '▾'}</button>
              {open === g && (
                <div class="est-parts">
                  {n.length > 0 ? <div class="est-mem">{n.slice(0, 12).map((c) => <a key={c.id} class="chip btnchip" onClick={() => onChar(c.id)}>{c.name}</a>)}{n.length > 12 && <small>等</small>}</div> : <div class="muted">麾下无此出身的人物</div>}
                </div>
              )}
              <div class="est-acts">
                <button class="mini gift" data-sfx="coin" disabled={!!wG} onClick={() => act((s) => { gift(s, me, g); })} {...tip({ h: d.giftName, s: `好感 +${GIFT_APP}，四季一次`, why: wG ? [wG] : undefined, g: 'estate_app' })}><I n="gift" s={11} />{d.giftName}<span class="est-c">{gc.coin ? <><I n="coin" s={9} />{q('coin', gc.coin)}</> : <><I n="grain" s={9} />{q('grain', gc.grain)}</>}</span></button>
                <div class="est-2">
                  <button class="mini" disabled={!!wA} onClick={() => act((s) => { ask(s, me, g); })} {...tip({ h: d.ask.name, b: `${d.ask.text}。好感 −${ASK_APP}，须好感 0 以上。`, why: wA ? [wA] : undefined })}><I n="plus" s={10} />{d.ask.name}</button>
                  <button class="mini ghost" disabled={!!wC} onClick={() => act((s) => { curb(s, me, g); })} {...tip({ h: '抑制', b: `大义 −${q('legit', CURB_LEGIT)}，影响 −40%（${hz(CURB_TURNS)}季），好感 −25。`, why: wC ? [wC] : undefined })}><I n="minus" s={10} />抑制<span class="est-c"><I n="legit" s={9} />{q('legit', CURB_LEGIT)}</span></button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
      <div class="sub-h" {...tip({ g: 'policy', s: `推行一项花钱 ${q('coin', pc, true)}，${hz(POL_COOLDOWN)}季内同类不得再改` })}>政令</div>
      <div class="pols">
        {POL_CATS.map((c) => {
          const cur = polOf(F, c.id);
          const ramp = policyRamp(st, F, c.id);
          return (
            <div key={c.id} class="pol-row">
              <div class="pol-cat">{c.name}</div>
              {POLICIES.filter((p) => p.cat === c.id).map((p) => {
                const on = cur === p.id;
                const why = whyPolicy(st, me, p.id);
                const likes = (Object.entries(p.likes) as [EstId, number][]).filter(([, v]) => v);
                return (
                  <div key={p.id} class={'pol' + (on ? ' on' : '')} data-pol={p.id}>
                    <div class="pol-h"><b {...tip({ h: p.name, b: p.note, g: 'policy' })}>{p.name}</b>{on ? <span class="tag">{ramp < 1 ? `推行 ${Math.round(ramp * 100)}%` : '现行'}</span> : p.year && why?.includes('年后') ? <small class="muted">{p.year} 年</small> : null}</div>
                    <div class="pol-n">{p.note}</div>
                    {Object.keys(p.mods).length > 0 && <div class="pol-m">{modsText(p.mods)}</div>}
                    <div class="pol-l">{likes.map(([g, v]) => <span key={g} class={v > 0 ? 'good' : 'bad'}><I n={EST[g].icon} s={9} />{EST[g].name}{sgn(v)}</span>)}{p.clout && (Object.entries(p.clout) as [EstId, number][]).map(([g, k]) => <span key={'c' + g} class="muted">{EST[g].name}影响{k >= 1 ? '+' : '−'}{Math.abs(Math.round((k - 1) * 100))}%</span>)}</div>
                    {!on && <button class="mini" disabled={!!why} onClick={() => act((s) => { setPolicy(s, me, p.id); })} {...tip({ h: `推行${p.name}`, s: `钱 ${q('coin', pc, true)}`, why: why ? [why] : undefined, g: 'policy' })}>推行 <I n="coin" s={9} />{q('coin', pc)}</button>}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}
