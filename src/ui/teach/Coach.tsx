// 引路人：一张步骤卡、一个指示框。每一步先指给人看点哪里，点对了自己往下走；走偏了指回来；随时可以退一步、跳过、请它代点。
import { EN } from '../../i18n/lang';
import { tr } from '../../i18n/tr';
import type { GameState, Teach } from '../../engine/core/types';
import { hz } from '../../engine/core/units';
import { absDay } from '../../engine/core/util';
import type { LessonId } from '../../engine/game/teach';
import { I } from '../kit/icons';
import { STAGE } from '../kit/stage';
import { dropTips, Rich } from '../kit/tip';
import { sfx } from '../sound/audio';
import { markGuide } from '../state/Prefs';
import { ActFn, LIVE } from '../state/live';
import { bring, press } from './hand';
import { find, type Hint, type Op, stageOf, type Step, type TeachDo, type TeachUI, type View, wayTo } from './kit';
import { LESSON, LESSONS } from './lessons';
import { markLesson } from './progress';
import { useEffect, useRef, useState } from 'preact/hooks';

const BEAT = 120; // 多久看一眼（毫秒）
type By = 'auto' | 'next' | 'skip' | 'back';
/** 「下一步」与「跳过此步」在同一个位置：刚翻过页的一小会儿（毫秒）里不认，免得手快把新的一步也翻过去 */
const CALM: Record<By, number> = { auto: 700, next: 400, skip: 250, back: 0 };
interface Box { l: number; t: number; w: number; h: number }
interface Look { ring: Box | null; hint: Hint | null; going: boolean; ok: boolean; idle: boolean; lost: boolean; x: number; y: number }
const NONE: Look = { ring: null, hint: null, going: false, ok: false, idle: false, lost: false, x: 64, y: 44 };
const GEST: Record<string, [string, string]> = { tap: ['点击', '点按'], dbl: ['双击', '双击'], hover: ['悬停', '长按'], pick: ['选择', '选择'], drag: ['拖动', '拖动'], zoom: ['滚轮', '双指'], type: ['输入', '输入'] };

/** 手指还是鼠标：看设备，再看最近一次用的是什么 */
let touch = typeof matchMedia !== 'undefined' && !matchMedia('(hover: hover) and (pointer: fine)').matches;
if (typeof document !== 'undefined') document.addEventListener('pointerdown', (e) => { touch = e.pointerType !== 'mouse'; }, true);
/** 用手指时，“点击”换成“点按”（英文 Click 换成 Tap） */
const wording = (s: string) => (!touch ? s : EN ? tr(s).replace(/([Cc])lick(ing|ed)?/g, (_m, c: string, e = '') => (c === 'C' ? 'Tap' : 'tap') + (e && 'p' + e)) : s.replace(/点击/g, '点按'));
/** 英文题目一律首字母大写，虚词除外；同一个词在按钮上怎么写不受影响 */
const heading = (s: string) => (!EN ? s : tr(s).split(' ').map((w, i) => (i && /^(a|an|the|of|to|and|or|for|in|on|at|by|from|with|as)$/.test(w) ? w : w.charAt(0).toUpperCase() + w.slice(1))).join(' '));
const say = (op: Op | undefined) => (op === undefined ? '' : typeof op === 'string' ? wording(op) : op[touch ? 1 : 0]);

/** 元素占的地方；一个词折成两行时，取长的那一截 */
const rectOf = (el: Element): DOMRect => { const rs = [...el.getClientRects()]; return rs.length > 1 && getComputedStyle(el).display === 'inline' ? rs.reduce((a, b) => (b.width > a.width ? b : a)) : el.getBoundingClientRect(); };
/** 元素在舞台里的位置（换算成舞台自己的点数） */
function boxOf(el: Element, pad = 0): Box | null {
  const s = stageOf()?.getBoundingClientRect(); if (!s) return null;
  const k = s.width / STAGE.w, r = rectOf(el);
  return { l: (r.left - s.left) / k - pad, t: (r.top - s.top) / k - pad, w: r.width / k + pad * 2, h: r.height / k + pad * 2 };
}
const cross = (a: Box, b: Box) => Math.max(0, Math.min(a.l + a.w, b.l + b.w) - Math.max(a.l, b.l)) * Math.max(0, Math.min(a.t + a.h, b.t + b.h) - Math.max(a.t, b.t));
/** 卡片摆在哪里：九个位置里挑一个最不挡事的；原来的位置还行就不动 */
function spot(w: number, h: number, avoid: [Box, number][], cur: [number, number]): [number, number] {
  const cost = (x: number, y: number) => avoid.reduce((s, [b, k]) => s + cross({ l: x, t: y, w, h }, b) * k, 0);
  const { w: W, h: H } = STAGE, xs = [64, (W - w) / 2, W - w - 8], ys = [44, (H - h) / 2, H - h - 8];
  let best = cur, low = cost(...cur) - 900;
  for (const y of ys) for (const x of xs) { const c = cost(x, y) + (y === ys[1] ? 260 : 0); if (c < low - 1) { low = c; best = [x, y]; } }
  return best;
}
/** 这一步做过了：往回翻，又不是当时跳过的 */
const done = (t: Teach) => t.i < t.top && !t.left?.includes(t.i);
const list = (x: string | string[] | null | undefined) => (x ? (Array.isArray(x) ? x : [x]) : []);

