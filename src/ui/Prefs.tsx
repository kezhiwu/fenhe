// 玩法偏好：入季前检查、各页初次引导（存在本机 localStorage）
import { useState } from 'preact/hooks';

const CHECK_KEY = 'fenhe-endcheck';
const SEEN_KEY = 'fenhe-seen';

export const endCheckOn = () => { try { return localStorage.getItem(CHECK_KEY) !== '0'; } catch { return true; } };
export const setEndCheck = (on: boolean) => { try { localStorage.setItem(CHECK_KEY, on ? '1' : '0'); } catch { /* */ } };

// 战前军议：大仗开打前要不要问玩家打法
const COUNCIL_KEY = 'fenhe-council';
export const councilOn = () => { try { return localStorage.getItem(COUNCIL_KEY) !== '0'; } catch { return true; } };
export const setCouncil = (on: boolean) => { try { localStorage.setItem(COUNCIL_KEY, on ? '1' : '0'); } catch { /* */ } };

export function seenGuides(): Set<string> {
  try { return new Set(JSON.parse(localStorage.getItem(SEEN_KEY) ?? '[]') as string[]); } catch { return new Set(); }
}
export function markGuide(id: string) {
  const s = seenGuides(); s.add(id);
  try { localStorage.setItem(SEEN_KEY, JSON.stringify([...s])); } catch { /* */ }
}
export const resetGuides = () => { try { localStorage.removeItem(SEEN_KEY); } catch { /* */ } };

// 画面：默认避开刘海、灵动岛、圆角和底部横条（安全区）；选“铺满”就不让边，画面大一圈，边角可能被挡
const FILL_KEY = 'fenhe-fill';
export const fillOn = () => { try { return localStorage.getItem(FILL_KEY) === '1'; } catch { return false; } };
/** 安全区四边留白（只有全面屏 iPhone、viewport-fit=cover 时不为 0） */
export function rawInsets() {
  const d = document.createElement('div');
  d.style.cssText = 'position:fixed;left:0;top:0;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
  document.body.appendChild(d);
  const c = getComputedStyle(d);
  const r = { t: parseFloat(c.paddingTop) || 0, r: parseFloat(c.paddingRight) || 0, b: parseFloat(c.paddingBottom) || 0, l: parseFloat(c.paddingLeft) || 0 };
  d.remove();
  return r;
}
export const safeInsets = () => (fillOn() ? { t: 0, r: 0, b: 0, l: 0 } : rawInsets());

/** 设置里的一行：入季前检查开关、重看引导 */
export function PlayCtl() {
  const [on, setOn] = useState(endCheckOn);
  const [reset, setReset] = useState(false);
  const [jy, setJy] = useState(councilOn);
  return (
    <>
      <div class="cfg-row"><b>入季前检查</b>
        <div class="seg">
          <button class={on ? 'on' : ''} onClick={() => { setEndCheck(true); setOn(true); }}>开</button>
          <button class={!on ? 'on' : ''} onClick={() => { setEndCheck(false); setOn(false); }}>关</button>
        </div>
        <button class="mini" disabled={reset} onClick={() => { resetGuides(); setReset(true); }}>{reset ? '已重置' : '重看各页引导'}</button>
      </div>
      <div class="cfg-row"><b>战前军议</b>
        <div class="seg">
          <button class={jy ? 'on' : ''} onClick={() => { setCouncil(true); setJy(true); }}>大仗问我</button>
          <button class={!jy ? 'on' : ''} onClick={() => { setCouncil(false); setJy(false); }}>主将自决</button>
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
