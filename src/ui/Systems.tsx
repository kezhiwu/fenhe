// 方略、理念、任务书、征兵编制四张页签
import { useEffect, useRef, useState } from 'preact/hooks';
import { BRANCH_NAME, COMBOS, IDEA_CAT, IDEA_GROUP, IDEA_GROUPS, SLOT_AT, TECH, TECHS, TIER_YEAR, UNITS, type Branch, type TechDef } from '../engine/content';
import { canResearch, ledger, techCost, techCostParts, techGap, total } from '../engine/econ';
import { buyIdea, dropGroup, ideaCost, pickGroup, slotsOpen, whyNotBuy, whyNotPick } from '../engine/ideas';
import { cancelMission, MISSION, MISSIONS, missionStatus, rewardLines, startMission, treesOf, whyNotStart, type MissionDef, type MStatus } from '../engine/missions';
import { groupDone, modsText } from '../engine/mods';
import { canMusterAt, fill, muster, musterPoint, planFill, planMuster, tplSize, UNIT_ORDER } from '../engine/muster';
import { neighbors } from '../engine/map';
import type { Front, GameState, Template, UnitType } from '../engine/types';
import { createFront, disband, FRONT_NOTE, frontsOf, MAX_FRONTS, setStance, STANCES } from '../engine/fronts';
import { armiesOf, atWar, char, countiesOf, county, isFree, size, yearOf } from '../engine/util';
import { Act, Bar, Ledger, Pips } from './common';
import { dq, hz, joinSp, men, q, troop, tx } from '../engine/units';
import { tip } from './tip';
import { I, RES_COLOR } from './icons';
import type { ActFn } from './Panels';

const BR_ICON: Record<Branch, string> = { agri: 'grain', mil: 'swords', civ: 'sci' };
const techEffect = (t: TechDef) => [t.note, t.mods && modsText(t.mods)].filter(Boolean).join('；');

// —— 方略 ——
export function TechSheet({ st, act }: { st: GameState; act: ActFn }) {
  const me = st.player;
  const F = st.facs[me];
  const sIn = total(ledger(st, me).rep.sci);
  const y = yearOf(st.turn);
  const [peek, setPeek] = useState<string | null>(F.research);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const i = TIER_YEAR.findIndex((t) => t > y);
    box.current?.scrollTo({ left: Math.max(0, (i < 0 ? 11 : i) - 3) * 100 });
  }, []);
  const cur = F.research ? TECH[F.research] : null;
  const pk = peek ? TECH[peek] : null;
  const nowCol = TIER_YEAR.filter((t) => t <= y).length; // 当年已到的级数
  return (
    <div>
      <div class="cur">
        <I n="sci" s={16} c={RES_COLOR.sci} />
        {cur ? <>研究「<b class="brush">{cur.name}</b>」 <Bar v={F.sci} max={techCost(st, F, cur.id)} tone="#3E5F7A" w={110} /> {q('sci', F.sci)}/{q('sci', techCost(st, F, cur.id))} · 每季 {dq('sci', sIn)} · 约{hz(Math.max(1, Math.ceil((techCost(st, F, cur.id) - F.sci) / Math.max(0.1, sIn))))}季</> : <span class="bad" {...tip('tech')}>方略未定，学在积累</span>}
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
          <div><b class="brush">{pk.name}</b> · {BRANCH_NAME[pk.branch]}第{hz(pk.tier)}级 · {pk.year} 年 {F.techs.includes(pk.id) ? <span class="good">已得</span> : techGap(st, pk.id) > 0 ? <span class="bad">超前{hz(techGap(st, pk.id))}年</span> : null}</div>
          <div>{tx(techEffect(pk))}</div>
          {pk.boost && <div class={F.boosts.includes(pk.id) ? 'good' : 'muted'} {...tip('boost')}><I n="boost" s={10} />鼓舞：{tx(pk.boost)}{F.boosts.includes(pk.id) ? ' ✓' : ''}</div>}
          {!F.techs.includes(pk.id) && <Ledger rows={techCostParts(st, F, pk.id).parts} total={techCost(st, F, pk.id)} f={(v) => (v === techCost(st, F, pk.id) ? q('sci', v) : dq('sci', v))} />}
        </div>
      )}
    </div>
  );
}

