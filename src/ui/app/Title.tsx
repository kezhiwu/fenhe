// 《分合》开始界面：水墨长卷标题页 + 挂轴选势力页
import type { Sphere } from '../../data/abroad/kit';
import { TRAITS } from '../../data/abroad/traits';
import { scenarioById, SCENARIOS, seatsIn } from '../../data/scenarios';
import { TRIBE } from '../../data/tribes';
import { EN } from '../../i18n/lang';
import { tr } from '../../i18n/tr';
import type { GameState, Level } from '../../engine/core/types';
import { men, q } from '../../engine/core/units';
import { char } from '../../engine/core/util';
import { newGame } from '../../engine/game/start';
import { Portrait } from '../kit/Face';
import { InkScene } from '../kit/Ink';
import { keepLevel, lastLevel, LevelCtl } from '../state/Prefs';
import { VERSION } from '../../version';
import { useMemo, useState } from 'preact/hooks';

const GAME_NAME = '分合';
/** 整幅水墨画做底（public/ui/title_bg.webp），载不到就退回程序山水 + 竖排字 */
function TitleBg({ dim = false }: { dim?: boolean }) {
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
function BrushStroke() {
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

export function TitleScreen(p: { saved: GameState | null; novice: boolean; onContinue: () => void; onLoad?: () => void; onNew: () => void; onTutorial: () => void; onBook: () => void; onSettings: () => void }) {
  const can = !!p.saved && !p.saved.over;
  const sv = p.saved;
  const tut = { k: 'tutorial', label: '新手教程', sub: p.novice ? '初次游玩，宜由此开始' : undefined, on: p.onTutorial };
  const items: { k: string; label: string; sub?: string; on: () => void }[] = [
    ...(p.novice ? [tut] : []),
    ...(can ? [{ k: 'continue', label: '继续棋局', sub: `${scenarioById(sv!.scenario).title.replace(/（.*）/, '')} · ${sv!.facs[sv!.player]?.name ?? ''} · 第 ${sv!.turn - sv!.t0 + 1} 季`, on: p.onContinue }] : []),
    { k: 'new', label: '新开一局', on: p.onNew },
    ...(p.onLoad ? [{ k: 'load', label: '读取存档', on: p.onLoad }] : []),
    ...(p.novice ? [] : [tut]),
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
      <div class="ts-foot">公元一八四 — 二八〇 · {VERSION}</div>
    </div>
  );
}

/** 起步难易（这位主公的家底，和“难度”三档不是一回事）：184 年各家都没有郡，按起点另定；其余按开局实力在本剧本可选势力里的排位（前三成易、后三成难） */
const DIFF_184: Record<string, number> = { liubei: 1, cao: 2, sunce: 2, dong: 2, gongsunzan: 2, huangjin: 3 };
const DIFF_NAME = ['', '易', '中', '难'];
/** 选国：汉地之外还有五片天下（海东、南海在别处另有所指，英文在这里单写） */
const WORLDS: { id: Sphere; name: string; desc: string }[] = [
  { id: 'han', name: '汉地', desc: '' },
  { id: 'hai', name: EN ? 'Eastern Sea' : '海东', desc: '倭地诸国共立女王，狗奴国不服；三韩诸国相互兼并；高句丽与夫余据守北方山林。' },
  { id: 'xi', name: '西域', desc: '乌孙、康居逐水草而居，西域三十六国各据绿洲，东西商队往来其间。' },
  { id: 'nan', name: EN ? 'Southern Sea' : '南海', desc: '扶南造船长八九丈，林邑新近自象林县自立，顿逊市集每日聚集万余人。' },
  { id: 'zhu', name: '天竺', desc: '贵霜国势渐衰，塞种与百乘争夺德干，泰米尔三王交战不断。' },
  { id: 'west', name: '西海', desc: '日耳曼诸部威胁罗马边境，法尔斯的祭司家族渐成安息之患，红海两岸诸王争雄。' },
];
const YEAR_WEST: Record<string, string> = { 184: '康茂德在位，亲自入竞技场斗兽，元老院与皇帝不和。', 190: '康茂德施政日益失常，诸行省统帅各拥重兵。', 200: '塞维鲁攻陷泰西封，设美索不达米亚行省。' };
const previews = new Map<string, GameState>();
function preview(id: string): GameState {
  let st = previews.get(id);
  if (!st) { const sc = scenarioById(id); st = newGame({ player: sc.playable[0], scenario: id, seed: 1, bare: true }); previews.set(id, st); }
  return st;
}

/** 卷轴上的名字：英文里“Cao Cao's Host”太长，画的就是主公，只写人名 */
const cardName = (shown: string, lord?: string) => (EN && lord && shown === lord + '军' ? lord : shown);
const nameSize = (s: string) => { const n = tr(s).length; return EN ? (n > 15 ? 10.5 : n > 11 ? 12 : 14.5) : n > 4 ? 13 : n > 3 ? 15 : 17; };

export function PickScreen(p: { onBack: () => void; onStart: (fac: string, sc: string, lv: Level) => void; initial?: string }) {
  const [scId, setScId] = useState(p.initial ?? '200');
  const [world, setWorld] = useState<Sphere>('han');
  const sc = scenarioById(scId);
  const st = useMemo(() => preview(scId), [scId]);
  const picks = useMemo(() => {
    const ids = world === 'han' ? sc.playable : sc.facs.filter((f) => TRIBE[f.id]?.sphere === world).map((f) => f.id);
    const ps = ids.map((id) => sc.facs.find((f) => f.id === id)!).filter(Boolean).map((f) => {
      const sites = st.counties.filter((c) => c.owner === f.id).length;
      return { ...f, n: seatsIn(sc, f.id), sites, shown: (EN && TRIBE[f.id]?.native) || (st.facs[f.id]?.name ?? f.name), power: f.manpower * 3 + sites * 2 + f.grain / 100 + f.coin / 50 + f.horse, diff: 2 };
    });
    const order = [...ps].sort((a, b) => b.power - a.power);
    for (const f of ps) { const r = order.indexOf(f) / Math.max(1, ps.length - 1); f.diff = (sc.id === '184' && DIFF_184[f.id]) || (r < 0.3 ? 1 : r < 0.65 ? 2 : 3); }
    return world === 'han' ? ps : order;
  }, [scId, world]);
  const [sel, setSel] = useState<string>(picks[0]?.id);
  const cur = picks.find((f) => f.id === sel) ?? picks[0];
  const pick = (id: string) => { setScId(id); const s2 = scenarioById(id); if (world === 'han') setSel(s2.playable[0]); };
  const sail = (w: Sphere) => { setWorld(w); setSel(w === 'han' ? sc.playable[0] : ''); };
  const W = WORLDS.find((w) => w.id === world)!;
  const [level, setLevel] = useState<Level>(lastLevel);
  const go = (f: string) => { keepLevel(level); p.onStart(f, sc.id, level); };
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
      <div class="ps-worlds">{WORLDS.map((w) => <button key={w.id} class={w.id === world ? 'on' : ''} data-world={w.id} data-sfx="choose" onClick={() => sail(w.id)}>{w.name}</button>)}</div>
      <div class="ps-desc">{world === 'han' ? sc.desc : W.desc + (world === 'west' ? YEAR_WEST[sc.id] : '')}</div>
      <div class="ps-row" key={world}>
        {picks.map((f) => {
          const ch = char(st, f.ruler);
          return (
            <button key={f.id} class={'scroll-card' + (f.id === cur?.id ? ' on' : '')} data-fac={f.id} data-sfx="choose" onClick={() => setSel(f.id)} onDblClick={() => go(f.id)}>
              <i class="rod t" />
              {ch ? <Portrait st={st} ch={ch} cls="sc-img" /> : <div class="sc-noimg" />}
              <b class="sc-nm" style={{ fontSize: `${nameSize(cardName(f.shown, ch?.name))}px` }}>{cardName(f.shown, ch?.name)}</b>
              <span class="sc-n">{world === 'han' && !EN ? `${f.n} 郡` : `${f.sites} 城`} · {DIFF_NAME[f.diff]}</span>
              <i class="rod b" />
              {f.id === cur?.id && <b class="sc-pick">选</b>}
            </button>
          );
        })}
      </div>
      <LevelCtl cls="ps-level" level={level} onPick={setLevel} />
      {cur && (
        <div class="ps-detail">
          <b class="ps-dn" style={{ color: cur.color }}>{cur.shown}</b>
          <span class={'ps-note' + (TRAITS[cur.id] ? ' two' : '')}>{cur.note}{cur.n === 0 ? (sc.id === '184' ? '。朝廷将领，以讨贼立功受封' : cur.sites ? '' : '。依附他人，暂无城池') : ''}{TRAITS[cur.id] && <span class="ps-trait"><b>{TRAITS[cur.id].name}</b>{TRAITS[cur.id].text}。志在{TRAITS[cur.id].dream}。</span>}</span>
          <span class="ps-stats">
            {world === 'han' && <span>郡 {cur.n}</span>}<span>城 {cur.sites}</span>
            <span>兵 {men(st.armies.filter((x) => x.fac === cur.id).reduce((t, x) => t + x.inf + x.cav + x.arc, 0))}</span>
            <span>粮 {q('grain', cur.grain)}</span><span>钱 {q('coin', cur.coin)}</span><span>起步 {DIFF_NAME[cur.diff]}</span>
          </span>
          <button class="ps-go" data-go onClick={() => go(cur.id)} data-sfx="choose">开局 ›</button>
        </div>
      )}
    </div>
  );
}
