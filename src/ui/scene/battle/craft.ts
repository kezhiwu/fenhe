// 战斗画面里用笔画出来的东西：天地、城墙和城楼、营帐、器械、火。都带一点手抖，和木刻图放在一起不突兀。
import type { Terrain } from '../../../engine/core/types';
import { canvas } from '../paint';
import { seeded, type Style } from '../layout';
import { GATE, WALL } from './field';

export type Ctx = CanvasRenderingContext2D;
type Pt = [number, number];
const INK = '#2E2419';

/** 画面的尺寸：一律用画布真正的像素。人多高、地面和城墙各在哪里 */
export interface Geo { w: number; h: number; H: number; top: number; base: number; x: (x: number) => number; y: (z: number) => number; size: (z: number) => number }
export function geo(w: number, h: number, walls: number): Geo {
  const base = h * 0.605, top = h * [0.4, 0.33, 0.295, 0.275][Math.min(3, walls)];
  return { w, h, H: h * 0.225, top, base, x: (x) => (x / 100) * w, y: (z) => h * (0.575 + 0.385 * z), size: (z) => h * 0.225 * (0.84 + 0.2 * z) };
}

// —— 笔 ——
/** 一支带抖动的笔 */
function pen(g: Ctx, rnd: () => number, w: number) {
  const j = () => (rnd() - 0.5) * w * 0.9;
  const path = (p: Pt[], close = false) => { g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x + j(), y + j()) : g.moveTo(x + j(), y + j()))); if (close) g.closePath(); };
  return {
    line(p: Pt[], k = 1, a = 1, c = INK) { path(p); g.globalAlpha = a; g.strokeStyle = c; g.lineWidth = w * k; g.lineCap = g.lineJoin = 'round'; g.stroke(); g.globalAlpha = 1; },
    fill(p: Pt[], c: string | CanvasGradient, k = 1, ink = INK) { path(p, true); g.fillStyle = c; g.fill(); if (k) { g.strokeStyle = ink; g.lineWidth = w * k; g.lineJoin = 'round'; g.stroke(); } },
  };
}
const down = (g: Ctx, y0: number, y1: number, a: string, b: string) => { const q = g.createLinearGradient(0, y0, 0, y1); q.addColorStop(0, a); q.addColorStop(1, b); return q; };

