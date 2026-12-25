// 城池画面里会动的那一层：行人、车马、牛羊、炊烟、水光、云影、鸟、雨雪、夜里的灯。
// 位置都是时间的函数，不存状态：同一时刻画出来的总是一样。
import type { BldId } from '../../engine/types';
import { POS, ROADS, SLOTS, at, cityTile, isSnow, landTile, seeded, smooth, WORLD, type Pt } from './layout';
import { canvas, pic, type Look, type Plate } from './paint';
import { LAMPS, SPR } from './tiles.gen';

type Ctx = CanvasRenderingContext2D;
export interface Cam { x: number; y: number; z: number }

/** 小件画多高（以一块地宽为 1） */
const TALL: Record<string, number> = { farm0: 0.044, farm1: 0.044, farm2: 0.058, farm3: 0.047, farm4: 0.058, farm5: 0.056, trade0: 0.054, trade1: 0.054, trade2: 0.066, trade3: 0.05, trade4: 0.055, trade5: 0.058, trade6: 0.062, beast0: 0.046, beast1: 0.046, beast2: 0.04, beast3: 0.03, beast4: 0.04, beast5: 0.042, beast6: 0.03, beast7: 0.026, army0: 0.074, army1: 0.074, army2: 0.054, army3: 0.082, army4: 0.066, army5: 0.054, boat0: 0.07, boat1: 0.15, boat2: 0.1, boat3: 0.14, west0: 0.057, west1: 0.057, west2: 0.054, west3: 0.062, west4: 0.066, west5: 0.066, east0: 0.057, east1: 0.056, east2: 0.046, east3: 0.058, east4: 0.061, east5: 0.1 };
const LEGS = /^(farm[245]|trade[135]|army[01235]|west3|east[03])$/;

/** 街上走的人：外国的城走当地人。西边六样（长袍人、顶罐妇人、驴车、军团兵、骑射手、牵骆驼的），东边六样（斗笠农夫、韩女、独木舟、天竺商人、顶筐妇人、大象） */
const HAN_FOLK = ['trade1', 'trade3', 'trade4', 'trade5', 'trade6', 'farm2', 'farm5', 'farm4', 'trade0'];
const INDIA = ['east3', 'east3', 'east4', 'east4', 'east5'], SEA = ['east0', 'east0', 'east4', 'east4', 'east5'], KOREA = ['east0', 'east0', 'east1', 'east1', 'farm2', 'trade4'], SANDS = ['west5', 'west5', 'west1', 'west2'];
const FOLK: Record<string, string[]> = {
  天竺: INDIA, 德干: INDIA, 泰米尔: INDIA, 师子国: INDIA, 南海: SEA, 倭: ['east0', 'east0', 'farm2', 'trade4'], 三韩: KOREA, 海东: KOREA,
  阿拉伯: SANDS, 埃塞俄比亚: SANDS, 日耳曼: ['west1', 'west1', 'west2', 'farm2'], 埃及: ['west0', 'west1', 'west1', 'west2', 'west5'], 叙利亚: ['west0', 'west1', 'west1', 'west2', 'west5'],
};
function folkOf(L: Look): string[] {
  if (FOLK[L.zhou]) return FOLK[L.zhou];
  if (L.style === 'rome') return ['west0', 'west0', 'west1', 'west1', 'west2', 'west3'];
  if (L.style === 'mud') return ['west4', 'west5', 'west1', 'west1', 'west2', 'trade2'];
  if (L.style === 'yurt') return ['west4', 'west4', 'trade2', 'trade1', 'farm2'];
  return L.ground !== 'grass' ? [...HAN_FOLK, 'trade2', 'trade2'] : HAN_FOLK;
}

interface Path { p: Pt[]; at: number[]; len: number }
function path(p: Pt[]): Path {
  const q = smooth(p);
  const s = [0];
  for (let i = 1; i < q.length; i++) s.push(s[i - 1] + Math.hypot(q[i][0] - q[i - 1][0], (q[i][1] - q[i - 1][1]) * 1.4));
  return { p: q, at: s, len: s[s.length - 1] };
}
function on(P: Path, d: number): [number, number, number] {
  let i = 1;
  while (i < P.at.length - 1 && P.at[i] < d) i++;
  const a = P.p[i - 1], b = P.p[i], t = Math.max(0, Math.min(1, (d - P.at[i - 1]) / (P.at[i] - P.at[i - 1] || 1)));
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, b[0] - a[0]];
}
/** 来回走的人：spd 是一秒走多少，off 是错开的起点；loop 为真走到头就从起点再来（路通到画外） */
interface Walk { spr: string[]; P: Path; spd: number; off: number; loop?: boolean; gap?: number; day?: boolean }
interface Stand { spr: string; x: number; y: number; k: 'bend' | 'graze' | 'bob' | 'still'; off: number; flip: boolean; r?: number }
interface Puff { x: number; y: number; k: number; dark?: boolean; off: number }
interface Glow { x: number; y: number; k: number; off: number }

