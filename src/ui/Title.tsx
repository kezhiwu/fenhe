// 《分合》开始界面：水墨长卷标题页 + 挂轴选势力页
import { men, q } from '../engine/units';
import { useMemo, useState } from 'preact/hooks';
import { newGame } from '../engine/game';
import type { GameState } from '../engine/types';
import { SCENARIOS, scenarioById, seatsIn } from '../data/scenarios';
import { char } from '../engine/util';
import { Portrait } from './Face';
import { EN } from '../i18n/lang';

export const GAME_NAME = '分合';
export const VERSION = 'v2.4';
const W = 844, H = 390;

// —— 山水：几层远近山、雾、江、帆、雁、松，一次算好 ——
let seed = 11;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
function ridge(y0: number, peaks: [number, number, number][], step: number, jag: number) {
  let d = `M-40,${H + 10}`;
  for (let x = -40; x <= W + 40; x += step) {
    let h = 0;
    for (const [c, ph, w] of peaks) h = Math.max(h, ph * Math.exp(-(((x - c) / w) ** 2)));
    d += ` L${x},${(y0 - h + (rnd() - 0.5) * jag).toFixed(1)}`;
  }
  return d + ` L${W + 40},${H + 10} Z`;
}
const SCENE = (() => {
  seed = 11;
  return {
    far: ridge(250, [[120, 70, 90], [300, 95, 70], [520, 60, 120], [700, 110, 80], [840, 70, 90]], 5, 2),
    mid: ridge(300, [[40, 120, 60], [190, 80, 70], [430, 70, 90], [610, 150, 55], [690, 120, 50], [790, 90, 60]], 4, 3),
    near: ridge(395, [[600, 120, 70], [720, 170, 60], [830, 140, 80]], 4, 4),
  };
})();

export function InkScene({ dim = false }: { dim?: boolean }) {
  return (
    <svg class="ink-scene" width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
      <defs>
        <linearGradient id="isFar" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7E8A8C" stop-opacity=".55" /><stop offset=".7" stop-color="#9BA3A0" stop-opacity=".05" /></linearGradient>
        <linearGradient id="isMid" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2E2B27" stop-opacity=".85" /><stop offset=".55" stop-color="#4A4640" stop-opacity=".25" /><stop offset="1" stop-color="#EFE6D2" stop-opacity="0" /></linearGradient>
        <linearGradient id="isNear" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#151310" /><stop offset="1" stop-color="#2A2620" stop-opacity=".7" /></linearGradient>
        <radialGradient id="isSun"><stop offset="0" stop-color="#B8352A" stop-opacity=".9" /><stop offset=".7" stop-color="#B8352A" stop-opacity=".75" /><stop offset="1" stop-color="#B8352A" stop-opacity="0" /></radialGradient>
        <linearGradient id="isMist" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#EFE6D2" stop-opacity="0" /><stop offset="1" stop-color="#EFE6D2" stop-opacity=".95" /></linearGradient>
        <filter id="isB2"><feGaussianBlur stdDeviation="2.2" /></filter>
        <filter id="isB1"><feGaussianBlur stdDeviation=".8" /></filter>
        <filter id="isPaper" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="3" stitchTiles="stitch" /><feColorMatrix values="0 0 0 0 0.3  0 0 0 0 0.25  0 0 0 0 0.18  0 0 0 .1 0" /></filter>
      </defs>
      <rect width={W} height={H} fill="#EFE6D2" />
      <circle cx="250" cy="120" r="44" fill="url(#isSun)" class="is-sun" />
      <path d={SCENE.far} fill="url(#isFar)" filter="url(#isB2)" />
      <g class="is-geese" stroke="#2A241E" stroke-width="1.2" fill="none" opacity=".7">
        {[0, 1, 2, 3, 4, 5, 6].map((i) => { const x = 330 + i * 16 - (i % 2) * 4, y = 70 + Math.abs(i - 3) * 7; return <path key={i} d={`M${x - 5},${y - 2} Q${x},${y + 1} ${x + 5},${y - 2}`} />; })}
      </g>
      <path d={SCENE.mid} fill="url(#isMid)" filter="url(#isB1)" />
      <rect y="250" width={W} height="80" fill="url(#isMist)" />
      <path d="M-10,330 C120,300 260,345 380,322 C470,305 520,318 600,312 L600,322 C520,330 470,318 390,336 C260,360 120,318 -10,350 Z" fill="#8FA2A4" opacity=".35" />
      <g class="is-boat" opacity=".85"><path d="M416,318 L444,318 L439,323 L421,323 Z" fill="#1E1A16" /><path d="M430,318 L430,302" stroke="#1E1A16" stroke-width="1.2" /><path d="M431,303 L440,315 L431,315 Z" fill="#1E1A16" opacity=".75" /></g>
      <path d={SCENE.near} fill="url(#isNear)" />
      {[[690, 248], [712, 238], [735, 252], [760, 230], [785, 246]].map(([x, y], k) => (
        <g key={k} transform={`translate(${x},${y})`} opacity=".9">
          <path d="M0,0 L0,40" stroke="#1E1A16" stroke-width="2" />
          {[0, 8, 16, 24].map((d, i) => <ellipse key={i} cx={i % 2 ? 4 : -4} cy={d} rx={12 - i * 2} ry="3.2" fill="#1E1A16" opacity=".85" />)}
        </g>
      ))}
      <rect width={W} height={H} filter="url(#isPaper)" />
      {dim && <rect width={W} height={H} fill="#EFE6D2" opacity=".55" />}
    </svg>
  );
}

