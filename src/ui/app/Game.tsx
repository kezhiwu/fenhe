// 棋局画面：把地图、顶栏、侧栏、小窗拼起来；管点地图有什么后果，钟和小窗怎样互相让路。
// 开关在 desk.ts，钟在 state/clock.ts，提醒在 alerts.ts，整页和小窗在 Windows.tsx。
import { armyById } from '../../engine/core/armies';
import type { Note } from '../../engine/core/beat';
import type { GameState } from '../../engine/core/types';
import { hz } from '../../engine/core/units';
import { county, dateOf, junSites } from '../../engine/core/util';
import { route } from '../../engine/war/march';
import { councilCtx, decide, type TacId } from '../../engine/war/tactics';
import { dueEvent, dueEvents } from '../../engine/tales/pace';
import type { LessonId } from '../../engine/game/teach';
import { useEsc } from '../kit/esc';
import { Help } from '../kit/Help';
import { STAGE } from '../kit/stage';
import { tip, tipFrom, TipLayer } from '../kit/tip';
import { warm } from '../scene/battle/stage';
import { sfx, type Sfx } from '../sound/audio';
import { councilOn } from '../state/Prefs';
import { type Clock, type Toast, useClock } from '../state/clock';
import { type ActFn, order } from '../state/live';
import { autosave, loadSave, loadTeach, onTrouble, prevSeason } from '../state/saves';
import { MapView } from '../map/MapView';
import { useSurvey } from '../map/survey';
import { armyTargets } from '../panel/Army';
import { GROUPS, SHEET_NAME } from '../sheet/list';
import { Coach } from '../teach/Coach';
import { LessonList } from '../teach/List';
import type { TeachUI } from '../teach/kit';
import { AlertBar, Wars } from './AlertBar';
import { ClockBar, Toasts } from './ClockBar';
import { FarBar } from './FarBar';
import { HOT, MapModes } from './MapModes';
import { Outline } from './Outline';
import { Pause } from './Pause';
import { SaveBook } from './SaveBook';
import { TopBar } from './TopBar';
import { SidePanel, Windows } from './Windows';
import { busy, type DeskCtl, useDesk } from './desk';
import { armyTip, placeTip } from './mapTip';
import { useMood } from './mood';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';

interface Props {
  st: GameState;
  onChange: (s: GameState, quiet?: boolean) => void;
  onQuit: () => void; onRestart: () => void;
  onLoad: (s: GameState) => void;
  onLesson: (id?: LessonId) => void;
}
/** 各样消息配什么声音 */
const NOTE_SFX: Partial<Record<Note['k'], Sfx>> = { built: 'build', tier: 'triumph', siege: 'battle', lost: 'defeat', won: 'victory', arrive: 'march', meet: 'battle', season: 'turn' };
/** 左边大纲、右侧栏开着时占多宽 */
const LEFT = 190, RIGHT = 300;

