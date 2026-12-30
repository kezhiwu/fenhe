import { describe, expect, it } from 'vitest';
import { season } from './help';
import { rubricCheck } from '../src/data/people_early';
import { ownerIn, SCENARIOS } from '../src/data/scenarios';
import { SITES } from '../src/data/sites';
import { char, countiesOf, turnOf } from '../src/engine/core/util';
import { newGame } from '../src/engine/game/start';

describe('人物评定规则', () => {
  it('全体人物的能力都符合出处与知名度的上限', () => {
    const st = newGame({ player: 'cao', seed: 1 });
    const bad: string[] = [];
    for (const c of st.chars) {
      if (!c.zz || c.note?.includes('之子') || c.note?.includes('宗族')) continue;
      const why = rubricCheck([c.lead, c.war, c.wit, c.pol], c.zz as 'z', c.yy ?? 0);
      if (why.length) bad.push(`${c.name}：${why.join('；')}`);
    }
    expect(bad).toEqual([]);
  });
});

describe('剧本', () => {
  for (const sc of SCENARIOS) {
    it(`${sc.year} ${sc.name}：地盘、主公、军团都合法`, () => {
      const ids = new Set(sc.facs.map((f) => f.id));
      for (const s of SITES) { const o = ownerIn(sc, s); expect(o === 'none' || ids.has(o), `${s.id}→${o}`).toBe(true); }
      for (const p of sc.playable) expect(ids.has(p), p).toBe(true);
      const st = newGame({ player: sc.playable[0], scenario: sc.id, seed: 3 });
      for (const f of Object.values(st.facs)) {
        const r = char(st, f.ruler);
        expect(r?.status, `${f.id} 主公 ${f.ruler}`).toBe('active');
        expect(r?.fac, f.id).toBe(f.id);
      }
      for (const a of st.armies) if (a.gen) expect(char(st, a.gen)?.fac, `${a.fac} ${a.gen}`).toBe(a.fac);
      expect(st.turn).toBe(turnOf(sc.year, 0));
    });
  }
  it('184 年开局打到 190 年春，天下按初平元年格局分裂', () => {
    let st = newGame({ player: 'liubei', scenario: '184', seed: 7, aiAll: true });
    while (st.turn <= turnOf(190, 0) && !st.over) st = season(st, { aiAll: true });
    expect(st.fired).toContain('hj_liebu');
    expect(st.facs.han?.alive).toBeFalsy();
    expect(st.flags.emperor).toBe(st.flags.dongStay ? 'liubei' : 'dong'); // 刘备选了勤王，天子就在刘备手里
    for (const f of ['yuan', 'liubiao', 'liuzhang', 'taoqian', 'yuanshu']) expect(st.facs[f]?.alive, f).toBe(true);
    expect(countiesOf(st, 'liuzhang').length).toBeGreaterThan(5);
    for (const f of Object.values(st.facs)) expect(f.overlord === 'han').toBe(false);
  });
});
