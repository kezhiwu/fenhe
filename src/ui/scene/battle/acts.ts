// 战斗画面的戏本：战况里的每一句话（代号见 engine/war/tale.ts）演哪一段。
// 每段写：攻方、守方各担几成折损，至少演几秒，怎么演。加了新打法就在这里添两段，tests/battle.test.ts 会查有没有漏。
import type { BattleReport, BattleTac } from '../../../engine/core/types';
import { TAC } from '../../../engine/war/tactics';
import { type Field, GATE, type Host, type Man } from './field';

type Play = (F: Field) => void;
export type Act = [a: number, d: number, sec: number, play: Play];

// —— 几段常用的 ——
/** 攻方的营寨 */
const camp = (F: Field, x = 10) => { F.put('tent', x - 6, 0.02, 1); F.put('tent', x + 4, 0, 0.9, { wait: 0.2 }); F.put('tent', x - 7, 0.95, 1.2, { wait: 0.35 }); F.put('stakes', x + 13, 0.03, 1, { wait: 0.5 }); };
/** 行军到城外 */
const come = (F: Field, v = 13, wait = 0) => { F.cue('march', wait); F.at(wait, () => F.A.line(38, v)); };
/** 收拾上一段留下的零碎，天色回到这一天本来的样子 */
export function settle(F: Field, base: Partial<Field['now']>) {
  Object.assign(F.aim, { night: 0, dusk: 0, rain: 0, snow: 0, fog: 0, water: 0, wind: 0.3, river: 0 }, base); F.camTo = { x: 50, k: 1 }; F.quota = [0, 0]; F.clash.until = -1; F.gateTo = 0;
  F.clear('ladder', 'rope', 'ram', 'cart', 'bush', 'tree', 'boat', 'qin', 'lamp', 'basket'); for (const m of F.folk) m.show = 0;
  for (const p of F.props) if (p.k === 'fire') p.s *= 0.6;
  F.ease();
}
/** 云梯攻城 */
function storm(F: Field, T: number, wait = 0) {
  const { A, D } = F, at = [71.5, 76, 92];
  F.at(wait, () => {
    A.line(67, 20); F.cue('roar'); at.forEach((x, i) => F.put('ladder', x, 0.12, 1, { wait: 0.35 + i * 0.12 })); D.pose('fight', D.live('wall'));
    A.squad(6, 'inf').forEach((m, i) => { const x = at[i % 3]; F.at(0.1 + (i >> 1) * 0.35, () => F.send(m, x - 1.5, 0.14, 22, 0, () => F.send(m, x + 0.8, 0.1, 6, 0.86, () => { m.pose = 'fight'; }))); });
    F.volley(A.kind('arc'), 83, 0, { up: 1, wide: 26, wait: 0.5 }); F.look(74, 1.12);
  });
  F.every(0.36, Math.floor(T / 0.36), (i) => { const x = at[i % 3] + F.rnd() * 3; F.shots.push({ x0: x, z0: 0.05, u0: 1.1, x1: x - 2, z1: 0.2, u1: 0, t: 0, T: 0.42, arc: 0, k: 'rock' }); F.cue('blades'); }, wait + 0.9);
  F.at(wait + T, () => { F.clear('ladder'); for (const m of A.live()) if (m.up > 0) { m.pose = 'idle'; F.send(m, m.x - 4, 0.2, 14, 0); } });
}
/** 城下有兵就在 x 处厮杀，没有就攻城 */
const fight = (F: Field, x: number, T: number, wait = 0) => { if (F.D.live('field').length >= 3) F.at(wait, () => F.melee(x, T)); else storm(F, T + 0.8, wait); };
const alarm = (H: Host, F: Field) => { H.pose('cower'); for (const m of H.live('field')) F.send(m, m.x + (F.rnd() - 0.5) * 14, F.rnd(), 13); };
/** 夜里摸过去的一队：到 x 处 */
const creep = (F: Field, H: Host, n: number, x: number, v = 15, ...k: Man['kind'][]) => { const s = H.squad(n, ...k); s.forEach((m, i) => F.send(m, x + (i % 3) * 3.4 * H.dir, 0.04 + (i % 4) * 0.16, v)); return s; };
/** 缒城而下的一队 */
const rappel = (F: Field, n: number, go: (m: Man, i: number) => void) => { const s = F.D.live('wall').slice(0, n); F.put('rope', 71, 0.06); F.put('rope', 75, 0.06); s.forEach((m, i) => F.at(0.15 + i * 0.16, () => F.send(m, i % 2 ? 75 : 71, 0.06, 26, 1, () => F.send(m, i % 2 ? 75 : 71, 0.1, 15, 0, () => go(m, i))))); return s; };
/** 百姓 */
const folk = (F: Field, n: number, x: number, gap = 4, look = 0): Man[] => Array.from({ length: n }, (_, i) => { const m: Man = { art: `folk${(i + look) % 4}`, kind: 'folk', side: 1, wide: 3, x: x + i * gap, z: 0.2 + ((i * 7) % 5) * 0.14, up: 0, face: 1, pose: 'idle', ph: F.rnd() * 9, gait: 0, a: 0, show: 1, dead: -1, shot: 9 }; F.folk.push(m); return m; });
const home = (F: Field, L: Man[], v = 15) => { F.gateTo = 1; L.forEach((m, i) => F.send(m, GATE + (i % 3) - 1, 0.1, v, 0, () => { m.show = 0; })); };
/** 不战而散：该折的人放下兵器走掉，不倒下 */
function desert(F: Field, wait: number, rope: boolean) {
  const n = F.quota[1]; F.quota[1] = 0;
  if (rope) { F.put('rope', 72, 0.06, 1, { wait }); F.put('rope', 77, 0.06, 1, { wait }); }
  F.D.live(rope ? 'wall' : undefined).slice(-Math.max(1, n)).forEach((m, i) => F.at(wait + i * 0.25, () => { const x = i % 2 ? 77 : 72, off = () => F.send(m, 30, 0.3 + F.rnd() * 0.5, 10, 0, () => { m.show = 0; }); if (m.up > 0.5) F.send(m, x, 0.06, 30, 1, () => F.send(m, x, 0.12, 14, 0, off)); else off(); }));
}
const bushes = (F: Field, k = 'bush') => { for (let i = 0; i < 5; i++) { F.put(k, 41 + i * 5, 0, 1 + F.rnd() * 0.3, { wait: i * 0.04 }); F.put(k, 40 + i * 5.5, 1.04, 1.1 + F.rnd() * 0.3, { wait: i * 0.04 }); } };
/** 埋伏的两队从两边杀出 */
function spring(F: Field, wait: number) {
  const H = F.D, L = H.men.filter((m) => m.dead < 0 && m.up < 0.5).concat(H.live('wall')).slice(0, 10);
  L.forEach((m, i) => { m.up = 0; m.to = undefined; m.a = m.show = 0; m.x = 42 + (i >> 1) * 5; m.z = i % 2 ? 1.05 : 0; F.at(wait + i * 0.03, () => { m.show = 1; m.pose = 'fight'; F.send(m, m.x - 2, i % 2 ? 0.8 : 0.2, 16); }); });
  F.cue('roar', wait); F.cue('gong', wait); F.at(wait, () => { F.shake = 0.5; F.A.pose('cower'); F.clash = { x: 46, until: F.t + 1.7 }; });
}
const drop = (F: Field, x0: number, x1: number, n = 5) => F.every(0.22, n, (i) => F.put(i % 3 === 2 ? 'drum' : 'flagdown', x0 + ((x1 - x0) * i) / n, F.rnd(), 1), 0.2);

