// 任务书：整屏一棵树。拖动、缩放看全局，点一项在右边看详情；没点时右边是进行中的事、总览、已得的宣称和修正。
import { TRIBE } from '../../data/tribes';
import { EN } from '../../i18n/lang';
import { tr } from '../../i18n/tr';
import type { GameState } from '../../engine/core/types';
import { q } from '../../engine/core/units';
import { modWord } from '../../engine/world/mods';
import type { Deed, Node } from '../../engine/tree/model';
import { closes, did, doDeed, keepsakes, keptOf, type Line, linesOf, meterOn, MONTH, monthsLeft, permSum, shown, slotted, startNode, type Status, stopNode, view, type View, waiting, whyDeed, whyOpt, whyStart } from '../../engine/tree/run';
import { lordsIn } from '../../engine/tree/words';
import { Seal } from '../kit/common';
import { useEsc } from '../kit/esc';
import { I } from '../kit/icons';
import { useKept, useMore } from '../kit/more';
import { onPhone, STAGE } from '../kit/stage';
import { tip } from '../kit/tip';
import { ActFn } from '../state/live';
import { thumb } from './art';
import { chop, gainOf, Gains, giftName, Keeps, KIND, kindName, Mark, Pic, say, Tint, TYPE } from './bits';
import { H, layout, W } from './lay';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';

type Cam = { x: number; y: number; k: number };
type Tab = 'now' | 'about' | 'kept';
const TOP = 1.5, clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
/** 关上再打开，还停在原来的地方 */
const last: { id: string; cam: Cam | null } = { id: '', cam: null };

const STATE: Record<Status, [string, string]> = {
  done: ['已完成', 'good'], fail: ['失败', 'bad'], skip: ['已略过', ''], run: ['推行中', 'good'], risk: ['危机进行中', 'bad'], open: ['可推行', 'good'], aim: ['条件未达成', 'bad'], locked: ['未解锁', 'bad'], out: ['已关闭', ''],
};
const months = (n: number) => `${n} 个月`;
const price = (n: Node) => [n.coin ? `钱 ${q('coin', n.coin)}` : '', n.grain ? `粮 ${q('grain', n.grain)}` : ''].filter(Boolean).join(' · ');
const prog = (l: Line) => (!l.prog ? '' : EN ? ` (${l.prog.join('/')})` : `（${l.prog.join('/')}${l.unit ?? ''}）`);
/** 前置写在卡片上要短：去掉引号，任选其一的只写几项之一 */
const brief = (l: Line) => {
  if (l.kind !== 'node' && l.kind !== 'pick') return say(l.text); // 后面还要接进度，得先译好
  const t = l.text.replace(/[「」]/g, ''), or = t.split('或').length;
  if (or > 2) return `前置：${or} 项之一`;
  if (EN) return `After ${tr(l.text).replace(/[“”]/g, '')}`;
  return [...t].length > 7 ? t : `前置：${t}`;
};
const leftOf = (v: View, n: Node) => (v.S.run?.id === n.id ? Math.max(1, Math.ceil((v.S.run.need - v.S.run.days) / MONTH)) : v.S.risk[n.id] ? monthsLeft(v.st, v.S.risk[n.id].till) : 0);
function footLine(v: View, n: Node): string {
  const s = v.status[n.id];
  if (s === 'out' || s === 'skip' || s === 'fail') return STATE[s][0];
  if (s === 'done') return v.S.done[n.id] >= 0 && n.opts.length > 1 ? n.opts[v.S.done[n.id]].text : '已完成';
  if (s === 'run') return `推行中 · 余 ${months(leftOf(v, n))}`;
  if (s === 'risk') return `危机 · 余 ${months(leftOf(v, n))}`;
  if (s === 'open') return slotted(n) ? `可推行 · ${months(n.time)}` : n.opts.length ? '待抉择' : n.crisis ? '危机将至' : '即将发生';
  const l = linesOf(v, n).find((x) => !x.ok);
  return l ? brief(l) + prog(l) : '';
}

