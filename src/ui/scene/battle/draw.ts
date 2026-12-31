// 战斗画面怎么画：沙盘上的人、箭、烟、火、水、夜色，一帧一帧画到画布上。小人是木偶式的动：迈腿、颠马、前冲、后仰。
import { canvas } from '../paint';
import { SPR } from '../tiles.gen';
import { PARTHIAN } from './cast';
import { type Pic, backdrop, city, type Ctx, flame, gate, type Geo, geo, type Place, prop } from './craft';
import { type Field, type Host, type Man, type Prop, type Puff, type Shot, WALL } from './field';
import { MEN } from './men.gen';

export interface Side { color: string; name: string }
export interface Stage { G: Geo; P: Place; ground: HTMLCanvasElement; back: HTMLCanvasElement; front: HTMLCanvasElement; men: Pic; life?: Pic; soft: Record<'dust' | 'smoke' | 'mist' | 'glow' | 'lit', HTMLCanvasElement>; night: [HTMLCanvasElement, Ctx]; font: string }
const INK = '#2E2419', PAPER = '#F6EFDF';

/** 软边的一团：烟、尘、雾、火光都用它 */
function blob(c: string, a: number) {
  const [q, g] = canvas(64, 64), z = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  z.addColorStop(0, `rgba(${c},${a})`); z.addColorStop(0.5, `rgba(${c},${a * 0.55})`); z.addColorStop(1, `rgba(${c},0)`); g.fillStyle = z; g.fillRect(0, 0, 64, 64);
  return q;
}
export function build(w: number, h: number, P: Place, art: { men: Pic; life?: Pic; far?: Pic }, font: string): Stage {
  const G = geo(w, h, P.walls), { back, front } = city(G, P);
  return { G, P, ground: backdrop(G, P, art.far), back, front, men: art.men, life: art.life, font, night: canvas(w / 4, h / 4), soft: { dust: blob(P.snow ? '236,236,232' : '196,170,122', 0.55), smoke: blob('62,54,46', 0.5), mist: blob('240,236,224', 0.6), glow: blob('255,170,80', 0.9), lit: blob('255,228,184', 1) } };
}

