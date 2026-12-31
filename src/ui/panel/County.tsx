// 右侧栏：一座城。七块地怎么修、排着什么工、谁守着、驻了哪些兵。别家的城也能看，自家的才能动。
import { FAR_SITE } from '../../data/sites';
import { armiesAt } from '../../engine/core/armies';
import { BLDS, IMPS } from '../../engine/core/content';
import { RULES } from '../../engine/core/rules';
import { GOODS, WONDER } from '../../engine/core/tradedata';
import type { BldId, BuildTarget, County, GameState } from '../../engine/core/types';
import { dqm, hz, men, q, sgn, tx } from '../../engine/core/units';
import { char, county, facName, govOf, junSites, readyOf, size, wholeJun } from '../../engine/core/util';
import { garrison, recruitLimit } from '../../engine/world/field';
import { armyVisible, visibleSet } from '../../engine/world/fog';
import { whyNoLevy, whyNoWorks } from '../../engine/world/hold';
import { modsText } from '../../engine/world/mods';
import { type BuildOpt, buildOptions, dequeue, enqueue, impMax, qName, rush, rushCost } from '../../engine/econ/build';
import { bringSettlers, canRelief, canSettle, relief } from '../../engine/econ/grain';
import { supplyMap } from '../../engine/econ/supply';
import { gainOf, headway, idleCities, queueDays, rankBuilds, tendCities, WANT, type Want } from '../../engine/econ/tend';
import { tierOf, TIERS } from '../../engine/econ/tier';
import { goodIncome, WONDER_HELP } from '../../engine/econ/trade';
import { CENTER_BY_KIND, countyOut, housingOf, netOut, orderTarget, tileYield, type YieldPart } from '../../engine/econ/yields';
import { setGovernor } from '../../engine/people/posts';
import { Choose } from '../kit/Choose';
import { Act, Bar, Pips, Seal, signed, Y } from '../kit/common';
import { I } from '../kit/icons';
import { tip } from '../kit/tip';
import { junTitle, landName, relText, siteKind, spanOf, stormIn } from '../kit/words';
import { ActFn } from '../state/live';
import { CityHead } from '../scene/City';
import { CityScene, CityStage, type Mark } from '../scene/CityScene';
import { WooBox } from './FacActs';
import { cartTip, goodTip, guardTip, orderTip, pctUp, popIn, popTip, tierTip } from './citytips';
import { HoldRow } from './Hold';
import { Fore } from './Wary';
import { YieldList } from './yields';
import { useState } from 'preact/hooks';

const BLD_ICON: Record<BldId, string> = { walls: 'walls', barracks: 'barracks', market: 'market', granary: 'granary', academy: 'academy', office: 'office' };

function optNote(t: BuildTarget, lvl: number) {
  if (t.kind === 'bld') return BLDS[t.b].note;
  if (t.kind === 'wonder') { const W = WONDER[t.w]; return `${W.note}。${W.ancient ? '修缮后' : '建成后'}：${modsText(W.lv[lvl - 1])}。开工须付 ${q('coin', W.coin, true)}，营造期间各郡民夫协助（其余郡县工力的 ${Math.round(WONDER_HELP * 100)}%）。见[[wonder|奇观]]。`; }
  return IMPS[t.imp].note;
}

