// 造一份走了若干季的存档，给量速度、查毛病用：npx vite-node scripts/dev/mksave.ts 200 cao 7 48 > 档.json
import { tickDay } from '../../src/engine/game/clock';
import { newGame } from '../../src/engine/game/start';

const [scenario = '200', player = 'cao', seed = '7', seasons = '48'] = process.argv.slice(2).filter((x) => !x.startsWith('--'));
const st = newGame({ player, scenario, seed: Number(seed), aiAll: true });
const end = st.turn + Number(seasons);
while (st.turn < end) { tickDay(st, { aiAll: true, ask: false }); delete st.over; } // 要的是后期的局面，中途收了局也接着走
process.stdout.write(JSON.stringify(st));