export function Game({ st, onChange, onQuit, onRestart, onLoad, onLesson }: Props) {
  const me = st.player, desk = useDesk(st), { sel, sheet, far, fold, war, set } = desk;
  const act: ActFn = (fn) => onChange(order(fn));
  const ev = dueEvent(st), held = busy(desk) || !!st.over;
  const l = desk.outline ? LEFT : 0, r = sel ? RIGHT : 0;

  // —— 选中的军团：能去哪里，远行走哪条路 ——
  useEsc(() => set({ sel: null }), !!sel);
  const army = sel?.kind === 'army' ? armyById(st, sel.id) : undefined, mine = army?.fac === me ? army : undefined;
  const targets = useMemo(() => armyTargets(st, army), [st, sel]);
  const path = useMemo(() => { const to = far ?? mine?.dest; return mine && to ? route(st, mine, to) : null; }, [st, sel, far]);
  const farTo = mine ? far : null;
  useEffect(() => { if (far) set({ far: null }); }, [sel?.id, st.turn]);
  useEffect(() => { if (sel?.kind === 'army' && !armyById(st, sel.id)) set({ sel: null }); }, [st]);
  const onCounty = (id: string) => {
    const how = targets.get(id);
    if (army && how) {
      act((s) => { const a = armyById(s, army.id); if (a) { a.order = { k: how, to: id }; a.dest = undefined; a.halt = undefined; } });
      set({ far: null });
      sfx(how === 'attack' ? 'charge' : 'march');
    } else if (mine && id !== mine.loc && far !== id && route(st, mine, id)) set({ far: id });
    // 同一城点两下，选中整个郡；再点一下又回到这一城
    else if (sel?.kind === 'county' && sel.id === id && junSites(st, county(st, id).jun).length > 1) desk.pick({ kind: 'jun', id: county(st, id).jun });
    else desk.pick({ kind: 'county', id });
  };

  // —— 钟：一天天走；大仗到了城下开军议问打法，问完接着走 ——
  const [saveTick, setSaveTick] = useState(0); // 自动存档是异步的，存好后再算“上季”
  const clock = useClock({
    st, held,
    publish: (s, save) => onChange(s, !save),
    onCouncil: (q) => { sfx('event', 1.1); set({ war: { q, i: 0 } }); },
    onBattle: (list) => set({ scroll: { list, i: 0 } }),
    onNote: (n) => { const x = NOTE_SFX[n.k]; if (x) sfx(x, 0.8); },
    onSeason: (s) => {
      const built = s.report?.built?.length ?? 0;
      clock.say({ k: 'season', stop: 1, text: `入${dateOf(s.turn, s.flags.emperor === 'gone').season}。${built ? `营建落成${hz(built)}处。` : ''}看季报` });
      if (s.over && s.report) sfx(s.over.win ? 'triumph' : 'lament');
      if (!s.tutorial) void autosave(s).then(() => setSaveTick((n) => n + 1));
    },
  });
  const onCouncil = (t: TacId | 'off' | 'auto') => {
    if (!war) return;
    let i = war.i;
    act((s) => {
      decide(s, war.q[i++], t);
      // 前一仗收了兵，后一仗可能也打不成了：跳过；说了以后不问的，余下的由主将自己定
      const ask = councilOn() || !!s.tutorial;
      for (; i < war.q.length && (!councilCtx(s, war.q[i]) || !ask); i++) if (!ask) decide(s, war.q[i], 'auto');
    });
    set({ war: i < war.q.length ? { ...war, i } : null });
  };
  useEffect(() => {
    onTrouble((bad) => clock.say(bad ? { k: 'halt', stop: 2, text: '存档写入失败，可能因存储空间不足。清理空间之前请保持游戏开启。' } : { k: 'halt', stop: 1, text: '存档已恢复正常。' }));
    return () => onTrouble(null);
  }, []);
  useEffect(() => { const id = window.setTimeout(warm, 3000); return () => clearTimeout(id); }, []); // 战况要用的小人图集，趁空先载好
  useKeys(clock, held || !!ev, (k) => { const m = HOT.get(k); if (m) desk.view(m === desk.mode ? 'owner' : m); });
  useMood(st);
  useEffect(() => { if (ev) sfx('event', 1.1); }, [ev?.id]);

  // —— 回到上季 ——
  const prev = useMemo(() => prevSeason(st), [st.turn, st.seed, desk.book, saveTick]);
  const load = (s: GameState) => { desk.clear(); clock.reset(); onLoad(s); };
  const goBack = async () => { const pv = prevSeason(st), s = pv && (await loadSave(pv)); if (s) load(s); };

  // 照相、量尺寸的脚本直接开窗用（只在开发服务器上有，打包时去掉）
  if (import.meta.env.DEV) Object.assign(window, { __desk: { desk, clock, st } });
  const live = clock.run && !held && !ev; // 日子正在走
  const shown = !!ev && fold !== ev.id; // 待决事件的窗开着
  const S = useSurvey(st, desk.mode, sel, live);
  tipFrom('map', (el) => placeTip(st, S.mode, S.eye, el.getAttribute('data-id')!), true);
  tipFrom('unit', (el) => armyTip(st, el.getAttribute('data-aid')!));
  return (
    <div class="game">
      <TopBar st={st} desk={desk} live={live} />
      <MapView st={st} S={S} only={desk.only} sel={sel} targets={targets} path={mine && path ? [mine.loc, ...path] : null} focus={desk.focus} inset={{ l, r }}
        onCounty={onCounty} onArmy={(id) => desk.pick({ kind: 'army', id })} onBlank={() => desk.pick(null)} pops={clock.pops} live={live} />
      {!farTo && <Toasts c={clock} hide={shown || !!war || !!desk.scroll || desk.counsel !== null} stay={/^(time|home)$/.test(st.tutorial?.id ?? '')} up={!!sel} onGo={(t) => follow(st, desk, t)} />}
      <AlertBar st={st} run={live} left={l + 8} onJump={desk.jump} />
      <Wars st={st} right={r + 8} onJump={desk.jump} />
      <MapModes st={st} desk={desk} S={S} left={l} right={r} quiet={!!farTo || !!sheet} />
      <Outline st={st} desk={desk} />
      <SidePanel st={st} desk={desk} act={act} />
      <div class="groups" style={{ left: `${l + 8}px` }}>
        {GROUPS.map((g) => {
          const on = sheet && g.tabs.includes(sheet);
          return <button key={g.id} data-tut={'grp-' + g.id} data-sfx="page" class={'grp' + (on ? ' on' : '')} onClick={() => desk.page(on ? null : (desk.last[g.id] ?? g.tabs[0]))} {...tip({ h: g.name, b: g.tabs.map((t) => SHEET_NAME[t]).join('、') })}><b>{g.ch}</b><span>{g.name}</span></button>;
        })}
      </div>
      {!sheet && <ClockBar c={clock} wait={ev ? `${dueEvents(st).length} 件待决` : null} onWait={ev && !shown ? () => set({ fold: '' }) : undefined} right={r + 10} over={!!st.over} slim={STAGE.w - l - r < 290} />}
      {farTo && path && mine && !sheet && !ev && <FarBar st={st} army={mine} to={farTo} path={path} act={act} desk={desk} left={l + 8} right={r + 8} />}
      <Windows st={st} desk={desk} act={act} ev={ev} l={desk.outline ? LEFT : 56} r={r} onCouncil={onCouncil} onBack={prev ? goBack : undefined} onRestart={onRestart} />
      {desk.menu && <Pause st={st} desk={desk} act={act} prev={prev} onBack={goBack} onQuit={onQuit} onRestart={onRestart} onLesson={onLesson} />}
      {desk.help && <Help start={desk.help} onClose={() => set({ help: false })} />}
      {desk.book && <SaveBook st={st} onLoad={load} onClose={() => set({ book: false })} />}
      <TipLayer onClose={(el) => { if (el.getAttribute('data-tut')?.startsWith('res-')) set({ res: null }); }} />
      {st.tutorial && <Coach st={st} act={act} ui={teachView(desk, clock, ev?.id ?? null, farTo)} go={{ look: desk.look, halt: () => clock.setRun(false) }} hide={desk.lessons} onList={() => set({ lessons: true })} onLesson={onLesson} onQuit={onQuit} />}
      {desk.lessons && (st.tutorial
        ? <LessonList cur={st.tutorial.id} at={st.tutorial.i} onPick={onLesson} onResume={() => set({ lessons: false })} onClose={() => set({ lessons: false })} onQuit={onQuit} />
        : <LessonList cur={loadTeach()?.tutorial?.id} at={loadTeach()?.tutorial?.i} onPick={onLesson} onResume={() => onLesson()} onClose={() => set({ lessons: false })} />)}
    </div>
  );
}

