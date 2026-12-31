// 下方整页的外框：页签、头一回打开时的说明，里面装哪一页。
import type { GameState } from '../../engine/core/types';
import { CODEX } from '../kit/codex';
import { useEsc } from '../kit/esc';
import { I } from '../kit/icons';
import { Rich, tip } from '../kit/tip';
import { markGuide, seenGuides } from '../state/Prefs';
import { ActFn } from '../state/live';
import { Chars } from './Chars';
import { CourtSheet } from './Court';
import { Decide } from './Decide';
import { Diplo } from './Diplo';
import { HomeSheet } from './Home';
import { IdeaSheet } from './Idea';
import { MusterSheet } from './Muster';
import { Realm } from './Realm';
import { Scheme } from './Scheme';
import { TechSheet } from './Tech';
import { TradeSheet } from './Trade';
import { WorksSheet } from './Works';
import { groupOf, GUIDE, SHEET_MAP, SheetId, SHEETS } from './list';
import { MODES } from '../map/modes';
import type { MapMode } from '../map/parts';
import { useState } from 'preact/hooks';

/** 头一回打开时的说明。手机上只露最末一句，点「详情」再展开（css/phone.css） */
function Guide({ id, onHelp, onDone }: { id: SheetId; onHelp: (g: string) => void; onDone: () => void }) {
  const gd = GUIDE[id];
  const [more, setMore] = useState(false);
  return (
    <div class={'guide' + (more ? ' more' : '')}>
      <div class="guide-l"><span class="guide-tag">初见</span></div>
      <div class="guide-r">
        {gd.g.map((g) => CODEX[g] && <p key={g}><b>{CODEX[g].t}</b><Rich text={CODEX[g].b} onGo={onHelp} /></p>)}
        <p class="guide-do"><I n="arrow" s={11} />{gd.todo}</p>
      </div>
      <div class="guide-acts">
        <button class="mini on" onClick={onDone}>确认</button>
        <button class="mini ghost guide-more" onClick={() => setMore(!more)}>{more ? '收起' : '详情'}</button>
        <button class="mini ghost" onClick={() => onHelp(gd.g[0])}>典籍</button>
      </div>
    </div>
  );
}

export function Sheet({ id, st, act, onClose, onCounty, onFac, onSheet, onChar, onArmy, onHelp, onMatch, onMap }: { onMatch: (id: string) => void; onMap: (m: MapMode) => void; id: SheetId; st: GameState; act: ActFn; onClose: () => void; onCounty: (id: string) => void; onFac: (f: string) => void; onSheet: (s: SheetId) => void; onChar: (id: string) => void; onArmy: (id: string) => void; onHelp: (g: string) => void }) {
  const [, bump] = useState(0);
  const fresh = !st.tutorial && !seenGuides().has(id), m = SHEET_MAP[id];
  useEsc(onClose);
  return (
    <div class="sheet-back" onClick={onClose}>
      <div class="sheet" onClick={(e) => e.stopPropagation()}>
        <div class="sheet-tabs">
          <span class="sheet-grp">{groupOf(id).ch}</span>
          {groupOf(id).tabs.map((sid) => { const s = SHEETS.find((x) => x.id === sid)!; return <button key={s.id} data-tut={'sheet-' + s.id} class={s.id === id ? 'on' : ''} onClick={() => onSheet(s.id)} {...tip(s.g)}>{s.name}</button>; })}
          <span class="sheet-sub" />
          {m && <button class="to-map" onClick={() => onMap(m)} {...tip({ h: `地图：${MODES[m].name}`, b: MODES[m].say })}><I n={MODES[m].icon} s={13} />{`地图：${MODES[m].name}`}</button>}
          <button class="x" onClick={onClose} aria-label="关闭"><I n="close" /></button>
        </div>
        <div class="sheet-body" key={id}>
          {fresh && <Guide id={id} onHelp={onHelp} onDone={() => { markGuide(id); bump((n) => n + 1); }} />}
          {id === 'realm' && <Realm st={st} act={act} onCounty={onCounty} />}
          {id === 'trade' && <TradeSheet st={st} act={act} onCounty={onCounty} />}
          {id === 'court' && <CourtSheet st={st} act={act} onChar={onChar} />}
          {id === 'chars' && <Chars st={st} act={act} onChar={onChar} />}
          {id === 'home' && <HomeSheet st={st} act={act} onChar={onChar} onMatch={onMatch} />}
          {id === 'army' && <MusterSheet st={st} act={act} onArmy={onArmy} />}
          {id === 'tech' && <TechSheet st={st} act={act} />}
          {id === 'idea' && <IdeaSheet st={st} act={act} />}
          {id === 'diplo' && <Diplo st={st} act={act} onFac={onFac} />}
          {id === 'scheme' && <Scheme st={st} act={act} onFac={onFac} />}
          {id === 'works' && <WorksSheet st={st} act={act} />}
          {id === 'decide' && <Decide st={st} act={act} onFac={onFac} onCounty={onCounty} onChar={onChar} />}
        </div>
      </div>
    </div>
  );
}
