// v2.2 大仗打法：战前军议、对面应对、成败折算、战况文字
import { describe, expect, it } from 'vitest';
import { hasCJK, trForce } from '../src/i18n/tr';
import { addArmy, armiesAt, keepArmies } from '../src/engine/core/armies';
import type { Army, BattleReport, BattleTac, GameState } from '../src/engine/core/types';
import { atWar, char, countiesOf, county, size } from '../src/engine/core/util';
import { stormToday } from '../src/engine/world/field';
import { neighbors } from '../src/engine/world/map';
import { advise, type AttId, councilCtx, councils, ctxOf, decide, type DefId, engage, isBig, leanings, odds, okTac, TAC, type TacId, tacsOf, TACTICS } from '../src/engine/war/tactics';
import { outcome, tell } from '../src/engine/war/tale';
import { battleAt } from '../src/engine/war/war';
import { newGame } from '../src/engine/game/start';

const made = new Map<string, GameState>(); // 开新局慢，同样的局只开一次
const fresh = (player = 'cao', seed = 3): GameState => {
  const k = player + seed;
  if (!made.has(k)) { const st = newGame({ player, scenario: '200', seed }); st.pending = []; st.tutorial = undefined; made.set(k, st); }
  return structuredClone(made.get(k)!);
};
/** 曹操军打袁绍军（或反过来）的一处边城：攻方 n 营，守方野战军 m 营 */
function clash(st: GameState, att = 'cao', def = 'yuan', n = 12, m = 8): { a: Army; id: string } {
  const to = countiesOf(st, def).find((c) => neighbors(c.id).some((x) => county(st, x).owner === att))!;
  const from = neighbors(to.id).find((x) => county(st, x).owner === att)!;
  keepArmies(st, (x) => x.loc !== to.id);
  const gen = (f: string, skip = '') => st.chars.filter((c) => c.fac === f && c.status === 'active' && c.id !== st.facs[f].ruler && c.id !== skip).sort((x, y) => y.lead - x.lead)[0];
  const ga = gen(att).id, gd = gen(def).id;
  for (const x of st.armies) if (x.gen === ga || x.gen === gd) x.gen = undefined;
  const mk = (id: string, fac: string, g: string, k: number, loc: string): Army => ({ id, fac, gen: g, inf: k * 0.6, cav: k * 0.2, arc: k * 0.2, morale: 80, loc, order: { k: 'hold' } } as Army);
  const a = mk('T1', att, ga, n, from);
  a.order = { k: 'attack', to: to.id }; a.leg = { from, to: to.id, p: 5, need: 5, t0: 0 }; // 已到城下，今天正轮到攻这座城
  while (!stormToday(st, to.id)) st.day += 1;
  addArmy(st, a); addArmy(st, mk('T2', def, gd, m, to.id));
  to.siege = undefined;
  return { a, id: to.id };
}

describe('打法本身', () => {
  it('攻守各有几样，名字不重，凡有风险的都写明不成的后果', () => {
    expect(new Set(TACTICS.map((t) => t.name)).size).toBe(TACTICS.length);
    expect(TACTICS.filter((t) => t.role === 'att').length).toBe(7);
    expect(TACTICS.filter((t) => t.role === 'def').length).toBe(6);
    for (const t of TACTICS) if (!t.sure) { expect(t.lose).toBeTruthy(); expect(t.bad!).toBeLessThan(1); expect(t.base!).toBeGreaterThan(0.2); }
  });
  it('看天时地利：夏天点不着火，没有河放不了水，兵够守就不必唱空城', () => {
    const st = fresh(), { a, id } = clash(st), c = county(st, id);
    const at = (turn: number) => { st.turn = turn; return ctxOf(st, c, [a]); };
    const base = st.turn - ((st.turn - 1) % 4); // 当年春
    c.terrain = 'plain';
    expect(okTac(at(base + 1), TAC.huo)).toContain('夏');
    expect(okTac(at(base + 2), TAC.huo)).toBeNull();
    c.terrain = 'river';
    expect(okTac(at(base + 1), TAC.shui)).toBeNull();
    expect(okTac(at(base + 3), TAC.shui)).toContain('冬');
    expect(okTac(at(base), TAC.kong)).toContain('足以守城');
  });
  it('用过的招再用，成算往下掉', () => {
    const st = fresh(), { a, id } = clash(st), x = ctxOf(st, county(st, id), [a]);
    const p0 = odds(st, x, 'ye');
    st.tacLog = [[st.turn - 1, 'cao', 'yuan', 'ye'], [st.turn - 2, 'cao', 'yuan', 'ye']];
    const p1 = odds(st, x, 'ye');
    expect(p1.p).toBeLessThan(p0.p);
    expect(p1.parts.some((y) => y.label.includes('近期已用'))).toBe(true);
  });
  it('探报给出的应对加起来是十成；军师荐的一定用得上', () => {
    const st = fresh(), { a, id } = clash(st), x = ctxOf(st, county(st, id), [a]);
    for (const r of ['att', 'def'] as const) {
      expect(leanings(st, x, r).reduce((s, y) => s + y.w, 0)).toBeCloseTo(1);
      expect(tacsOf(x, r).map((t) => t.id)).toContain(advise(st, x, r).id);
    }
  });
});

