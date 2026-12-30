// 任务树怎么走：哪一项锁着、哪一项能推行、推行到几成、危机守没守住、做成以后落下什么。
// 一家只有一套（index.ts 的 treeOf）。政令一次推行一项；目标达成即成；事件到时候送到案前；危机到期定成败。
// 这里不引用 events.ts、pace.ts（那边要引用这边）：要送到案前的事放进 st.pending，由 clock.ts 排日子。
import { dropMods } from '../core/memo';
import type { FacId, GameEvent, GameState } from '../core/types';
import { absDay, allied, county, DAYS, log, yearOf } from '../core/util';
import { claim } from '../world/evkit';
import { seats } from '../world/facts';
import { cname } from '../world/goals';
import { hash } from '../world/map';
import { addBuff, mod, type ModKey, type Mods } from '../world/mods';
import { end } from '../realm/closing';
import { wise } from './acts';
import { treeOf } from '.';
import type { Deed, Item, Meter, Need, Node, Tree, TreeState } from './model';

export const MONTH = 30;
/** 跑局测试时，这一家的任务由外头代为推行 */
const HAND = { f: '' };
/** 电脑诸侯得的永久修正打几折：它们不必操心别的，全额会越滚越大 */
const AI_SHARE = 0.6;

// ———————— 起步 ————————
const blank = (T: Tree): TreeState => ({ id: T.id, done: {}, at: {}, order: [], m: Object.fromEntries(T.meters.map((x) => [x.id, x.start])), run: null, due: {}, risk: {}, later: [], acts: {} });
/** 开局：头一项已经在身上；这个剧本开始以前就走过的几项也算做成，只给长久的好处，不重复发钱发人 */
export function initTree(st: GameState, f: FacId, fresh = true): TreeState {
  const F = st.facs[f], T = treeOf(f), S = (F.tree = blank(T));
  const y0 = Object.keys(T.starts).map(Number).filter((y) => y <= yearOf(st.t0)).sort((a, b) => b - a)[0], early = y0 === undefined ? {} : T.starts[y0];
  for (const n of T.nodes) if (n.kind === '志') settle(st, f, n, -1, fresh && !(n.id in early) ? 'full' : 'past');
  for (const [id, opt] of Object.entries(early)) { const n = T.by[id]; if (n && !(id in S.done)) settle(st, f, n, opt, 'past'); }
  if (T.plain && fresh) for (const id of F.missions) if (T.by[id] && !(id in S.done)) settle(st, f, T.by[id], -1, 'past');
  meterMods(st, f);
  return S;
}
/** 旧存档没有这一棵：照剧本起步，旧任务书里做过的对应着算进来，换掉旧的加成 */
export function treeState(st: GameState, f: FacId): TreeState {
  const F = st.facs[f], T = treeOf(f);
  if (F.tree && F.tree.id === T.id) return F.tree;
  const S = initTree(st, f, false);
  for (const id of F.missions ?? []) {
    for (const to of (T.olds[id] ?? '').split(',').filter(Boolean)) {
      const [k, v] = to.split('.'), n = T.by[k];
      if (n && !(k in S.done)) settle(st, f, n, v ? Number(v) - 1 : n.opts.length ? 0 : -1, 'past');
      F.buffs = F.buffs.filter((b) => b.id !== `m_${id}`);
    }
  }
  F.buffs = F.buffs.filter((b) => b.id !== 'fengtianzi'); // 旧「奉迎天子」单用的编号
  dropMods(F);
  return S;
}

// ———————— 看 ————————
export type Status = 'done' | 'fail' | 'skip' | 'run' | 'risk' | 'open' | 'aim' | 'locked' | 'out';
/** way：前置都齐了的那几项（条件够不够另说） */
export interface View { T: Tree; S: TreeState; st: GameState; f: FacId; flags: Set<string>; status: Record<string, Status>; way: Set<string> }
export interface Line { text: string; ok: boolean; kind: 'node' | 'pick' | 'year' | 'goal' | 'tree'; prog?: [number, number]; unit?: string }

