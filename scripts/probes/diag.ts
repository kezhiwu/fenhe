import { endTurn, newGame } from '../../src/engine/game';
import { dateOf, county } from '../../src/engine/util';
import type { GameState } from '../../src/engine/types';
let st: GameState = newGame({ player: 'cao', seed: 1000, aiAll: true });
let bt = 0, cap = 0, atkOrders = 0, dPos = 0;
const walls: number[] = [];
for (let t = 1; t <= 200; t++) {
  st = endTurn(st, { aiAll: true });
  const r = st.report!;
  bt += r.battles.length; cap += r.battles.filter((b) => b.captured).length; dPos += r.battles.filter((b) => b.d > 0).length;
  atkOrders += st.armies.filter((a) => a.order.k === 'attack').length;
  if (t % 40 === 0) {
    const w = st.counties.filter((c) => c.owner !== 'none').map((c) => c.blds.walls ?? 0);
    console.log(dateOf(t).year, 'battles', bt, 'won by att', dPos, 'captures', cap, 'atk orders', atkOrders, 'avg walls', (w.reduce((a, b) => a + b, 0) / w.length).toFixed(2), 'w3', w.filter((x) => x === 3).length);
    const sample = r.battles.slice(0, 3).map((b) => `${county(st, b.county).name} A${b.att.n.toFixed(1)}/${b.att.E.toFixed(1)} D${b.def.n.toFixed(1)}/${b.def.E.toFixed(1)} p${b.p.toFixed(2)} ${b.mods.map((m) => m.label + m.v.toFixed(2)).join(',')}`);
    console.log('  ', sample.join(' || '));
    bt = cap = atkOrders = dPos = 0;
  }
}
