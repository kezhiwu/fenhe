// 城池画面里不动的那一层：铺地、修路、摆贴图、种树、按月份调色。月份、等级、工期有变才重画一次。
import type { BldId, County } from '../../engine/core/types';
import { BIG, CELL, cityTile, CV, groundOf, GROVES, isSnow, landTile, POS, RATIO, ROADS, seeded, sizeOf, SLOT_W, SLOTS, smooth, type Style, WORLD } from './layout';
import { AT, MASK, SPR, WATER } from './tiles.gen';

// —— 载图 ——
const bank = new Map<string, HTMLImageElement>(), waits = new Map<string, Promise<void>>();
export const pic = (f: string) => bank.get(f);
/** 载入一批贴图；载不到的当没有，不挡住别的 */
export function load(files: Iterable<string>): Promise<unknown> {
  return Promise.all([...new Set(files)].map((f) => {
    let w = waits.get(f);
    if (!w) {
      w = new Promise<void>((ok) => {
        const im = new Image();
        im.onload = () => { bank.set(f, im); ok(); };
        im.onerror = () => { waits.delete(f); ok(); };
        im.src = `tiles/${f}.webp`;
      });
      waits.set(f, w);
    }
    return w;
  }));
}

export interface Look {
  id: string; month: number; style: Style; tier: number; ground: 'grass' | 'dry' | 'sand'; zhou: string;
  /** 城外六块地（下标 0 空着） */
  land: { t: County['tiles'][number]['t']; imp?: string; lvl: number }[];
  blds: Partial<Record<BldId, number>>;
  /** 正在修的：修的是哪块地、修成以后的样子、修到几成（分成十二格，免得天天重画） */
  work?: { tile: number; imp?: string; lvl?: number; bld?: BldId; p: number };
}
export function lookOf(c: County, month: number, style: Style, tier: number, prog: number): Look {
  const q = c.queue[0]?.target;
  const work = !q ? undefined : q.kind === 'imp' ? { tile: q.tile, imp: q.imp, lvl: (c.tiles[q.tile].imp === q.imp ? c.tiles[q.tile].lvl : 0) + 1, p: Math.floor(prog * 12) / 12 } : { tile: 0, bld: q.kind === 'bld' ? q.b : undefined, p: 0 };
  return { id: c.id, month, style, tier, ground: groundOf(c), zhou: c.zhou, land: c.tiles.map((t) => ({ t: t.t, imp: t.imp, lvl: t.lvl })), blds: { ...c.blds }, work };
}
/** 一共用到哪几张大图 */
export function filesOf(L: Look): string[] {
  const f = [`g_${L.ground}`, 'g_road', 'life', 'water', 'bld', AT[cityTile(L.style, L.tier)][0]];
  for (let i = 1; i < 7; i++) { f.push(AT[landTile(L.land[i].t, L.land[i].imp, L.land[i].lvl, L.month, L.zhou)][0]); if (L.work?.tile === i) f.push(AT[landTile(L.land[i].t, L.work.imp, L.work.lvl!, L.month, L.zhou)][0]); }
  return f;
}

type Ctx = CanvasRenderingContext2D;
export function canvas(w: number, h: number): [HTMLCanvasElement, Ctx] {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
  const g = c.getContext('2d')!;
  g.imageSmoothingQuality = 'high';
  return [c, g];
}

/** 按月份调色：冬天盖雪，春天发嫩，秋天转黄。只在已画好的像素上叠颜色，不逐点算 */
function tint(g: Ctx, w: number, h: number, m: number, k: number) {
  const lay = (op: GlobalCompositeOperation, c: string, a: number) => { g.globalCompositeOperation = op; g.globalAlpha = a; g.fillStyle = c; g.fillRect(0, 0, w, h); };
  if (isSnow(m)) {
    const s = m === 10 ? 0.7 : 1;
    lay('saturation', '#808080', 0.72 * s * k); lay('color-dodge', '#6E7176', 0.8 * s * k); lay('soft-light', '#DCE6F2', 0.5 * s * k);
  } else if (m <= 2) lay('soft-light', '#EFF3A8', 0.34 * k);
  else if (m <= 5) lay('soft-light', '#7FA04A', 0.16 * k);
  else { const a = [0.06, 0.14, 0.24, 0.3][m - 6]; lay('color', '#C39A4C', a * k); lay('soft-light', '#E0B468', a * 0.6 * k); }
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
}

