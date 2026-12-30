// 教程的手：替玩家点一下、选一项、把藏在滚动区里的东西滚出来。“代为操作”和各步的 auto 都用它
import type { Gesture } from './kit';

const fire = (el: Element, type: string, x: number, y: number, o: PointerEventInit = {}) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, pointerId: 77, pointerType: 'mouse', isPrimary: true, ...o }));
const mid = (el: Element): [number, number] => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };

/** 点一下（双击、悬停照样子来）。地图上的城徽自己不接点击，点的是它底下那块地 */
export function press(el: Element, g: Gesture = 'tap') {
  const [x, y] = mid(el), hit = document.elementFromPoint(x, y);
  const t = hit && !hit.closest('.coach') && (el.contains(hit) || el.closest('svg.map')) ? hit : el;
  if (g === 'hover') { fire(t, 'pointerover', x, y); return; }
  const tap = () => { fire(t, 'pointerdown', x, y); fire(t, 'pointerup', x, y); t.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX: x, clientY: y })); };
  tap();
  if (g === 'dbl') setTimeout(tap, 160);
}
/** 下拉框里选一项：先挑指定的，没有就挑头一个有人的。名单要等手指碰到才写出来（kit/Choose），先碰一下，写好了再选 */
export function choose(el: Element | null, want?: string) {
  if (!(el instanceof HTMLSelectElement)) return;
  el.dispatchEvent(new PointerEvent('pointerenter'));
  setTimeout(() => {
    const v = [...el.options].map((o) => o.value), x = want && v.includes(want) ? want : v.find((y) => y && y !== el.value);
    if (!x) return;
    el.value = x;
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }, 30);
}
export function write(el: Element | null, text: string) {
  if (!(el instanceof HTMLInputElement)) return;
  el.value = text;
  el.dispatchEvent(new Event('input', { bubbles: true }));
}
/** 目标藏在滚动区里：只滚它自己的那几层，不动整页。动过返回 true */
export function bring(el: Element): boolean {
  let moved = false;
  for (let p = el.parentElement; p && !p.classList.contains('stage'); p = p.parentElement) {
    const o = getComputedStyle(p), ys = /auto|scroll/.test(o.overflowY) && p.scrollHeight > p.clientHeight + 2, xs = /auto|scroll/.test(o.overflowX) && p.scrollWidth > p.clientWidth + 2;
    if (!ys && !xs) continue;
    const a = el.getBoundingClientRect(), b = p.getBoundingClientRect(), k = b.height / (p.offsetHeight || 1) || 1;
    if (ys) {
      const d = a.top < b.top + 4 * k ? a.top - b.top - 24 * k : a.bottom > b.bottom - 4 * k ? Math.min(a.bottom - b.bottom + 24 * k, a.top - b.top - 8 * k) : 0, was = p.scrollTop;
      if (d) { p.scrollTop += d / k; moved ||= Math.abs(p.scrollTop - was) > 1; }
    }
    if (xs) {
      const d = a.left < b.left + 4 * k ? a.left - b.left - 24 * k : a.right > b.right - 4 * k ? Math.min(a.right - b.right + 24 * k, a.left - b.left - 8 * k) : 0, was = p.scrollLeft;
      if (d) { p.scrollLeft += d / k; moved ||= Math.abs(p.scrollLeft - was) > 1; }
    }
  }
  return moved;
}