/** 完成一项时实际生效的条目。opt 是选了第几项；危机没守住记为 −2，略过记为 −3 */
const given = (n: Node, opt: number): Item[] => (opt === -3 ? [] : [...(opt !== -2 ? n.gains : []), ...(opt >= 0 ? n.opts[opt]?.items ?? [] : []), ...(!n.crisis || opt === -2 ? n.costs : [])]);
/** 走过的路上攒下的记号。做成一项才会多几个，做没做新的看 order 长没长 */
const FLAGS = new WeakMap<TreeState, { n: number; out: Set<string> }>();
function flagsOf(T: Tree, S: TreeState): Set<string> {
  const hit = FLAGS.get(S);
  if (hit?.n === S.order.length) return hit.out;
  const out = new Set<string>();
  FLAGS.set(S, { n: S.order.length, out });
  for (const id of S.order) { const n = T.by[id], o = S.done[id]; if (!n) continue; if (o === -3) for (const k of n.skipFlags) out.add(k); for (const it of given(n, o)) for (const k of it.flags) out.add(k); if (o >= 0) for (const k of n.opts[o]?.flags ?? []) out.add(k); }
  return out;
}
/** 条件式里的一项。k：num 比属性的数，done 看哪一项做过没有，flag 看有没有这个记号 */
interface Term { no: boolean; k: 'num' | 'done' | 'flag'; id: string; op: string; n: number }
const TERMS = new Map<string, Term[][]>();
/** 条件式：& 是都要，/ 是有一样就行；face>=50 看属性，@a1 或 a1 看做过没有，其余是记号。同一个式子只拆一次 */
function termsOf(expr: string): Term[][] {
  let L = TERMS.get(expr);
  if (!L) TERMS.set(expr, (L = expr.split('/').map((any) => any.split('&').map((t0): Term => {
    const no = t0[0] === '!', t = no ? t0.slice(1) : t0, m = /^([a-z]+)(>=|<=|<|>)(\d+)$/.exec(t);
    if (m) return { no, k: 'num', id: m[1], op: m[2], n: Number(m[3]) };
    if (t[0] === '@') return { no, k: 'done', id: t.slice(1), op: '', n: 0 };
    return { no, k: /^[a-z]\d+$/.test(t) ? 'done' : 'flag', id: t, op: '', n: 0 };
  }))));
  return L;
}
const cmp = (x: number, op: string, n: number) => (op === '>=' ? x >= n : op === '<=' ? x <= n : op === '<' ? x < n : x > n);
const holds = (v: Pick<View, 'S' | 'flags'>, expr: string): boolean =>
  termsOf(expr).some((all) => all.every((t) => t.no !== (t.k === 'num' ? cmp(v.S.m[t.id] ?? 0, t.op, t.n) : t.k === 'done' ? did(v.S, t.id) : v.flags.has(t.id))));
/** 做成过（危机没守住的不算） */
export const did = (S: TreeState, id: string) => (S.done[id] ?? -2) >= -1;
const seen = (S: TreeState, id: string) => id in S.done;
const testNeed = (v: View, c: Need) => (c.expr || c.goal ? (!!c.expr && holds(v, c.expr)) || !!c.goal?.test(v.st, v.f) : true);
/** 这样属性眼下有没有 */
export const meterOn = (S: TreeState, m: Meter) => !m.at || did(S, m.at);