export function CountyPanel({ st, id, act, onFac, onArmy, onCounty, onJun, onClose, onMuster, onParley }: { onJun: () => void; st: GameState; id: string; act: ActFn; onFac: (f: string) => void; onArmy: (id: string) => void; onCounty: (id: string) => void; onClose: () => void; onMuster: (at: string) => void; onParley: (f: string) => void }) {
  const c = county(st, id);
  const me = st.player;
  const mine = c.owner === me;
  const detail: YieldPart[] = [], o = countyOut(st, c, detail);
  const ranked = mine ? rankBuilds(st, c, c.tend) : [], halt = mine ? whyNoWorks(st, c) : null, noLevy = mine ? whyNoLevy(st, c) : null;
  const tileOf = (t: BuildTarget) => (t.kind === 'imp' ? t.tile : 0);
  const [tile, setTile] = useState<number>(() => (mine && !c.queue.length && ranked[0] ? tileOf(ranked[0].t) : 0));
  const [big, setBig] = useState(false), [inn, setIn] = useState<number | null>(null);
  const ot = orderTarget(st, c);
  const isSeat = c.kind === 'seat' || c.kind === 'tribe';
  const gov = govOf(st, c);
  const vis = visibleSet(st, me);
  const here = armiesAt(st, c.id).filter((a) => armyVisible(st, me, a, vis));
  const fogged = !vis.has(c.id);
  const jun = junSites(st, c.jun);
  const whole = wholeJun(st, c);
  const yNet = netOut(st, c, o);
  const wonders = Object.entries(c.wonders ?? {}).filter(([w, lv]) => lv > 0 && WONDER[w]);
  // 图上的小圆：哪块在修、哪块能修、哪块最该修
  const marks: Record<number, Mark> = {};
  if (mine) {
    if (c.queue.length < RULES.queueMax) for (const r of ranked) marks[tileOf(r.t)] ??= { k: 'can' };
    if (!c.queue.length && ranked[0]) marks[tileOf(ranked[0].t)] = { k: 'best' };
    c.queue.forEach((x, i) => { marks[tileOf(x.target)] = { k: 'busy', p: i ? 0 : headway(st, c) }; });
  }
  const sm = supplyMap(st, me).get(c.id), raided = c.raided && c.raided > st.turn;
  const room = housingOf(st, c), popM = popIn(st, c, o);
  return (
    <div class="side cty">
      <CityHead st={st} c={c}>
        <button class="seal-btn" onClick={() => c.owner !== 'none' && onFac(c.owner)} {...tip({ h: facName(st, c.owner), b: '点击查看该势力。' })}><Seal st={st} f={c.owner} s={22} /></button>
        <div class="side-t"><b>{c.name}<small class="tier" {...tip(tierTip(c))}>{TIERS[tierOf(c)].name}</small></b><span>{siteKind(c)}{c.kind === 'tribe' ? ` · ${c.zhou}` : c.kind === 'seat' ? ` · ${c.zhou} · 治${c.seat}` : ` · 属${junTitle(c)} · ${c.zhou}`}{st.facs[c.owner]?.capital === c.id ? ' · 治所' : ''}{c.core !== c.owner && c.core !== 'none' ? ` · 原属${facName(st, c.core)}` : ''}</span></div>
        <button class="x" onClick={onClose} aria-label="关闭"><I n="close" /></button>
      </CityHead>
      <div class="side-b">
        <div class="statrow county-s">
          <Y n="pop" v={`${q('pop', c.pop)}/${q('pop', room)}`} t={popTip(st, c, o)} />
          <span class="y" {...tip(orderTip(st, c))}><I n="order" s={12} />{Math.round(c.order)}<Bar v={c.order} w={24} /></span>
          <Y n="shield" v={men(garrison(st, c))} t={guardTip(st, c)} />
          {c.siege && c.siege.p > 0 && <span class="y bad" {...tip({ h: '被围', s: `围城 ${Math.round(c.siege.p * 100)}%，${stormIn(st, c.id)}`, g: 'siege' })}><I n="swords" s={12} />{Math.round(c.siege.p * 100)}%</span>}
        </div>
        <HoldRow st={st} c={c} onParley={onParley} />
        {c.owner === 'none' && <WooBox st={st} c={c} act={act} />}
        <div class="farm-box">
          <CityScene st={st} c={c} sel={tile} worked={o.worked} marks={marks} onSel={setTile} pause={big} />
          <button class="mini into" aria-label="入城" onClick={() => { setBig(true); setIn(null); }} {...tip({ h: '入城', b: '全屏查看此城，点击地块即可动工。' })}><I n="eye" s={12} /><span>入城</span></button>
          <div class="farm-y" {...tip({ h: '每月净得', b: '已扣除人口食用，月底结算。' })}><small>每月</small><YieldList y={yNet} sign /></div>
        </div>
        {big && (
          <CityStage st={st} c={c} sel={inn} worked={o.worked} marks={marks} onSel={(i) => { setIn(i < 0 || i === inn ? null : i); if (i >= 0) setTile(i); }} onClose={() => setBig(false)}
            head={<><span class="y"><I n="pop" s={12} />{q('pop', c.pop)}</span><span class="y"><I n="order" s={12} />{Math.round(c.order)}</span><small>每月</small><YieldList y={yNet} sign /></>}>
            {inn !== null && <TileCard st={st} c={c} tile={inn} mine={mine} worked={o.worked} best={!c.queue.length ? ranked[0]?.t : undefined} act={act} />}
            {mine && <BuildQueue st={st} c={c} act={act} />}
          </CityStage>
        )}
        <TileCard st={st} c={c} tile={tile} mine={mine} worked={o.worked} best={!c.queue.length ? ranked[0]?.t : undefined} act={act} />
        {mine && <BuildQueue st={st} c={c} act={act} />}
        {halt ? <p class="info">{halt}。</p> : mine && <TendRow st={st} c={c} act={act} onCounty={onCounty} />}
        {mine && (
          <div class="acts2">
            <Act brush icon="relief" label="赈济" cost={<><I n="grain" s={10} />{q('grain', RULES.reliefGrain)} → 民心 +{RULES.reliefOrder}</>} why={canRelief(st, c)} tip="relief" onClick={() => act((s) => relief(s, county(s, id)))} />
            <Act brush icon="settle" label="募民" cost={<><I n="grain" s={10} />{q('grain', RULES.settleGrain)} <I n="coin" s={10} />{q('coin', RULES.settleCoin)} → 人口 +{q('pop', 1)}</>} why={canSettle(st, c)} tip="settle" onClick={() => act((s) => bringSettlers(s, county(s, id)))} />
          </div>
        )}
        {jun.length > 1 && (
          <div class="junrow" {...tip({ g: 'whole_jun', ok: whole ? ['已全郡归一'] : undefined })}>
            <button class={'lbl' + (whole ? ' good' : '')} onClick={onJun}>{junTitle(c)}{whole ? ' ✓' : ''}</button>
            {jun.map((x) => <a key={x.id} class={x.id === c.id ? 'on' : ''} onClick={() => x.id !== c.id && onCounty(x.id)}><Seal st={st} f={x.owner} s={10} />{x.name}</a>)}
          </div>
        )}
        {(c.good || wonders.length > 0 || sm) && (
          <div class="statrow goodsrow">
            {c.good && <span class="y good-chip" style={{ borderColor: GOODS[c.good].color }} {...tip(goodTip(st, c))}><I n={GOODS[c.good].icon} s={12} />{GOODS[c.good].name}<small>{dqm('coin', goodIncome(st, c))}钱/月</small></span>}
            {wonders.map(([w, lv]) => <span key={w} class="y wonder-chip" {...tip({ h: WONDER[w].name, b: `${WONDER[w].note}。${modsText(WONDER[w].lv[Math.min(lv, WONDER[w].lv.length) - 1])}。`, g: 'wonder' })}><I n="wonder" s={12} />{WONDER[w].name}{WONDER[w].ancient && lv > 1 ? '（修缮）' : ''}</span>)}
            {sm && <span class={'y' + (raided ? ' bad' : '')} {...tip(cartTip(st, c))}><I n="cart" s={12} />{raided ? '粮道被劫，' : ''}可养{men(sm.cap)}人</span>}
          </div>
        )}
        {mine && (
          <div class="recruit">
            <span class="lbl" {...tip('muster')}><I n="man" s={12} />征兵</span>
            <button class="mini" disabled={!!(c.siege && c.siege.p > 0)} onClick={() => onMuster(c.id)} {...tip({ h: '在此集结', b: '打开军务，按[[template|编制]]征兵，于本郡成军。', why: c.siege && c.siege.p > 0 ? ['城被围，不能集结'] : undefined })}><I n="barracks" s={13} />在此集结</button>
            <span class="info">{noLevy ?? `本季可出${men(Math.max(0, recruitLimit(c) - (c.rec ?? 0)))}人`}</span>
          </div>
        )}
        {mine && !isSeat && (
          <div class="govrow">
            <span class="lbl" {...tip('governor')}><I n="office" s={12} />太守</span>
            <span class="info">{gov ? `${gov.name}兼领（政 ${gov.pol}）` : '空缺'} · <a onClick={() => onCounty(c.jun)}>往{c.junName}任命</a></span>
          </div>
        )}
        {mine && isSeat && (
          <div class="govrow">
            <span class="lbl" {...tip('governor')}><I n="office" s={12} />太守</span>
            <Choose now={gov} none="空缺" list={() => readyOf(st, me).sort((a, b) => b.pol - a.pol)} say={(x) => <>{x.name} 政{x.pol}</>} set={(v) => act((s) => setGovernor(s, id, v))} />
            {gov && <span class="info">产出 {signed((gov.pol - 10) * 2 * (c.blds.office ? 1.5 : 1))}% · 民心 {signed(Math.round((gov.pol - 10) * 0.8 * (c.blds.office ? 1.5 : 1)))}</span>}
          </div>
        )}
        {!mine && (
          <div class="foreign">
            {c.owner !== 'none' ? (
              <button class="mini" onClick={() => onFac(c.owner)}><Seal st={st} f={c.owner} s={14} />{facName(st, c.owner)} · {relText(st, c.owner)}</button>
            ) : <span class="info" {...tip({ h: '无主之地', b: '派兵攻取即可占领，无需宣战。' })}>无主之地 · 守备{men(garrison(st, c))}人</span>}
            {gov && <span class="info">太守 {gov.name}（政 {gov.pol}）</span>}
          </div>
        )}
        {!mine && st.facs[c.owner]?.overlord !== me && <Fore st={st} gains={[{ c, from: c.owner }]} how="take" label="攻取此城" />}
        {fogged && <div class="info" {...tip('fog')}><I n="eye" s={11} /> 斥候未至，驻军不明</div>}
        {here.length > 0 && (
          <div class="herearmies">
            {here.map((a) => <button key={a.id} class="mini" onClick={() => onArmy(a.id)}><Seal st={st} f={a.fac} s={13} />{char(st, a.gen)?.name ?? '无主将'} {men(size(a))}人</button>)}
          </div>
        )}
        <details class="why">
          <summary>民心与产出细目</summary>
          <table class="ledger"><tbody>
            {ot.parts.map((p, i) => <tr key={i}><td>民心·{p.label}</td><td class={p.v < 0 ? 'bad' : 'good'}>{sgn(p.v)}</td></tr>)}
            {detail.map((p, i) => <tr key={'p' + i}><td>{p.label}</td><td><YieldList y={p.y} /></td></tr>)}
            <tr><td>民心、太守与等第</td><td>{pctUp(o.mult)}</td></tr>
            <tr><td>百姓口粮</td><td class="bad">{dqm('grain', -o.food)}</td></tr>
            <tr><td>添丁</td><td>{c.pop >= room ? '已住满' : popM === Infinity ? '余粮不足' : `约${hz(popM)}个月`}</td></tr>
          </tbody></table>
        </details>
      </div>
    </div>
  );
}