export interface Life { walks: Walk[]; stands: Stand[]; puffs: Puff[]; glows: Glow[]; fires: Glow[]; flags: { x: number; y: number; h: number; foe?: boolean }[]; wet: 'snow' | 'rain' | 'petal' | 'leaf' | null; work?: { x: number; y: number; w: number } }

const PATHS: Record<string, Pt[][]> = {
  farm: [[[0.13, 0.42], [0.31, 0.46], [0.43, 0.5], [0.56, 0.6], [0.77, 0.73]], [[0.42, 0.52], [0.5, 0.45], [0.6, 0.37], [0.72, 0.26]]],
  town: [[[0.03, 0.47], [0.2, 0.52], [0.36, 0.55], [0.5, 0.57], [0.66, 0.62], [0.84, 0.74]], [[0.16, 0.7], [0.32, 0.63], [0.46, 0.55], [0.58, 0.45], [0.7, 0.34]]],
  colony: [[[0.03, 0.62], [0.2, 0.63], [0.38, 0.59], [0.52, 0.5], [0.62, 0.45]]],
  mine: [[[0.1, 0.68], [0.3, 0.63], [0.45, 0.55], [0.56, 0.45], [0.68, 0.36], [0.8, 0.28]]],
  lumber: [[[0.08, 0.64], [0.26, 0.6], [0.42, 0.55], [0.55, 0.49]]],
  fishery: [[[0.2, 0.52], [0.34, 0.5], [0.46, 0.47]]],
};
const FIELDS: Pt[] = [[0.24, 0.55], [0.36, 0.6], [0.43, 0.38], [0.66, 0.5], [0.76, 0.56], [0.52, 0.78], [0.62, 0.84], [0.33, 0.49]];

