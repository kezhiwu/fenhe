// 右上角：换一种图式看天下，分四组；底下正中：这一种图式各色是什么意思。各图式画什么、写什么，在 map/modes.ts。
import type { GameState } from '../../engine/core/types';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { EN } from '../../i18n/lang';
import { Seal } from '../kit/common';
import { I } from '../kit/icons';
import { STAGE } from '../kit/stage';
import { tip } from '../kit/tip';
import { GROUPS, type Key, MODE_IDS, MODES } from '../map/modes';
import type { MapMode } from '../map/parts';
import type { Survey } from '../map/survey';
import type { DeskCtl } from './desk';

/** 快捷键：按一下换成那一种，再按一下回到势力图 */
export const HOT = new Map(MODE_IDS.flatMap((m): [string, MapMode][] => (MODES[m].hot ? [[MODES[m].hot, m]] : [])));

/** 分四栏的菜单。右边开着侧栏时地方窄，往右让一让，左边不出画面 */
function Chooser({ desk, right }: { desk: DeskCtl; right: number }) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { const el = box.current; if (el) el.style.right = `${Math.min(0, STAGE.w - right - el.offsetWidth - 4)}px`; });
  return (
    <div class="mode-box" ref={box}>
      {GROUPS.map(([g, name]) => (
        <div key={g} class="mode-col">
          <h5>{name}</h5>
          {MODE_IDS.filter((m) => MODES[m].g === g).map((m) => (
            <button key={m} data-mode={m} class={m === desk.mode ? 'on' : ''} onClick={() => desk.view(m)} data-tip-at=".mode-box" {...tip({ h: MODES[m].name, b: MODES[m].say })}><I n={MODES[m].icon} s={14} /><span>{MODES[m].name}</span>{MODES[m].hot && <kbd>{MODES[m].hot}</kbd>}</button>
          ))}
        </div>
      ))}
    </div>
  );
}

/** 图例的色块：底色，或底色上加斜纹 */
const swatch = (k: Key) => ({ background: k.bar ? `repeating-linear-gradient(135deg, ${k.bar} 0 2px, ${k.c ?? '#EFE6D0'} 2px 4.5px)` : k.c });
/** 图例夹在左下四组和右下的钟之间。电脑上指着一格，图上只留这一格 */
function Legend({ st, S, desk, left, right }: { st: GameState; S: Survey; desk: DeskCtl; left: number; right: number }) {
  const only = (i: number | null) => (e: PointerEvent) => { if (e.pointerType === 'mouse') desk.set({ only: i }); };
  return (
    <div class="legend" style={{ left: `${left}px`, right: `${right}px` }}>
      <div onPointerLeave={only(null)}>
        {S.look.title && <b>{MODES[S.mode].view && <Seal st={st} f={S.eye} s={13} />}{S.look.title}</b>}
        {S.shown.map((i) => { const k = S.look.keys[i]; return <span key={k.t} class={desk.only === i ? 'on' : ''} onPointerEnter={only(k.idle ? null : i)}><i style={swatch(k)} />{k.t}</span>; })}
      </div>
    </div>
  );
}

export function MapModes({ st, desk, S, left, right, quiet }: { st: GameState; desk: DeskCtl; S: Survey; left: number; right: number; quiet: boolean }) {
  const { modeOpen: open, set } = desk, now = MODES[desk.mode], room = STAGE.w - left - right - 210;
  return <>
    <div class={'modes2' + (open ? ' open' : '')} style={{ right: `${right + 8}px` }}>
      <button class="mode-cur" onClick={() => set({ modeOpen: !open })} {...tip({ h: now.name, b: now.say, g: 'modes' })}><I n={now.icon} s={14} /><span>{now.name}</span><i class="caret" /></button>
      {open && <Chooser desk={desk} right={right + 8} />}
    </div>
    {!quiet && S.shown.length > 0 && room > 110 && <Legend st={st} S={S} desk={desk} left={left + 62} right={right + (EN ? 168 : 150)} />}
  </>;
}