const icon = (t: BuildTarget) => (t.kind === 'bld' ? BLD_ICON[t.b] : t.kind === 'wonder' ? 'wonder' : t.imp);

/** 选中的那块地：现在每月得多少，再修一级能多多少，点一下就动工 */
function TileCard({ st, c, tile, mine, worked, best, act }: { st: GameState; c: County; tile: number; mine: boolean; worked: number[]; best?: BuildTarget; act: ActFn }) {
  const t = c.tiles[tile], opts = buildOptions(st, c, tile), full = c.queue.length >= RULES.queueMax;
  const now = tile === 0 ? CENTER_BY_KIND[c.kind] as Record<string, number> : tileYield(st, c, tile);
  const title = tile === 0 ? `${c.kind === 'seat' ? '郡城' : c.kind === 'tribe' && !FAR_SITE.has(c.id) ? '部落' : siteKind(c)} · ${c.seat}` : `${landName(t.t)}${t.imp ? ` · ${IMPS[t.imp].name}${hz(t.lvl)}级` : ' · 未开垦'}`;
  const shown = mine && !whyNoWorks(st, c) ? opts.filter((x) => (tile ? !t.imp || (x.target.kind === 'imp' && x.target.imp === t.imp) : true)) : [];
  const first = (x: BuildOpt) => (best && JSON.stringify(best) === JSON.stringify(x.target) ? 0 : x.ok ? 1 : 2);
  const main = shown.filter((x) => x.target.kind !== 'wonder').sort((a, b) => first(a) - first(b)), won = shown.filter((x) => x.target.kind === 'wonder');
  const Card = (op: BuildOpt) => {
    const done = op.why === '已满级', g = op.ok ? gainOf(st, c, op.target) : null;
    const d = op.ok ? queueDays(st, c, { t: op.target, cost: op.cost }).pop()! : 0;
    const why = op.why ? [op.why] : full ? ['营建已排满三项'] : undefined, isBest = !!best && JSON.stringify(best) === JSON.stringify(op.target);
    const cur = op.target.kind === 'bld' ? c.blds[op.target.b] ?? 0 : op.target.kind === 'imp' && t.imp === op.target.imp ? t.lvl : 0;
    const max = op.target.kind === 'bld' ? BLDS[op.target.b].max : op.target.kind === 'imp' ? impMax(c, tile, op.target.imp) : 0;
    const W = op.target.kind === 'wonder' ? WONDER[op.target.w] : null;
    return (
      <button key={op.name} class={'bd' + (isBest ? ' best' : '') + (done ? ' done' : '') + (W ? ' won' : '')} data-b={op.target.kind === 'bld' ? op.target.b : op.target.kind === 'imp' ? op.target.imp : op.target.w} data-sfx="build" disabled={!op.ok || full} onClick={() => act((s) => { enqueue(s, county(s, c.id), op.target); })}
        {...tip({ h: op.name, s: op.ok ? `用工 ${q('prod', op.cost)}${op.coin ? `，钱 ${q('coin', op.coin, true)}` : ''}` : '', b: tx(optNote(op.target, op.lvl)), rows: g?.idle ? [['暂无人口耕作', '人口增加后方有产出', 'bad']] : undefined, why })}>
        <span class="bd-i"><I n={icon(op.target)} s={18} /></span>
        <span class="bd-n"><b>{op.name}</b>{isBest && <i class="yi">最宜</i>}</span>
        <span class="bd-g">{done ? <small>已达最高级</small> : op.why && !g ? <small class="no">{op.why}</small> : W ? <small>{modsText(W.lv[op.lvl - 1])}</small> : g?.idle ? <small class="no">暂无人口耕作</small> : g ? <><YieldList y={g.y} sign />{op.target.kind === 'bld' && (g.room > 0 || g.order > 0 || g.guard > 0) && <small>{[g.room > 0 && `可多住${q('pop', g.room)}`, g.order > 0 && `民心 +${g.order}`, g.guard > 0 && `守兵 +${men(g.guard)}`].filter(Boolean).join('，')}</small>}</> : null}</span>
        <span class="bd-t">{done ? '' : op.ok ? spanOf(d) : ''}</span>
        <span class="bd-p">{op.coin ? <em><I n="coin" s={10} />{q('coin', op.coin)}</em> : max > 0 ? <Pips n={cur} max={max} /> : null}</span>
      </button>
    );
  };
  return (
    <div class="tcard">
      <div class="tc-h"><b>{title}</b><YieldList y={now as Record<string, number>} />{tile > 0 && !worked.includes(tile) && <small class="no" {...tip('tiles')}>人口不足，暂无人耕作</small>}</div>
      {!mine && tile === 0 && <div class="blds">{(Object.keys(BLDS) as BldId[]).filter((b) => c.blds[b]).map((b) => <span key={b} class="bld on" {...tip({ h: BLDS[b].name, s: `${hz(c.blds[b]!)}级`, b: tx(BLDS[b].note) })}><I n={BLD_ICON[b]} s={13} />{BLDS[b].name}<Pips n={c.blds[b]!} max={BLDS[b].max} /></span>)}</div>}
      {main.length > 0 && <div class={'bds' + (tile === 0 ? ' town' : main.length > 1 ? ' two' : '')}>{main.map(Card)}</div>}
      {won.length > 0 && <div class="bds">{won.map(Card)}</div>}
    </div>
  );
}