// —— 天地 ——
const SOIL: Record<Terrain, [string, string]> = {
  plain: ['#D3C592', '#B5A46C'], river: ['#CFC590', '#A9A06A'], hills: ['#D2BC8E', '#AE925F'], mountain: ['#C5BB9C', '#998D70'], forest: ['#BDBD8C', '#8F9862'], marsh: ['#BCC49E', '#8E9F7E'], coast: ['#DDD0A8', '#C2B282'], steppe: ['#D3CB8E', '#ADA561'], desert: ['#E6D2A2', '#CBAE74'],
};
/** 载好的图：多半已解成点阵 */
export type Pic = HTMLImageElement | ImageBitmap;
export interface Place { art?: string; terrain: Terrain; season: number; snow: boolean; south: boolean; style: Style; walls: number; seed: string }
/** 远景用州郡风物图的上半截，近处的空地现画，中间用一层雾接起来 */
export function backdrop(G: Geo, P: Place, pic?: Pic): HTMLCanvasElement {
  const { w, h } = G, [c, g] = canvas(w, h), rnd = seeded(P.seed + 'ground'), u = h / 240, pn = pen(g, rnd, 1.1 * u);
  g.fillStyle = '#EFE5CD'; g.fillRect(0, 0, w, h);
  if (pic) { const k = Math.max(w / pic.width, (h * 0.78) / (pic.height * 0.56)), sw = w / k, sh = Math.min(pic.height * 0.56, (h * 0.78) / k); g.drawImage(pic, (pic.width - sw) / 2, pic.height * 0.1, sw, sh, 0, 0, w, sh * k); }
  if (P.snow) { g.globalCompositeOperation = 'soft-light'; g.fillStyle = '#E8EEF4'; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'saturation'; g.globalAlpha = 0.45; g.fillStyle = '#808080'; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; }
  const s0 = h * 0.5; let [a, b] = SOIL[P.terrain];
  if (P.snow) [a, b] = ['#ECEAE2', '#D5D6D2'];
  // 地：上沿一溜淡掉
  const [e, q] = canvas(w, h - s0); q.fillStyle = down(q, 0, h - s0, a, b); q.fillRect(0, 0, w, h - s0);
  if (!P.snow && P.season === 0) { q.globalAlpha = 0.24; q.fillStyle = '#8FA65E'; q.fillRect(0, 0, w, h); } else if (!P.snow && P.season === 1 && P.terrain !== 'desert') { q.globalAlpha = 0.36; q.fillStyle = '#7F9A52'; q.fillRect(0, 0, w, h); } else if (!P.snow && P.season === 2) { q.globalAlpha = 0.2; q.fillStyle = '#C88F3C'; q.fillRect(0, 0, w, h); }
  q.globalAlpha = 1; q.globalCompositeOperation = 'destination-in'; const m = q.createLinearGradient(0, 0, 0, h * 0.13); m.addColorStop(0, 'rgba(0,0,0,0)'); m.addColorStop(1, '#000'); q.fillStyle = m; q.fillRect(0, 0, w, h);
  g.drawImage(e, 0, s0);
  // 晕染：一块深一块浅
  for (let i = 0; i < 26; i++) { const x = rnd() * w, y = h * (0.58 + rnd() * 0.42), r = h * (0.08 + rnd() * 0.16), z = g.createRadialGradient(x, y, 0, x, y, r); z.addColorStop(0, rnd() < 0.5 ? 'rgba(96,74,40,.10)' : 'rgba(255,248,226,.16)'); z.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = z; g.save(); g.translate(0, y * 0.62); g.scale(1, 0.38); g.fillRect(0, 0, w, h * 3); g.restore(); }
  // 通城门的大路
  const road: Pt[] = [[-10, h * 0.8], [w * 0.3, h * 0.78], [w * 0.6, h * 0.72], [G.x(GATE - 3), h * 0.605], [G.x(GATE + 3), h * 0.605], [w * 0.72, h * 0.8], [w * 0.4, h * 0.9], [-10, h * 0.93]];
  g.globalAlpha = P.snow ? 0.35 : 0.4; g.beginPath(); road.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fillStyle = P.snow ? '#C9C3B4' : '#E7D5A6'; g.filter = `blur(${4 * u}px)`; g.fill(); g.filter = 'none'; g.globalAlpha = 1;
  // 草和石子：越近越大
  const n = P.terrain === 'desert' ? 90 : 230;
  for (let i = 0; i < n; i++) {
    const t = rnd() ** 0.7, y = h * (0.57 + 0.43 * t), x = rnd() * w, s = u * (1.6 + 4 * t);
    if (rnd() < 0.16) { pn.line([[x, y], [x + s * 0.9, y - s * 0.25], [x + s * 1.5, y + s * 0.1]], 0.6, 0.42); continue; }
    const tone = P.snow ? '#8C8672' : P.season === 2 ? '#8A6A2C' : P.terrain === 'desert' ? '#9C7C46' : '#6E7436';
    for (let k = 0; k < 3; k++) pn.line([[x + k * s * 0.28, y], [x + k * s * 0.28 + (rnd() - 0.35) * s * 0.7, y - s * (0.6 + rnd() * 0.6)]], 0.55, 0.5, tone);
  }
  for (let i = 0; i < 40; i++) { const y = h * (0.6 + rnd() * 0.4), x = rnd() * w, L = h * (0.04 + rnd() * 0.12); pn.line([[x, y], [x + L * 0.5, y - u * 0.7], [x + L, y + u * 0.3]], 0.6, 0.16); }
  // 雾
  const f = g.createLinearGradient(0, h * 0.4, 0, h * 0.62); f.addColorStop(0, 'rgba(246,239,222,0)'); f.addColorStop(0.5, 'rgba(246,239,222,.72)'); f.addColorStop(1, 'rgba(246,239,222,0)'); g.fillStyle = f; g.fillRect(0, h * 0.4, w, h * 0.22);
  return c;
}

