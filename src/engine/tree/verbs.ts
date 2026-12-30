// 花括号里的代号：固定写法说不清的那几样效果。能用固定写法说的，花括号里直接写另一句固定写法。
import { SITE_BY_ID } from '../../data/sites';
import { armiesOf } from '../core/armies';
import type { FacId, GameState } from '../core/types';
import { allied, char, countiesOf, county, log, rel, size, yearOf } from '../core/util';
import { makeWar, moveChar } from '../world/evkit';
import { borders, seats } from '../world/facts';
import { isF, mainWife } from '../world/family';
import { G, type Goal, goalOf } from '../world/goals';
import { tie } from '../people/home';
import { kill } from '../people/life';
import { blocSeats, unifyNeed } from '../realm/closing';
import { makeAlliance } from '../realm/diplo';
import { breakUp, enlist, raise, spawnArmy, transfer } from '../realm/factions';
import { hitArmies, homeOf, seatEmperor, setState } from './acts';
import type { Act } from './model';

/** 旧日历事件的效果也能拿来用：events.ts 登记进来（那边引用这边，这里不能反过来引用） */
export const HOOK: { ev?: (st: GameState, f: FacId, id: string, opt: string) => void } = {};

type Make = (...a: string[]) => Act | string;
const N = Number;
/** 这几处里头一个由别家据有、又不是盟友附庸的，是哪一家 */
const foeAt = (st: GameState, f: FacId, sites: string[]) => sites.map((x) => county(st, x)?.owner).find((o) => o && o !== 'none' && o !== f && st.facs[o]?.alive && !allied(st, f, o));
/** 接壤的几家，兵多的在前 */
const rivals = (st: GameState, f: FacId) => Object.values(st.facs).filter((F) => F.alive && F.id !== f && !allied(st, f, F.id) && borders(st, f, F.id)).map((F) => F.id).sort((a, b) => armiesOf(st, b).reduce((n, x) => n + size(x), 0) - armiesOf(st, a).reduce((n, x) => n + size(x), 0));
const VERBS: Record<string, Make> = {
  /** 迎天子到治所 */
  emperor: () => (st, f) => {
    const was = String(st.flags.emperor ?? '');
    if (was === 'gone') return;
    seatEmperor(st, f);
    if (st.facs[was]?.alive && was !== f) rel(st, f, was).opinion -= 30;
    enlist(st, 'dongcheng', f, true);
    log(st, `${st.facs[f].name}奉迎天子`);
  },
  /** 天子去位 */
  noemperor: () => (st, f) => { if (st.flags.emperor === f) st.flags.emperor = 'gone'; },
  flag: (k, v = '1') => (st, f) => { st.flags[k.replace('@', f)] = /^\d+$/.test(v) ? N(v) : v; },
  /** 全图无雾 */
  fog: () => (st, f) => { st.flags[`nofog_${f}`] = 1; },
  /** 某项危机的期限改为 n 个月 */
  term: (id, n) => (st, f) => { const T = st.facs[f].tree; if (!T) return; st.flags[`term_${f}_${id}`] = N(n); const r = T.risk[id]; if (r) r.till = Math.min(r.till, r.from + N(n) * 30); },
  /** 旧事件里的一个选项；后面写着的几家都还在，才办得了 */
  ev: (id, opt, ...need) => (st, f) => { if (need.every((x) => st.facs[x]?.alive)) HOOK.ev?.(st, f, id, opt); },
  /** 把几处城让给某家（治所不让，已经不在手里的不算） */
  give: (to, sites) => (st, f, _n, note) => {
    if (to === f || !st.facs[to]?.alive) return;
    const L = sites.split(',').filter((x) => county(st, x)?.owner === f && st.facs[f].capital !== x);
    for (const x of L) transfer(st, x, to);
    if (L.length) note.push(`${L.map((x) => county(st, x).name).join('、')}移交${st.facs[to].name}。`);
  },
  /** 统治者迎娶某女子；她的娘家与我方结为姻亲。已有正妻的，立为侧室 */
  wed: (id) => (st, f, _n, note) => {
    const man = char(st, st.facs[f].ruler), w = char(st, id);
    if (!man || !w || isF(man) || !isF(w) || w.status === 'dead' || w.spouse || yearOf(st.turn) - w.born < 15) return;
    const home = [w.fac, w.kinFac].find((x) => x && x !== f && st.facs[x]?.alive);
    if (w.status === 'unborn' || w.status === 'free') w.status = 'home';
    tie(st, man, w, mainWife(st, man.id) ? 'con' : 'wife');
    if (home) { const r = rel(st, f, home); r.kin = true; r.opinion = Math.min(100, r.opinion + 20); }
    note.push(`${man.name}迎娶${w.name}。`);
  },
  /** 新起一家：编号 国名 主公 颜色 城,城 步,骑,弓 [war]。城只从我方和无主之地里拿 */
  raise: (id, name, ruler, color, sites, men, war) => (st, f) => {
    const L = sites.split(',').filter((x) => { const c = county(st, x); return c && (c.owner === 'none' || (c.owner === f && c.id !== homeOf(st, f))); }), [inf, cav, arc] = men.split(',').map(N);
    if (!L.length || st.facs[id]?.alive || !char(st, ruler)) return;
    raise(st, { id, name, ruler, color, capital: L[0], grain: 200, coin: 200, manpower: 12, iron: 20, horse: 10, prestige: 25, legit: 30 } as Parameters<typeof raise>[1], { sites: L, from: [f, 'none'], wars: war === 'war' ? [f] : [], armies: [[id, ruler, L[0], inf, cav, arc]] });
  },
  /** 一家溃散，其地无主 */
  scatter: (id) => (st) => { if (id !== st.player) breakUp(st, id, 'none', { order: 45 }); },
  /** 一家并入我方：cap 只得治所，all 全数归附；余部散去，愿意来的人来投 */
  merge: (id, how = 'cap') => (st, f, _n, note) => {
    const F = st.facs[id];
    if (!F?.alive || id === f || id === st.player) return;
    const men = st.chars.filter((c) => c.fac === id && c.status === 'active' && c.id !== F.ruler).map((c) => c.id), lord = char(st, F.ruler), at = county(st, F.capital)?.name;
    breakUp(st, id, f, { sites: how === 'all' ? countiesOf(st, id).map((c) => c.id) : how === 'cap' ? [F.capital] : how.split(','), follow: men, troops: how === 'all' ? 0.8 : 0.5, order: 50 });
    if (how === 'all' && lord && lord.status === 'free') { moveChar(st, lord.id, f); lord.loyalty = 65; }
    note.push(how === 'all' ? `${F.name}举众归附。` : `${at ?? F.name}归入治下。`);
  },
  /** 某人来依：没有自己地盘的直接来投；自成一家而不过 n 郡的举众归附；更大的结为盟友 */
  guest: (id, n = '2') => (st, f, w, note) => {
    const c = char(st, id);
    if (!c || c.status === 'dead' || c.fac === f) return;
    const own = c.status === 'active' && st.facs[c.fac]?.alive && st.facs[c.fac].ruler === id ? c.fac : '';
    if (!own) { if (enlist(st, id, f, true)) note.push(`${c.name}来投。`); return; }
    if (own === st.player) return;
    if (seats(st, own) <= N(n)) { (VERBS.merge(own, 'all') as Act)(st, f, w, note); return; }
    makeAlliance(st, f, own);
    rel(st, f, own).opinion = Math.min(100, rel(st, f, own).opinion + 20);
    note.push(`与${st.facs[own].name}结盟。`);
  },
  /** 刘备已死：他自成一家的，旧部拥关羽、张飞为主，与我为敌；寄身我方的，关、张出走起兵 */
  slaybei: () => (st, f, _n, note) => {
    const c = char(st, 'liubei'), own = st.facs.liubei?.alive && st.facs.liubei.ruler === 'liubei';
    if (!c || c.status === 'dead' || f === 'liubei') return;
    kill(st, c, '遇害', !own, f);
    if (own) { if (st.facs.liubei.alive) { makeWar(st, 'liubei', f); note.push('刘备旧部与本方为敌。'); } return; }
    const near = st.counties.filter((x) => ['徐州', '豫州'].includes(x.zhou) && (x.owner === 'none' || (x.owner === f && x.id !== homeOf(st, f) && x.kind !== 'seat'))).sort((a, b) => a.order - b.order).slice(0, 2).map((x) => x.id);
    const g = char(st, 'guanyu');
    if (!near.length || !g || g.status === 'dead') return;
    if (g.fac === f) moveChar(st, 'guanyu', 'free');
    if (char(st, 'zhangfei')?.fac === f) moveChar(st, 'zhangfei', 'free');
    raise(st, { id: 'liubei', name: '关羽', ruler: 'guanyu', color: '#8E3B5E', capital: near[0], grain: 200, coin: 150, manpower: 10, iron: 20, horse: 10, prestige: 25, legit: 45, note: '' }, { sites: near, from: [f, 'none'], officers: ['zhangfei', 'jianyong', 'mizhu', 'sunqian', 'zhaoyun'], armies: [['liubei', 'guanyu', near[0], 5, 2, 1]], wars: [f] });
    note.push('关羽、张飞率旧部起兵。');
  },
  /** 与某地眼下的主人关系减去 n */
  sour: (site, n) => (st, f) => { const o = foeAt(st, f, [site]); if (o) { const r = rel(st, f, o); r.opinion = Math.max(-100, Math.min(100, r.opinion - N(n))); } },
  /** 与某几处眼下的主人开战（第一个够得上的） */
  warwith: (sites) => (st, f, _n, note) => { const o = foeAt(st, f, sites.split(',')); if (o) { makeWar(st, o, f); note.push(`与${st.facs[o].name}开战。`); } },
  /** 某几处眼下的主人发 n 营来攻；都够不上的，由接壤而最强的一家来 */
  invade: (sites, n) => (st, f, _n, note) => {
    const L = sites.split(','), o = foeAt(st, f, L) ?? rivals(st, f)[0];
    if (!o) return;
    const at = L.find((x) => county(st, x)?.owner === o) ?? homeOf(st, o), k = N(n);
    makeWar(st, o, f);
    if (at) spawnArmy(st, o, at, Math.round(k * 0.6), Math.round(k * 0.2), Math.max(1, k - Math.round(k * 0.6) - Math.round(k * 0.2)), undefined, 85);
    note.push(`${st.facs[o].name}出兵来攻。`);
  },
  /** 与我方交战的各国兵力减去 n% */
  rout: (n) => (st, f) => { for (const F of Object.values(st.facs)) if (F.alive && F.id !== f && rel(st, f, F.id).war) hitArmies(st, F.id, '', -N(n)); },
  /** 还没和我方交战的称帝者里，兵最多的一家停战若干季 */
  caesar: (n) => (st, f, _n, note) => { const o = ['rm_sev', 'rm_nig', 'rm_alb', 'daqin'].filter((x) => x !== f && st.facs[x]?.alive && !rel(st, f, x).war).sort((a, b) => seats(st, b) - seats(st, a))[0]; if (!o) return; const r = rel(st, f, o); r.truce = Math.max(r.truce ?? 0, N(n)); r.opinion = Math.max(r.opinion, 20); note.push(`${st.facs[o].name}接受称号。`); },
  /** 从部下里选一位才德最高、又不是宗族的立为继承人 */
  bestheir: () => (st, f, _n, note) => { const F = st.facs[f], c = st.chars.filter((x) => x.status === 'active' && x.fac === f && x.id !== F.ruler && yearOf(st.turn) - x.born < 50 && x.dies - yearOf(st.turn) > 8).sort((a, b) => b.lead + b.pol + b.wit - a.lead - a.pol - a.wit)[0]; if (!c) return; F.heir = c.id; c.loyalty = Math.min(100, c.loyalty + 15); note.push(`${c.name}立为继承人。`); },
  /** 国号照议定的那一个改 */
  state: (...names) => (st, f) => { const n = names.map((x) => x.split('=')).find(([k]) => st.flags[`tree_${k}_${f}`]); if (n) setState(st, f, n[1]); },
  /** 不再算作叛军：城守得住，也能与朝廷一方议和 */
  norebel: () => (st, f) => { st.facs[f].rebel = false; },
  /** 树里的一个记号记到大局上，给别的动作看 */
  mark: (k) => (st, f) => { st.flags[`tree_${k}_${f}`] = 1; },
  none: () => () => {},
};
/** 一条代号 → 动作；不是代号就给 null，留给固定写法去认 */
export function verb(src: string): Act | string | null {
  const [k, ...a] = src.trim().split(/\s+/);
  if (!VERBS[k]) return null;
  try { return VERBS[k](...a); } catch (e) { return `代号有误：${src}（${String(e)}）`; }
}

