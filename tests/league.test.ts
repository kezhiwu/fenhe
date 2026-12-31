// 戒心与包围网：账怎么记、怎么消；几家才结网，结了怎么打、怎么收场、怎么拆；玩家怎么入、怎么退、怎么倡议
import { describe, expect, it } from 'vitest';
import { fresh } from './fresh';
import { faults } from './invariants';
import { stale } from '../src/engine/core/memo';
import { WARY } from '../src/engine/core/rules';
import type { FacId, GameState } from '../src/engine/core/types';
import { atWar, countiesOf, rel, stopWar } from '../src/engine/core/util';
import { runDays } from '../src/engine/game/clock';
import { canDeclare, declareWar, peaceWill, runScheme, schemeValid } from '../src/engine/realm/diplo';
import { answerers, appease, appeaseGain, cessions, enter, fighters, form, giveBack, homesOf, leagueTick, leave, NET, propose, settle, strike, urge, verdict, whyAppease, whyEnter, whyPropose } from '../src/engine/realm/league';
import { chooseEvent, DEFS, fire } from '../src/engine/tales/events';
import { borders } from '../src/engine/world/facts';
import { setOwner } from '../src/engine/world/land';
import { alarm, dreadOf, extent, fadeOf, foretell, netOn, netWith, sway, swell, waryOf, waryTick, whyNotJoin } from '../src/engine/world/wary';

const game = (player = 'cao') => { const st = fresh({ player, scenario: '200', seed: 5 }); st.pending = []; return st; };
/** 各家对 f 都存着这么多戒心 */
const dread = (st: GameState, f: FacId, L: FacId[], v = 70) => { for (const o of L) { sway(st, f, o, v); const r = rel(st, f, o); stopWar(r); r.truce = 0; r.ally = false; } };
/** 把 from 的城一半划给 to：让 to 变大 */
const grow = (st: GameState, to: FacId, from: FacId, keep = 6) => { for (const c of countiesOf(st, from).filter((x) => x.id !== st.facs[from].capital).slice(keep)) { setOwner(st, c, to); c.governor = undefined; } stale(st); };
const say = (st: GameState, id: string) => { const d = DEFS.find((x) => x.id === id)!, f = d.who!(st); return f ? fire(st, d, [f as FacId])[0] : undefined; };

describe('戒心', () => {
  it('取一座城：近的记得多，远的记得少；预估的和实记的一个数', () => {
    const st = game(), c = countiesOf(st, 'liubiao').find((x) => x.kind === 'seat')!;
    const say1 = foretell(st, 'cao', [{ c, from: 'liubiao' }], 'take'), was = Object.fromEntries(say1.map((x) => [x.o, x.now]));
    expect(say1[0].o).toBe('liubiao');
    alarm(st, 'cao', [{ c, from: 'liubiao' }], 'take');
    for (const x of say1) expect(waryOf(st, 'cao', x.o)).toBeCloseTo(Math.min(100, was[x.o] + x.add), 5);
    expect(waryOf(st, 'cao', 'liubiao')).toBeGreaterThan(waryOf(st, 'cao', 'gongsun'));
  });
  it('收复故地、取宣称之地招的忌少，割来的不比打来的少，招抚无主之地不招忌', () => {
    const st = game(), c = countiesOf(st, 'liubiao').find((x) => x.kind === 'seat' && x.core === 'liubiao')!, by = (how: 'take' | 'cede' | 'yield' | 'annex') => dreadOf(st, 'cao', [{ c, from: 'liubiao' }], how).get('liubiao')!;
    const plain = by('take');
    expect(by('cede')).toBeGreaterThanOrEqual(plain);
    expect(by('annex')).toBeLessThan(plain * 0.5);
    st.facs.cao.claims = [c.jun];
    expect(by('take')).toBeLessThan(plain * 0.7);
    c.core = 'cao';
    expect(by('take')).toBeLessThan(plain * 0.35);
  });
  it('近来取地的会淡，家业过大的不会淡', () => {
    const st = game();
    sway(st, 'cao', 'liubiao', 30);
    waryTick(st);
    expect(waryOf(st, 'cao', 'liubiao')).toBeCloseTo(30 - fadeOf(st, 'cao', 'liubiao'), 1);
    grow(st, 'cao', 'yuan', 4); grow(st, 'cao', 'liuzhang', 4); grow(st, 'cao', 'liubiao', 4);
    expect(extent(st, 'cao')).toBeGreaterThan(0.35);
    for (let i = 0; i < 80; i++) { st.turn++; waryTick(st); }
    expect(waryOf(st, 'cao', 'liubiao')).toBeGreaterThan(WARY.join);
  });
  it('附庸得地，记在宗主账上；附庸自己、叛军、塞外部族不结网', () => {
    const st = game(), c = countiesOf(st, 'liubiao')[1];
    st.facs.mateng.overlord = 'cao'; stale(st);
    const had = waryOf(st, 'mateng', 'liubiao');
    alarm(st, 'mateng', [{ c, from: 'liubiao' }], 'take');
    expect(waryOf(st, 'mateng', 'liubiao')).toBe(had);
    expect(waryOf(st, 'cao', 'liubiao')).toBeGreaterThan(0);
    expect(whyNotJoin(st, 'mateng', 'cao', 0)).toBeTruthy();
    expect(whyNotJoin(st, 'wuhuan', 'cao', 0)).toBeTruthy();
  });
});

