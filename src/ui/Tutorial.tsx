// 新手教程：184 年扮演刘备，一步一步点。进度存在 st.tutorial（1 起算），走完或跳过就清掉。
import { useEffect, useRef, useState } from 'preact/hooks';
import type { GameState } from '../engine/types';
import { absDay, armiesOf, countiesOf, county, DAYS } from '../engine/util';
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
  { t: '桃园结义', b: '刘备，涿郡人，自称中山靖王之后。黄巾起事，刘备与关羽、张飞结为兄弟，率乡勇数百投校尉邹靖。教程共十七步，依次介绍资源、人物、出兵与营建，可随时跳过。', next: '开始' },
  { t: '资源', b: '顶栏列出粮、钱、兵源、名望等资源，小字为每季增减。点击粮可查看收支明细。长按（电脑上为悬停）任何文字、数字或图标均可显示说明。', at: '[data-tut="res-grain"]', done: (_, u) => u.res === 'grain' },
  { t: '朝廷供给', b: '开局时没有领地，粮草与军饷由朝廷供给。取得郡县后可自行征收赋税。点击空白处关闭明细。', done: (_, u) => !u.res, pos: 'l' },
  { t: '人物', b: '点击左下角的「人」，查看麾下人物。', at: '[data-tut="grp-ren"]', done: (_, u) => u.sheet === 'chars' },
  { t: '关羽', b: '点击关羽，打开人物卡。', at: '[data-tut="char-guanyu"]', done: (_, u) => u.who === 'guanyu', pos: 'br' },
  { t: '能力依据', b: '统、武、谋、政四项满分 20。《三国志》有传者上限为 20，仅散见于史籍者为 18，《三国演义》虚构者为 17；19 以上须正史有传且在《演义》中地位突出。关闭人物卡与名册后继续。', at: '[data-tut="prov"]', done: (_, u) => !u.who && !u.sheet, pos: 'br' },
  { t: '选中军团', b: '涿郡的军旗为本方军团，由关羽统领。点击军旗将其选中。', at: '[data-tut="my-army"]', done: (st, u) => u.sel?.kind === 'army' && st.armies.find((a) => a.id === u.sel!.id)?.fac === st.player },
  { t: '进攻广阳', b: '东面的广阳由黄巾将领程远志占据。选中军团后，可移往之处标绿，可进攻之处标红，右侧显示双方战力，宜在“本军占优”时出兵。点击广阳下令进攻。', at: 'path.cell[data-id="guangyang"]', done: (st) => armiesOf(st, st.player).some((a) => a.order.k === 'attack') },
  { t: '推进时间', b: '点击右下角的“推进”，时间逐日流逝，可随时暂停。军团行军抵达后开始攻城。', at: '.ck-go', done: (st) => absDay(st) >= (st.t0 - 1) * DAYS + 5 },
  { t: '攻城与战报', b: '每十天攻城一次，攻方占优时累积围城进度，满 100% 即告攻克。战报列出双方兵力、战力与折损。城墙可减少守军损失，一季之内未必能够攻克。', done: (st, u) => !u.report && st.turn > st.t0, pos: 'br' },
  { t: '取得首处领地', b: '继续进攻，直至取得首处领地；士气过低时应休整。朝廷的邹靖部亦在涿郡，将一同进兵。久攻不下时可跳过此步。', done: (st) => countiesOf(st, st.player).length > 0, skip: true },
  { t: '领地', b: '点击已取得的领地，打开郡县面板。', at: (st) => { const c = countiesOf(st, st.player)[0]; return c ? `path.cell[data-id="${c.id}"]` : null; }, done: (st, u) => u.sel?.kind === 'county' && county(st, u.sel.id).owner === st.player, skip: true },
  { t: '营建', b: '每处领地有一座城与六块土地。面板下方可开垦农田、牧场，或修建城墙、军营。所选项目由本地之工逐步完成，亦可花钱赶工。', at: '.side .tcard', done: (st) => countiesOf(st, st.player).some((c) => c.queue.length > 0), skip: true },
  { t: '无主之城', b: '部分城池无主，塞外亦有自立的部族。与本方接壤者可“遣使招抚”，花费名望与钱，季末判定；亦可直接出兵。名望与州中民望越高，胜算越大。', next: '继续' },
  { t: '天下形势', b: '此后事件按史实展开：184 年秋张角病死，冬有凉州之乱，次年春朝廷论功行赏，按战功授予一至四处领地，地点可自行选择。此后不再有直接授予城池的事件，事件只提供内应、出兵名义、援兵与人物等机会。', next: '继续' },
  { t: '失去城池之后', b: '没有城池时仍可继续游戏。在其他势力的面板中选择“投奔”，可借边城屯兵并承担差事；名望与兵马充足后，可辞行、自立或反客为主。190 年春董卓专权、关东起兵，天下分裂，届时刘备自立一方。', next: '继续' },
  { t: '教程结束', b: '左下角「政」「军」「人」「略」四组收录各页面，左上角的提醒图标标示待处理事项；长按文字可查看说明，典籍收录全部词条。', next: '开始游戏' },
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
  if (ui.ev) return <div ref={box} class="coach mini" style={{ left: '8px', top: 'auto', bottom: '60px' }}>教程：请先处理当前事件</div>;
  const pos = step.pos === 'br' ? { left: 'auto', right: '8px', top: 'auto', bottom: '56px' } : step.pos === 'l' ? { left: '8px', width: '228px' } : {};
  if (mini) return <div ref={box} class="coach mini" style={pos} onClick={() => setMini(false)}>教程 {i + 1}/{STEPS.length}：{step.t}（点击展开）</div>;
  return (
    <>
      {ring && <div class="tut-ring" style={{ left: `${ring.l}px`, top: `${ring.t}px`, width: `${ring.w}px`, height: `${ring.h}px` }} />}
      <div ref={box} class="coach" style={pos}>
        <div class="coach-h">{step.t}<span class="k">{i + 1}/{STEPS.length}</span></div>
        <div class="coach-b">{step.b}</div>
        <div class="coach-a">
          <button class="btn ghost" onClick={() => act((s) => { s.tutorial = undefined; })}>跳过教程</button>
          <button class="btn ghost" onClick={() => setMini(true)}>收起</button>
          {step.skip && <button class="btn ghost" onClick={() => advance()}>跳过此步</button>}
          {step.next && <button class="btn" onClick={() => advance()}>{step.next}</button>}
        </div>
      </div>
    </>
  );
}
