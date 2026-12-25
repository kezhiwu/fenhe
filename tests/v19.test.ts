// v1.9：献策一季至多两条、人物事件链续篇、往事、幼主辅政
import { describe, expect, it } from 'vitest';
import { adoptCounsel, counselText, counselTick, COUNSEL, rejectCounsel } from '../src/engine/counsel';
import { chooseEvent, checkEvents } from '../src/engine/events';
import { endTurn, mutate, newGame } from '../src/engine/game';
import { kill } from '../src/engine/life';
import { PEOPLE_CHAINS } from '../src/engine/people_chains';
import { PEOPLE_TALES } from '../src/engine/people_tales';
import type { GameState } from '../src/engine/types';
import { armiesOf, char, countiesOf, county } from '../src/engine/util';
import { revive } from '../src/ui/saves';
import { setOwner } from '../src/engine/land';

const def = (id: string) => [...PEOPLE_CHAINS, ...PEOPLE_TALES].find((d) => d.id === id)!;
/** 把某个事件当场摆到玩家面前并选一项（不管随机与冷却） */
function play(st: GameState, id: string, opt: string): GameState {
  const f = st.player;
  const ev = { ...def(id).make(st, f), id: `t-${id}`, def: id };
  expect(ev.body).not.toMatch(/undefined|NaN/);
  expect(ev.options.some((o) => o.id === opt)).toBe(true);
  return mutate(st, (s) => { s.pending = [ev]; chooseEvent(s, ev.id, opt); });
}
const quiet = (player: string, scenario: string, n: number) => {
  let st = newGame({ player, scenario, seed: 5 });
  for (let i = 0; i < n; i++) { st = mutate(st, (s) => { s.pending = []; }); st = endTurn(st); }
  return mutate(st, (s) => { s.pending = []; });
};

describe('献策：一兵一民', () => {
  it('两条策出自两个人，一条兵事一条民政，各断各的', () => {
    let st = quiet('cao', '200', 3);
    let guard = 0;
    while ((st.counsels?.length ?? 0) < 2 && guard++ < 40) st = mutate(st, (s) => { s.turn += 5; counselTick(s); });
    expect(st.counsels).toHaveLength(2);
    const [a, b] = st.counsels!;
    expect(a.by).not.toBe(b.by);
    const after = mutate(st, (s) => rejectCounsel(s, 1));
    expect(after.counsels).toEqual([a]);
    expect(char(after, b.by)!.loyalty).toBeLessThan(char(st, b.by)!.loyalty);
    expect(char(after, a.by)!.loyalty).toBe(char(st, a.by)!.loyalty);
  });
  it('钱不够就不能采纳，也不扣钱', () => {
    const st = mutate(quiet('cao', '200', 3), (s) => { s.facs.cao.coin = 10; s.counsels = [{ by: 'xunyu', k: 'calm', t: s.facs.cao.capital, cost: 60, turn: s.turn }]; });
    expect(counselText(st)!.why).toBe('钱不足');
    const after = mutate(st, (s) => adoptCounsel(s));
    expect(after.facs.cao.coin).toBe(10);
    expect(after.counsels).toHaveLength(1);
  });
  it('增守、荐贤、图远、宴饮各有实效', () => {
    const base = mutate(quiet('cao', '200', 3), (s) => { s.facs.cao.coin = 900; s.facs.cao.manpower = 20; });
    const go = (c: NonNullable<GameState['counsels']>[number]) => mutate(base, (s) => { s.counsels = [c]; adoptCounsel(s); });
    const seat = countiesOf(base, 'cao').find((c) => c.kind === 'seat' && c.id !== base.facs.cao.capital)!;
    const men = (s: GameState) => armiesOf(s, 'cao').filter((a) => a.loc === seat.id).reduce((n, a) => n + a.inf, 0);
    const g = go({ by: 'guojia', k: 'guard', t: seat.id, x: 'yuan', cost: 50, turn: base.turn });
    expect(men(g) - men(base)).toBeCloseTo(COUNSEL.guardMen);
    const a = go({ by: 'xunyu', k: 'appoint', t: 'manchong', x: seat.id, turn: base.turn });
    expect(county(a, seat.id).governor).toBe('manchong');
    expect(char(a, 'manchong')!.tales!.at(-1)!.x).toContain('荀彧');
    const target = base.counties.find((c) => c.kind === 'seat' && c.owner === 'liubiao')!;
    expect(go({ by: 'guojia', k: 'strike', t: target.id, cost: 60, turn: base.turn }).facs.cao.claims).toContain(target.jun);
    const w = go({ by: 'xunyu', k: 'feast', t: 'cao', cost: 40, turn: base.turn });
    expect(w.facs.cao.coin).toBe(860);
    expect(w.facs.cao.feast).toBe(base.turn);
  });
  it('v1.8 以前的存档：单条献策转成列表', () => {
    const st = quiet('cao', '200', 2) as GameState & { counsel?: unknown };
    delete st.counsels;
    st.counsel = { by: 'xunyu', k: 'farm', t: 'cao', cost: 80, turn: st.turn };
    const r = revive(structuredClone(st))! as typeof st;
    expect(r.counsels).toHaveLength(1);
    expect(r.counsel).toBeUndefined();
  });
});

