import { newGame } from '../../src/engine/game';
import { forceLimit } from '../../src/engine/econ';
import { countiesOf, size } from '../../src/engine/util';
import { seats } from '../../src/engine/facts';
const st = newGame({ player: 'cao', seed: 1, aiAll: true });
for (const f of Object.keys(st.facs)) console.log(f, st.facs[f].name, 'seats', seats(st, f), 'sites', countiesOf(st, f).length, 'pop', countiesOf(st, f).reduce((s, c) => s + c.pop, 0), 'army', Math.round(st.armies.filter((a) => a.fac === f).reduce((s, a) => s + size(a), 0)), 'FL', Math.round(forceLimit(st, f)), 'chars', st.chars.filter((c) => c.fac === f && c.status === 'active').length);
console.log('unborn', st.chars.filter((c) => c.status === 'unborn').length, 'free', st.chars.filter((c) => c.status === 'free').length, 'total', st.chars.length);