/** 前置里的危机，熬过去了就算，守没守住都能往下走；略过的也算 */
const passed = (T: Tree, S: TreeState, id: string) => did(S, id) || S.done[id] === -3 || (seen(S, id) && !!T.by[id]?.crisis);
/** 哪些项再也走不到了 */
function lostOnes(T: Tree, S: TreeState, flags: Set<string>, st: GameState, f: FacId) {
  const got = new Map<string, boolean>();
  const lost = (id: string): boolean => {
    if (seen(S, id)) return S.done[id] < -1;
    const hit = got.get(id);
    if (hit !== undefined) return hit;
    got.set(id, false); // 绕回来的先当走得到
    const n = T.by[id];
    if (!n) return true;
    const gone = (k: string) => !flags.has(k) && (T.from[k] ?? []).every((s) => seen(S, s.id) || lost(s.id));
    const never = (t: Term) => !t.no && t.k !== 'num' && (t.k === 'done' ? lost(t.id) : gone(t.id));
    const x = n.excl.some((e) => seen(S, e)) || n.req.some((g) => g.every((r) => !did(S, r) && (seen(S, r) ? !passed(T, S, r) : lost(r)))) || n.flags.some(gone)
      || n.conds.some((c) => (c.expr || c.goal?.fail) && (!c.expr || termsOf(c.expr).every((all) => all.some(never))) && (!c.goal || !!c.goal.fail?.(st, f)));
    got.set(id, x);
    return x;
  };
  return lost;
}
/** 前置逐条列出，是否已经满足 */
export function linesOf(v: View, n: Node): Line[] {
  const { T, S, flags, st, f } = v;
  const by = (k: string) => {
    const from: Record<string, number[]> = {};
    for (const s of T.from[k] ?? []) if (s.opt > -3) (from[s.id] ??= []).push(s.opt);
    return Object.entries(from).map(([id, o]) => `「${T.by[id].name}」` + (o[0] < 0 ? '' : `选择“${o.map((i) => T.by[id].opts[i].text).join('”或“')}”`)).join('或');
  };
  const told = n.flags.map((k) => [...new Set((T.from[k] ?? []).map((s) => s.id))]).filter((a) => a.length === 1).flat();
  const out: Line[] = [];
  for (const g of n.req) if (!(g.length === 1 && told.includes(g[0]))) out.push({ kind: 'node', text: g.map((x) => `「${T.by[x]?.name ?? x}」`).join('或'), ok: g.some((x) => passed(T, S, x)) });
  for (const k of n.flags) out.push({ kind: 'pick', text: by(k), ok: flags.has(k) });
  if (n.from !== undefined) out.push({ kind: 'year', text: `${n.from} 年以后`, ok: yearOf(st.turn) >= n.from });
  for (const c of n.conds) {
    const ok = testNeed(v, c);
    out.push({ kind: c.expr ? 'tree' : 'goal', text: c.text, ok, prog: ok ? undefined : c.goal?.prog?.(st, f), unit: c.goal?.unit });
  }
  return out;
}
/** 前置、记号、年份都齐了：轮得到这一项（条件够不够另说） */
const due = (T: Tree, S: TreeState, flags: Set<string>, y: number, n: Node) => n.req.every((g) => g.some((x) => passed(T, S, x))) && n.flags.every((k) => flags.has(k)) && (n.from === undefined || y >= n.from);
export function view(st: GameState, f: FacId): View {
  const S = treeState(st, f), T = treeOf(f), flags = flagsOf(T, S), v: View = { T, S, st, f, flags, status: {}, way: new Set() }, lost = lostOnes(T, S, flags, st, f), y = yearOf(st.turn);
  for (const n of T.nodes) {
    const id = n.id;
    if (seen(S, id)) { v.status[id] = S.done[id] === -2 ? 'fail' : S.done[id] === -3 ? 'skip' : 'done'; continue; }
    if (S.run?.id === id) { v.status[id] = 'run'; continue; }
    if (S.risk[id]) { v.status[id] = 'risk'; continue; }
    if (lost(id)) { v.status[id] = 'out'; continue; }
    if (!due(T, S, flags, y, n)) { v.status[id] = 'locked'; continue; }
    v.way.add(id);
    if (n.crisis) { v.status[id] = 'open'; continue; } // 危机的条件是期内要守住的，不是开头的门槛
    v.status[id] = n.conds.every((c) => testNeed(v, c)) ? 'open' : n.kind === '功' ? 'aim' : 'locked';
  }
  return v;
}
/** 隐藏的那几项，露面以前不画出来 */
export const shown = (v: View, n: Node) => !n.hidden || !['locked', 'out', 'skip'].includes(v.status[n.id]);
/** 轮到了，可是它说的事已经无从发生：记作略过，后面的照常 */
function pass(st: GameState, f: FacId, v: View): boolean {
  const L = v.T.nodes.filter((n) => n.skip && v.way.has(n.id) && testNeed(v, n.skip));
  for (const n of L) {
    settle(st, f, n, -3, 'past');
    unask(st, f, n.id);
    if (f === st.player) log(st, `任务略过：「${n.name}」（${n.skip!.text}）`);
  }
  return L.length > 0;
}