// —— 理念 ——
export function IdeaSheet({ st, act }: { st: GameState; act: ActFn }) {
  const me = st.player;
  const F = st.facs[me];
  const open = slotsOpen(F);
  const k = ideaCost(st, F);
  const free = IDEA_GROUPS.filter((g) => !F.groups.includes(g.id));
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
              {g.ideas.map((d, j) => <div key={j} class={'is-i' + (j < n ? ' got' : '')}>{j < n ? <I n="check" s={9} /> : <span class="dot" />}{d.name}<small>{modsText(d.mods)}</small></div>)}
              <div class={'is-d' + (groupDone(F, gid) ? ' got' : '')}>学成：{modsText(g.done)}</div>
              {!groupDone(F, gid) && <button class="mini" disabled={!!why} onClick={() => act((s) => { buyIdea(s, s.facs[me], gid); })} {...tip({ h: g.ideas[n].name, s: modsText(g.ideas[n].mods), why: why ? [why] : undefined })}>学「{g.ideas[n].name}」<I n="sci" s={9} />{q('sci', k)}</button>}
              <button class="mini ghost" onClick={() => { if (n === 0 || confirmDrop(g.name)) act((s) => dropGroup(s, s.facs[me], gid)); }} {...tip({ h: '撤下', b: '这一组已学的理念作废。' })}>撤下</button>
            </div>
          );
        })}
      </div>
      <div class="sub-h">可选的理念组</div>
      <div class="igroups">
        {free.map((g) => {
          const why = whyNotPick(st, F, g.id);
          const cs = COMBOS.filter((c) => c.a === g.id || c.b === g.id);
          return (
            <div key={g.id} class={'igroup ' + g.cat}>
              <div class="is-h"><I n={g.icon} s={13} />{g.name}<small>{IDEA_CAT[g.cat]} · {g.desc}</small></div>
              <div class="ig-l">{g.ideas.map((d) => `${d.name}（${modsText(d.mods)}）`).join('；')}</div>
              <div class="is-d">学成：{modsText(g.done)}</div>
              <div class="ig-c">{cs.map((c) => { const o = c.a === g.id ? c.b : c.a; return <span key={c.name} class={F.groups.includes(o) ? 'good' : ''}>+{IDEA_GROUP[o].name}→「{c.name}」</span>; })}</div>
              <button class="mini" disabled={!!why} onClick={() => act((s) => { pickGroup(s, s.facs[me], g.id); })} {...tip({ h: g.name, why: why ? [why] : undefined, g: 'idea' })}>入槽</button>
            </div>
          );
        })}
      </div>
      <div class="sub-h" {...tip('combo')}>组合奖励</div>
      <div class="combos">
        {COMBOS.map((c) => {
          const on = groupDone(F, c.a) && groupDone(F, c.b);
          const half = F.groups.includes(c.a) || F.groups.includes(c.b);
          return <span key={c.name} class={'combo' + (on ? ' on' : half ? ' half' : '')}><b>{c.name}</b>{IDEA_GROUP[c.a].name}+{IDEA_GROUP[c.b].name}：{modsText(c.mods)}</span>;
        })}
      </div>
    </div>
  );
}
const confirmDrop = (name: string) => typeof window === 'undefined' || window.confirm(`撤下「${name}」？这一组已学的理念将作废。`);

