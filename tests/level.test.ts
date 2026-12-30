// 难度三档：寻常等于没有这回事；从容和艰难改的都看得见，算赢的线也跟着动
import { describe, expect, it } from 'vitest';
import { fresh } from './fresh';
import { season } from './help';
import { LEVEL, levelMods, LEVELS, lure, spared } from '../src/engine/core/level';
import type { GameState, Level } from '../src/engine/core/types';
import { mod, modSources } from '../src/engine/world/mods';
import { grandNeed, grandOf } from '../src/engine/world/spheres';
import { unifyNeed } from '../src/engine/realm/closing';

const at = (level: Level | undefined, player = 'cao', scenario = '200'): GameState => { const st = fresh({ player, scenario, seed: 7 }); st.level = level; return st; };
const row = (st: GameState, f: string) => modSources(st, st.facs[f]).filter((s) => s.kind === 'level');

describe('难度三档', () => {
  it('寻常不加不减，加成里也不列；旧存档没有难度就当寻常', () => {
    for (const st of [at('mid'), at(undefined)]) {
      for (const f of Object.keys(st.facs)) expect(levelMods(st, f), f).toBeNull();
      expect(row(st, 'cao')).toEqual([]);
      expect(lure(st, 'cao')).toBe(1);
    }
  });
  it('从容帮自家，艰难帮别家；都列在加成来源里，依附玩家的不沾光', () => {
    const base = at('mid'), g = (st: GameState, f: string) => mod(st, st.facs[f], 'grain'), mid = [g(base, 'cao'), g(base, 'yuan')];
    const easy = at('easy');
    expect(row(easy, 'cao')[0].label).toContain('从容'); expect(row(easy, 'yuan')).toEqual([]);
    expect(g(easy, 'cao') - mid[0]).toBeCloseTo(0.2); expect(g(easy, 'yuan')).toBeCloseTo(mid[1]);
    const hard = at('hard');
    expect(row(hard, 'cao')).toEqual([]); expect(row(hard, 'yuan')[0].label).toContain('艰难');
    expect(g(hard, 'yuan') - mid[1]).toBeCloseTo(0.15);
    hard.facs.yuan.overlord = 'cao'; expect(levelMods(hard, 'yuan')).toBeNull();
  });
  it('从容：开局清静得久，之后来犯的少一半；别家之间照旧', () => {
    const n = (level: Level) => { const st = at(level); let k = 0; for (let t = 0; t < 200; t++) { st.turn = st.t0 + 40 + t; if (spared(st, 'yuan', 'cao', 4)) k++; } return k; };
    expect(n('mid')).toBe(0); expect(n('hard')).toBe(0); expect(n('easy')).toBeGreaterThan(70); expect(n('easy')).toBeLessThan(130);
    const st = at('easy'); st.turn = st.t0 + 6;
    expect(spared(st, 'yuan', 'cao', 4)).toBe(true); expect(spared(st, 'yuan', 'liubei', 4)).toBe(false);
  });
  it('算赢的线：七成、八成半、九成；海外的大业也跟着动', () => {
    const need = LEVELS.map((l) => unifyNeed(at(l)));
    expect(need[0]).toBeLessThan(need[1]); expect(need[1]).toBeLessThan(need[2]);
    const rome = LEVELS.map((l) => unifyNeed(at(l, 'daqin', '190')));
    expect(rome).toEqual(LEVELS.map((l) => grandNeed('daqin', LEVEL[l].share)));
    expect(rome[0]).toBeLessThan(rome[1]); expect(rome[1]).toBeLessThan(rome[2]); expect(rome[2]).toBeLessThanOrEqual(grandOf('daqin').size);
  });
  it('罗马、安息、倭国开局离大业都还远着', () => {
    for (const [f, sc] of [['daqin', '190'], ['anxi', '190'], ['wo', '190']] as const) {
      const st = at('mid', f, sc), own = st.counties.filter((c) => c.owner === f && grandOf(f).has(c.id)).length;
      expect(unifyNeed(st) - own, f).toBeGreaterThanOrEqual(10);
    }
  });
  it('三档各走几季都不出错，中途换档也行', () => {
    for (const l of LEVELS) {
      const st = at(l);
      for (let i = 0; i < 4; i++) { st.pending = []; if (i === 2) { st.level = l === 'hard' ? 'easy' : 'hard'; } season(st); }
      expect(Number.isFinite(st.facs.cao.coin)).toBe(true);
    }
  });
});
