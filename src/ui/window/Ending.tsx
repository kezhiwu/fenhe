// 终局一页：结局、谥号、历年疆域、大事记、史评。都由这一局自己的记录写成。
import { scenarioById } from '../../data/scenarios';
import { TRIBE } from '../../data/tribes';
import { EN } from '../../i18n/lang';
import { levelOf } from '../../engine/core/level';
import type { GameState } from '../../engine/core/types';
import { char, dateOf, facName } from '../../engine/core/util';
import { chronicle } from '../../engine/world/annals';
import { blocSeats, totalSeats } from '../../engine/realm/closing';
import { verdict } from '../../engine/game/verdict';
import { capitalOf, cityArt } from '../art/cityart';
import { Portrait } from '../kit/Face';
import { InkScene } from '../kit/Ink';
import { CityBack } from '../scene/City';
import { Grand, TreeRecord } from '../tree/Card';
import { useMemo, useRef, useState } from 'preact/hooks';

type Tab = 'ren' | 'shi' | 'nian' | 'ji';
export function Ending({ st, onMenu, onLook, onGo }: { st: GameState; onMenu: () => void; onLook: () => void; /** 接着经营 */ onGo?: () => void }) {
  const own = st.over?.kind === 'tree';
  const [tab, setTab] = useState<Tab>(own ? 'ren' : 'shi'), [seen, setSeen] = useState(false);
  const v = useMemo(() => verdict(st), [st]);
  const ev = useMemo(() => chronicle(st, 22), [st]);
  const o = st.over!, d = dateOf(st.turn, st.flags.emperor === 'gone'), F = st.facs[st.player], R = char(st, F.ruler), seat = capitalOf(st, st.player);
  // 得了天下的，背后是登极那一幕；三分的是江上立鼎，亡了国的是空城瘦马；海东、南海的王是海边那一幕；别国照旧是自家都城
  const far = TRIBE[F.id]?.cult, big = !TRIBE[F.id] && o.kind === 'tripod' ? 'ui/end_tripod.webp' : !TRIBE[F.id] && (o.kind === 'fall' || o.kind === 'submit') ? 'ui/end_fall.webp' : o.win && o.kind === 'unify' ? (!TRIBE[F.id] ? 'ui/end_unify.webp' : far === 'kor' || far === 'wa' || far === 'nan' ? 'ui/end_west.webp' : undefined) : undefined;
  if (own && !seen) return <Grand st={st} onRecord={() => setSeen(true)} onGo={onGo} />;
  // 有结局图的先看整幅图，点一下才翻到史评
  if (big && !seen) return (
    <button class="pause ending end-first" data-sfx="page" onClick={() => setSeen(true)}>
      <img src={big} alt="" draggable={false} onError={() => setSeen(true)} />
      <span class="ef-t"><b>{o.title}</b><i>{o.text}</i><small>点击查看史官评语</small></span>
    </button>
  );
  return (
    <div class="pause ending">
      <InkScene dim />
      {big ? <CityBack src={big} /> : seat && <CityBack id={cityArt(st, seat)} />}
      <div class="end-card">
        <div class="end-l">
          {R ? <Portrait st={st} ch={R} /> : null}
          <div class="end-who"><b>{v.who}</b><small>{F.name}</small></div>
          <div class="end-shi"><span class={EN ? 'shi-ch en' : 'shi-ch'}>{EN ? v.shi.en : v.shi.ch}</span><small>{`群臣议谥：${v.shi.gloss}。`}</small></div>
        </div>
        <div class="end-r">
          <div class="end-h">
            <h2>{o.title}</h2>
            <small>{`${scenarioById(st.scenario).name} · ${levelOf(st).name} · 共 ${st.turn - st.t0 + 1} 季 · 终据 ${blocSeats(st, st.player)} / ${totalSeats(st, st.player)} 郡`}</small>
          </div>
          <div class="end-tabs">
            {([['ren', '任务'], ['shi', '史评'], ['nian', '历年疆域'], ['ji', '大事记']] as [Tab, string][]).map(([id, n]) => <button key={id} class={tab === id ? 'on' : ''} data-sfx="page" onClick={() => setTab(id)}>{n}</button>)}
            <span class="end-date">{d.era}{d.season}</span>
          </div>
          <div class="end-b" key={tab}>
            {tab === 'ren' && <TreeRecord st={st} />}
            {tab === 'shi' && <>
              <p class="end-text">{o.text}</p>
              {v.paras.map((p) => <p key={p.h} class="end-p"><b>{p.h}</b><span>{p.t.map((s, i) => <span key={i}>{s}{EN ? ' ' : ''}</span>)}</span></p>)}
            </>}
            {tab === 'nian' && <Realms st={st} />}
            {tab === 'ji' && (ev.length ? <ol class="end-ji">{ev.map((e, i) => <li key={i} class={'k-' + e.k}><time>{e.when}</time><span>{e.text}</span></li>)}</ol> : <p class="muted">本局开始于旧版本，无历年记录。</p>)}
          </div>
          <div class="end-acts">
            <button class="mini" onClick={onLook}>查看地图</button>
            {onGo && <button class="mini" onClick={onGo}>继续经营</button>}
            <button class="ps-go" onClick={onMenu}>回到主菜单</button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** 历年疆域：本方一条朱线，别家淡墨，末端写名字；点或滑动看某一年 */
function Realms({ st }: { st: GameState }) {
  const H = st.hist ?? [], me = st.player;
  const [at, setAt] = useState<number | null>(null);
  const box = useRef<SVGSVGElement>(null);
  if (H.length < 3) return <p class="muted">年数不足，无法绘图。</p>;
  const W = 600, Ht = 186, L = 26, Rr = 92, T = 8, B = 20, y0 = H[0].y, y1 = H[H.length - 1].y;
  // 曾经最强的几家：按历年最高郡数取前五
  const peak = new Map<string, number>();
  for (const h of H) for (const [f, n] of h.n) peak.set(f, Math.max(peak.get(f) ?? 0, n));
  const others = [...peak.entries()].filter(([f, n]) => f !== me && n >= 4).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([f]) => f);
  const max = Math.max(10, ...[me, ...others].map((f) => peak.get(f) ?? 0)), top = Math.ceil(max / 10) * 10;
  const X = (y: number) => L + ((y - y0) / Math.max(1, y1 - y0)) * (W - L - Rr), Y = (n: number) => T + (1 - n / top) * (Ht - T - B);
  const val = (i: number, f: string) => H[i].n.find(([g]) => g === f)?.[1] ?? 0;
  const path = (f: string) => {
    let s = '', on = false;
    H.forEach((h, i) => { const n = val(i, f); const live = n > 0 || (i > 0 && val(i - 1, f) > 0); if (live) { s += `${on ? 'L' : 'M'}${X(h.y).toFixed(1)} ${Y(n).toFixed(1)}`; on = true; } else on = false; });
    return s;
  };
  // 末端名字：到底还在的写在右边，错开免得叠字
  const ends = [me, ...others].map((f) => { let i = H.length - 1; while (i > 0 && !val(i, f)) i--; return { f, i, n: val(i, f) }; });
  const right = ends.filter((e) => e.i === H.length - 1).sort((a, b) => b.n - a.n);
  let last = -99;
  const labels = right.map((e) => { const y = Math.max(Y(e.n) + 3.5, last + 11); last = y; return { ...e, y }; });
  // 中途没了的，名字写在它最盛的那一年上方；写不下就不写
  const gone: { f: string; x: number; y: number }[] = [];
  for (const e of ends.filter((q) => q.i < H.length - 1 && q.f !== me)) {
    const i = H.reduce((b, _, k) => (val(k, e.f) > val(b, e.f) ? k : b), 0), x = Math.max(L + 22, Math.min(W - Rr - 24, X(H[i].y))), y = Y(val(i, e.f)) - 5;
    const own = Y(val(i, me)) - 5;
    if (Math.abs(y - own) > 9 && gone.every((g) => Math.abs(g.x - x) > 52 || Math.abs(g.y - y) > 11)) gone.push({ f: e.f, x, y });
  }
  const step = [5, 10, 20].find((k) => (y1 - y0) / k <= 7) ?? 20, ticks: number[] = [];
  for (let y = Math.ceil(y0 / step) * step; y <= y1; y += step) ticks.push(y);
  const move = (e: PointerEvent) => { const r = box.current!.getBoundingClientRect(); const x = ((e.clientX - r.left) / r.width) * W; const y = Math.round(y0 + ((x - L) / (W - L - Rr)) * (y1 - y0)); const i = H.findIndex((h) => h.y >= y); setAt(i < 0 ? H.length - 1 : i); };
  const row = at === null ? null : H[at];
  return (
    <div class="end-chart">
      <svg ref={box} viewBox={`0 0 ${W} ${Ht}`} onPointerMove={move} onPointerDown={move} onPointerLeave={() => setAt(null)}>
        {[0, top / 2, top].map((n) => <g key={n}><line x1={L} x2={W - Rr} y1={Y(n)} y2={Y(n)} class="ax" /><text x={L - 4} y={Y(n) + 3} class="tk" text-anchor="end">{n}</text></g>)}
        {ticks.map((y) => <text key={y} x={X(y)} y={Ht - 6} class="tk" text-anchor="middle">{y}</text>)}
        {others.map((f) => <path key={f} d={path(f)} class={'ln' + (row && val(at!, f) ? ' up' : '')} />)}
        <path d={path(me)} class="ln me" />
        {gone.map((e) => <text key={e.f} x={e.x} y={e.y} class="lb gone" text-anchor="middle">{facName(st, e.f)}</text>)}
        {labels.map((e) => <text key={e.f} x={W - Rr + 6} y={e.y} class={'lb' + (e.f === me ? ' me' : '')}>{facName(st, e.f)}<tspan dx="3">{e.n}</tspan></text>)}
        {row && <><line x1={X(row.y)} x2={X(row.y)} y1={T} y2={Ht - B} class="cx" />{[me, ...others].map((f) => { const n = val(at!, f); return n ? <circle key={f} cx={X(row.y)} cy={Y(n)} r={f === me ? 4 : 3} class={'pt' + (f === me ? ' me' : '')} /> : null; })}</>}
      </svg>
      <div class="end-cap">{row ? <><b>{`公元 ${row.y} 年`}</b>{row.n.slice(0, 7).map(([f, n]) => <span key={f} class={f === me ? 'own' : ''}>{`${facName(st, f)} ${n} 郡`}</span>)}</> : <span class="muted">纵轴为郡数。按住任一年份可查看当年各方疆域。</span>}</div>
    </div>
  );
}