export interface Plate { base: HTMLCanvasElement; water: HTMLCanvasElement; hasWater: boolean; s: number }
/** 画出整幅底图。s 是“一块地宽”合多少像素。一步一步画，中间让出来，换月时界面不卡 */
export function* paint(L: Look, s: number): Generator<void, Plate> {
  const W = WORLD.w * s, H = WORLD.h * s, r = seeded(L.id), m = L.month;
  const [base, g] = canvas(W, H), [water, wg] = canvas(W / 2, H / 2), [tmp, tg] = canvas(sizeOf(0) * s, sizeOf(0) * s * RATIO);
  let wet = false;
  const X = (x: number) => (x + WORLD.w / 2) * s, Y = (y: number) => (y + WORLD.h / 2) * s;
  // 铺地
  const gr = pic(`g_${L.ground}`);
  g.fillStyle = { grass: '#A3AC52', dry: '#C2AE5C', sand: '#E0BF7C' }[L.ground]; g.fillRect(0, 0, W, H);
  if (gr) { const k = (s * CELL) / gr.width; g.save(); g.scale(k, k); g.fillStyle = g.createPattern(gr, 'repeat')!; g.fillRect(0, 0, W / k, H / k); g.restore(); }
  for (let i = 0; i < 9; i++) { // 大片的深浅，免得看出是平铺的
    const x = r() * W, y = r() * H, R = (0.35 + r() * 0.4) * s, G = g.createRadialGradient(x, y, 0, x, y, R), c = i % 2 ? '70,84,30' : '226,196,110';
    G.addColorStop(0, `rgba(${c},.2)`); G.addColorStop(1, `rgba(${c},0)`); g.fillStyle = G; g.fillRect(x - R, y - R, R * 2, R * 2);
  }
  yield;
  // 大路：一脚一脚踩出来的，宽窄不匀，边上散着土
  const [way, yg] = canvas(W, H), rd = pic('g_road'), rr = seeded(L.id + 'road');
  const dab = (x: number, y: number, d: number) => { yg.beginPath(); yg.ellipse(X(x), Y(y), d * s, d * s * 0.62, 0, 0, 7); yg.fill(); };
  for (const o of ROADS) {
    const q = smooth(o.p);
    for (let i = 0; i < q.length - 1; i++) for (let k = 0; k < 5; k++) {
      const x = q[i][0] + ((q[i + 1][0] - q[i][0]) * k) / 5, y = q[i][1] + ((q[i + 1][1] - q[i][1]) * k) / 5;
      yg.globalAlpha = 0.5; dab(x + (rr() - 0.5) * 0.008, y + (rr() - 0.5) * 0.006, o.w * (0.44 + rr() * 0.22));
      if (rr() < 0.7) { yg.globalAlpha = 0.35; dab(x + (rr() - 0.5) * o.w * 1.7, y + (rr() - 0.5) * o.w * 1.3, 0.002 + rr() * 0.006); }
    }
  }
  yg.globalAlpha = 1; yg.globalCompositeOperation = 'source-in'; yg.fillStyle = '#DDBB76'; yg.fillRect(0, 0, W, H);
  if (rd) { const k = (s * CELL) / (rd.width * 3); yg.globalCompositeOperation = 'source-atop'; yg.save(); yg.scale(k, k); yg.fillStyle = yg.createPattern(rd, 'repeat')!; yg.fillRect(0, 0, W / k, H / k); yg.restore(); }
  g.globalAlpha = 0.93; g.drawImage(way, 0, 0); g.globalAlpha = 1; way.width = 0;
  yield;
  tint(g, W, H, m, 1);
  yield;

  /** 摆一块贴图；wipe 小于 1 时只露出左边一截（正在修） */
  const put = (name: string, cx: number, cy: number, size: number, shade: number, wipe = 1) => {
    const a = AT[name], im = a && pic(a[0]);
    if (!im) return;
    const w = size * s, h = w * RATIO, x = X(cx) - w / 2, y = Y(cy) - h * CV;
    tg.globalCompositeOperation = 'source-over'; tg.clearRect(0, 0, tmp.width, tmp.height);
    const cell = () => tg.drawImage(im, a[1], a[2], a[3], a[4], 0, 0, w, h);
    cell();
    if (shade > 0) { tint(tg, w, h, m, shade); tg.globalCompositeOperation = 'destination-in'; cell(); }
    if (wipe < 1) { const G = tg.createLinearGradient(0, 0, w, h * 0.3), p = 0.08 + wipe * 0.84; G.addColorStop(Math.max(0, p - 0.07), '#000'); G.addColorStop(Math.min(1, p + 0.07), 'transparent'); tg.globalCompositeOperation = 'destination-in'; tg.fillStyle = G; tg.fillRect(0, 0, w, h); }
    g.drawImage(tmp, 0, 0, w, h, x, y, w, h);
    wg.globalCompositeOperation = 'destination-out'; wg.drawImage(tmp, 0, 0, w, h, x / 2, y / 2, w / 2, h / 2);
    const k = WATER[name], wm = pic('water');
    if (k && wm && wipe >= 1) { wg.globalCompositeOperation = 'source-over'; wg.drawImage(wm, k[0], k[1], MASK[0], MASK[1], x / 2, y / 2, w / 2, h / 2); wet = true; }
  };
  const land = (i: number) => {
    const t = L.land[i], n = landTile(t.t, t.imp, t.lvl, m, L.zhou), own = /_(autumn|winter)$/.test(n);
    put(n, POS[i][0], POS[i][1], CELL, own ? (isSnow(m) ? 0.72 : 0) : 1);
    if (L.work?.tile === i && L.work.p > 0) { const n2 = landTile(t.t, L.work.imp, L.work.lvl!, m, L.zhou); put(n2, POS[i][0], POS[i][1], CELL, /_(autumn|winter)$/.test(n2) ? (isSnow(m) ? 0.72 : 0) : 1, L.work.p); }
  };
  const slot = (b: BldId, before: boolean) => {
    const o = SLOTS[b];
    if (!o || !!o.before !== before) return;
    if (L.work?.bld === b) put('bld_build', o.at[0], o.at[1], SLOT_W, 0.8);
    else if (L.blds[b]) put(`bld_${b}`, o.at[0], o.at[1], SLOT_W * (0.9 + 0.08 * L.blds[b]!), 0.8);
  };
  const ids = Object.keys(SLOTS) as BldId[];
  for (const i of [3, 2, 4, 1, 5, 6]) { land(i); yield; }
  for (const b of ids) slot(b, true);
  put(cityTile(L.style, L.tier), 0, 0, CELL * BIG, isSnow(m) ? 0.95 : 0.75);
  yield;
  for (const b of ids) slot(b, false);
  yield;
  // 种树
  const life = pic('life');
  if (life) {
    const fall = m >= 7 || m === 0, warm = L.style === 'thatch' || L.zhou === '交州' || L.zhou === '扬州' || L.zhou === '益州';
    const kinds = L.ground === 'sand' ? [3] : L.ground === 'dry' ? [1, 2] : warm ? [0, 1, 3, 4, 4] : [0, 1, 2, 2, 3];
    const some = L.ground === 'sand' ? 0.28 : L.ground === 'dry' ? 0.4 : 0.85;
    for (const [x, y] of [...GROVES].sort((a, b) => a[1] - b[1])) {
      const go = r() < some, k = kinds[Math.floor(r() * kinds.length)], sz = 0.8 + r() * 0.5, dx = (r() - 0.5) * 0.08, dy = (r() - 0.5) * 0.05;
      if (!go || ids.some((b) => (L.blds[b] || L.work?.bld === b) && Math.hypot(SLOTS[b]!.at[0] - x, (SLOTS[b]!.at[1] - y) * 1.6) < 0.24)) continue;
      const q = SPR[`tree${k + (fall ? 5 : 0)}`], h = 0.15 * sz * s, w = (h * q[2]) / q[3];
      tg.globalCompositeOperation = 'source-over'; tg.clearRect(0, 0, w + 2, h + 2); tg.drawImage(life, q[0], q[1], q[2], q[3], 0, 0, w, h);
      if (isSnow(m)) { tint(tg, w, h, m, 0.8); tg.globalCompositeOperation = 'destination-in'; tg.drawImage(life, q[0], q[1], q[2], q[3], 0, 0, w, h); }
      g.drawImage(tmp, 0, 0, w, h, X(x + dx) - w / 2, Y(y + dy) - h * 0.93, w, h);
    }
  }
  // 四角压暗一点，像旧画
  const V = g.createRadialGradient(W / 2, H / 2, H * 0.5, W / 2, H / 2, W * 0.62);
  V.addColorStop(0, 'rgba(60,40,16,0)'); V.addColorStop(1, 'rgba(60,40,16,.26)'); g.fillStyle = V; g.fillRect(0, 0, W, H);
  return { base, water, hasWater: wet, s };
}