describe('战前军议', () => {
  it('只问玩家自己的大仗；教学局讲到军议才问；同一处隔几季再问', () => {
    const st = fresh(), { id } = clash(st);
    const L = councils(st);
    expect(L.some((k) => k.county === id && k.role === 'att')).toBe(true);
    expect(L.length).toBeLessThanOrEqual(2);
    decide(st, L.find((k) => k.county === id)!, 'ye');
    expect(st.tactics![id]).toBe('ye');
    st.turn += 1;
    expect(councils(st).some((k) => k.county === id)).toBe(false);
    st.turn += 3;
    expect(councils(st).some((k) => k.county === id)).toBe(true);
    st.tutorial = { id: 'x', i: 0, top: 0 };
    expect(councils(st)).toEqual([]);
    st.tutorial.open = ['council'];
    expect(councils(st).length).toBeGreaterThan(0);
  });
  it('几千人的小仗不惊动主公', () => {
    const st = fresh(), { a, id } = clash(st, 'cao', 'yuan', 2, 1);
    expect(isBig(st, ctxOf(st, county(st, id), [a]))).toBe(false);
    expect(councils(st).some((k) => k.county === id)).toBe(false);
  });
  it('暂且收兵：这一仗不打，士气掉一点', () => {
    const st = fresh(), { a, id } = clash(st), k = councils(st).find((y) => y.county === id)!;
    decide(st, k, 'off');
    expect(a.order.k).toBe('hold');
    expect(a.morale).toBe(75);
    expect(councilCtx(st, k)).toBeUndefined();
  });
});

describe('开打', () => {
  const fight = (seed: number, pick: TacId, over?: (st: GameState, a: Army, id: string) => void) => {
    const st = fresh('cao', seed), { a, id } = clash(st), rep: BattleReport[] = [];
    over?.(st, a, id);
    st.tactics = { [id]: pick };
    battleAt(st, county(st, id), [a], rep, true);
    return { st, a, id, b: rep[0] };
  };
  it('电脑之间的仗不走打法；玩家的大仗写进季报', () => {
    const st = fresh('liubiao'), { a, id } = clash(st), rep: BattleReport[] = [];
    battleAt(st, county(st, id), [a], rep, true);
    expect(rep[0].tac).toBeUndefined();
    const r = fight(1, 'ye');
    expect(r.b.tac!.att).toBe('ye');
    expect(r.b.tac!.story.length).toBeGreaterThanOrEqual(5);
    expect(r.st.tacLog!.length).toBe(2);
  });
  it('得手比不成打得好；写在界面上的成算和实际成数对得上', () => {
    for (const t of ['ye', 'huo', 'duan'] as AttId[]) {
      const ok: number[] = [], bad: number[] = []; let p = 0, n = 0;
      for (let s = 1; s <= 60; s++) {
        const st = fresh('cao', 7); st.rngState = (s * 7919 + 13) >>> 0;
        st.turn += (4 - ((st.turn - 1) % 4)) % 4; // 春
        const { a, id } = clash(st), c = county(st, id), x = ctxOf(st, c, [a]);
        if (okTac(x, TAC[t])) continue;
        p += odds(st, x, t).p; n++;
        st.tactics = { [id]: t };
        const rep: BattleReport[] = [];
        battleAt(st, c, [a], rep, true);
        (rep[0].tac!.okA ? ok : bad).push(rep[0].d);
      }
      if (n < 40) continue;
      const avg = (L: number[]) => L.reduce((s, v) => s + v, 0) / Math.max(1, L.length);
      if (ok.length > 4 && bad.length > 4) expect(avg(ok), t).toBeGreaterThan(avg(bad));
      expect(Math.abs(ok.length / n - p / n), `${t} 说${(p / n).toFixed(2)} 实${(ok.length / n).toFixed(2)}`).toBeLessThan(0.25);
    }
  });
  it('空城计唱成了：两边不折一人，围城作罢；同一个人只能唱一次', () => {
    let done = false;
    for (let s = 1; s <= 60 && !done; s++) {
      const st = fresh('cao', 7); st.rngState = s * 104729;
      const { a, id } = clash(st, 'yuan', 'cao', 20, 2), c = county(st, id), D = st.armies.find((x) => x.id === 'T2')!;
      char(st, D.gen)!.wit = 19; c.siege = { by: 'yuan', p: 0.5 };
      const x = ctxOf(st, c, [a]);
      expect(okTac(x, TAC.kong)).toBeNull();
      st.tactics = { [id]: 'kong' };
      const n0 = size(a), m0 = size(D), rep: BattleReport[] = [];
      battleAt(st, c, [a], rep, true);
      const t = rep[0].tac!;
      expect(okTac(ctxOf(st, c, [a]), TAC.kong)).toBeTruthy();
      if (!t.okD) continue;
      done = true;
      expect(size(a)).toBeCloseTo(n0); expect(size(D)).toBeCloseTo(m0);
      expect(rep[0].captured).toBeFalsy();
      expect(c.siege?.p ?? 0).toBe(0);
      expect(outcome(rep[0], 'cao')).toEqual({ t: '退敌', good: true });
      expect(t.story.join('')).toMatch(/四门大开|偃旗息鼓/);
    }
    expect(done).toBe(true);
  });
  it('水攻得手伤民心、损大义', () => {
    const st = fresh('cao', 3), { a, id } = clash(st), c = county(st, id);
    c.terrain = 'river'; st.turn += (5 - ((st.turn - 1) % 4)) % 4; // 夏
    let hit = false;
    for (let s = 1; s < 40 && !hit; s++) {
      const t = structuredClone(st); t.rngState = s * 7919; t.tactics = { [id]: 'shui' };
      const o0 = county(t, id).order, l0 = t.facs.cao.legit;
      const im = engage(t, county(t, id), [t.armies.find((x) => x.id === a.id)!], 1.5)!;
      if (!im.k.okA) continue;
      hit = true;
      expect(county(t, id).order).toBeLessThan(o0); expect(t.facs.cao.legit).toBeLessThan(l0);
      expect(im.siege).toBeGreaterThan(0.2);
    }
    expect(hit).toBe(true);
  });
});

