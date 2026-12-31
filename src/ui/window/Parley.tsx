// 谈判桌：左边挑条款（索地、钱与名分、本方让出），右边看对方怎么想，底下看照这样定下来有什么后果。
// 打开时先照对方的底线拟好一份；每改一处，对方答不答应、未治之地到几成，当场就变。
import { useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { armiesOf } from '../../engine/core/armies';
import { PEACE, RIVAL } from '../../engine/core/rules';
import type { FacId, GameState, PeaceTerm } from '../../engine/core/types';
import { hz, men, q, sgn } from '../../engine/core/units';
import { alliesOf, char, chiefOf, county, facName, rel, scoreOf, scoreParts, size } from '../../engine/core/util';
import { known, roughBatt } from '../../engine/world/fog';
import { glutAfter, glutDrag, glutOf } from '../../engine/world/hold';
import { aimDone, aimText } from '../../engine/realm/cause';
import { willParts } from '../../engine/realm/diplo';
import { applyTerms, fairTerms, hasTerm, returns, TERM_NAME, termCost, termsAcceptance, termsFrom, truceFor, whyNoVassal } from '../../engine/realm/peace';
import { placeNames } from '../../engine/realm/settle';
import { capitalOf, cityArt, cityUrl } from '../art/cityart';
import { Win } from '../kit/Win';
import { I } from '../kit/icons';
import { tip, type TipData } from '../kit/tip';
import type { ActFn } from '../state/live';
import { Fore } from '../panel/Wary';
import { Versus } from './Versus';

type Cede = Extract<PeaceTerm, { k: 'cede' }>;
const same = (a: PeaceTerm, b: PeaceTerm) => JSON.stringify(a) === JSON.stringify(b);
const heads = (st: GameState, f: FacId) => { const n = armiesOf(st, f).reduce((s, a) => s + size(a), 0); return known(st, st.player, f) ? `${men(n)}人` : `${roughBatt(n)}人`; };

/** 战争分：当中为零，向左向右各一百；三笔来历写在提示里 */
export function warTip(st: GameState, me: FacId, f: FacId): TipData {
  const p = scoreParts(st, me, f), r = rel(st, me, f), A = r.aim;
  return {
    h: '战争分', s: sgn(scoreOf(st, me, f)), g: 'warscore',
    rows: ([['战功', p.win], ['占据之地', p.hold], ['战争目标', p.aim]] as [string, number][]).map(([a, v]) => [a, sgn(v), Math.round(v) < 0 ? 'bad' : Math.round(v) > 0 ? 'good' : ''] as [string, string, 'good' | 'bad' | '']),
    b: A ? `${facName(st, A.by)}的[[aim|战争目标]]：${aimText(st, A)}${A.cb ? `（${A.cb}）` : ''}，已办到${hz(Math.floor(aimDone(st, A, A.by === me ? f : me) * 10))}成。` : undefined,
  };
}

export function ParleyWin({ st, f, l, r, act, onClose }: { st: GameState; f: FacId; l: number; r: number; act: ActFn; onClose: () => void }) {
  const me = st.player, M = st.facs[me], F = st.facs[f], fair = () => fairTerms(st, me, f) ?? [];
  const [deal, setDeal] = useState<PeaceTerm[]>(fair), [tab, setTab] = useState<'land' | 'other' | 'give'>('land');
  const R = rel(st, me, f), sc = Math.round(scoreOf(st, me, f)), P = scoreParts(st, me, f), W = willParts(st, f, me), acc = termsAcceptance(st, f, me, deal);
  const take = termsFrom(st, f, me), give = termsFrom(st, me, f), cap = capitalOf(st, f);
  const to = (t: PeaceTerm) => (t.by === me ? f : me), cost = (t: PeaceTerm) => termCost(st, t, to(t)), on = (t: PeaceTerm) => hasTerm(deal, t);
  const sum = (by: FacId) => deal.filter((t) => t.by === by).reduce((s, t) => s + cost(t), 0), ask = sum(f), pay = sum(me);
  /** 点一下加上，再点一下去掉；赔款只能选一档，要对方称臣就不必再割地 */
  const flip = (ts: PeaceTerm[]) => {
    const all = ts.every(on), rest = deal.filter((x) => !ts.some((t) => same(t, x)));
    setDeal(all ? rest : [...rest.filter((x) => !ts.some((t) => t.k === 'pay' && x.k === 'pay' && x.by === t.by)), ...ts]);
  };
  const { back, home } = returns(st, me, f, deal), mine = deal.filter((t): t is Cede => t.k === 'cede' && t.by === f).map((t) => county(st, t.c));
  const g0 = glutOf(st, me).k, g1 = glutAfter(st, me, mine.filter((c) => c.owner === me || !c.held), back.filter((c) => c.owner === me));
  const done = () => { act((s) => applyTerms(s, me, f, deal)); onClose(); };

  const chip = (t: PeaceTerm, label: ComponentChildren, tipx?: TipData) => (
    <button key={JSON.stringify(t)} class={'mini term' + (on(t) ? ' on' : '')} data-sfx="choose" onClick={() => flip([t])} {...tip({ h: TERM_NAME[t.k], s: `折战争分 ${cost(t)}`, ...tipx })}>{label}<small>{cost(t)}</small></button>
  );
  /** 地方按郡排：点郡名，全郡一起要 */
  const lands = (ts: Cede[], none: string) => {
    const m = new Map<string, Cede[]>();
    for (const t of ts) { const j = county(st, t.c).jun, L = m.get(j); if (L) L.push(t); else m.set(j, [t]); }
    return ts.length ? <div class="pl-lands">{[...m.values()].map((L) => (
      <div key={L[0].c} class="pl-jun">
        {L.length > 1 && <button class={'pl-all' + (L.every(on) ? ' on' : '')} onClick={() => flip(L)} {...tip({ h: county(st, L[0].c).junName, b: '点击一并选定或取消。' })}>{county(st, L[0].c).junName}</button>}
        {L.map((t) => chip(t, county(st, t.c).name))}
      </div>
    ))}</div> : <p class="muted pl-none">{none}</p>;
  };
  const cedes = (ts: PeaceTerm[], held: boolean) => ts.filter((t): t is Cede => t.k === 'cede' && !!county(st, t.c).held === held);
  const others = (ts: PeaceTerm[], by: FacId) => {
    const pays = ts.filter((t) => t.k === 'pay'), vassal = ts.find((t) => t.k === 'vassal'), hostage = ts.find((t) => t.k === 'hostage'), unally = ts.find((t) => t.k === 'unally'), humble = ts.find((t) => t.k === 'humble');
    const why = by === f && !vassal ? whyNoVassal(st, f, me) : null;
    return (
      <div class="pl-rows">
        <div class="pl-row"><span class="lbl">赔款</span>{pays.length ? pays.map((t) => t.k === 'pay' && chip(t, <><I n="coin" s={11} />{q('coin', t.coin)}</>)) : <span class="muted">府库空虚，无力赔付</span>}</div>
        {by === f && <div class="pl-row"><span class="lbl">称臣</span>{vassal ? chip(vassal, `${F.name}奉本方为宗主`, { g: 'vassal' }) : <span class="muted">{why}</span>}</div>}
        <div class="pl-row"><span class="lbl">质子</span>{hostage?.k === 'hostage' ? chip(hostage, `${char(st, hostage.ch)?.name}入质`, { g: 'hostage' }) : <span class="muted">{R.hostage ? '已有质子在押' : '无可遣之人'}</span>}</div>
        <div class="pl-row"><span class="lbl">断盟</span>{unally ? chip(unally, `与${alliesOf(st, by).map((x) => facName(st, x)).join('、')}绝交`) : <span class="muted">并无盟友</span>}</div>
        {humble && <div class="pl-row"><span class="lbl">谢罪</span>{chip(humble, `${by === f ? F.name : M.name}遣使谢罪`, { rows: [['受谢一方声势', `+${RIVAL.humble}`, 'good'], ['谢罪一方声势', `−${RIVAL.humble}`, 'bad'], ['谢罪一方名望', `−${q('prestige', RIVAL.shame)}`, 'bad']], g: 'vigor' })}</div>}
      </div>
    );
  };
  const held = cedes(take, true), near = cedes(take, false), chief = chiefOf(st, f) !== f || chiefOf(st, me) !== me;
  const rows = W.parts.map((p) => [p.label, p.v] as const), total = W.v - ask + pay;
  const nTake = deal.filter((t) => t.by === f && t.k === 'cede').length, nOther = deal.filter((t) => t.by === f && t.k !== 'cede').length, nGive = deal.filter((t) => t.by === me).length;
  return (
    <Win cls="pl" label={`与${F.name}议和`} l={l} r={r} top onClose={onClose}>
      <Versus st={st} src={cityUrl(cap ? cityArt(st, cap) : 'g_xian')} title={`与${F.name}议和`} sub={R.since !== undefined ? `交战第${hz(st.turn - R.since + 1)}季` : ''} tags={['我', '敌']}
        tools={<button onClick={onClose} aria-label="关闭"><I n="close" s={13} /></button>}
        l={{ gen: char(st, M.ruler), fac: me, n: heads(st, me), own: true, note: M.name }} r={{ gen: char(st, F.ruler), fac: f, n: heads(st, f), own: false, note: F.name }}>
        <div class="wsc" {...tip(warTip(st, me, f))}><span class="wsc-b"><i class={sc < 0 ? 'neg' : ''} style={sc < 0 ? { right: '50%', width: `${-sc / 2}%` } : { left: '50%', width: `${sc / 2}%` }} /><b /></span><strong class={sc < 0 ? 'bad' : 'good'}>{sgn(sc)}</strong></div>
        <small>{`战功 ${sgn(P.win)}，占据 ${sgn(P.hold)}，目标 ${sgn(P.aim)}`}</small>
      </Versus>
      <div class="pl-m">
        <div class="pl-l">
          <div class="pl-tabs">
            {([['land', '索地', nTake], ['other', '钱与名分', nOther], ['give', '本方让出', nGive]] as const).map(([k, name, n]) => <button key={k} class={tab === k ? 'on' : ''} data-tab={k} data-sfx="page" onClick={() => setTab(k)}>{name}{n > 0 && <i>{n}</i>}</button>)}
          </div>
          <div class="pl-s">
            {tab === 'land' && <>
              <div class="pl-h" {...tip('held')}>已占之地</div>{lands(held, '尚未占据对方之地')}
              <div class="pl-h" {...tip({ h: '未占之地', b: `对方与本方接壤而未被攻取的郡县，一次至多索取${hz(PEACE.maxCede)}处。` })}>未占之地<small>{`至多${hz(PEACE.maxCede)}处`}</small></div>{lands(near, '无接壤之地可索')}
            </>}
            {tab === 'other' && others(take, f)}
            {tab === 'give' && <>
              <div class="pl-h">被占之地</div>{lands(cedes(give, true), '并无疆土被占')}
              <div class="pl-h">边境之地</div>{lands(cedes(give, false), '无接壤之地可让')}
              {others(give, me)}
            </>}
          </div>
        </div>
        <div class="pl-r">
          <div class="pl-h" {...tip({ h: '罢兵之意', s: sgn(total), b: '各项合计为正，表示对方仍可让步的战争分；为负，表示须由本方让出相应条款，对方方肯罢兵。', g: 'peace' })}>对方的考虑<b class={'pl-v ' + (total < 0 ? 'bad' : 'good')}>{sgn(total)}</b></div>
          <b class={'pl-say ' + (acc.ok ? 'good' : 'bad')}>{acc.why}</b>
          <table class="ledger"><tbody>
            {rows.map(([a, v]) => <tr key={a}><td>{a}</td><td class={v < 0 ? 'bad' : 'good'}>{sgn(v)}</td></tr>)}
            {ask > 0 && <tr><td>本方所索</td><td class="bad">{sgn(-ask)}</td></tr>}
            {pay > 0 && <tr><td>本方所让</td><td class="good">{sgn(pay)}</td></tr>}
          </tbody></table>
        </div>
      </div>
      <div class="pl-c">
        <span {...tip('truce')}><I n="truce" s={11} />{`停战${hz(truceFor(st, me, f, deal))}季`}</span>
        {back.length > 0 && <span class="bad">归还{placeNames(st, back, 3)}</span>}
        {home.length > 0 && <span class="good">收回{placeNames(st, home, 3)}</span>}
        {(g1 > 0.05 || g0 > 0.05) && <span class={g1 > 1 ? 'bad' : ''} {...tip({ h: '未治之地', s: `${Math.round(g0 * 100)}% → ${Math.round(g1 * 100)}%`, rows: [['各地民心', `−${glutDrag(g0)} → −${glutDrag(g1)}`, glutDrag(g1) > glutDrag(g0) ? 'bad' : '']], g: 'glut' })}><I n="county" s={11} />{`未治之地 ${Math.round(g0 * 100)}% → ${Math.round(g1 * 100)}%`}</span>}
        <Fore st={st} gains={mine.map((c) => ({ c, from: f }))} how="cede" label="戒心" />
      </div>
      <div class="jw-foot">
        <button class="mini" onClick={() => { setDeal(fair()); }} disabled={chief} {...tip({ h: '按对方底线拟定', b: '在对方肯让的范围之内，依次取已占之地、接壤之地与赔款。' })}>按对方底线拟定</button>
        {deal.length > 0 && <button class="mini" onClick={() => setDeal([])}>清空</button>}
        <span class="sp" />
        <button class="mini" onClick={onClose}>暂不议和</button>
        <button class="btn on" data-sfx="choose" disabled={!acc.ok} onClick={done}>{deal.length ? '提出和约' : '各归旧界'}</button>
      </div>
    </Win>
  );
}
