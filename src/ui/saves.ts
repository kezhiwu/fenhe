// 存档：当前棋局（继续）、每季自动存档（最近 5 季，循环覆盖）、3 个手动档；教学局另放一处，和正式的存档互不相干。
// 开机时把当前棋局和目录读进内存，之后界面随取随有；写盘一律在后台：压缩、排队，不卡画面。
// 写不进去会告诉玩家（onTrouble）；当前棋局坏了就退回最近的自动存档。
import { ensureEstates } from '../engine/estates';
import { widenWorld } from '../engine/game';
import { tidy } from '../engine/tidy';
import { ensureTrade } from '../engine/trade';
import type { Counsel, GameState } from '../engine/types';
import { type Data, openLocal, openStore, type Store } from './store';

const CUR = 'fenhe-rt-cur', META = 'fenhe-rt-saves', TEACH = 'fenhe-teach';
export const AUTO_N = 5;
export const SLOT_N = 3;
const LAZY = 700; // 接连下令时攒一攒再写（毫秒）

export interface SaveMeta { key: string; turn: number; t0: number; scenario: string; player: string; fac: string; seed: number; at: number; kind: 'auto' | 'slot'; n: number }
interface Meta { auto: SaveMeta[]; slots: (SaveMeta | null)[] }

/** 修补旧档、校验版本；认不得的返回 null */
export function revive(st: GameState | null): GameState | null {
  if (!st || st.version !== 6) return null;
  widenWorld(st); // v2.0 天下全图以前的存档补上新地方
  ensureTrade(st); // v1.1 以前的存档补上特产和古迹
  for (const F of Object.values(st.facs)) ensureEstates(st, F); // v1.0 以前的存档补上世家豪族
  const old = st as GameState & { counsel?: Counsel }; // v1.8 以前一季只有一策
  if (old.counsel) { st.counsels = [old.counsel]; delete old.counsel; }
  for (const F of Object.values(st.facs)) delete (F as { fronts?: unknown }).fronts; // v2.0 起没有方面军
  if (typeof st.tutorial === 'number') delete st.tutorial; // v3.1 以前的教程只记一个步数，那是一局正式的棋
  tidy(st); // 旧档里对不上号的主将、太守、官职接好
  return st;
}

// —— 压缩：九百 KB 的棋局压到一百多 KB ——
const canZip = typeof CompressionStream !== 'undefined' && typeof DecompressionStream !== 'undefined';
const through = (b: BlobPart, t: ReadableWritablePair<Uint8Array, BufferSource>) => new Response(new Blob([b]).stream().pipeThrough(t));
export async function pack(st: GameState): Promise<Data> {
  const s = JSON.stringify(st); // 这一步必须当场做完：棋局会接着往下走
  if (!canZip) return s;
  return new Uint8Array(await through(s, new CompressionStream('gzip')).arrayBuffer());
}
export async function unpack(d: Data | null): Promise<GameState | null> {
  if (!d) return null;
  try { return revive(JSON.parse(typeof d === 'string' ? d : await through(d as BlobPart, new DecompressionStream('gzip')).text()) as GameState); } catch { return null; }
}

let store: Store;
let meta: Meta = { auto: [], slots: [] };
let cur: GameState | null = null;

// —— 写盘排队，一件一件来；出了岔子告诉玩家 ——
let queue: Promise<unknown> = Promise.resolve();
let trouble: ((bad: boolean) => void) | null = null, bad = false;
/** 存档写不进去（或又写得进去了）时叫一声 */
export function onTrouble(f: ((bad: boolean) => void) | null) { trouble = f; if (f && bad) f(true); }
function write(job: () => Promise<void>): Promise<boolean> {
  const p = queue.then(job).then(() => true, (e) => { console.warn('存档写入失败', e); return false; });
  queue = p;
  void p.then((ok) => { if (bad === ok) { bad = !ok; trouble?.(bad); } });
  return p;
}
const writeMeta = () => write(() => store.set(META, JSON.stringify(meta)));

/** 开机读一次：目录和当前棋局。从前存在 localStorage 里的搬过来 */
export async function openSaves(s?: Store) {
  store = s ?? await openStore();
  if (store.kind !== 'local') await moveOld();
  try {
    const m = JSON.parse(((await store.get(META)) as string) ?? '') as Meta;
    if (Array.isArray(m?.auto) && Array.isArray(m.slots)) meta = m;
  } catch { /* 还没有存档，或目录坏了 */ }
  const raw = await store.get(CUR).catch(() => null);
  cur = await unpack(raw);
  if (raw && !cur) for (const a of listSaves().auto) if ((cur = await loadSave(a))) break; // 当前棋局坏了，退回最近一季
  taught = await unpack(await store.get(TEACH).catch(() => null));
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => { if (document.hidden) void flush(true); });
    window.addEventListener('pagehide', () => void flush(true));
  }
}
async function moveOld() {
  if (typeof localStorage === 'undefined') return;
  try {
    const old = openLocal(), keys = Object.keys(localStorage).filter((k) => /^fenhe-rt-/.test(k));
    if (!old || !keys.length) return;
    for (const k of keys) { const v = await old.get(k); if (v !== null && (await store.get(k)) === null) await store.set(k, v); }
    for (const k of keys) await old.del(k);
  } catch { /* 搬不动就留在原处，下次再搬 */ }
}

