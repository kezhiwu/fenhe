// 漏译检查：玩家由电脑代管、随手选事件，把冒出来的事件、军报、通知、天下大事全部译一遍，还剩中文的列出来。
// 用法：S=184 P=liubei SEED0=1 N=3 T=80 npx vite-node scripts/i18n-play.ts
import { learnNames } from '../src/i18n/learn';
import { hasCJK, trForce } from '../src/i18n/tr';
import { learnTree } from '../src/i18n/trees';
import { chooseEvent } from '../src/engine/tales/events';
import { aiTurn } from '../src/engine/ai/ai';
import { tickDay } from '../src/engine/game/clock';
import { newGame } from '../src/engine/game/start';

const N = Number(process.env.N ?? 2), T = Number(process.env.T ?? 80);
const S = process.env.S ?? '184', P = process.env.P ?? 'liubei', SEED0 = Number(process.env.SEED0 ?? 1);
learnNames();
learnTree(P);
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
  const st = newGame({ player: P, scenario: S, seed: SEED0 + i });
  while (st.turn - st.t0 < T && !st.over) {
    for (let g = 0; st.pending.length && g < 30; g++) {
      const ev = st.pending[0], ok = ev.options.filter((o) => !o.disabled);
      look(ev.title, ev.def); look(ev.body, ev.def);
      for (const o of ev.options) { look(o.label, ev.def); look(o.disabled, ev.def); for (const e of o.effects) look(e, ev.def); }
      chooseEvent(st, ev.id, (ok[Math.floor(r() * ok.length)] ?? ev.options[0]).id);
    }
    if (st.day === 0 && st.facs[P].alive) aiTurn(st, P);
    for (const n of tickDay(st, { ask: false }).notes) look(n.text, 'note');
    if (st.day) continue;
    for (const l of st.log.slice(-40)) look(l.text, 'log');
    for (const n of st.news ?? []) { look(n.h, 'news'); look(n.b, 'news'); for (const e of [...n.e ?? [], ...n.l ?? []]) look(e, 'news'); }
  }
}
for (const [s, e] of bad) console.log(`${s}\t${e}`);
console.error(`${S} ${P}：看了 ${seen.size} 句，漏译 ${bad.size}`);
