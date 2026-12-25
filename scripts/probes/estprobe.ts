// 世家豪族与政令：电脑跑若干季后，各大势力的集团影响力、好感（括号里是目标）、政令、钱粮与闹事次数
import { endTurn, newGame } from '../../src/engine/game';
import { EST, EST_IDS, POL_CATS } from '../../src/engine/estdata';
import { estateTarget, polOf } from '../../src/engine/estates';
import { countiesOf, dateOf } from '../../src/engine/util';
const S = process.env.S ?? '200';
let st = newGame({ player: 'cao', scenario: S, seed: Number(process.env.SEED ?? 1), aiAll: true });
const T = Number(process.env.T ?? 40);
for (let i = 0; i < T; i++) st = endTurn(st, { aiAll: true });
const d = dateOf(st.turn);
console.log(`${d.year} 年${d.season}`);
const top = Object.values(st.facs).filter((f) => f.alive && f.estates).sort((a, b) => countiesOf(st, b.id).length - countiesOf(st, a.id).length).slice(0, Number(process.env.K ?? 6));
for (const F of top) {
  console.log(F.name, countiesOf(st, F.id).length, '处 钱', Math.round(F.coin), '粮', Math.round(F.grain), '赋入', JSON.stringify(F.income && { 钱: Math.round(F.income.coin), 粮: Math.round(F.income.grain) }), POL_CATS.map((c) => polOf(F, c.id)).join(','));
  console.log('   ', EST_IDS.map((g) => `${EST[g].name} ${Math.round(F.estates![g]!.sh * 100)}% ${Math.round(F.estates![g]!.app)}(${estateTarget(st, F.id, g).v})`).join(' | '));
}
const crises = st.log.filter((l) => /清议沸腾|宗贼据坞|诸将逼宫|萧墙之祸|妖道惑众/.test(l.text));
console.log('闹事', crises.length, crises.slice(-8).map((l) => `${dateOf(l.turn).year} ${l.text}`).join(' / '));
