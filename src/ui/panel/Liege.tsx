// 附庸：离心几分、从哪几样来；贡赋轻重、抚慰、归并。别家的附庸，可暗许外援、策动其离心；自己身为附庸，可密结外援、举兵自立。
import { LIEGE, SPY } from '../../engine/core/rules';
import type { FacId, GameState, Tax } from '../../engine/core/types';
import { hz, q, sgn } from '../../engine/core/units';
import { facName } from '../../engine/core/util';
import { borders } from '../../engine/world/facts';
import { backerOf, bondOf, gradeOf, liegeOf, MOODS, strayOf, strayParts, subsOf, taxOf } from '../../engine/world/liege';
import { ringIn } from '../../engine/world/ring';
import { tributeOf } from '../../engine/econ/ledger';
import { back, breakFree, daring, followers, makeVassal, mergeLeft, mergeRate, mergeStall, seek, setTax, soothe, sow, startMerge, stopMerge, TAX_NAME, unback, vassalAcceptance, whyBack, whyMerge, whySeek, whySoothe, whySow, whyTax } from '../../engine/realm/liege';
import { Act, Bar, Seal } from '../kit/common';
import { I } from '../kit/icons';
import { tip, type TipData } from '../kit/tip';
import type { ActFn } from '../state/live';
import { foreRows } from './Wary';

type Row = [string, string, 'good' | 'bad' | ''];
const tone = (v: number) => (v >= LIEGE.off ? '#A8322A' : v >= LIEGE.wait ? '#C98A2B' : '#5E7A4F');
/** 离心条：竖线在五十处，过了线便不从征 */
const Stray = ({ v, w = 64 }: { v: number; w?: number }) => <span class="dread" style={{ width: `${w}px` }}><i style={{ width: `${v}%`, background: tone(v) }} /><b style={{ left: `${LIEGE.off}%` }} /></span>;
const pct = (v: number) => `${Math.round(v * 100)}%`;

/** 离心从哪几样来，眼下有什么后果 */
export function strayTip(st: GameState, s: FacId): TipData {
  const { v, parts } = strayParts(st, s), g = gradeOf(v), brew = bondOf(st, s)?.brew !== undefined;
  return {
    h: '离心', s: `${facName(st, s)} · ${Math.round(v)}`, g: 'stray',
    rows: parts.map((p): Row => [p.label, sgn(p.v), p.v > 0 ? 'bad' : 'good']),
    why: g >= 2 ? ['不随宗主出兵，贡赋减半，归并停顿', ...(g > 2 || brew ? ['随时可能举兵自立'] : [])] : undefined,
  };
}
const Heart = ({ st, s }: { st: GameState; s: FacId }) => { const v = strayOf(st, s); return <span class="y" {...tip(strayTip(st, s))}><I n="order" s={12} />离心 <Stray v={v} /> {Math.round(v)}<b class={v >= LIEGE.off ? 'bad' : v < LIEGE.wait ? 'good' : ''}>{MOODS[gradeOf(v)]}</b></span>; };

const TAXES: Tax[] = ['shield', 'light', 'fair', 'heavy'];
const taxText = (k: Tax) => (k === 'shield'
  ? `免其贡赋，许其增兵：兵额 +${pct(LIEGE.shield.forceLimit)}，防守战力 +${pct(LIEGE.shield.def)}，城中守备 +${pct(LIEGE.shield.garrison)}。立为藩屏者不能[[annex|归并]]。`
  : `每季以赋税的 ${pct(LIEGE.tax[k].rate)} 为贡。`);
