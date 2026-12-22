// 新手教程：184 年扮演刘备，一步一步点。进度存在 st.tutorial（1 起算），走完或跳过就清掉。
import { useEffect, useRef, useState } from 'preact/hooks';
import type { GameState } from '../engine/types';
import { armiesOf, countiesOf, county } from '../engine/util';
import type { Sel } from './MapView';
import type { SheetId } from './Sheets';
import type { ActFn } from './Panels';

export interface CoachUI { sel: Sel; sheet: SheetId | null; who: string | null; res: string | null; report: boolean; ev: boolean }
interface Step {
  t: string;
  b: string;
  at?: string | ((st: GameState) => string | null);
  done?: (st: GameState, ui: CoachUI) => boolean;
  next?: string;
  skip?: boolean; // 允许跳过这一步
  pos?: 'tl' | 'l' | 'br';
}

const STEPS: Step[] = [
  { t: '桃园结义', b: '你是刘备，涿郡人，中山靖王之后。黄巾起事，你与关羽、张飞新结桃园之义，率乡勇数百投校尉邹靖。此番十余步：看家底、识人物、调兵攻城、开垦土地。随时可点“跳过教程”。', next: '开始' },
  { t: '家底', b: '顶栏是你的家底：粮、钱、兵源、名望，小字是每季增减。点一下粮，看收支明细。往后任何字、数、图标，长按（电脑上悬停）都会弹出说明。', at: '[data-tut="res-grain"]', done: (_, u) => u.res === 'grain' },
  { t: '朝廷拨粮', b: '你尚无地盘，兵马靠朝廷拨粮、军饷供养。立功得了郡县，便能自收赋税。点空白处收起明细。', done: (_, u) => !u.res, pos: 'l' },
  { t: '人物', b: '点左下的「人」，看看帐下诸人。', at: '[data-tut="grp-ren"]', done: (_, u) => u.sheet === 'chars' },
  { t: '关羽', b: '点关羽，打开人物卡。', at: '[data-tut="char-guanyu"]', done: (_, u) => u.who === 'guanyu', pos: 'br' },
  { t: '能力怎么定的', b: '统、武、谋、政四项，满分 20：《三国志》有传的上限 20，只散见史籍的 18，演义虚构的 17；要到 19、20，还得是《演义》名角。关羽武 20，靠的正是正史有传、演义五星。关掉人物卡与名册继续。', at: '[data-tut="prov"]', done: (_, u) => !u.who && !u.sheet, pos: 'br' },
  { t: '选中军团', b: '地图上涿郡的军旗是你的军团，关羽统兵。点它选中。', at: '[data-tut="my-army"]', done: (st, u) => u.sel?.kind === 'army' && st.armies.find((a) => a.id === u.sel!.id)?.fac === st.player },
  { t: '进攻广阳', b: '东边广阳为黄巾程远志所据。选中军团后，可去之处标绿，可攻之处标红；右侧写着“我军占优”才有把握。点广阳下令进攻。', at: 'path.cell[data-id="guangyang"]', done: (st) => armiesOf(st, st.player).some((a) => a.order.k === 'attack') },
  { t: '下一季', b: '军令已下。点右下角“下一季”：各家同时行动，季末结算战事。', at: '.end', done: (st) => st.turn > st.t0 },
  { t: '战报', b: '战报列出双方兵力、战力、折损。攻方占优时累积围城，满了即攻下；城墙护着守军，一季未必拿得下。看完点“知道了”。', done: (st, u) => !u.report && st.turn > st.t0, pos: 'br' },
  { t: '拿下第一块地', b: '继续进攻，直到夺下第一块地盘（士气太低就歇一季）。朝廷的邹靖也在涿郡，会一同进兵。久攻不下，可先跳过这一步。', done: (st) => countiesOf(st, st.player).length > 0, skip: true },
  { t: '你的地盘', b: '点你打下的地方，打开郡县面板。', at: (st) => { const c = countiesOf(st, st.player)[0]; return c ? `path.cell[data-id="${c.id}"]` : null; }, done: (st, u) => u.sel?.kind === 'county' && county(st, u.sel.id).owner === st.player, skip: true },
  { t: '开垦土地', b: '每处有一座城、六块地。面板下方是营建：开垦农田牧场、修城墙军营。点一项排进去，用本地的工逐季修成，也可花钱赶工。', at: '.side .opts', done: (st) => countiesOf(st, st.player).some((c) => c.queue.length > 0), skip: true },
  { t: '无主之城', b: '天下有许多城没有主人，塞外也有自成一部的胡人。与你相接的，点开面板可以“遣使招抚”，花些名望和钱，季末见分晓；也可以直接发兵。名望越高、州里越念你的好，胜算越大。', next: '明白' },
  { t: '天下大势', b: '此后按史实展开：今秋张角病死，冬有凉州之乱，明春朝廷论功行赏。这是朝廷唯一一次大封赏，按你的战功给一到四处地方，去哪里由你挑。往后没有人白送你城池，事件只给机会：内应、名目、援兵、来投的人。', next: '明白' },
  { t: '没有城怎么办', b: '丢了城，或本来就没有城，也不算完。可以到别家的面板里“投奔”，借一座边城屯兵，替他办差；攒够了名望和兵马，再决定辞行、自立，还是反客为主。到 190 年春董卓乱政、关东起兵，天下分裂，你便要自立门户。', next: '明白' },
  { t: '教程结束', b: '左下「政」「军」「人」「略」四块收着各页；左上的提醒图标告诉你何处要处理；不懂的地方长按看说明，菜单里有典籍。祝你成就大业！', next: '开始游戏' },
];

