// 方略、理念、任务的进度随年份的变化（电脑接管全部势力）
import { endTurn, newGame } from '../../src/engine/game';
import { ledger } from '../../src/engine/econ';
import { TECH } from '../../src/engine/content';
import { countiesOf, dateOf, yearOf } from '../../src/engine/util';
import type { GameState } from '../../src/engine/types';
import { total } from '../../src/engine/facts';
const S = process.env.S ?? '184';
const T = Number(process.env.T ?? 400);
let st: GameState = newGame({ player: 'cao', scenario: S, seed: Number(process.env.SEED ?? 7), aiAll: true });
const t0 = Date.now();
while (!st.over && st.turn <= T) {
  if ((st.turn - 1) % 20 === 0) {
    const y = yearOf(st.turn);
    const rows = Object.values(st.facs).filter((f) => f.alive && !f.court).sort((a, b) => countiesOf(st, b.id).length - countiesOf(st, a.id).length).slice(0, 6).map((f) => {
      const maxT = Math.max(0, ...f.techs.map((t) => TECH[t].tier));
      const lead = Math.max(...f.techs.map((t) => TECH[t].year), 0) - y;
      const ideas = Object.values(f.ideas).reduce((s, n) => s + n, 0);
      return `${f.name}${countiesOf(st, f.id).length}地 学${Math.round(total(ledger(st, f.id).rep.sci))} 方${f.techs.length}(级${maxT},${lead >= 0 ? '+' : ''}${lead}年) 念${ideas}/${f.groups.length}槽 务${f.tree?.order.length ?? 0}${f.tree?.run ? '[' + f.tree.run.id + ']' : ''}`;
    });
    console.log(dateOf(st.turn).year, rows.join(' | '));
  }
  st = endTurn(st, { aiAll: true });
}
console.log('用时', ((Date.now() - t0) / 1000).toFixed(0), '秒', st.over?.title ?? '');
const done: Record<string, number> = {};
for (const f of Object.values(st.facs)) for (const m of f.tree?.order ?? []) done[`${f.id}.${m}`] = 1;
console.log(Object.keys(done).length, '项');
console.log(Object.entries(done).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}:${v}`).join(' '));