/** 贡赋四等，点一下就改 */
function Taxes({ st, s, act }: { st: GameState; s: FacId; act: ActFn }) {
  const me = st.player, now = taxOf(st, s), v = strayOf(st, s);
  return (
    <div class="rg-to">
      <span class="lbl" {...tip('dues')}>贡赋</span>
      {TAXES.map((k) => {
        const why = k === now ? null : whyTax(st, me, s, k), to = Math.max(0, Math.min(100, v + LIEGE.tax[k].v - LIEGE.tax[now].v));
        return <button key={k} class={'chip btnchip' + (k === now ? ' on' : '')} data-tax={k} disabled={!!why} onClick={() => k !== now && act((x) => { setTax(x, me, s, k); })}
          {...tip({ h: TAX_NAME[k], s: k === now ? '现行' : undefined, b: taxText(k), rows: k === now ? undefined : [['离心', `${Math.round(v)} → ${Math.round(to)}`, to > v ? 'bad' : 'good']], why: why ? [why] : undefined, g: 'dues' })}>{TAX_NAME[k]}</button>;
      })}
    </div>
  );
}
/** 归并：着手，或看办到了几成 */
function Merge({ st, s, act }: { st: GameState; s: FacId; act: ActFn }) {
  const me = st.player, p = bondOf(st, s)?.merge, { v, parts } = mergeRate(st, me, s), n = mergeLeft(st, me, s), rows = parts.map((x): Row => [x.label, `${x.v > 0 ? '+' : '−'}${Math.abs(x.v).toFixed(0)}%`, x.v < 0 ? 'bad' : 'good']);
  return p === undefined
    ? <Act brush icon="merge" label="着手归并" cost={<>每季 <I n="prestige" s={10} />{q('prestige', LIEGE.merge.fame)}</>} why={whyMerge(st, me, s)} tip={{ g: 'annex', h: '归并', s: `约${hz(n)}季可成`, rows: [...rows, ['每季合计', `${v.toFixed(0)}%`, ''], ...foreRows(st, s, 'annex')] }} onClick={() => act((x) => { startMerge(x, me, s); })} />
    : <Act icon="close" label="中止归并" cost={`已成 ${Math.floor(p)}%`} tip={{ h: '中止归并', b: '已办之事尽弃，日后须重新着手。' }} onClick={() => act((x) => stopMerge(x, s))} />;
}
/** 归并到了几成、为何停顿 */
function Going({ st, s }: { st: GameState; s: FacId }) {
  const me = st.player, p = bondOf(st, s)?.merge, stall = p === undefined ? null : mergeStall(st, me, s);
  if (p === undefined) return null;
  const { parts } = mergeRate(st, me, s);
  return <span class="y" {...tip({ h: '归并', s: `已成 ${Math.floor(p)}%`, g: 'annex', rows: parts.map((x): Row => [x.label, `${x.v > 0 ? '+' : '−'}${Math.abs(x.v).toFixed(0)}%`, x.v < 0 ? 'bad' : 'good']), why: stall ? [`${stall}，归并停顿`] : undefined })}><I n="merge" s={12} />归并 <Bar v={p} max={100} tone="#40566B" w={56} /> {stall ? <b class="bad">{stall}</b> : `约余${hz(mergeLeft(st, me, s))}季`}</span>;
}

/** 举兵自立之前先看一眼：军力几何，谁会相从，谁来相助 */
function riseTip(st: GameState, s: FacId): TipData {
  const L = followers(st, s), x = backerOf(st, s);
  return {
    h: '举兵自立', b: '不再奉其为宗主，两家随即开战。离心过深的其他附庸可能一同自立，许有外援者出兵相助。', g: 'vassal',
    rows: [['连同应援，军力为宗主之', pct(daring(st, s)), ''], ...L.map((y): Row => [facName(st, y), '可能相从', 'good']), ...(x ? [[facName(st, x), '出兵相助', 'good'] as Row] : [])],
  };
}
export function RiseAct({ st, act }: { st: GameState; act: ActFn }) {
  const me = st.player;
  return <Act icon="swords" sfx="war" label="举兵自立" tip={riseTip(st, me)} onClick={() => act((x) => breakFree(x, me))} />;
}

/** 势力面板里的一段。对方是本方附庸、是别家附庸、是本方宗主，或本方身为附庸而可求援于它 */
export function LiegeBox({ st, f, act }: { st: GameState; f: FacId; act: ActFn }) {
  const me = st.player, o = liegeOf(st, f), mine = liegeOf(st, me), L = LIEGE, x = backerOf(st, f);
  if (o === me) return (
    <div class="wbox lgb" data-liege={f}>
      <div class="wrow"><Heart st={st} s={f} /><span class="y" {...tip('dues')}>每季纳贡 <I n="coin" s={11} />{q('coin', tributeOf(st, f))}</span><Going st={st} s={f} />{bondOf(st, f)?.brew !== undefined && <span class="bad">已有反状</span>}</div>
      <Taxes st={st} s={f} act={act} />
      <div class="acts2 wrap">
        <Act icon="gift" label="抚慰" cost={<><I n="prestige" s={10} />{q('prestige', L.soothe.fame)}</>} why={whySoothe(st, me, f)} tip={{ h: '抚慰', b: `遣使存问，厚其礼数：离心 −${-L.soothe.tilt}，好感 +${L.soothe.love}。离心所减逐季淡去，每家须隔${hz(L.soothe.gap)}季方可再行。`, g: 'stray' }} onClick={() => act((s) => { soothe(s, me, f); })} />
        <Merge st={st} s={f} act={act} />
      </div>
    </div>
  );
  if (o) return (
    <div class="wbox lgb" data-liege={f}>
      <div class="wrow"><Heart st={st} s={f} />{x && (x === me || bondOf(st, f)?.back?.seen) && <span class="y" {...tip('backer')}>{x === me ? '本方已许外援' : `${facName(st, x)}许以外援`}</span>}</div>
      <div class="acts2 wrap">
        {x === me ? <Act icon="close" label="收回前约" cost="好感 −15" tip={{ h: '收回前约', b: '不再许其外援，其举兵之日本方不必出兵。', g: 'backer' }} onClick={() => act((s) => unback(s, me, f))} />
          : <Act icon="ally" label="暗许外援" cost={<><I n="coin" s={10} />{q('coin', L.back.coin)}</>} why={whyBack(st, me, f)} tip={{ h: '暗许外援', b: `资以钱粮，约定其举兵自立之日，本方出兵相助。其[[stray|离心]]随本方军力上升。约定外泄，则${facName(st, o)}对本方好感 −${L.back.sour}，并可以此为名宣战。`, g: 'backer' }} onClick={() => act((s) => { back(s, me, f); })} />}
        <Act icon="scheme" label="策动离心" cost={`耗眼线 ${SPY.lure}`} why={whySow(st, me, f)} tip={{ h: '策动离心', s: `眼线 ${Math.floor(ringIn(st, me, f)?.n ?? 0)}`, b: `借[[spy|眼线]]散布流言，使其疏远宗主：离心 +${SPY.tilt}，其后逐季淡去。同一家须隔${hz(SPY.lureGap)}季方可再用。`, g: 'stray' }} onClick={() => act((s) => { sow(s, me, f); })} />
      </div>
    </div>
  );
  if (mine === f) return (
    <div class="wbox lgb" data-liege={f}>
      <div class="wrow"><span class="y" {...tip('dues')}>本方向其纳贡，每季 <I n="coin" s={11} />{q('coin', tributeOf(st, me))}<b>{TAX_NAME[taxOf(st, me)]}</b></span>{backerOf(st, me) && <span class="y good" {...tip('backer')}>{`${facName(st, backerOf(st, me)!)}暗许外援`}</span>}</div>
    </div>
  );
  const seekWhy = mine && !st.facs[f].overlord ? whySeek(st, me, f) : null;
  return mine && !st.facs[f].overlord && seekWhy !== '无效目标' && seekWhy !== '对方不能自主' ? (
    <div class="wbox lgb"><div class="acts2 wrap"><Act icon="ally" label="密结外援" why={seekWhy} tip={{ h: '密结外援', b: `暗中求援于对方，约定本方举兵自立之日，由其出兵相助。对方须与${facName(st, mine)}有隙。`, g: 'backer' }} onClick={() => act((s) => { seek(s, me, f); })} /></div></div>
  ) : null;
}

