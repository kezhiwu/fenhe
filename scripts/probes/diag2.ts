import { endTurn, newGame } from '../../src/engine/game';
import { neighbors } from '../../src/engine/map';
import { armiesOf, county, size, enemiesOf } from '../../src/engine/util';
import { attackEstimate, defenseEstimate } from '../../src/engine/war';
import { forceLimit } from '../../src/engine/econ';
import type { GameState } from '../../src/engine/types';
import { garrison } from '../../src/engine/field';
import { power } from '../../src/engine/facts';
let st: GameState = newGame({ player: 'cao', seed: 1000, aiAll: true });
for (let t = 1; t <= Number(process.env.T ?? 100); t++) st = endTurn(st, { aiAll: true });
for (const f of ['cao', 'yuan', 'liuzhang', 'liubiao', 'sunce']) {
  const F = st.facs[f]; if (!F?.alive) continue;
  const ar = armiesOf(st, f);
  console.log(`== ${F.name} armies ${ar.length} batt ${ar.reduce((s, a) => s + size(a), 0).toFixed(0)} FL ${forceLimit(st, f).toFixed(0)} coin ${F.coin.toFixed(0)} grain ${F.grain.toFixed(0)} manpower ${F.manpower.toFixed(0)} enemies ${enemiesOf(st, f).map((e) => st.facs[e].name).join(',')}`);
  const morale = ar.map((a) => Math.round(a.morale));
  console.log('   morale', morale.join(','));
  for (const e of enemiesOf(st, f)) {
    console.log('   vs', st.facs[e].name, 'power', power(st, f).toFixed(0), power(st, e).toFixed(0));
    const fronts = st.counties.filter((c) => c.owner === e && neighbors(c.id).some((n) => county(st, n).owner === f));
    for (const c of fronts.slice(0, 6)) {
      const adj = ar.filter((a) => neighbors(a.loc).includes(c.id));
      console.log(`     ${c.name} walls${c.blds.walls ?? 0} gar ${garrison(st, c).toFixed(1)} def ${defenseEstimate(st, c, f).toFixed(1)} defenders ${st.armies.filter((a) => a.loc === c.id).reduce((s, a) => s + size(a), 0).toFixed(1)} | adj ${adj.map((a) => size(a).toFixed(1) + '/' + Math.round(a.morale)).join(',')} att ${attackEstimate(st, adj, c).toFixed(1)}`);
    }
  }
}
