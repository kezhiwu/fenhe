// 寻常事：data/tales/common.ts 里一段一件，在这里拼成事件。什么时候来由 pace.ts 匀着排（只有日历制的局里有）。
// 一段的写法（段与段空一行）：
//   谁:代号 [@哪座城] [#哪个人] [时春夏秋冬] [?条件]… [*隔几季可再来] [yY 年份] [!] [<前事.选项>几季以后] | 标题
//   正文（{王} {都} {城} {将} {邻} 会换成名字；这件事说的是哪座城、哪个人，来的时候才挑）
//   > 选项 | 好处代号 | 另外的话
// 谁：* 哪家都有；s* 住在城里、有田有市的；h* 汉地；r* 海外。! 是一局只来一回。
// 好处代号见 abroad/parse.ts，只是钱粮学写的是“一季进项的百分之几”，兵铁马按城数放大；另有
//   C 那座城的民心；J 那个人的忠诚；Q 邻国的好感；E:哪家:数 世家豪族的好感；N[年纪]:来历 有人来投（人先露面，不留便成在野之人）
import { COMMON_TALES } from '../../data/tales/common';
import { TRIBE } from '../../data/tribes';
import { EST, type EstId } from '../core/estdata';
import type { Character, County, FacId, GameEvent, GameState } from '../core/types';
import { ageOf, atWar, char, countiesOf, county, facName, log, rand, rel, tale, yearOf } from '../core/util';
import type { EventDef } from '../world/evkit';
import { goalOf } from '../world/goals';
import { crossing, neighbors } from '../world/map';
import { realmy } from '../world/spheres';
import { join } from '../world/staff';
import { genChar } from '../people/life';
import { grant, rewardLines } from '../tree/missions';
import { rewardOf } from '../tree/reward';
import { lack } from './abroad';

const kinds = { '*': () => true, 's*': (f: FacId) => !TRIBE[f] || (realmy(f) && TRIBE[f].kind !== 'qi'), 'h*': (f: FacId) => !TRIBE[f], 'r*': realmy } as const;
const seasonOf = (st: GameState) => '春夏秋冬'[(st.turn - 1) % 4];
/** 接壤又没在打仗的邻国 */
const friendNear = (st: GameState, f: FacId, c: County): FacId | undefined => neighbors(c.id).map((n) => county(st, n).owner).find((o) => o !== f && o !== 'none' && st.facs[o]?.alive && !atWar(st, f, o));

const PLACE: Record<string, (st: GameState, f: FacId, cs: County[]) => County[]> = {
  任: (_s, _f, cs) => cs,
  都: (st, f, cs) => cs.filter((c) => c.id === st.facs[f].capital),
  大: (_s, _f, cs) => [...cs].sort((a, b) => b.pop - a.pop).slice(0, 4),
  低: (_s, _f, cs) => cs.filter((c) => c.order < 45),
  水: (_s, _f, cs) => cs.filter((c) => ['river', 'coast', 'marsh'].includes(c.terrain) || neighbors(c.id).some((n) => crossing(c.id, n))),
  边: (st, f, cs) => cs.filter((c) => friendNear(st, f, c)),
};
const WHO: Record<string, (st: GameState, c: Character) => boolean> = {
  任: () => true,
  文: (_s, c) => c.pol + c.wit >= 24,
  武: (_s, c) => c.war + c.lead >= 26,
  老: (st, c) => ageOf(st, c) >= 50,
  将: (st, c) => st.armies.some((a) => a.gen === c.id),
};
const places = (st: GameState, f: FacId, k: string) => {
  const cs = countiesOf(st, f).filter((c) => !c.siege), L = PLACE[k](st, f, cs), seats = L.filter((c) => c.kind === 'seat');
  return seats.length >= 3 ? seats : L; // 大地方多了，就只说郡城
};
/** 合这件事的人，挑有名望的 */
const people = (st: GameState, f: FacId, k: string) => st.chars.filter((c) => c.status === 'active' && c.fac === f && c.id !== st.facs[f].ruler && WHO[k](st, c)).sort((a, b) => b.lead + b.war + b.wit + b.pol - a.lead - a.war - a.wit - a.pol).slice(0, 12);
const one = <T>(st: GameState, L: T[]): T | undefined => L[Math.floor(rand(st) * L.length)];