/** 决议页的一张：本方的宗主，或本方的附庸，和肯归附的邻家 */
export function LiegeCard({ st, act, onFac }: { st: GameState; act: ActFn; onFac: (f: FacId) => void }) {
  const me = st.player, F = st.facs[me], L = subsOf(st, me).map((s) => ({ s, v: strayOf(st, s) })).sort((a, b) => b.v - a.v), mine = liegeOf(st, me), x = mine ? backerOf(st, me) : undefined;
  const cands = F.overlord ? [] : Object.values(st.facs).filter((o) => o.alive && o.id !== me && !o.overlord && borders(st, me, o.id)).map((o) => ({ o, a: vassalAcceptance(st, me, o.id) }));
  return (
    <div class={'dcard' + (L.length > 1 ? ' wide' : '')} data-dc="vassal">
      <b {...tip('vassal')}><I n="county" s={14} />附庸</b>
      {F.overlord && <><span>依附于<a onClick={() => onFac(F.overlord!)}>{facName(st, F.overlord)}</a>。{x ? `${facName(st, x)}暗许外援。` : ''}</span><button class="mini" onClick={() => act((s) => breakFree(s, me))} {...tip(riseTip(st, me))}>举兵自立</button></>}
      {L.length > 0 && <div class="netb-l lg-l">{L.map(({ s, v }) => { const B = bondOf(st, s), hot = liegeOf(st, s) === me; return (
        <button key={s} class={'netb-x' + (hot && v >= LIEGE.off ? ' in' : '')} data-sub={s} onClick={() => onFac(s)} {...tip(hot ? strayTip(st, s) : { h: facName(st, s), g: 'vassal' })}>
          <Seal st={st} f={s} s={15} /><span class="nm">{facName(st, s)}</span>
          {hot && <><Stray v={v} w={44} /><b>{Math.round(v)}</b><small class={v >= LIEGE.off ? 'bad' : ''}>{B?.brew !== undefined ? '已有反状' : MOODS[gradeOf(v)]}</small><small>{B?.merge !== undefined ? `归并 ${Math.floor(B.merge)}%` : TAX_NAME[taxOf(st, s)]}</small></>}
        </button>
      ); })}</div>}
      {L.length > 0 && <span class="muted">点击其中一家，可更定贡赋、遣使抚慰，归附日久者可逐季归并。</span>}
      {cands.length > 0 && <div class="rg-to"><span class="lbl">劝其归附</span>{cands.map(({ o, a }) => <button key={o.id} class="chip btnchip" disabled={!a.ok} onClick={() => act((s) => makeVassal(s, me, o.id))} {...tip({ h: `劝${o.name}归附`, why: a.ok ? undefined : [a.why], ok: a.ok ? [a.why] : undefined, rows: foreRows(st, o.id, 'vassal'), g: 'vassal' })}><Seal st={st} f={o.id} s={13} />{o.name}<small>{a.ok ? '愿意' : ''}</small></button>)}</div>}
      {!F.overlord && !cands.length && <span class="muted">相邻地区无独立小势力。</span>}
    </div>
  );
}