// —— 当前棋局 ——
export const loadCurrent = () => cur;
let want: (() => GameState | null) | null = null, timer = 0;
/** 记下当前棋局。get 到真要写的时候才取，写进去的总是最新的样子；null 是放弃本局 */
export function saveCurrent(get: (() => GameState | null) | null) {
  want = get ?? (() => null);
  cur = get ? get() : null;
  if (typeof document !== 'undefined' && document.hidden) { void flush(true); return; }
  timer ||= setTimeout(flush, LAZY) as unknown as number;
}
/** 立刻写盘。hurry：要切出去了，来不及压缩，原样写 */
export async function flush(hurry = false): Promise<boolean> {
  clearTimeout(timer); timer = 0;
  if (!want) { await queue; return !bad; }
  const st = want();
  want = null; cur = st;
  if (!st) return write(() => store.del(CUR));
  const data = hurry === true ? JSON.stringify(st) : pack(st);
  return write(async () => store.set(CUR, await data));
}

// —— 教学局 ——
let taught: GameState | null = null;
export const loadTeach = () => taught;
/** 记下教学局。只在翻到下一步、停表的时候叫，不必攒着；null 是学完了、不要了 */
export function saveTeach(st: GameState | null): Promise<boolean> {
  taught = st;
  const data = st && (typeof document !== 'undefined' && document.hidden ? JSON.stringify(st) : pack(st));
  return write(async () => (data ? store.set(TEACH, await data) : store.del(TEACH)));
}

// —— 存档簿 ——
const metaOf = (st: GameState, key: string, kind: 'auto' | 'slot', n: number): SaveMeta => ({ key, turn: st.turn, t0: st.t0, scenario: st.scenario, player: st.player, fac: st.facs[st.player]?.name ?? '', seed: st.seed, at: Date.now(), kind, n });
const sameGame = (x: SaveMeta, st: GameState) => x.seed === st.seed && x.scenario === st.scenario && x.player === st.player && x.t0 === st.t0;
const put = (key: string, st: GameState) => { const data = pack(st); return write(async () => store.set(key, await data)); };

/** 每入新季存一份：回到上季就读这份。同一局同一季只留最新的一份 */
export async function autosave(st: GameState) {
  const same = meta.auto.find((x) => x.turn === st.turn && sameGame(x, st));
  const used = new Set(meta.auto.map((x) => x.n));
  const old = same ?? (meta.auto.length < AUTO_N ? null : meta.auto.reduce((a, b) => (a.at <= b.at ? a : b)));
  const n = old ? old.n : [...Array(AUTO_N).keys()].find((i) => !used.has(i))!;
  const key = `fenhe-rt-auto-${n}`, m = metaOf(st, key, 'auto', n);
  if (!(await put(key, st))) return;
  meta.auto = [m, ...meta.auto.filter((x) => x.n !== n)];
  await writeMeta();
}
export async function saveSlot(st: GameState, i: number) {
  const key = `fenhe-rt-slot-${i + 1}`, m = metaOf(st, key, 'slot', i);
  if (!(await put(key, st))) return false;
  meta.slots[i] = m;
  return writeMeta();
}
/** 读一份存档；读不出来（坏了、太旧）返回 null */
export async function loadSave(m: SaveMeta): Promise<GameState | null> {
  await queue;
  return unpack(await store.get(m.key).catch(() => null));
}
export async function deleteSave(m: SaveMeta) {
  if (m.kind === 'slot') meta.slots[m.n] = null;
  else meta.auto = meta.auto.filter((x) => x.key !== m.key);
  await write(() => store.del(m.key));
  await writeMeta();
}
export function listSaves(): Meta {
  return { auto: [...meta.auto].sort((a, b) => b.at - a.at), slots: Array.from({ length: SLOT_N }, (_, i) => meta.slots[i] ?? null) };
}
/** 本局的上一季存档（回到上季用）：同一局、季数比现在小的里最新的一份 */
export function prevSeason(st: GameState): SaveMeta | null {
  return listSaves().auto.filter((x) => sameGame(x, st) && x.turn < st.turn).sort((a, b) => b.turn - a.turn)[0] ?? null;
}
