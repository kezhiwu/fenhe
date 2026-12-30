// 军务页：编制、集结地、一次征募成军。
import { EN } from '../../i18n/lang';
import { tr } from '../../i18n/tr';
import { armiesOf, armyById } from '../../engine/core/armies';
import { UNITS } from '../../engine/core/content';
import type { GameState, Template, UnitType } from '../../engine/core/types';
import { hz, joinSp, men, q, troop } from '../../engine/core/units';
import { atWar, char, countiesOf, county, readyOf, size } from '../../engine/core/util';
import { neighbors } from '../../engine/world/map';
import { canMusterAt, fill, muster, musterPoint, planFill, planMuster, tplSize, UNIT_ORDER } from '../../engine/war/muster';
import { troopArt, unitStyle } from '../art/unitart';
import { Choose } from '../kit/Choose';
import { Act } from '../kit/common';
import { I } from '../kit/icons';
import { tip } from '../kit/tip';
import { ActFn } from '../state/live';
import { CorpsSheet } from './Corps';
import { useState } from 'preact/hooks';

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
  const spots = () => countiesOf(st, me).filter((c) => canMusterAt(st, me, c.id)).sort((a, b) => (b.id === F.capital ? 2 : front(b.id) ? 1 : 0) - (a.id === F.capital ? 2 : front(a.id) ? 1 : 0) || a.name.localeCompare(b.name, 'zh'));
  const gens = () => {
    const l = readyOf(st, me), lord = char(st, F.ruler);
    if (lord?.status === 'active' && !st.armies.some((a) => a.gen === lord.id)) l.push(lord); // 主公没在军中，也能亲自挂帅
    return l.sort((a, b) => b.lead - a.lead);
  };
  const setT = (fn: (x: Template) => void) => act((s) => { const x = s.facs[me].templates.find((y) => y.id === t.id); if (x) fn(x); });
  const short = (have: number, need: number) => (have < need ? 'bad' : '');
  return (
    <>
    <div class="muster">
      <div class="mu-l">
        <div class="sub-h" {...tip('template')}>编制</div>
        {F.templates.map((x) => (
          <div key={x.id} data-tpl={x.id} class={'tpl' + (x.id === t?.id ? ' on' : '')} onClick={() => setTid(x.id)}>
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
            <input value={EN ? tr(t.name) : t.name} maxLength={EN ? 16 : 8} onInput={(e) => { const v = (e.target as HTMLInputElement).value; setT((x) => { x.name = v || x.name; }); }} />
            {F.templates.length > 1 && <button class="mini ghost" onClick={() => { act((s) => { s.facs[me].templates = s.facs[me].templates.filter((y) => y.id !== t.id); }); setTid(''); }}>删除</button>}
          </div>
          <div class="mu-u">
            {UNIT_ORDER.map((u: UnitType) => {
              const pic = troopArt(me, u);
              return (
                <div key={u} class="mu-c" {...tip(u)}>
                  {pic ? <i class="u-pic" style={unitStyle(pic)} /> : <span class="u-pic none"><I n={u} s={26} /></span>}
                  <span class="stepper">
                    <b class="mu-n"><I n={u} s={13} />{UNITS[u].name}</b>
                    <button class="mini" disabled={t[u] <= 0} onClick={() => setT((x) => { x[u] = Math.max(0, x[u] - 1); })} aria-label="减"><I n="minus" s={10} /></button>
                    <b>{men(t[u])}</b>
                    <button class="mini" disabled={t[u] >= 30} onClick={() => setT((x) => { x[u] = Math.min(30, x[u] + 1); })} aria-label="加"><I n="plus" s={10} /></button>
                  </span>
                </div>
              );
            })}
          </div>
          <div class="govrow">
            <span class="lbl"><I n="home" s={12} />集结地</span>
            <Choose now={at ? county(st, at) : undefined} list={spots} say={(c) => <>{c.name}{c.id === F.capital ? '（治所）' : front(c.id) ? '（前线）' : ''}</>} set={(v) => act((s) => { s.facs[me].muster = v; })} />
            <span class="lbl"><I n="person" s={12} />主将</span>
            <Choose now={char(st, gen)} none="暂不派" list={gens} say={(x) => <>{x.name} 统{x.lead} 武{x.war}</>} set={(v) => setGen(v ?? '')} />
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
          <div class="sub-h" {...tip('template')}>按此编制补满</div>
          <div class="herearmies">
            {armiesOf(st, me).sort((a, b) => size(b) - size(a)).map((a) => {
              const p = county(st, a.loc).owner === me ? planFill(st, a, t) : null;
              return (
                <span key={a.id} class="chip">
                  <a onClick={() => onArmy(a.id)}>{char(st, a.gen)?.name ?? '无主将'}</a><small>{county(st, a.loc).name} · {joinSp(UNIT_ORDER.filter((u) => a[u] > 0).map((u) => troop(UNITS[u].name, a[u])))}</small>
                  <button class="mini" data-sfx="march" disabled={!p || !!p.why} onClick={() => act((s) => { const x = armyById(s, a.id); const tt = s.facs[me].templates.find((y) => y.id === t.id); if (x && tt) fill(s, x, tt); })} {...tip({ h: '补满', why: [p?.why ?? (p ? '' : '须在本方地界')].filter(Boolean), g: 'template' })}>补满{p && !p.why ? ` +${men(p.n)}` : ''}</button>
                </span>
              );
            })}
          </div>
        </div>
      )}
    </div>
    <CorpsSheet st={st} act={act} onArmy={onArmy} />
    </>
  );
}
