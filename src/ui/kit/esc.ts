// Esc 键只关最上面的一层：窗口、整页、侧栏、钉住的提示框，后开的先关。
import { useEffect, useRef } from 'preact/hooks';

const layers: (() => void)[] = [];
if (typeof window !== 'undefined') window.addEventListener('keydown', (e) => { if (e.key === 'Escape') layers.at(-1)?.(); });

/** 这一层开着的时候，按 Esc 就关它 */
export function useEsc(close: () => void, on = true) {
  const now = useRef(close);
  now.current = close;
  useEffect(() => {
    if (!on) return;
    const f = () => now.current();
    layers.push(f);
    return () => { layers.splice(layers.indexOf(f), 1); };
  }, [on]);
}
