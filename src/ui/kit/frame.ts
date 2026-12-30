// 全游戏只有这一个逐帧循环。要动的东西登记一步；谁都不动了就停下来，不白耗电。
// 有东西要动时（钟走起来、画面换了）叫一声 wake()。
import { report } from './crash';

/** 返回 true：下一帧还要接着动 */
type Step = (now: number, dt: number) => boolean;

const steps = new Set<Step>();
let raf = 0, last = 0;
/** 闲活：晚一点看到也不要紧的小事（提醒图标之类），每次只做一小口 */
const spares = new Set<() => void>();
/** 这一帧用了不到这么久（毫秒）才做闲活；一直腾不出手，隔这么多帧也做一口 */
const ROOM = 7, HUNGRY = 8;
let waited = 0;

function loop(now: number) {
  raf = 0;
  const t0 = performance.now();
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
  last = now;
  let more = false;
  for (const s of steps) {
    // 哪一步坏了就停在出错页，不让它一帧一帧接着错
    try { if (s(now, dt)) more = true; } catch (e) { steps.delete(s); report('frame', e, true); }
  }
  if (!more) return;
  raf = requestAnimationFrame(loop);
  if (!spares.size || (performance.now() - t0 > ROOM && ++waited < HUNGRY)) return;
  waited = 0;
  for (const f of spares) try { f(); } catch (e) { spares.delete(f); report('spare', e); }
}
/** 登记一件闲活。只在画面动着的时候轮得到；停下来以后要当场算的，自己另算 */
export function addSpare(f: () => void) {
  spares.add(f);
  return () => { spares.delete(f); };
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