/** 正在修的几样：进度天天走，可以花钱赶工、可以撤下 */
function BuildQueue({ st, c, act }: { st: GameState; c: County; act: ActFn }) {
  if (!c.queue.length) return null;
  const F = st.facs[c.owner], days = queueDays(st, c), rc = rushCost(c);
  return (
    <div class="bq">
      {c.queue.map((x, i) => (
        <div key={i} class={'bq-i' + (i ? '' : ' on')}>
          <I n={icon(x.target)} s={15} />
          <span class="bq-n"><b>{qName(x.target, c)}</b>{x.target.kind === 'imp' && <small>{landName(c.tiles[x.target.tile].t)}</small>}</span>
          <span class="bq-b"><i style={{ width: `${Math.round((i ? 0 : headway(st, c)) * 100)}%` }} /><em {...tip({ h: '工期', b: '每日投入本城之工，月底结算进度。', g: 'build' })}>{i ? `排队，${spanOf(days[i])}后成` : `${spanOf(days[i])}后成`}</em></span>
          {i === 0 && <button class="mini" data-sfx="coin" disabled={F.coin < rc} onClick={() => act((s) => { rush(s, county(s, c.id)); })} {...tip({ h: '赶工', s: `花钱 ${q('coin', rc, true)}，即刻完工`, why: F.coin < rc ? ['钱不足'] : undefined })}>赶工 {q('coin', rc)}</button>}
          <button class="bq-x" onClick={() => act((s) => { dequeue(s, county(s, c.id), i); })} aria-label="撤下" {...tip(x.target.kind === 'wonder' ? { h: '撤下营造', b: '退还开工费用，已投入的工不退还。' } : { h: '撤下' })}><I n="close" s={10} /></button>
        </div>
      ))}
    </div>
  );
}

