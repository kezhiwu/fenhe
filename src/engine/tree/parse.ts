// 任务树的文字 → model.ts 的结构。写法见 docs/任务树写法.md。
import type { OfficeDef, StatKey } from '../../data/offices';
import type { FacId } from '../core/types';
import type { ModKey, Mods } from '../world/mods';
import type { Act, Item, Kind, Need, Node, Tree } from './model';
import { goalCode, verb } from './verbs';
import { condOf, deed, modSeg, typed } from './words';

const KINDS = '志政功事岔劫暗诗终';
const HEAD = new RegExp(`^\\* ([a-z]\\d+) (\\S+) ([${KINDS}]) (\\d+),(\\d+)(?: (.*))?$`);
const names = (s = '') => s.split(',').map((x) => x.trim()).filter(Boolean);
const cut = (s: string) => s.split('|').map((x) => x.trim());
const money = (s: string) => { const m = /^([\d,]+) (万|亿)$/.exec(s)!; return Number(m[1].replace(/,/g, '')) * (m[2] === '亿' ? 10000 : 1); };
/** 各项任务默认要几个月 */
const TIME: Partial<Record<Kind, number>> = { 政: 3, 岔: 3, 终: 4, 诗: 1, 事: 1, 暗: 1 };

/** 「粮食产量 +5%，学识产出 +5%」 */
function modsIn(s: string): Mods {
  const m: Mods = {};
  for (const x of s.split('，')) { const q = modSeg(x); if (!q) throw new Error(`没有这种修正：${x}`); m[q.k as ModKey] = (m[q.k] ?? 0) + q.v; }
  return m;
}
const BY: Record<string, StatKey> = { 统率: 'lead', 武力: 'war', 智略: 'wit', 政务: 'pol' };
/** O 官名 | 看哪样本事 | 修正 | 说明 */
function postLine(l: string): OfficeDef {
  const [name, by, m, note] = cut(l.slice(2));
  return { id: `t_${name}`, name, by: BY[by], mods: modsIn(m), note };
}
/** 只读任务书开头写官职的那几行 */
export const postsIn = (src: string): OfficeDef[] => src.slice(0, src.indexOf('\n== ')).split('\n').map((l) => l.trim()).filter((l) => l.startsWith('O ')).map(postLine);

