// v1.3 后期军费与名望（任务的前提见 missions.test.ts）
import { describe, expect, it } from 'vitest';
import { armiesOf } from '../src/engine/core/armies';
import { TECHS } from '../src/engine/core/content';
import { size, turnOf } from '../src/engine/core/util';
import { total } from '../src/engine/world/facts';
import { coinPerBatt, ledger, prestigeCap, upkeepScale } from '../src/engine/econ/ledger';
import { aiTurn } from '../src/engine/ai/ai';
import { newGame } from '../src/engine/game/start';

const fresh = (player = 'cao', scenario = '200') => { const st = newGame({ player, scenario, seed: 5 }); st.pending = []; return st; };

describe('后期军费与名望', () => {
  it('军饷随年代和方略上涨', () => {
    const st = fresh('cao');
    const F = st.facs.cao;
    const k0 = upkeepScale(st, F).k;
    expect(k0).toBeLessThan(1.6);
    st.turn = turnOf(230);
    const k1 = upkeepScale(st, F).k;
    expect(k1).toBeCloseTo(k0 + 0.15 * 30, 5);
    const more = TECHS.filter((t) => !F.techs.includes(t.id)).slice(0, 10).map((t) => t.id);
    F.techs.push(...more);
    expect(upkeepScale(st, F).k).toBeCloseTo(k1 + 0.35 * 10, 5);
    const batt = armiesOf(st, 'cao').reduce((a, x) => a + size(x), 0);
    const line = ledger(st, 'cao').coin.find((l) => l.label.startsWith('军饷'))!;
    expect(line.label).toMatch(/军制 ×/);
    expect(-line.v).toBeCloseTo(batt * coinPerBatt(st, F), 3);
  });
  it('名望超过够用的部分每季消退', () => {
    const st = fresh('cao');
    const F = st.facs.cao;
    F.prestige = 1000;
    const r = ledger(st, 'cao').prestige;
    const fade = r.find((l) => l.label.startsWith('名望消退'))!;
    expect(fade.v).toBeCloseTo(-(1000 - prestigeCap(F)) * 0.03, 5);
    expect(total(r)).toBeLessThan(0);
  });
  it('电脑入不敷出时裁掉后方的兵', () => {
    const st = fresh('cao');
    const f = 'liuzhang';
    const F = st.facs[f];
    st.turn = turnOf(240);
    for (const a of armiesOf(st, f)) { a.inf *= 6; a.arc *= 6; a.cav *= 6; }
    F.coin = 0;
    const before = armiesOf(st, f).reduce((a, x) => a + size(x), 0);
    const net = total(ledger(st, f).coin);
    expect(net).toBeLessThan(0);
    aiTurn(st, f);
    const after = armiesOf(st, f).reduce((a, x) => a + size(x), 0);
    expect(after).toBeLessThan(before);
  });
});
