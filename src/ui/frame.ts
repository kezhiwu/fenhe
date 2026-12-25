// 全游戏只有这一个逐帧循环。要动的东西登记一步；谁都不动了就停下来，不白耗电。
// 有东西要动时（钟走起来、画面换了）叫一声 wake()。
import { report } from './crash';

/** 返回 true：下一帧还要接着动 */
export type Step = (now: number, dt: number) => boolean;

const steps = new Set<Step>();
let raf = 0, last = 0;

function loop(now: number) {
  raf = 0;
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
  last = now;
  let more = false;
  for (const s of steps) {
    // 哪一步坏了就停在出错页，不让它一帧一帧接着错
    try { if (s(now, dt)) more = true; } catch (e) { steps.delete(s); report('frame', e, true); }
  }
  if (more) raf = requestAnimationFrame(loop);
}
export function wake() {
  if (raf || !steps.size) return;
  last = performance.now();
  raf = requestAnimationFrame(loop);
}
export function addStep(s: Step) {
  steps.add(s);
  wake();
  return () => { steps.delete(s); };
}
