// v1.8.1：曹操入主东郡、兖州——地盘要落到曹操手里，不能被袁绍等邻居先接走
import { describe, expect, it } from 'vitest';
import { season } from './help';
import type { GameEvent, GameState } from '../src/engine/core/types';
import { char, countiesOf, county, rel, turnOf } from '../src/engine/core/util';
import { HISTORY190 } from '../src/engine/tales/history190';
import { newGame } from '../src/engine/game/start';

const fire = (st: GameState, id: string, opt: string) => HISTORY190.find((d) => d.id === id)!.apply(st, 'cao', opt, {} as GameEvent);

describe('曹操起家', () => {
  for (const player of ['cao', 'liubei']) {
    it(`受任东郡：只得濮阳一城，其余各自观望，不会被别家接走（玩家 ${player}）`, () => {
      const st = newGame({ player, scenario: '190', seed: 5 });
      st.turn = turnOf(191, 2);
      const r = rel(st, 'yuan', 'qiaomao'); r.ally = true; r.opinion = 80;
      const land = countiesOf(st, 'qiaomao').map((c) => c.id);
      expect(land).toContain('dongjun');
      fire(st, 'h_dongjun', 'ok');
      expect(county(st, 'dongjun').owner).toBe('cao');
      for (const id of land.filter((x) => x !== 'dongjun')) expect(county(st, id).owner, id).toBe('none');
      expect(st.facs.cao.claims).toContain('dongjun');
      expect(char(st, 'qiaomao')!.status).toBe('dead');
      expect(st.facs.qiaomao.alive).toBe(false);
    });
    it(`入主兖州：只得刘岱治所，宣称其余各郡（玩家 ${player}）`, () => {
      const st = newGame({ player, scenario: '190', seed: 5 });
      st.turn = turnOf(192, 1);
      const r = rel(st, 'yuan', 'liudai'); r.ally = true; r.opinion = 80;
      const land = countiesOf(st, 'liudai').map((c) => c.id), had = countiesOf(st, 'cao').length;
      expect(land.length).toBeGreaterThan(1);
      fire(st, 'h_yanzhou', 'take');
      const got = land.filter((id) => county(st, id).owner === 'cao');
      expect(got.length).toBeGreaterThan(0);
      expect(got.length).toBeLessThanOrEqual(3);
      for (const id of land) expect(['cao', 'none'], id).toContain(county(st, id).owner);
      expect(countiesOf(st, 'cao').length).toBe(had + got.length);
      expect(char(st, 'liudai')!.status).toBe('dead');
    });
  }
  it('184 年开局到天下分裂时，桥瑁、刘岱、鲍信都还在，东郡有主', () => {
    for (const seed of [1001, 7]) {
      let st = newGame({ player: 'liubei', scenario: '184', seed, aiAll: true });
      while (!st.over && !st.fired.includes('hj_liebu')) st = season(st, { aiAll: true });
      expect(st.over, String(seed)).toBeUndefined();
      for (const id of ['qiaomao', 'liudai', 'baoxin']) expect(char(st, id)!.status, `${seed} ${id}`).toBe('active');
      expect(county(st, 'dongjun').owner, String(seed)).not.toBe('none');
    }
  });
});
