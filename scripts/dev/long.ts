// 长局查错：让一局自己往下走，事件选项随机选，每七天查一遍坏数据（tests/invariants.ts），规则出错也报。改了规则、加了内容以后跑几局。
//   npx vite-node scripts/dev/long.ts <剧本 184|190|200 或 存档.json> <势力，读档时写 x 就用档里的> <种子> <几年> [ai：玩家那家也归电脑]
import { readFileSync } from 'node:fs';
import { newGame } from '../../src/engine/game/start';
import { revive } from '../../src/engine/game/upgrade';
import { tickDay } from '../../src/engine/game/clock';
import { chooseEvent } from '../../src/engine/tales/events';
import { faults } from '../../tests/invariants';
const [sc, who, seed, years, ai] = process.argv.slice(2);
let salt = Number(seed) * 7919 + 13; const rnd = (n: number) => { salt = (salt * 1103515245 + 12345) & 0x7fffffff; return salt % n; };
const st = sc.endsWith('.json') ? revive(JSON.parse(readFileSync(sc, 'utf8')))! : newGame({ player: who, scenario: sc, seed: Number(seed), aiAll: ai === 'ai' } as any);
if (sc.endsWith('.json') && who !== 'x') st.player = who;
const t0 = performance.now(), seen = new Map<string, string>(); let ev = 0, over = '';
const log = console.log; const slips: string[] = []; console.error = (...a: any[]) => { slips.push(a.map((x) => (x instanceof Error ? x.stack!.split('\n').slice(0, 4).join(' ') : String(x))).join(' ').slice(0, 500)); };
try {
  for (let d = 0; d < Number(years) * 360; d++) {
    tickDay(st, { aiAll: ai === 'ai', ask: false } as any);
    if (st.over) { over ||= `${st.over.title}@${st.turn}`; delete (st as any).over; }
    for (let k = 0; ai !== 'ai' && st.pending.length && k < 30; k++) { const e = st.pending[0], can = e.options.filter((o) => !o.disabled); if (!can.length) { seen.set('事件没有可选的 ' + e.def + ' ' + e.title, `${st.turn}/${st.day}`); } chooseEvent(st, e.id, (can.length ? can[rnd(can.length)] : e.options[0]).id); ev++; }
    if (d % 7 === 6) for (const f of faults(st)) if (!seen.has(f)) seen.set(f, `季${st.turn} 日${st.day}`);
  }
} catch (e) { seen.set('报错 ' + (e as Error).stack!.split('\n').slice(0, 7).join('\n     '), `季${st.turn} 日${st.day}`); }
log(`${sc.split('/').at(-1)} ${who}/${st.player} ${seed} ${years}年 事件${ev} 结局${over || '无'} ${((performance.now() - t0) / 1000).toFixed(0)}s 毛病${seen.size} 小错${slips.length}`);
for (const [k, v] of [...seen].slice(0, 12)) log('   ' + v + ' ' + k);
for (const s of [...new Set(slips)].slice(0, 5)) log('   小错 ' + s);