// ———————— 做 ————————
/** 要占着「推行」那个位子的：政、岔、诗、终，以及要花钱或要好几个月的事 */
export const slotted = (n: Node) => !n.crisis && (n.kind === '政' || n.kind === '岔' || n.kind === '诗' || n.kind === '终' || ((n.kind === '事' || n.kind === '暗') && (n.coin > 0 || n.grain > 0 || n.time >= 3)));
const short: Record<string, string> = { coin: '钱', grain: '粮', manpower: '兵源', horse: '战马', iron: '铁', prestige: '名望', legit: '大义', sci: '学识' };
/** 付不付得起；付不起的说缺什么 */
function lackOf(st: GameState, f: FacId, items: Item[]): string | null {
  const F = st.facs[f], sum: Record<string, number> = {};
  for (const it of items) for (const [k, n] of it.pay ?? []) sum[k] = (sum[k] ?? 0) + n;
  for (const [k, n] of Object.entries(sum)) if ((F[k as 'coin'] ?? 0) < n) return `${short[k]}不足`;
  return null;
}
export function whyOpt(v: View, n: Node, i: number): string | null {
  const o = n.opts[i];
  if (!o) return null;
  if (o.need && !testNeed(v, o.need)) return `须${o.need.text}`;
  return lackOf(v.st, v.f, o.items);
}
/** 为什么还不能推行 */
export function whyStart(v: View, n: Node, opt = -1): string | null {
  const s = v.status[n.id], F = v.st.facs[v.f];
  if (s !== 'open') return s === 'locked' ? '前置任务或条件尚未满足' : s === 'aim' ? '条件尚未达成' : '不可推行';
  if (v.S.run) return `正在推行「${v.T.by[v.S.run.id]?.name ?? ''}」`;
  if (F.coin < n.coin) return '钱不足';
  if (F.grain < n.grain) return '粮不足';
  return opt >= 0 ? whyOpt(v, n, opt) : null;
}
/** 开始推行；不占位子的（事件）就此裁定 */
export function startNode(st: GameState, f: FacId, id: string, opt = -1, auto = false): boolean {
  const v = view(st, f), n = v.T.by[id];
  if (!n || v.status[id] !== 'open' || n.crisis || n.kind === '功') return false;
  if (n.opts.length && (opt < 0 || whyOpt(v, n, opt))) return false;
  if (!slotted(n)) { finish(st, f, n, opt, auto); return true; }
  if (whyStart(v, n, opt)) return false;
  st.facs[f].coin -= n.coin; st.facs[f].grain -= n.grain;
  v.S.run = { id, opt, days: 0, need: Math.max(1, n.time) * MONTH };
  delete v.S.due[id];
  unask(st, f, id);
  return true;
}
/** 停下来：花掉的退一半 */
export function stopNode(st: GameState, f: FacId, back = 0.5) {
  const S = treeState(st, f), n = S.run && treeOf(f).by[S.run.id];
  if (!S.run) return;
  if (n) { st.facs[f].coin += Math.round(n.coin * back); st.facs[f].grain += Math.round(n.grain * back); }
  S.run = null;
}
/** 案前那件事已经在任务书里定了，或再也轮不到了：撤下 */
const unask = (st: GameState, f: FacId, id: string) => { if (f === st.player) st.pending = st.pending.filter((e) => !(e.def === 'tree' && e.data?.node === id && !e.data.fin)); };

/** full：照单全收；past：开局以前的事，只给长久的；ai：电脑诸侯，搅动天下的那几样略过 */
type Way = 'full' | 'past' | 'ai';
function land(st: GameState, f: FacId, n: Node, items: Item[], way: Way, note: string[]) {
  const F = st.facs[f], S = F.tree!;
  for (const it of items) {
    if (it.mods && Object.keys(it.mods).length && !(way === 'past' && it.type === '限时')) addBuff(st, F, `t:${n.id}:${it.key}`, it.name ?? n.name, way === 'ai' ? scale(it.mods) : it.mods, it.turns);
    if (way === 'ai' && it.bold) continue;
    if (way === 'past' && it.type !== '宣称' && it.type !== '解锁' && !isMeter(it, treeOf(f))) continue;
    for (const a of it.acts) a(st, f, n, note);
    if (way !== 'past') it.late?.forEach((l, i) => S.later.push({ at: absDay(st) + l.months * MONTH, node: n.id, key: it.key, i }));
  }
}
const isMeter = (it: Item, T: Tree) => T.meters.some((m) => it.text.startsWith(m.name));
const scale = (m: Mods): Mods => Object.fromEntries((Object.entries(m) as [ModKey, number][]).map(([k, v]) => [k, v * AI_SHARE]));
/** 记下这一项，并把效果落到实处 */
function settle(st: GameState, f: FacId, n: Node, opt: number, way: Way): string[] {
  const S = st.facs[f].tree!, note: string[] = [];
  S.done[n.id] = opt; S.at[n.id] = absDay(st); S.order.push(n.id);
  delete S.due[n.id]; delete S.risk[n.id];
  if (S.run?.id === n.id) S.run = null;
  if (!(way === 'ai' && opt === -2)) land(st, f, n, given(n, opt), way, note); // 电脑诸侯没熬过去的，不另加罚
  meterMods(st, f);
  return note;
}
/** 属性高低带来的影响：每离 50 十点算一份 */
function meterMods(st: GameState, f: FacId) {
  const F = st.facs[f], T = treeOf(f), S = F.tree;
  if (!S) return;
  for (const m of T.meters) {
    if (!Object.keys(m.mods).length || !meterOn(S, m)) continue;
    const k = Math.trunc(((S.m[m.id] ?? m.start) - 50) / 10), id = `t:m:${m.id}`;
    if (k) addBuff(st, F, id, `${m.name} ${Math.round(S.m[m.id] ?? m.start)}`, Object.fromEntries((Object.entries(m.mods) as [ModKey, number][]).map(([a, b]) => [a, b * k])));
    else if (F.buffs.some((b) => b.id === id)) { F.buffs = F.buffs.filter((b) => b.id !== id); dropMods(F); }
  }
}