describe('人物事件链续篇', () => {
  it('义弟被围，死守不成就被擒；不去救，归来后兄弟离心，谢过才和好', () => {
    const st = mutate(quiet('cao', '200', 3), (s) => {
      const a = armiesOf(s, 'cao').find((x) => x.gen && x.gen !== 'caocao')!;
      char(s, a.gen)!.sworn = 'caocao';
      s.rels['cao|yuan'].war = true;
      s.armies.push({ id: 'foe', fac: 'yuan', inf: 90, cav: 0, arc: 0, morale: 90, loc: a.loc, order: { k: 'hold' } });
    });
    const id = String(def('yi_wei').make(st, 'cao').data!.c);
    // 换几个随机状态，直到力竭被擒的那三成
    let caught: GameState | undefined;
    for (let i = 1; i < 40 && !caught; i++) { const x = play(mutate(st, (s) => { s.rngState = i * 7919; }), 'yi_wei', 'hold'); if (char(x, id)!.status === 'captive') caught = x; }
    expect(caught).toBeTruthy();
    expect(def('yi_jiu').when(caught!, 'cao')).toBe(true);
    let s2 = play(caught!, 'yi_jiu', 'leave');
    s2 = mutate(s2, (s) => { const c = char(s, id)!; c.status = 'active'; c.captor = undefined; });
    const low = char(s2, id)!.loyalty;
    s2 = play(s2, 'yi_li', 'beg');
    expect(char(s2, id)!.loyalty).toBeGreaterThan(low);
    expect(char(s2, id)!.sworn).toBe('caocao');
    expect(char(s2, id)!.tales!.length).toBeGreaterThanOrEqual(2);
  });
  it('廷前争策：从速战之议而拓地，主战者献策得验；失地则未纳谏言', () => {
    const st = mutate(quiet('cao', '200', 5), (s) => { s.rels['cao|yuan'].war = true; });
    const s1 = play(st, 'tz_zheng', 'a');
    const [, , a, b] = String(s1.flags.tz_open).split(':');
    const later = (n: number) => mutate(s1, (s) => {
      s.turn += 6;
      const own = countiesOf(s, 'cao'), other = s.counties.filter((c) => c.owner === 'yuan');
      if (n > 0) setOwner(s, other[0], 'cao'); else setOwner(s, own.find((c) => c.id !== s.facs.cao.capital)!, 'yuan');
    });
    expect(def('tz_yan').make(later(1), 'cao')).toMatchObject({ title: '献策得验', data: { c: a } });
    expect(def('tz_yan').make(later(-1), 'cao')).toMatchObject({ title: '未纳谏言', data: { c: b } });
    const jailed = play(later(-1), 'tz_yan', 'anger');
    expect(jailed.armies.some((x) => x.gen === b) || jailed.counties.some((x) => x.governor === b) || jailed.facs.cao.advisor === b).toBe(false);
    expect(jailed.flags.tz_open).toBeUndefined();
  });
  it('争储之后有萧墙之祸，出镇的那位当上太守', () => {
    const st = mutate(quiet('yuan', '200', 3), (s) => { s.flags.zs_lose = `yuantan:yuanshang:${s.turn - 4}`; });
    expect(char(st, 'yuantan')!.fac).toBe('yuan');
    const s1 = play(st, 'zs_qiang', 'far');
    expect(s1.counties.some((c) => c.governor === 'yuantan')).toBe(true);
    expect(s1.flags.zs_lose).toBeUndefined();
  });
  it('学有所成得特质', () => {
    const st = mutate(quiet('cao', '200', 3), (s) => { s.flags.zsl_caopi = 'gov'; s.flags.zslt_caopi = s.turn - 8; const c = char(s, 'caopi')!; c.status = 'active'; c.fac = 'cao'; });
    expect(char(play(st, 'zs_cheng', '治世'), 'caopi')!.traits).toContain('治世');
  });
});

describe('托孤', () => {
  it('孙策遇刺，张昭受托辅佐孙权，几季内就有权臣辅政', () => {
    let st = newGame({ player: 'sunce', scenario: '200', seed: 5 });
    let hit = false;
    for (let i = 0; i < 14 && !hit; i++) {
      for (const e of st.pending) if (e.def === 'tg_quan') hit = true;
      while (st.pending.length) { const e = st.pending[0]; st = mutate(st, (s) => chooseEvent(s, e.id, e.options.find((o) => !o.disabled)!.id)); }
      st = endTurn(st);
    }
    expect(char(st, 'zhangzhao')!.regent).toBe('sunquan');
    expect(hit).toBe(true);
  });
  it('幼主即位而无人受托，众臣推一位辅政', () => {
    const st = mutate(quiet('cao', '200', 2), (s) => {
      for (const c of s.chars) if (c.father === 'caocao' || (c.father && c.father === char(s, 'caocao')!.father && c.id !== 'caocao')) { c.father = undefined; }
      s.facs.cao.heir = undefined;
      const kid = char(s, 'caopi')!; kid.father = 'caocao'; kid.status = 'unborn'; kid.born = 193;
      kill(s, char(s, 'caocao')!);
    });
    expect(st.facs.cao.ruler).toBe('caopi');
    expect(st.chars.filter((c) => c.regent === 'caopi' && c.status === 'active')).toHaveLength(1);
  });
});

it('忠诚不超过 100', () => {
  let st = quiet('cao', '200', 6);
  st = mutate(st, (s) => { for (const c of s.chars) if (c.fac === 'cao') { c.sworn = 'caocao'; c.titled = true; c.loyalty = 100; } });
  st = endTurn(st);
  expect(Math.max(...st.chars.map((c) => c.loyalty))).toBeLessThanOrEqual(100);
  checkEvents(st); // 不报错即可
});