export function Coach({ st, act, ui, go, hide, onList, onLesson, onQuit }: { st: GameState; act: ActFn; ui: TeachUI; go: TeachDo; hide: boolean; onList: () => void; onLesson: (id: LessonId) => void; onQuit: () => void }) {
  const T = st.tutorial!, L = LESSON[T.id as LessonId], n = L.steps.length, step: Step | undefined = L.steps[T.i];
  const [look, setLook] = useState<Look>(NONE);
  const [mini, setMini] = useState(false), [demo, setDemo] = useState(false);
  const card = useRef<HTMLDivElement>(null);
  const R = useRef({ i: -9, day: 0, m: undefined as unknown, ok: 0, was: false, t0: 0, looked: 0, lostAt: 0, brought: 0, hand: 0, held: false, px: -1, py: -1, cover: 0, hits: [] as Element[], el: null as Element | null, hint: null as Hint | null, look: NONE, at: null as [number, number] | null, by: 'next' as By, ui, step, T, act, go }).current;
  Object.assign(R, { ui, step, T, act, go });

  const view = (): View => { const s = LIVE.st ?? st; return { st: s, F: s.facs[s.player], ui: R.ui, $: find, day: absDay(s) - R.day, m: R.m, hit: (q) => R.hits.some((e) => e.closest(q)) }; };
  const turn = (i: number, by: By = 'next') => {
    setDemo(false); R.by = by;
    R.act((s) => {
      const t = s.tutorial!, at = t.i, left = t.left ?? [];
      t.left = by === 'back' ? left : by === 'skip' ? [...left.filter((x) => x !== at), at] : left.filter((x) => x !== at);
      t.i = Math.max(-1, Math.min(n, i)); t.top = Math.max(t.top, t.i);
    });
    sfx('page');
  };
  const on = (by: By) => { if (R.i === T.i && performance.now() - R.t0 >= CALM[R.by]) turn(T.i + 1, by); };

  const beat = () => {
    const now = performance.now(), s = R.step;
    if (R.i !== R.T.i) { // 翻到新的一步：上一步点开的提示框收起来（专讲提示框的那一课除外）
      if (R.i >= 0 && L.id !== 'term') dropTips(true);
      Object.assign(R, { i: R.T.i, day: absDay(LIVE.st ?? st), ok: 0, was: false, t0: now, looked: 0, lostAt: 0, brought: 0, m: undefined, at: null, hits: [] });
      if (s) { const v = view(); R.m = s.mark?.(v); R.was = !!s.done?.(view()); if (R.was) R.ok = now; if (s.look) R.go.look(s.look); }
    }
    const old = done(R.T); // 往回翻看做过的
    const v = view();
    let hint: Hint | null = null, sel: string[] = [];
    if (s) {
      if (!old && !R.ok && s.done?.(v)) { R.ok = now; sfx('learn'); if (s.run === true) R.go.halt(); setDemo(false); }
      if (!old && R.ok && !R.was && !s.keep && now - R.ok > 850) { turn(R.T.i + 1, 'auto'); return; }
      hint = s.op && !old && !R.ok ? wayTo(s.in, v) ?? s.way?.(v) ?? null : null;
      sel = list(hint ? hint.at : typeof s.at === 'function' ? s.at(v) : s.at);
    }
    let el: Element | null = null;
    for (const x of sel) if ((el = find(x))) break;
    // 目标在地图上又看不清：飞过去；在滚动区里没露出来：滚过去
    const far = hint?.look ?? s?.look, want = !!s?.op && !old && !R.ok && !R.held;
    let ring = el ? boxOf(el, 5) : null;
    if (want && far && sel.some((x) => /data-(town|gen)/.test(x)) && now - R.looked > 1600) {
      const l = R.ui.outline ? 230 : 40, r = STAGE.w - (R.ui.sel ? 320 : 40);
      if (!ring || ring.l < l - 20 || ring.l + ring.w > r + 20 || ring.t < 46 || ring.t + ring.h > STAGE.h - 48) { R.looked = now; R.go.look(far); }
    }
    if (want && el?.matches('.tn') && now - R.looked > 1200 && blocked(el)) { R.looked = now; document.dispatchEvent(new CustomEvent('fenhe-see', { detail: el.getAttribute('data-id') })); }
    if (el && now - R.brought > (R.brought ? 1500 : 0) && bring(el)) { R.brought = now; ring = boxOf(el, 5); }
    if (el && ring && !inView(el)) ring = null;
    // 指针已经移到要点的地方，却被弹出的提示框挡着：稍等一下就把提示框收起来
    const cover = want && ring && el && !el.closest('.tip') && over(el, R.px, R.py) ? document.elementFromPoint(R.px, R.py)?.closest('.tip:not(.pinned)') : null;
    R.cover = cover ? R.cover || now : 0;
    if (cover && now - R.cover > 450) { R.cover = 0; dropTips(); }
    // 通知压着要点的地方：变淡，点得穿
    for (const t of stageOf()?.querySelectorAll('.toast') ?? []) { const b = want && ring && !t.contains(el) ? boxOf(t) : null; t.classList.toggle('thin', !!(b && ring && cross(ring, b) > 0)); }
    const going = want && !!s?.run && !hint && R.ui.run; // 日子正走着，等它办成
    if (going) ring = null;
    // 要点的地方不在，或者是灰的，或者前面该办的没办：等一会儿还这样，就说明白
    const gray = !!el?.matches(':disabled') && (hint ? hint.g : s?.g) !== 'hover', lack = !!s?.lack?.(v);
    R.lostAt = want && ((sel.length && (!el || gray)) || lack) ? R.lostAt || now : 0;
    R.el = el; R.hint = hint;
    // 卡片让开指示框、提示框和要用的地方
    const c = card.current;
    if (R.at && ring && c && !R.held && cross(ring, { l: R.at[0], t: R.at[1], w: c.offsetWidth, h: c.offsetHeight }) > ring.w * ring.h * 0.3) R.at = null; // 拖过的卡片挡住了要点的地方，还是让开
    let [x, y] = R.at ?? [R.look.x, R.look.y];
    if (c && !R.at) {
      const w = c.offsetWidth, h = c.offsetHeight, avoid: [Box, number][] = [];
      const add = (q: string, k: number) => { for (const e of stageOf()?.querySelectorAll(q) ?? []) { const b = boxOf(e, 4); if (b && b.w > 8) avoid.push([b, k]); } };
      if (ring) avoid.push([{ l: ring.l - 6, t: ring.t - 6, w: ring.w + 12, h: ring.h + 22 }, ring.w * ring.h < 9000 ? 4000 : 60]); // 小按钮、小城徽一点也不能挡
      if (s?.clear) add(s.clear, 8);
      add('.tip', 30); add('.side', 1); add('.clock', s?.run ? 40 : 1.2); add('.groups', 1.2); add('.win', 1.4); add('.farbar-in', 20); add('.top', 6); add('.alerts', 0.6); add('.toasts.up .toast', 2);
      [x, y] = spot(w, h, avoid, [Math.min(x, STAGE.w - w - 4), Math.min(y, STAGE.h - h - 4)]);
    }
    const nl: Look = { ring, hint, going, ok: !!R.ok, idle: want && now - R.t0 > 14000, lost: !!R.lostAt && now - R.lostAt > 2600, x, y }, o = R.look;
    const near = (a: Box | null, b: Box | null) => a === b || (!!a && !!b && Math.abs(a.l - b.l) + Math.abs(a.t - b.t) + Math.abs(a.w - b.w) + Math.abs(a.h - b.h) < 1);
    if (!near(o.ring, nl.ring) || o.hint?.op !== nl.hint?.op || o.going !== nl.going || o.ok !== nl.ok || o.idle !== nl.idle || o.lost !== nl.lost || o.x !== nl.x || o.y !== nl.y) { R.look = nl; setLook(nl); }
  };
  useEffect(() => {
    beat();
    const t = setInterval(beat, BEAT);
    const track = (e: PointerEvent) => { R.px = e.clientX; R.py = e.clientY; };
    document.addEventListener('pointermove', track, true);
    const down = () => { R.held = true; }, up = () => { R.held = false; }, tap = (e: Event) => { if (!(e.target as Element).closest('.coach')) R.hits.push(e.target as Element); };
    document.addEventListener('pointerdown', down, true); document.addEventListener('pointerup', up, true); document.addEventListener('pointercancel', up, true); document.addEventListener('click', tap, true);
    return () => { clearInterval(t); document.removeEventListener('pointermove', track, true); document.removeEventListener('click', tap, true); document.removeEventListener('pointerdown', down, true); document.removeEventListener('pointerup', up, true); document.removeEventListener('pointercancel', up, true); };
  }, []);
  // 代为操作：照着指示框一下一下点，直到这一步办成
  useEffect(() => {
    if (!demo) return;
    let k = 0;
    const t = setInterval(() => {
      if (!R.step || R.ok || R.look.lost || ++k > 60) { setDemo(false); return; }
      const v = view();
      if (R.step.auto && !R.hint) R.step.auto(v, R.el);
      else if (R.step.run && !R.hint) { if (!R.ui.run) { const b = find('.ck-go'); if (b) press(b); } }
      else if (R.el) press(R.el, R.hint ? R.hint.g : R.step.g);
    }, 520);
    return () => clearInterval(t);
  }, [demo, T.i]);
  // 学完一课：记下来，讲过的几页不再弹“初见”
  useEffect(() => { if (T.i === n) { markLesson(L.id); for (const g of L.learn) markGuide(g); sfx('triumph'); } }, [T.i === n]);

  const drag = useRef<{ px: number; py: number; x: number; y: number; k: number; on: boolean } | null>(null);
  const grip = {
    onPointerDown: (e: PointerEvent) => { if ((e.target as Element).closest('button, .kw')) return; drag.current = { px: e.clientX, py: e.clientY, x: look.x, y: look.y, k: STAGE.k, on: false }; (e.currentTarget as Element).setPointerCapture(e.pointerId); },
    onPointerMove: (e: PointerEvent) => {
      const d = drag.current, c = card.current; if (!d || !c) return;
      if (!d.on && Math.hypot(e.clientX - d.px, e.clientY - d.py) < 6 * d.k) return; // 碰了一下不算拖
      d.on = true;
      const x = Math.max(0, Math.min(STAGE.w - c.offsetWidth, d.x + (e.clientX - d.px) / d.k)), y = Math.max(38, Math.min(STAGE.h - c.offsetHeight, d.y + (e.clientY - d.py) / d.k));
      R.at = [x, y]; R.look = { ...R.look, x, y }; setLook(R.look);
    },
    // 讲缩放的那一步：指针停在说明卡上滚动，也算在地图上滚动
    onWheel: (e: WheelEvent) => { if (step?.g === 'zoom') stageOf()?.querySelector('.mapwrap')?.dispatchEvent(new WheelEvent('wheel', { deltaY: e.deltaY, clientX: e.clientX, clientY: e.clientY, cancelable: true })); },
    onPointerUp: () => { drag.current = null; }, onPointerCancel: () => { drag.current = null; },
  };

  if (hide) return null;
  const no = LESSONS.indexOf(L) + 1;
  if (T.i < 0 || T.i >= n) {
    const next = LESSONS[no], end = T.i >= n;
    return (
      <div class="coach-back">
        <div class="coach wide" role="dialog" aria-label={L.name}>
          <img class="coach-pic" src="ui/guide.webp" alt="" draggable={false} />
          <div class="coach-in">
            <small class="coach-no">{EN ? `Lesson ${no}` : `第${hz(no)}课`} · {end ? '完成' : `约${hz(L.min)}分钟`}</small>
            <h3>{L.name}</h3>
            <ul>{L.sub.map((x) => <li key={x}>{x}</li>)}</ul>
            {!end && <p class="coach-note">教学局据中平元年（184 年）春的幽州布置，城池归属与四邻关系另有安排，与史实不同，亦不影响正式存档。</p>}
            <div class="coach-a">
              <button class="mini ghost" onClick={onQuit}>返回标题</button>
              <button class="mini ghost" onClick={onList}>课目表</button>
              <span class="sp" />
              {end ? <>
                <button class="mini" onClick={() => onLesson(L.id)}>重做本课</button>
                {next && <button class="btn" onClick={() => onLesson(next.id)}>下一课：{next.name}</button>}
              </> : <button class="btn" data-step="go" onClick={() => turn(0)}>开始</button>}
            </div>
          </div>
        </div>
      </div>
    );
  }
  const s = step!, old = done(T), wait = !!s.op && !old && !look.ok, op = look.going ? '时间推进中，办妥后自动暂停。' : say(look.hint?.op ?? s.op), gk = (look.hint ? look.hint.g : s.g) ?? 'tap', g = GEST[gk][touch ? 1 : 0];
  return (
    <>
      {look.ring && <div class={'tut-ring' + (wait ? ' go' : '') + (R.el?.closest('.tip') ? ' over' : '')} data-step={T.i} data-g={gk} data-way={look.hint ? 1 : undefined} style={{ left: `${look.ring.l}px`, top: `${look.ring.t}px`, width: `${look.ring.w}px`, height: `${look.ring.h}px` }}>{wait && <em class={look.ring.t + look.ring.h > 360 ? 'up' : ''}>{g}</em>}</div>}
      {mini ? <button class="coach pill" onClick={() => setMini(false)}><b>{T.i + 1}/{n}</b><span>{wait ? op : heading(s.t)}</span></button> : (
        <div ref={card} class={'coach' + (look.ok && !old ? ' ok' : '')} data-i={T.i} style={{ left: `${look.x}px`, top: `${look.y}px` }} {...grip}>
          <div class="coach-h"><img src="ui/guide.webp" alt="" draggable={false} /><div><small>{L.name} · {T.i + 1}/{n}</small><b>{heading(s.t)}</b></div>
            <button onClick={onList} aria-label="课目表"><I n="menu" s={13} /></button><button onClick={() => setMini(true)} aria-label="收起"><I n="min" s={13} /></button></div>
          <div class="coach-b"><Rich text={wording(s.b)} /></div>
          {(s.op || look.lost) && <div class={'coach-op' + (old || look.ok ? ' done' : '')}><i>{old || look.ok ? '✓' : '▸'}</i><span>{old || look.ok ? '已完成' : look.lost ? s.skip ?? '此步暂时无法进行。前面如有跳过的步骤，可点击「上一步」退回补办，亦可跳过此步。' : op}</span></div>}
          <div class="coach-a">
            <button class="mini ghost" disabled={T.i === 0} onClick={() => turn(T.i - 1, 'back')}>上一步</button>
            {wait && <button class={'mini ghost' + (look.idle ? ' hot' : '')} disabled={demo} onClick={() => setDemo(true)}>{demo ? '正在操作' : '代为操作'}</button>}
            <span class="sp" />
            {wait ? <button class="mini ghost" data-step="skip" onClick={() => on('skip')}>跳过此步</button> : <button class="mini on" data-step="next" onClick={() => on('next')}>{T.i === n - 1 ? '完成本课' : '下一步'}</button>}
          </div>
        </div>
      )}
    </>
  );
}

/** 任务书里要点的那张卡，上中下有没有哪里露不出来、被底下那排按钮压着 */
const blocked = (el: Element) => { const r = el.getBoundingClientRect(), x = r.left + r.width / 2; return [0.12, 0.5, 0.88].some((f) => { const h = document.elementFromPoint(x, r.top + r.height * f); return !h || !(el.contains(h) || h.closest('.coach, .tip')); }); };
/** 指针在不在这个元素的范围里 */
const over = (el: Element, x: number, y: number) => { const r = rectOf(el); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; };

/** 在滚动区里露出来了没有 */
function inView(el: Element): boolean {
  const r = el.getBoundingClientRect(), y = (r.top + r.bottom) / 2, x = (r.left + r.right) / 2;
  for (let p = el.parentElement; p && !p.classList.contains('stage'); p = p.parentElement) {
    const o = getComputedStyle(p);
    if (!/auto|scroll|hidden/.test(o.overflowY + o.overflowX)) continue;
    const b = p.getBoundingClientRect();
    if (b.height > 4 && (y < b.top - 2 || y > b.bottom + 2 || x < b.left - 2 || x > b.right + 2)) return false;
  }
  return true;
}