/** 条件的代号：先认自己的，其余照 abroad/parse.ts 的写法（要知道是哪一家） */
const OWN: Record<string, (text: string) => Goal> = {
  /** 天子东归，无人奉养，或旧主已亡 */
  loose: (text) => ({ text, test: (st, f) => { const e = st.flags.emperor; return !!e && e !== 'gone' && (e === f || !!st.flags.donggui || !st.facs[String(e)]?.alive || !!st.facs[String(e)]?.court); }, fail: (st) => st.flags.emperor === 'gone' }),
  /** 三支以上的敌国 */
  foes3: (text) => ({ text, test: (st, f) => Object.values(st.facs).filter((o) => o.alive && o.id !== f && st.rels[f < o.id ? `${f}|${o.id}` : `${o.id}|${f}`]?.war).length >= 3 }),
  /** 危机期内没有丢过一郡 */
  noloss: (text) => ({ text, test: (st, f) => { const n = seats(st, f); return Object.values(st.facs[f].tree?.risk ?? {}).every((r) => n >= r.seats); } }),
  /** 据有的郡数够得上一统 */
  unify: (text) => ({ text, test: (st, f) => blocSeats(st, f) >= unifyNeed(st), prog: (st, f) => [blocSeats(st, f), unifyNeed(st)] }),
  true: (text) => ({ text, test: () => true }),
  /** 汉帝已经退位 */
  hanover: (text) => ({ text, test: (st) => !st.flags.emperor || st.flags.emperor === 'gone' }),
};
/** 带参数的条件 */
const OWN_ARG: Record<string, (text: string, ...a: string[]) => Goal> = {
  /** 某家的地盘已有几郡，或当家的已不在世 */
  big: (text, id, n) => ({ text, test: (st) => { const c = char(st, id); return seats(st, id) >= N(n) || !c || c.status === 'dead'; } }),
  /** 某人不在我方任职 */
  absent: (text, id) => ({ text, test: (st, f) => { const c = char(st, id); return c?.fac !== f || c.status !== 'active'; } }),
  /** 这几处一处也不在我方手里 */
  lack: (text, sites) => ({ text, test: (st, f) => sites.split(',').every((x) => county(st, x)?.owner !== f) }),
};
/** 目标代号里国名、城名是否都认得，借一家试拼一次。& 是都要，/ 是有一样就行 */
export function goalCode(src: string, text: string, f: FacId): { goal?: Goal; bad?: string } {
  const join = (ch: string, make: (...g: Goal[]) => Goal): { goal?: Goal; bad?: string } => {
    const L = src.split(ch).map((x) => goalCode(x.trim(), text, f)), bad = L.find((x) => x.bad)?.bad;
    return bad ? { bad } : { goal: { ...copy(make(...L.map((x) => x.goal!))), text } };
  };
  if (src.includes('/')) return join('/', G.or);
  if (src.includes('&')) return join('&', G.and);
  if (OWN[src]) return { goal: OWN[src](text) };
  const [k, ...a] = src.split(/\s+/);
  if (OWN_ARG[k]) return { goal: OWN_ARG[k](text, ...a) };
  const bad = [...src.matchAll(/^[ok]\d*:(.+)$/g)].flatMap((m) => m[1].split(',')).filter((x) => !SITE_BY_ID.has(x));
  if (bad.length) return { bad: `不认得的地点：${bad.join('、')}` };
  try { const g = goalOf(src, f); return { goal: { ...copy(g), text } }; } catch (e) { return { bad: String(e) }; }
}
const copy = (g: Goal): Goal => ({ text: '', test: g.test, prog: g.prog, unit: g.unit, fail: g.fail, land: g.land });
