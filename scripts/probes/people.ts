// 人物互动统计：玩家一方由电脑代管兵马钱粮，人情往来（结义、联姻、事件、献策）按真人习惯自己选，
// 看献策出现几季、每条人物事件链一局来几次。
// 用法：S=190 P=liubei N=3 SEED0=1 T=120 npx vite-node scripts/people.ts
import { aiTurn } from '../../src/engine/ai';
import { adoptCounsel, counselText, rejectCounsel } from '../../src/engine/counsel';
import { kinAcceptance, marry, marryHouses, swear, swornOf, whyMarry, whySwear } from '../../src/engine/court';
import { chooseEvent } from '../../src/engine/events';
import { endTurn, mutate, newGame } from '../../src/engine/game';
import { PEOPLE_CHAINS } from '../../src/engine/people_chains';
import { PEOPLE_EVENTS } from '../../src/engine/people_events';
import { PEOPLE_TALES } from '../../src/engine/people_tales';
import type { GameState } from '../../src/engine/types';
import { yearOf } from '../../src/engine/util';

const N = Number(process.env.N ?? 3), T = Number(process.env.T ?? 120);
const S = process.env.S ?? '200', P = process.env.P ?? 'cao', SEED0 = Number(process.env.SEED0 ?? 1);
const CHAIN = [...PEOPLE_CHAINS.map((d) => d.id), ...PEOPLE_TALES.map((d) => d.id), ...PEOPLE_EVENTS.map((d) => d.id)];
let rs = SEED0 * 7919 + 13; // 真人的随手选择：不动游戏自己的随机数
const r = () => { rs = (rs * 1103515245 + 12345) % 2147483648; return rs / 2147483648; };

for (let i = 0; i < N; i++) {
  let st: GameState = newGame({ player: P, scenario: S, seed: SEED0 + i });
  const n: Record<string, number> = {}, first: Record<string, number> = {}, kinds: Record<string, number> = {};
  let counsel = 0, two = 0, swornQ = 0, regentQ = 0, caught = 0, turns = 0;
  const captives = new Set<string>(), speakers = new Set<string>();
  const bodies: string[] = [];
  while (!st.over && turns < T) {
    turns++;
    let g = 0;
    while (st.pending.length && g++ < 30) {
      const ev = st.pending[0];
      n[ev.def] = (n[ev.def] ?? 0) + 1; first[ev.def] ??= yearOf(st.turn);
      if (CHAIN.includes(ev.def)) bodies.push(`${yearOf(st.turn)} ${ev.title}：${ev.body}`);
      const ok = ev.options.filter((o) => !o.disabled);
      const opt = ev.def === 'tuogu' ? ok[0] : ok[Math.floor(r() * ok.length)] ?? ev.options[0];
      st = mutate(st, (s) => chooseEvent(s, ev.id, opt.id));
    }
    if (st.counsels) counsel++;
    if ((st.counsels?.length ?? 0) > 1) two++;
    for (let k = 0; k < 3 && st.counsels; k++) {
      const c = st.counsels[0];
      kinds[c.k] = (kinds[c.k] ?? 0) + 1;
      speakers.add(c.by);
      st = mutate(st, r() < 0.6 && !counselText(st)?.why ? (s) => adoptCounsel(s) : (s) => rejectCounsel(s));
    }
    st = mutate(st, (s) => {
      const F = s.facs[P];
      if (!F.alive) return;
      const mine = s.chars.filter((c) => c.status === 'active' && c.fac === P && c.id !== F.ruler);
      if (F.prestige > 60 && r() < 0.15) { const c = mine.filter((x) => !whySwear(s, x.id)).sort((a, b) => b.lead + b.war - a.lead - a.war)[0]; if (c) swear(s, c.id); }
      if (F.coin > 250 && r() < 0.1) { const c = mine.filter((x) => !whyMarry(s, x.id)).sort((a, b) => b.lead + b.wit - a.lead - a.wit)[0]; if (c) marry(s, c.id); }
      if (F.coin > 300 && r() < 0.2) for (const o of Object.keys(s.facs)) if (o !== P && s.facs[o].alive && !s.facs[o].minor && kinAcceptance(s, o, P).ok) { marryHouses(s, P, o); break; }
      aiTurn(s, P);
    });
    const R0 = st.facs[P].ruler;
    if (swornOf(st, R0).length) swornQ++;
    if (st.chars.some((c) => c.status === 'active' && c.fac === P && c.regent === R0)) regentQ++;
    for (const c of st.chars) if (c.status === 'captive' && c.sworn === R0) { const k = `${c.id}_${c.capturedAt}`; if (!captives.has(k)) { captives.add(k); caught++; } }
    st = endTurn(st);
  }
  console.log(JSON.stringify({ S, P, seed: SEED0 + i, turns, end: st.over?.title ?? '', counsel, two, kinds, swornQ, regentQ, caught, speakers: speakers.size, n: Object.fromEntries(CHAIN.filter((k) => n[k]).map((k) => [k, [n[k], first[k]]])) }));
  if (process.env.TEXT) console.log(bodies.join('\n'));
}