const ask = (st: GameState, n: Node, e: Omit<GameEvent, 'id' | 'def'>, soon = true) => st.pending.push({ id: 't' + st.nextId++, def: 'tree', soon, ...e, data: { node: n.id, img: n.img ?? '', kind: n.kind, src: n.src ?? '', ...e.data } });
const words = (L: Item[]) => L.map(lineOf);
/** 一条奖励写成一行字 */
const lineOf = (it: Item) => (it.type === '永久' ? `永久修正「${it.name}」：${it.text}` : it.type === '限时' ? `${it.turns! / 4} 年内「${it.name}」：${it.text}` : it.type ? `${it.type}：${it.text}` : it.text);

/** 做成了：玩家要看到一扇窗，说清得了什么。auto：由电脑代为拿主意（跑局时玩家那一家也归电脑） */
function finish(st: GameState, f: FacId, n: Node, opt: number, auto = false) {
  const me = f === st.player && !auto, way: Way = me ? 'full' : 'ai', T = treeOf(f);
  unask(st, f, n.id);
  const note = settle(st, f, n, opt, way);
  drop(st, f);
  if (!me) return;
  log(st, opt === -2 ? `任务失败：「${n.name}」` : `任务完成：「${n.name}」${opt >= 0 && n.opts.length > 1 ? `（${n.opts[opt].text}）` : ''}`);
  if (n.final) { end(st, 'tree', true, n.name, n.desc); st.over!.node = n.id; return; }
  if (n.kind === '终') { ask(st, n, { title: n.name, body: n.desc, options: [{ id: 'ok', label: '继续', effects: [...words(n.gains), ...words(n.costs), ...note] }], data: { fin: 1, end: 1, vol: T.vols.length - 1 } }); return; }
  // 案前裁定过的事不再复述一遍，来了什么人、出了什么事才说
  if (n.opts.length && !slotted(n) && !note.length) return;
  ask(st, n, {
    title: n.name, body: opt === -2 ? `${n.desc}
期限已到，条件未能满足。` : n.desc + (n.keeps.length ? `\n${n.keeps.join('\n')}` : ''),
    options: [{ id: 'ok', label: opt === -2 ? '接受后果' : '知悉', effects: [...words(given(n, opt)), ...note] }], data: { fin: 1, bad: opt === -2 ? 1 : 0 },
  });
}
/** 走了这一条，别的几条就此作罢：正在推行的停下，案前等着裁定的撤下，熬着的危机收场 */
function drop(st: GameState, f: FacId) {
  const v = view(st, f);
  if (v.S.run && dead(v, v.T.by[v.S.run.id])) stopNode(st, f, 1);
  for (const id of Object.keys(v.S.due)) if (v.status[id] === 'out' || seen(v.S, id)) { delete v.S.due[id]; unask(st, f, id); }
}
/** 推行着的这一项还做不做得成 */
const dead = (v: View, n?: Node) => !n || n.excl.some((e) => seen(v.S, e)) || n.conds.some((c) => !!c.goal?.fail?.(v.st, v.f));
/** 条件眼下不够：停着等，够了接着走 */
const heldUp = (v: View, n: Node) => n.conds.filter((c) => !testNeed(v, c));

