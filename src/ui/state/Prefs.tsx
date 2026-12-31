// 玩法偏好：自动停下、战前军议、各页初次引导（存在本机 localStorage）
import { useState } from 'preact/hooks';
import { LEVEL, LEVELS } from '../../engine/core/level';
import type { Level } from '../../engine/core/types';

const SEEN_KEY = 'fenhe-seen';

// 日历制：郡治、关隘被围或失守时，钟要不要自己停下来
const HALT_KEY = 'fenhe-rt-halt';
export const haltOn = () => { try { return localStorage.getItem(HALT_KEY) !== '0'; } catch { return true; } };
const setHalt = (on: boolean) => { try { localStorage.setItem(HALT_KEY, on ? '1' : '0'); } catch { /* */ } };

// 战前军议：大仗开打前要不要问玩家打法
const COUNCIL_KEY = 'fenhe-council';
export const councilOn = () => { try { return localStorage.getItem(COUNCIL_KEY) !== '0'; } catch { return true; } };
export const setCouncil = (on: boolean) => { try { localStorage.setItem(COUNCIL_KEY, on ? '1' : '0'); } catch { /* */ } };

// 战况里的画面：一段一段演，还是只摆出结果
const PLAY_KEY = 'fenhe-battle';
export const playOn = () => { try { return localStorage.getItem(PLAY_KEY) !== '0'; } catch { return true; } };
const setPlay = (on: boolean) => { try { localStorage.setItem(PLAY_KEY, on ? '1' : '0'); } catch { /* */ } };

// 难度：上回选的哪一档，下回开局先摆着
const LEVEL_KEY = 'fenhe-level';
export const lastLevel = (): Level => { try { const v = localStorage.getItem(LEVEL_KEY) as Level; return LEVELS.includes(v) ? v : 'mid'; } catch { return 'mid'; } };
export const keepLevel = (v: Level) => { try { localStorage.setItem(LEVEL_KEY, v); } catch { /* */ } };
/** 难度三档的选择；下面一行说清这一档改了什么 */
export function LevelCtl(p: { level: Level; onPick: (v: Level) => void; cls: string }) {
  return (
    <div class={p.cls}><b>难度</b>
      <div class="seg">{LEVELS.map((v) => <button key={v} class={p.level === v ? 'on' : ''} data-level={v} data-sfx="choose" onClick={() => p.onPick(v)}>{LEVEL[v].name}</button>)}</div>
      <span class="lv-say">{LEVEL[p.level].say}</span>
    </div>
  );
}

export function seenGuides(): Set<string> {
  try { return new Set(JSON.parse(localStorage.getItem(SEEN_KEY) ?? '[]') as string[]); } catch { return new Set(); }
}
export function markGuide(id: string) {
  const s = seenGuides(); s.add(id);
  try { localStorage.setItem(SEEN_KEY, JSON.stringify([...s])); } catch { /* */ }
}
const resetGuides = () => { try { localStorage.removeItem(SEEN_KEY); } catch { /* */ } };

// 画面：默认避开刘海、灵动岛、圆角和底部横条（安全区）；选“铺满”就不让边，画面大一圈，边角可能被挡
const FILL_KEY = 'fenhe-fill';
const fillOn = () => { try { return localStorage.getItem(FILL_KEY) === '1'; } catch { return false; } };
/** 安全区四边留白（只有全面屏 iPhone、viewport-fit=cover 时不为 0） */
function rawInsets() {
  const d = document.createElement('div');
  d.style.cssText = 'position:fixed;left:0;top:0;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
  document.body.appendChild(d);
  const c = getComputedStyle(d);
  const r = { t: parseFloat(c.paddingTop) || 0, r: parseFloat(c.paddingRight) || 0, b: parseFloat(c.paddingBottom) || 0, l: parseFloat(c.paddingLeft) || 0 };
  d.remove();
  return r;
}
export const safeInsets = () => (fillOn() ? { t: 0, r: 0, b: 0, l: 0 } : rawInsets());

/** 设置里的几行：自动停下、军议、战斗画面、重看引导 */
export function PlayCtl() {
  const [on, setOn] = useState(haltOn);
  const [reset, setReset] = useState(false);
  const [jy, setJy] = useState(councilOn), [film, setFilm] = useState(playOn);
  return (
    <>
      <div class="cfg-row"><b>郡治、关隘被围</b>
        <div class="seg">
          <button class={on ? 'on' : ''} onClick={() => { setHalt(true); setOn(true); }}>暂停</button>
          <button class={!on ? 'on' : ''} onClick={() => { setHalt(false); setOn(false); }}>仅提示</button>
        </div>
        <button class="mini" disabled={reset} onClick={() => { resetGuides(); setReset(true); }}>{reset ? '已重置' : '重新显示各页引导'}</button>
      </div>
      <div class="cfg-row"><b>战前军议</b>
        <div class="seg">
          <button class={jy ? 'on' : ''} onClick={() => { setCouncil(true); setJy(true); }}>大战询问</button>
          <button class={!jy ? 'on' : ''} onClick={() => { setCouncil(false); setJy(false); }}>主将自决</button>
        </div>
      </div>
      <div class="cfg-row"><b>战斗画面</b>
        <div class="seg">
          <button class={film ? 'on' : ''} onClick={() => { setPlay(true); setFilm(true); }}>逐段演示</button>
          <button class={!film ? 'on' : ''} onClick={() => { setPlay(false); setFilm(false); }}>只看结果</button>
        </div>
      </div>
      <FillCtl />
    </>
  );
}

/** 设置里的“画面”一行：只在有刘海/灵动岛的屏幕上出现 */
function FillCtl() {
  const [fill, setFill] = useState(fillOn);
  const i = rawInsets();
  if (!(i.l || i.r || i.t || i.b)) return null;
  const pick = (v: boolean) => {
    try { localStorage.setItem(FILL_KEY, v ? '1' : '0'); } catch { /* */ }
    setFill(v); window.dispatchEvent(new Event('resize'));
  };
  return (
    <div class="cfg-row"><b>画面</b>
      <div class="seg">
        <button class={!fill ? 'on' : ''} onClick={() => pick(false)}>避开刘海</button>
        <button class={fill ? 'on' : ''} onClick={() => pick(true)}>铺满全屏</button>
      </div>
    </div>
  );
}