/** 零头抹掉：37 → 35，412 → 410，5234 → 5200 */
const neat = (x: number) => { const s = x < 10 ? 1 : x < 50 ? 5 : x < 500 ? 10 : x < 5000 ? 100 : 1000; return Math.max(1, Math.round(x / s) * s); };
/** 一季进项太薄的小国按这个数算，不然贵的便宜的都成了一样 */
const THIN = { c: 30, g: 30, s: 8 } as const;
/** 按家底放大：钱粮学是一季进项的百分之几，兵铁马看有多少城 */
function weigh(st: GameState, f: FacId, code: string): string {
  const I = st.facs[f].income, n = Math.max(1, countiesOf(st, f).length / 15);
  return code.replace(/(^| )([cgsmih])(-?)(\d+)(?= |$)/g, (_m, sp: string, k: string, neg: string, v: string) => {
    const x = Number(v);
    if (k !== 'c' && k !== 'g' && k !== 's') return `${sp}${k}${neg}${Math.max(1, Math.round(x * n))}`;
    return `${sp}${k}${neg}${neat((x / 100) * Math.max(THIN[k], (k === 'c' ? I?.coin : k === 'g' ? I?.grain : I?.sci) ?? 0))}`;
  });
}
const clamp = (v: number) => Math.max(0, Math.min(100, v));
const sg = (n: number) => (n > 0 ? '+' : '−') + Math.abs(n);
interface Cast { c?: County; g?: Character; o?: FacId; n?: Character }
const castOf = (st: GameState, ev: Pick<GameEvent, 'data'>): Cast => {
  const D = ev.data ?? {}, at = (k: string) => (D[k] === undefined ? undefined : String(D[k]));
  return { c: at('c') ? county(st, at('c')!) : undefined, g: char(st, at('g')), o: at('o'), n: char(st, at('n')) };
};
const isLocal = (t: string) => /^([CJQ]-?\d+|E:\w+:-?\d+|N\d*:.+)$/.test(t);
/** 落在那座城、那个人、那一国身上的：[说法, 做法]；没有这个人这座城就没有这一条 */
function local(st: GameState, f: FacId, t: string, K: Cast): [string, (st: GameState) => void] | null {
  const v = Number(t.slice(1)), { c, g, o } = K;
  if (t[0] === 'C') return c ? [`${c.name}民心 ${sg(v)}`, (s) => { const x = county(s, c.id); if (x.owner === f) x.order = clamp(x.order + v); }] : null;
  if (t[0] === 'J') return g ? [`${g.name}忠诚 ${sg(v)}`, () => { if (g.status === 'active' && g.fac === f) g.loyalty = clamp(g.loyalty + v); }] : null;
  if (t[0] === 'Q') return o ? [`${facName(st, o)}好感 ${sg(v)}`, (s) => { const r = rel(s, f, o); r.opinion = Math.max(-100, Math.min(100, r.opinion + v)); }] : null;
  if (t[0] === 'E') { const [, e, x] = t.split(':') as [string, EstId, string], d = Number(x); return st.facs[f].estates?.[e] ? [`${EST[e].name}好感 ${sg(d)}`, (s) => { const E = s.facs[f].estates?.[e]; if (E) E.app = Math.max(-100, Math.min(100, E.app + d)); }] : null; }
  const n = K.n, note = t.replace(/^N\d*:/, '');
  return n ? [`${n.name}来投（统${n.lead} 武${n.war} 谋${n.wit} 政${n.pol}）`, (s) => { if (n.status !== 'free') return; join(s, n, f, 80); tale(s, n, note); log(s, `${n.name}来投：${note}`); }] : null;
}

/** 哪些事有下文：选了什么、在哪座城，记一笔，等后来的事来取 */
const LATER = new Map<string, Set<string>>();