// ———————— 日子 ————————
/** 有正在推行的、正熬着的、埋下待发的，才要一天天看着 */
const busy = (S: TreeState) => !!S.run || S.later.length > 0 || Object.keys(S.risk).length > 0;
interface TreeBeat { moved: boolean; ready: string[] }
/** 往前走 step 天。玩家每天一次，电脑十天一次，按季走的局一季一次 */
function treeDay(st: GameState, f: FacId, step = 1, auto = false): TreeBeat {
  const out: TreeBeat = { moved: false, ready: [] }, F = st.facs[f];
  if (!F?.alive || F.court) return out;
  const S = treeState(st, f), T = treeOf(f), now = absDay(st), me = f === st.player && !auto;
  talents(st, f, now, step);
  if (!me && !busy(S)) return out;
  for (const l of S.later.filter((x) => x.at <= now)) { // 早先埋下的，到了日子
    const n = T.by[l.node], it = n && [...n.gains, ...n.costs, ...n.opts.flatMap((o) => o.items), ...n.onset].find((x) => x.key === l.key), x = it?.late?.[l.i], note: string[] = [], before = JSON.stringify([F.prestige, F.legit, F.coin, F.sci, F.buffs.length]);
    if (x) for (const a of x.acts) a(st, f, n, note);
    if (me && x && n && (note.length || before !== JSON.stringify([F.prestige, F.legit, F.coin, F.sci, F.buffs.length]))) ask(st, n, { title: n.name, body: x.text.replace(/^[^。]*$/, '$&。'), options: [{ id: 'ok', label: '知悉', effects: note.length ? note : [x.text] }], data: { fin: 1, late: 1 } });
    out.moved = true;
  }
  S.later = S.later.filter((x) => x.at > now);
  let v = view(st, f);
  while (pass(st, f, v)) { out.moved = true; v = view(st, f); }
  for (const [id, r] of Object.entries(S.risk)) {
    const n = T.by[id];
    if (!n) { delete S.risk[id]; continue; }
    const ok = n.conds.every((c) => testNeed(v, c));
    if (ok && !n.term?.hold) finish(st, f, n, -1, auto); else if (now >= r.till) finish(st, f, n, ok ? -1 : -2, auto); else continue;
    out.moved = true; v = view(st, f);
  }
  if (S.run) {
    const n = T.by[S.run.id];
    if (dead(v, n)) {
      const why = n?.conds.find((c) => c.goal?.fail?.(st, f))?.text;
      stopNode(st, f, 1);
      if (n && me) { log(st, `任务中止：「${n.name}」`); ask(st, n, { title: n.name, body: `“${why ?? '前置条件'}”已无法达成，此项任务中止，所耗钱粮如数退还。`, options: [{ id: 'ok', label: '知悉', effects: [] }], data: { fin: 1, bad: 1 } }); }
      out.moved = true;
    } else if (!heldUp(v, n).length) { S.run.days += step; if (S.run.days >= S.run.need) { finish(st, f, n, S.run.opt, auto); out.moved = true; } }
  }
  if (!me) return out;
  if (out.moved) v = view(st, f);
  for (const n of T.nodes) {
    if (v.status[n.id] !== 'open') continue;
    if (n.kind === '功') { finish(st, f, n, -1); out.moved = true; continue; }
    if (slotted(n)) continue;
    const due = dueOf(st, S, n);
    if (due < 0 || now < due) continue;
    if (n.crisis) begin(st, f, n); else if (n.opts.length) { S.due[n.id] = -1; choice(st, v, n); } else finish(st, f, n, -1);
    out.moved = true;
  }
  // 有的条件是攒出来的（钱粮、名望、民心），没有哪一刻算“发生了什么”，隔十来天看一眼
  if (out.moved || !S.told || now % 10 < step) out.ready = ready(st, f);
  return out;
}
/** “每年来投人物 +1”：一年一回，各家各有日子 */
function talents(st: GameState, f: FacId, now: number, step: number) {
  const off = Math.floor(hash(`${f}talent`) * 360), y = (d: number) => Math.floor((d - off) / 360), n = y(now) > y(now - step) ? Math.round(mod(st, st.facs[f], 'talent')) : 0;
  if (n <= 0) return;
  const note: string[] = [];
  wise(st, f, n, note);
  if (f === st.player) for (const t of note) log(st, t.replace(/。$/, ''));
}
/** 各家的任务今天走到哪里：玩家每天看，电脑十天一看，各有各的日子。交回玩家这边的动静 */
export function treeTick(st: GameState, day: number, aiAll = false): TreeBeat {
  let mine: TreeBeat = { moved: false, ready: [] };
  for (const F of Object.values(st.facs)) {
    if (!F.alive) continue;
    if (F.id === HAND.f || (F.id === st.player && !aiAll)) mine = treeDay(st, F.id);
    else if (!st.tutorial && F.tree && busy(F.tree) && day % 10 === Math.floor(hash(F.id) * 10)) treeDay(st, F.id, 10, true);
  }
  return mine;
}
/** 轮到这一项的那天就定下哪天送到案前 */
const dueOf = (st: GameState, S: TreeState, n: Node) => (S.due[n.id] ??= Math.max(calm(st, n), absDay(st) + Math.max(n.crisis ? 1 : 0, n.time) * MONTH - (n.crisis ? 20 : 0)));
/** 开局头八个月容人喘口气：不是史书定在今年的危机，挪到其后 */
const calm = (st: GameState, n: Node) => (n.crisis && (parseInt(n.year ?? '') || (n.from ?? 0)) < yearOf(st.t0) ? (st.t0 - 1) * DAYS + 8 * MONTH : 0);
/** 危机来了。auto：电脑诸侯一样要熬满期限，只是不另加开头那几样折损 */
function begin(st: GameState, f: FacId, n: Node, auto = false) {
  const S = st.facs[f].tree!, now = absDay(st), months = Number(st.flags[`term_${f}_${n.id}`] ?? n.term!.months), note: string[] = [];
  delete S.due[n.id];
  S.risk[n.id] = { from: now, till: now + months * MONTH, seats: seats(st, f) };
  if (auto) return;
  land(st, f, n, n.onset, 'full', note);
  meterMods(st, f);
  log(st, `危机：「${n.name}」`);
  ask(st, n, { title: n.name, body: n.desc, options: [{ id: 'ok', label: '知悉', effects: [`${n.term!.hold ? '须坚持' : '须达成'}：${n.conds.map((c) => c.text).join('；')}`, `期限：${months} 个月`, ...words(n.onset), ...note] }], data: { fin: 1, risk: 1 } });
}
/** 一件要拿主意的事送到案前 */
function choice(st: GameState, v: View, n: Node) {
  ask(st, n, { title: n.name, body: n.desc, options: n.opts.map((o, i) => ({ id: String(i), label: o.text, effects: words([...n.gains, ...o.items, ...n.costs]), disabled: whyOpt(v, n, i) ?? undefined })) }, false);
}
/** 案前的裁定（events.ts 的 chooseEvent 转过来） */
export function answer(st: GameState, ev: GameEvent, opt: string) {
  if (ev.data?.end && opt === 'end') { const x = treeOf(st.player).by[String(ev.data.node)]; end(st, 'tree', true, x.name, x.desc); st.over!.node = x.id; return; }
  if (ev.data?.fin) return;
  const f = st.player, n = treeOf(f).by[String(ev.data?.node)], v = view(st, f);
  if (n && !seen(v.S, n.id)) finish(st, f, n, Number(opt));
}
/** 刚刚凑齐前置、还没提醒过的，只说要玩家动手推行的 */
function ready(st: GameState, f: FacId): string[] {
  const v = view(st, f), open = v.T.nodes.filter((n) => v.status[n.id] === 'open' && slotted(n)).map((n) => n.id), was = v.S.told;
  v.S.told = open;
  aims(st, v);
  return was ? open.filter((id) => !was.includes(id)).map((id) => v.T.by[id].name) : [];
}
/** 轮到了的目标，要拿的那几处地方有了名分 */
function aims(st: GameState, v: View) {
  const F = st.facs[v.f];
  for (const n of v.T.nodes) {
    if (v.status[n.id] !== 'aim' && !(v.status[n.id] === 'locked' && n.req.length && n.req.every((g) => g.some((x) => passed(v.T, v.S, x))))) continue;
    const juns = n.conds.flatMap((c) => (c.goal?.land && !testNeed(v, c) ? c.goal.land(st, v.f) : [])).map((id) => county(st, id)).filter((c) => c && c.owner !== 'none' && !allied(st, v.f, c.owner)).map((c) => c.jun);
    if (juns.length && !juns.every((j) => F.claims.includes(j))) claim(st, v.f, juns);
  }
}

