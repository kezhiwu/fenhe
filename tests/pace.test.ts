// 事件的节奏：散在整月里，从开局匀到终局；攻城各有各的日子；消息不刷屏
import { describe, expect, it } from 'vitest';
import { fresh } from './fresh';
import type { GameEvent, GameState } from '../src/engine/core/types';
import { absDay, DAYS, ifLucky, turnOf } from '../src/engine/core/util';
import { nextStorm, stormToday, XUN } from '../src/engine/world/field';
import { COMMON_EVENTS } from '../src/engine/tales/common_tales';
import { chooseEvent, DEFS, whose } from '../src/engine/tales/events';
import { dueEvent, idle, paceOf, queue } from '../src/engine/tales/pace';
import { runDays, tickDay } from '../src/engine/game/clock';

const game = (player: string, scenario: string) => { const st = fresh({ player, scenario, seed: 3 }); return st; };
/** 玩几年，每件事一到就选头一项；返回每件事到的日子。任务裁定以后当场给出的结果，与那一件算作一回 */
function play(st: GameState, years: number) {
  const at: { day: number; id: string }[] = [];
  st.auto = true;
  for (let i = 0; i < DAYS * 4 * years && !st.over; i++) {
    for (let e = dueEvent(st); e; e = dueEvent(st)) { if (!(e.data?.fin && at[at.length - 1]?.day === absDay(st))) at.push({ day: absDay(st), id: e.def }); chooseEvent(st, e.id, (e.options.find((o) => !o.disabled) ?? e.options[0]).id); }
    tickDay(st, { ask: false });
  }
  return at;
}

describe('事件不挤在月初', () => {
  for (const [who, sc] of [['cao', '200'], ['gaogouli', '190']] as const) it(`${who} 玩三年：上中下旬都有事，隔几天才来一件`, () => {
    const L = play(game(who, sc), 3), third = [0, 0, 0];
    for (const x of L) third[Math.floor((x.day % 30) / 10)]++;
    expect(L.length).toBeGreaterThanOrEqual(12);
    expect(L.length).toBeLessThanOrEqual(36);
    for (const n of third) expect(n).toBeGreaterThanOrEqual(2);
    expect(Math.max(...third) / L.length).toBeLessThan(0.65);
    const days = L.map((x) => x.day), gap = days.slice(1).map((d, i) => d - days[i]);
    expect(Math.min(...gap)).toBeGreaterThanOrEqual(1); // 一天不弹两件
    expect(gap.filter((g) => g < 8).length / gap.length).toBeLessThan(0.35); // 挨得近的只是等不得的事
    expect(Math.max(...gap)).toBeLessThan(200); // 也不会大半年没动静
  }, 90000);

  it('一口气送来好几件，也是一天一件、隔开几天', () => {
    const st = game('cao', '200'), ev = (i: number): GameEvent => ({ id: 'x' + i, def: 'notice', title: '', body: '', options: [{ id: 'ok', label: '', effects: [] }] });
    st.pending = [];
    for (let i = 0; i < 5; i++) queue(st, ev(i), i % 2);
    const at = st.pending.map((e) => e.at!).sort((a, b) => a - b);
    for (let i = 1; i < at.length; i++) expect(at[i] - at[i - 1]).toBeGreaterThanOrEqual(8);
  });
});

describe('后期也有事', () => {
  const ripe = (st: GameState) => { paceOf(st).seen = {}; return ifLucky(() => DEFS.filter((d) => idle(d) && whose(st, d)?.[0] === st.player && d.when(st, st.player))); };
  for (const [who, sc] of [['cao', '200'], ['sunce', '200'], ['daqin', '190'], ['gaogouli', '190'], ['xiongnu', '190']] as const) it(`${who}：到哪一年，手边都有二十件以上的寻常事可讲`, () => {
    const st = game(who, sc);
    for (const y of [202, 225, 250, 278]) {
      st.turn = turnOf(y) + (y % 4);
      expect(ripe(st).filter((d) => d.repeat).length, `${y} 年`).toBeGreaterThanOrEqual(20);
    }
  });
});

describe('新写的寻常事', () => {
  for (const [who, sc] of [['cao', '200'], ['daqin', '190'], ['xiongnu', '190']] as const) it(`${who}：每一件、每个选项都走得通，话里没有漏填的空`, () => {
    const st0 = game(who, sc); let seen = 0;
    runDays(st0, 95); // 过了头一季，才有一季的进项可算
    for (const d of COMMON_EVENTS) {
      const st = structuredClone(st0), later = /^cx_(\w+)_([a-d])$/.exec(d.id);
      st.pending = [];
      if (later) st.flags['cxf_' + later[1]] = `${later[2]}@-99@${st.facs[who].capital}`; // 当作前事早已选过
      if (!d.who(st) || !d.when(st, who)) continue;
      seen++;
      const n = d.make(structuredClone(st), who).options.length;
      expect(n).toBeGreaterThanOrEqual(2);
      for (let i = 0; i < n; i++) {
        const s = structuredClone(st), ev: GameEvent = { ...d.make(s, who), id: 'x', def: d.id };
        const all = [ev.title, ev.body, ...ev.options.flatMap((o) => [o.label, ...o.effects])].join('|');
        expect(all, d.id).not.toMatch(/[{}]|undefined|NaN/);
        for (const o of ev.options) expect(o.effects.length, `${ev.title}：${o.label}`).toBeGreaterThan(0);
        d.apply(s, who, ev.options[i].id, ev);
      }
    }
    expect(seen).toBeGreaterThanOrEqual(who === 'xiongnu' ? 15 : 30);
  });

  it('进项再薄的小国，贵的也比便宜的贵', () => {
    const st = game('gaogouli', '190'), d = COMMON_EVENTS.find((x) => x.id === 'cx_louyu')!;
    runDays(st, 95);
    const o = d.make(st, 'gaogouli').options, coin = (i: number) => Number(/钱 −(\d+)/.exec(o[i].effects.join('，'))![1]);
    expect(coin(0)).toBeGreaterThan(coin(1) * 3); // 整个重修，比只补一个洞贵得多
  });

  it('有下文的事：选了那一项，隔几季后续才来；选了别的就没有', () => {
    const st = game('cao', '200'), by = (id: string) => COMMON_EVENTS.find((d) => d.id === id)!;
    const head = by('cx_shuizheng'), tail = by('cx_shuizheng_a');
    const pick = (opt: string) => { const s = structuredClone(st), ev: GameEvent = { ...head.make(s, 'cao'), id: 'x', def: head.id }; head.apply(s, 'cao', opt, ev); return s; };
    const a = pick('a'), b = pick('b');
    expect(tail.who(a)).toBeNull(); // 还早
    a.turn += 10; b.turn += 10;
    expect(tail.who(a)).toBe('cao');
    expect(tail.who(b)).toBeNull();
    const ev: GameEvent = { ...tail.make(a, 'cao'), id: 'y', def: tail.id };
    expect(ev.title).toBe('渠畔水约');
    expect(tail.who(a)).toBeNull(); // 讲过就完了
  });
});

describe('攻城的日子', () => {
  it('每座城十天轮一回，天下的城不挤在同一天', () => {
    const st = game('cao', '200'), by = Array(XUN).fill(0);
    for (const c of st.counties) {
      let n = 0;
      for (let d = 0; d < XUN; d++) { st.day = d; if (stormToday(st, c.id)) { n++; by[d]++; expect(nextStorm(st, c.id)).toBe(0); } }
      expect(n).toBe(1);
    }
    for (const n of by) expect(n).toBeGreaterThan(st.counties.length / 25);
  });
});
