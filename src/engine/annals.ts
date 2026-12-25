// 起居注：一局之中的大事、历年疆域、行事的分寸。终局时据此写史评、上谥号。旧存档没有这些，写不出的就略去。
import { hanSeat } from './spheres';
import type { BattleReport, FacId, GameState } from './types';
import { char, countiesOf, dateOf, facName, yearOf } from './util';

export type AnnalKind = 'ev' | 'work' | 'rank' | 'die' | 'end' | 'fall' | 'join' | 'seats' | 'emp' | 'emplost' | 'win' | 'loss' | 'move' | 'war';
export interface Annal { t: number; k: AnnalKind; a: string; b?: string }
/** 历年疆域：各家据有的郡（只记前六家和玩家） */
export interface HistRow { y: number; n: [FacId, number][] }
export type TallyKey = 'ren' | 'bao' | 'li' | 'win' | 'lose' | 'take' | 'drop' | 'lossMe' | 'lossFoe' | 'ev' | 'xiang' | 'hui' | 'relief' | 'rulers' | 'jian' | 'nujian' | 'tac';
export interface Mark { rank: number; ruler: string; cap: string; emp: string; step: number; alive: FacId[] }

const CAP = 160;
export function note(st: GameState, k: AnnalKind, a: string, b?: string) {
  const L = (st.annals ??= []);
  if (L.some((x) => x.t === st.turn && x.k === k && x.a === a)) return;
  L.push({ t: st.turn, k, a, b });
  if (L.length > CAP) { const i = L.findIndex((x) => x.k === 'ev'); L.splice(i < 0 ? 0 : i, 1); }
}
export function tally(st: GameState, k: TallyKey, v = 1) { const T = (st.tally ??= {}); T[k] = (T[k] ?? 0) + v; }
export const tallyOf = (st: GameState, k: TallyKey) => st.tally?.[k] ?? 0;

const seatsBy = (st: GameState) => {
  const n = new Map<FacId, number>();
  // 附庸的郡算在宗主名下
  for (const c of st.counties) if (hanSeat(c) && c.owner !== 'none') { const o = st.facs[c.owner]?.overlord, f = o && st.facs[o]?.alive ? o : c.owner; n.set(f, (n.get(f) ?? 0) + 1); }
  return n;
};
export const avgOrder = (st: GameState, f: FacId) => { const cs = countiesOf(st, f); return cs.length ? cs.reduce((s, c) => s + c.order, 0) / cs.length : 50; };

/** 抉择前后比一比：是恤民重义，还是重利轻民 */
export function weigh(st: GameState) {
  const F = st.facs[st.player];
  return { legit: F.legit, order: avgOrder(st, st.player), coin: F.coin, grain: F.grain, sci: F.sci };
}
export function weighAfter(st: GameState, w: ReturnType<typeof weigh>) {
  const x = weigh(st), dl = x.legit - w.legit, dor = x.order - w.order;
  tally(st, 'ev');
  if (dl > 0.4 || dor > 0.4) tally(st, 'ren');
  if (dl < -0.4 || dor < -0.4) tally(st, 'bao');
  if (x.coin + x.grain * 0.5 > w.coin + w.grain * 0.5 + 5 && (dl < 0 || dor < 0)) tally(st, 'li');
}

