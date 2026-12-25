// 统计：和约条款、威胁、补给对跑局的影响
import { endTurn, newGame } from '../../src/engine/game';
import { dateOf } from '../../src/engine/util';
const S = process.env.S ?? '200', N = Number(process.env.N ?? 2), T = Number(process.env.T ?? 200);
for (let i = 0; i < N; i++) {
  let st = newGame({ player: 'cao', scenario: S, seed: 1000 + i, aiAll: true });
  const seen = new Set<string>();
  let peace = 0, terms = 0, coal = 0, white = 0;
  const lines: string[] = [];
  while (!st.over && st.turn < st.t0 + T) {
    st = endTurn(st, { aiAll: true });
    for (const l of st.log) {
      const k = l.turn + l.text;
      if (seen.has(k)) continue;
      seen.add(k);
      if (l.text.startsWith('和约')) { terms++; if (lines.length < 25) lines.push(dateOf(l.turn).year + ' ' + l.text); }
      else if (/议和$/.test(l.text)) white++;
      if (/扩张无已/.test(l.text)) { coal++; if (lines.length < 25) lines.push(dateOf(l.turn).year + ' ' + l.text); }
    }
  }
  const th = Object.values(st.facs).filter((f) => f.alive && (f.threat ?? 0) > 5).map((f) => `${f.name}${Math.round(f.threat!)}`).join(' ');
  console.log(`局${i}: 议和(含和约) ${white} 次，和约 ${terms}，合纵 ${coal}；威胁 ${th}`);
  for (const l of lines) console.log('   ', l);
}
