// 战况里会动的画：战报写得出的每一种经过都要演得完，倒下的人数和战报对得上
import { describe, expect, it } from 'vitest';
import type { BattleReport, BattleTac, GameState, Ranks } from '../src/engine/core/types';
import { county } from '../src/engine/core/util';
import { newGame } from '../src/engine/game/start';
import { type AttId, ctxOf, type DefId, TACTICS } from '../src/engine/war/tactics';
import { fought, outcome, tell } from '../src/engine/war/tale';
import { ACTS } from '../src/ui/scene/battle/acts';
import { Show } from '../src/ui/scene/battle/play';

const st: GameState = newGame({ player: 'cao', scenario: '200', seed: 3 }); st.pending = [];
const c = county(st, 'guandu'), a = st.armies.find((x) => x.fac === 'yuan' && x.gen)!, x = ctxOf(st, c, [a]);
const R = (n: number): Ranks => [['inf', n * 0.6], ['arc', n * 0.2], ['cav', n * 0.2]];
/** 打法、成败、胜负、时节的各种搭配写出来的战报 */
function* reports(): Generator<BattleReport> {
  const A = TACTICS.filter((t) => t.role === 'att'), D = TACTICS.filter((t) => t.role === 'def'), t0 = st.turn;
  let k = 0;
  for (const p of A) for (const q of D) for (const okA of p.sure ? [null] : [true, false]) for (const okD of q.sure ? [null] : [true, false]) for (const d of [0.5, 0.2, 0.02, -0.2, -0.5]) {
    k++; st.turn = t0 + (k % 8); c.lat = k % 3 ? 35 : 25; x.season = (st.turn - 1) % 4; x.siege = k % 4 === 0 ? 0.4 : 0;
    const duel = k % 9 === 0 && d > 0 ? { win: x.A.gen!.id, lose: x.D.gen?.id ?? 'caocao' } : undefined;
    const T: BattleTac = { att: p.id as AttId, def: q.id as DefId, okA: q.id === 'kong' && okD ? null : okA, okD, why: okA === false ? (['foil', 'seen', 'luck'] as const)[k % 3] : undefined, genA: k % 5 ? x.A.gen?.id : undefined, genD: k % 7 ? 'caoren' : undefined, lossA: 1 + (k % 3), lossD: 1, story: [], ranks: [R(14), R(9)], duel };
    const b = { county: c.id, att: { fac: 'yuan', n: 14, loss: 1 }, def: { fac: 'cao', n: 9, loss: 1 }, d, p: 0.3, captured: d > 0.4 && k % 2 === 0, garrison: k % 6 === 0, mods: [], tac: T } as unknown as BattleReport;
    Object.assign(T, tell(st, x, b)); yield b;
  }
  st.turn = t0;
}
const all = [...reports()];

describe('战况的画面', () => {
  it('战报用到的每一段，戏本里都有', () => {
    const used = new Set(all.flatMap((b) => b.tac!.acts!));
    expect(used.size).toBeGreaterThan(60);
    expect([...used].filter((y) => !ACTS[y])).toEqual([]);
  });
  it('每一种经过都演得完：次序对、不出错、倒下的人数和战报相当', () => {
    const seen = new Set<string>(); let n = 0, off = 0;
    for (const b of all) {
      const key = b.tac!.acts!.join(); if (seen.has(key)) continue; seen.add(key); n++;
      const said: number[] = [], S = new Show(st, b, { beat: (i) => said.push(i) }), total = [S.F.A.men.length, S.F.D.men.length], want = [0, 1].map((s) => S.beats.reduce((m, q) => m + q.down[s], 0));
      for (let i = 0; i < 90 * 20 && !S.over; i++) S.step(1 / 20);
      expect(S.over, key).toBe(true); expect(said, key).toEqual(b.tac!.story.map((_, i) => i));
      expect(S.F.t, key).toBeLessThan(45);
      const dead = [S.F.A, S.F.D].map((H) => H.men.filter((m) => m.dead >= 0).length);
      for (const H of [S.F.A, S.F.D]) for (const m of [...H.men, H.gen, H.lord]) if (m) expect(Number.isFinite(m.x + m.z + m.up + m.a), key).toBe(true);
      for (const s of [0, 1]) { expect(dead[s], key).toBeLessThanOrEqual(total[s]); off += Math.abs(dead[s] - want[s]); }
    }
    expect(n).toBeGreaterThan(150);
    expect(off / n / 2, '每边平均差几个').toBeLessThan(0.6);
  });
  it('跳到下一段、跳过全场，演到的地方和照常看一样', () => {
    for (const b of all.filter((_, i) => i % 40 === 0)) {
      const said: number[] = [], S = new Show(st, b, { beat: (i) => said.push(i) }); S.step(1 / 30);
      for (let i = 0; i < S.beats.length && !S.over; i++) S.hurry();
      expect(S.over).toBe(true); expect(said).toEqual(S.beats.map((_, i) => i));
      const quiet: string[] = [], Q = new Show(st, b, { hear: (y) => quiet.push(y), beat: () => quiet.push('段'), cry: (t) => quiet.push(t) }); Q.finish();
      expect(Q.over).toBe(true); expect(Q.i).toBe(S.i); expect(quiet).toEqual([]);
    }
  });
  it('旧战报没记段子和兵种，也演得出来', () => {
    const b = structuredClone(all[7]); delete b.tac!.acts; delete b.tac!.ranks; delete b.tac!.mark;
    const S = new Show(st, b); S.finish(); expect(S.beats).toHaveLength(b.tac!.story.length); expect(S.F.A.men.length).toBeGreaterThan(5);
  });
  it('季报里并成一条的仗，战况照写下经过的那一天算', () => {
    const b = structuredClone(all[7]); b.tac!.mark = { d: 0.4, n: [14, 9], captured: false };
    const merged: BattleReport = { ...b, d: -0.5, captured: true, att: { ...b.att, n: 30, loss: 9 }, def: { ...b.def, n: 20, loss: 7 } }, f = fought(merged);
    expect(outcome(f, 'yuan').t).toBe('大捷'); expect([f.att.n, f.att.loss, f.def.n, f.def.loss]).toEqual([14, b.tac!.lossA, 9, b.tac!.lossD]);
  });
});