export function parseTree(src: string, f: FacId): Tree {
  const T: Tree = { id: f, name: '', seal: '', title: '', about: '', color: '', cols: 6, vols: [], nodes: [], by: {}, meters: [], deeds: [], posts: [], routes: [], notes: [], from: {}, starts: {}, takes: [], olds: {} };
  let part = 'tree', n: Node | null = null;
  const oops = (why: string): never => { throw new Error(`任务树 ${f}${n ? ' ' + n.id : ''}：${why}`); };
  /** 「文字{代号；代号}」 */
  const split = (s: string): [string, string | null] => { const m = /^(.*?)\{([^{}]*)\}$/.exec(s.trim()); return m ? [m[1].trim(), m[2].trim()] : [s.trim(), null]; };
  const coded = (code: string): { acts: Act[]; late: Item['late']; bold: boolean; bad?: string } => {
    const out = { acts: [] as Act[], late: [] as NonNullable<Item['late']>, bold: false, bad: undefined as string | undefined };
    for (const c of code.split(/[;；]/).map((x) => x.trim()).filter(Boolean)) {
      const v = verb(c);
      if (typeof v === 'string') { out.bad = v; continue; }
      if (v) { out.acts.push(v); out.bold = true; continue; }
      const d = deed(c, T);
      out.acts.push(...d.acts); out.late.push(...(d.late ?? [])); out.bold ||= !!d.bold; out.bad ??= d.bad;
    }
    return out;
  };
  const item = (s: string, key: string, flags = ''): Item => {
    const [text, code] = split(s), base = { key, flags: names(flags), own: code !== null };
    const t = typed(text);
    if (t) {
      const x = code ? coded(code) : null;
      return { ...base, type: '', text, ...t, ...(x ? { acts: [...(t.acts ?? []), ...x.acts], late: x.late, bold: x.bold, bad: x.bad } : code === '' ? { bad: undefined } : {}) } as Item;
    }
    if (code !== null) return { ...base, type: '', text, ...coded(code) };
    return { ...base, type: '', text, ...deed(text, T) };
  };
  const cond = (s: string): Need => {
    const [body, code] = split(s), m = /^(.*?)：([^：]*)$/.exec(body), text = m ? m[1].trim() : body;
    if (code !== null || m) return { text, own: true, ...(m ? { expr: m[2].trim() } : {}), ...(code !== null ? goalCode(code, text, f) : {}) };
    const r = condOf(body, T);
    return { text: body, expr: r.expr, goal: r.goal && { text: body, test: r.goal.test, prog: r.goal.prog, unit: r.goal.unit, fail: r.goal.fail, land: r.goal.land }, bad: r.bad };
  };
  const mods = (s: string): Mods => { try { return modsIn(s); } catch (e) { return oops((e as Error).message); } };

  for (const raw of src.split('\n')) {
    const l = raw.trim();
    if (!l || l.startsWith('//')) continue;
    if (l.startsWith('@@')) { part = l.slice(2).trim(); n = null; continue; }
    if (part === '走法') {
      const [name, end, picks = ''] = cut(l.slice(2)), p: Record<string, number> = {};
      for (const t of picks.split(/\s+/).filter(Boolean)) { const [k, v] = t.split('='); p[k] = v ? Number(v) : 1; }
      T.routes.push({ name, end, picks: p });
      continue;
    }
    if (part === '收场') { const [key, text] = cut(l.slice(2)), [flag, node] = key.split(':'); T.notes.push({ flag, node, text }); continue; }
    if (part === '开局') { const [year, L = ''] = cut(l), p: Record<string, number> = {}; for (const t of L.split(/\s+/).filter(Boolean)) { const [k, v] = t.split('='); p[k] = v ? Number(v) - 1 : -1; } T.starts[year] = p; continue; }
    // 海外各国的旧事件、旧任务都以「ab_国名_」开头，写一个点代替
    if (part === '旧事') { T.takes.push(...l.split(/\s+/).map((x) => x.replace(/^\./, `ab_${f}_`))); continue; }
    if (part === '旧档') { for (const t of l.split(/\s+/)) { const [k, v] = t.split('='); T.olds[k.replace(/^\./, `ab_${f}_`)] = v; } continue; }
    if (l.startsWith('# ')) {
      const c = cut(l.slice(2));
      [T.id, T.name, T.seal, T.title, T.about, T.color] = c;
      T.cols = Number(c[6]);
      continue;
    }
    // M 编号 | 名 | 初值 | 说明 | 每高出 50 十点的影响 | 做成哪一项以后才有
    if (l.startsWith('M ')) { const [id, name, start, text, m = '', at] = cut(l.slice(2)); T.meters.push({ id, name, start: Number(start), text, mods: m ? mods(m) : {}, modText: m, at: at || undefined }); continue; }
    // A 编号 | 名 | 说明 | 代价 | 效果 | 隔几年 | 锁
    if (l.startsWith('A ')) {
      const [id, name, text, c = '', g = '', years = '1', lock = ''] = cut(l.slice(2));
      T.deeds.push({ id, name, text, costs: c ? c.split('；').map((x, i) => item(x, `c${i}`)) : [], gains: g.split('；').map((x, i) => item(x, `g${i}`)), years: Number(years), locked: lock === '锁' });
      continue;
    }
    if (l.startsWith('O ')) { T.posts.push(postLine(l)); continue; }
    if (l.startsWith('S ')) { const [seal, name, text] = cut(l.slice(2)); T.keep = { seal, name, text }; continue; }
    if (l.startsWith('== ')) { const [no, name, years, line] = cut(l.slice(3)); T.vols.push({ no, name, years, line }); n = null; continue; }
    const h = HEAD.exec(l);
    if (h) {
      const kind = h[3] as Kind, vol = T.vols.length - 1;
      n = { id: h[1], name: h[2], kind, x: Number(h[4]), y: vol * 100 + Number(h[5]), vol, desc: '', req: [], flags: [], excl: [], conds: [], opts: [], gains: [], costs: [], keeps: [], crisis: kind === '劫', hidden: kind === '暗', final: false, time: TIME[kind] ?? 0, coin: 0, grain: 0, onset: [], skipFlags: [] };
      let rest = h[6] ?? '';
      rest = rest.replace(/ ?钱 ([\d,]+ [万亿])/, (_, c) => { n!.coin = money(c); return ''; }).replace(/ ?粮 ([\d,]+) 万斛/, (_, c) => { n!.grain = Number(c.replace(/,/g, '')); return ''; });
      for (const t of rest.split(/\s+/).filter(Boolean)) {
        if (t[0] === '^') n.excl = t.slice(1).split(',');
        else if (t[0] === '@') n.img = t.slice(1);
        else if (t[0] === '!') n.flags.push(...t.slice(1).split(','));
        else if (t[0] === '<') for (const g of t.slice(1).split(',')) g[0] === '!' ? n.flags.push(g.slice(1)) : n.req.push(g.split('/'));
        else if (/^T\d+$/.test(t)) n.time = Number(t.slice(1));
        else if (/^Y\d+$/.test(t)) n.from = Number(t.slice(1));
        else if (t === '危') n.crisis = true;
        else if (/^[史演想]\d*$/.test(t)) { n.src = t[0] as '史'; n.year = t.slice(1); }
        else if (t[0] !== '~') oops(`看不懂「${t}」`);
      }
      if (n.crisis) n.term = { months: 12, hold: false };
      if (T.by[n.id]) oops('编号重复');
      T.nodes.push(n); T.by[n.id] = n;
      continue;
    }
    if (!n) { oops(`「${l}」不在任何一项里`); break; }
    const body = l.slice(1).trim(), N: Node = n;
    if (l[0] === '"') N.desc = body;
    else if (l[0] === '?') N.conds.push(cond(body));
    // = 什么情形下略过 | 略过时仍算有的记号
    else if (l[0] === '=') { const [c, k] = cut(body); N.skip = cond(c); N.skipFlags = names(k); }
    else if (l[0] === '+' || l[0] === '-') { const [text, flags] = cut(body), L = l[0] === '+' ? N.gains : N.costs; L.push(item(text, (l[0] === '+' ? 'g' : 'c') + L.length, flags)); }
    else if (l[0] === '&') N.keeps.push(body);
    // ! 几个月 守|成 | 危机一开始就落下来的事
    else if (l[0] === '!') { const [t, on = ''] = cut(body), m = /^(\d+)(?: (守|成))?$/.exec(t); if (!m) oops(`看不懂「${l}」`); else { N.term = { months: Number(m[1]), hold: m[2] === '守' }; N.onset = on ? on.split('；').map((x, i) => item(x, `s${i}`)) : []; } }
    else if (/^\d /.test(l)) {
      const [text, then, flags, need] = cut(l.slice(2)), k = N.opts.length;
      N.opts.push({ text, items: then.split('；').map((x, i) => item(x, `o${k}_${i}`)), flags: names(flags), need: need ? cond(need) : undefined });
    } else oops(`看不懂「${l}」`);
  }
  // 最后一卷里的结局是最终结局，之前各卷的是路线结局
  for (const x of T.nodes) x.final = x.kind === '终' && x.vol === T.vols.length - 1;
  for (const x of T.nodes) {
    for (const g of [...x.gains, ...x.costs]) for (const k of g.flags) (T.from[k] ??= []).push({ id: x.id, opt: -1 });
    x.opts.forEach((o, i) => { for (const k of o.flags) (T.from[k] ??= []).push({ id: x.id, opt: i }); });
    for (const k of x.skipFlags) (T.from[k] ??= []).push({ id: x.id, opt: -3 });
  }
  return T;
}
