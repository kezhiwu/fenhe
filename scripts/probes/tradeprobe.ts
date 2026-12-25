// 工商：电脑跑局里各大势力的物产、商路、工商收入、奇观
import { endTurn, newGame } from '../../src/engine/game';
import { ledger } from '../../src/engine/econ';
import { goodsOf, routeSlots, wonderLevelOf } from '../../src/engine/trade';
import { GOODS, WONDERS } from '../../src/engine/tradedata';
import { countiesOf, dateOf } from '../../src/engine/util';
import { total } from '../../src/engine/facts';
const S = process.env.S ?? '200', SEED = Number(process.env.SEED ?? 1000);
let st = newGame({ player: 'cao', scenario: S, seed: SEED, aiAll: true });
const marks = new Set((process.env.Y ?? '205,215,230,250,270').split(',').map(Number));
const built = new Map<string, string>();
while (!st.over && st.turn < 390) {
  st = endTurn(st, { aiAll: true });
  const d = dateOf(st.turn);
  for (const W of WONDERS) if (!W.ancient && !built.has(W.id)) { const c = st.counties.find((x) => x.wonders?.[W.id]); if (c) built.set(W.id, `${d.year} ${st.facs[c.owner]?.name}`); }
  if (d.season === '春' && marks.has(d.year)) {
    const top = Object.values(st.facs).filter((f) => f.alive).sort((a, b) => countiesOf(st, b.id).length - countiesOf(st, a.id).length).slice(0, 5);
    console.log(d.year, top.map((f) => {
      const r = ledger(st, f.id).rep;
      const tr = r.coin.filter((l) => ['物产', '商路', '外邦商旅'].includes(l.label)).map((l) => `${l.label}${Math.round(l.v)}`).join('/');
      const pos = r.coin.reduce((a, l) => a + Math.max(0, l.v), 0);
      return `${f.name}${countiesOf(st, f.id).length}处 钱${Math.round(f.coin)}(${Math.round(total(r.coin))}) 进项${Math.round(pos)} 工商[${tr}] 商路${f.routes?.length ?? 0}/${routeSlots(st, f.id)} 物产${[...goodsOf(st, f.id)].map((g) => GOODS[g].name).join('')} 奇观${wonderLevelOf(st, f.id).filter((x) => !x.W.ancient || x.lv > 1).map((x) => x.W.name).join('、')}`;
    }).join('\n     '));
  }
}
console.log('奇观建成：', [...built].map(([w, s]) => `${WONDERS.find((x) => x.id === w)!.name} ${s}`).join('；') || '无');