/** 单挑：两将对冲两回，第二回分出生死 */
const duel = (win: 0 | 1): Play => (F) => {
  const { A, D } = F; D.mount(true); const a = A.gen, d = D.gen; if (!a || !d) return;
  A.line(33, 14); if (D.live('field').length) D.line(68, 14);
  F.look(50, 1.42); F.cue('drums'); A.pose('cheer', A.live()); D.pose('cheer', D.live());
  F.at(0.35, () => { F.send(a, 47, 0.5, 26); F.send(d, 53, 0.55, 26); F.cue('hooves'); });
  F.at(1.35, () => { F.clash = { x: 50, until: F.t + 0.4 }; a.pose = d.pose = 'fight'; F.shake = 0.5; F.cue('blades'); });
  F.at(1.75, () => { a.pose = d.pose = 'idle'; F.send(a, 61, 0.6, 24); F.send(d, 39, 0.45, 24); });
  F.at(2.45, () => { F.send(a, 52, 0.52, 28); F.send(d, 48, 0.52, 28); });
  F.at(2.95, () => { const w = win ? d : a, l = win ? a : d; F.clash = { x: 50, until: F.t + 0.25 }; F.shake = 1; F.cue('blades'); F.fell(l); (win ? A : D).flag.show = 0; F.cry('阵斩', 2); w.pose = 'cheer'; F.cue('gong'); });
};
/** 空城：人都藏起来，城门大开，老兵扫街 */
function empty(F: Field, qin: boolean) {
  const { D } = F; for (const m of D.men) if (m.dead < 0) m.show = 0;
  if (D.gen) D.gen.show = 0; D.flag.show = 0; F.gateTo = 1; F.cue('gate');
  folk(F, 3, 78, 4.5, 2).forEach((m, i) => { m.z = 0.22 + i * 0.13; m.pose = 'cower'; });
  if (D.lord) { D.lord.show = qin ? 1 : 0; D.lord.pose = 'sit'; if (qin) { F.put('qin', GATE, 0.02, 1, { up: 1 }); F.cue('qin', 0.4); } }
}

