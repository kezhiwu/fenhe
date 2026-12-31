// 攒战报：让电脑替玩家下几局，凡是写成战况的仗都留下来，连同当时的棋局存成文件，给战斗画面试演、照相用。
//   npx vite-node scripts/dev/battles.ts 200 cao 7 24 出处目录
import { mkdirSync, writeFileSync } from 'node:fs';
import type { BattleReport, GameState } from '../../src/engine/core/types';
import { tickDay } from '../../src/engine/game/clock';
import { newGame } from '../../src/engine/game/start';
import { chooseEvent } from '../../src/engine/tales/events';
import { councilCtx, councils, decide, tacsOf } from '../../src/engine/war/tactics';

const [scenario = '200', player = 'cao', seed = '7', seasons = '24', out = '/tmp/battles'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const st: GameState = newGame({ player, scenario, seed: Number(seed), aiAll: true });
let salt = Number(seed);
const pick = (n: number) => { salt = (salt * 1103515245 + 12345) & 0x7fffffff; return salt % n; };
const got: { b: BattleReport; turn: number }[] = [], seen = new Set<string>(), end = st.turn + Number(seasons);
let last: BattleReport[] | undefined;
while (st.turn < end && !st.over) {
  // 平日由电脑代管这一家；轮到自家的大仗，随便挑一种打法，照玩家的规矩打
  const q = councils(st);
  for (const k of q) { const x = councilCtx(st, k); if (x) { const T = tacsOf(x, k.role); decide(st, k, T[pick(T.length)].id); } }
  tickDay(st, q.length ? { ask: false } : { aiAll: true });
  while (st.pending.length) { const e = st.pending[0], can = e.options.filter((o) => !o.disabled); chooseEvent(st, e.id, (can[pick(can.length)] ?? e.options[0]).id); }
  const L = st.report?.battles; if (!L || L === last) continue; last = L;
  const fresh = L.filter((b) => b.tac?.acts && !seen.has(b.tac.acts.join())); if (!fresh.length) continue;
  for (const b of fresh) { seen.add(b.tac!.acts!.join()); got.push({ b, turn: st.turn }); }
  writeFileSync(`${out}/${player}_${seed}_${st.turn}.json`, JSON.stringify({ st, list: fresh }));
}
console.log(`${scenario} ${player} ${seed}: ${got.length} 场`);
for (const { b, turn } of got) console.log(turn, b.county, b.att.fac, b.def.fac, b.tac!.acts!.join(' '), '|', b.tac!.ranks?.map((r) => r.map(([t, n]) => `${t}*${n}`).join('.')).join(' / '));
