// 存档：当前棋局（继续）、每季自动存档（最近 5 季，循环覆盖）、3 个手动档。
// 存在 localStorage；浏览器支持 CompressionStream 时先 gzip 再转 base64，一档约 80 KB（原文约 300 KB）。
import { ensureEstates } from '../engine/estates';
import { widenWorld } from '../engine/game';
import { ensureTrade } from '../engine/trade';
import type { Counsel, GameState } from '../engine/types';

export const CUR_KEY = 'shanhe-greybox-save-v6';
const META_KEY = 'fenhe-saves';
export const AUTO_N = 5;
export const SLOT_N = 3;

export interface SaveMeta { key: string; turn: number; t0: number; scenario: string; player: string; fac: string; seed: number; at: number; kind: 'auto' | 'slot'; n: number }
interface Meta { auto: SaveMeta[]; slots: (SaveMeta | null)[] }

function readMeta(): Meta {
  try {
    const m = JSON.parse(localStorage.getItem(META_KEY) ?? '') as Meta;
    if (m && Array.isArray(m.auto) && Array.isArray(m.slots)) return m;
  } catch { /* 没有或坏了 */ }
  return { auto: [], slots: Array(SLOT_N).fill(null) };
}
function writeMeta(m: Meta) { try { localStorage.setItem(META_KEY, JSON.stringify(m)); } catch { /* 满了 */ } }

/** 修补旧档、校验版本 */
export function revive(st: GameState | null): GameState | null {
  if (!st || st.version !== 6) return null;
  widenWorld(st); // v2.0 天下全图以前的存档补上新地方
  ensureTrade(st); // v1.1 以前的存档补上特产和古迹
  for (const F of Object.values(st.facs)) ensureEstates(st, F); // v1.0 以前的存档补上世家豪族
  const old = st as GameState & { counsel?: Counsel }; // v1.8 以前一季只有一策
  if (old.counsel) { st.counsels = [old.counsel]; delete old.counsel; }
  for (const F of Object.values(st.facs)) delete (F as { fronts?: unknown }).fronts; // v2.0 起没有方面军
  return st;
}

// —— 压缩 ——
const canZip = typeof CompressionStream !== 'undefined' && typeof DecompressionStream !== 'undefined';
async function zip(s: string): Promise<string> {
  if (!canZip) return s;
  const buf = await new Response(new Blob([s]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
  const b = new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < b.length; i += 0x8000) bin += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return 'gz:' + btoa(bin);
}
async function unzip(s: string): Promise<string> {
  if (!s.startsWith('gz:')) return s;
  const bin = atob(s.slice(3));
  const b = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i);
  return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
}

// —— 当前棋局：每次改动同步写，读也同步（开始界面要马上知道有没有可继续的局）——
export function loadCurrent(): GameState | null {
  try { const s = localStorage.getItem(CUR_KEY); return s ? revive(JSON.parse(s) as GameState) : null; } catch { return null; }
}
export function saveCurrent(st: GameState | null) {
  try { st ? localStorage.setItem(CUR_KEY, JSON.stringify(st)) : localStorage.removeItem(CUR_KEY); } catch { /* 无痕模式或满了 */ }
}

const metaOf = (st: GameState, key: string, kind: 'auto' | 'slot', n: number): SaveMeta => ({ key, turn: st.turn, t0: st.t0, scenario: st.scenario, player: st.player, fac: st.facs[st.player]?.name ?? '', seed: st.seed, at: Date.now(), kind, n });
const sameGame = (x: SaveMeta, st: GameState) => x.seed === st.seed && x.scenario === st.scenario && x.player === st.player && x.t0 === st.t0;

async function put(key: string, st: GameState) {
  const data = await zip(JSON.stringify(st));
  try { localStorage.setItem(key, data); return true; } catch { return false; }
}

/** 按“下一季”前存一份：回到上季就读这份。同一局同一季只留最新的一份 */
export async function autosave(st: GameState) {
  const m = readMeta();
  // 同一局（种子+剧本+势力）同一季的旧档先去掉
  const same = m.auto.findIndex((x) => x.turn === st.turn && sameGame(x, st));
  let n: number;
  if (same >= 0) { n = m.auto[same].n; m.auto.splice(same, 1); }
  else if (m.auto.length < AUTO_N) { const used = new Set(m.auto.map((x) => x.n)); n = [...Array(AUTO_N).keys()].find((i) => !used.has(i))!; }
  else { const old = m.auto.reduce((a, b) => (a.at <= b.at ? a : b)); n = old.n; m.auto = m.auto.filter((x) => x !== old); }
  const key = `fenhe-auto-${n}`;
  if (!(await put(key, st))) return;
  m.auto.unshift(metaOf(st, key, 'auto', n));
  writeMeta(m);
}

export async function saveSlot(st: GameState, i: number) {
  const key = `fenhe-slot-${i + 1}`;
  if (!(await put(key, st))) return false;
  const m = readMeta();
  m.slots[i] = metaOf(st, key, 'slot', i);
  writeMeta(m);
  return true;
}

export async function loadSave(meta: SaveMeta): Promise<GameState | null> {
  try {
    const s = localStorage.getItem(meta.key);
    return s ? revive(JSON.parse(await unzip(s)) as GameState) : null;
  } catch { return null; }
}

export function deleteSave(meta: SaveMeta) {
  const m = readMeta();
  try { localStorage.removeItem(meta.key); } catch { /* */ }
  if (meta.kind === 'slot') m.slots[meta.n] = null;
  else m.auto = m.auto.filter((x) => x.key !== meta.key);
  writeMeta(m);
}

export function listSaves(): Meta {
  const m = readMeta();
  m.auto.sort((a, b) => b.at - a.at);
  while (m.slots.length < SLOT_N) m.slots.push(null);
  return m;
}

/** 本局的上一季存档（回到上季用）：同一局、季数比现在小的里最新的一份 */
export function prevSeason(st: GameState): SaveMeta | null {
  return listSaves().auto.filter((x) => sameGame(x, st) && x.turn < st.turn).sort((a, b) => b.turn - a.turn)[0] ?? null;
}
