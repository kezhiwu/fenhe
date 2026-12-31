// 理念页：几个空槽，放哪几组理念。
import { EN } from '../../i18n/lang';
import { COMBOS, IDEA_CAT, IDEA_GROUP, IDEA_GROUPS, SLOT_AT } from '../../engine/core/content';
import type { GameState } from '../../engine/core/types';
import { hz, q } from '../../engine/core/units';
import { groupDone, modsText } from '../../engine/world/mods';
import { buyIdea, dropGroup, ideaCost, pickGroup, slotsOpen, whyNotBuy, whyNotPick } from '../../engine/econ/ideas';
import { Pips } from '../kit/common';
import { I } from '../kit/icons';
import { tip } from '../kit/tip';
import { ActFn } from '../state/live';
import { useState } from 'preact/hooks';

// —— 理念 ——
export function IdeaSheet({ st, act }: { st: GameState; act: ActFn }) {
  const me = st.player;
  const F = st.facs[me];
  const open = slotsOpen(F);
  const k = ideaCost(st, F);
  const free = IDEA_GROUPS.filter((g) => !F.groups.includes(g.id));
  const [sure, setSure] = useState<string | null>(null); // 撤下要点两次
  return (
    <div>
      <div class="cur">
        <span {...tip({ g: 'idea', s: open < SLOT_AT.length ? `方略 ${F.techs.length} 项；满 ${SLOT_AT[open]} 项开第${hz(open + 1)}槽` : `方略 ${F.techs.length} 项` })}><I n="policy" s={16} />理念槽 {F.groups.length}/{open}</span> · 学 {q('sci', F.sci)} · 下一条 <b>{q('sci', k)}</b>
      </div>
      <div class="islots">
        {SLOT_AT.map((need, i) => {
          const gid = F.groups[i];
          if (!gid) return <div key={i} class={'islot ' + (i < open ? 'empty' : 'lock')}>{i < open ? '空槽' : <><I n="lock" s={11} />{`方略满 ${need} 项`}</>}</div>;
          const g = IDEA_GROUP[gid];
          const n = F.ideas[gid] ?? 0;
          const why = whyNotBuy(st, F, gid);
          return (
            <div key={i} class={'islot on ' + g.cat + (groupDone(F, gid) ? ' full' : '')}>
              <div class="is-h"><I n={g.icon} s={13} />{g.name}<Pips n={n} max={g.ideas.length} /></div>
              {g.ideas.map((d, j) => <div key={j} class={'is-i' + (j < n ? ' got' : '')}>{j < n ? <I n="check" s={9} /> : <span class="dot" />}<span class="is-n">{d.name}</span><small>{modsText(d.mods)}</small></div>)}
              <div class={'is-d' + (groupDone(F, gid) ? ' got' : '')}>学成：{modsText(g.done)}</div>
              <div class="is-acts">
                {!groupDone(F, gid) && <button class="mini" disabled={!!why} onClick={() => act((s) => { buyIdea(s, s.facs[me], gid); })} {...tip({ h: g.ideas[n].name, s: modsText(g.ideas[n].mods), why: why ? [why] : undefined })}>学「{g.ideas[n].name}」<I n="sci" s={9} />{q('sci', k)}</button>}
                <button class="mini ghost" onClick={() => { if (n === 0 || sure === gid) act((s) => dropGroup(s.facs[me], gid)); setSure(n === 0 || sure === gid ? null : gid); }} {...tip({ h: '撤下', b: '该组已学理念作废。' })}>{sure === gid ? '确认撤下' : '撤下'}</button>
              </div>
            </div>
          );
        })}
      </div>
      <div class="sub-h">可选的理念组</div>
      <div class="igroups">
        {free.map((g) => {
          const why = whyNotPick(F, g.id);
          const cs = COMBOS.filter((c) => c.a === g.id || c.b === g.id);
          return (
            <div key={g.id} class={'igroup ' + g.cat}>
              <div class="is-h"><I n={g.icon} s={13} />{g.name}<small>{IDEA_CAT[g.cat]} · {g.desc}</small></div>
              <div class="ig-l">{g.ideas.map((d) => `${d.name}（${modsText(d.mods)}）`).join('；')}</div>
              <div class="is-d">学成：{modsText(g.done)}</div>
              <div class="ig-c">{cs.map((c) => { const o = c.a === g.id ? c.b : c.a; return <span key={c.name} class={F.groups.includes(o) ? 'good' : ''}>+{IDEA_GROUP[o].name}→「{c.name}」</span>; })}</div>
              <button class="mini" disabled={!!why} onClick={() => act((s) => { pickGroup(s.facs[me], g.id); })} {...tip({ h: g.name, why: why ? [why] : undefined, g: 'idea' })}>入槽</button>
            </div>
          );
        })}
      </div>
      <div class="sub-h" {...tip('combo')}>组合奖励</div>
      <div class="combos">
        {COMBOS.map((c) => {
          const on = groupDone(F, c.a) && groupDone(F, c.b);
          const half = F.groups.includes(c.a) || F.groups.includes(c.b);
          return <span key={c.name} class={'combo' + (on ? ' on' : half ? ' half' : '')}><b>{c.name}</b>{IDEA_GROUP[c.a].name}{EN ? ' + ' : '+'}{IDEA_GROUP[c.b].name}{EN ? ': ' : '：'}{modsText(c.mods)}</span>;
        })}
      </div>
    </div>
  );
}