const STEPS = [10, 20, 35, 50, 65, 80];
/** 每季结算后记一笔 */
export function annalTick(st: GameState, battles: BattleReport[]) {
  const me = st.player, F = st.facs[me], n = seatsBy(st), mine = n.get(me) ?? 0;
  const alive = Object.keys(st.facs).filter((f) => st.facs[f].alive);
  const now: Mark = { rank: F.rank, ruler: F.ruler, cap: F.capital, emp: String(st.flags.emperor ?? ''), step: STEPS.filter((s) => mine >= s).length, alive };
  const m = st.mark;
  if (m) {
    if (now.rank > m.rank) note(st, 'rank', `${F.title ?? ''}${['', '公', '王', '帝'][now.rank]}`);
    if (now.ruler !== m.ruler) { note(st, 'die', char(st, m.ruler)?.name ?? '先主', char(st, now.ruler)?.name ?? ''); tally(st, 'rulers'); }
    if (now.step > m.step) note(st, 'seats', String(STEPS[now.step - 1]));
    if (now.emp !== m.emp) { if (now.emp === me) note(st, 'emp', ''); else if (m.emp === me && now.emp && now.emp !== 'gone') note(st, 'emplost', facName(st, now.emp)); }
    if (now.cap !== m.cap && st.counties.find((c) => c.id === m.cap)?.owner !== me) note(st, 'move', st.counties.find((c) => c.id === now.cap)?.name ?? '');
    for (const f of m.alive) if (f !== me && !st.facs[f]?.alive) {
      const by = st.counties.find((c) => c.id === st.facs[f].capital)?.owner;
      if (by === me) note(st, 'end', facName(st, f));
      else if (by && by !== 'none' && !st.facs[f].minor) note(st, 'fall', facName(st, f), facName(st, by));
    }
    st.mark = { ...now, step: Math.max(now.step, m.step) };
  } else st.mark = now;
  for (const b of battles) {
    const att = b.att.fac === me;
    if (!att && b.def.fac !== me) continue;
    const win = att ? b.d > 0 : b.d <= 0, my = att ? b.att : b.def, foe = att ? b.def : b.att;
    tally(st, win ? 'win' : 'lose');
    if (b.captured) tally(st, att ? 'take' : 'drop');
    tally(st, 'lossMe', my.loss); tally(st, 'lossFoe', foe.loss);
    // 大战：两边合起来四万以上，且规模创下新高
    const big = b.att.n + b.def.n;
    if (!b.garrison && big >= 40 && big > (st.tally?.big ?? 0) * 1.15) { st.tally!.big = big; note(st, win ? 'win' : 'loss', st.counties.find((c) => c.id === b.county)!.name, facName(st, foe.fac)); }
  }
  // 每年冬记一次疆域
  const y = yearOf(st.turn);
  const H = (st.hist ??= []);
  if (!H.length || H[H.length - 1].y !== y) {
    const top = [...n.entries()].sort((a, b) => b[1] - a[1]);
    H.push({ y, n: top.filter(([f], i) => i < 6 || f === me) });
  }
}

/** 一条大事的文字 */
export function annalText(x: Annal): string {
  switch (x.k) {
    case 'work': return `${x.a}之役告成`;
    case 'rank': return `进位为${x.a}`;
    case 'die': return `${x.a}薨，${x.b}嗣位`;
    case 'end': return `灭${x.a}`;
    case 'fall': return `${x.a}为${x.b}所并`;
    case 'join': return `${x.a}举众来降`;
    case 'seats': return `据有天下${x.a}郡`;
    case 'emp': return '迎天子，奉其正朔';
    case 'emplost': return `天子为${x.a}所得`;
    case 'win': return `与${x.b}大战于${x.a}，破之`;
    case 'loss': return `与${x.b}大战于${x.a}，败绩`;
    case 'move': return `治所失守，徙治${x.a}`;
    case 'war': return `传檄天下，招谕四方`;
    default: return x.b ? `${x.a}：${x.b}` : x.a;
  }
}
/** 挑出最要紧的十几条，按年排 */
const WEIGHT: Record<AnnalKind, number> = { rank: 9, die: 9, end: 8, emp: 9, emplost: 6, seats: 5, win: 8, loss: 8, work: 6, fall: 4, join: 6, move: 8, war: 7, ev: 3 };
export function chronicle(st: GameState, max = 18): { t: number; when: string; k: AnnalKind; text: string; x: Annal }[] {
  const L = (st.annals ?? []).map((x, i) => ({ x, i, w: WEIGHT[x.k] + (x.k === 'ev' ? ((i * 7919) % 13) / 13 : 0) }));
  // 各类都留一些：灭国并地不超过四成，抉择至少占三成
  const sorted = L.sort((a, b) => b.w - a.w || a.i - b.i), pickN = (ok: (k: AnnalKind) => boolean, n: number) => sorted.filter((e) => ok(e.x.k)).slice(0, n);
  const wars = (k: AnnalKind) => k === 'end' || k === 'fall' || k === 'join', evs = pickN((k) => k === 'ev', Math.ceil(max * 0.4)), land = pickN(wars, Math.floor(max * 0.35));
  const rest = pickN((k) => k !== 'ev' && !wars(k), max - Math.min(evs.length, Math.ceil(max * 0.3)) - land.length);
  const keep = [...rest, ...land, ...evs].slice(0, max).sort((a, b) => a.i - b.i);
  return keep.map(({ x }) => { const d = dateOf(x.t); return { t: x.t, when: `${d.year} 年${d.season}`, k: x.k, text: annalText(x), x }; });
}
