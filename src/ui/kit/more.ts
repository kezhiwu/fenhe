// 长名单分几帧写出来：头一眼先写一屏，其余的随后一帧添一截。七八十张名帖、一百多张任务一口气写完，开页要顿一下。
import type { VNode } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';

/** 现在该写到第几个：先 first 个，往后每次添 step 个，直到 total */
export function useMore(total: number, first: number, step: number): number {
  const [n, setN] = useState(first);
  useEffect(() => {
    if (n >= total) return;
    const id = requestAnimationFrame(() => setN(n + step));
    return () => cancelAnimationFrame(id);
  }, [n, total]);
  return n;
}
/** 写好的一格一格留着：依据（on）没变，就交回上次那一份，Preact 见是同一份便不再比对。添后一截时不惊动前面的 */
export function useKept() {
  const kept = useRef(new Map<string, { on: unknown[]; v: VNode }>()).current;
  return (key: string, on: unknown[], make: () => VNode): VNode => {
    const k = kept.get(key);
    if (k && k.on.length === on.length && k.on.every((x, i) => x === on[i])) return k.v;
    const v = make();
    kept.set(key, { on, v });
    return v;
  };
}