/** 点了一条消息：去看它说的那件事 */
function follow(st: GameState, desk: DeskCtl, t: Toast) {
  const n = t.k === 'news' ? [...(st.news ?? [])].reverse().find((x) => x.h === t.text) : undefined;
  if (t.k === 'season') desk.jump({ to: 'report' });
  else if (t.k === 'tech' || t.k === 'mission') desk.jump({ to: 'sheet', id: t.k });
  else if (t.rep) desk.jump({ to: 'fight', b: t.rep });
  else if (n) desk.jump({ to: 'paper', n });
  else if (t.at) desk.jump({ to: 'city', id: t.at });
}

/** 教程眼里的界面：此刻停在哪一页、开着哪扇窗 */
const teachView = (d: DeskCtl, c: Clock, ev: string | null, far: string | null): TeachUI => ({
  sel: d.sel, sheet: d.sheet, res: d.res, who: d.who, wed: d.wed, menu: d.menu, help: !!d.help, book: d.book, report: d.report,
  counsel: d.counsel !== null, paper: !!d.paper, war: !!d.war, scroll: !!d.scroll, declare: d.declare, parley: d.parley, ev, fold: !!ev && d.fold === ev,
  mode: d.mode, modeOpen: d.modeOpen, outline: d.outline, far, run: c.run, v: c.v, skip: c.skip,
});

/** 键盘：空格走停，1–4 换速度，N 跑到下一件事，Q 到 P 换图式 */
function useKeys(clock: Clock, off: boolean, onLetter: (k: string) => void) {
  const now = useRef({ clock, off, onLetter });
  now.current = { clock, off, onLetter };
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const { clock: c, off, onLetter } = now.current;
      if (off || e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement)?.tagName === 'INPUT') return;
      if (e.code === 'Space') { e.preventDefault(); c.setRun(!c.run); }
      else if (e.key >= '1' && e.key <= '4') c.setV(Number(e.key) - 1);
      else if (e.key === 'n' || e.key === 'N') c.setSkip();
      else if (e.code.startsWith('Key') && !e.repeat) onLetter(e.code.slice(3));
    };
    // 鼠标、手指点过的按钮不留焦点，免得随后按空格又点它一次；用 Tab 键选中的照旧
    const loose = (e: MouseEvent) => { if (e.detail && document.activeElement instanceof HTMLButtonElement) document.activeElement.blur(); };
    window.addEventListener('keydown', on);
    window.addEventListener('click', loose);
    return () => { window.removeEventListener('keydown', on); window.removeEventListener('click', loose); };
  }, []);
}
