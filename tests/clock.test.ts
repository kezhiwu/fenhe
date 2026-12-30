import { describe, expect, it } from 'vitest';
import { fresh } from './fresh';
import { keepArmies } from '../src/engine/core/armies';
import type { GameState } from '../src/engine/core/types';
import { absDay, atWar, county, DAYS, rel, size } from '../src/engine/core/util';
import { atGate, canEnter, onRoad, stormToday, XUN } from '../src/engine/world/field';
import { neighbors } from '../src/engine/world/map';
import { enqueue } from '../src/engine/econ/build';
import { applyEconomy } from '../src/engine/econ/econ';
import { setDest } from '../src/engine/war/march';
import { legDays } from '../src/engine/war/road';
import { dueEvent } from '../src/engine/tales/pace';
import { runDays, tickDay } from '../src/engine/game/clock';
import { newGame } from '../src/engine/game/start';

const game = (player = 'cao', scenario = '200') => { const st = fresh({ player, scenario, seed: 11, mode: 'expected' }); return st; };
/** 只留玩家和一家敌人能动，别的都按兵不动 */
const quiet = (st: GameState) => { for (const f of Object.keys(st.facs)) if (f !== st.player) keepArmies(st, (a) => a.fac !== f || a.order.k !== 'attack'); return st; };

