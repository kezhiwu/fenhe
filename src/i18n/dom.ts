// 英文界面：盯住整页 DOM，凡是出现中文的文本节点和几个属性，就地换成英文。
// 只改文本节点的内容，不增删节点，所以 Preact 之后照常更新；它写回中文时，这里再译一遍。
// 一个元素里如果全是相邻的文本节点（JSX 里“{名字}太守”这种），合起来整句译，译文放进第一个节点，其余清空。
import { FWP, hasCJK, missing, punctOnly, tr, trForce } from './tr';

const ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];
const orig = new WeakMap<Text, string>(); // 节点原来的中文
const mine = new WeakMap<Text, string>(); // 我们写进去的英文（用来认出自己的改动）

/** 玩海外之国时，把“郡、太守”这些英文通称换成当地的叫法（ui/kit/dress.ts 设定）；标了 data-lit 的正文照原话，正文里标 data-lens 的一段仍旧换 */
let lens: ((s: string) => string) | null = null;
export const setDomLens = (f: typeof lens) => { lens = f; };
export const isLit = (el: Element | null | undefined): boolean => !!el?.closest('[data-lit],[data-lens]')?.hasAttribute('data-lit');

const SKIP = 'script,style,[data-notr]';
const skip = (n: Node) => { const el = n.nodeType === 1 ? (n as Element) : n.parentElement; return !el || !!el.closest(SKIP); };

/** 节点当前该算作什么原文：要是内容还是我们写的英文，原文就是记下的中文；否则 Preact 刚写了新内容 */
function source(t: Text): string {
  const w = mine.get(t);
  if (w !== undefined && t.data === w) return orig.get(t) ?? t.data;
  orig.delete(t); mine.delete(t);
  return t.data;
}
function put(t: Text, zh: string, en: string) {
  if (lens && en && !isLit(t.parentElement)) en = lens(en);
  orig.set(t, zh); mine.set(t, en);
  if (t.data !== en) t.data = en;
}

const wordy = /[A-Za-z0-9)\]%]$/;
const wordyStart = /^[A-Za-z0-9(\[]/;

function fixGroup(el: Element) {
  const kids = Array.from(el.childNodes);
  const texts = kids.filter((k): k is Text => k.nodeType === 3);
  if (texts.length === kids.length && texts.length > 1) {
    const srcs = texts.map(source);
    const zh = srcs.join('');
    if (!hasCJK(zh)) { texts.forEach((t, i) => { if (orig.has(t) || FWP.test(srcs[i])) put(t, srcs[i], punctOnly(srcs[i])); }); return; }
    const en = tr(zh);
    if (!hasCJK(en)) { texts.forEach((t, i) => put(t, srcs[i], i === 0 ? en : '')); return; }
  }
  // 夹着元素的零碎文字：各译各的，前后补空格
  kids.forEach((k, i) => {
    if (k.nodeType !== 3) return;
    const t = k as Text;
    const zh = source(t);
    // 夹在两个链接之间的顿号、逗号：英文里后面要空一格
    if (!hasCJK(zh)) { if (orig.has(t) || FWP.test(zh)) { const e = punctOnly(zh); put(t, zh, /^[,;]$/.test(e.trim()) && kids[i + 1] ? e.trim() + ' ' : e); } return; }
    // 挨着的那一个（空的文字节点不算）
    const near = (d: number) => { for (let j = i + d; kids[j]; j += d) if (kids[j].textContent) return kids[j]; return undefined; };
    const prev = near(-1), next = near(1);
    // 数目后面跟着的“人”：麾下 5 人 → 5，可征 18,000 人 → 18,000 men
    const cnt = /^\s*人/.test(zh) && (prev?.textContent ?? '').trim().match(/([\d,]+)$/);
    let en = cnt ? ((cnt[1].length > 3 ? 'men' : '') + tr(zh.replace(/^\s*人/, ''))).trim() : tr(zh).trim();
    // 原文首尾有空格的照留；紧挨着别的字时补一个空格（旁边的节点可能还是中文，等会儿也会变成英文）
    const pt = prev?.textContent ?? '', nt = (next?.textContent ?? '').trimStart();
    if (prev && (/^\s/.test(zh) || ((wordy.test(pt) || /[㐀-鿿:：]$/.test(pt)) && wordyStart.test(en)))) en = ' ' + en;
    if (next && (/\s$/.test(zh) || (/[A-Za-z0-9,.;:)]$/.test(en) && /^[A-Za-z0-9(\[㐀-鿿]/.test(nt)))) en += ' ';
    put(t, zh, en);
  });
}

const wroteAttr = new WeakMap<Element, Record<string, string>>();
function fixAttrs(el: Element) {
  for (const a of ATTRS) {
    const v = el.getAttribute(a);
    if (!v || !hasCJK(v)) continue;
    const w = wroteAttr.get(el);
    if (w && w[a] === v) continue; // 我们写的（没译全的）
    const en = tr(v);
    if (en === v) continue;
    const rec = w ?? {};
    rec[a] = en;
    wroteAttr.set(el, rec);
    el.setAttribute(a, en);
  }
}

function sweep(root: Node) {
  if (skip(root)) return;
  if (root.nodeType === 3) { if (root.parentElement) fixGroup(root.parentElement); return; }
  if (root.nodeType !== 1) return;
  const el = root as Element;
  fixAttrs(el);
  const parents = new Set<Element>();
  const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
    acceptNode: (x) => (x.nodeType === 1 && (x as Element).matches(SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  for (let n: Node | null = w.nextNode(); n; n = w.nextNode()) {
    if (n.nodeType === 1) fixAttrs(n as Element);
    else if (n.parentElement && (hasCJK((n as Text).data) || orig.has(n as Text))) parents.add(n.parentElement);
  }
  parents.forEach(fixGroup);
}

let started = false;
export function startDomTranslate() {
  if (started || typeof document === 'undefined') return;
  started = true;
  // 调试用：无头检查脚本靠它找漏译
  (globalThis as unknown as { __fenhe?: unknown }).__fenhe = { tr: trForce, missing, zh: (t: Text) => orig.get(t) };
  sweep(document.body);
  const mo = new MutationObserver((recs) => {
    const roots = new Set<Node>();
    for (const r of recs) {
      if (r.type === 'characterData') {
        // 是 Preact 写的（自己写的已在末尾丢掉）：旧账作废。改成空字也算改，不然整句还照旧文译着
        const t = r.target as Text;
        orig.delete(t); mine.delete(t);
        roots.add(t);
      } else if (r.type === 'childList') {
        r.addedNodes.forEach((a) => roots.add(a));
        if (r.removedNodes.length && r.target.nodeType === 1) roots.add(r.target);
      } else if (r.type === 'attributes') {
        const el = r.target as Element, v = el.getAttribute(r.attributeName!);
        if (v && hasCJK(v) && wroteAttr.get(el)?.[r.attributeName!] !== v) fixAttrs(el);
      }
    }
    roots.forEach((n) => { if (n.isConnected) sweep(n); });
    mo.takeRecords(); // 刚才自己写进去的，不必再看一遍
  });
  mo.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  document.title = tr(document.title);
}