/** 整幅水墨画做底（public/ui/title_bg.webp），载不到就退回程序山水 + 竖排字 */
export function TitleBg({ dim = false }: { dim?: boolean }) {
  const [bad, setBad] = useState(false);
  if (bad) return <><InkScene dim={dim} /><TitleMark /></>;
  // 英文界面用抹去“分合”二字的底图，标题另排英文
  return (
    <>
      <img class={'ts-bg' + (dim ? ' dim' : '')} src={EN ? 'ui/title_bg_en.webp' : 'ui/title_bg.webp'} alt="" draggable={false} onError={() => setBad(true)} />
      {!dim && EN && <TitleEn />}
      {!dim && <div class="ts-seal2">汉末<br />群雄</div>}
    </>
  );
}

/** 朱砂一笔：选中菜单项底下的笔触 */
export function BrushStroke() {
  return (
    <svg class="brush" viewBox="0 0 240 44" preserveAspectRatio="none" aria-hidden="true">
      <path d="M4,14 C40,8 100,6 160,6 C195,6 220,4 238,2 C233,8 228,10 218,13 C230,14 236,16 232,20 C215,26 190,30 150,33 C110,36 60,40 26,41 C14,41 6,38 3,33 C1,27 1,19 4,14 Z" fill="#A8322A" />
      <path d="M10,34 C50,31 100,28 150,25 M24,13 C80,10 140,9 200,8" stroke="#8E2820" stroke-width="1.4" fill="none" opacity=".45" />
      <path d="M196,34 C208,33 220,30 234,25" stroke="#A8322A" stroke-width="2" fill="none" opacity=".55" />
    </svg>
  );
}

/** 竖排大字游戏名 + 题跋 + 印章 */
/** 英文标题：FENHE + 演义开篇两句 */
function TitleEn() {
  return (
    <div class="ts-en" data-notr>
      <div class="ts-en-n">Fenhe</div>
      <div class="ts-en-r" />
      <div class="ts-en-s">What is long divided must unite;<br />what is long united must divide.</div>
    </div>
  );
}

export function TitleMark() {
  if (EN) return <><TitleEn /><div class="ts-seal">Late Han<br />Warlords</div></>;
  return (
    <>
      <div class="ts-title">
        <div class="ts-name">{[...GAME_NAME].map((c, i) => <span key={i}>{c}</span>)}</div>
        <div class="ts-side">分久必合　合久必分</div>
      </div>
      <div class="ts-seal">汉末<br />群雄</div>
    </>
  );
}

export function TitleScreen(p: { saved: GameState | null; onContinue: () => void; onLoad?: () => void; onNew: () => void; onTutorial: () => void; onBook: () => void; onSettings: () => void }) {
  const can = !!p.saved && !p.saved.over;
  const sv = p.saved;
  const items: { k: string; label: string; sub?: string; on: () => void }[] = [
    ...(can ? [{ k: 'continue', label: '继续棋局', sub: `${scenarioById(sv!.scenario).title.replace(/（.*）/, '')} · ${sv!.facs[sv!.player]?.name ?? ''} · 第 ${sv!.turn - sv!.t0 + 1} 季`, on: p.onContinue }] : []),
    { k: 'new', label: '新开一局', on: p.onNew },
    ...(p.onLoad ? [{ k: 'load', label: '读取存档', on: p.onLoad }] : []),
    { k: 'tutorial', label: '新手教程', sub: can ? undefined : '中平元年 · 扮演刘备', on: p.onTutorial },
    { k: 'book', label: '典籍', on: p.onBook },
    { k: 'settings', label: '设置', on: p.onSettings },
  ];
  return (
    <div class="title-scr">
      <TitleBg />
      <nav class="ts-menu">
        {items.map((it, i) => (
          <button key={it.k} class={'ts-mi' + (i === 0 ? ' on' : '')} data-menu={it.k} data-sfx={i === 0 ? 'choose' : undefined} onClick={it.on}>
            {i === 0 && <BrushStroke />}<span>{it.label}</span>{it.sub && <em>{it.sub}</em>}
          </button>
        ))}
      </nav>
      <div class="ts-foot">公元一八四 — 二八〇 · 灰盒 {VERSION}</div>
    </div>
  );
}