describe('日历制', () => {
  it('九十天过完正好翻一季，日子归零', () => {
    const st = game();
    const t = st.turn;
    for (let i = 0; i < DAYS - 1; i++) tickDay(st, { ask: false });
    expect(st.turn).toBe(t);
    expect(st.day).toBe(DAYS - 1);
    const b = tickDay(st, { ask: false });
    expect(b.season).toBe(true);
    expect(st.turn).toBe(t + 1);
    expect(st.day).toBe(0);
    expect(st.report?.turn).toBe(t);
  });

  it('军队按里程走：没走到不算进城，走满天数才到', () => {
    const st = quiet(game());
    const a = st.armies.find((x) => x.fac === 'cao' && neighbors(x.loc).some((n) => county(st, n).owner === 'cao'))!;
    const from = a.loc, to = neighbors(from).find((n) => county(st, n).owner === 'cao')!;
    a.order = { k: 'move', to };
    const need = legDays(st, a, from, to);
    expect(need).toBeGreaterThanOrEqual(2);
    for (let i = 0; i < need - 1; i++) tickDay(st, { ask: false });
    expect(a.loc).toBe(from);
    expect(onRoad(a)).toBe(true);
    tickDay(st, { ask: false });
    expect(a.loc).toBe(to);
    expect(a.leg).toBeUndefined();
  });

  it('半路改主意：走了几天，就要几天走回来', () => {
    const st = quiet(game());
    const a = st.armies.find((x) => x.fac === 'cao' && neighbors(x.loc).some((n) => county(st, n).owner === 'cao' && legDays(st, x, x.loc, n) > 6))!;
    const from = a.loc, to = neighbors(from).find((n) => county(st, n).owner === 'cao' && legDays(st, a, from, n) > 6)!;
    a.order = { k: 'move', to };
    for (let i = 0; i < 4; i++) tickDay(st, { ask: false });
    a.order = { k: 'hold' };
    for (let i = 0; i < 3; i++) tickDay(st, { ask: false });
    expect(onRoad(a)).toBe(true);
    tickDay(st, { ask: false });
    expect(a.leg).toBeUndefined();
    expect(a.loc).toBe(from);
  });

  it('兵到城下才开打，到了那座城的日子才攻，十天一阵', () => {
    const st = quiet(game());
    const a = st.armies.filter((x) => x.fac === 'cao').sort((p, q) => size(q) - size(p)).find((x) => neighbors(x.loc).some((n) => canEnter(st, x, n) === 'attack'))!;
    const to = neighbors(a.loc).find((n) => canEnter(st, a, n) === 'attack')!;
    a.order = { k: 'attack', to };
    const need = legDays(st, a, a.loc, to);
    const seen: number[] = [];
    for (let i = 0; i < 60 && county(st, to).owner !== 'cao'; i++) {
      const today = stormToday(st, to), b = tickDay(st, { ask: false });
      if (b.rounds.some((r) => r.county === to && r.att.fac === 'cao')) { expect(today).toBe(true); seen.push(i); if (seen.length === 1) expect(atGate(a) || county(st, to).owner === 'cao').toBe(true); }
      if (!st.armies.includes(a) || (a.order.k as string) === 'hold') break;
    }
    expect(seen.length).toBeGreaterThan(0);
    expect(seen[0]).toBeGreaterThanOrEqual(need);
    for (const d of seen) expect((d - seen[0]) % XUN).toBe(0);
  });

  it('远行一程接一程，到了报一声', () => {
    const st = quiet(game());
    const mine = new Set(st.counties.filter((c) => c.owner === 'cao').map((c) => c.id));
    const a = st.armies.find((x) => x.fac === 'cao' && mine.has(x.loc) && neighbors(x.loc).some((n) => mine.has(n) && neighbors(n).some((m) => mine.has(m) && m !== x.loc && !neighbors(x.loc).includes(m))))!;
    const mid = neighbors(a.loc).filter((n) => mine.has(n));
    const far = mid.flatMap((n) => neighbors(n)).find((m) => mine.has(m) && m !== a.loc && !neighbors(a.loc).includes(m))!;
    setDest(st, a.id, far);
    let said = false;
    for (let i = 0; i < 80 && !said; i++) said = tickDay(st, { ask: false }).notes.some((n) => n.k === 'arrive' && n.at === far);
    expect(said).toBe(true);
    expect(a.loc).toBe(far);
    expect(a.dest).toBeUndefined();
  });

  it('军议先问后打，同一天不问第二遍', () => {
    let hit = 0;
    for (const player of ['cao', 'yuan']) {
      const st = newGame({ player, scenario: '200', seed: 5 });
      for (let i = 0; i < 360 && !st.over; i++) {
        st.pending = [];
        for (const a of st.armies) if (a.fac === player && a.order.k === 'hold' && !a.leg && a.morale > 60 && size(a) > 5) { const to = neighbors(a.loc).find((n) => canEnter(st, a, n) === 'attack'); if (to) a.order = { k: 'attack', to }; }
        const d = absDay(st);
        const b = tickDay(st);
        if (b.councils) { hit++; expect(absDay(st)).toBe(d); for (const k of b.councils) expect(stormToday(st, k.county)).toBe(true); const again = tickDay(st); expect(again.councils).toBeUndefined(); expect(absDay(st)).toBe(d + 1); }
      }
    }
    expect(hit).toBeGreaterThan(0);
  });

  it('事件各有各的日子，没到那天不送到案前', () => {
    const st = game();
    st.pending = []; // 开局的引子不算
    for (let i = 0; i < DAYS * 8 && !st.pending.length; i++) tickDay(st, { ask: false });
    expect(st.pending.length).toBeGreaterThan(0);
    const ev = st.pending[0];
    expect(ev.at).toBeGreaterThanOrEqual(absDay(st) - 1);
    ev.at = absDay(st) + 2;
    st.pending = [ev];
    for (let i = 0; i < 2; i++) { expect(dueEvent(st)).toBeUndefined(); st.day! += 1; }
    expect(dueEvent(st)).toBe(ev);
  });

  it('电脑全打五年：状态不坏，兵不在空处', () => {
    const st = newGame({ player: 'cao', scenario: '190', seed: 21, aiAll: true });
    runDays(st, DAYS * 20, { aiAll: true });
    for (const a of st.armies) {
      expect(size(a)).toBeGreaterThan(0);
      expect(county(st, a.loc)).toBeTruthy();
      if (a.leg) { expect(a.leg.p).toBeLessThanOrEqual(a.leg.need); expect(a.leg.p).toBeGreaterThanOrEqual(0); expect(neighbors(a.loc)).toContain(a.leg.to); }
    }
    expect(JSON.parse(JSON.stringify(st)).day).toBe(st.day);
  });

  it('休兵之后，围城的退回去', () => {
    const st = quiet(game());
    const a = st.armies.find((x) => x.fac === 'cao' && neighbors(x.loc).some((n) => county(st, n).owner !== 'none' && canEnter(st, x, n) === 'attack'))!;
    const to = neighbors(a.loc).find((n) => county(st, n).owner !== 'none' && canEnter(st, a, n) === 'attack')!, foe = county(st, to).owner;
    a.order = { k: 'attack', to };
    for (let i = 0; i < 3; i++) tickDay(st, { ask: false });
    expect(atWar(st, 'cao', foe)).toBe(true);
    rel(st, 'cao', foe).war = false;
    a.order = { k: 'hold' };
    for (let i = 0; i < 60 && a.leg; i++) tickDay(st, { ask: false });
    expect(a.leg).toBeUndefined();
  });

  it('钱粮逢月底入账，三个月合成一季的账，季报看得到', () => {
    const st = quiet(game()), F = st.facs.cao;
    st.pending = [];
    const at: number[] = [F.coin];
    for (let i = 0; i < DAYS; i++) { const before = F.coin; tickDay(st, { ask: false }); if (i % 30 !== 29 && i % 30 !== 28) continue; if (i % 30 === 28) at.push(before); }
    expect(st.books).toBeUndefined();
    const rep = st.report!.facs.cao, sum = rep.coin.reduce((a, x) => a + x.v, 0);
    expect(sum).toBeGreaterThan(0);
    // 同名条目并成一条
    expect(new Set(rep.coin.map((x) => x.label)).size).toBe(rep.coin.length);
    // 三个月入账之前各看一眼：第二、第三个月比前一个月多出一截
    expect(at[2]).toBeGreaterThan(at[1]);
    expect(at[3]).toBeGreaterThan(at[2]);
  });

  it('按月结三回，和按季结一回，进账相差不大', () => {
    const a = quiet(game()), b = structuredClone(a);
    const one = applyEconomy(a, 'cao').grain.reduce((s, x) => s + x.v, 0);
    let three = 0;
    for (const last of [false, false, true]) three += applyEconomy(b, 'cao', 1 / 3, last).grain.reduce((s, x) => s + x.v, 0);
    expect(Math.abs(three - one)).toBeLessThan(Math.abs(one) * 0.1 + 2);
    expect(b.facs.cao.exhaustion).toBeCloseTo(a.facs.cao.exhaustion, 5); // 厌战只在季末动一回
  });

  it('月底落成的营建都记进季报，一处不漏', () => {
    const st = quiet(game());
    st.pending = [];
    const c = st.counties.find((x) => x.owner === 'cao' && !x.queue.length)!;
    enqueue(st, c, { kind: 'bld', b: 'market' });
    c.queue[0].done = c.queue[0].cost - 0.01;
    const notes = [];
    for (let i = 0; i < 30; i++) notes.push(...tickDay(st, { ask: false }).notes);
    expect(notes.some((n) => n.k === 'built' && n.at === c.id)).toBe(true);
    for (let i = 30; i < DAYS; i++) tickDay(st, { ask: false });
    expect(st.report!.built!.some((x) => x.county === c.id)).toBe(true);
  });
});