export function TreePage({ st, act, onClose }: { st: GameState; act: ActFn; onClose: () => void }) {
  const me = st.player, F = st.facs[me];
  const v = useMemo(() => view(st, me), [st]), { T, S } = v, box = layout(T);
  const [sel, setSel] = useState<string | null>(null), [tab, setTab] = useState<Tab>('now'), [open, setOpen] = useState(!onPhone()), [vol, setVol] = useState(0);
  const pane = useRef<HTMLDivElement>(null), world = useRef<HTMLDivElement>(null), cam = useRef<Cam>({ x: 0, y: 0, k: 1 });
  const go = waiting(v), foot = useMemo(() => Object.fromEntries(T.nodes.map((n) => [n.id, footLine(v, n)])), [v]);
  /** 开页先看哪一项：推行中的、可推行的、差一步的 */
  const start = () => S.run?.id ?? go[0]?.id ?? T.nodes.find((n) => v.status[n.id] === 'aim')?.id ?? T.nodes[0].id;
  // 卡片由近及远分几帧写出来：头一帧只写眼前这一片
  const rank = useMemo(() => {
    const c = last.id === T.id ? last.cam : null, a = box.at[start()], x = c ? (innerWidth / 2 - c.x) / c.k : a.x, y = c ? (innerHeight / 2 - c.y) / c.k : a.y, far = (id: string) => Math.hypot(box.at[id].x - x, box.at[id].y - y);
    return new Map(T.nodes.map((n) => [n.id, far(n.id)] as const).sort((p, q) => p[1] - q[1]).map(([id], i) => [id, i]));
  }, [T]), upTo = useMore(T.nodes.length, 24, 16), kept = useKept();

  // —— 看哪里 ——
  const size = () => ({ w: pane.current!.offsetWidth, h: pane.current!.offsetHeight });
  const place = (smooth = false) => {
    const c = cam.current, r = size(), pad = 90;
    c.k = clamp(c.k, 0.16, TOP);
    c.x = clamp(c.x, pad - box.w * c.k, r.w - pad);
    c.y = clamp(c.y, pad - box.h * c.k, r.h - pad);
    const el = world.current!;
    el.style.transition = smooth ? 'transform .36s cubic-bezier(.3,.7,.3,1)' : 'none';
    el.style.transform = `translate(${c.x}px,${c.y}px) scale(${c.k})`;
    const mid = (r.h * 0.4 - c.y) / c.k, i = box.bands.reduce((a, b, j) => (b.top <= mid ? j : a), 0);
    setVol(i);
    last.id = T.id; last.cam = { ...c };
  };
  const zoom = (f: number, cx?: number, cy?: number) => {
    const c = cam.current, r = size(), x = cx ?? r.w / 2, y = cy ?? r.h / 2, k = clamp(c.k * f, 0.16, TOP), g = k / c.k;
    cam.current = { k, x: x - (x - c.x) * g, y: y - (y - c.y) * g };
  };
  /** 屏幕大的缩一点，看得见更多；手机上一比一，字才不小于 11 号 */
  const usual = () => { const s = pane.current!.getBoundingClientRect().width / pane.current!.offsetWidth || 1; return onPhone() ? 1 : clamp(0.98 / s, 0.74, 1); }, least = () => (onPhone() ? 1 : usual() * 0.86);
  /** 左边的卷名只露半截时，往右让一点，露全 */
  const clear = (x0: number, k: number, x: number) => { const left = 12 - x0 * k; return x < left && left - x < 90 ? left : x; };
  const goNode = (id: string, smooth = true) => {
    const a = box.at[id], b = box.bands[T.by[id].vol], r = size(), k = Math.max(cam.current.k, least());
    cam.current = { k, x: clear(b.x, k, r.w / 2 - (a.x + W / 2) * k), y: r.h / 2 - (a.y + H / 2) * k };
    place(smooth);
  };
  const goVol = (i: number, smooth = true) => {
    const b = box.bands[i], r = size(), k = clamp((r.w - 24) / (b.x1 - b.x), least(), usual());
    const first = T.nodes.filter((n) => n.vol === i).reduce((a, n) => (n.y < a.y || (n.y === a.y && n.x < a.x) ? n : a)), wide = (b.x1 - b.x) * k > r.w - 24;
    cam.current = { k, x: wide ? clear(b.x, k, Math.min(12 - b.x * k, r.w / 2 - (box.at[first.id].x + W / 2) * k)) : 12 - b.x * k, y: 8 - b.top * k };
    place(smooth);
  };
  /** 眼下这一卷整个收进画面 */
  const goAll = () => { const b = box.bands[vol], r = size(), k = Math.min((r.w - 16) / (b.x1 - b.x), (r.h - 58) / b.h, usual()); cam.current = { k, x: (r.w - (b.x1 + b.x) * k) / 2, y: 6 - b.top * k }; place(true); };
  const inSight = (id: string) => { const a = box.at[id], c = cam.current, r = size(), x = c.x + a.x * c.k, y = c.y + a.y * c.k; return x > 8 && y > 8 && x + W * c.k < r.w - 8 && y + H * c.k < r.h - 8; };
  const pick = (id: string | null, look = true) => { setSel(id); if (id) { setOpen(true); if (look) requestAnimationFrame(() => { if (pane.current && !inSight(id)) goNode(id); }); } };
  const begin = () => {
    if (last.id === T.id && last.cam) { cam.current = { ...last.cam }; place(); return; }
    cam.current.k = usual();
    const to = start(), n = T.by[to];
    if (n.y - Math.min(...T.nodes.filter((x) => x.vol === n.vol).map((x) => x.y)) < 2) { goVol(n.vol, false); if (!inSight(to)) goNode(to, false); } else goNode(to, false);
  };
  useLayoutEffect(begin, []);
  // 教程要圈的那张卡没露全：移到画面中间
  const see = useRef(goNode); see.current = goNode;
  useEffect(() => { const on = (e: Event) => { const id = (e as CustomEvent<string>).detail; if (box.at[id]) see.current(id); }; document.addEventListener('fenhe-see', on); return () => document.removeEventListener('fenhe-see', on); }, []);

  // —— 拖、捏、滚轮 ——
  const hand = useRef({ at: new Map<number, [number, number]>(), moved: false, gap: 0 });
  const pt = (e: PointerEvent | WheelEvent): [number, number] => { const b = pane.current!.getBoundingClientRect(), s = b.width / pane.current!.offsetWidth || 1; return [(e.clientX - b.left) / s, (e.clientY - b.top) / s]; };
  const down = (e: PointerEvent) => { const h = hand.current; if (!h.at.size) h.moved = false; h.at.set(e.pointerId, pt(e)); h.gap = 0; };
  const move = (e: PointerEvent) => {
    const h = hand.current, was = h.at.get(e.pointerId);
    if (!was) return;
    const now = pt(e);
    if (!h.moved && h.at.size === 1 && Math.hypot(now[0] - was[0], now[1] - was[1]) < 5) return;
    if (!h.moved) { h.moved = true; pane.current!.setPointerCapture(e.pointerId); }
    h.at.set(e.pointerId, now);
    const c = cam.current;
    if (h.at.size === 1) { c.x += now[0] - was[0]; c.y += now[1] - was[1]; } else {
      const [a, b] = [...h.at.values()], gap = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (h.gap) zoom(gap / h.gap, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
      h.gap = gap;
    }
    place();
  };
  const up = (e: PointerEvent) => { const h = hand.current; h.at.delete(e.pointerId); h.gap = 0; };
  useEffect(() => {
    const el = pane.current!, on = (e: WheelEvent) => { e.preventDefault(); const [x, y] = pt(e); zoom(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016)), x, y); place(); };
    el.addEventListener('wheel', on, { passive: false });
    return () => el.removeEventListener('wheel', on);
  }, []);
  useEsc(onClose);
  const tap = (id: string | null) => { if (!hand.current.moved) pick(id, false); };
  const next = () => { if (!go.length) return; const i = go.findIndex((n) => n.id === sel); pick(go[(i + 1) % go.length].id); };

  // 各卷的名字都放得下才全写，放不下只写正看着的那一卷，再放不下只留卷号；排好之后当场量，不靠估
  const nav = useRef<HTMLElement>(null), fold = useRef({ at: '', n: 0 }), [, again] = useState(0), spot = `${vol} ${STAGE.w}`;
  if (fold.current.at !== spot) fold.current = { at: spot, n: 0 };
  const names = fold.current.n;
  useLayoutEffect(() => { const e = nav.current!; if (fold.current.n < 2 && e.scrollWidth > e.clientWidth + 1) { fold.current.n++; again((n) => n + 1); } });
  // 字体第一次用到才装，装好了字会变宽，要再量一回
  useEffect(() => { const o = new ResizeObserver(() => again((n) => n + 1)); o.observe(nav.current!); return () => o.disconnect(); }, []);
  const risks = Object.keys(S.risk).map((id) => T.by[id]).filter(Boolean);
  return (
    <div class="tp" role="dialog" aria-label="任务" data-lit>
      <header class="tp-h">
        <Seal st={st} f={me} s={27} />
        <nav class="tp-v" ref={nav}>{T.vols.map((x, i) => <button key={x.no} class={i === vol ? 'on' : ''} data-sfx="page" onClick={() => goVol(i)} {...tip({ h: `第${x.no}卷 ${x.name}`, s: x.years, b: x.line })}><i>{x.no}</i>{(names === 0 || (names === 1 && i === vol)) && <span>{x.name}</span>}</button>)}</nav>
        <div class="tp-m">
          {T.meters.map((m) => { const on = meterOn(S, m), x = Math.round(S.m[m.id] ?? m.start); return <button key={m.id} class={'tp-meter' + (on ? '' : ' off')} onClick={() => { setSel(null); setTab('now'); setOpen(true); }} {...tip({ h: m.name, s: on ? `${x}` : '尚未启用', b: m.text })}><b>{m.name}</b><i>{on ? x : '—'}</i><span><em style={{ width: `${on ? x : 0}%` }} /></span></button>; })}
        </div>
        <span class="tp-r"><I n="coin" s={13} />{q('coin', F.coin)}</span><span class="tp-r"><I n="grain" s={13} />{q('grain', F.grain)}</span>
        <button class="x" onClick={onClose} aria-label="关闭"><I n="close" /></button>
      </header>
      <div class="tp-b">
        <div class="tp-view" ref={pane} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onClick={(e) => { if (!(e.target as Element).closest('.tn')) tap(null); }}>
          <div class="tp-world" ref={world} style={{ width: `${box.w}px`, height: `${box.h}px` }}>
            {T.vols.map((x, i) => <div key={x.no} class="tp-band" style={{ top: `${box.bands[i].top}px`, height: `${box.bands[i].h}px` }}><div class="tp-spine" style={{ left: `${box.bands[i].x + 3000}px` }}><h3>{EN ? x.name : x.name.split('、').flatMap((s, j) => (j ? [<i class="dun">、</i>, s] : [s]))}</h3><small>{x.years}</small></div></div>)}
            <svg width={box.w} height={box.h} aria-hidden="true">
              {box.edges.map((l, i) => {
                const a = v.status[l.from], b = v.status[l.to], near = sel === l.from || sel === l.to, walked = did(S, l.from) && did(S, l.to);
                if (!shown(v, T.by[l.from]) || !shown(v, T.by[l.to]) || (l.secret && (b === 'locked' || b === 'out')) || (l.far && !near && !walked)) return null;
                return <path key={i} d={l.d} class={'tl' + (l.any ? ' any' : '') + (near ? ' near' : walked ? ' walk' : did(S, l.from) && ['open', 'aim', 'run', 'risk'].includes(b) ? ' next' : a === 'out' || b === 'out' || a === 'skip' || b === 'skip' ? ' dead' : '')} />;
              })}
              {box.forks.filter((f) => f.x2 - f.x1 > 40).map((f) => <line key={f.a + f.b} class="tl-or" x1={f.x1 + 3} x2={f.x2 - 3} y1={f.y} y2={f.y} />)}
            </svg>
            {T.nodes.map((n) => (rank.get(n.id)! < upTo && shown(v, n) ? kept(n.id, [v, sel === n.id], () => <Card key={n.id} v={v} n={n} foot={foot[n.id]} sel={sel === n.id} at={box.at[n.id]} onTap={() => tap(n.id)} />) : null))}
            {box.forks.map((f) => <span key={f.a + f.b} class="tl-orb" style={{ left: `${(f.x1 + f.x2) / 2}px`, top: `${f.y}px` }}>或</span>)}
          </div>
          <div class="tp-now">
            {S.run && T.by[S.run.id] && <button class="tp-chip run" onClick={() => pick(S.run!.id)}><I n="hourglass" s={12} /><b>{T.by[S.run.id].name}</b><span>余 {months(leftOf(v, T.by[S.run.id]))}</span></button>}
            {risks.map((n) => <button key={n.id} class="tp-chip risk" onClick={() => pick(n.id)}><I n="war" s={12} /><b>{n.name}</b><span>余 {months(leftOf(v, n))}</span></button>)}
          </div>
          <div class="tp-tools">
            <button aria-label="缩小" onClick={() => { zoom(0.8); place(true); }}><I n="minus" s={15} /></button>
            <button aria-label="放大" onClick={() => { zoom(1.25); place(true); }}><I n="plus" s={15} /></button>
            <button onClick={goAll}>全卷</button>
            <button class={go.length && !S.run ? 'go' : ''} disabled={!go.length} onClick={next}>可推行 {go.length}</button>
            <button class={open && !sel ? 'on' : ''} onClick={() => { setOpen(sel ? true : !open); setSel(null); }}>总览</button>
          </div>
        </div>
        {open && (sel && T.by[sel]
          ? <Detail key={sel} v={v} n={T.by[sel]} act={act} go={pick} onBack={() => setSel(null)} />
          : <Overview v={v} tab={tab} setTab={setTab} act={act} go={pick} onShut={() => setOpen(false)} />)}
      </div>
    </div>
  );
}