// —— 任务书 ——
const CW = 96, CH = 58, GX = 8, GY = 16;
const ST_NAME: Record<MStatus, string> = { done: '已成', active: '推行中', open: '可推行', locked: '前置未成', excluded: '已择他途', unavail: '时机未到' };
export function MissionSheet({ st, act }: { st: GameState; act: ActFn }) {
  const me = st.player;
  const F = st.facs[me];
  const trees = treesOf(me);
  const [tree, setTree] = useState(trees[0]);
  const [sel, setSel] = useState<string | null>(F.mission?.id ?? null);
  const ms = MISSIONS.filter((m) => m.tree === tree);
  const W = Math.max(...ms.map((m) => m.x)) + 1, H = Math.max(...ms.map((m) => m.y)) + 1;
  const cx = (m: MissionDef) => m.x * (CW + GX) + CW / 2, cy = (m: MissionDef) => m.y * (CH + GY);
  const cur = F.mission ? MISSION[F.mission.id] : null;
  const pick = sel && MISSION[sel] && MISSION[sel].tree === tree ? MISSION[sel] : null;
  const lines: { x1: number; y1: number; x2: number; y2: number; k: 'req' | 'any' | 'excl' }[] = [];
  for (const m of ms) {
    for (const r of m.req ?? []) { const p = MISSION[r]; if (p?.tree === tree) lines.push({ x1: cx(p), y1: cy(p) + CH, x2: cx(m), y2: cy(m), k: 'req' }); }
    for (const r of m.reqAny ?? []) { const p = MISSION[r]; if (p?.tree === tree) lines.push({ x1: cx(p), y1: cy(p) + CH, x2: cx(m), y2: cy(m), k: 'any' }); }
  }
  return (
    <div>
      <div class="cur">
        <I n="mission" s={16} />
        {cur && F.mission ? <>推行「<b class="brush">{cur.name}</b>」 <Bar v={cur.turns - F.mission.left} max={cur.turns} tone="#A8322A" w={90} /> {F.mission.left > 0 ? `尚需${hz(F.mission.left)}季` : '时日已满'}
          {cur.goal && <span class={cur.goal.test(st, me) ? 'good' : 'bad'}> · 目标：{tx(cur.goal.text)}{cur.goal.prog ? `（${cur.goal.prog(st, me).join('/')}）` : ''}{cur.goal.test(st, me) ? ' ✓' : ''}</span>}
          {cur.avail && <span class={cur.avail.test(st, me) ? 'good' : 'bad'}> · 前提：{tx(cur.avail.text)}{cur.avail.test(st, me) ? ' ✓' : '，季末作罢'}</span>}
          <button class="mini ghost" onClick={() => act((s) => cancelMission(s, me))}>作罢</button></>
          : <span class="bad" {...tip('mission')}>尚无任务在行</span>}
      </div>
      <div class="mtabs">
        {trees.map((t) => <button key={t} class={t === tree ? 'on' : ''} onClick={() => setTree(t)} {...tip('mission')}>{t === '*' ? '天下之志' : `${F.name}之志`}</button>)}
      </div>
      <div class="mwrap">
        <div class="mtree" style={{ width: `${W * (CW + GX)}px`, height: `${H * (CH + GY)}px` }}>
          <svg class="mlines" width={W * (CW + GX)} height={H * (CH + GY)}>
            {lines.map((l, i) => l.k === 'excl'
              ? <g key={i}><line x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} class="ml-x" /><text x={(l.x1 + l.x2) / 2} y={(l.y1 + l.y2) / 2 + 4} class="ml-xt">✕</text></g>
              : <path key={i} d={`M${l.x1},${l.y1} C${l.x1},${l.y1 + GY} ${l.x2},${l.y2 - GY} ${l.x2},${l.y2}`} class={l.k === 'any' ? 'ml-any' : 'ml-req'} />)}
          </svg>
          {ms.map((m) => {
            const s = missionStatus(st, me, m.id);
            const met = m.goal ? m.goal.test(st, me) : true;
            return (
              <button key={m.id} class={'mnode ' + s + (sel === m.id ? ' sel' : '') + (m.fantasy || m.excl ? ' tagged' : '')} style={{ left: `${m.x * (CW + GX)}px`, top: `${m.y * (CH + GY)}px`, width: `${CW}px`, height: `${CH}px` }} onClick={() => setSel(m.id)}>
                <span class="mn-h">{s === 'done' ? <I n="check" s={11} /> : s === 'locked' || s === 'unavail' ? <I n="lock" s={10} /> : null}{m.name}</span>
                {(m.fantasy || m.excl) && <span class="mn-tags">{m.fantasy && <i class="fan" {...tip('fantasy')}>幻</i>}{m.excl && <i class="xor" {...tip({ h: '二选一', b: '这一项与另一项只能择其一：推行了这项，另一项便作罢。' })}>择一</i>}</span>}
                <span class="mn-s"><I n="hourglass" s={9} />{hz(m.turns)}季{m.goal ? <span class={met ? 'good' : ''}> · {met ? '目标已达' : '有目标'}</span> : null}</span>
                <span class="mn-r">{tx(rewardLines(m.reward)[0] ?? '')}</span>
              </button>
            );
          })}
        </div>
        {pick ? (
          <div class="mdetail">
            <div class="md-h"><b>{pick.name}</b>{pick.fantasy && <i class="fan" {...tip('fantasy')}>幻想</i>}<span class="muted">{ST_NAME[missionStatus(st, me, pick.id)]}</span></div>
            <p>{tx(pick.desc)}</p>
            <div><I n="hourglass" s={10} />需时{hz(pick.turns)}季</div>
            {(pick.req || pick.reqAny) && <div class="muted">前置：{[...(pick.req ?? []).map((r) => MISSION[r].name), ...(pick.reqAny?.length ? [pick.reqAny.map((r) => MISSION[r].name).join('或')] : [])].join('、')}</div>}
            {pick.excl && <div class="bad">互斥：{pick.excl.map((r) => MISSION[r].name).join('、')}</div>}
            {pick.minYear && <div class="muted">{pick.minYear} 年后可行</div>}
            {pick.avail && <div class={pick.avail.test(st, me) ? 'good' : 'bad'} {...tip({ h: '前提', b: '推行期间须一直满足，否则季末作罢。' })}>前提：{tx(pick.avail.text)}</div>}
            {pick.goal && <div class={pick.goal.test(st, me) ? 'good' : 'bad'}>目标：{tx(pick.goal.text)}{pick.goal.prog ? `（${pick.goal.prog(st, me).join('/')}）` : ''}</div>}
            <div class="md-r"><I n="gift" s={11} />奖励{rewardLines(pick.reward).map((l, i) => <div key={i}>· {tx(l)}</div>)}</div>
            <Act icon="mission" sfx="choose" label="推行" why={whyNotStart(st, me, pick.id)} tip="mission" onClick={() => act((s) => { startMission(s, me, pick.id); })} />
          </div>
        ) : <div class="mdetail muted">未择任务</div>}
      </div>
    </div>
  );
}

