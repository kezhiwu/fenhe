// 任务树的英文。中文写在 data/trees/，英文写在 i18n/en/trees/<国>.txt，scripts/tree-en.cjs 把它们对齐，
// 压成 trees.gen.json：一棵树一列，次序就是 treeWords 列出来的次序。只有单写的文字要译，现成的说法（“赋税收入 +5%”）走模板。
import type { Item, Need, Tree } from '../engine/tree/model';
import { treeOf } from '../engine/tree';
import EN_TREES from './trees.gen.json';
import { learn } from './tr';

/** 英文稿里的一行：开头的记号，属于哪一项，有哪几段字 */
export interface Row { mark: string; at: string; zh: string[] }
const said = (it: Item) => [...(it.name ? [it.name] : []), ...(it.own ? [it.text] : [])];
const own = (c?: Need) => (c?.own ? [c.text] : []);
export function treeWords(T: Tree): Row[] {
  const out: Row[] = [], row = (mark: string, at: string, zh: string[]) => { if (zh.length) out.push({ mark, at, zh }); };
  row('#', '', [T.about]);
  for (const m of T.meters) row('M', m.id, [m.name, m.text]);
  for (const d of T.deeds) row('A', d.id, [d.name, d.text, ...[...d.costs, ...d.gains].flatMap(said)]);
  for (const o of T.posts) row('O', o.id, [String(o.name), o.note ?? '']);
  if (T.keep) row('S', '', [T.keep.name, T.keep.text]);
  T.vols.forEach((v, i) => {
    row('==', v.no, [v.name, v.line, ...(/[㐀-鿿]/.test(v.years) ? [v.years] : [])]);
    for (const n of T.nodes) {
      if (n.vol !== i) continue;
      row('*', n.id, [n.name]);
      row('"', n.id, [n.desc]);
      for (const c of n.conds) row('?', n.id, own(c));
      row('=', n.id, own(n.skip));
      n.opts.forEach((o, k) => row(String(k + 1), n.id, [o.text, ...o.items.flatMap(said), ...own(o.need)]));
      for (const it of n.gains) row('+', n.id, said(it));
      for (const it of n.costs) row('-', n.id, said(it));
      row('!', n.id, n.onset.flatMap(said));
      for (const k of n.keeps) row('&', n.id, [k]);
    }
  });
  for (const v of T.notes) row('V', v.flag, [v.text]);
  return out;
}
const known = new Set<string>();
/** 英文界面开局时，把玩家这一家的任务树译文登记进去 */
export function learnTree(f: string) {
  const en = (EN_TREES as Record<string, string[]>)[f];
  if (!en || known.has(f)) return;
  known.add(f);
  learn(treeWords(treeOf(f)).flatMap((r) => r.zh), en);
}
/** 走模板的那些现成说法，照界面上显示的样子：逗号处断开。检查译文用 */
export function treeAuto(T: Tree): string[] {
  const out: string[] = [], put = (s?: string) => { if (s) out.push(...s.split('，')); };
  const it = (L: Item[]) => { for (const x of L) { if (!x.own) put(x.text); for (const l of x.late ?? []) put(l.text); } };
  const need = (c?: Need) => { if (c && !c.own) put(c.text); };
  for (const m of T.meters) put(m.modText);
  for (const d of T.deeds) { it(d.costs); it(d.gains); }
  for (const n of T.nodes) { n.conds.forEach(need); need(n.skip); it(n.gains); it(n.costs); it(n.onset); for (const o of n.opts) { it(o.items); need(o.need); } }
  return [...new Set(out)];
}