// —— 城 ——
const FACE: Record<Style, [string, string, string]> = { han: ['#D9BD87', '#B4935C', '#7A5C32'], mud: ['#DFC298', '#BE9C6B', '#86653A'], rome: ['#D6CBB0', '#ADA083', '#6F6650'], thatch: ['#9C7A4E', '#6E5230', '#3E2C18'], yurt: ['#A98A5C', '#7A6038', '#46341E'] };
/** 城墙分两层：back 是城楼和墙后的房子，front 是墙面和女墙；守军站在两层当中。cut 是塌掉的一角 */
export function city(G: Geo, P: Place): { back: HTMLCanvasElement; front: HTMLCanvasElement } {
  const { w, h, top: T, base: B } = G, rnd = seeded(P.seed + 'wall'), u = h / 240, [back, k] = canvas(w, h), [front, g] = canvas(w, h), bk = pen(k, rnd, 1.15 * u), pn = pen(g, rnd, 1.15 * u);
  const X = (x: number) => (x / 100) * w, wood = P.walls === 0 || P.style === 'thatch' || P.style === 'yurt', [c0, c1, c2] = FACE[wood && P.style !== 'yurt' ? 'thatch' : P.style], L = X(WALL - 1.6), R = w + 8 * u, gx = X(GATE), gw = X(3.5), H = B - T;
  const roof = (x: number, y: number, half: number, rise: number, eave: number, c = ['#77726A', '#565149']) => { // 一重屋顶：檐口近乎平直，两头略翘
    const e = half + eave; bk.fill([[x - e, y], [x - e * 0.97, y - 1.6 * u], [x - half * 0.72, y - rise], [x + half * 0.72, y - rise], [x + e * 0.97, y - 1.6 * u], [x + e, y], [x + e * 0.9, y + 1.8 * u], [x - e * 0.9, y + 1.8 * u]], down(k, y - rise, y, c[0], c[1]));
    for (let i = -9; i <= 9; i++) bk.line([[x + (i / 9.5) * half * 0.72, y - rise + u], [x + (i / 9.5) * e * 0.96, y - u * 0.5]], 0.5, 0.55);
    bk.line([[x - half * 0.76, y - rise - u * 1.3], [x + half * 0.76, y - rise - u * 1.3]], 2.2, 0.95, '#3B3731');
  };
  const hall = (x: number, y: number, half: number, tall: number) => { // 一层楼：柱、窗、栏杆
    bk.fill([[x - half, y], [x - half, y - tall], [x + half, y - tall], [x + half, y]], down(k, y - tall, y, '#C9AE82', '#A98A5E'));
    const n = 7; for (let i = 0; i < n; i++) { const x0 = x - half + (i / n) * half * 2 + u * 1.4, x1 = x - half + ((i + 1) / n) * half * 2 - u * 1.4; bk.fill([[x0, y - tall * 0.2], [x0, y - tall * 0.86], [x1, y - tall * 0.86], [x1, y - tall * 0.2]], i === 3 ? '#2A2018' : '#55402A', 0.6); if (i !== 3) for (let q = 1; q < 4; q++) bk.line([[x0 + ((x1 - x0) * q) / 4, y - tall * 0.84], [x0 + ((x1 - x0) * q) / 4, y - tall * 0.22]], 0.45, 0.8, '#B8955E'); }
    for (let i = 0; i <= n; i++) { const p = x - half + (i / n) * half * 2; bk.line([[p, y], [p, y - tall]], 1.9, 0.95, '#6B3B26'); }
    bk.line([[x - half - u * 3, y - tall * 0.16], [x + half + u * 3, y - tall * 0.16]], 1.1, 0.9, '#6B3B26');
  };
  if (P.style === 'yurt') for (const [x, s] of [[76, 1], [94, 0.86], [85, 1.15]] as Pt[]) { const r = X(6) * s, y = T + H * 0.4; bk.fill([[X(x) - r, y], [X(x) - r, y - r * 0.62], [X(x) - r * 0.4, y - r * 1.12], [X(x) + r * 0.4, y - r * 1.12], [X(x) + r, y - r * 0.62], [X(x) + r, y]], down(k, y - r * 1.1, y, '#F0E7D2', '#CDBE9C')); bk.line([[X(x) - r, y - r * 0.6], [X(x) + r, y - r * 0.6]], 1, 0.7, '#8E3A2A'); bk.line([[X(x) - r, y - r * 0.3], [X(x) + r, y - r * 0.3]], 0.7, 0.5); }
  else if (wood) { // 木望楼
    const y = T + 2 * u, s = X(3.6); for (const q of [-1, 1]) bk.line([[gx + q * s, B - H * 0.2], [gx + q * s * 0.86, y - h * 0.09]], 2.6, 1, '#5B4326');
    bk.fill([[gx - s * 1.15, y - h * 0.075], [gx + s * 1.15, y - h * 0.075], [gx + s * 1.15, y - h * 0.045], [gx - s * 1.15, y - h * 0.045]], '#8A6A40'); roof(gx, y - h * 0.135, s * 1.1, h * 0.06, s * 0.35, P.style === 'thatch' ? ['#C6A763', '#927540'] : ['#8C7A58', '#665538']);
    for (const q of [-1, 1]) bk.line([[gx + q * s, y - h * 0.045], [gx + q * s, y - h * 0.135]], 1.6, 1, '#5B4326');
  } else if (P.style === 'han') {
    const f = X(6.4); hall(gx, T + 2 * u, f, h * 0.082); roof(gx, T - h * 0.082, f, h * 0.034, X(1.5)); hall(gx, T - h * 0.112, f * 0.74, h * 0.052); roof(gx, T - h * 0.163, f * 0.74, h * 0.056, X(1.5));
    const q = X(WALL + 1.8), s = X(2); hall(q, T, s, h * 0.052); roof(q, T - h * 0.052, s, h * 0.036, X(0.9)); // 角楼
  } else { // 石城、土城：方楼夹门
    for (const [x, r] of [[GATE - 5.6, 2.5], [GATE + 5.6, 2.5], [WALL + 1.6, 2.4]] as Pt[]) { const t = T - h * 0.09, x0 = X(x - r), x1 = X(x + r); bk.fill([[x0, T + 6 * u], [x0, t], [x1, t], [x1, T + 6 * u]], down(k, t, T, c0, c1)); for (let i = 0; i < 4; i++) { const a = x0 + ((x1 - x0) * i) / 4; bk.fill([[a, t], [a, t - 4.4 * u], [a + ((x1 - x0) / 4) * 0.58, t - 4.4 * u], [a + ((x1 - x0) / 4) * 0.58, t]], c0, 0.8); } bk.fill([[(x0 + x1) / 2 - 2 * u, t + 13 * u], [(x0 + x1) / 2 - 2 * u, t + 6 * u], [(x0 + x1) / 2 + 2 * u, t + 6 * u], [(x0 + x1) / 2 + 2 * u, t + 13 * u]], '#3A2C1C', 0.6); if (P.style === 'rome') roof((x0 + x1) / 2, t - 4 * u, (x1 - x0) / 2, 9 * u, 2 * u, ['#B4694A', '#8A4530']); }
  }
  // 墙面
  if (wood) {
    const n = 46; for (let i = 0; i < n; i++) { const x = L + ((R - L) * i) / n, s = ((R - L) / n) * 1.04, t = T + (rnd() - 0.5) * 5 * u; if (Math.abs(x + s / 2 - gx) < gw) continue; pn.fill([[x, B + rnd() * 2 * u], [x, t + 4 * u], [x + s / 2, t], [x + s, t + 4 * u], [x + s, B + rnd() * 2 * u]], down(g, t, B, c0, c1), 0.8); pn.line([[x + s * 0.3, t + 9 * u], [x + s * 0.34, B - 3 * u]], 0.4, 0.4, c2); }
    for (const y of [T + H * 0.28, B - H * 0.2]) pn.line([[L, y], [gx - gw, y], [gx - gw, y]], 2.2, 0.85, '#4A351D'), pn.line([[gx + gw, y], [R, y]], 2.2, 0.85, '#4A351D');
  } else {
    pn.fill([[L - H * 0.09, B + u], [L, T], [R, T], [R, B + u]], down(g, T, B, c0, c1), 1.2);
    const rows = P.style === 'rome' ? 9 : 11;
    for (let i = 1; i < rows; i++) { const y = T + (H * i) / rows, x = L - H * 0.09 * (i / rows); for (let a = x; a < R;) { const b = a + X(3 + rnd() * 9); pn.line([[a, y], [Math.min(R, b), y + (rnd() - 0.5) * u]], P.style === 'rome' ? 0.6 : 0.5, P.style === 'rome' ? 0.42 : 0.3, c2); a = b + X(rnd() * (P.style === 'rome' ? 0.2 : 2)); } if (P.style === 'rome') for (let a = x + ((i % 2) * X(1.2)); a < R; a += X(2.4)) pn.line([[a, y], [a, y - H / rows]], 0.5, 0.34, c2); }
    for (let i = 0; i < 46; i++) { const x = L + rnd() * (R - L), y = T + rnd() * H; pn.line([[x, y], [x + (rnd() - 0.5) * 3 * u, y + (2 + rnd() * 7) * u]], 0.5, 0.24, c2); }
    g.globalAlpha = 0.3; g.fillStyle = down(g, B - H * 0.3, B, 'rgba(80,58,30,0)', '#50391E'); g.fillRect(L - H * 0.08, B - H * 0.3, R, H * 0.3); g.globalAlpha = 1;
    for (const q of [-1, 1]) { const x = gx + q * X(6.4); pn.line([[x, T], [x + q * H * 0.05, B]], 1.2, 0.8, c2); }
    // 女墙
    const s = X(1.5); for (let x = L; x < R; x += s) pn.fill([[x, T + 5.5 * u], [x, T - 3.8 * u], [x + s * 0.62, T - 3.8 * u], [x + s * 0.62, T + 5.5 * u]], P.style === 'mud' ? '#DDC096' : c0, 0.85);
    pn.line([[L - u, T + 5.5 * u], [R, T + 5.5 * u]], 1, 0.8, c2);
  }
  // 门洞留空，门扇每帧现画
  const gt = B - H * 0.64; g.save(); g.beginPath(); if (P.style === 'han' || wood) g.rect(gx - gw, gt, gw * 2, B - gt + 2 * u); else { g.moveTo(gx - gw, B + 2 * u); g.lineTo(gx - gw, gt + gw); g.arc(gx, gt + gw, gw, Math.PI, 0); g.lineTo(gx + gw, B + 2 * u); g.closePath(); }
  g.globalCompositeOperation = 'destination-out'; g.fill(); g.restore();
  if (P.style === 'han' || wood) { for (const q of [-1, 1]) pn.fill([[gx + q * gw, B + u], [gx + q * gw, gt - 2 * u], [gx + q * (gw + 3.4 * u), gt - 2 * u], [gx + q * (gw + 3.4 * u), B + u]], '#6B4A2C', 0.8); pn.fill([[gx - gw - 5 * u, gt - 5 * u], [gx + gw + 5 * u, gt - 5 * u], [gx + gw + 5 * u, gt], [gx - gw - 5 * u, gt]], '#7A5533', 0.9); }
  else { g.beginPath(); g.moveTo(gx - gw, B); g.lineTo(gx - gw, gt + gw); g.arc(gx, gt + gw, gw, Math.PI, 0); g.lineTo(gx + gw, B); g.strokeStyle = c2; g.lineWidth = 2.6 * u; g.stroke(); }
  // 墙脚的草
  for (let i = 0; i < 40; i++) { const x = L - 6 * u + rnd() * (R - L); if (Math.abs(x - gx) < gw * 1.3) continue; pn.line([[x, B + 2 * u], [x + (rnd() - 0.5) * 3 * u, B - (1 + rnd() * 4) * u]], 0.6, 0.6, P.snow ? '#8C8672' : '#6E7436'); }
  if (P.snow) { g.globalCompositeOperation = 'source-atop'; g.globalAlpha = 0.5; g.fillStyle = down(g, T - 4 * u, T + 12 * u, '#FFFFFF', 'rgba(255,255,255,0)'); g.fillRect(0, 0, w, h); g.globalAlpha = 1; }
  return { back, front };
}
/** 城门：open 0 关着，1 大开 */
export function gate(g: Ctx, G: Geo, open: number) {
  const gx = G.x(GATE), gw = G.x(3.5), t = G.base - (G.base - G.top) * 0.66, b = G.base + 2, u = G.h / 240;
  const q = g.createLinearGradient(0, t, 0, b); q.addColorStop(0, '#1C140D'); q.addColorStop(1, open > 0.4 ? '#7A6238' : '#33261A'); g.fillStyle = q; g.fillRect(gx - gw, t, gw * 2, b - t);
  const s = gw * (1 - open * 0.8);
  for (const d of [-1, 1]) {
    const x0 = gx + d * gw, x1 = x0 - d * s, sk = open * 5 * u; g.beginPath(); g.moveTo(x0, t); g.lineTo(x1, t + sk); g.lineTo(x1, b - sk * 0.3); g.lineTo(x0, b); g.closePath(); g.fillStyle = '#6E4A2B'; g.fill(); g.strokeStyle = INK; g.lineWidth = u; g.stroke();
    g.globalAlpha = 0.6; g.lineWidth = u * 0.6; for (let i = 1; i < 4; i++) { const x = x0 + ((x1 - x0) * i) / 4; g.beginPath(); g.moveTo(x, t + sk * (i / 4)); g.lineTo(x, b); g.stroke(); } g.globalAlpha = 1;
  }
}