export function draw(g: Ctx, S: Stage, F: Field, sides: [Side, Side]) {
  const { G } = S, { w, h, H } = G, u = h / 240, t = F.t, X = G.x, rise = (up: number) => up * (G.base - G.top);
  /** 站在 z 处、离地 up 的脚下在画面哪里。上了城墙就站在墙头 */
  const foot = (z: number, up: number) => { const y = G.y(z); return up <= 0 ? y : y + (G.top + 5 * u - y) * Math.min(1, up) - Math.max(0, up - 1) * (G.base - G.top); };
  g.save(); g.clearRect(0, 0, w, h);
  // 镜头：推近城头时靠上取景，推近野地时靠下
  const k = F.cam.k, cx = Math.max(w / 2 / k, Math.min(w - w / 2 / k, X(F.cam.x))), q0 = Math.max(0, Math.min(1, (F.cam.x - 58) / 16)), cy = h / 2 / k + (h - h / k) * (1 - q0 * q0 * (3 - 2 * q0)), j = F.shake * F.shake * 3.2 * u;
  g.translate(w / 2 + Math.sin(t * 61) * j, h / 2 + Math.cos(t * 47) * j * 0.7); g.scale(k, k); g.translate(-cx, -cy);
  g.drawImage(S.ground, 0, 0);
  if (F.now.river > 0.02) river(g, S, F.now.river, t);

  // —— 城 —— 塌了一角时，角楼也没了
  if (F.broke > 0.02) { g.save(); g.beginPath(); g.rect(X(WALL + 4.4), 0, w, h); g.clip(); g.drawImage(S.back, 0, 0); g.restore(); } else g.drawImage(S.back, 0, 0);
  const up = [...F.D.men, ...F.A.men, ...F.folk].filter((m) => m.up > 0.94 && m.a > 0.02), hi = F.props.filter((p) => p.up > 0.9 && p.a > 0.01);
  if (F.D.lord && F.D.lord.a > 0.02) up.push(F.D.lord);
  for (const s of [F.D, F.A]) if (s.flag.up > 0.5) banner(g, S, s, sides[s.side], foot(0, 1) + 2 * u, t);
  up.sort((a, b) => a.x - b.x).forEach((m) => body(g, S, m, X(m.x), foot(0, 1) + 3.5 * u, H * 0.82, t, sides));
  for (const p of hi) if (p.k !== 'fire') thing(g, S, p, X(p.x), foot(0, 1) + 4 * u, H * 0.8 * p.s, t);
  gate(g, G, F.gate);
  wall(g, S, F.broke);
  for (const p of hi) if (p.k === 'fire') blaze(g, p, X(p.x), G.top + 2 * u - (p.up - 1) * (G.base - G.top), H * 0.42 * p.s, t);

  // —— 地上的痕迹 ——
  for (const m of F.marks) {
    if (m.t < 0) continue;
    const x = X(m.x), y = G.y(m.z), s = G.size(m.z);
    if (m.k === 'arrow') { g.strokeStyle = INK; g.globalAlpha = 0.75; g.lineWidth = s * 0.018; g.beginPath(); g.moveTo(x, y); g.lineTo(x - m.r * s * 0.2, y - s * 0.17); g.stroke(); g.globalAlpha = 1; }
    else { const a = Math.min(1, m.t * 3) * 0.34; g.globalAlpha = a; g.fillStyle = '#3A2A1E'; for (let i = 0; i < 5; i++) { const q = i * 2.4 + m.x; g.beginPath(); g.ellipse(x + Math.cos(q) * s * 0.13 * i * 0.6 * m.r, y + Math.sin(q) * s * 0.035 * i * 0.6, s * (0.17 - i * 0.026) * m.r, s * (0.05 - i * 0.007) * m.r, 0, 0, 7); g.fill(); } g.globalAlpha = 1; }
  }

  // —— 人和东西，远的先画 ——
  type Item = { y: number; f: () => void };
  const L: Item[] = [];
  const all = [...F.A.men, ...F.D.men, ...F.folk]; for (const H0 of [F.A, F.D]) if (H0.gen) all.push(H0.gen);
  for (const m of all) if (m.a > 0.02 && m.up <= 0.94 && m.x > -14 && m.x < 114) { const y = foot(m.z, m.up); L.push({ y: G.y(m.z), f: () => body(g, S, m, X(m.x), y, G.size(m.z), t, sides) }); }
  for (const p of F.props) if (p.k === 'trench' && p.a > 0.01) trench(g, S, p);
  for (const p of F.props) if (p.up <= 0.9 && p.a > 0.01 && p.k !== 'trench') { const y = foot(p.z, p.up), s = G.size(p.z); L.push({ y: G.y(p.z) + (p.k === 'flagdown' ? -h : p.k === 'fire' ? 1 : 0), f: () => (p.k === 'fire' ? blaze(g, p, X(p.x), y, s * 0.62 * p.s, t) : thing(g, S, p, X(p.x), y, s * p.s, t)) }); }
  for (const s of [F.A, F.D]) if (s.flag.up <= 0.5) L.push({ y: G.y(s.flag.z), f: () => banner(g, S, s, sides[s.side], G.y(s.flag.z), t) });
  L.sort((a, b) => a.y - b.y).forEach((q) => q.f());

  if (F.now.water > 0.02) flood(g, S, F.now.water, t);
  for (const s of F.shots) arrow(g, s, X, foot, u);
  for (const p of F.puffs) cloud(g, S, p, X(p.x), foot(p.z, 0) - rise(p.up), u);
  weather(g, S, F, t);
  g.restore();
}

