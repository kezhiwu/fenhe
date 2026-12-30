// 局内菜单：存档、教程、回到上季、典籍、离开，和各样设置。
import { scenarioById } from '../../data/scenarios';
import { dropMods, stale } from '../../engine/core/memo';
import type { GameState } from '../../engine/core/types';
import { dateOf, facName } from '../../engine/core/util';
import type { LessonId } from '../../engine/game/teach';
import { InkScene } from '../kit/Ink';
import { SoundCtl } from '../sound/Sound';
import { LevelCtl, PlayCtl } from '../state/Prefs';
import { ActFn } from '../state/live';
import type { SaveMeta } from '../state/saves';
import { LangCtl } from './LangCtl';
import { saveLabel } from './SaveBook';
import { TitleMark } from './Title';
import type { DeskCtl } from './desk';
import { useState } from 'preact/hooks';

/** 菜单里的一行 */
function Item({ t, sub, on, cls = '', k, sfx }: { t: string; sub?: string; on: () => void; cls?: string; k?: string; sfx?: string }) {
  return <button class={'ts-mi' + cls} data-menu={k} data-sfx={sfx} onClick={on}><span>{t}</span>{sub && <em>{sub}</em>}</button>;
}

export function Pause({ st, desk, act, prev, onBack, onQuit, onRestart, onLesson }: { st: GameState; desk: DeskCtl; act: ActFn; prev: SaveMeta | null; onBack: () => void; onQuit: () => void; onRestart: () => void; onLesson: (id: LessonId) => void }) {
  const [sure, setSure] = useState(false); // 点了“放弃本局”，再问一次
  const d = dateOf(st.turn, st.flags.emperor === 'gone'), T = st.tutorial, { set } = desk;
  return (
    <div class="pause">
      <InkScene dim />
      <TitleMark />
      <div class="pause-info">{scenarioById(st.scenario).name} · {facName(st, st.player)} · {d.era}{d.season} · 第 {st.turn - st.t0 + 1} 季</div>
      <nav class={'ts-menu pause-menu' + (T ? '' : ' tight')}>
        <Item t="返回游戏" cls=" on" sfx="choose" on={() => set({ menu: false })} />
        {T && <Item t="课目表" sub="选择其他课目" on={() => set({ menu: false, lessons: true })} />}
        {T && <Item t="重做本课" on={() => onLesson(T.id as LessonId)} />}
        {!T && <Item t="存档" sub="手动存档与读档" on={() => set({ book: true })} />}
        {!T && <Item t="新手教程" sub="当前战役已存档" k="lessons" on={() => set({ menu: false, lessons: true })} />}
        {prev && <Item t="回到上季" sub={`${saveLabel(prev).h}初`} on={onBack} />}
        <Item t="典籍" on={() => set({ menu: false, help: 'season' })} />
        <Item t={T ? '退出教程' : '回主菜单'} sub={T ? '进度已保留' : '已自动存档'} on={onQuit} />
        {!T && (sure ? <Item t="确定放弃？" sub="结束当前战役，存档簿中的存档保留" cls=" sure" on={onRestart} /> : <Item t="放弃本局" on={() => setSure(true)} />)}
      </nav>
      <div class="pause-snd"><LangCtl /><LevelCtl cls="cfg-row lv-row" level={st.level ?? 'mid'} onPick={(v) => act((s) => { s.level = v === 'mid' ? undefined : v; for (const F of Object.values(s.facs)) dropMods(F); stale(s); })} /><SoundCtl /><PlayCtl /></div>
    </div>
  );
}