// —— 营帐、器械、零碎 ——（原点在脚下当中，s 是一个人的身高）
const P = { cloth: '#E6D8B8', cloth2: '#C7B489', wood: '#8A6539', dark: '#5B4023' };
export function prop(g: Ctx, k: string, s: number, ph: number, t: number) {
  const pn = pen(g, seeded(k + Math.round(ph * 10)), s * 0.026), f = (p: Pt[], c: string, w = 1) => pn.fill(p.map(([x, y]) => [x * s, -y * s]), c, w), l = (p: Pt[], w = 1, a = 1, c = INK) => pn.line(p.map(([x, y]) => [x * s, -y * s]), w, a, c);
  switch (k) {
    case 'tent': f([[-0.95, 0], [-0.62, 0.92], [0.55, 0.92], [0.9, 0]], P.cloth); f([[0.55, 0.92], [0.9, 0], [1.22, 0.06], [0.74, 0.86]], P.cloth2); f([[-0.24, 0], [-0.05, 0.78], [0.16, 0]], '#3A2C1C', 0.7); for (const x of [-0.6, 0.45]) l([[x * 1.2, 0.06], [x, 0.88]], 0.6, 0.4); l([[-0.62, 0.92], [-0.62, 1.06]], 1.4); l([[-1.15, 0], [-0.62, 0.92]], 0.6, 0.6); return;
    case 'stakes': for (let i = 0; i < 7; i++) { const x = (i - 3) * 0.24; f([[x - 0.055, 0], [x - 0.1, 0.62], [x - 0.05, 0.74], [x, 0.62], [x + 0.055, 0]], i % 2 ? P.wood : '#9C7746', 0.8); } l([[-0.82, 0.4], [0.82, 0.42]], 2.2, 0.9, P.dark); return;
    case 'ladder': for (const x of [-0.16, 0.16]) l([[x - 0.12, 0], [x + 0.2, 2.25]], 2.4, 1, P.wood); for (let i = 1; i < 11; i++) { const y = i * 0.205, o = (y / 2.25) * 0.32 - 0.12; l([[o - 0.16, y], [o + 0.16, y]], 1.7, 1, '#A67E4A'); } return;
    case 'rope': l([[0, -0.1], [0.03, 0.8], [-0.02, 1.6], [0, 2.2]], 1.3, 0.95, '#A58A5A'); return;
    case 'ram': f([[-0.9, 0.34], [-0.62, 1.06], [0.62, 1.06], [0.92, 0.34]], '#9B7A4C'); for (let i = -3; i < 4; i++) l([[i * 0.24, 0.36], [i * 0.18, 1.04]], 0.6, 0.5); f([[-0.7, 0.42], [1.24, 0.42], [1.24, 0.56], [-0.7, 0.56]], P.wood); f([[1.18, 0.38], [1.4, 0.43], [1.4, 0.55], [1.18, 0.6]], '#5D5A55'); for (const x of [-0.58, 0.5]) { g.beginPath(); g.arc(x * s, -0.2 * s, 0.2 * s, 0, 7); g.fillStyle = P.wood; g.fill(); g.strokeStyle = INK; g.lineWidth = s * 0.03; g.stroke(); for (let i = 0; i < 3; i++) { const a = t * 2 + (i * Math.PI) / 3; l([[x + Math.cos(a) * 0.17, 0.2 + Math.sin(a) * 0.17], [x - Math.cos(a) * 0.17, 0.2 - Math.sin(a) * 0.17]], 0.8); } } return;
    case 'hay': f([[-0.55, 0], [-0.5, 0.34], [-0.22, 0.7], [0.1, 0.76], [0.42, 0.46], [0.56, 0]], '#CFAE5C'); for (let i = 0; i < 12; i++) { const x = -0.45 + i * 0.08; l([[x, 0.04], [x * 0.7, 0.3 + (i % 3) * 0.14]], 0.6, 0.6, '#8A6A2C'); } return;
    case 'reed': for (let i = 0; i < 9; i++) { const x = (i - 4) * 0.1, q = Math.sin(t * 2 + ph + i) * 0.05; l([[x, 0], [x + q * 0.5, 0.5], [x + q + 0.05, 0.95 + (i % 3) * 0.14]], 0.9, 0.95, i % 2 ? '#8B8A48' : '#A79A55'); if (i % 2) l([[x + q + 0.05, 0.92], [x + q + 0.08, 1.12]], 2.2, 0.9, '#B99E72'); } return;
    case 'stump': f([[-0.16, 0], [-0.14, 0.24], [0.14, 0.26], [0.17, 0]], '#9A7647'); l([[-0.12, 0.25], [0.12, 0.26]], 1.4, 1, '#D8BC86'); return;
    case 'well': f([[-0.36, 0], [-0.36, 0.3], [0.36, 0.3], [0.36, 0]], '#A79C86'); f([[-0.4, 0.3], [-0.3, 0.42], [0.3, 0.42], [0.4, 0.3]], '#8D7A55'); for (const x of [-0.3, 0.3]) l([[x, 0.36], [x, 0.98]], 1.8, 1, P.wood); l([[-0.42, 0.98], [0.42, 0.98]], 2.2, 1, P.wood); return;
    case 'basket': f([[-0.2, 0], [-0.26, 0.26], [0.26, 0.26], [0.2, 0]], '#B8925A'); f([[-0.24, 0.26], [-0.08, 0.4], [0.12, 0.38], [0.24, 0.26]], '#7D6341', 0.7); for (let i = -2; i < 3; i++) l([[i * 0.09, 0.02], [i * 0.11, 0.24]], 0.5, 0.6); return;
    case 'drum': {
      f([[-0.13, 0], [-0.27, 0.05], [-0.34, 0.23], [-0.29, 0.43], [0.29, 0.43], [0.34, 0.23], [0.27, 0.05], [0.13, 0]], '#9C3A2A'); l([[-0.33, 0.27], [-0.12, 0.17], [0.12, 0.17], [0.33, 0.27]], 1, 0.45, '#5E1F16');
      f(Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * Math.PI * 2; return [Math.cos(a) * 0.3, 0.43 + Math.sin(a) * 0.09] as Pt; }), '#E6D8B8', 0.9);
      for (let i = 0; i < 6; i++) { const x = (i - 2.5) * 0.1, y = 0.31 - Math.sqrt(1 - (x / 0.32) ** 2) * 0.06 + 0.02; l([[x, y], [x + 0.012, y]], 2, 0.9, '#D8B469'); } return;
    }
    case 'flagdown': l([[-0.7, 0.03], [0.66, 0.1]], 1.7, 1, P.wood); f([[-0.62, 0.05], [-0.2, 0.08], [-0.14, 0.28], [-0.36, 0.2], [-0.56, 0.3]], '#8E4A38', 0.7); return;
    case 'lamp': { l([[0, 0], [0, 0.86]], 1.7, 1, P.wood); f([[-0.07, 0.84], [-0.1, 0.96], [0.1, 0.96], [0.07, 0.84]], P.dark, 0.7); flame(g, s * 0.3, t, ph, 0, -0.95 * s); return; }
    case 'qin': f([[-0.62, 0.3], [-0.58, 0.38], [0.58, 0.38], [0.62, 0.3]], '#5B2F1E'); for (const x of [-0.44, 0.44]) l([[x, 0], [x, 0.3]], 1.8, 1, P.dark); for (let i = 0; i < 4; i++) l([[-0.54, 0.335 + i * 0.012], [0.54, 0.335 + i * 0.012]], 0.35, 0.8, '#E8DBB8'); g.globalAlpha = 0.5; for (let i = 0; i < 3; i++) { const y = ((t * 0.3 + i / 3) % 1) * 0.9; g.beginPath(); g.arc((0.74 + Math.sin(t * 2 + i * 2) * 0.05) * s, -(0.3 + y) * s, s * 0.045 * (1 + y), 0, 7); g.fillStyle = `rgba(120,116,108,${0.5 * (1 - y)})`; g.fill(); } g.globalAlpha = 1; return;
  }
}