/** 一个小人 */
function body(g: Ctx, S: Stage, m: Man, x: number, y: number, size: number, t: number, sides: [Side, Side]) {
  const f = MEN[m.art] ?? MEN.han_inf, [sx, sy, sw, sh, cx, tall, , hip, mid] = f, s = size / tall, horse = m.kind === 'cav' || m.kind === 'gen' && sh > tall * 1.2, go = Math.min(1, m.gait / 9), ph = m.ph;
  let dx = 0, dy = 0, rot = 0, qx = 1, qy = 1, face: number = m.face, alpha = m.a;
  const beat = t * (horse ? 9.5 : 10.5) * (0.75 + Math.min(1, m.gait / 24) * 0.55) + ph;
  if (go > 0.05) { if (horse) { dy = -Math.abs(Math.sin(beat)) * size * 0.075 * go; rot = Math.sin(beat - 0.6) * 0.075 * go; } else { dy = -Math.abs(Math.sin(beat)) * size * 0.045 * go; rot = 0.05 * go * Math.min(1.6, m.gait / 14); } }
  else { qy = 1 + Math.sin(t * 2.1 + ph) * 0.008; if (horse) rot = Math.sin(t * 1.3 + ph) * 0.012; }
  if (m.dead < 0) switch (m.pose) {
    case 'fight': { const q = Math.max(0, Math.sin(t * 6.2 + ph * 3)); dx += q * size * (horse ? 0.13 : 0.11); rot += q * 0.13 - 0.03; dy -= q * size * 0.03; break; }
    case 'aim': { const r = Math.max(0, 1 - m.shot * 4); dx -= r * size * 0.05; rot -= r * 0.05; if (PARTHIAN.has(m.art)) face = -face; break; }
    case 'cheer': dy -= Math.abs(Math.sin(t * 7 + ph)) * size * 0.11; rot += Math.sin(t * 7 + ph) * 0.04; break;
    case 'taunt': dy -= Math.abs(Math.sin(t * 4.6 + ph)) * size * 0.045; rot += Math.sin(t * 4.6 + ph) * 0.05; break;
    case 'cower': qy *= 0.9; qx *= 1.03; rot -= 0.09 + Math.sin(t * 13 + ph) * 0.012; break;
    case 'sit': qy *= 0.8; break;
  } else if (horse) { const q = Math.min(1, m.dead / 0.7), e = q * q; rot = -e * 0.5; dy += e * size * 0.3; alpha *= 1 - q; if (alpha <= 0.01) return; } // 人马俱倒，不画躺着的马
  else { const q = Math.min(1, m.dead / 0.42), e = q * q; rot = -e * 1.42; dy += e * size * 0.05; dx -= e * size * 0.12; alpha *= Math.max(0, Math.min(1, 1 - (m.dead - 1.5) / 0.9)); if (alpha <= 0) return; }
  // 影子带一点旗色，远看也分得出是哪边
  if (m.up <= 0.01) { const r = (sw / tall) * size * 0.42; g.globalAlpha = alpha * 0.3; g.fillStyle = '#2A2018'; g.beginPath(); g.ellipse(x + dx * 0.5, y, r * 1.05, r * 0.24 + size * 0.02, 0, 0, 7); g.fill(); }
  g.save(); g.translate(x + dx * face, y + dy); g.scale(face, 1); g.rotate(rot); g.scale(s * qx, s * qy); g.globalAlpha = alpha;
  if (m.kind !== 'folk' && m.dead < 0 && Math.floor(ph * 7) % 3 === 0 && m.kind !== 'gen') pennant(g, sides[m.side].color, tall, horse, t, ph);
  if (hip && mid && go > 0.12 && m.dead < 0) { // 上身一块，两条腿各一块，轮着抬
    const cutY = sh * hip, cutX = sw * mid, lift = tall * 0.055 * go, a = Math.sin(beat), swing = tall * 0.045 * go * Math.cos(beat);
    g.drawImage(S.men, sx, sy + cutY, cutX, sh - cutY, -cx + swing, -sh + cutY - Math.max(0, a) * lift, cutX, sh - cutY);
    g.drawImage(S.men, sx + cutX, sy + cutY, sw - cutX, sh - cutY, -cx + cutX - swing, -sh + cutY - Math.max(0, -a) * lift, sw - cutX, sh - cutY);
    g.drawImage(S.men, sx, sy, sw, cutY + 1.5, -cx, -sh, sw, cutY + 1.5);
  } else g.drawImage(S.men, sx, sy, sw, sh, -cx, -sh, sw, sh);
  g.restore(); g.globalAlpha = 1;
}
/** 背上的小旗：旗色分敌我 */
function pennant(g: Ctx, color: string, tall: number, horse: boolean, t: number, ph: number) {
  const x = -tall * 0.08, y0 = -tall * (horse ? 1.02 : 0.55), y1 = -tall * (horse ? 1.75 : 1.42), q = (i: number) => Math.sin(t * 8 + ph + i * 1.7) * tall * 0.02;
  g.strokeStyle = INK; g.lineWidth = tall * 0.022; g.beginPath(); g.moveTo(x, y0); g.lineTo(x, y1); g.stroke();
  g.beginPath(); g.moveTo(x, y1); g.quadraticCurveTo(x - tall * 0.17, y1 + q(1), x - tall * 0.36, y1 + tall * 0.1 + q(2)); g.quadraticCurveTo(x - tall * 0.16, y1 + tall * 0.17 + q(1), x, y1 + tall * 0.21); g.closePath(); g.fillStyle = color; g.fill(); g.lineWidth = tall * 0.014; g.stroke();
}
/** 帅旗：旗色作底，正中写姓 */
function banner(g: Ctx, S: Stage, H: Host, side: Side, y: number, t: number) {
  const f = H.flag; if (f.a < 0.02 || f.x < -12 || f.x > 112) return;
  const s = S.G.size(f.z) * (f.up > 0.5 ? 0.86 : 1), x = S.G.x(f.x), hi = s * 1.86, bw = s * 0.62, bh = s * 0.82, n = 9, d = H.dir * -1;
  g.save(); g.translate(x, y); g.rotate(d * f.down * 1.35); g.globalAlpha = f.a;
  g.strokeStyle = '#4A3520'; g.lineWidth = s * 0.045; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -hi); g.stroke();
  g.fillStyle = '#B98A3A'; g.beginPath(); g.moveTo(-s * 0.05, -hi); g.lineTo(0, -hi - s * 0.17); g.lineTo(s * 0.05, -hi); g.fill();
  const wave = (i: number) => Math.sin(t * 5.2 - i * 0.62 + H.side * 2) * s * 0.034 * (i / n), px = (i: number) => d * (i / n) * bw, top = -hi + s * 0.07;
  g.beginPath(); for (let i = 0; i <= n; i++) g.lineTo(px(i), top + wave(i)); for (let i = n; i >= 0; i--) g.lineTo(px(i), top + bh + wave(i) + (i === n ? 0 : 0)); g.closePath(); g.fillStyle = side.color; g.fill(); g.strokeStyle = INK; g.lineWidth = s * 0.02; g.stroke();
  g.strokeStyle = PAPER; g.globalAlpha = f.a * 0.75; g.lineWidth = s * 0.018; g.beginPath(); const e = s * 0.05; for (let i = 1; i < n; i++) g.lineTo(px(i), top + e + wave(i)); for (let i = n - 1; i >= 1; i--) g.lineTo(px(i), top + bh - e + wave(i)); g.closePath(); g.stroke(); g.globalAlpha = f.a;
  const m = Math.floor(n / 2) + 0.5; g.translate(px(m), top + bh / 2 + wave(m)); g.fillStyle = PAPER; g.font = `${s * 0.5}px ${S.font}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(side.name, 0, s * 0.03);
  g.restore();
}
function thing(g: Ctx, S: Stage, p: Prop, x: number, y: number, s: number, t: number) {
  g.save(); g.translate(x, y); g.globalAlpha = p.a;
  const run = p.to !== undefined, face = run && p.to! < p.x ? -1 : 1;
  if (p.k === 'cart') { // 牛车
    const [sx, sy, sw, sh, cx, tall] = MEN.oxcart, q = (s / tall) * 0.92;
    g.scale(face * q, q); if (run) g.translate(0, -Math.abs(Math.sin(t * 9)) * tall * 0.02);
    g.drawImage(S.men, sx, sy, sw, sh, -cx, -sh, sw, sh);
  } else if (p.k === 'boat') { // 渡船
    g.translate(0, Math.sin(t * 2.6 + p.ph) * s * 0.03); g.rotate(Math.sin(t * 1.9 + p.ph) * 0.02); g.scale(-face, 1); plant(g, S, 'boat2', s * 1.75);
  } else if (p.k === 'bush' || p.k === 'tree') {
    g.rotate(Math.sin(t * 1.3 + p.ph) * 0.012); if (p.ph % 2 > 1) g.scale(-1, 1);
    plant(g, S, grove(S.P, p.ph), s * (p.k === 'tree' ? 1.75 : 0.95));
  } else {
    if (p.k !== 'rope') { g.fillStyle = 'rgba(42,32,24,.24)'; g.beginPath(); g.ellipse(0, 0, s * (p.k === 'tent' ? 1.2 : 0.4), s * 0.07, 0, 0, 7); g.fill(); }
    if (p.a < 1 && ['ladder', 'tent', 'stakes'].includes(p.k)) g.scale(1, Math.max(0.05, p.a)); // 立起来
    prop(g, p.k, s, p.ph, t);
  }
  g.restore(); g.globalAlpha = 1;
}
/** 横在野地里的一道壕沟：从远处往近处挖过来，两边堆着土 */
function trench(g: Ctx, S: Stage, p: Prop) {
  const { G } = S, u = G.h / 240, n = 12, end = n * p.a, L: [number, number, number][] = [], j = (i: number, k: number) => Math.sin(i * 2.7 + k * 1.9 + p.ph) * 1.4 * u;
  for (let i = 0; i <= n; i++) if (i <= end) { const z = -0.02 + (i / n) * 1.1; L.push([G.x(p.x + 2.2 - z * 4), G.y(z), G.size(z) * 0.2]); }
  if (L.length < 2) return;
  const band = (a: number, b: number, c: string, ink = 0) => { g.beginPath(); L.forEach(([x, y, r], i) => g.lineTo(x + r * a + j(i, a), y)); for (let i = L.length - 1; i >= 0; i--) { const [x, y, r] = L[i]; g.lineTo(x + r * b + j(i, b), y); } g.closePath(); g.fillStyle = c; g.fill(); if (ink) { g.strokeStyle = INK; g.lineWidth = ink * u; g.stroke(); } };
  band(-2.6, 2.4, S.P.snow ? '#C9BFA9' : '#B08E58'); band(-1.15, 1.05, '#5C4426', 1.1); band(-1.15, -0.2, '#3C2B18');
  g.strokeStyle = INK; g.globalAlpha = 0.5; g.lineWidth = 0.7 * u; g.beginPath(); L.forEach(([x, y, r], i) => { g.moveTo(x - r * 2.5 + j(i, 3), y); g.lineTo(x - r * 1.5, y - r * 0.35); g.moveTo(x + r * 1.4, y - r * 0.2); g.lineTo(x + r * 2.3 + j(i, 4), y); }); g.stroke(); g.globalAlpha = 1;
}
/** 树和船借用城池画面的小图，按画多高来算 */
function plant(g: Ctx, S: Stage, id: string, tall: number) { const [x, y, w, h] = SPR[id], k = tall / h; if (S.life) g.drawImage(S.life, x, y, w, h, (-w * k) / 2, -h * k * 0.94, w * k, h * k); }
/** 这个地方、这个季节长什么树 */
const grove = (P: Place, ph: number) => { const L = P.snow || P.season === 3 ? ['tree2', 'tree7'] : P.terrain === 'desert' ? ['tree1', 'tree3'] : P.season === 2 ? ['tree6', 'tree2', 'tree8', 'tree5'] : P.south ? ['tree4', 'tree1', 'tree4', 'tree3'] : ['tree1', 'tree0', 'tree3', 'tree2']; return L[Math.floor(ph * 3) % L.length]; };
function blaze(g: Ctx, p: Prop, x: number, y: number, s: number, t: number) { g.save(); g.globalAlpha = Math.min(1, p.a * 1.2); g.translate(x, y); const q = 0.35 + 0.65 * p.a; g.scale(q, q); flame(g, s, t, p.ph); g.restore(); g.globalAlpha = 1; }

/** 墙面；broke 是西北角塌掉几分 */
function wall(g: Ctx, S: Stage, broke: number) {
  const { G } = S; if (broke < 0.02) { g.drawImage(S.front, 0, 0); return; }
  const x0 = G.x(WALL - 4), x1 = G.x(WALL + 5.5), H = G.base - G.top, y = (q: number) => G.top - H * 0.1 + H * 0.92 * broke * q, u = G.h / 240;
  const edge: [number, number][] = [[x0, y(1)], [G.x(WALL + 1), y(1.02)], [G.x(WALL + 2.4), y(0.86)], [G.x(WALL + 3.6), y(0.7)], [G.x(WALL + 4.2), y(0.42)], [x1, y(0)]];
  g.save(); g.beginPath(); for (const [a, b] of edge) g.lineTo(a, b); g.lineTo(G.w + 9, y(0)); g.lineTo(G.w + 9, 0); g.lineTo(G.w * 2, 0); g.lineTo(G.w * 2, G.h); g.lineTo(x0, G.h); g.closePath(); g.clip(); g.drawImage(S.front, 0, 0); g.restore();
  g.strokeStyle = INK; g.lineWidth = 1.3 * u; g.beginPath(); for (const [a, b] of edge) g.lineTo(a, b); g.stroke();
  for (let i = 0; i < 16; i++) { const a = G.x(WALL - 3 + ((i * 37) % 80) / 10), b = G.base + ((i * 13) % 9) * u, r = (3 + ((i * 7) % 5)) * u * broke; g.fillStyle = i % 2 ? '#A98A5C' : '#C4A671'; g.beginPath(); g.moveTo(a - r, b); g.lineTo(a - r * 0.5, b - r); g.lineTo(a + r * 0.6, b - r * 0.9); g.lineTo(a + r, b); g.closePath(); g.fill(); g.lineWidth = 0.8 * u; g.stroke(); }
}
function arrow(g: Ctx, s: Shot, X: (x: number) => number, foot: (z: number, up: number) => number, u: number) {
  const at = (q: number): [number, number] => { const e = Math.min(1, q), z = s.z0 + (s.z1 - s.z0) * e; return [X(s.x0 + (s.x1 - s.x0) * e), foot(z, 0) + (foot(0, 1) - foot(0, 0)) * (s.u0 + (s.u1 - s.u0) * e + 4 * s.arc * e * (1 - e))]; }, q = s.t / s.T, [x, y] = at(q), [a, b] = at(q - 0.035), d = Math.hypot(x - a, y - b) || 1, L = 13 * u;
  if (s.k === 'rock') { g.fillStyle = '#6E675C'; g.strokeStyle = INK; g.lineWidth = u; g.beginPath(); g.ellipse(x, y, 4 * u, 3.3 * u, q * 6, 0, 7); g.fill(); g.stroke(); return; }
  g.strokeStyle = INK; g.lineWidth = 1.25 * u; g.beginPath(); g.moveTo(x, y); g.lineTo(x - ((x - a) / d) * L, y - ((y - b) / d) * L); g.stroke();
  if (s.k === 'fire') { g.fillStyle = '#E98A3A'; g.beginPath(); g.arc(x, y, 3.1 * u, 0, 7); g.fill(); g.fillStyle = '#F9E08C'; g.beginPath(); g.arc(x, y, 1.6 * u, 0, 7); g.fill(); g.strokeStyle = 'rgba(233,120,50,.5)'; g.lineWidth = 2.6 * u; g.beginPath(); g.moveTo(x, y); g.lineTo(x - ((x - a) / d) * L * 1.7, y - ((y - b) / d) * L * 1.7); g.stroke(); }
}
function cloud(g: Ctx, S: Stage, p: Puff, x: number, y: number, u: number) {
  const q = p.t / p.T, a = q < 0.2 ? q / 0.2 : 1 - (q - 0.2) / 0.8;
  if (p.k === 'spark') { g.strokeStyle = '#FFE9A8'; g.lineWidth = 1.5 * u; g.globalAlpha = 1 - q; for (let i = 0; i < 4; i++) { const b = i * 1.57 + p.x, r = (3 + 9 * q) * u * p.r; g.beginPath(); g.moveTo(x + Math.cos(b) * r * 0.35, y - 12 * u + Math.sin(b) * r * 0.35); g.lineTo(x + Math.cos(b) * r, y - 12 * u + Math.sin(b) * r); g.stroke(); } g.globalAlpha = 1; return; }
  if (p.k === 'ember') { g.fillStyle = q < 0.5 ? '#FFD27A' : '#D9562E'; g.globalAlpha = 1 - q; g.beginPath(); g.arc(x, y, 1.5 * u, 0, 7); g.fill(); g.globalAlpha = 1; return; }
  if (p.k === 'splash') { g.strokeStyle = 'rgba(244,248,246,.9)'; g.lineWidth = 1.6 * u; g.globalAlpha = 1 - q; for (let i = -2; i < 3; i++) { const r = 9 * u * p.r * (0.5 + q); g.beginPath(); g.moveTo(x + i * r * 0.2, y); g.quadraticCurveTo(x + i * r * 0.4, y - r * (1.1 - Math.abs(i) * 0.25), x + i * r * 0.62, y - r * (0.7 - q)); g.stroke(); } g.globalAlpha = 1; return; }
  const r = (p.k === 'smoke' ? 13 + 34 * q : p.k === 'mist' ? 22 + 20 * q : 9 + 18 * q) * u * p.r; g.globalAlpha = Math.max(0, a) * (p.k === 'smoke' ? 0.85 : 0.75); g.drawImage(S.soft[p.k as 'dust'], x - r, y - r, r * 2, r * 1.8); g.globalAlpha = 1;
}
const wavy = (g: Ctx, x0: number, x1: number, y: number, amp: number, len: number, off: number) => { g.beginPath(); for (let x = x0; x <= x1; x += len / 6) g.lineTo(x, y + Math.sin((x / len) * 6.28 + off) * amp); g.stroke(); };
/** 横在阵前的一条河 */
function river(g: Ctx, S: Stage, a: number, t: number) {
  const { G } = S, { h } = G, u = h / 240, wide = G.x(13) * a, xs = (z: number) => G.x(44) - z * G.x(7), y0 = h * 0.55; g.save(); g.beginPath();
  for (let i = 0; i <= 8; i++) { const z = i / 8; g.lineTo(xs(z) - wide * (0.35 + z * 0.35) + Math.sin(i * 1.9) * 5 * u, y0 + (h - y0) * z); } for (let i = 8; i >= 0; i--) { const z = i / 8; g.lineTo(xs(z) + wide * (0.35 + z * 0.35) + Math.sin(i * 1.6 + 1) * 5 * u, y0 + (h - y0) * z); }
  g.closePath(); g.fillStyle = S.P.snow ? '#9FB0B4' : '#7FA3A0'; g.globalAlpha = Math.min(1, a * 1.6); g.fill(); g.strokeStyle = '#5B4A2E'; g.lineWidth = 1.6 * u; g.stroke(); g.clip();
  g.strokeStyle = 'rgba(244,248,244,.75)'; g.lineWidth = 1.1 * u; for (let i = 0; i < 13; i++) { const y = y0 + ((h - y0) * (i + 0.5)) / 13; wavy(g, xs(i / 13) - wide * 0.7 + ((i * 53) % 40) * u, xs(i / 13) + wide * 0.4 - ((i * 31) % 40) * u, y, 1.4 * u, 26 * u, t * 2.4 + i); }
  g.restore();
}
/** 大水漫过来 */
function flood(g: Ctx, S: Stage, a: number, t: number) {
  const { G } = S, { w, h } = G, u = h / 240, y = h * 1.02 - (h * 1.02 - (G.base - (G.base - G.top) * 0.2)) * a; g.save();
  const c = g.createLinearGradient(0, y, 0, h); c.addColorStop(0, 'rgba(116,142,132,.8)'); c.addColorStop(1, 'rgba(84,112,110,.94)'); g.fillStyle = c; g.beginPath(); g.moveTo(-9, h + 9);
  for (let x = -9; x <= w + 12; x += 12 * u) g.lineTo(x, y + Math.sin(x / (31 * u) + t * 2.1) * 2.6 * u + Math.sin(x / (13 * u) - t * 3) * 1.1 * u); g.lineTo(w + 9, h + 9); g.closePath(); g.fill(); g.strokeStyle = 'rgba(250,250,244,.9)'; g.lineWidth = 1.7 * u; g.stroke(); g.clip();
  g.strokeStyle = 'rgba(238,244,238,.42)'; for (let i = 1; i < 9; i++) { g.lineWidth = (0.9 + i * 0.12) * u; const yy = y + (h - y) * (i / 9); for (let q = 0; q < 4; q++) { const x0 = ((q * 0.27 + ((i * 37) % 23) / 100 + t * 0.02) % 1.1) * w; wavy(g, x0, x0 + w * 0.15, yy, 1.8 * u, 34 * u, t * 2 + i); } }
  g.restore();
}
/** 雨雪雾、暮色、夜色。夜里火把和火堆周围透亮 */
function weather(g: Ctx, S: Stage, F: Field, t: number) {
  const { w, h } = S.G, u = h / 240, N = F.now, x0 = -w * 0.02;
  if (N.dusk > 0.02) { g.globalCompositeOperation = 'multiply'; const c = g.createLinearGradient(0, 0, 0, h); c.addColorStop(0, `rgba(226,142,86,${0.62 * N.dusk})`); c.addColorStop(0.6, `rgba(240,190,130,${0.5 * N.dusk})`); c.addColorStop(1, `rgba(196,150,120,${0.5 * N.dusk})`); g.fillStyle = c; g.fillRect(x0, 0, w * 1.04, h); g.globalCompositeOperation = 'source-over'; }
  if (N.fog > 0.02) { for (let i = 0; i < 7; i++) { const r = h * (0.7 + (i % 3) * 0.16); g.globalAlpha = Math.min(1, N.fog * 1.2) * 0.62; g.drawImage(S.soft.mist, ((i * 0.19 + t * 0.012 * (1 + (i % 2))) % 1.25) * w - r, h * (0.36 + (i % 4) * 0.13) - r * 0.32, r * 2.2, r * 0.8); } g.globalAlpha = 1; }
  if (N.rain > 0.02) { g.fillStyle = `rgba(70,84,92,${0.2 * N.rain})`; g.fillRect(x0, 0, w * 1.04, h); g.strokeStyle = 'rgba(236,242,242,.55)'; g.lineWidth = 0.9 * u; g.beginPath(); for (let i = 0; i < 130 * N.rain; i++) { const y = ((i * 0.6180 + t * (2.3 + (i % 5) * 0.12)) % 1.15) * h, x = ((i * 0.7548) % 1.12) * w - y * 0.16; g.moveTo(x, y); g.lineTo(x - 3 * u, y + 15 * u); } g.stroke(); }
  if (N.snow > 0.02) { g.fillStyle = 'rgba(255,255,255,.92)'; for (let i = 0; i < 150 * N.snow; i++) { const y = ((i * 0.6180 + t * (0.2 + (i % 5) * 0.035)) % 1.05) * h, x = (((i * 0.7548 + Math.sin(t * 0.8 + i) * 0.008) % 1.05) + 0) * w - y * 0.08, r = (0.8 + (i % 4) * 0.45) * u; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); } }
  if (N.night > 0.02) { // 夜色用正片叠底压成青蓝，火光处还原成暖色
    const [c, q] = S.night, W = c.width, H = c.height, k = W / w, mix = (a: number) => Math.round(255 - (255 - a) * N.night); q.globalCompositeOperation = 'source-over'; q.globalAlpha = 1; const sky = q.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, `rgb(${mix(52)},${mix(68)},${mix(116)})`); sky.addColorStop(1, `rgb(${mix(92)},${mix(108)},${mix(152)})`); q.fillStyle = sky; q.fillRect(0, 0, W, H); q.globalCompositeOperation = 'lighten'; // 几处火光叠在一起也不会过亮
    const lights: [number, number, number, number][] = []; for (const p of F.props) if ((p.k === 'fire' || p.k === 'lamp') && p.a > 0.05) lights.push([S.G.x(p.x), (p.up > 0.9 ? S.G.top - h * 0.03 : S.G.y(p.z)) - h * 0.05, h * (p.k === 'fire' ? 0.42 : 0.34) * Math.min(1.5, Math.sqrt(p.s)) * (0.94 + 0.06 * Math.sin(t * 9 + p.ph)), p.a]);
    for (const s of F.shots) if (s.k === 'fire') { const e = s.t / s.T; lights.push([S.G.x(s.x0 + (s.x1 - s.x0) * e), S.G.y(s.z0 + (s.z1 - s.z0) * e) - (S.G.base - S.G.top) * (s.u0 + (s.u1 - s.u0) * e + 4 * s.arc * e * (1 - e)), h * 0.13, 1]); }
    for (const [x, y, r, a] of lights) { q.globalAlpha = Math.min(1, a); q.drawImage(S.soft.lit, (x - r) * k, (y - r) * k, r * 2 * k, r * 2 * k); } q.globalAlpha = 1;
    g.globalCompositeOperation = 'multiply'; g.drawImage(c, 0, 0, w, h); g.globalCompositeOperation = 'screen'; const dim = Math.min(1, 3 / Math.max(1, lights.length)); for (const [x, y, r, a] of lights) { g.globalAlpha = a * 0.3 * N.night * dim; g.drawImage(S.soft.glow, x - r * 0.7, y - r * 0.7, r * 1.4, r * 1.4); } g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }
}
/** 城门正上方在画面上的位置，给盖在画布上的大字用 */