describe('战况文字', () => {
  it('每种攻守、成败、结果都写得出整段话，没有空缺', () => {
    const st = fresh(), { a, id } = clash(st), c = county(st, id), x = ctxOf(st, c, [a]);
    const A = TACTICS.filter((t) => t.role === 'att'), D = TACTICS.filter((t) => t.role === 'def');
    let n = 0;
    const t0 = st.turn;
    const said = new Set<string>();
    for (const p of A) for (const q of D) for (const okA of p.sure ? [null] : [true, false]) for (const okD of q.sure ? [null] : [true, false]) for (const d of [0.5, 0.02, -0.5]) for (const turn of [0, 1, 2, 3, 4, 5, 6, 7].map((y) => t0 + y)) {
      st.turn = turn;
      c.lat = turn % 8 < 4 ? 25 : 35;
      x.season = (turn - 1) % 4;
      const T: BattleTac = { att: p.id as AttId, def: q.id as DefId, okA: q.id === 'kong' && okD ? null : okA, okD, why: okA === false ? 'seen' : undefined, lossA: 1, lossD: 1, story: [] };
      const b = { county: id, att: { fac: 'cao', n: 12, loss: 1 }, def: { fac: 'yuan', n: 8, loss: 1 }, d, p: 0.3, captured: d > 0.4, mods: [], tac: T } as unknown as BattleReport;
      const { story: L, acts } = tell(st, x, b); n++;
      expect(L.length).toBeGreaterThanOrEqual(4); expect(acts).toHaveLength(L.length);
      for (const s of L) { expect(s).toBeTruthy(); expect(s).not.toMatch(/undefined|NaN|null/); expect(s).toMatch(/[。”！？]$/); said.add(s); }
    }
    expect(n).toBeGreaterThan(400);
    expect([...said].filter((y) => hasCJK(trForce(y))), '英文漏译').toEqual([]);
    const words = TACTICS.flatMap((t) => [t.name, t.brief, t.win, t.lose ?? '', ...['att', 'def'].flatMap(() => odds(st, x, t.id).parts.map((y) => y.label))]).filter(Boolean);
    expect(words.filter((y) => hasCJK(trForce(y))), '英文漏译').toEqual([]);
  });
  it('没有主将也写得通', () => {
    const st = fresh(), { a, id } = clash(st), c = county(st, id);
    a.gen = undefined; for (const y of armiesAt(st, id)) y.gen = undefined; c.governor = undefined;
    const x = ctxOf(st, c, [a]);
    const rep: BattleReport[] = []; st.tactics = { [id]: 'zheng' };
    battleAt(st, c, [a], rep, true);
    expect(x.A.gen).toBeUndefined();
    expect(rep[0].tac!.story.join('')).not.toMatch(/undefined/);
    expect(atWar(st, 'cao', 'yuan')).toBe(true);

  });
});
