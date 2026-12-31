// 总提示：仿 P 社的提示框。手机长按、电脑悬停任何带 data-tip 的东西弹出；提示里带虚线的词可以再点开一层（最多三层），可以钉住。
// 界面上不写说明小字，解释都放这里；词条正文统一写在 codex.ts（典籍就是它的目录）。
import { EN } from '../../i18n/lang';
import { tr } from '../../i18n/tr';
import { CODEX } from './codex';
import { useEsc } from './esc';
import { STAGE } from './stage';
import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';

/** 一条提示的内容。g 是词条编号，填了就把词条正文接在后面 */
export interface TipData {
  h?: string; // 标题（毛笔字）
  s?: string; // 标题下一行小字，如“每季 +15万”
  b?: string; // 正文，可用 [[词条]] 或 [[词条|显示的字]] 标出关键词
  rows?: [string, string, ('good' | 'bad' | '')?][]; // 明细：名目、数值、好坏
  why?: string[]; // 红字：现在不能做的原因
  ok?: string[]; // 绿字：已满足的条件
  g?: string;
}

/** 生成元素上的属性：tip('grain') 指向词条，tip({...}) 是现写的内容 */
export function tip(d: TipData | string | null | undefined, tap = false): Record<string, string> {
  if (!d) return {};
  const v = typeof d === 'string' ? 'g:' + d : JSON.stringify(d);
  return tap ? { 'data-tip': v, 'data-tip-tap': '1' } : { 'data-tip': v };
}
// 菜单里一排排的按钮再添一条 data-tip-at=".外框"：提示摆在外框边上，不盖住下一个按钮

/** 弹出来时才现算的提示：元素上只写 data-tip="@名字"，内容由登记的函数照元素给。地图上几百块地，不必一块块先写好。
 *  loose：这样东西太大（一块地），框摆在指针边上，指针停稳了才弹 */
const FROM: Record<string, { make: (el: Element) => TipData | null; loose: boolean }> = {};
export const tipFrom = (name: string, make: (el: Element) => TipData | null, loose = false) => { FROM[name] = { make, loose }; };
const fromOf = (el: Element | null) => { const v = el?.getAttribute('data-tip'); return v?.[0] === '@' ? FROM[v.slice(1)] : undefined; };

function read(el: Element): TipData | null {
  const v = el.getAttribute('data-tip');
  if (!v) return null;
  if (v[0] === '@') return fromOf(el)?.make(el) ?? null;
  if (v.startsWith('g:')) return { g: v.slice(2) };
  try { return JSON.parse(v) as TipData; } catch { return null; }
}

/** 把 [[id|字]] 变成可再点开的关键词 */
export function Rich({ text: raw, onGo }: { text: string; onGo?: (id: string) => void }) {
  const text = tr(raw); // 英文界面：带 [[词条|文字]] 标记整句译，标记原样保留
  const out: ComponentChildren[] = [];
  const re = /\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g;
  let last = 0, m: RegExpExecArray | null, i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const id = m[1], e = CODEX[id];
    const label = m[2] ?? e?.t ?? id;
    out.push(e ? <u key={i++} class="kw" data-tip={'g:' + id} data-go={id} data-jump={onGo ? '1' : undefined} onClick={onGo ? (ev) => { ev.stopPropagation(); onGo(id); } : undefined}>{label}</u> : label);
    last = re.lastIndex;
  }
  if (last < text.length) out.push(text.slice(last));
  return <>{out}</>;
}

function TipBody({ d }: { d: TipData }) {
  const e = d.g ? CODEX[d.g] : undefined;
  const h = d.h ?? e?.t;
  return (
    <>
      {h && <div class="tip-h">{h}{d.s && <small>{d.s}</small>}</div>}
      {d.why?.map((w, i) => <div key={'w' + i} class="tip-why">{w}</div>)}
      {d.ok?.map((w, i) => <div key={'o' + i} class="tip-ok">{w}</div>)}
      {d.rows && d.rows.length > 0 && (
        <table class="tip-rows"><tbody>
          {d.rows.map(([a, b, t], i) => <tr key={i}><td>{a}</td><td class={t ?? ''}>{b}</td></tr>)}
        </tbody></table>
      )}
      {d.b && <p class="tip-b"><Rich text={d.b} /></p>}
      {e && e.b !== d.b && <p class={'tip-b' + (d.b || d.rows ? ' tip-g' : '')}><Rich text={e.b} /></p>}
    </>
  );
}