/** 照着这座城的样子，排出人、牲口、烟和灯 */
export function populate(L: Look, worked: number[], opt: { siege: boolean; turn: number }): Life {
  const r = seeded(L.id + 'life'), pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)];
  const out: Life = { walks: [], stands: [], puffs: [], glows: [], fires: [], flags: [], wet: null };
  const m = L.month, snow = isSnow(m);
  // 路上的行人商旅：城越大越多
  const folk = folkOf(L), rome = L.style === 'rome', guard = rome ? 'west3' : 'army0';
  const roads = [0, 1, 3, 4].map((i) => path(ROADS[i].p));
  const n = opt.siege ? 0 : 3 + L.tier * 2 + (L.blds.market ?? 0);
  for (let i = 0; i < n; i++) { const P = roads[i % roads.length]; out.walks.push({ spr: [pick(folk)], P: r() < 0.5 ? P : { ...P, p: [...P.p].reverse(), at: P.at.map((x) => P.len - x).reverse() }, spd: 0.034 + r() * 0.016, off: r() * 60, loop: true }); }
  if ((L.blds.barracks ?? 0) > 0 && !opt.siege) out.walks.push({ spr: rome ? ['west3', 'west3', 'west3', 'west3'] : ['army3', 'army0', 'army1', 'army2', 'army0'], P: path([at(0, 0.27, 0.73), [-0.5, 0.3], [-0.72, 0.3], [-1, 0.27]]), spd: 0.032, off: 4, gap: 0.04 });
  if (opt.siege) { // 被围：城外三面都是敌兵，沿着护城河排开
    const line = path([[-0.95, -0.08], [-0.84, 0.12], [-0.62, 0.3], [-0.3, 0.4], [0.02, 0.5], [0.32, 0.55], [0.55, 0.42], [0.78, 0.14], [0.86, -0.12]]), kinds = rome ? ['west3', 'west3', 'west4', 'west3'] : ['army0', 'army2', 'army1', 'army2', 'army4', 'army0', 'army5', 'army1'];
    for (let i = 0; i < 46; i++) {
      const [x, y] = on(line, (line.len * ((i % 23) + 0.5)) / 23), back = i >= 23 ? 0.05 : 0, dx = (r() - 0.5) * 0.03, dy = (r() - 0.5) * 0.02;
      out.stands.push({ spr: kinds[(i * 5 + (i >> 3)) % kinds.length], x: x * (1 + back) + dx, y: y + back + dy, k: 'bob', off: r() * 9, flip: x < 0 });
      if (i % 6 === 2) out.flags.push({ x: x * (1 + back) + dx, y: y + back + dy, h: 0.12, foe: true });
    }
  }
  // 城里：街上几个小人，屋顶几缕烟，墙头旗
  const ct = cityTile(L.style, L.tier), lamps = LAMPS[ct] ?? [];
  const spot = (i: number, name: string, k: number) => { for (const [u, v] of LAMPS[name] ?? []) { const [x, y] = at(i, u, v); out.glows.push({ x, y, k, off: r() * 9 }); } };
  spot(0, ct, 0.034);
  for (let i = 0; i < 3 + L.tier; i++) { const q = lamps[Math.floor(r() * lamps.length)]; if (q) { const [x, y] = at(0, q[0], q[1] - 0.035); out.puffs.push({ x, y, k: 0.85, off: r() * 7 }); } }
  if (opt.siege) for (const [u, v] of [[0.3, 0.5], [0.62, 0.42], [0.76, 0.56], [0.5, 0.62], [0.42, 0.3]]) { const [x, y] = at(0, u, v); out.puffs.push({ x, y, k: 2.6, dark: true, off: r() * 7 }); out.fires.push({ x, y, k: 0.05, off: r() * 9 }); }
  if (L.style === 'han' || L.style === 'mud' || L.style === 'rome') for (const [u, v] of [[0.365, 0.6], [0.415, 0.2], [0.115, 0.545], [0.69, 0.775]]) { const [x, y] = at(0, u, v); out.flags.push({ x, y, h: 0.075 }); }
  else for (const [u, v] of [[0.38, 0.6], [0.5, 0.33]]) { const [x, y] = at(0, u, v); out.flags.push({ x, y, h: 0.075 }); }
  for (const b of Object.keys(SLOTS) as BldId[]) if (L.blds[b]) {
    const [x, y] = SLOTS[b]!.at;
    out.glows.push({ x: x - 0.04, y: y + 0.03, k: 0.04, off: r() * 9 }, { x: x + 0.05, y: y - 0.01, k: 0.034, off: r() * 9 });
    if (b === 'market') out.stands.push({ spr: L.style === 'han' ? 'trade5' : folk[0], x: x + 0.02, y: y + 0.075, k: 'still', off: 1, flip: false }, { spr: L.style === 'han' ? 'trade0' : folk[2], x: x - 0.1, y: y + 0.07, k: 'bob', off: 3, flip: true });
    if (b === 'barracks') out.flags.push({ x: x + 0.02, y: y - 0.02, h: 0.07 });
  }
  // 城外各块地
  for (let i = 1; i < 7; i++) {
    const t = L.land[i], busy = worked.includes(i) && !opt.siege, name = landTile(t.t, t.imp, t.lvl, m, L.zhou), fam = t.lvl > 0 ? t.imp : undefined;
    spot(i, name.replace(/_(autumn|winter)$/, ''), 0.04);
    const walk = (k: number, spr: string[], spd = 0.03) => { const p = PATHS[fam!]?.[k]; if (p) out.walks.push({ spr, P: path(p.map(([u, v]) => at(i, u, v))), spd: spd * (0.85 + r() * 0.4), off: r() * 50, day: true }); };
    const puff = (u: number, v: number, k = 0.7) => { const [x, y] = at(i, u, v); out.puffs.push({ x, y, k, off: r() * 7 }); };
    if (fam === 'farm') {
      puff(0.26, 0.2);
      if (busy && !snow) {
        const job = m <= 2 ? 'farm0' : m >= 6 && m <= 8 ? 'farm1' : 'farm4';
        for (const [u, v] of [...FIELDS].sort(() => r() - 0.5).slice(0, 1 + t.lvl + (m >= 6 && m <= 8 ? 2 : 0))) { const [x, y] = at(i, u, v); out.stands.push({ spr: job, x, y, k: 'bend', off: r() * 9, flip: r() < 0.5 }); }
        if (m <= 2 || m === 9) walk(1, ['farm3'], 0.014);
        walk(0, [m >= 6 && m <= 8 ? 'farm2' : pick(['farm5', 'farm4', 'farm2'])]);
        if (m >= 7 && m <= 9) walk(0, ['trade4'], 0.024);
      }
    } else if (fam === 'town') {
      puff(0.24, 0.3); puff(0.66, 0.3); if (t.lvl > 1) puff(0.8, 0.5);
      if (busy) { for (let k = 0; k < 1 + t.lvl; k++) walk(k % 2, [pick(folk)]); out.stands.push({ spr: L.style === 'han' ? 'farm5' : folk[1], x: at(i, 0.46, 0.6)[0], y: at(i, 0.46, 0.6)[1], k: 'still', off: 2, flip: r() < 0.5 }); }
    } else if (fam === 'colony') { puff(0.42, 0.22); if (busy) { walk(0, [guard, rome ? 'west3' : 'army2']); if (!snow) for (const [u, v] of [[0.55, 0.7], [0.68, 0.64], [0.3, 0.52]]) { const [x, y] = at(i, u, v); out.stands.push({ spr: 'farm4', x, y, k: 'bend', off: r() * 9, flip: r() < 0.5 }); } } }
    else if (fam === 'mine') { if (t.lvl === 2) puff(0.672, 0.33, 1); if (t.lvl > 2) { puff(0.45, 0.4, 1.2); puff(0.56, 0.34, 1); } if (busy) { if (t.lvl < 3) { walk(0, ['trade3']); walk(0, ['farm2']); } else { const [x, y] = at(i, 0.6, 0.62); out.stands.push({ spr: 'farm2', x, y, k: 'still', off: 1, flip: false }); } } }
    else if (fam === 'lumber') { if (busy) { walk(0, ['trade4'], 0.022); walk(0, ['farm4']); } if (t.lvl > 1) puff(0.32, 0.3); }
    else if (fam === 'fishery') { if (busy) walk(0, ['farm2']); if (t.lvl > 1) puff(0.585, 0.22, 1.7); if (t.lvl === 1 && busy) { const [x, y] = at(i, 0.8, 0.55); out.stands.push({ spr: 'boat0', x, y, k: 'bob', off: 2, flip: false }); } }
    else if (fam === 'pasture') {
      const herd = t.t === 'steppe' || t.lvl > 1 ? ['beast0', 'beast1', 'beast2', 'beast3', 'beast0', 'beast6', 'beast7', 'beast4'] : ['beast6', 'beast7', 'beast6', 'beast4', 'beast2'];
      for (let k = 0; k < (busy ? 3 + t.lvl * 2 : 2); k++) { const [x, y] = at(i, 0.3 + r() * 0.42, 0.42 + r() * 0.32); out.stands.push({ spr: herd[k % herd.length], x, y, k: 'graze', off: r() * 40, flip: r() < 0.5, r: 0.05 + r() * 0.05 }); }
      if (t.lvl > 1) puff(0.18, 0.3, 0.6);
    } else if (!fam && t.t === 'coast') { const [x, y] = at(i, 0.62, 0.55); out.stands.push({ spr: L.zhou === '南海' || L.zhou === '师子国' ? 'east2' : pick(['boat0', 'boat1']), x, y, k: 'bob', off: r() * 9, flip: false }); }
    else if (!fam && t.t === 'steppe') for (let k = 0; k < 3; k++) { const [x, y] = at(i, 0.35 + r() * 0.35, 0.45 + r() * 0.25); out.stands.push({ spr: ['beast0', 'beast2', 'beast6'][k], x, y, k: 'graze', off: r() * 40, flip: r() < 0.5, r: 0.09 }); }
  }
  // 工地
  const w = L.work;
  if (w) {
    const b = w.bld && SLOTS[w.bld], [x, y] = b ? b.at : w.tile ? at(w.tile, 0.14 + w.p * 0.72, 0.6) : at(0, 0.2, 0.74);
    out.work = { x, y, w: b ? 0.2 : 0.14 };
    out.walks.push({ spr: ['farm2'], P: path([[x - 0.16, y + 0.06], [x + 0.13, y + 0.075]]), spd: 0.045, off: 1 }, { spr: ['trade3'], P: path([[x - 0.12, y + 0.1], [x + 0.16, y + 0.105]]), spd: 0.035, off: 5 });
    out.stands.push({ spr: 'farm4', x: x - 0.05, y: y + 0.05, k: 'bend', off: 2, flip: false }, { spr: 'farm1', x: x + 0.06, y: y + 0.045, k: 'bend', off: 5, flip: true });
  }
  const luck = seeded(L.id + opt.turn + m)();
  out.wet = m === 11 || m === 0 ? (luck < 0.6 ? 'snow' : null) : m === 10 ? (luck < 0.35 ? 'snow' : null) : L.ground === 'sand' ? null : m >= 3 && m <= 7 && luck < 0.22 ? 'rain' : m === 1 || m === 2 ? 'petal' : m === 8 || m === 9 ? 'leaf' : null;
  return out;
}

