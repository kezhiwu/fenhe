// 对照：同一颗种子跑若干季，每季把整个棋局折成一个指纹。改架构、提速以前跑一次存下来，改完再跑，两份必须一字不差。
//   npx vite-node scripts/dev/golden.ts 200 cao 7 24 ai      电脑接管全部
//   npx vite-node scripts/dev/golden.ts 184 liubei 7 24 me   玩家的事随便选一项
//   npx vite-node scripts/dev/golden.ts 档.json x 7 20 me     从一份存档接着跑（后半局的事只有这样才照得到）
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { GameState } from '../../src/engine/core/types';
import { chooseEvent } from '../../src/engine/tales/events';
import { tickDay } from '../../src/engine/game/clock';
import { newGame } from '../../src/engine/game/start';

const [scenario = '200', player = 'cao', seed = '7', seasons = '24', who = 'ai'] = process.argv.slice(2).filter((x) => !x.startsWith('--'));
const aiAll = who === 'ai';
/** 战报里只给画面看的几样，不算在棋局里 */
const SHOW = new Set(['acts', 'ranks', 'mark']);
/** 键的先后不算数，数目和内容才算 */
const flat = (x: unknown): unknown => (Array.isArray(x) ? x.map(flat) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).filter(([k, v]) => v !== undefined && !('story' in x && SHOW.has(k))).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => [k, flat(v)])) : x);
/** 存档版本号不算数（写成 6，与旧基准对得上） */
const mark = (st: GameState) => createHash('sha1').update(JSON.stringify(flat({ ...st, version: 6 }))).digest('hex').slice(0, 12);
let salt = Number(seed);
const pick = (n: number) => { salt = (salt * 1103515245 + 12345) & 0x7fffffff; return salt % n; };

const saved = scenario.endsWith('.json');
const st: GameState = saved ? JSON.parse(readFileSync(scenario, 'utf8')) : newGame({ player, scenario, seed: Number(seed), aiAll });
if (saved && player !== 'x') st.player = player; // 从存档接着跑时可以换一家来扮
const tag = `${saved ? scenario.split('/').at(-1)!.replace('.json', '') : scenario} ${player} ${seed} ${who}`, from = st.turn;
console.log(tag, 'start', mark(st));
const end = st.turn + Number(seasons);
const t0 = performance.now();
while (st.turn < end && !st.over) {
  const turn = st.turn;
  while (st.turn === turn && !st.over) {
    tickDay(st, { aiAll, ask: false });
    if (saved) delete st.over; // 后期的局早已分出高下，接着走，照的是规则
    if (!aiAll) while (st.pending.length) { const e = st.pending[0], can = e.options.filter((o) => !o.disabled); chooseEvent(st, e.id, (can[pick(can.length)] ?? e.options[0]).id); }
  }
  console.log(tag, st.turn, mark(st), st.rngState);
}
console.error(tag, `${((performance.now() - t0) / Math.max(1, st.turn - from) / 90).toFixed(2)} ms/天`, st.over?.title ?? '');