/** 把没钉住的提示框都收起来（教程里提示框挡住了要点的地方时用）；tapped：只收点出来的，指着看的不动 */
export const dropTips = (tapped = false) => document.dispatchEvent(new CustomEvent('fenhe-tips-off', { detail: tapped }));
/** 点一下就开释义的词：带虚线的词条；写在按钮里的、典籍里点了要跳转的不算 */
const isTerm = (a: Element | null) => !!a && a.classList.contains('kw') && !a.hasAttribute('data-jump') && !a.closest('button, a, [role="button"]');

interface Layer { el: Element; d: TipData; l: number; t: number; r: number; b: number; pin: boolean; sticky: boolean; above?: boolean }
/** 框宽，要和 style.css 的 .tip 一致。地图上现算的窄一些，少挡些图 */
const widthOf = (L: Layer) => (fromOf(L.el) ? (EN ? 225 : 190) : EN ? 270 : 250);
const MAX = 3;

/** 挂在舞台上的提示层 */
export function TipLayer({ onClose }: { onClose?: (el: Element) => void }) {
  const [stack, setStack] = useState<Layer[]>([]);
  const ref = useRef<HTMLDivElement>(null);
  const S = useRef({ stack: [] as Layer[], openT: 0, closeT: 0, pressT: 0, pressAt: [0, 0], swallow: false, quiet: null as Element | null, tapAt: [-99, -99], wait: null as Element | null, finger: false, at: [0, 0], rest: null as Element | null });
  S.current.stack = stack;
  useEsc(() => { for (const x of stack) onClose?.(x.el); setStack([]); }, stack.some((L) => L.pin || L.sticky));

  useEffect(() => {
    const s = S.current;
    const stage = () => ref.current?.closest('.stage') as HTMLElement | null;
    const boxes = () => Array.from(ref.current?.querySelectorAll('.tip') ?? []) as HTMLElement[];
    /** 元素在第几层：不在提示里是 0，在第 k 个提示框里是 k+1 */
    const depthOf = (el: Element) => { const bs = boxes(); for (let i = bs.length - 1; i >= 0; i--) if (bs[i].contains(el)) return i + 1; return 0; };
    /** 锚点在舞台上的四边；一大块地，照指针落处算，手指的多让开些 */
    const place = (el: Element): { l: number; t: number; r: number; b: number; above?: boolean } | null => {
      const st = stage(); if (!st) return null;
      const sr = st.getBoundingClientRect(); const k = sr.width / STAGE.w;
      const [x, y] = s.at, pad = s.finger ? 26 : 12, loose = fromOf(el)?.loose, r = loose ? { left: x - 8, right: x + 8, top: y - pad, bottom: y + pad + 4 } : (el.closest(el.getAttribute('data-tip-at') ?? '*') ?? el).getBoundingClientRect();
      return { above: loose && s.finger, l: (r.left - sr.left) / k, t: (r.top - sr.top) / k, r: (r.right - sr.left) / k, b: (r.bottom - sr.top) / k };
    };
    const open = (el: Element, sticky = false) => {
      const d = read(el); if (!d) return;
      const p = place(el); if (!p) return;
      const depth = Math.min(MAX - 1, depthOf(el));
      const keep = s.stack.slice(0, depth);
      if (s.stack[depth]?.el === el) { if (sticky) { const L = [...s.stack]; L[depth] = { ...L[depth], sticky: true }; setStack(L); } return; }
      const pinnedDeeper = s.stack.slice(depth).filter((L) => L.pin);
      setStack([...keep, { el, d, ...p, pin: false, sticky }, ...pinnedDeeper].slice(0, MAX + pinnedDeeper.length));
    };
    const closeFrom = (i: number, force = false) => {
      const L = s.stack;
      const next = L.filter((x, j) => j < i || x.pin || (!force && x.sticky));
      if (next.length !== L.length) { for (const x of L) if (!next.includes(x)) onClose?.(x.el); setStack(next); }
    };
    const anchorOf = (t: EventTarget | null) => (t instanceof Element ? t.closest('[data-tip]') : null);

    /** 在一大块地上：指针停稳才弹 */
    const settle = (a: Element, e: PointerEvent) => { s.rest = a; s.at = [e.clientX, e.clientY]; clearTimeout(s.openT); s.openT = window.setTimeout(() => { s.rest = null; if (a.isConnected) open(a); }, 450); };
    // —— 鼠标：悬停 ——
    const still = (e: PointerEvent) => Math.hypot(e.clientX - s.tapAt[0], e.clientY - s.tapAt[1]) < 4;
    const over = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || (s.finger && e.isTrusted)) return; // 用手指时浏览器补发的鼠标事件不算
      const t = e.target as Element;
      const a = anchorOf(t);
      const d = depthOf(t);
      // 还在用的层：指针所在的框，以及它下面的
      let hot = d - 1;
      s.stack.forEach((L, i) => { if (L.el === a || L.el.contains(t)) hot = Math.max(hot, i); });
      clearTimeout(s.closeT);
      if (hot < s.stack.length - 1) s.closeT = window.setTimeout(() => closeFrom(hot + 1), 220);
      clearTimeout(s.openT);
      if (a !== s.quiet) s.quiet = null;
      s.rest = null;
      if (fromOf(a)?.loose) { if (!e.buttons && a !== s.quiet && !s.stack.some((L) => L.el === a)) settle(a!, e); return; }
      // 鼠标没动、底下的东西换了（关掉一页、翻到下一步）：先不弹，等它真动了再说
      s.wait = a && d === 0 && still(e) ? a : null;
      if (s.wait) return;
      if (a && a !== s.quiet && s.stack[Math.min(MAX - 1, depthOf(a))]?.el !== a) s.openT = window.setTimeout(() => open(a), d > 0 ? 180 : 320);
    };
    // —— 触屏：长按 ——
    const down = (e: PointerEvent) => {
      if (e.isTrusted) s.finger = e.pointerType !== 'mouse';
      if (e.pointerType === 'mouse') { if (s.rest) { clearTimeout(s.openT); s.rest = null; } return; }
      if (!e.isPrimary) { clearTimeout(s.pressT); s.pressT = 0; return; } // 两指缩放
      s.swallow = false; // 上一次长按后手指滑开、没触发 click，别把这一次点击吞掉
      const a = anchorOf(e.target);
      clearTimeout(s.pressT);
      if (!a || depthOf(a) > 0) return; // 提示里的词点一下就开，见 click
      s.pressAt = s.at = [e.clientX, e.clientY];
      s.pressT = window.setTimeout(() => { s.swallow = true; open(a, true); }, 430);
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') {
        if (e.isTrusted) s.finger = false;
        if (s.rest) { if (e.buttons || !s.rest.contains(e.target as Element)) { clearTimeout(s.openT); s.rest = null; } else settle(s.rest, e); }
        const a = s.wait;
        if (!a || still(e)) return;
        s.wait = null; s.tapAt = [-99, -99];
        if (a.isConnected && a.contains(e.target as Element) && a !== s.quiet) { clearTimeout(s.openT); s.openT = window.setTimeout(() => open(a), 320); }
        return;
      }
      if (!s.pressT) return;
      if (Math.hypot(e.clientX - s.pressAt[0], e.clientY - s.pressAt[1]) > 10) { clearTimeout(s.pressT); s.pressT = 0; }
    };
    const up = () => { clearTimeout(s.pressT); s.pressT = 0; };
    const click = (e: MouseEvent) => {
      if (s.swallow) { s.swallow = false; e.stopPropagation(); e.preventDefault(); return; }
      const t = e.target as Element;
      if (e.detail) s.tapAt = [e.clientX, e.clientY]; // 键盘触发的点击没有位置
      if (t.closest('.tip-pin, .tip-x')) return;
      const d = depthOf(t);
      const a = anchorOf(t);
      if (d > 0) { // 点在提示框里
        if (a && depthOf(a) > 0 && !a.closest('[data-go-only]')) { e.stopPropagation(); open(a, true); }
        else closeFrom(d, true);
        return;
      }
      if (a && isTerm(a)) { // 点词条：开；再点一下：收
        e.stopPropagation(); clearTimeout(s.openT);
        const again = s.stack.some((L) => L.el === a && L.sticky && !L.pin);
        closeFrom(0, true); s.stack = s.stack.filter((L) => L.pin);
        if (again) s.quiet = a; else open(a, true);
        return;
      }
      if (a?.hasAttribute('data-tip-tap')) { closeFrom(0, true); open(a, true); return; }
      if (t.closest('.coach')) return; // 教程的说明卡：翻页不收提示框
      // 点了按钮：悬停提示收起，指针离开前不再弹
      clearTimeout(s.openT); s.quiet = a;
      if (s.stack.length) closeFrom(0, true);
    };
    const off = (e: Event) => {
      if ((e as CustomEvent<boolean>).detail) { const gone = s.stack.filter((L) => L.sticky && !L.pin); for (const x of gone) onClose?.(x.el); if (gone.length) setStack(s.stack.filter((L) => !gone.includes(L))); return; }
      clearTimeout(s.openT); closeFrom(0, true);
    };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && !s.stack.some((L) => L.pin || L.sticky)) setStack([]); };
    document.addEventListener('pointerover', over, true);
    document.addEventListener('pointerdown', down, true);
    document.addEventListener('pointermove', move, true);
    document.addEventListener('pointerup', up, true);
    document.addEventListener('pointercancel', up, true);
    document.addEventListener('click', click, true);
    document.addEventListener('keydown', key);
    document.addEventListener('fenhe-tips-off', off);
    const noMenu = (e: Event) => { if (anchorOf(e.target)) e.preventDefault(); };
    document.addEventListener('contextmenu', noMenu);
    return () => {
      document.removeEventListener('pointerover', over, true);
      document.removeEventListener('pointerdown', down, true);
      document.removeEventListener('pointermove', move, true);
      document.removeEventListener('pointerup', up, true);
      document.removeEventListener('pointercancel', up, true);
      document.removeEventListener('click', click, true);
      document.removeEventListener('keydown', key);
      document.removeEventListener('fenhe-tips-off', off);
      document.removeEventListener('contextmenu', noMenu);
      clearTimeout(S.current.openT); clearTimeout(S.current.closeT); clearTimeout(S.current.pressT);
    };
  }, []);

  // 锚点不在了（面板关了）就收起；内容按锚点上最新的属性重读
  const live = stack.filter((L) => L.el.isConnected || L.pin);
  // 摆位置要先量出多高：锚点偏下的往上弹，偏上的往下弹；这一边放不下换另一边，两边都放不下就靠在旁边
  useLayoutEffect(() => {
    const bs = ref.current?.querySelectorAll<HTMLElement>('.tip');
    live.forEach((L, i) => {
      const box = bs?.[i];
      if (!box) return;
      const { w: W, h: H } = STAGE, TW = widthOf(L), h = Math.min(box.offsetHeight, H - 8), above = L.t - 8, below = H - L.b - 8, mid = (L.t + L.b) / 2;
      const up = mid > H * 0.55 || (!!L.above && h <= above);
      let x = Math.max(4, Math.min(W - TW - 4, (L.l + L.r) / 2 - TW / 2)), y = up ? L.t - 4 - h : L.b + 4;
      if (up ? h > above : h > below) {
        if (h <= above) y = L.t - 4 - h;
        else if (h <= below) y = L.b + 4;
        else {
          if (L.r + 6 + TW <= W - 4) x = L.r + 6; else if (L.l - 6 - TW >= 4) x = L.l - 6 - TW;
          y = Math.max(4, Math.min(H - h - 4, mid - h / 2));
        }
      }
      box.style.left = `${Math.min(x + i * 6, W - TW - 4)}px`; box.style.top = `${y}px`;
    });
  });
  return (
    <div class="tips" ref={ref}>
      {live.map((L, i) => {
        const d = (L.el.isConnected && read(L.el)) || L.d;
        return (
          <div key={i} class={'tip' + (fromOf(L.el) ? ' slim' : '') + (fromOf(L.el)?.loose && !L.sticky ? ' aloof' : '') + (L.pin ? ' pinned' : '')}>
            <button class="tip-pin" aria-label="钉住" onClick={() => setStack(stack.map((x) => (x === L ? { ...x, pin: !x.pin } : x)))}>{L.pin ? '钉' : '钉'}</button>
            {(L.pin || L.sticky) && <button class="tip-x" aria-label="关闭" onClick={() => { onClose?.(L.el); setStack(stack.filter((x) => x !== L)); }}>×</button>}
            <TipBody d={d} />
          </div>
        );
      })}
    </div>
  );
}
