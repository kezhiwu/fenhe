// 顶栏的日期、右下角的时间控制、上方的一条条消息。
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Note } from '../../engine/core/beat';
import type { GameState } from '../../engine/core/types';
import { yearOf } from '../../engine/core/util';
import { addStep, wake } from '../kit/frame';
import { I } from '../kit/icons';
import { tip } from '../kit/tip';
import { type Clock, monthDay, type Toast } from '../state/clock';
import { LIVE } from '../state/live';

const SPEED_NAME = ['缓', '常', '疾', '飞'];
const SPEED_HINT = ['一年约六分钟', '一年约两分钟', '一年约三十六秒', '一年约十二秒'];

/** 顶栏日期：每帧自己改字，不惊动别处。ce：年号之外再注公元（没有年号时上一行已是公元，不重复） */
export function DateText({ st, ce }: { st: GameState; ce: boolean }) {
  const el = useRef<HTMLSpanElement>(null);
  const bar = useRef<HTMLElement>(null);
  useEffect(() => {
    let was = -1, wide = '';
    return addStep(() => {
      const s = LIVE.st;
      if (!s || !el.current) return false;
      const k = s.turn * 100 + s.day;
      if (k !== was) { was = k; el.current.textContent = monthDay(s.turn, s.day); }
      const w = `scaleX(${((s.day + (LIVE.run ? LIVE.part : 0)) / 90).toFixed(3)})`;
      if (bar.current && w !== wide) bar.current.style.transform = wide = w;
      return false;
    });
  }, []);
  useEffect(wake);
  return <span class="date-sub rt"><b ref={el}>{monthDay(st.turn, st.day)}</b>{ce ? ` · 公元 ${yearOf(st.turn)}` : ''}<i class="date-bar"><i ref={bar} /></i></span>;
}

/** 右下角的钟：走 / 停、四档速度、跑到下一件事 */
/** slim：大纲和侧栏都开着，中间只剩一窄条：少一个按钮 */
export function ClockBar({ c, wait, onWait, right, over, slim }: { c: Clock; wait: string | null; onWait?: () => void; right: number; over: boolean; slim: boolean }) {
  return (
    <div class={'clock' + (c.run ? ' run' : '') + (slim ? ' slim' : '')} style={{ right: `${right}px` }}>
      <div class="ck-row">
        {SPEED_NAME.map((n, i) => (
          <button key={n} class={'ck-v' + (c.v === i && !c.skip ? ' on' : '')} disabled={over} onClick={() => c.setV(i)} {...tip({ h: `${n}速`, b: `${SPEED_HINT[i]}。键盘按 ${i + 1}。` })}>{n}</button>
        ))}
        <button class={'ck-v ck-skip' + (c.skip ? ' on' : '')} disabled={over || !!wait} onClick={() => c.setSkip()} {...tip({ h: '推进至下一事件', b: '快速推进，军队抵达、城池攻克、敌军来犯或换季时停止。快捷键 N。' })}>推进至下一事件</button>
      </div>
      <button class={'ck-go' + (wait ? ' wait' : '')} data-sfx="turn" disabled={over || (!!wait && !onWait)} onClick={() => (wait ? onWait?.() : c.setRun(!c.run))} {...tip(wait ? { h: '待决事件', b: '有事件待处理，处理后时间方可推进。点击打开。' } : { h: c.run ? '暂停' : '继续推进', b: '暂停时仍可查看与下令。快捷键：空格。' })}>
        <i class={'ck-i ' + (c.run ? 'ii' : 'tri')} />
        <span><b>{over ? '已结束' : wait ? '待决事件' : c.run ? '暂停' : '推进'}</b><small>{over ? '' : wait ?? (c.skip ? '推进至下一事件' : c.run ? `${SPEED_NAME[c.v]}速` : '已暂停，可下令')}</small></span>
      </button>
    </div>
  );
}

const ICON: Record<Note['k'], string> = { home: 'person', siege: 'swords', lost: 'flag', won: 'flag', arrive: 'arrow', halt: 'hold', foe: 'war', meet: 'swords', season: 'report', fight: 'swords', built: 'prod', tier: 'star', tech: 'sci', news: 'report', mission: 'mission' };
/** 上方的一条条消息：点了去看那地方；要紧的一直留着，寻常的几秒就收（stay：教程里讲到通知的两课留久些；up：右侧面板开着，时间控制左移，消息改排在它上方） */
export function Toasts({ c, hide, stay, up, onGo }: { c: Clock; hide: boolean; stay?: boolean; up?: boolean; onGo: (t: Toast) => void }) {
  const [, tick] = useState(0);
  // 小窗开着时先不露面，合上以后从头计时
  useEffect(() => { if (!hide) for (const x of c.toasts) x.at0 = Date.now(); }, [hide]);
  useEffect(() => { if (!c.toasts.length || hide) return; const t = setInterval(() => { tick((n) => n + 1); for (const x of c.toasts) if (Date.now() - x.at0 > (x.stop === 2 || stay ? 60000 : c.run ? 5000 : 9000)) c.drop(x.id); }, 500); return () => clearInterval(t); }, [c.toasts, c.run, stay]);
  if (!c.toasts.length || hide) return null;
  return (
    <div class={'toasts' + (up ? ' up' : '')}>
      {c.toasts.map((t) => (
        <button key={t.id} class={'toast s' + t.stop + (t.k === 'won' ? ' good' : '')} onClick={() => { c.drop(t.id); onGo(t); }}>
          <I n={ICON[t.k]} s={12} /><span>{t.text}</span>
        </button>
      ))}
    </div>
  );
}
