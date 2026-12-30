// 课目表：标题画面和教程当中都能打开。学过的打勾，可以从任一课开始
import { hz } from '../../engine/core/units';
import type { LessonId } from '../../engine/game/teach';
import { I } from '../kit/icons';
import { LESSONS } from './lessons';
import { lessonsDone } from './progress';

export function LessonList({ cur, at, onPick, onResume, onClose, onQuit }: { cur?: string; at?: number; onPick: (id: LessonId) => void; onResume?: () => void; onClose: () => void; onQuit?: () => void }) {
  const done = lessonsDone(), next = LESSONS.find((x) => !done.has(x.id));
  const Row = (basic: boolean) => LESSONS.filter((x) => !!x.basic === basic).map((x) => {
    const no = LESSONS.indexOf(x) + 1, on = cur === x.id;
    return (
      <button key={x.id} class={'les' + (on ? ' on' : '') + (done.has(x.id) ? ' done' : '') + (!cur && next === x ? ' next' : '')} data-lesson={x.id} data-sfx="choose" onClick={() => (on && onResume ? onResume() : onPick(x.id))}>
        <span class="les-pic" style={{ backgroundPosition: `${((no - 1) % 4) * 33.333}% ${Math.floor((no - 1) / 4) * 33.333}%` }} />
        <i>{hz(no)}</i>
        <b>{x.name}</b>
        <small>{on ? `进行中，第 ${Math.max(1, (at ?? 0) + 1)} 步` : done.has(x.id) ? '已完成' : `约${hz(x.min)}分钟`}</small>
        {done.has(x.id) && <em aria-label="已完成">✓</em>}
      </button>
    );
  });
  return (
    <div class="lessons">
      <header>
        <img src="ui/guide.webp" alt="" draggable={false} />
        <div><h2>新手教程</h2><p>共{hz(LESSONS.length)}课，可依次学习，亦可单独选择。各课均从预设局面开始，不影响正式存档。</p></div>
        <span class="les-n">已完成 {LESSONS.filter((x) => done.has(x.id)).length}/{LESSONS.length}</span>
        {onQuit && <button class="mini ghost" onClick={onQuit}>退出教程</button>}
        <button class="x" onClick={onClose} aria-label="关闭"><I n="close" /></button>
      </header>
      <div class="les-body">
        <h4>基础课目</h4><div class="les-row">{Row(true)}</div>
        <h4>进阶课目</h4><div class="les-row">{Row(false)}</div>
      </div>
    </div>
  );
}