function buildCommon(src: string): EventDef[] {
  const segs = src.trim().split(/\n\s*\n/).map((x) => x.trim().split('\n'));
  for (const [head] of segs) { const m = /<(\w+)\.(\w)>/.exec(head); if (m) (LATER.get(m[1]) ?? LATER.set(m[1], new Set()).get(m[1])!).add(m[2]); }
  return segs.map(([head, ...rest]): EventDef => {
    const [toks, title] = head.split(' | ').map((x) => x.trim()), [who, ...ts] = toks.split(/\s+/), [fac, key] = who.split(':');
    const mine = kinds[fac as keyof typeof kinds];
    const body = rest.filter((l) => !l.startsWith('>')).join(''), opts = rest.filter((l) => l.startsWith('>')).map((l) => { const [label, code = '', note = ''] = l.slice(1).split('|').map((x) => x.trim()); return { label, code, note }; });
    if (!mine || !key || !title || !body || opts.length < 2) throw new Error(`${who}：写得不全`);
    let at = '', man = '', when = '', gap = 0, min = 0, max = 999, once = false, from: [string, string, number] | undefined;
    const conds: string[] = [];
    for (const t of ts) {
      const x = t.slice(1), m = /^<(\w+)\.(\w)>(\d+)$/.exec(t);
      if (m) from = [m[1], m[2], Number(m[3])];
      else if (t[0] === '@' && PLACE[x]) at = x; else if (t[0] === '#' && WHO[x]) man = x; else if (t[0] === '时') when = x; else if (t[0] === '?') conds.push(x); else if (t[0] === '*') gap = Number(x);
      else if (t[0] === 'y') min = Number(x); else if (t[0] === 'Y') max = Number(x); else if (t === '!') once = true;
      else throw new Error(`${who}：不认得 ${t}`);
    }
    const id = `cx_${key}`, all = body + opts.map((o) => o.label).join('');
    if (/\{城\}/.test(all) && !at && !from) throw new Error(`${who}：没说是哪座城`);
    if ((/\{将\}/.test(all) && !man) || (/\{邻\}/.test(all) && at !== '边')) throw new Error(`${who}：没说是哪个人、哪一国`);
    const fresh = opts.map((o) => /(?:^| )N(\d*):/.exec(o.code)).find(Boolean); // 有人来投的，人先露面
    const test = (st: GameState, f: FacId) => conds.every((c) => (c[0] === '^' ? !goalOf(c.slice(1), f).test(st, f) : goalOf(c, f).test(st, f)));
    /** 前事留下的那一笔：[选了什么, 哪一季, 哪座城] */
    const mark = (st: GameState) => { const v = from && st.flags[`cxf_${from[0]}`]; return typeof v === 'string' ? v.split('@') : null; };
    return {
      id, repeat: !once, idle: !from,
      who: (st) => {
        const f = st.player, y = yearOf(st.turn);
        if (!mine(f) || y < min || y > max || (when && !when.includes(seasonOf(st)))) return null;
        if (from) { const m = mark(st); return m && m[0] === from[1] && st.turn - Number(m[1]) >= from[2] && (!m[2] || county(st, m[2]).owner === f) ? f : null; }
        return st.turn - (st.pace?.seen[id] ?? -999) >= gap ? f : null;
      },
      when: (st, f) => (!at || places(st, f, at).length > 0) && (!man || people(st, f, man).length > 0) && test(st, f),
      make: (st, f) => {
        const m = mark(st), c = from ? (m?.[2] ? county(st, m[2]) : undefined) : at ? one(st, places(st, f, at)) : undefined, g = man ? one(st, people(st, f, man)) : undefined, o = at === '边' && c ? friendNear(st, f, c) : undefined;
        if (from) delete st.flags[`cxf_${from[0]}`];
        let n: Character | undefined;
        if (fresh) {
          n = genChar(st, f, { age: Number(fresh[1]) || 17 + Math.floor(rand(st) * 6) });
          n.wit = Math.min(18, n.wit + 4); n.pol = Math.min(18, n.pol + 4);
          n.status = 'free'; n.fac = 'none'; n.loc = c?.id ?? st.facs[f].capital;
          n.note = opts.map((x) => /(?:^| )N\d*:(\S+)/.exec(x.code)?.[1]).find(Boolean) ?? n.note;
        }
        const K: Cast = { c, g, o, n };
        const say = (s: string) => s.replace(/\{([王都城将邻])\}/g, (_m, k: string) => (k === '王' ? char(st, st.facs[f].ruler)?.name : k === '都' ? county(st, st.facs[f].capital)?.name : k === '城' ? c?.name : k === '将' ? g?.name : o && facName(st, o)) ?? '');
        const data: Record<string, string | number> = {};
        if (c) data.c = c.id;
        if (g) data.g = g.id;
        if (o) data.o = o;
        if (n) data.n = n.id;
        const options = opts.map((x, i) => {
          const toks2 = x.code.split(' ').filter(Boolean), R = weigh(st, f, toks2.filter((t) => !isLocal(t)).join(' ')), r = rewardOf(R);
          data[`r${i}`] = R; data[`l${i}`] = toks2.filter(isLocal).join(' ');
          return { id: 'abcd'[i], label: say(x.label), effects: [...rewardLines(r), ...toks2.filter(isLocal).map((t) => local(st, f, t, K)?.[0] ?? '').filter(Boolean), ...(x.note ? [x.note] : [])], disabled: lack(st, f, r) };
        });
        return { title, portrait: n ? '#' + n.id : g ? '#' + g.id : undefined, body: say(body), data, options };
      },
      apply: (st, f, opt, ev) => {
        const i = 'abcd'.indexOf(opt), K = castOf(st, ev);
        grant(st, f, id, rewardOf(String(ev.data?.[`r${i}`] ?? '')));
        for (const t of String(ev.data?.[`l${i}`] ?? '').split(' ').filter(Boolean)) local(st, f, t, K)?.[1](st);
        if (LATER.get(key)?.has(opt)) st.flags[`cxf_${key}`] = `${opt}@${st.turn}@${K.c?.id ?? ''}`; else delete st.flags[`cxf_${key}`];
      },
      ai: () => 'a',
    };
  });
}
export const COMMON_EVENTS = buildCommon(COMMON_TALES);
