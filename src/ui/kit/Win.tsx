// 地图当中弹出的小窗：四周的地图照样看得见、拖得动。按住题头能挪开；事件、军议、战况、献策都用它
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { createPortal } from 'preact/compat';
import type { ComponentChildren, RefObject } from 'preact';
import { EN } from '../../i18n/lang';
import { I } from './icons';
import { tip } from './tip';

/** 字多装不下时，窗子逐级放宽、题图收矮，尽量不用滚动就看得到全文（0–3 级）。what：里面换了内容就再量 */
export function useFit(what?: unknown): [RefObject<HTMLDivElement | null>, number] {
  const box = useRef<HTMLDivElement>(null), [fit, setFit] = useState(0), [fonts, setFonts] = useState(0);
  // 字体到齐后字宽会变，再量一次
  useEffect(() => {
    let on = true;
    const again = () => { if (on) setFonts((n) => n + 1); };
    document.fonts?.ready.then(again);
    document.fonts?.addEventListener('loadingdone', again);
    return () => { on = false; document.fonts?.removeEventListener('loadingdone', again); };
  }, []);
  // 英文是中文画上去以后才换的，换好了再量一次
  useEffect(() => { if (!EN) return; const id = requestAnimationFrame(() => setFonts((n) => n + 1)); return () => cancelAnimationFrame(id); }, [what, fit]);
  useLayoutEffect(() => { const el = box.current; if (el && fit < 3 && el.scrollHeight > el.clientHeight + 1) setFit(fit + 1); }, [fit, fonts, what]);
  return [box, fit];
}

export function Win({ cls = '', label, l = 0, r = 0, top, high, onClose, children }: { cls?: string; label: string; l?: number; r?: number; top?: boolean; high?: boolean; onClose?: () => void; children: ComponentChildren }) {
  const el = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState({ x: 0, y: 0 });
  const drag = useRef<{ id: number; px: number; py: number; x: number; y: number; k: number; box: DOMRect; lim: DOMRect } | null>(null);
  const down = (e: PointerEvent) => {
    const t = e.target as Element;
    if (!t.closest('[data-grip]') || t.closest('button')) return;
    const w = el.current!, box = w.getBoundingClientRect(), lim = (w.closest('.stage') ?? document.body).getBoundingClientRect();
    drag.current = { id: e.pointerId, px: e.clientX, py: e.clientY, ...at, k: box.width / w.offsetWidth || 1, box, lim };
    w.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    // 至少留 90 点在台面里，不会拖丢
    const keep = 90 * d.k, clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
    const dx = clamp(e.clientX - d.px, d.lim.left + keep - d.box.right, d.lim.right - keep - d.box.left);
    const dy = clamp(e.clientY - d.py, d.lim.top + 38 * d.k - d.box.top, d.lim.bottom - 40 * d.k - d.box.top);
    setAt({ x: d.x + dx / d.k, y: d.y + dy / d.k });
  };
  const up = () => { drag.current = null; };
  useEffect(() => {
    if (!onClose) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);
  return (
    <div class={'win-layer' + (top ? ' over' : '') + (high ? ' high' : '')} style={{ left: `${l}px`, right: `${r}px` }}>
      <div class={'win ' + cls} ref={el} role="dialog" aria-label={label} style={{ translate: `${at.x}px ${at.y}px` }}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onClick={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>
  );
}

/** 题头：一条横幅图，下沿化进纸色，标题写在上面 */
export function Banner({ src, y = 36, title, sub, full, tools, children }: { src: string; y?: number; title: string; sub?: ComponentChildren; full?: boolean; tools?: ComponentChildren; children?: ComponentChildren }) {
  const [bad, setBad] = useState(false), [peek, setPeek] = useState(false);
  return (
    <header class={'bn' + (bad ? ' bare' : '')} data-grip>
      {!bad && <img class="bn-img" src={src} style={{ objectPosition: `50% ${y}%` }} alt="" draggable={false} onError={() => setBad(true)} />}
      {children}
      <div class="bn-t"><h2 data-lit>{title}</h2>{sub && <small>{sub}</small>}</div>
      <div class="bn-tools">
        {full && !bad && <button data-sfx="page" onClick={() => setPeek(true)} aria-label="看全图" {...tip({ h: '看全图' })}><I n="eye" s={13} /></button>}
        {tools}
      </div>
      {peek && <FullPic src={src} title={title} onClose={() => setPeek(false)} />}
    </header>
  );
}

/** 点了“看全图”才铺满一屏，再点一下收起 */
function FullPic({ src, title, onClose }: { src: string; title: string; onClose: () => void }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);
  return createPortal(
    <div class="city-full" onClick={onClose} role="dialog" aria-label={title}>
      <img src={src} alt={title} draggable={false} />
      <b class="scn-cap brush">{title}</b>
      <button class="x" aria-label="关闭"><I n="close" s={18} /></button>
    </div>,
    document.querySelector('.stage') ?? document.body,
  );
}
