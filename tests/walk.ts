// 照一条走法把任务树从头走到尾，只看树里头的前置、记号、属性和互斥，天下的事一律当作办到了。
import type { Item, Node, Tree } from '../src/engine/tree/model';

export interface Walk { done: Record<string, number>; order: string[]; m: Record<string, number>; flags: Set<string>; items: { node: Node; it: Item }[] }
const passed = (w: Walk, id: string) => id in w.done;
export function holds(w: Walk, expr: string): boolean {
  return expr.split('/').some((any) => any.split('&').every((t0) => {
    const no = t0[0] === '!', t = no ? t0.slice(1) : t0, m = /^([a-z]+)(>=|<=|<|>)(\d+)$/.exec(t);
    const ok = m ? ({ '>=': w.m[m[1]] >= +m[3], '<=': w.m[m[1]] <= +m[3], '<': w.m[m[1]] < +m[3], '>': w.m[m[1]] > +m[3] })[m[2]]! : /^@?[a-z]\d+$/.test(t) ? passed(w, t.replace('@', '')) : w.flags.has(t);
    return no ? !ok : ok;
  }));
}
export const canDo = (w: Walk, n: Node, goals = true) => !(n.id in w.done) && !n.excl.some((e) => e in w.done) && n.req.every((g) => g.some((r) => passed(w, r))) && n.flags.every((k) => w.flags.has(k)) && (n.crisis || n.conds.every((c) => !c.expr || (goals && !!c.goal) || holds(w, c.expr)));
export function take(T: Tree, w: Walk, n: Node, opt: number) {
  w.done[n.id] = opt; w.order.push(n.id);
  const L = [...n.gains, ...(opt >= 0 ? n.opts[opt].items : []), ...(n.crisis ? [] : n.costs)];
  for (const it of L) {
    w.items.push({ node: n, it });
    for (const k of it.flags) w.flags.add(k);
    for (const s of it.text.split('，')) { const x = /^(.+?)(?:支持度)? ([+−])(\d+)$/.exec(s), M = x && T.meters.find((q) => q.name === x[1]); if (x && M) w.m[M.id] = Math.max(0, Math.min(100, w.m[M.id] + (x[2] === '+' ? 1 : -1) * +x[3])); }
  }
  if (opt >= 0) for (const k of n.opts[opt].flags) w.flags.add(k);
}
export const start = (T: Tree): Walk => { const w: Walk = { done: {}, order: [], m: Object.fromEntries(T.meters.map((x) => [x.id, x.start])), flags: new Set(), items: [] }; for (const n of T.nodes) if (n.kind === '志') take(T, w, n, -1); return w; };
/** 沿一条走法走到不能再走 */
export function follow(T: Tree, r: Tree['routes'][number]): Walk {
  const w = start(T);
  for (;;) {
    const n = T.nodes.filter((x) => canDo(w, x) && !(x.excl.length && !(x.id in r.picks))).sort((a, b) => a.vol - b.vol || a.y - b.y || a.x - b.x)[0];
    if (!n) return w;
    let opt = -1;
    if (n.opts.length) { opt = (r.picks[n.id] ?? 1) - 1; if (n.opts[opt]?.need?.expr && !holds(w, n.opts[opt].need!.expr!)) opt = n.opts.findIndex((o) => !o.need?.expr || holds(w, o.need.expr)); }
    take(T, w, n, opt);
  }
}