export function Coach({ st, act, ui }: { st: GameState; act: ActFn; ui: CoachUI }) {
  const i = (st.tutorial ?? 1) - 1;
  const step = STEPS[i];
  const [mini, setMini] = useState(false);
  const [ring, setRing] = useState<{ l: number; t: number; w: number; h: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const advance = (n = i + 2) => act((s) => { s.tutorial = n > STEPS.length ? undefined : n; });
  // 达成条件就自动下一步
  useEffect(() => {
    if (step?.done && !ui.ev && step.done(st, ui)) advance();
  });
  // 高亮目标：每 300ms 重新量一次（地图会拖动）
  const sel = step ? (typeof step.at === 'function' ? step.at(st) : step.at) : null;
  useEffect(() => {
    if (!sel || ui.ev) { setRing(null); return; }
    const measure = () => {
      const stage = box.current?.closest('.stage') as HTMLElement | null;
      const el = stage?.querySelector(sel) as Element | null;
      if (!stage || !el) { setRing(null); return; }
      const s = stage.getBoundingClientRect();
      const k = s.width / 844;
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) { setRing(null); return; }
      setRing({ l: (r.left - s.left) / k - 4, t: (r.top - s.top) / k - 4, w: r.width / k + 8, h: r.height / k + 8 });
    };
    measure();
    const h = setInterval(measure, 300);
    return () => clearInterval(h);
  }, [sel, ui.ev, ui.sheet, ui.who, ui.sel]);
  if (!step) return null;
  if (ui.ev) return <div ref={box} class="coach mini" style={{ left: '8px', top: 'auto', bottom: '60px' }}>教程：先定夺眼前的事件</div>;
  const pos = step.pos === 'br' ? { left: 'auto', right: '8px', top: 'auto', bottom: '56px' } : step.pos === 'l' ? { left: '8px', width: '228px' } : {};
  if (mini) return <div ref={box} class="coach mini" style={pos} onClick={() => setMini(false)}>教程 {i + 1}/{STEPS.length}：{step.t}（点开）</div>;
  return (
    <>
      {ring && <div class="tut-ring" style={{ left: `${ring.l}px`, top: `${ring.t}px`, width: `${ring.w}px`, height: `${ring.h}px` }} />}
      <div ref={box} class="coach" style={pos}>
        <div class="coach-h">{step.t}<span class="k">{i + 1}/{STEPS.length}</span></div>
        <div class="coach-b">{step.b}</div>
        <div class="coach-a">
          <button class="btn ghost" onClick={() => act((s) => { s.tutorial = undefined; })}>跳过教程</button>
          <button class="btn ghost" onClick={() => setMini(true)}>收起</button>
          {step.skip && <button class="btn ghost" onClick={() => advance()}>跳过这步</button>}
          {step.next && <button class="btn" onClick={() => advance()}>{step.next}</button>}
        </div>
      </div>
    </>
  );
}
