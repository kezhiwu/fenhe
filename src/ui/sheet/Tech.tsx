// 方略页：三门十二级的科技树。
import { type Branch, BRANCH_NAME, TECH, type TechDef, TECHS, TIER_YEAR } from '../../engine/core/content';
import type { GameState } from '../../engine/core/types';
import { dq, hz, q, tx } from '../../engine/core/units';
import { yearOf } from '../../engine/core/util';
import { canResearch, total } from '../../engine/world/facts';
import { modsText } from '../../engine/world/mods';
import { ledger } from '../../engine/econ/ledger';
import { techCost, techCostParts, techGap } from '../../engine/econ/tech';
import { Bar, Ledger } from '../kit/common';
import { I, RES_COLOR } from '../kit/icons';
import { tip } from '../kit/tip';
import { onPhone } from '../kit/stage';
import { ActFn } from '../state/live';
import { useEffect, useRef, useState } from 'preact/hooks';

const BR_ICON: Record<Branch, string> = { agri: 'grain', mil: 'swords', civ: 'sci' };

const techEffect = (t: TechDef) => [t.note, t.mods && modsText(t.mods)].filter(Boolean).join('；');

// —— 方略 ——
export function TechSheet({ st, act }: { st: GameState; act: ActFn }) {
  const me = st.player;
  const F = st.facs[me];
  const sIn = total(ledger(st, me).sci);
  const y = yearOf(st.turn);
  const nowCol = TIER_YEAR.filter((t) => t <= y).length; // 当年已到的级数
  const [peek, setPeek] = useState<string | null>(F.research);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // 当年那一级靠左放着：手机上前面留一级，宽屏留两级
    const b = box.current, at = b && [...b.querySelectorAll<HTMLElement>('.tyear')][Math.max(0, nowCol - 1 - (onPhone() ? 1 : 2))];
    if (b && at) b.scrollTo({ left: at.offsetLeft - b.querySelector<HTMLElement>('.tyear')!.offsetLeft });
  }, []);
  const cur = F.research ? TECH[F.research] : null;
  const pk = peek ? TECH[peek] : null;
  return (
    <div class="tech">
      <div class="cur">
        <I n="sci" s={16} c={RES_COLOR.sci} />
        {cur ? <><span>研究「<b class="brush">{cur.name}</b>」</span> <Bar v={F.sci} max={techCost(st, F, cur.id)} tone="#3E5F7A" w={110} /> {q('sci', F.sci)}/{q('sci', techCost(st, F, cur.id))} · 每季 {dq('sci', sIn)} · 约{hz(Math.max(1, Math.ceil((techCost(st, F, cur.id) - F.sci) / Math.max(0.1, sIn) * 3)))}个月</> : <span class="bad" {...tip('tech')}>方略未定，学正在积累</span>}
      </div>
      <div class="tech-wrap" ref={box}>
        <div class="tgrid">
          <div class="tg-corner" />
          {TIER_YEAR.map((yy, i) => <div key={yy} class={'tyear' + (i < nowCol ? ' past' : '') + (i === nowCol - 1 ? ' now' : '')} {...tip({ h: `第${hz(i + 1)}级 · ${yy} 年`, g: 'tech' })}>{yy}<small>第{hz(i + 1)}级</small></div>)}
          {(['agri', 'mil', 'civ'] as Branch[]).map((b) => [
            <div key={b} class="tree-b"><I n={BR_ICON[b]} s={16} />{BRANCH_NAME[b]}</div>,
            ...TECHS.filter((t) => t.branch === b).map((t) => {
              const done = F.techs.includes(t.id);
              const can = canResearch(F, t.id);
              const on = F.research === t.id;
              const gap = techGap(st, t.id);
              const cost = done ? 0 : techCost(st, F, t.id);
              return (
                <button key={t.id} class={'tnode' + (done ? ' done' : on ? ' on' : can ? ' can' : ' lock') + (peek === t.id ? ' peek' : '')} onClick={() => { setPeek(t.id); if (can && !done) act((s) => { s.facs[me].research = t.id; }); }}>
                  <span class="tn-h">{done ? <I n="check" s={11} /> : !can ? <I n="lock" s={10} /> : null}{t.name}</span>
                  {!done && <span class={'tn-c' + (gap > 0 ? ' bad' : gap < 0 ? ' good' : '')}><I n="sci" s={9} />{q('sci', cost)}{F.boosts.includes(t.id) ? <I n="boost" s={9} /> : null}</span>}
                  <span class="tn-e">{tx(techEffect(t))}</span>
                </button>
              );
            }),
          ])}
        </div>
      </div>
      {pk && (
        <div class="tpeek">
          <div><b class="brush">{pk.name}</b>{` · ${BRANCH_NAME[pk.branch]}第${hz(pk.tier)}级 · ${pk.year} 年 `}{F.techs.includes(pk.id) ? <span class="good">已得</span> : techGap(st, pk.id) > 0 ? <span class="bad">超前{hz(techGap(st, pk.id))}年</span> : null}</div>
          <div>{tx(techEffect(pk))}</div>
          {pk.boost && <div class={F.boosts.includes(pk.id) ? 'good' : 'muted'} {...tip('boost')}><I n="boost" s={10} />鼓舞：{tx(pk.boost)}{F.boosts.includes(pk.id) ? ' ✓' : ''}</div>}
          {!F.techs.includes(pk.id) && <Ledger rows={techCostParts(st, F, pk.id).parts} total={techCost(st, F, pk.id)} f={(v) => (v === techCost(st, F, pk.id) ? q('sci', v) : dq('sci', v))} />}
        </div>
      )}
    </div>
  );
}