/** 省心的两个办法：把这座城托付给太守；或者跳到下一座闲着的城 */
function TendRow({ st, c, act, onCounty }: { st: GameState; c: County; act: ActFn; onCounty: (id: string) => void }) {
  const idle = idleCities(st, c.owner).filter((x) => x.id !== c.id);
  const set = (w?: Want) => act((s) => { const x = county(s, c.id); x.tend = w; if (w) tendCities(s, s.player); });
  return (
    <div class="tend">
      <span class="lbl" {...tip({ h: '托付营建', b: '选定方针后，无工程时自行开工。仅用本城之工，不动用府库。', g: 'tend' })}><I n="auto" s={12} />托付</span>
      <span class="seg sm">{(Object.keys(WANT) as Want[]).map((w) => <button key={w} class={c.tend === w ? 'on' : ''} onClick={() => set(c.tend === w ? undefined : w)} {...tip({ h: WANT[w].name, b: WANT[w].note + '。再次点击可收回。' })}>{WANT[w].name}</button>)}</span>
      {idle.length > 0 && <button class="mini next" onClick={() => onCounty(idle[0].id)} {...tip({ h: '有城池闲置', rows: idle.slice(0, 8).map((x) => [x.name, '', '']) })}>去{idle[0].name} ›</button>}
    </div>
  );
}