// —— 小件缓存：按用到的大小先缩好，走路时不必每帧从大图里缩 ——
const shrunk = new Map<string, HTMLCanvasElement>();
export const forget = () => shrunk.clear();
function sprite(name: string, h: number): HTMLCanvasElement | undefined {
  const life = pic('life'), q = SPR[name];
  if (!life || !q) return;
  const H = Math.max(2, Math.round(h)), k = name + '|' + H;
  let c = shrunk.get(k);
  if (!c) { if (shrunk.size > 240) shrunk.clear(); const [cv, g] = canvas((H * q[2]) / q[3], H); g.drawImage(life, q[0], q[1], q[2], q[3], 0, 0, cv.width, cv.height); shrunk.set(k, (c = cv)); }
  return c;
}
const soft = (() => { const M = new Map<string, HTMLCanvasElement>(); return (rgb: string) => { let c = M.get(rgb); if (!c) { const [cv, g] = canvas(64, 64), G = g.createRadialGradient(32, 32, 0, 32, 32, 32); G.addColorStop(0, `rgba(${rgb},1)`); G.addColorStop(0.4, `rgba(${rgb},.5)`); G.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = G; g.fillRect(0, 0, 64, 64); M.set(rgb, (c = cv)); } return c; }; })();
let shade: HTMLCanvasElement | undefined;
/** 一片云的影子 */
const cloud = () => { if (!shade) { const [c, g] = canvas(160, 64), o = soft('40,46,60'); for (const [x, y, r] of [[80, 30, 34], [112, 36, 28], [46, 34, 26], [70, 42, 24]]) g.drawImage(o, x - r * 1.3, y - r * 0.8, r * 2.6, r * 1.6); shade = c; } return shade; };
let ripple: HTMLCanvasElement | undefined;
/** 水纹：一片短短的亮线，铺开来斜着流 */
function ripples() {
  if (!ripple) {
    const [c, g] = canvas(96, 64), r = seeded('ripple'); g.lineCap = 'round';
    for (let i = 0; i < 26; i++) { const x = r() * 96, y = r() * 64, l = 5 + r() * 11; for (const dx of [0, -96]) for (const dy of [0, -64]) { g.strokeStyle = `rgba(244,250,250,${0.35 + r() * 0.5})`; g.lineWidth = 0.8 + r() * 0.8; g.beginPath(); g.moveTo(x + dx, y + dy); g.quadraticCurveTo(x + dx + l / 2, y + dy - 2.4, x + dx + l, y + dy - 0.6); g.stroke(); } }
    ripple = c;
  }
  return ripple;
}