// ———————— 日常行动 ————————
export function whyDeed(st: GameState, f: FacId, d: Deed): string | null {
  const S = treeState(st, f);
  if (d.locked && !st.flags[`deed_${d.name}_${f}`]) return '尚未由任务解锁';
  const last = S.acts[d.id];
  if (last !== undefined && absDay(st) - last < d.years * 4 * DAYS) return `${Math.ceil((d.years * 4 * DAYS - absDay(st) + last) / MONTH)} 个月后可再次进行`;
  return lackOf(st, f, d.costs);
}
export function doDeed(st: GameState, f: FacId, id: string): string[] {
  const T = treeOf(f), d = T.deeds.find((x) => x.id === id), note: string[] = [];
  if (!d || whyDeed(st, f, d)) return note;
  const n = { ...T.nodes[0], id: `d_${d.id}`, name: d.name };
  land(st, f, n, d.costs, 'full', note);
  land(st, f, n, d.gains, 'full', note);
  st.facs[f].tree!.acts[id] = absDay(st);
  meterMods(st, f);
  if (f === st.player) log(st, `${st.facs[f].name}：${d.name}`);
  return note;
}

// ———————— 电脑诸侯 ————————
/** 一季拿一次主意：沿史实那条路走，不抢在史书的年份前头，架空的不走。事情哪天到、危机熬多久，和玩家守一样的日子 */
export function aiTree(st: GameState, f: FacId) {
  const F = st.facs[f];
  if (F.court || !F.alive || HAND.f === f || (F.rebel && yearOf(st.turn) < 186)) return; // 起事头两年各方自战，照史书走
  let v = view(st, f);
  while (pass(st, f, v)) v = view(st, f);
  const T = v.T, picks = T.routes[0]?.picks ?? {}, y = yearOf(st.turn);
  const fit = (n: Node) => n.kind !== '终' && (n.src !== '想' || n.id in picks || !!T.plain) && !n.hidden && !(n.kind === '岔' && T.routes.length > 0 && !(n.id in picks)) && !(n.src !== '想' && n.year && y < Number(n.year) - 1);
  const opt = (n: Node) => { if (!n.opts.length) return -1; const k = (picks[n.id] ?? 1) - 1; return !n.opts[k]?.need || testNeed(v, n.opts[k].need!) ? k : Math.max(0, n.opts.findIndex((o) => !o.need || testNeed(v, o.need))); };
  for (const n of T.nodes) {
    if (v.status[n.id] !== 'open' || !fit(n) || slotted(n) || (n.kind !== '功' && absDay(st) < dueOf(st, v.S, n))) continue;
    if (n.crisis) begin(st, f, n, true); else finish(st, f, n, opt(n), true);
    v = view(st, f);
  }
  if (v.S.run) return;
  const L = T.nodes.filter((n) => v.status[n.id] === 'open' && fit(n) && slotted(n) && F.coin >= n.coin * 1.5 && F.grain >= n.grain).sort((a, b) => a.vol - b.vol || a.y - b.y || a.x - b.x);
  if (L.length) { startNode(st, f, L[0].id, opt(L[0]), true); return; }
  // 都还差着：先认准最有眉目的一项，对它要拿的地方有了名分
  aims(st, v);
}

