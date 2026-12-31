// 季末总账：平日里零敲碎打的事由 clock.ts 每天走；到季末这一天，把一季的账目、邦交、人事了结，翻到下一季。
import { stale } from '../core/memo';
import { type Oops, type Step, walk, type Work } from '../core/steps';
import type { BattleReport, GameState } from '../core/types';
import { annalTick } from '../world/annals';
import { officeTick } from '../world/office';
import { waryTick } from '../world/wary';
import { applyEconomy, joinReports } from '../econ/econ';
import { tradeTick } from '../econ/trade';
import { courtTick } from '../people/court';
import { estateWork } from '../people/estates';
import { homeWork } from '../people/home';
import { emperorTick } from '../people/life';
import { campLife } from '../people/people_home';
import { tidy } from '../people/tidy';
import { fadeTies } from '../people/ties';
import { charsWork, diploTick } from '../realm/diplo';
import { foreignTick } from '../realm/foreign';
import { guestTick } from '../realm/guest';
import { vassalTick } from '../realm/liege';
import { hostageTick } from '../realm/peace';
import { rivalTick } from '../realm/rival';
import { settleTick } from '../realm/settle';
import { spyTick } from '../realm/spy';
import { strainTick } from '../realm/strain';
import { tribeWork } from '../realm/tribe';
import { corpsTick } from '../war/corps';
import { resolveWuchao } from '../tales/events';
import { counselWork } from '../ai/counsel';
import { checkOver } from './over';

interface Closing { st: GameState; battles: BattleReport[]; aiAll: boolean; facs: NonNullable<GameState['report']>['facs']; turn: number }
/** 季末要办的事，按先后。life：生事的几样（戒心、细作、宿敌、民变、越狱、龃龉、犯边、添丁），教学局里只算账、不生事 */
const CLOSING: (Step<Closing> & { life?: true })[] = [
  { name: 'wuchao', run: ({ st }) => { resolveWuchao(st); stale(st); } },
  { name: 'money', *run({ st, facs }) {
    for (const f of Object.keys(st.facs)) if (st.facs[f].alive) { yield 'money'; facs[f] = joinReports(st.books?.[f], applyEconomy(st, f, 1 / 3)); }
    stale(st);
  } },
  { name: 'diplo', run: ({ st }) => diploTick(st) },
  { name: 'trade', run: ({ st }) => tradeTick(st) },
  { name: 'wary', life: true, run: ({ st }) => { waryTick(st); hostageTick(st); } },
  { name: 'spies', life: true, run: ({ st }) => spyTick(st) },
  { name: 'rivals', life: true, run: ({ st, battles }) => rivalTick(st, battles) },
  { name: 'settle', life: true, run: ({ st, aiAll }) => settleTick(st, aiAll) },
  { name: 'strain', life: true, run: ({ st }) => strainTick(st) },
  { name: 'estates', run: ({ st }) => estateWork(st) },
  { name: 'chars', run: ({ st }) => charsWork(st) },
  { name: 'court', life: true, run: ({ st }) => courtTick(st) },
  { name: 'camp', life: true, run: ({ st, battles }) => campLife(st, battles) },
  { name: 'ties', run: ({ st }) => { if (st.turn % 4 === 0) fadeTies(st); } },
  { name: 'vassals', life: true, run: ({ st }) => vassalTick(st) },
  { name: 'guests', life: true, run: ({ st, aiAll }) => guestTick(st, aiAll) },
  { name: 'tribes', life: true, run: ({ st, aiAll }) => tribeWork(st, aiAll) },
  { name: 'foreign', run: ({ st, aiAll }) => foreignTick(st, aiAll) },
  { name: 'emperor', life: true, run: ({ st }) => emperorTick(st) },
  // 从这里起是新的一季
  { name: 'turn', run: (t) => { t.turn = t.st.turn; t.st.turn += 1; stale(t.st); } },
  { name: 'office', run: ({ st }) => officeTick(st) },
  { name: 'corps', run: ({ st }) => corpsTick(st) },
  { name: 'homes', life: true, run: ({ st, aiAll }) => homeWork(st, aiAll) },
  { name: 'tidy', run: ({ st }) => { tidy(st); stale(st); } },
  { name: 'report', run: ({ st, battles, facs, turn }) => {
    st.report = { turn, battles, notes: st.log.filter((l) => l.turn === turn).map((l) => l.text), facs, built: st.built ?? [] };
    st.books = undefined; st.built = undefined; st.told = undefined; st.summed = undefined;
  } },
  { name: 'counsel', run: ({ st, aiAll }) => (aiAll ? undefined : counselWork(st)) },
  { name: 'annals', run: ({ st, battles }) => { annalTick(st, battles); } },
  { name: 'over', run: ({ st, aiAll }) => { checkOver(st, aiAll); } },
];
/** 季末总账：钱粮、外交、人事，然后翻到下一季。营建、生老病死、大势、任务、事件平日里各有日子（clock.ts），不在这里算 */
export const seasonWork = (st: GameState, battles: BattleReport[], aiAll: boolean, oops?: Oops): Work =>
  walk(st.tutorial ? CLOSING.filter((s) => !s.life) : CLOSING, { st, battles, aiAll, facs: {}, turn: st.turn }, oops);