/** 一团火：三层火舌，外沿勾一道深红，像木刻里的火 */
export function flame(g: Ctx, s: number, t: number, ph: number, x = 0, y = 0) {
  const tongue = (dx: number, h: number, w: number, c: string, ink: boolean) => {
    const q = Math.sin(t * 7.3 + ph + dx * 5) * 0.12, z = h * (0.86 + 0.16 * Math.sin(t * 11 + ph * 2 + dx * 9)); g.beginPath(); g.moveTo(x + (dx - w) * s, y);
    g.bezierCurveTo(x + (dx - w * 1.25) * s, y - z * 0.45 * s, x + (dx - w * 0.1 + q) * s, y - z * 0.5 * s, x + (dx + q * 1.7) * s, y - z * s); g.bezierCurveTo(x + (dx + w * 0.35 + q) * s, y - z * 0.6 * s, x + (dx + w * 1.3) * s, y - z * 0.4 * s, x + (dx + w) * s, y); g.closePath(); g.fillStyle = c; g.fill();
    if (ink) { g.strokeStyle = '#7A1F14'; g.lineWidth = s * 0.035; g.stroke(); }
  };
  for (const [dx, h] of [[-0.26, 0.72], [0.27, 0.8], [0, 1.15]]) tongue(dx, h, 0.2, '#C8472A', true);
  for (const [dx, h] of [[-0.24, 0.5], [0.25, 0.55], [0, 0.8]]) tongue(dx, h, 0.135, '#E98A3A', false);
  for (const [dx, h] of [[-0.2, 0.26], [0.2, 0.3], [0, 0.46]]) tongue(dx, h, 0.085, '#F9D77C', false);
}