const GETS = Object.keys(TYPE) as (keyof typeof TYPE)[];
function Card({ v, n, foot, sel, at, onTap }: { v: View; n: Node; foot: string; sel: boolean; at: { x: number; y: number }; onTap: () => void }) {
  const s = v.status[n.id], len = [...n.name].length, run = v.S.run?.id === n.id ? v.S.run.days / v.S.run.need : null;
  const has = new Set([...n.gains, ...n.opts.flatMap((o) => o.items)].map((x) => x.type)), pic = thumb(n.img);
  return (
    <button class={`tn ${s}${n.crisis ? ' jie' : ''}${n.kind === '终' ? ' end' : ''}${sel ? ' sel' : ''}`} data-id={n.id} style={{ left: `${at.x}px`, top: `${at.y}px` }} aria-label={`${n.name}，${foot}`} onClick={onTap}>
      <span class="tn-pic">{pic ? <i style={pic} /> : <b style={{ color: KIND[n.kind].c }}>{[...n.name][0]}</b>}</span>
      <Mark k={n.kind} s={21} />
      {s === 'done' || s === 'fail' ? <span class={'tn-ok' + (s === 'fail' ? ' no' : '')}>{EN ? (s === 'fail' ? '✗' : '✓') : s === 'fail' ? '败' : '成'}</span> : (s === 'locked' || s === 'aim') && <span class="tn-lock"><I n={s === 'aim' ? 'flag' : 'lock'} s={11} /></span>}
      {s !== 'out' && s !== 'skip' && <span class="tn-gets">{GETS.filter((t) => has.has(t)).map((t) => <i key={t} style={{ background: TYPE[t].c }}>{chop(t)}</i>)}</span>}
      {run !== null && <span class="tn-run"><i style={{ width: `${Math.round(run * 100)}%` }} /></span>}
      <span class={'tn-nm' + (len > 6 ? ' l7' : len > 5 ? ' l6' : '')}>{n.name}</span>
      <span class="tn-st" data-lens={s === 'aim' ? '' : undefined}>{foot}</span>
    </button>
  );
}