/** 难度：184 年各家都没有郡，按起点另定；其余按开局实力在本剧本可选势力里的排位（前三成易、后三成难） */
const DIFF_184: Record<string, number> = { liubei: 1, cao: 2, sunce: 2, dong: 2, gongsunzan: 2, huangjin: 3 };
const DIFF_NAME = ['', '易', '中', '难'];
const previews = new Map<string, GameState>();
function preview(id: string): GameState {
  let st = previews.get(id);
  if (!st) { const sc = scenarioById(id); st = newGame({ player: sc.playable[0], scenario: id, seed: 1 }); previews.set(id, st); }
  return st;
}

export function PickScreen(p: { onBack: () => void; onStart: (fac: string, sc: string) => void; initial?: string }) {
  const [scId, setScId] = useState(p.initial ?? '200');
  const sc = scenarioById(scId);
  const st = useMemo(() => preview(scId), [scId]);
  const picks = useMemo(() => {
    const ps = sc.playable.map((id) => sc.facs.find((f) => f.id === id)!).filter(Boolean).map((f) => {
      const sites = st.counties.filter((c) => c.owner === f.id).length;
      return { ...f, n: seatsIn(sc, f.id), sites, shown: st.facs[f.id]?.name ?? f.name, power: f.manpower * 3 + sites * 2 + f.grain / 100 + f.coin / 50 + f.horse, diff: 2 };
    });
    const order = [...ps].sort((a, b) => b.power - a.power);
    for (const f of ps) { const r = order.indexOf(f) / Math.max(1, ps.length - 1); f.diff = (sc.id === '184' && DIFF_184[f.id]) || (r < 0.3 ? 1 : r < 0.65 ? 2 : 3); }
    return ps;
  }, [scId]);
  const [sel, setSel] = useState<string>(picks[0]?.id);
  const cur = picks.find((f) => f.id === sel) ?? picks[0];
  const pick = (id: string) => { setScId(id); const s2 = scenarioById(id); setSel(s2.playable[0]); };
  return (
    <div class="pick-scr">
      <InkScene dim />
      <div class="ps-top">
        <button class="ps-back" onClick={p.onBack} aria-label="返回">‹</button>
        <span class="ps-h">择主</span>
        {SCENARIOS.map((x) => (
          <button key={x.id} class={'ps-tab' + (x.id === scId ? ' on' : '')} data-sc={x.id} onClick={() => pick(x.id)}>
            <small>{x.title.replace(/（.*）/, '')} · {x.year}</small>{x.name}
          </button>
        ))}
      </div>
      <div class="ps-desc">{sc.desc}</div>
      <div class="ps-row">
        {picks.map((f) => {
          const ch = char(st, f.ruler);
          return (
            <button key={f.id} class={'scroll-card' + (f.id === cur?.id ? ' on' : '')} data-fac={f.id} data-sfx="choose" onClick={() => setSel(f.id)} onDblClick={() => p.onStart(f.id, sc.id)}>
              <i class="rod t" />
              {ch ? <Portrait st={st} ch={ch} cls="sc-img" /> : <div class="sc-noimg" />}
              <b class="sc-nm" style={{ fontSize: `${f.shown.length > 4 ? 13 : f.shown.length > 3 ? 15 : 17}px` }}>{f.shown}</b>
              <span class="sc-n">{f.n} 郡 · {DIFF_NAME[f.diff]}</span>
              <i class="rod b" />
              {f.id === cur?.id && <b class="sc-pick">选</b>}
            </button>
          );
        })}
      </div>
      {cur && (
        <div class="ps-detail">
          <b class="ps-dn" style={{ color: cur.color }}>{cur.shown}</b>
          <span class="ps-note">{cur.note}{cur.n === 0 ? (sc.id === '184' ? '。朝廷属下的将领，靠讨贼立功受封' : cur.sites ? '' : '。寄人篱下，暂无城池') : ''}</span>
          <span class="ps-stats">郡 {cur.n}　城 {cur.sites}　兵 {men(st.armies.filter((x) => x.fac === cur.id).reduce((t, x) => t + x.inf + x.cav + x.arc, 0))}　粮 {q('grain', cur.grain)}　钱 {q('coin', cur.coin)}　难度 {DIFF_NAME[cur.diff]}</span>
          <button class="ps-go" data-go onClick={() => p.onStart(cur.id, sc.id)} data-sfx="choose">开局 ›</button>
        </div>
      )}
    </div>
  );
}