describe('包围网', () => {
  it('不足三家不结；满三家就结，互不攻打，打一家就是打全网', () => {
    const st = game();
    dread(st, 'cao', ['yuan', 'liubiao']);
    for (let i = 0; i < 6; i++) leagueTick(st);
    expect(netOn(st, 'cao')).toBeUndefined();
    dread(st, 'cao', ['sunce', 'mateng']);
    for (let i = 0; i < 20 && !netOn(st, 'cao'); i++) leagueTick(st);
    const n = netOn(st, 'cao')!;
    expect(n.by.length).toBeGreaterThanOrEqual(3);
    expect(canDeclare(st, n.by[0], n.by[1])).toMatch(/包围网/);
    expect(n.war).toBeUndefined();
    const t = n.by.find((o) => borders(st, 'cao', o))!;
    declareWar(st, 'cao', t);
    for (const o of n.by) expect(atWar(st, 'cao', o)).toBe(true);
    expect(n.war).toBe(st.turn);
  });
  it('共讨之中不肯单独议和', () => {
    const st = game();
    dread(st, 'cao', ['yuan', 'liubiao', 'sunce']);
    const n = form(st, 'cao', ['yuan', 'liubiao', 'sunce']), before = peaceWill(st, 'sunce', 'cao');
    strike(st, n);
    rel(st, 'sunce', 'cao').score = 0;
    expect(peaceWill(st, 'sunce', 'cao')).toBeLessThan(before);
    expect(fighters(st, n).length).toBe(3);
    expect(faults(st)).toEqual([]);
  });
  it('一家一家拆得开：解释、还地、间盟；不足两家就散', () => {
    const st = game(), L = ['yuan', 'liubiao', 'sunce'];
    dread(st, 'cao', L, 40);
    const n = form(st, 'cao', L), F = st.facs.cao;
    F.coin = 5000; F.prestige = 300;
    const v = waryOf(st, 'cao', 'sunce');
    appease(st, 'cao', 'sunce');
    expect(waryOf(st, 'cao', 'sunce')).toBeCloseTo(v - appeaseGain(st, 'cao'), 5);
    expect(whyAppease(st, 'cao', 'sunce')).toMatch(/使者新返/);
    leagueTick(st);
    expect(n.by.includes('sunce')).toBe(v - appeaseGain(st, 'cao') >= WARY.stay);
    // 还故土
    const c = countiesOf(st, 'cao').find((x) => x.id !== F.capital && x.kind === 'seat')!;
    c.core = 'liubiao'; stale(st);
    expect(homesOf(st, 'cao', 'liubiao').map((x) => x.id)).toContain(c.id);
    giveBack(st, 'cao', c.id);
    expect(c.owner).toBe('liubiao');
    expect(waryOf(st, 'cao', 'liubiao')).toBeLessThan(WARY.stay);
    // 间盟：只能对网里的人用
    expect(schemeValid(st, 'cao', 'jianmeng', 'yuan')).toBeNull();
    expect(schemeValid(st, 'cao', 'jianmeng', 'liuzhang')).toBeTruthy();
    for (let i = 0; i < 40 && n.by.includes('yuan'); i++) { F.scheme = { id: 'jianmeng', target: 'yuan' }; runScheme(st, 'cao'); F.scheme = null; }
    expect(n.by.includes('yuan')).toBe(false);
    for (const o of L) sway(st, 'cao', o, -100);
    leagueTick(st);
    expect(netOn(st, 'cao')).toBeUndefined();
  });
  it('收场：挡住了，各家戒心大减、本方得名望；败了要割地，割去的地原主记着', () => {
    for (const end of ['win', 'lose', 'draw'] as const) {
      const st = game(), L = ['yuan', 'liubiao', 'sunce'];
      dread(st, 'cao', L);
      const n = form(st, 'cao', L);
      strike(st, n);
      const fame = st.facs.cao.prestige, size = countiesOf(st, 'cao').length, was = waryOf(st, 'cao', 'liubiao'), C = cessions(st, n);
      settle(st, n, end);
      expect(netOn(st, 'cao')).toBeUndefined();
      for (const o of L) expect(atWar(st, 'cao', o)).toBe(false);
      expect(waryOf(st, 'cao', 'liubiao')).toBeLessThan(was * 0.65);
      if (end === 'lose') expect(st.facs.cao.prestige).toBeGreaterThan(fame);
      if (end !== 'win') { expect(countiesOf(st, 'cao').length).toBe(size); continue; }
      expect(countiesOf(st, 'cao').length).toBe(size - C.length);
      for (const x of C) if (x.c.core !== x.to) expect(x.c.core).toBe('cao');
    }
  });
  it('打玩家的不会自己收场：先来问，拖两季再按例办', () => {
    const st = game();
    dread(st, 'cao', ['yuan', 'liubiao', 'sunce']);
    const n = form(st, 'cao', ['yuan', 'liubiao', 'sunce']);
    strike(st, n);
    for (const o of n.by) rel(st, o, 'cao').score = o < 'cao' ? -80 : 80; // 打得各家都撑不住
    for (const o of n.by) { const r = rel(st, 'cao', o); r.score = Math.abs(r.score) * ('cao' < o ? 1 : -1); }
    expect(verdict(st, n)).toBe('lose');
    leagueTick(st);
    expect(n.end).toBe('lose');
    expect(say(st, 'net_he')?.title).toBe('各方请求罢兵');
    st.turn += 2; leagueTick(st);
    expect(netOn(st, 'cao')).toBeUndefined();
  });
  it('从容难度下，网只守不攻', () => {
    const st = game();
    st.level = 'easy';
    dread(st, 'cao', ['yuan', 'liubiao', 'sunce', 'mateng'], 90);
    const n = form(st, 'cao', ['yuan', 'liubiao', 'sunce', 'mateng']);
    n.t -= 5;
    for (let i = 0; i < 30; i++) { for (const o of n.by) sway(st, 'cao', o, 50); leagueTick(st); }
    expect(n.warn).toBeUndefined();
    expect(n.war).toBeUndefined();
  });
});