// —— 征兵编制 ——
export function MusterSheet({ st, act, onArmy }: { st: GameState; act: ActFn; onArmy: (id: string) => void }) {
  const me = st.player;
  const F = st.facs[me];
  const [tid, setTid] = useState(F.templates[0]?.id ?? '');
  const [gen, setGen] = useState('');
  const t = F.templates.find((x) => x.id === tid) ?? F.templates[0];
  const at = musterPoint(st, me);
  const plan = t ? planMuster(st, me, t, at) : null;
  const enemies = new Set(Object.keys(st.facs).filter((o) => atWar(st, me, o)));
  const front = (id: string) => neighbors(id).some((n) => enemies.has(county(st, n).owner));
  const spots = countiesOf(st, me).filter((c) => canMusterAt(st, me, c.id)).sort((a, b) => (b.id === F.capital ? 2 : front(b.id) ? 1 : 0) - (a.id === F.capital ? 2 : front(a.id) ? 1 : 0) || a.name.localeCompare(b.name, 'zh'));
  const gens = st.chars.filter((x) => x.fac === me && x.status === 'active' && (isFree(st, x.id) || (x.id === F.ruler && !st.armies.some((a) => a.gen === x.id)))).sort((a, b) => b.lead - a.lead);
  const setT = (fn: (x: Template) => void) => act((s) => { const x = s.facs[me].templates.find((y) => y.id === t.id); if (x) fn(x); });
  const short = (have: number, need: number) => (have < need ? 'bad' : '');
  return (
    <div class="muster">
      <div class="mu-l">
        <div class="sub-h" {...tip('template')}>编制</div>
        {F.templates.map((x) => (
          <div key={x.id} class={'tpl' + (x.id === t?.id ? ' on' : '')} onClick={() => setTid(x.id)}>
            <b>{x.name}</b>
            <span class="tpl-u">{UNIT_ORDER.map((u) => <span key={u}><I n={u} s={12} />{men(x[u])}</span>)}</span>
            <span class="muted">{men(tplSize(x))}人</span>
          </div>
        ))}
        <button class="mini ghost" disabled={F.templates.length >= 6} onClick={() => act((s) => { const id = 't' + s.nextId++; s.facs[me].templates.push({ id, name: `新编制${s.facs[me].templates.length + 1}`, inf: 4, arc: 2, cav: 0 }); setTid(id); })}><I n="plus" s={11} />新编制</button>
      </div>
      {t && plan && (
        <div class="mu-r">
          <div class="tpl-edit">
            <input value={t.name} maxLength={8} onInput={(e) => { const v = (e.target as HTMLInputElement).value; setT((x) => { x.name = v || x.name; }); }} />
            {UNIT_ORDER.map((u: UnitType) => (
              <span key={u} class="stepper" {...tip(u)}>
                <I n={u} s={14} />{UNITS[u].name}
                <button class="mini" disabled={t[u] <= 0} onClick={() => setT((x) => { x[u] = Math.max(0, x[u] - 1); })}><I n="minus" s={10} /></button>
                <b>{men(t[u])}</b>
                <button class="mini" disabled={t[u] >= 30} onClick={() => setT((x) => { x[u] = Math.min(30, x[u] + 1); })}><I n="plus" s={10} /></button>
              </span>
            ))}
            {F.templates.length > 1 && <button class="mini ghost" onClick={() => { act((s) => { s.facs[me].templates = s.facs[me].templates.filter((y) => y.id !== t.id); }); setTid(''); }}>删除</button>}
          </div>
          <div class="govrow">
            <span class="lbl"><I n="home" s={12} />集结地</span>
            <select value={at ?? ''} onChange={(e) => { const v = (e.target as HTMLSelectElement).value; act((s) => { s.facs[me].muster = v; }); }}>
              {spots.map((c) => <option key={c.id} value={c.id}>{c.name}{c.id === F.capital ? '（治所）' : front(c.id) ? '（前线）' : ''}</option>)}
            </select>
            <span class="lbl"><I n="person" s={12} />主将</span>
            <select value={gen} onChange={(e) => setGen((e.target as HTMLSelectElement).value)}>
              <option value="">暂不派</option>
              {gens.map((x) => <option key={x.id} value={x.id}>{x.name} 统{x.lead} 武{x.war}</option>)}
            </select>
          </div>
          <div class="mu-cost">
            <span>花费</span>
            <span class={'y ' + short(F.coin, plan.cost.coin)} {...tip('coin')}><I n="coin" s={12} />{q('coin', plan.cost.coin)}<small>/{q('coin', F.coin)}</small></span>
            <span class={'y ' + short(F.manpower, plan.cost.man)} {...tip('manpower')}><I n="man" s={12} />{q('manpower', plan.cost.man)}<small>/{q('manpower', F.manpower)}</small></span>
            {plan.cost.iron > 0 && <span class={'y ' + short(F.iron, plan.cost.iron)} {...tip('iron')}><I n="iron" s={12} />{q('iron', plan.cost.iron)}<small>/{q('iron', F.iron)}</small></span>}
            {plan.cost.horse > 0 && <span class={'y ' + short(F.horse, plan.cost.horse)} {...tip('horse')}><I n="horse" s={12} />{q('horse', plan.cost.horse)}<small>/{q('horse', F.horse)}</small></span>}
            <span class="y" {...tip('morale')}><I n="morale" s={12} />新兵士气 {Math.round(plan.morale)}</span>
          </div>
          <div class="info" {...tip({ g: 'muster', rows: plan.from.map((x) => [county(st, x.id).name, men(x.n) + '人', '']) })}>本季可征<b>{men(plan.cap)}</b>人{plan.from.length > 0 && ` · 就近${hz(plan.from.length)}处征集，于${at ? county(st, at).name : '?'}成军`}</div>
          <Act icon="barracks" sfx="muster" label={`征召「${t.name}」`} cost={`${men(plan.n)}人`} why={plan.why} tip="muster" onClick={() => act((s) => { const a = muster(s, me, s.facs[me].templates.find((y) => y.id === t.id)!, at!, gen || undefined); if (a) setGen(''); })} />
          <FrontList st={st} act={act} onArmy={onArmy} />
          <div class="sub-h" {...tip('template')}>按此编制补满</div>
          <div class="herearmies">
            {armiesOf(st, me).sort((a, b) => size(b) - size(a)).map((a) => {
              const p = county(st, a.loc).owner === me ? planFill(st, a, t) : null;
              return (
                <span key={a.id} class="chip">
                  <a onClick={() => onArmy(a.id)}>{char(st, a.gen)?.name ?? '无主将'}</a><small>{county(st, a.loc).name} · {joinSp(UNIT_ORDER.filter((u) => a[u] > 0).map((u) => troop(UNITS[u].name, a[u])))}</small>
                  <button class="mini" data-sfx="march" disabled={!p || !!p.why} onClick={() => act((s) => { const x = s.armies.find((y) => y.id === a.id); const tt = s.facs[me].templates.find((y) => y.id === t.id); if (x && tt) fill(s, x, tt); })} {...tip({ h: '补满', why: [p?.why ?? (p ? '' : '须在本方地界')].filter(Boolean), g: 'template' })}>补满{p && !p.why ? ` +${men(p.n)}` : ''}</button>
                </span>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

/** 方面军一览：目标、姿态、解散 */
function FrontList({ st, act, onArmy }: { st: GameState; act: ActFn; onArmy: (id: string) => void }) {
  const me = st.player;
  const fs = frontsOf(st, me);
  const loose = armiesOf(st, me).filter((a) => !fs.some((x) => x.armies.includes(a.id)));
  return (
    <>
      <div class="sub-h" {...tip('front')}>方面军</div>
      <div class="front-list">
        {fs.map((x) => {
          const as = armiesOf(st, me).filter((a) => x.armies.includes(a.id));
          return (
            <div key={x.id} class="front-row">
              <I n="flag" s={13} /><b>{x.name}</b>
              <span class="muted">{hz(as.length)}军 {men(as.reduce((t, a) => t + size(a), 0))}人 · {x.target ? '进军' + county(st, x.target).name : '待命'}{x.note ? ` · ${FRONT_NOTE[x.note]}` : ''}</span>
              <span class="seg">{(Object.keys(STANCES) as Front['stance'][]).map((k) => <button key={k} class={x.stance === k ? 'on' : ''} onClick={() => act((s) => setStance(s, me, x.id, k))} {...tip({ h: STANCES[k].name, b: STANCES[k].desc, g: 'stance' })}>{STANCES[k].name}</button>)}</span>
              {as[0] && <button class="mini" onClick={() => onArmy(as[0].id)}>看</button>}
              <button class="mini ghost" onClick={() => act((s) => disband(s, me, x.id))}>解散</button>
            </div>
          );
        })}
        {fs.length < MAX_FRONTS && loose.length > 0 && <button class="mini ghost" onClick={() => act((s) => { createFront(s, me, loose.filter((a) => size(a) >= 2).map((a) => a.id)); })} {...tip({ h: '合编一路', b: '把未编入方面军、兵过两千的军团编成新的一路。', g: 'front' })}><I n="plus" s={11} />未编之军合为一路</button>}
        {!fs.length && !loose.length && <div class="info">尚无军团。</div>}
      </div>
    </>
  );
}