const Chip = ({ v, n, go, extra }: { v: View; n: Node; go: (id: string) => void; extra?: string }) => (
  <button class={'t-chip ' + v.status[n.id]} onClick={() => go(n.id)}><Mark k={n.kind} s={19} /><span>{n.name}</span>{extra && <small>{extra}</small>}</button>
);
/** 提到别的任务时，点一下就过去 */
function Quote({ v, text, self, go }: { v: View; text: string; self: string; go: (id: string) => void }) {
  return <>{text.split(/(「[^」]+」)/).map((x, i) => { const n = x[0] === '「' ? v.T.nodes.find((k) => k.name === x.slice(1, -1) && k.id !== self) : undefined; return n ? <button key={i} class="t-link" onClick={() => go(n.id)}>{n.name}</button> : x; })}</>;
}
const Sec = ({ h, children }: { h: string; children: preact.ComponentChildren }) => <section class="t-sec"><h4>{h}</h4>{children}</section>;

function Detail({ v, n, act, go, onBack }: { v: View; n: Node; act: ActFn; go: (id: string) => void; onBack: () => void }) {
  const { T, S, st, f } = v, s = v.status[n.id], fin = s === 'done' || s === 'fail' || s === 'skip', took = S.done[n.id];
  const [opt, setOpt] = useState(-1), [sure, setSure] = useState(false);
  const lines = useMemo(() => linesOf(v, n), [v, n.id]), pre = lines.filter((l) => l.kind === 'node' || l.kind === 'pick' || l.kind === 'year'), conds = lines.filter((l) => l.kind === 'goal' || l.kind === 'tree');
  const kids = T.nodes.filter((m) => (m.req.flat().includes(n.id) || m.flags.some((k) => (T.from[k] ?? []).some((x) => x.id === n.id))) && shown(v, m)).slice(0, 10);
  const gone = useMemo(() => (fin || s === 'out' || !n.excl.length ? [] : closes(v, n.id).filter((x) => !n.excl.includes(x))), [v, n.id]);
  const slot = slotted(n), why = slot ? whyStart(v, n, opt) : null, months2 = leftOf(v, n), hide = n.opts.length > 0 && opt < 0;
  const start = () => { act((x) => { startNode(x, f, n.id, opt); }); };
  const back = TRIBE[f] ? 'haidong' : 'sili';
  return (
    <aside class="tp-p">
      <div class="tp-hero"><Pic img={n.img ?? 'r:' + back} back={back} /><div class="tp-ht"><Mark k={n.kind} s={26} /><h2 class={[...n.name].length > 6 ? 'long' : ''}>{n.name}</h2></div><button class="tp-back" onClick={onBack} aria-label="返回总览"><I n="arrow" s={14} /></button></div>
      <div class="tp-c">
        <dl class="t-facts">
          <div><dt>类型</dt><dd {...tip({ h: kindName(n.kind), b: KIND[n.kind].b })}>{kindName(n.kind)}</dd></div>
          <div><dt>状态</dt><dd class={STATE[s][1]}>{s === 'open' && !slot ? (n.crisis ? '危机将至' : n.opts.length ? '待抉择' : '即将发生') : STATE[s][0]}</dd></div>
          {slot && !fin && <div><dt>所需时间</dt><dd>{months(n.time)}</dd></div>}
          {months2 > 0 && <div><dt>余下时间</dt><dd class="bad">{months(months2)}</dd></div>}
          {price(n) && <div><dt>花费</dt><dd>{price(n)}</dd></div>}
          {n.year && <div><dt>{n.src === '演' ? '演义' : '史实'}</dt><dd>{`公元 ${n.year} 年`}</dd></div>}
          {!n.year && n.src && <div><dt>依据</dt><dd>{n.src === '史' ? '史实' : n.src === '演' ? '演义' : '架空'}</dd></div>}
          {!fin && lordsIn(st, f, [...n.conds, ...n.gains, ...n.costs, ...n.opts.flatMap((o) => o.items)].map((x) => x.text)).map(([at, who]) => <div class="t-lord" key={at}><dt>{at}</dt><dd>{who}</dd></div>)}
        </dl>
        <p class="t-say">{n.desc}</p>
        {s === 'out' && <p class="t-box bad">{n.excl.some((e) => e in S.done) ? `已完成互斥任务「${T.by[n.excl.find((e) => e in S.done)!].name}」，此任务及其后续关闭。` : '前置任务已关闭，或条件已无法达成，此任务关闭。'}</p>}
        {s === 'skip' && <p class="t-box">{`略过原因：${n.skip?.text ?? ''}`}</p>}
        {n.kind === '终' && <div class="t-fin"><b>{n.final ? '最终结局 · 游戏胜利' : '路线结局 · 游戏继续'}</b><p>{n.final ? '完成后游戏以胜利告终，显示全屏结局画面与史录，并进入结算。结算后可继续经营。' : `完成后显示该路线的结局画面，并获得一项永久修正。游戏继续进行，第${T.vols[T.vols.length - 1].no}卷「${T.vols[T.vols.length - 1].name}」随即开放。`}</p></div>}
        {!fin && s !== 'out' && pre.length > 0 && <div class="t-box"><h4>前置任务</h4><ul>{pre.map((l, i) => <li key={i} class={l.ok ? 'yes' : 'no'}><Quote v={v} text={l.text} self={n.id} go={go} /></li>)}</ul></div>}
        {!fin && s !== 'out' && conds.length > 0 && <div class="t-box"><h4>{n.crisis ? (n.term?.hold ? `须坚持 ${n.term.months} 个月` : `须于 ${n.term?.months} 个月内达成`) : '完成条件'}</h4><ul data-lens>{conds.map((l, i) => <li key={i} class={l.ok ? 'yes' : 'no'}><Quote v={v} text={l.text} self={n.id} go={go} />{prog(l)}</li>)}</ul></div>}
        {n.opts.length > 0 && (
          <Sec h="选项">
            {n.opts.map((o, i) => {
              const bar = fin ? null : whyOpt(v, n, i), can = !fin && s === 'open' && !bar && !(slot && S.run);
              const body = <><b>{o.text}</b>{bar && <small class="bad">{bar}</small>}<Gains list={o.items.map(gainOf)} /></>;
              return can ? <button key={i} class={'t-opt can' + (opt === i ? ' on' : '')} data-sfx="choose" aria-pressed={opt === i} onClick={() => setOpt(i)}>{body}</button> : <div key={i} class={'t-opt' + (fin && took === i ? ' took' : ' dim')}>{body}</div>;
            })}
          </Sec>
        )}
        {n.gains.length > 0 && <Sec h={n.crisis ? '成功奖励' : '完成奖励'}><Gains list={n.gains.map(gainOf)} /></Sec>}
        {n.costs.length > 0 && <Sec h={n.crisis ? '失败后果' : '代价'}><Gains list={n.costs.map(gainOf)} /></Sec>}
        {n.keeps.length > 0 && <Sec h={T.keep?.name ?? ''}><Keeps T={T} list={n.keeps} /></Sec>}
        {n.excl.length > 0 && !fin && s !== 'out' && <Sec h="互斥任务"><div class="t-chips">{n.excl.map((e) => <Chip key={e} v={v} n={T.by[e]} go={go} />)}</div></Sec>}
        {gone.length > 0 && <Sec h={`完成后另有 ${gone.length} 项后续任务关闭`}><div class="t-chips">{gone.slice(0, 6).map((e) => <Chip key={e} v={v} n={T.by[e]} go={go} />)}</div></Sec>}
        {kids.length > 0 && <Sec h="后续任务"><div class="t-chips">{kids.map((m) => <Chip key={m.id} v={v} n={m} go={go} />)}</div></Sec>}
      </div>
      {s === 'run' && <footer class="tp-f"><button class="t-go pale" data-sfx="none" onClick={() => (sure ? act((x) => stopNode(x, f)) : setSure(true))}>{sure ? '确认中止，退还半数花费' : '中止推行'}</button></footer>}
      {s === 'open' && slot && <footer class="tp-f">{why && !hide && <small class="bad">{why}</small>}<button class={'t-go' + (n.kind === '岔' ? ' red' : '')} data-sfx="choose" disabled={hide || !!why} onClick={start}>{hide ? '请先选定一项' : n.kind === '终' ? '达成结局' : '推行任务'}</button></footer>}
      {s === 'open' && !slot && !n.crisis && n.opts.length > 0 && <footer class="tp-f"><button class="t-go" data-sfx="choose" disabled={opt < 0} onClick={start}>{opt < 0 ? '请先选定一项' : '裁定'}</button></footer>}
    </aside>
  );
}

