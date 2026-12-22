// 漏译检查：玩家由电脑代管、随手选事件，把冒出来的事件、军报、天下大事全部译一遍，还剩中文的列出来。
// 用法：S=184 P=liubei SEED0=1 N=3 T=80 npx vite-node scripts/i18n-play.ts
import { aiTurn } from '../src/engine/ai';
import { chooseEvent } from '../src/engine/events';
import { endTurn, mutate, newGame } from '../src/engine/game';
import type { GameState } from '../src/engine/types';
import { hasCJK, trForce } from '../src/i18n/tr';

const N = Number(process.env.N ?? 2), T = Number(process.env.T ?? 80);
const S = process.env.S ?? '184', P = process.env.P ?? 'liubei', SEED0 = Number(process.env.SEED0 ?? 1);
let rs = SEED0 * 7919 + 13;
const r = () => { rs = (rs * 1103515245 + 12345) % 2147483648; return rs / 2147483648; };
const bad = new Map<string, string>();
const seen = new Set<string>();
const look = (s: string | undefined, at: string) => {
  if (!s || seen.has(s)) return;
  seen.add(s);
  const e = trForce(s);
  if (hasCJK(e)) bad.set(s, `${at}\t${e}`);
};
for (let i = 0; i < N; i++) {
  let st: GameState = newGame({ player: P, scenario: S, seed: SEED0 + i });
  for (let t = 0; t < T && !st.over; t++) {
    let g = 0;
    while (st.pending.length && g++ < 30) {
      const ev = st.pending[0];
      look(ev.title, ev.def); look(ev.body, ev.def);
      for (const o of ev.options) { look(o.label, ev.def); for (const e of o.effects) look(e, ev.def); }
      const ok = ev.options.filter((o) => !o.disabled);
      const opt = ok[Math.floor(r() * ok.length)] ?? ev.options[0];
      st = mutate(st, (s) => chooseEvent(s, ev.id, opt.id));
    }
    st = mutate(st, (s) => { if (s.facs[P].alive) aiTurn(s, P); });
    st = endTurn(st);
    for (const l of st.log.slice(-40)) look(l.text, 'log');
    for (const n of st.news ?? []) { look(n.h, 'news'); look(n.b, 'news'); for (const e of n.e ?? []) look(e, 'news'); for (const e of n.l ?? []) look(e, 'news'); }
  }
}
for (const [s, e] of bad) console.log(`${s}\t${e}`);
console.error(`${S} ${P}：看了 ${seen.size} 句，漏译 ${bad.size}`);
