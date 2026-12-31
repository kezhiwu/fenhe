// 棋局上的整页和小窗，以及右侧的那一栏。开关都在 desk.ts；这里只管哪个开着就画哪个，先后就是叠放的先后。
import type { GameEvent, GameState } from '../../engine/core/types';
import { county } from '../../engine/core/util';
import { goOn } from '../../engine/realm/closing';
import { councilCtx, type TacId } from '../../engine/war/tactics';
import { chooseEvent } from '../../engine/tales/events';
import { ActFn } from '../state/live';
import { ArmyPanel } from '../panel/Army';
import { CharCard } from '../panel/CharCard';
import { CountyPanel } from '../panel/County';
import { FacPanel } from '../panel/Fac';
import { JunPanel } from '../panel/Jun';
import { MatchWin } from '../sheet/Match';
import { Sheet } from '../sheet/Sheet';
import { TreePage } from '../tree/Page';
import { BattleScroll } from '../window/Battle';
import { CouncilModal } from '../window/Council';
import { CounselModal } from '../window/Counsel';
import { DeclareWin } from '../window/Declare';
import { Ending } from '../window/Ending';
import { NewsCard, PendingCard } from '../window/EventCard';
import { ParleyWin } from '../window/Parley';
import { Report } from '../window/Report';
import type { DeskCtl } from './desk';

/** 右侧栏：选中的城、郡、军团、势力 */
export function SidePanel({ st, desk, act }: { st: GameState; desk: DeskCtl; act: ActFn }) {
  const { sel, pick, city, fac, look, set } = desk;
  if (!sel) return null;
  const id = sel.id, close = () => pick(null), onArmy = (a: string) => pick({ kind: 'army', id: a }), who = (c: string) => set({ who: c });
  switch (sel.kind) {
    case 'county': return <CountyPanel key={id} st={st} id={id} act={act} onFac={fac} onArmy={onArmy} onCounty={city} onJun={() => pick({ kind: 'jun', id: county(st, id).jun })} onClose={close} onMuster={(at) => { act((s) => { s.facs[s.player].muster = at; }); desk.page('army'); }} onParley={(f) => set({ parley: f })} />;
    case 'jun': return <JunPanel key={id} st={st} id={id} act={act} onCounty={city} onFac={fac} onChar={who} onClose={close} />;
    case 'army': return <ArmyPanel st={st} id={id} act={act} onCounty={city} onArmy={onArmy} onClose={close} />;
    case 'fac': return <FacPanel key={id} st={st} f={id} act={act} onCounty={city} onLook={look} onChar={who} onDeclare={() => set({ declare: id })} onParley={() => set({ parley: id })} onClose={close} />;
  }
}

/** l、r：小窗居中时，左右两边各让开多宽 */
export function Windows({ st, desk, act, ev, l, r, onCouncil, onBack, onRestart }: { st: GameState; desk: DeskCtl; act: ActFn; ev: GameEvent | undefined; l: number; r: number; onCouncil: (t: TacId | 'off' | 'auto') => void; onBack?: () => void; onRestart: () => void }) {
  const { sheet, who, wed, paper, counsel, report, declare, parley, war, scroll, fold, gaze, set, page } = desk;
  const tut = !!st.tutorial && st.tutorial.i >= 0, L = tut ? 0 : l, R = tut ? 348 : r; // 教程里小窗靠左，右边留给步骤卡
  const char = (id: string) => set({ who: id });
  /** 从整页里点了地图上的东西：合上整页再去看 */
  const out = <T,>(go: (x: T) => void) => (x: T) => { page(null); go(x); };
  const fac = (f: string) => { desk.fac(f); const F = st.facs[f]; if (F?.alive && F.capital) desk.look(F.capital); };
  const fight = scroll?.list[scroll.i];
  return <>
    {sheet === 'mission' && <TreePage st={st} act={act} onClose={() => page(null)} />}
    {sheet && sheet !== 'mission' && <Sheet id={sheet} st={st} act={act} onClose={() => page(null)} onSheet={page} onChar={char} onMatch={(id) => set({ wed: id })} onHelp={(g) => set({ help: g })} onCounty={out(desk.city)} onFac={out(fac)} onArmy={out(desk.army)} onMap={desk.view} />}
    {who && <CharCard key={who} st={st} id={who} act={act} onClose={() => set({ who: null })} onChar={char} onMatch={(id) => set({ who: null, wed: id })} />}
    {wed && <MatchWin key={wed} st={st} id={wed} act={act} onClose={() => set({ wed: null })} onChar={(id) => set({ wed: null, who: id })} />}
    {ev && !report && fold !== ev.id && (!sheet || (sheet === 'mission' && ev.def === 'tree')) && <PendingCard st={st} l={sheet ? 0 : L} r={sheet ? 0 : R} high={!!sheet} onPick={(id, opt) => act((x) => chooseEvent(x, id, opt))} onFold={sheet ? undefined : () => set({ fold: ev.id })} />}
    {paper && !ev && <NewsCard st={st} n={paper} onClose={() => set({ paper: null })} />}
    {declare && <DeclareWin key={declare} st={st} f={declare} l={l} r={0} act={act} onClose={() => set({ declare: null })} />}
    {parley && <ParleyWin key={parley} st={st} f={parley} l={l} r={0} act={act} onClose={() => set({ parley: null })} />}
    {war && councilCtx(st, war.q[war.i]) && <CouncilModal key={war.i} st={st} k={war.q[war.i]} n={war.i + 1} of={war.q.length} l={l} r={r} onDone={onCouncil} />}
    {scroll && fight?.tac && <BattleScroll key={scroll.i} st={st} b={fight} n={scroll.i + 1} of={scroll.list.length} r={tut ? R : 0} top={report} onClose={() => set({ scroll: scroll.i + 1 < scroll.list.length ? { ...scroll, i: scroll.i + 1 } : null })} />}
    {report && !scroll && st.report && <Report st={st} onBattle={(i) => desk.jump({ to: 'fight', b: st.report!.battles[i] })} onClose={() => set({ report: false })} go={{ county: (id) => { set({ report: false }); desk.city(id); }, char, fac: (f) => { set({ report: false }); desk.fac(f); } }} onBack={onBack} onCounsel={(i) => set({ report: false, counsel: i })} />}
    {counsel !== null && !report && !ev && <CounselModal key={counsel} st={st} i={counsel} l={L} r={R} act={act} onClose={() => set({ counsel: null })} onNext={(i) => set({ counsel: i })} />}
    {st.over && !report && !ev && !gaze && <Ending st={st} onMenu={onRestart} onLook={() => set({ gaze: true })} onGo={st.over.kind === 'tree' ? () => { set({ gaze: false }); act(goOn); } : undefined} />}
    {st.over && gaze && <button class="gaze-back brush" onClick={() => set({ gaze: false })}>史评</button>}
  </>;
}