function Overview({ v, tab, setTab, act, go, onShut }: { v: View; tab: Tab; setTab: (t: Tab) => void; act: ActFn; go: (id: string) => void; onShut: () => void }) {
  return (
    <aside class="tp-p">
      <div class="tp-tabs">{([['now', '进行'], ['about', '概要'], ['kept', '所得']] as [Tab, string][]).map(([id, n]) => <button key={id} class={tab === id ? 'on' : ''} data-sfx="page" onClick={() => setTab(id)}>{n}</button>)}<button class="x" onClick={onShut} aria-label="收起"><I n="arrow" s={14} /></button></div>
      <div class="tp-c" key={tab}>{tab === 'now' ? <Now v={v} act={act} go={go} /> : tab === 'about' ? <About v={v} go={go} /> : <Kept v={v} />}</div>
    </aside>
  );
}
function Now({ v, act, go }: { v: View; act: ActFn; go: (id: string) => void }) {
  const { T, S, st, f } = v, open = T.nodes.filter((n) => v.status[n.id] === 'open'), aims = T.nodes.filter((n) => v.status[n.id] === 'aim'), risks = Object.keys(S.risk).map((id) => T.by[id]).filter(Boolean), run = S.run && T.by[S.run.id];
  return (
    <>
      {risks.length > 0 && <Sec h="危机">{risks.map((n) => <button key={n.id} class="t-row risk" onClick={() => go(n.id)}><Mark k={n.kind} s={20} /><b>{n.name}</b><small>余 {months(leftOf(v, n))}</small></button>)}</Sec>}
      <Sec h="正在推行">{run ? <button class="t-row" onClick={() => go(run.id)}><Mark k={run.kind} s={20} /><b>{run.name}</b><small>余 {months(leftOf(v, run))}</small><span class="t-bar"><i style={{ width: `${Math.round((S.run!.days / S.run!.need) * 100)}%` }} /></span></button> : <p class="t-empty">{open.some(slotted) ? '尚未推行任何任务。同一时间可推行一项。' : '目前没有可推行的任务。'}</p>}</Sec>
      {open.length > 0 && <Sec h="可推行与待抉择"><div class="t-chips">{open.slice(0, 14).map((n) => <Chip key={n.id} v={v} n={n} go={go} />)}</div></Sec>}
      {aims.length > 0 && <Sec h="待达成的目标">{aims.slice(0, 10).map((n) => { const l = linesOf(v, n).find((x) => !x.ok); return <button key={n.id} class="t-row aim" onClick={() => go(n.id)}><Mark k={n.kind} s={20} /><b>{n.name}</b>{l && <em data-lens>{say(l.text)}{prog(l)}</em>}</button>; })}</Sec>}
      {T.deeds.length > 0 && <Sec h="行动">{T.deeds.map((d) => <DeedRow key={d.id} st={st} f={f} d={d} act={act} />)}</Sec>}
      {T.meters.length > 0 && <Sec h="属性">{T.meters.map((m) => <p key={m.id} class="t-meter"><b>{m.name}</b><i>{meterOn(S, m) ? Math.round(S.m[m.id]) : '未启用'}</i><span>{m.text}</span>{m.modText && <small data-lens>{'高于 50 时每 10 点：'}<Tint text={m.modText} /></small>}</p>)}</Sec>}
    </>
  );
}
function DeedRow({ st, f, d, act }: { st: GameState; f: string; d: Deed; act: ActFn }) {
  const why = whyDeed(st, f, d), locked = why === '尚未由任务解锁';
  return (
    <div class={'t-deed' + (locked ? ' off' : '')}>
      <div><b>{d.name}</b><p>{d.text}</p><Gains list={[...d.costs, ...d.gains].map(gainOf)} /></div>
      <button class="mini" disabled={!!why} onClick={() => act((x) => { doDeed(x, f, d.id); })}>{locked ? '未解锁' : '施行'}</button>
      {why && !locked && <small class="bad">{why}</small>}
    </div>
  );
}
function About({ v, go }: { v: View; go: (id: string) => void }) {
  const { T, S } = v, ends = (fin: boolean) => T.nodes.filter((n) => n.kind === '终' && n.final === fin), kinds = [...new Set(T.nodes.map((n) => n.kind))].filter((k) => k !== '志');
  const vols = T.vols.map((x, i) => { const L = T.nodes.filter((n) => n.vol === i); return { x, all: L.length, got: L.filter((n) => did(S, n.id)).length }; });
  return (
    <>
      <p class="t-say">{T.about}</p>
      <div class="t-nums"><div><b>{S.order.filter((id) => did(S, id)).length}</b><span>已完成</span></div><div><b>{T.nodes.length}</b><span>任务总数</span></div>{ends(false).length > 0 && <div><b>{ends(false).length}</b><span>{EN ? 'Route endings' : '路线结局'}</span></div>}{ends(true).length > 0 && <div><b>{ends(true).length}</b><span>{EN ? 'Final endings' : '最终结局'}</span></div>}</div>
      {ends(false).length > 0 && <Sec h="路线结局"><p class="t-note">完成后弹出该路线的结局画面，并获得一项永久修正；游戏继续进行，最后一卷随即开放。各路线互斥。</p><div class="t-chips">{ends(false).map((n) => <Chip key={n.id} v={v} n={n} go={go} />)}</div></Sec>}
      {ends(true).length > 0 && <Sec h="最终结局"><p class="t-note">完成后游戏以胜利告终，显示全屏结局画面与史录。结算后可继续经营。</p><div class="t-chips">{ends(true).map((n) => <Chip key={n.id} v={v} n={n} go={go} />)}</div></Sec>}
      <Sec h="分卷">{vols.map(({ x, all, got }) => <p key={x.no} class="t-vol"><b>{x.no}</b><span>{x.name}</span><small>{x.years}</small><i>{`${got}/${all}`}</i></p>)}</Sec>
      <Sec h="任务类型"><div class="t-keys">{kinds.map((k) => <div key={k}><Mark k={k} s={20} /><span><b>{kindName(k)}</b>{KIND[k].b}</span></div>)}</div></Sec>
      <Sec h="奖励类型"><div class="t-keys">{GETS.map((k) => <div key={k}><span class="t-seal kai" style={{ background: TYPE[k].c, width: '20px', height: '20px', fontSize: '13px' }}>{chop(k)}</span><span><b>{giftName(k)}</b>{TYPE[k].b}</span></div>)}</div></Sec>
    </>
  );
}
function Kept({ v }: { v: View }) {
  const k = keptOf(v), sum = permSum(v), keeps = keepsakes(v);
  return (
    <>
      <Sec h="永久宣称">{k.claims.length ? <p class="t-note">{k.claims.join('、')}</p> : <p class="t-empty">尚未获得。完成带有“宣”字标记的任务后列于此处。</p>}</Sec>
      <Sec h="永久修正合计">{sum.length ? <div class="t-sum" data-lens>{sum.map(([m, x]) => <div key={m}><Tint text={modWord(m, x)} /></div>)}</div> : <p class="t-empty">尚未获得。完成带有“永”字标记的任务后列于此处。</p>}</Sec>
      {k.perm.length > 0 && <Sec h="各项来历"><Gains list={k.perm.map((x) => gainOf(x.it))} /></Sec>}
      {v.T.keep && <Sec h={v.T.keep.name}><Keeps T={v.T} list={keeps.map((x) => x.text)} /></Sec>}
    </>
  );
}