/** 一昼夜九十秒：白天长，入夜点灯，天亮熄灯。返回 [夜色几成, 霞光几成] */
export function hourOf(t: number): [number, number] {
  const p = (t / 90) % 1, ramp = (a: number, b: number) => Math.max(0, Math.min(1, (p - a) / (b - a)));
  const night = ramp(0.56, 0.68) * (1 - ramp(0.9, 0.99));
  const glow = Math.max(0, 1 - Math.abs(p - 0.57) / 0.09) * 0.9 + Math.max(0, 1 - Math.abs(p - 0.97) / 0.05) * 0.5;
  return [night, Math.min(1, glow)];
}

export interface Shot { g: Ctx; w: number; h: number; cam: Cam; t: number; color: string; foe?: string; plate: Plate; old?: Plate; mix: number; scratch: [HTMLCanvasElement, Ctx]; n: number; burst?: { x: number; y: number; t: number } }
const WX = WORLD.w / 2, HY = WORLD.h / 2;
export function draw(S: Shot, L: Look, F: Life) {
  const { g, w, h, cam, t } = S, z = cam.z, X = (x: number) => (x - cam.x) * z + w / 2, Y = (y: number) => (y - cam.y) * z + h / 2;
  const [night, dusk] = hourOf(t), seen = (x: number, y: number, r = 0.1) => X(x + r) > 0 && X(x - r) < w && Y(y + r) > 0 && Y(y - r) < h;
  const plate = (p: Plate, src: HTMLCanvasElement) => g.drawImage(src, X(-WX), Y(-HY), 2 * WX * z, 2 * HY * z), sm = L.month;
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  if (S.old && S.mix < 1) { plate(S.old, S.old.base); g.globalAlpha = S.mix; }
  plate(S.plate, S.plate.base); g.globalAlpha = 1;

  // 水光
  if (S.plate.hasWater && !(isSnow(sm) && sm !== 10)) {
    const [c, k] = S.scratch, W = c.width, H = c.height, q = W / w, k0 = (z * q) / 240, rp = ripples();
    // 水纹隔一帧算一次就够
    if (S.n % 2 === 0) {
    k.globalCompositeOperation = 'source-over'; k.clearRect(0, 0, W, H);
    for (const [v, a, s] of [[1, 0.9, 1], [1.7, 0.55, 1.5]] as const) { // 两层水纹一快一慢
      const pw = 96 * k0 * s, ph = 64 * k0 * s, ox = (((-t * 9 * v * k0 + X(0) * q) % pw) - pw) % pw, oy = (((t * 5 * v * k0 + Y(0) * q) % ph) - ph) % ph;
      k.globalAlpha = a; for (let x = ox; x < W; x += pw) for (let y = oy; y < H; y += ph) k.drawImage(rp, x, y, pw, ph);
    }
    k.globalAlpha = 1; k.globalCompositeOperation = 'destination-in'; k.drawImage(S.plate.water, X(-WX) * q, Y(-HY) * q, 2 * WX * z * q, 2 * HY * z * q);
    }
    g.globalAlpha = 0.75; g.drawImage(c, 0, 0, w, h); g.globalAlpha = 1;
  }

  // 人和牲口：按远近排好再画
  const items: { y: number; go: () => void }[] = [];
  const body = (name: string, x: number, y: number, flip: boolean, step: number, tilt = 0, lift = 0) => {
    const hh = (TALL[name] ?? 0.05) * z, im = sprite(name, hh);
    if (!im) return;
    const iw = im.width, ih = im.height;
    g.save(); g.translate(X(x), Y(y));
    if (!name.startsWith('boat')) { g.globalAlpha = 0.2 * (1 - night * 0.6); g.fillStyle = '#2A2010'; g.beginPath(); g.ellipse(0, 0, iw * 0.34, ih * 0.07, 0, 0, 7); g.fill(); g.globalAlpha = 1; }
    if (flip) g.scale(-1, 1);
    if (tilt) g.rotate(tilt);
    if (step && LEGS.test(name) && ih > 7) { // 迈步：腿那一截收拢、张开
      const cut = Math.round(ih * 0.66), sq = 0.42 + 0.58 * Math.abs(Math.cos(step)), up = Math.abs(Math.sin(step)) * ih * 0.03;
      g.drawImage(im, 0, cut, iw, ih - cut, (-iw / 2) * sq, -(ih - cut), iw * sq, ih - cut);
      g.drawImage(im, 0, 0, iw, cut + 1, -iw / 2, -ih + up - lift, iw, cut + 1);
    } else g.drawImage(im, -iw / 2, -ih - lift - (step ? Math.abs(Math.sin(step)) * ih * 0.035 : 0));
    g.restore();
  };
  for (const a of F.walks) {
    if (a.day && night > 0.75) continue;
    a.spr.forEach((s, i) => {
      const len = a.P.len, raw = t * a.spd + a.off * a.spd - i * (a.gap ?? 0.05);
      let d: number, back = false;
      if (a.loop) d = ((raw % len) + len) % len; else { const u = ((raw % (2 * len)) + 2 * len) % (2 * len); back = u > len; d = back ? 2 * len - u : u; }
      const [x, y, dx] = on(a.P, d);
      if (seen(x, y)) items.push({ y, go: () => body(s, x, y, back ? dx < 0 : dx > 0, (t + i * 0.13) * 6.2 + 0.001) });
    });
  }
  for (const a of F.stands) {
    if (a.k === 'bend' && night > 0.6) continue;
    let { x, y } = a, flip = a.flip, step = 0, tilt = 0, lift = 0;
    const u = t + a.off;
    if (a.k === 'bend') tilt = Math.sin(u * 2.1) * 0.09 - 0.03;
    else if (a.k === 'bob') { tilt = a.spr.startsWith('boat') ? Math.sin(u * 1.1) * 0.03 : 0; lift = a.spr.startsWith('boat') ? Math.sin(u * 1.4) * 0.006 * z : Math.abs(Math.sin(u * 1.5)) * 0.002 * z; }
    else if (a.k === 'graze') { // 走几步、停一停
      const c = 26, p = (u % c) / c, s = p < 0.3 ? 0 : p < 0.5 ? (p - 0.3) * 5 : p < 0.8 ? 1 : (1 - p) * 5;
      x += (s - 0.5) * 2 * a.r!; y += Math.sin(s * 3) * 0.012; const moving = (p > 0.3 && p < 0.5) || p > 0.8; step = moving ? u * 6 : 0; flip = p < 0.65 ? true : false; tilt = moving ? 0 : Math.sin(u * 0.9) * 0.015;
    }
    if (seen(x, y)) items.push({ y, go: () => body(a.spr, x, y, flip, step, tilt, lift) });
  }
  items.sort((a, b) => a.y - b.y).forEach((o) => o.go());

  // 旗
  for (const f of F.flags) {
    if (!seen(f.x, f.y)) continue;
    const x = X(f.x), y = Y(f.y), hh = f.h * z, fw = hh * 0.62, fh = hh * 0.34, u = t * 3 + f.x * 9;
    g.strokeStyle = '#3A2A1A'; g.lineWidth = Math.max(0.7, hh * 0.028); g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - hh); g.stroke();
    g.fillStyle = f.foe ? S.foe ?? '#7A2A20' : S.color; g.beginPath(); g.moveTo(x, y - hh);
    for (let i = 1; i <= 6; i++) g.lineTo(x + (fw * i) / 6, y - hh + Math.sin(u + i * 0.9) * fh * 0.13 * (i / 4));
    for (let i = 6; i >= 0; i--) g.lineTo(x + (fw * i) / 6, y - hh + fh * (1 - i * 0.03) + Math.sin(u + i * 0.9 + 0.4) * fh * 0.13 * (i / 4));
    g.closePath(); g.fill(); g.lineWidth = Math.max(0.4, hh * 0.012); g.strokeStyle = 'rgba(30,20,10,.75)'; g.stroke();
  }

  // 炊烟
  const dot = (x: number, y: number, r: number, c: string, a: number) => { if (a > 0.004) { g.globalAlpha = a; g.drawImage(soft(c), x - r, y - r, r * 2, r * 2); } };
  for (const p of F.puffs) {
    if (!seen(p.x, p.y, 0.3)) continue;
    const N = p.dark ? 16 : 6;
    for (let i = 0; i < N; i++) { const u = ((t + p.off) / 6.5 + i / N) % 1, k = p.k; dot(X(p.x + u * 0.055 * k + Math.sin(u * 5 + p.off) * 0.006 * k), Y(p.y - u * 0.13 * k), (0.009 + u * 0.034) * k * z, p.dark ? '34,28,24' : '250,246,236', Math.sin(Math.min(1, u * 3) * 1.57) * (1 - u) * 0.85); }
  }
  if (F.work) for (let i = 0; i < 5; i++) { const u = (t / 1.8 + i / 5) % 1, x = F.work.x + (i / 4 - 0.5) * F.work.w; dot(X(x + Math.sin(i * 7) * 0.02), Y(F.work.y - u * 0.035), (0.008 + u * 0.018) * z, '214,188,140', (1 - u) * 0.45); }
  if (S.burst) { // 落成：一圈金光带些尘土
    const u = (t - S.burst.t) / 1.6;
    if (u >= 0 && u < 1) for (let i = 0; i < 22; i++) { const a = (i / 22) * 6.283, d = 0.1 + u * 0.42; dot(X(S.burst.x + Math.cos(a) * d), Y(S.burst.y + Math.sin(a) * d * 0.6 - u * 0.05), (0.018 + u * 0.03) * z, i % 3 ? '255,214,120' : '220,196,150', (1 - u) * 0.8); }
  }
  g.globalAlpha = 1;

  // 云影
  if (night < 0.95 && !(F.wet === 'rain')) for (let i = 0; i < 3; i++) { const u = ((t / (70 + i * 16) + i * 0.37) % 1) * 5.4 - 2.7, y = [-0.5, 0.25, 0.7][i]; if (!seen(u, y, 0.8)) continue; g.globalAlpha = 0.2 * (1 - night); g.drawImage(cloud(), X(u - 0.8), Y(y - 0.32), 1.6 * z, 0.64 * z); }
  g.globalCompositeOperation = 'multiply';
  // 霞光、夜色
  if (dusk > 0) { g.globalAlpha = dusk * 0.5; g.fillStyle = '#FFC08A'; g.fillRect(0, 0, w, h); }
  if (night > 0) { g.globalAlpha = night * 0.84; g.fillStyle = '#4E64A6'; g.fillRect(0, 0, w, h); }
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  // 火
  for (const q of F.fires) if (seen(q.x, q.y)) { const f = 0.75 + 0.25 * Math.sin(t * 11 + q.off * 4), R = q.k * z * (0.9 + 0.2 * f), x = X(q.x), y = Y(q.y); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.55 * f; g.drawImage(soft('255,120,40'), x - R, y - R, R * 2, R * 2); g.globalAlpha = 0.9 * f; g.drawImage(soft('255,214,120'), x - R * 0.35, y - R * 0.5, R * 0.7, R); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
  // 灯
  if (night > 0.12) {
    g.globalCompositeOperation = 'lighter';
    const c = soft('255,170,70'), c2 = soft('255,232,170');
    for (const q of F.glows) { if (!seen(q.x, q.y)) continue; const on1 = Math.max(0, Math.min(1, (night - 0.12 - (q.off / 9) * 0.5) * 4)), f = on1 * (0.86 + 0.14 * Math.sin(t * 7 + q.off * 5)), R = q.k * 1.35 * z, r2 = q.k * 0.26 * z, x = X(q.x), y = Y(q.y); g.globalAlpha = f * 0.42; g.drawImage(c, x - R, y - R * 0.75, R * 2, R * 1.5); g.globalAlpha = f * 0.95; g.drawImage(c2, x - r2, y - r2, r2 * 2, r2 * 2); }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }
  // 鸟
  if (night < 0.3 && F.wet !== 'snow' && F.wet !== 'rain') {
    const u = (t / 34) % 1;
    if (u < 0.55) for (let i = 0; i < 6; i++) { const x = X(2.2 - u * 8 + (i % 3) * 0.05 + i * 0.03), y = Y(-0.45 + u * 0.5 + (i % 2 ? 1 : -1) * i * 0.018), s = 0.013 * z, f = Math.sin(t * 9 + i) * 0.6; g.strokeStyle = 'rgba(40,34,28,.8)'; g.lineWidth = Math.max(0.6, 0.0032 * z); g.beginPath(); g.moveTo(x - s, y - s * f); g.quadraticCurveTo(x - s * 0.4, y - s * 0.5, x, y); g.quadraticCurveTo(x + s * 0.4, y - s * 0.5, x + s, y - s * f); g.stroke(); }
  }
  // 雨雪花叶
  if (F.wet) {
    const K = F.wet, N = Math.round((K === 'snow' ? 90 : K === 'rain' ? 80 : 12) * Math.min(1.6, (w * h) / 90000)), fr = (v: number) => v - Math.floor(v);
    const u0 = Math.sqrt(w * h) / 300;
    for (let i = 0; i < N; i++) {
      const a = fr(i * 0.61803), b = fr(i * 0.38197 + 0.13), c = fr(i * 0.7548);
      if (K === 'snow') { const v = 0.05 + c * 0.05, x = fr(a + t * 0.012 + Math.sin(t * 0.8 + i) * 0.006) * w, y = fr(b + t * v) * h, r = (0.5 + c * 1) * u0; g.globalAlpha = 0.5 + c * 0.4; g.fillStyle = '#FFFFFF'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
      else if (K === 'rain') { const x = fr(a - t * 0.12) * (w * 1.1), y = fr(b + t * (1.1 + c * 0.5)) * h, l = (8 + c * 8) * u0; g.globalAlpha = 0.28; g.strokeStyle = '#E6EEF4'; g.lineWidth = 0.9 * u0; g.beginPath(); g.moveTo(x, y); g.lineTo(x - l * 0.2, y + l); g.stroke(); }
      else { const x = fr(a - t * (0.014 + c * 0.012)) * w, y = fr(b + t * (0.02 + c * 0.02)) * h, r = (1.1 + c * 1) * u0; g.save(); g.globalAlpha = 0.85; g.translate(x, y); g.rotate(t * (0.6 + c) + i); g.fillStyle = K === 'petal' ? '#F2C3C6' : ['#D0762C', '#C9972F', '#B4502A'][i % 3]; g.beginPath(); g.ellipse(0, 0, r, r * 0.5, 0, 0, 7); g.fill(); g.restore(); }
    }
    g.globalAlpha = 1;
    if (K === 'rain') { g.globalCompositeOperation = 'multiply'; g.globalAlpha = 0.35; g.fillStyle = '#9FB0BE'; g.fillRect(0, 0, w, h); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
  }
}
export const centerOf = (L: Look['work']): Pt => (!L ? [0, 0] : L.bld && SLOTS[L.bld] ? SLOTS[L.bld]!.at : POS[L.tile] ?? [0, 0]);