// —— 戏本 ——
export const ACTS: Record<string, Act> = {
  // 来路：按季节
  siege0: [0.3, 0.3, 2.6, (F) => { camp(F); F.A.line(36, 900); F.put('trench', 47, 0.5); F.at(0.9, () => { F.A.line(41, 8); F.cue('drums'); }); F.hurt(0.8, 2.4); }],
  siege1: [0.3, 0.3, 2.8, (F) => { camp(F); F.A.line(36, 900); F.every(0.6, 3, (i) => F.put('trench', 46 + i * 5, 0.5), 0.2); F.at(1.2, () => { F.A.line(42, 7); F.cue('drums'); }); F.hurt(0.8, 2.6); }],
  spring0: [0, 0, 3, (F) => { home(F, folk(F, 6, 44, 5)); F.at(2.4, () => { F.gateTo = 0; F.cue('gate'); }); come(F, 14, 0.5); }],
  spring1: [0, 0, 2.8, (F) => { come(F); }],
  summer0: [0, 0, 2.8, (F) => { come(F); }],
  summer1: [0, 0, 3, (F) => { come(F, 11.5); F.every(0.12, 16, () => F.puff('splash', F.A.live()[0]?.x - F.rnd() * 24, F.rnd(), 0, 0.5), 0.8); }],
  autumn0: [0, 0, 3, (F) => { F.fire(93, 0, 0.7, 0.2, 1.32); F.cue('gong'); F.D.pose('taunt', F.D.live('wall')); come(F, 17, 0.7); }],
  autumn1: [0, 0, 2.8, (F) => { come(F); }],
  damp0: [0, 0, 3, (F) => { come(F, 11.5); }],
  damp1: [0, 0, 3, (F) => { come(F, 14); F.at(1, () => camp(F)); }],
  snow0: [0, 0, 3, (F) => { come(F, 14); F.at(1, () => camp(F)); }],
  snow1: [0, 0, 3, (F) => { come(F, 14); F.at(1, () => camp(F)); F.at(1.4, () => F.put('basket', 24, 0.5)); }],
  // 守方亮相
  host: [0, 0, 2.6, (F) => { const L = F.D.men.filter((m) => m.dead < 0 && m.up < 0.5); F.gateTo = 1; F.cue('gate'); F.D.mount(true); F.D.line(61, 19, { list: L, lag: 0.05 }); F.cue('horn', 0.3); F.look(70, 1.08); F.at(2.2, () => { F.gateTo = 0; }); }],
  few: [0, 0, 2.2, (F) => { F.look(82, 1.28); F.D.pose('cheer'); F.cue('gong', 0.2); }],
  seenD: [0, 0, 2.2, (F) => seen(F, F.D)], seenA: [0, 0, 2.2, (F) => seen(F, F.A)],
  // 攻方的打法
  'zheng+0': [1, 2, 3.6, (F) => { F.cue('drums'); F.volley(F.A.kind('arc'), 70, 0.4); F.every(0.5, 2, (i) => F.A.line(43 + i * 5, 13)); fight(F, 57, 1.7, 1.1); F.hurt(1.6, 3.4); }],
  'zheng+1': [1.2, 1.6, 3.8, (F) => { F.cue('drums'); if (F.D.live('field').length) F.D.enter(); storm(F, 2.6, 0.3); F.aim.dusk = 0.4; F.hurt(1.4, 3.5, 76); }],
  'zheng-0': [2, 0.5, 4, (F) => {
    F.D.enter(); const r = F.put('ram', 40, 0.3, 1); r.to = GATE - 6; r.v = 27; F.A.line(66, 16); F.look(78, 1.18); F.cue('drums');
    F.every(0.62, 3, () => { F.shake = 0.9; F.cue('ram'); F.puff('dust', GATE - 1, 0.1, 0.3, 1.6); r.x = GATE - 9; r.to = GATE - 5; r.v = 20; }, 1.6);
    F.every(0.3, 6, () => F.shots.push({ x0: GATE - 3 + F.rnd() * 6, z0: 0.05, u0: 1.1, x1: GATE - 6 + F.rnd() * 6, z1: 0.3, u1: 0, t: 0, T: 0.4, arc: 0, k: 'rock' }), 1.5);
    F.at(3.3, () => { r.show = 0; F.puff('smoke', r.x, 0.3, 0.2, 2); F.A.line(38, 17); }); F.hurt(1.6, 3.6, 78);
  }],
  'zheng-1': [1.6, 1, 3.8, (F) => { fight(F, 53, 2.2); F.aim.dusk = 0.75; F.at(2.7, () => { F.A.line(34, 12); F.A.pose('cower', F.A.live().slice(0, 6)); }); F.hurt(1, 3.4); }],
  'ye+0': [0.4, 2.4, 3.8, (F) => { F.aim.night = 1; const s = creep(F, F.A, 6, 72, 19, 'inf'); F.at(1.7, () => { [[74, 0.2, 0], [88, 0, 0.98], [79, 0.4, 0], [95, 0, 0.98], [70, 0.05, 0]].forEach(([x, z, up], i) => F.fire(x, z, 1 + (i % 2) * 0.4, i * 0.16, up)); F.cue('burn'); F.cue('roar'); alarm(F.D, F); F.A.pose('fight', s); }); F.hurt(2, 3.6, 78); }],
  'ye+1': [0.4, 2.4, 3.6, (F) => { F.aim.night = 1; const s = F.A.squad(6, 'cav'); s.forEach((m, i) => { m.show = 0; F.at(0.9 + i * 0.07, () => { m.x = 110 + i * 4; m.z = 0.15 + (i % 4) * 0.2; m.show = 1; F.send(m, 69 + (i % 3) * 4, m.z, 34); }); }); F.cue('hooves', 0.9); F.cue('roar', 1.5); F.look(78, 1.14); F.at(1.7, () => { alarm(F.D, F); F.clash = { x: 78, until: F.t + 1.6 }; F.A.pose('fight', s); }); F.hurt(1.8, 3.4, 80); }],
  'ye-0': [2, 0.2, 3.4, (F) => { F.aim.night = 0.95; const s = creep(F, F.A, 7, 61, 19, 'inf'); F.at(1.1, () => { for (const x of [66, 72, 90]) F.put('lamp', x, 0.05, 1, { up: x > 70 ? 1 : 0 }); }); F.volley(F.D.live().slice(0, 9), 60, 0.35, { wait: 1.1, wide: 12 }); F.volley(F.D.live().slice(0, 9), 56, 0.35, { wait: 1.7, wide: 12 }); F.at(2.3, () => { for (const m of s) if (m.dead < 0) F.send(m, 34, m.z, 22); }); F.hurt(1.6, 2.7, 60); }],
  'ye-1': [1.6, 0.2, 3.6, (F) => { F.aim.night = 1; const s = creep(F, F.A, 6, 54, 16, 'inf'); F.at(1, () => s.forEach((m) => F.send(m, 44 + F.rnd() * 6, F.rnd(), 14))); F.at(1.7, () => { F.aim.night = 0.12; F.aim.dusk = 0.5; s.forEach((m) => F.send(m, 58 + F.rnd() * 6, F.rnd() * 0.6, 14)); }); F.volley(F.D.live().slice(0, 8), 58, 0.35, { wait: 2.2 }); F.at(2.9, () => { for (const m of s) if (m.dead < 0) F.send(m, 34, m.z, 22); }); F.hurt(2.6, 3.4, 58); }],
  'duan+0': [0.2, 1.6, 3.8, (F) => { const s = F.A.squad(5, 'cav'); s.forEach((m, i) => F.at(i * 0.1, () => F.send(m, 62 + (i % 3) * 5, 0, 30))); F.cue('hooves'); [60, 65, 70].forEach((x, i) => F.put('hay', x, 0.06 + (i % 2) * 0.1, 1.1)); F.at(1.3, () => { [60, 65, 70].forEach((x, i) => F.fire(x, 0.08 + (i % 2) * 0.1, 1.3, i * 0.18)); F.cue('burn'); s.forEach((m) => F.send(m, 30, m.z, 26)); F.D.pose('cower'); }); F.hurt(2, 3.6, 84); }],
  'duan+1': [0.2, 1.6, 3.8, (F) => { const c = [104, 113, 122].map((x) => { const p = F.put('cart', x, 0.92, 1); p.to = x - 26; p.v = 15; return p; }), f = folk(F, 4, 100, 8, 1); f.forEach((m) => { m.z = 0.8; F.send(m, m.x - 26, 0.8, 14); }); const s = F.A.squad(5, 'cav'); F.at(0.5, () => { s.forEach((m, i) => F.send(m, 74 + (i % 3) * 5, 0.8 + (i % 2) * 0.2, 32)); F.cue('hooves'); }); F.at(1.9, () => { c.forEach((p, i) => { p.to = undefined; F.fire(p.x, 0.9, 1.1, i * 0.15); }); F.cue('burn'); F.cue('roar'); f.forEach((m) => F.send(m, 114, m.z, 20)); F.A.pose('fight', s); }); F.hurt(2, 3.6, 84); }],
  'duan-0': [1.8, 0.4, 3.6, (F) => { const s = F.A.squad(6, 'cav'); s.forEach((m, i) => F.send(m, 64 + (i % 2) * 4, 0.75 + (i % 3) * 0.14, 27)); F.cue('hooves'); F.D.sally(76); F.at(1.3, () => { F.clash = { x: 68, until: F.t + 1.2 }; F.A.pose('fight', s); F.D.pose('fight', F.D.live('field')); F.cue('roar'); }); F.at(2.6, () => { for (const m of s) if (m.dead < 0) F.send(m, 32, m.z, 26); F.ease(); }); F.hurt(1.4, 2.8, 68); }],
  'duan-1': [0.8, 0.3, 3.2, (F) => { F.put('hay', 62, 0.06); const s = F.A.squad(4, 'cav'); s.forEach((m, i) => F.send(m, 56 + (i % 2) * 4, 0.05 + i * 0.05, 28)); F.cue('hooves'); F.fire(62, 0.08, 0.5, 1.2, 0, 1); F.at(1.9, () => s.forEach((m) => F.send(m, 32, m.z, 22))); F.D.pose('taunt', F.D.live('wall')); F.hurt(1.6, 2.8, 56); }],
  'you+0': [0.6, 2.4, 4.4, (F) => { F.clear('tent', 'stakes'); F.A.line(12, 19); drop(F, 46, 20); F.at(0.6, () => F.D.sally(38, 20)); F.at(2.4, () => { F.cue('horn'); F.cue('roar'); const w = F.A.squad(6, 'cav'); w.forEach((m, i) => { m.x = 30 + (i >> 1) * 6; m.z = i % 2 ? 1.06 : 0; F.send(m, 42 + (i >> 1) * 4, i % 2 ? 0.75 : 0.25, 24); m.pose = 'fight'; }); F.melee(34, 1.5, 24); }); F.hurt(2.7, 4.2, 40); }],
  'you+1': [0.5, 2.4, 4.4, (F) => { F.A.line(20, 14); const w = F.A.squad(3, 'inf'); F.at(0.1, () => w.forEach((m, i) => F.send(m, 58, 0.3 + i * 0.22, 20, 0, () => { m.pose = 'taunt'; }))); F.at(1.5, () => { F.D.sally(50, 20); w.forEach((m) => F.send(m, 30, m.z, 20)); }); F.at(2.7, () => { F.cue('horn'); F.cue('roar'); F.melee(44, 1.4, 25); }); F.hurt(2.9, 4.2, 48); }],
  'you-0': [0.6, 0.2, 3.4, (F) => { F.A.line(8, 18); F.at(1.4, () => F.D.pose('taunt', F.D.live('wall'))); F.at(2, () => { F.A.line(34, 14); F.cue('march'); }); F.hurt(0.8, 2.6, 30); }],
  'you-1': [1.6, 0.2, 3.4, (F) => { drop(F, 44, 16); for (const m of F.A.live('field')) F.send(m, 4 + F.rnd() * 26, F.rnd(), 13 + F.rnd() * 10); F.A.pose('cower'); F.at(2.2, () => { F.ease(); F.A.line(32, 13); }); F.hurt(0.7, 2.2, 26, 0); }],
  'huo+0': [0.3, 2.6, 4, (F) => { F.aim.wind = 1; F.aim.night = 0.4; for (let i = 0; i < 9; i++) F.put('reed', 53 + i * 4.2, i % 2 ? 0.75 : 0.12, 1); const s = creep(F, F.A, 4, 51, 20, 'inf'); F.at(1, () => { for (let i = 0; i < 10; i++) F.fire(53 + i * 4, i % 2 ? 0.72 : 0.14, 1 + F.rnd() * 0.7, i * 0.13); F.fire(76, 0, 1.2, 1.1, 0.98); F.fire(92, 0, 1.3, 1.3, 0.98); F.cue('burn'); F.D.pose('cower'); s.forEach((m) => F.send(m, 34, m.z, 20)); }); F.at(1.6, () => F.D.enter()); F.hurt(1.5, 3.7, 80); }],
  'huo+1': [0.4, 2.4, 4, (F) => { F.aim.night = 0.95; const L = F.A.kind('arc').length > 3 ? F.A.kind('arc') : F.A.live('field').slice(0, 8); F.A.line(50, 16); F.volley(L, 84, 0, { up: 1, wide: 28, k: 'fire', wait: 0.8 }); F.volley(L, 72, 0.3, { wide: 16, k: 'fire', wait: 1.4 }); F.volley(L, 84, 0, { up: 1, wide: 28, k: 'fire', wait: 2 }); [[76, 0, 0.98], [90, 0, 0.98], [70, 0.2, 0], [80, 0.35, 0]].forEach(([x, z, up], i) => F.fire(x, z, 1.1 + (i % 2) * 0.4, 1.7 + i * 0.25, up)); F.cue('burn', 1.7); F.at(1.8, () => F.D.pose('cower')); F.hurt(1.8, 3.7, 82); }],
  'huo-0': [1.8, 0.3, 3.6, (F) => { F.aim.wind = 1; for (let i = 0; i < 4; i++) F.put('reed', 52 + i * 3.4, i % 2 ? 0.7 : 0.15, 1); [52, 55, 58].forEach((x, i) => F.fire(x, i % 2 ? 0.68 : 0.17, 1.1, 0.5 + i * 0.15)); F.cue('burn', 0.5); F.at(1.2, () => { F.aim.wind = -1.6; F.cue('gong'); }); F.every(0.07, 22, (i) => F.puff('smoke', 52 - i * 1.6, F.rnd(), 0.15, 2.2), 1.4); F.at(1.7, () => { F.A.pose('cower'); F.A.line(16, 17); }); F.hurt(1.6, 3, 34, 0); }],
  'huo-1': [0.9, 0.3, 3.2, (F) => { F.aim.rain = 1; F.aim.fog = 0.25; const s = creep(F, F.A, 4, 56, 20, 'inf'); for (let i = 0; i < 4; i++) F.put('reed', 58 + i * 3.4, i % 2 ? 0.7 : 0.15, 1); F.every(0.16, 9, () => F.puff('smoke', 60 + F.rnd() * 6, F.rnd() * 0.5, 0.05, 0.8), 1.1); F.at(2.1, () => s.forEach((m) => F.send(m, 34, m.z, 16))); F.hurt(1.4, 2.8, 56); }],
  'shui+0': [0.3, 2.4, 4.4, (F) => { F.A.line(17, 18); if (F.D.live('field').length) F.D.enter(F.D.live('field'), 22); F.cue('flood', 0.5); F.at(0.5, () => { F.aim.water = 1; F.look(70, 1.1); }); F.every(0.09, 24, (i) => F.puff('splash', 24 + i * 3, F.rnd(), 0.05, 1.3), 0.7); F.at(1.5, () => { F.D.pose('cower'); folk(F, 3, 78, 6, 1).forEach((m) => { m.up = 1; m.z = 0.03; m.pose = 'cower'; }); }); F.hurt(1.8, 4, 80, 1); }],
  'shui+1': [0.3, 2.4, 4.4, (F) => { F.A.line(17, 18); if (F.D.live('field').length) F.D.enter(F.D.live('field'), 22); F.cue('flood', 0.4); F.at(0.4, () => { F.aim.water = 0.95; F.look(72, 1.14); }); F.every(0.09, 22, (i) => F.puff('splash', 26 + i * 3, F.rnd(), 0.05, 1.3), 0.6); F.at(2, () => { F.breach = 1; F.shake = 1; F.cue('ram'); for (let i = 0; i < 12; i++) F.puff(i % 2 ? 'dust' : 'splash', 69 + F.rnd() * 6, 0.1, F.rnd() * 0.8, 1.8); for (const m of F.D.live('wall')) if (m.x < 75) F.fell(m); F.D.pose('cower'); }); F.hurt(2.2, 4, 74, 1); }],
  'shui-0': [0.8, 0.3, 3.2, (F) => { F.A.line(20, 17); F.cue('flood', 0.4); F.at(0.4, () => { F.aim.water = 0.13; }); F.at(1.8, () => { F.aim.water = 0; F.D.pose('taunt'); F.A.line(32, 12); }); F.hurt(1, 2.8, 30); }],
  'shui-1': [1.4, 0.4, 3.4, (F) => { F.aim.night = 0.85; F.aim.water = 0.14; const s = F.A.squad(4, 'inf'); s.forEach((m, i) => F.send(m, 47 + i * 2, 0.1 + i * 0.1, 18)); F.D.sally(56, 21, 7); F.at(1.1, () => { for (let i = 0; i < 4; i++) F.put('basket', 48 + i * 3, 0.1 + i * 0.06, 1, { wait: i * 0.15 }); }); F.at(1.5, () => { F.aim.water = 0; F.clash = { x: 50, until: F.t + 0.9 }; s.forEach((m) => F.send(m, 30, m.z, 20)); }); F.at(2.5, () => F.D.line(70, 15)); F.hurt(1.5, 2.6, 48); }],
  'xin+0': [0.1, 1.2, 3.8, (F) => { const f = folk(F, 5, 26, 3.4, 1); f.forEach((m, i) => { m.z = 0.35 + (i % 2) * 0.2; }); home(F, f, 17); F.at(1.6, () => F.D.pose('cower')); F.at(3.2, () => { F.gateTo = 0; }); desert(F, 2, false); F.hurt(1, 3, 40, 0); }],
  'xin+1': [0.1, 1.2, 3.8, (F) => { F.A.line(50, 14); F.aim.night = 0.55; F.cue('qin'); F.every(0.18, 14, (i) => F.puff('mist', 50 + i * 2.2, 0.3 + F.rnd() * 0.4, 0.3 + i * 0.03, 1.2), 0.5); F.at(1.2, () => F.D.pose('cower')); desert(F, 1.5, true); F.hurt(1, 3, 40, 0); }],
  'xin-0': [0.3, 0.1, 3.2, (F) => { F.look(82, 1.26); F.fire(GATE + 2.4, 0.01, 0.4, 0.8, 1.2, 1.2); F.at(1.5, () => { F.D.pose('cheer'); F.cue('roar'); }); F.hurt(1, 2.8, 40); }],
  'xin-1': [0.3, 0.1, 3.2, (F) => { const [m] = folk(F, 1, 36); m.art = 'folk4'; m.z = 0.4; F.send(m, 70, 0.3, 20, 0, () => { m.pose = 'taunt'; }); F.at(2.4, () => { m.pose = 'idle'; F.send(m, 34, 0.4, 20); }); F.hurt(1, 2.8, 40); }],
  // 守方的打法
  'jian+0': [0.6, 0.3, 3, (F) => { F.put('trench', 60, 0.5); F.every(0.2, 3, (i) => F.put('stakes', 63.5, i * 0.42, 1), 0.3); F.A.line(42, 10); F.at(0.8, () => F.A.pose('taunt', F.A.squad(5, 'inf'))); F.hurt(1, 2.8, 56); }],
  'jian+1': [0.4, 0.3, 3, (F) => { F.aim.night = 0.75; for (const x of [73, 80, 90, 96]) F.put('lamp', x, 0.01, 1, { up: 1 }); const l = F.D.lord; F.D.mount(false); if (l) { l.show = 1; F.at(0.3, () => F.send(l, 73, 0.03, 9)); } F.look(82, 1.22); F.hurt(1, 2.8, 60); }],
  'ying+0': [2.4, 1, 4.2, (F) => { const { A, D } = F; D.sally(62, 22); const run = (x: number, v: number) => { D.live('field').filter((m) => m.kind !== 'arc').forEach((m, i) => F.send(m, x + (i % 4) * 4, 0.15 + (i % 5) * 0.18, v)); D.lead(x + 4, 0.5, v); }; F.at(0.9, () => { run(22, 30); F.cue('hooves'); F.cue('roar'); }); F.at(1.5, () => { F.clash = { x: 34, until: F.t + 2 }; A.pose('cower'); F.shake = 0.7; }); F.at(2.2, () => run(56, 30)); F.at(3, () => { run(26, 30); F.cue('hooves'); }); F.at(3.8, () => run(58, 28)); F.hurt(1.4, 3.8, 34); }],
  'ying+1': [2.2, 1, 3.8, (F) => { F.D.sally(46, 23); F.cue('horn'); F.at(0.8, () => { F.melee(39, 2, 25); }); F.hurt(1.5, 3.5, 38); }],
  'ying-0': [0.6, 2.4, 4, (F) => { F.D.sally(40, 22); F.A.line(20, 17); F.at(1.2, () => F.D.line(28, 20)); F.at(1.9, () => { F.cue('horn'); F.cue('roar'); F.A.squad(6, 'cav').forEach((m, i) => { m.x = 34 + (i >> 1) * 4; m.z = i % 2 ? 1.06 : 0; F.send(m, 48 - (i >> 1) * 3, i % 2 ? 0.7 : 0.3, 24); m.pose = 'fight'; }); F.clash = { x: 36, until: F.t + 1.6 }; F.A.pose('fight', F.A.live('field').slice(0, 8)); F.A.line(27, 18); }); F.at(3.5, () => F.D.line(66, 24)); F.hurt(2, 3.7, 38); }],
  'ying-1': [1, 2, 3.8, (F) => { F.D.sally(54, 22); F.at(0.7, () => F.melee(49, 1.8, 20)); F.at(3, () => { F.gateTo = 1; F.D.enter(); }); F.hurt(1.3, 3.2, 50); }],
  'fu+0': [2.6, 0.4, 4, (F) => { bushes(F); F.A.line(54, 14); spring(F, 1.4); F.hurt(1.6, 3.5, 46); }],
  'fu+1': [2.6, 0.4, 4, (F) => { bushes(F, 'tree'); F.A.line(52, 14); spring(F, 1.4); F.hurt(1.6, 3.5, 48); }],
  ford: [2.6, 0.4, 4.2, (F) => { F.aim.river = 1; const L = F.A.live('field'); [0, 1].forEach((i) => { const b = F.put('boat', 26 - i * 10, 0.25 + i * 0.5, 1); b.to = 50 - i * 5; b.v = 12; }); L.slice(0, 8).forEach((m, i) => F.send(m, 53 + (i % 3) * 3, 0.1 + (i % 5) * 0.2, 11)); if (!F.D.live('field').length) F.D.sally(66, 24); F.volley(F.D.live().slice(0, 10), 50, 0.5, { wait: 1.3, wide: 14 }); F.volley(F.D.live().slice(0, 10), 48, 0.5, { wait: 2, wide: 14 }); F.at(1.8, () => { F.cue('roar'); F.D.line(56, 20); F.clash = { x: 52, until: F.t + 1.7 }; F.A.pose('cower'); }); F.every(0.12, 16, () => F.puff('splash', 44 + F.rnd() * 10, F.rnd(), 0, 1), 1.5); F.hurt(1.7, 3.8, 50); }],
  'fu-0': [0.4, 1.2, 3.4, (F) => { bushes(F); F.A.line(36, 10); const L = F.D.men.filter((m) => m.dead < 0 && m.up < 0.5).slice(0, 7); L.forEach((m, i) => { m.x = 48 + (i >> 1) * 5; m.z = i % 2 ? 1.03 : 0; m.a = m.show = 0; m.to = undefined; }); F.volley(F.A.squad(8, 'arc'), 52, 0.5, { wait: 0.6, wide: 16 }); F.at(1.4, () => { L.forEach((m) => { m.show = 1; F.send(m, 74 + F.rnd() * 8, 0.1 + F.rnd() * 0.6, 20); }); F.cue('gong'); }); F.hurt(1.5, 2.8, 56); }],
  'fu-1': [0.3, 0.6, 3.4, (F) => { bushes(F, 'tree'); F.aim.night = 0.8; const L = F.D.men.filter((m) => m.dead < 0 && m.up < 0.5).slice(0, 6); L.forEach((m, i) => { m.x = 44 + (i >> 1) * 5; m.z = 1.03; m.show = 1; m.pose = 'cower'; m.to = undefined; m.up = 0; }); F.at(1.3, () => { F.aim.night = 0; F.A.live('field').forEach((m, i) => F.send(m, 58 - (i % 6) * 4, 0.02 + (i % 3) * 0.12, 20)); F.cue('march'); }); F.at(2.5, () => { for (const m of L) m.pose = 'taunt'; F.A.line(48, 14); }); F.hurt(1.6, 3, 56); }],
  'jie+0': [2.4, 0.5, 4.2, (F) => { F.aim.night = 1; camp(F); const s = rappel(F, 5, (m, i) => F.send(m, 13 + (i % 3) * 5, 0.05 + (i % 4) * 0.2, 34)); F.look(40, 1.04); F.at(2.3, () => { [6, 14, 3, 21].forEach((x, i) => F.fire(x, i % 2 ? 0.1 : 0.98, 1.9, i * 0.14)); F.cue('burn'); F.cue('roar'); alarm(F.A, F); F.D.pose('fight', s); F.clash = { x: 18, until: F.t + 1.5 }; }); F.hurt(2.4, 4, 18, 0); F.hurt(2.6, 3.6, 18, 1); }],
  'jie+1': [2.2, 0.4, 4, (F) => { F.aim.night = 1; camp(F); F.D.sally(60, 24); F.at(0.9, () => { F.D.live('field').forEach((m, i) => F.send(m, 14 + (i % 4) * 5, 0.1 + (i % 5) * 0.19, 33)); F.D.lead(18, 0.5, 33); F.cue('hooves'); }); F.at(2, () => { F.fire(5, 0.98, 1.9); F.fire(14, 0.1, 1.8, 0.15); F.cue('burn'); F.cue('roar'); alarm(F.A, F); F.clash = { x: 20, until: F.t + 1.1 }; }); F.at(3.1, () => { F.aim.night = 0.3; F.D.line(68, 32); F.gateTo = 1; }); F.hurt(2, 3.4, 20); }],
  'jie-0': [0.4, 2.4, 4, (F) => { F.aim.night = 1; camp(F); const s = rappel(F, 6, (m, i) => F.send(m, 12 + (i % 3) * 4, 0.2 + (i % 4) * 0.18, 34)); F.A.live('field').forEach((m, i) => F.send(m, i % 2 ? 36 : 2, (i % 6) * 0.18, 20)); F.at(2.2, () => { for (const [x, z] of [[2, 0.1], [30, 0], [34, 0.9], [4, 1]]) F.put('lamp', x, z, 1.2); F.cue('gong'); F.cue('roar'); F.clash = { x: 16, until: F.t + 1.6 }; F.A.live('field').forEach((m, i) => { m.pose = 'fight'; F.send(m, i % 2 ? 25 : 8, m.z, 18); }); F.D.pose('cower', s); }); F.hurt(2.4, 3.8, 16); }],
  'jie-1': [0.3, 2, 3.6, (F) => { F.aim.night = 1; const s = rappel(F, 5, (m) => { m.pose = 'cower'; }); F.look(66, 1.2); F.at(1.2, () => { F.clear('rope'); F.cue('gong'); for (const x of [58, 62]) F.put('lamp', x, 0.3, 1.1); F.A.squad(8, 'inf').forEach((m, i) => { m.pose = 'fight'; F.send(m, 65 + (i % 3) * 2, 0.1 + (i % 5) * 0.15, 30); }); F.cue('roar'); s.forEach((m) => { if (m.up > 0.05 && m.up < 0.95) { m.to = undefined; F.send(m, m.x, 0.12, 60, 0); } }); }); F.at(1.9, () => { F.clash = { x: 70, until: F.t + 1.2 }; }); F.hurt(1.6, 3, 71); }],
  'qing+0': [0.5, 0.2, 3.2, (F) => { [43, 51, 58].forEach((x, i) => { F.put('stump', x, i % 2 ? 0.75 : 0.1); F.fire(x, i % 2 ? 0.75 : 0.1, 0.55, 0.3 + i * 0.2, 0, 2.2); }); F.put('well', 57, 0.42); F.cue('burn', 0.3); F.A.line(36, 9); F.at(1.6, () => F.A.pose('cower')); F.hurt(1.2, 3, 34); }],
  'qing+1': [0.4, 0.2, 3.4, (F) => { const c = F.put('cart', 46, 0.35); c.to = GATE - 2; c.v = 17; F.at(2.2, () => { c.show = 0; }); home(F, folk(F, 6, 42, 4), 17); [46, 55].forEach((x, i) => F.fire(x, i ? 0.12 : 0.7, 0.7, 1.8 + i * 0.2, 0, 2)); F.cue('burn', 1.8); F.hurt(1.6, 3.2, 34); }],
  'kong+0': [0, 0, 5.2, (F) => { empty(F, true); F.A.line(56, 11); F.look(72, 1.12); F.at(2.4, () => { F.A.lead(60, 0.5, 6); F.cue('gong'); }); F.at(3.5, () => { F.A.line(6, 17); }); }],
  'kong+1': [0, 0, 4.6, (F) => { empty(F, false); F.aim.fog = 0.3; F.A.line(56, 12); F.look(70, 1.08); F.at(2.1, () => { F.A.lead(60, 0.5, 6); F.cue('gong'); }); F.at(3, () => { F.A.line(6, 17); }); }],
  'kong-0': [0.3, 2, 4, (F) => { empty(F, true); F.A.line(54, 14); F.at(1.4, () => { if (F.A.gen) F.A.gen.pose = 'taunt'; F.cue('roar'); F.cue('drums'); for (const m of F.folk) F.send(m, GATE, 0.1, 20, 0, () => { m.show = 0; }); }); F.at(1.9, () => { for (const m of F.D.men) if (m.dead < 0 && m.up > 0.5) m.show = 1; F.A.squad(9, 'inf').forEach((m, i) => F.send(m, GATE + (i % 3) - 1, 0.1, 26, 0, () => { m.x = GATE - 6; m.z = 0.3; })); F.D.pose('cower'); F.clash = { x: GATE - 2, until: F.t + 1.6 }; }); F.hurt(2.2, 3.8, 84); }],
  'kong-1': [0.3, 2, 4, (F) => { empty(F, true); F.A.line(60, 20); F.cue('roar'); F.at(1.2, () => { for (const m of F.D.men) if (m.dead < 0 && m.up > 0.5) m.show = 1; F.D.pose('cower'); if (F.D.lord) { F.D.lord.pose = 'idle'; F.send(F.D.lord, 106, 0.02, 16); } F.clear('qin'); F.A.line(74, 20); F.clash = { x: 80, until: F.t + 2 }; }); F.hurt(1.6, 3.6, 84); }],
  // 单挑、交代
  duelA: [0, 0, 4.4, duel(0)], duelD: [0, 0, 4.4, duel(1)],
  wary: [0, 0, 2.8, (F) => { F.A.rout(13); for (const m of F.D.men) if (m.dead < 0 && m.up > 0.5) { m.show = 1; m.pose = 'cheer'; } F.D.flag.show = 1; F.D.flag.down = 0; F.look(80, 1.16); F.cue('qin'); }],
  press: [1, 1, 3.2, (F) => { F.cue('drums'); F.A.line(50, 16); fight(F, 60, 1.4, 0.6); F.hurt(1.2, 3); }],
  stall: [0.8, 0.5, 3, (F) => { const L = F.A.live('field'); F.A.line(54, 16); F.at(0.2, () => L.slice(Math.ceil(L.length / 2)).forEach((m) => F.send(m, m.x - 12, m.z, 6))); F.volley(F.D.live().slice(0, 9), 52, 0.5, { wait: 0.7 }); F.at(1.6, () => F.A.line(44, 9)); F.hurt(1.2, 2.8, 54); }],
  mix: [1, 1, 3, (F) => { fight(F, 56, 1.8); F.hurt(1, 2.8); }],
  // 收场
  take: [0.5, 1, 3.8, (F) => {
    const { A, D } = F; F.aim.dusk = 0.5; F.gateTo = 1; F.cue('gate'); F.cue('roar', 0.4); F.look(78, 1.14); A.line(72, 22); D.pose('cower'); D.live('field').forEach((m) => F.send(m, 112, m.z, 18, 0, () => { m.show = 0; }));
    F.at(0.9, () => A.live('field').slice(0, 14).forEach((m, i) => F.at(i * 0.09, () => F.send(m, GATE + (i % 3) - 1, 0.1, 22, 0, () => { m.show = 0; if (i < 6) F.at(0.3, () => { m.up = 1; m.z = 0.02; m.x = 71 + i * 4.6; m.a = 0; m.show = 1; m.pose = 'cheer'; }); }))));
    F.at(1.7, () => { D.live('wall').forEach((m) => { m.show = 0; }); D.flag.show = 0; if (D.lord) D.lord.show = 0; }); F.at(2.2, () => { A.flag.x = GATE - 8; A.flagTo(GATE - 8, 0, 90, 1); F.cue('horn'); }); F.hurt(0.4, 1.6, 82);
  }],
  free: [1.2, 0.4, 3.4, (F) => { F.D.sally(44, 24); F.at(0.5, () => { [4, 14, 9].forEach((x, i) => F.fire(x, i % 2 ? 0.1 : 0.98, 1.7, i * 0.2)); F.cue('burn'); F.cue('roar'); F.A.rout(22); drop(F, 36, 8, 4); }); F.at(2.2, () => { F.D.pose('cheer'); F.cue('horn'); }); F.hurt(0.4, 1.8, 34); }],
  draw: [0.6, 0.6, 3, (F) => { fight(F, 54, 0.9); F.at(1.9, () => { F.A.line(32, 11); if (F.D.live('field').length) F.D.line(68, 11); F.cue('gong'); }); F.hurt(0.8, 1.9); }],
  ring: [0.6, 1.2, 3.4, (F) => { F.gateTo = 1; F.D.mount(false); F.D.enter(F.D.live('field'), 22); F.A.line(64, 19); F.cue('roar'); F.at(1.5, () => { F.gateTo = 0; F.cue('gate'); F.every(0.15, 3, (i) => F.put('stakes', 58, i * 0.45)); F.D.pose('cower', F.D.live('wall')); }); F.at(2.2, () => F.A.pose('cheer')); F.hurt(0.3, 1.7, 72); }],
  gain: [0.6, 1, 3.4, (F) => { F.gateTo = 1; F.D.mount(false); F.D.enter(F.D.live('field'), 18); F.at(0.4, () => F.A.line(50, 12)); F.at(1.5, () => { F.gateTo = 0; F.cue('gate'); F.put('tent', 24, 0.02, 0.95); F.put('tent', 33, 0, 0.85, { wait: 0.15 }); F.every(0.15, 3, (i) => F.put('stakes', 56, i * 0.45)); }); F.at(2.3, () => F.A.pose('cheer')); F.hurt(0.4, 2, 62); }],
  fail: [1, 0.4, 3.2, (F) => { F.volley(F.D.live().slice(0, 9), 46, 0.5, { wait: 0.1 }); F.at(0.6, () => { F.A.line(14, 13); F.cue('gong'); }); F.at(1.6, () => { F.D.pose('cheer'); F.cue('roar'); }); F.hurt(0.6, 1.8, 44); }],
  rout: [1.8, 0.4, 3.6, (F) => { F.volley(F.D.live().slice(0, 10), 42, 0.5, { wait: 0.1 }); F.at(0.5, () => { F.A.rout(21); drop(F, 44, 12, 7); F.cue('gong'); }); F.at(1.4, () => { F.D.pose('cheer'); F.cue('roar'); }); F.hurt(0.4, 1.8, 40); }],
  sum: [0, 0, 1.8, () => {}],
};
function seen(F: Field, H: Host) {
  const m = H.squad(1, 'cav')[0], g = H.chief; F.cry('识破', H.side); F.cue('gong');
  if (m && m.up < 0.5 && m.show > 0) { const x = m.x, z = m.z; F.send(m, H.side ? 48 : 54, 0.95, 34, 0, () => F.send(m, x, z, 34)); F.cue('hooves'); }
  if (g) F.at(1, () => { g.pose = 'taunt'; });
}