// ———————— 收成 ————————
/** 目前生效的宣称与永久修正 */
export function keptOf(v: View): { claims: string[]; perm: { node: Node; it: Item }[] } {
  const all = v.S.order.flatMap((id) => { const n = v.T.by[id]; return n ? given(n, v.S.done[id]).map((it) => ({ node: n, it })) : []; });
  return { claims: v.st.facs[v.f].claims.map(cname), perm: all.filter((x) => x.it.type === '永久') };
}
/** 诗作一类留下来的东西 */
export const keepsakes = (v: View) => v.S.order.flatMap((id) => (v.T.by[id]?.keeps ?? []).map((text) => ({ id, text })));
/** 结算时的后话：做过哪件事、走过哪一项，写哪一句 */
export const epilogue = (v: View) => v.T.notes.filter((x) => (x.node ? did(v.S, x.node) : v.flags.has(x.flag))).map((x) => x.text);
/** 做成这一项，会顺带关掉哪几项 */
export function closes(v: View, id: string): string[] {
  const n = v.T.by[id], S = { ...v.S, done: { ...v.S.done, [id]: n.opts.length ? 0 : -1 }, order: [...v.S.order, id] }, flags = new Set(v.flags);
  for (const it of [...n.gains, ...n.opts.flatMap((o) => o.items)]) for (const k of it.flags) flags.add(k);
  for (const o of n.opts) for (const k of o.flags) flags.add(k); // 选哪一项还没定，各项的记号都先算有
  const lost = lostOnes(v.T, S, flags, v.st, v.f);
  return v.T.nodes.filter((x) => x.id !== id && !seen(v.S, x.id) && v.status[x.id] !== 'out' && lost(x.id)).map((x) => x.id);
}
/** 眼下要玩家动手推行的那几项 */
export const waiting = (v: View) => v.T.nodes.filter((n) => v.status[n.id] === 'open' && slotted(n));
/** 同一个问题，不必把整棵树的状态都算出来：没轮到的先略过，剩下的几项才细看条件。提醒图标随时要问 */
export function waitingNow(st: GameState, f: FacId): Node[] {
  const S = treeState(st, f), T = treeOf(f), flags = flagsOf(T, S), y = yearOf(st.turn), v: View = { T, S, st, f, flags, status: {}, way: new Set() };
  const L = T.nodes.filter((n) => slotted(n) && !seen(S, n.id) && S.run?.id !== n.id && !S.risk[n.id] && due(T, S, flags, y, n) && n.conds.every((c) => testNeed(v, c)));
  if (!L.length) return L;
  const lost = lostOnes(T, S, flags, st, f);
  return L.filter((n) => !lost(n.id));
}
/** 正在期内的危机 */
export const atRisk = (st: GameState, f: FacId): Node[] => { const T = treeOf(f); return Object.keys(treeState(st, f).risk).map((id) => T.by[id]).filter(Boolean); };
/** 永久修正合计 */
export function permSum(v: View): [ModKey, number][] {
  const sum = new Map<ModKey, number>();
  for (const { it } of keptOf(v).perm) for (const [k, x] of Object.entries(it.mods ?? {}) as [ModKey, number][]) sum.set(k, (sum.get(k) ?? 0) + x);
  return [...sum].filter(([, x]) => Math.abs(x) > 1e-6);
}
/** 离到期还有几个月 */
export const monthsLeft = (st: GameState, till: number) => Math.max(1, Math.ceil((till - absDay(st)) / MONTH));