describe('玩家入网', () => {
  it('倡议、传檄、退出', () => {
    const st = game('sunce'), F = st.facs.sunce;
    F.coin = 900; F.prestige = 200;
    dread(st, 'cao', ['yuan', 'liubiao', 'mateng']);
    expect(answerers(st, 'sunce', 'cao').length).toBeGreaterThanOrEqual(2);
    rel(st, 'sunce', 'cao').truce = 0; rel(st, 'sunce', 'cao').ally = false;
    expect(whyPropose(st, 'sunce', 'cao')).toBeNull();
    propose(st, 'sunce', 'cao');
    const n = netWith(st, 'sunce')!;
    expect(n.head).toBe('sunce');
    leagueTick(st);
    expect(n.war).toBeUndefined(); // 玩家当盟主，不替玩家动手
    expect(F.buffs?.some((b) => b.id === 'ward')).toBe(true);
    st.turn++; urge(st, 'sunce');
    expect(n.war).toBe(st.turn);
    expect(atWar(st, 'sunce', 'cao')).toBe(true);
    expect(say(st, 'net_xi')).toBeUndefined(); // 自己传的檄，不再来问
    leave(st, 'sunce');
    expect(netWith(st, 'sunce')).toBeUndefined();
    expect(whyEnter(st, 'sunce', n)).toBeTruthy();
    expect(faults(st)).toEqual([]);
  });
  it('一家只入一张网', () => {
    const st = game();
    dread(st, 'cao', ['yuan', 'liubiao', 'sunce']); dread(st, 'liuzhang', ['liubiao', 'mateng', 'zhanglu']);
    form(st, 'cao', ['yuan', 'liubiao', 'sunce']);
    expect(whyNotJoin(st, 'liubiao', 'liuzhang')).toBe('已入他网');
  });
});