// —— 排演 ——
/** down 这一段倒下几个；bar 优劣条走到哪里；lost 到这一段为止两边折了几成 */
export interface Beat { act: string; sec: number; down: [number, number]; bar: number; lost: [number, number]; cry?: { text: string; side: 0 | 1 } }
/** 第一句是哪种天，整场都是这种天 */
export const weather = (act: string): Partial<Field['now']> => ({ spring1: { rain: 0.35, river: 0.5 }, summer1: { rain: 0.9, fog: 0.2 }, summer0: { dusk: 0.6 }, damp0: { rain: 0.6, fog: 0.3 }, damp1: { fog: 0.45 }, snow0: { fog: 0.15, snow: 0.25 }, snow1: { snow: 0.8 } } as Record<string, Partial<Field['now']>>)[act] ?? {};
/** 旧档没记每句话演哪一段：头尾照规矩，中间都算混战 */
const guess = (b: BattleReport, T: BattleTac) => T.story.map((_, i, L) => (i === 0 ? 'autumn1' : i === 1 ? (b.garrison ? 'few' : 'host') : i === L.length - 1 ? 'sum' : i === L.length - 2 ? (b.captured ? 'take' : b.d > 0.06 ? 'gain' : b.d > -0.06 ? 'draw' : b.d > -0.3 ? 'fail' : 'rout') : 'mix'));
/** 把一场仗的战况排成一段段戏：每段演几秒、倒下几个、优劣条走到哪里 */
export function script(b: BattleReport, down: [number, number]): Beat[] {
  const T = b.tac!, acts = T.acts?.length === T.story.length && T.acts.every((a) => ACTS[a]) ? T.acts : guess(b, T), sum = [0, 1].map((s) => acts.reduce((n, a) => n + (ACTS[a][s] as number), 0) || 1), run = [0, 0], put = [0, 0], end = Math.round((1 + b.d) * 50);
  return acts.map((act, i) => {
    const A = ACTS[act], id = act.split(/[+-]/)[0], d = [0, 1].map((s) => { run[s] += A[s] as number; const n = Math.round((run[s] / sum[s]) * down[s]) - put[s]; put[s] += n; return n; }) as [number, number], t = TAC[id as keyof typeof TAC], p = (run[0] + run[1]) / (sum[0] + sum[1]);
    return { act, sec: Math.max(A[2], 1.2 + T.story[i].length * 0.045), down: d, bar: Math.round(50 + (end - 50) * p), lost: [run[0] / sum[0], run[1] / sum[1]], cry: t && /[+-]/.test(act) ? { text: t.name, side: t.role === 'att' ? 0 : 1 } : act === 'ford' ? { text: TAC.fu.name, side: 1 } : undefined };
  });
}
