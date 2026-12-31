import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { faults } from './invariants';
import { mutate, season } from './help';
import { SITES } from '../src/data/sites';
import { addArmy, keepArmies } from '../src/engine/core/armies';
import { RULES } from '../src/engine/core/rules';
import type { GameState } from '../src/engine/core/types';
import { allied, char, county } from '../src/engine/core/util';
import { graph } from '../src/engine/world/map';
import { buildOptions, enqueue } from '../src/engine/econ/build';
import { townTick } from '../src/engine/econ/econ';
import { kill } from '../src/engine/people/life';
import { canDeclare } from '../src/engine/realm/diplo';
import { tickDay } from '../src/engine/game/clock';
import { newGame } from '../src/engine/game/start';
import { unpack } from '../src/ui/state/packing';

const play = (player: string, seed: number, turns = 99): GameState => {
  let st = newGame({ player, seed, aiAll: true });
  for (let i = 0; i < turns && !st.over; i++) st = season(st, { aiAll: true });
  return st;
};

describe('地图', () => {
  it('相邻关系双向、每郡至少一个邻郡', () => {
    const { adj } = graph();
    for (const [a, ns] of adj) {
      if (!SITES.some((c) => c.id === a)) continue;
      expect(ns.length, a).toBeGreaterThan(0);
      for (const b of ns) expect(adj.get(b)!.includes(a), `${a}-${b}`).toBe(true);
    }
  });
  it('中原各郡连成一片', () => {
    const { adj } = graph();
    const seen = new Set(['chenliu']);
    const q = ['chenliu'];
    while (q.length) for (const n of adj.get(q.shift()!) ?? []) if (!seen.has(n)) { seen.add(n); q.push(n); }
    for (const id of ['weijun', 'yingchuan', 'nanyang', 'jingzhao', 'wujun', 'nanhai']) {
      if (adj.has(id)) expect(seen.has(id), id).toBe(true);
    }
  });
});

describe('整局', () => {
  it('同一种子结果完全一致', () => {
    const a = play('cao', 7, 12), b = play('cao', 7, 12);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  for (const player of ['cao', 'yuan']) {
    it(`扮演${player === 'cao' ? '曹操' : '袁绍'}跑 80 季，状态始终合法`, () => {
      let st = newGame({ player, seed: 42, aiAll: true });
      for (let i = 0; i < 80 && !st.over; i++) {
        st = season(st, { aiAll: true });
        for (const f of Object.values(st.facs)) {
          for (const k of ['grain', 'coin', 'manpower', 'iron', 'horse', 'sci', 'prestige', 'legit'] as const) {
            expect(Number.isFinite(f[k]), `${f.id}.${k} T${st.turn}`).toBe(true);
          }
        }
        for (const c of st.counties) {
          expect(c.owner === 'none' || !!st.facs[c.owner], c.id).toBe(true);
          expect(c.pop, c.id).toBeGreaterThanOrEqual(1);
          expect(c.order).toBeGreaterThanOrEqual(0);
          expect(c.order).toBeLessThanOrEqual(100);
          expect(c.tiles.length).toBe(7);
        }
        for (const a of st.armies) {
          expect(st.facs[a.fac]?.alive, a.id).toBe(true);
          expect(st.counties.some((c) => c.id === a.loc), a.id).toBe(true);
          expect(a.inf + a.cav + a.arc).toBeGreaterThan(0);
        }
        for (const f of Object.values(st.facs)) {
          if (!f.alive) continue;
          const r = st.chars.find((c) => c.id === f.ruler);
          expect(r && r.status !== 'dead', `${f.id} 主公 ${f.ruler} T${st.turn}`).toBe(true);
        }
      }
    }, 300000);
  }
  // 从头打满八十年要两分多钟，改从最后六年的一份存档接着走；那一局是 200 年开局、一季没跳走到那里的
  it('走到 280 年冬能正常结束', async () => {
    let st = (await unpack(new Uint8Array(readFileSync(new URL('./old/v9end.json.gz', import.meta.url)))))!;
    expect(RULES.maxTurn - st.turn).toBeGreaterThan(20);
    while (!st.over) { st = season(st, { aiAll: true }); expect(faults(st)).toEqual([]); }
    expect(st.turn).toBeLessThanOrEqual(RULES.maxTurn + 1);
    expect(st.over.title.length).toBeGreaterThan(0);
  }, 300000);
});

describe('人物与爵位', () => {
  it('主公死后有人继位，势力不会断', () => {
    let st = newGame({ player: 'cao', seed: 11 });
    st = mutate(st, (s) => { kill(s, char(s, 'caocao')!, '病逝'); });
    const F = st.facs.cao;
    expect(F.alive).toBe(true);
    expect(F.ruler).not.toBe('caocao');
    expect(char(st, F.ruler)?.status).toBe('active');
  });
  it('人物到了年份会登场', () => {
    let st = newGame({ player: 'cao', seed: 12, aiAll: true });
    expect(char(st, 'zhugeliang')?.status).toBe('unborn');
    for (let i = 0; i < 40; i++) st = season(st, { aiAll: true });
    expect(char(st, 'zhugeliang')?.status).not.toBe('unborn');
  });
  it('附庸与宗主互为盟友，附庸不能自行宣战', () => {
    const st = newGame({ player: 'cao', seed: 13 });
    expect(allied(st, 'zangba', 'cao')).toBe(true);
    expect(canDeclare(st, 'zangba', 'liubiao')).toBeTruthy();
  });
});

describe('土地开发', () => {
  it('排进队列的农田会建成并提高产出', () => {
    let st = newGame({ player: 'cao', seed: 3 });
    st = mutate(st, (s) => { s.pending = []; });
    const c0 = county(st, 'chenliu');
    const op = [1, 2, 3, 4, 5, 6].flatMap((t) => buildOptions(st, c0, t)).find((o) => o.ok && o.target.kind === 'imp');
    expect(op).toBeTruthy();
    const tile = (op!.target as { tile: number }).tile;
    const before = c0.tiles[tile].lvl;
    st = mutate(st, (s) => {
      const c = county(s, 'chenliu');
      c.queue = [];
      expect(enqueue(s, c, op!.target)).toBe(true);
      for (let i = 0; i < 12 && c.queue.length; i++) townTick(s, c);
    });
    expect(county(st, 'chenliu').tiles[tile].lvl).toBe(before + 1);
  });
});

describe('战斗', () => {
  it('大军进攻无人防守的相邻敌郡可以攻下', () => {
    let st = newGame({ player: 'cao', seed: 5 });
    const { adj } = graph();
    const target = st.counties.find((c) => c.owner === 'yuan' && (adj.get(c.id) ?? []).some((n) => county(st, n).owner === 'cao'))!;
    const from = (adj.get(target.id) ?? []).find((n) => county(st, n).owner === 'cao')!;
    st = mutate(st, (s) => {
      keepArmies(s, (a) => a.loc !== target.id);
      const t = county(s, target.id);
      t.blds.walls = 0;
      addArmy(s, { id: 'test', fac: 'cao', inf: 40, cav: 10, arc: 10, morale: 100, loc: from, order: { k: 'attack', to: target.id } });
      for (let i = 0; i < 120 && county(s, target.id).owner !== 'cao'; i++) tickDay(s, { ask: false });
    });
    expect(county(st, target.id).owner).toBe('cao');
  });
});