describe('包围网的事件', () => {
  /** 逐个选项办一遍，都不出毛病 */
  const every = (st: GameState, id: string) => {
    const e = say(st, id)!;
    expect(e.options.length).toBeGreaterThanOrEqual(2);
    for (const o of e.options) for (const x of [o.label, ...o.effects]) expect(x).not.toMatch(/NaN|undefined|\d\.\d/);
    for (const o of e.options.filter((x) => !x.disabled)) {
      const s = structuredClone(st); s.pending = [structuredClone(e)]; stale(s);
      chooseEvent(s, e.id, o.id);
      expect(faults(s), `${id} ${o.id}`).toEqual([]);
    }
    return e;
  };
  it('结网、传檄、和约三样', () => {
    const st = game(), L = ['yuan', 'liubiao', 'sunce'];
    st.facs.cao.coin = 5000; st.facs.cao.grain = 9000;
    dread(st, 'cao', L);
    const c = countiesOf(st, 'cao').find((x) => x.id !== st.facs.cao.capital)!; c.core = 'liubiao'; stale(st);
    const n = form(st, 'cao', L);
    every(st, 'net_jie');
    n.warn = st.turn;
    every(st, 'net_warn');
    strike(st, n);
    for (const end of ['win', 'lose', 'draw'] as const) { n.end = end; delete st.flags.net_he_t; every(st, 'net_he'); }
  });
  it('邀入、传檄、小国请附', () => {
    const st = game('sunce'), L = ['yuan', 'liubiao', 'mateng'];
    st.facs.sunce.coin = 900; st.facs.sunce.grain = 3000;
    dread(st, 'cao', L); rel(st, 'sunce', 'cao').truce = 0; rel(st, 'sunce', 'cao').ally = false;
    for (const o of L) stopWar(rel(st, 'sunce', o));
    const n = form(st, 'cao', L);
    for (let i = 0; i < 20 && !st.pending.length; i++) { const d = DEFS.find((x) => x.id === 'net_yao')!; if (d.when(st, 'sunce')) break; }
    every(st, 'net_yao');
    enter(st, n, 'sunce');
    strike(st, n);
    every(st, 'net_xi');
  });
});

it('整局：200 年开局电脑自己走十二年，网和戒心不出毛病', () => {
  const st = fresh({ player: 'cao', scenario: '200', seed: 33, aiAll: true });
  let nets = 0;
  for (let i = 0; i < 24 && !st.over; i++) { runDays(st, 180, { aiAll: true }); nets = Math.max(nets, st.nets?.length ?? 0); expect(faults(st)).toEqual([]); }
  expect(nets).toBeGreaterThan(0);
  expect(NET.few).toBe(3);
}, 300000);

it('立国时就占着大半的（罗马、贵霜），不去扩张就没有人忌；又多占了才算', () => {
  const st = fresh({ player: 'daqin', scenario: '200', seed: 5 });
  expect(extent(st, 'daqin')).toBeGreaterThan(0.5);
  expect(swell(st, 'daqin')).toBe(0);
  for (let i = 0; i < 12; i++) waryTick(st);
  expect(Object.keys(st.facs.daqin.wary ?? {})).toEqual([]);
  grow(st, 'daqin', 'anxi', 3);
  expect(swell(st, 'daqin')).toBeGreaterThan(0);
});
