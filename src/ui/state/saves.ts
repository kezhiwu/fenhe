// 存档：当前棋局（继续）、每季自动存档（最近 5 季，循环覆盖）、3 个手动档；教学局另放一处，和正式的存档互不相干。
// 开机时把当前棋局和目录读进内存，之后界面随取随有。抄写分几帧做（packing.ts、live.ts），压缩、写盘在后台排队，不卡画面。
// 写不进去会告诉玩家（onTrouble）；当前棋局坏了，退回最近一份读得出的自动存档；目录坏了，照着各份存档重编。
import type { GameState } from '../../engine/core/types';
import { jot, LIVE, settle } from './live';
import { packSteps, unpack } from './packing';
import { type Data, openLocal, openStore, type Store } from './store';

const CUR = 'fenhe-rt-cur', META = 'fenhe-rt-saves', TEACH = 'fenhe-teach';
const AUTO_N = 5;
const SLOT_N = 3;
const LAZY = 700; // 接连下令时攒一攒再写（毫秒）

type Kind = 'auto' | 'slot';
export interface SaveMeta { key: string; turn: number; t0: number; scenario: string; player: string; fac: string; seed: number; at: number; kind: Kind; n: number }
interface Meta { auto: SaveMeta[]; slots: (SaveMeta | null)[] }
const keyOf = (kind: Kind, n: number) => (kind === 'auto' ? `fenhe-rt-auto-${n}` : `fenhe-rt-slot-${n + 1}`);
const metaOf = (st: GameState, kind: Kind, n: number): SaveMeta => ({ key: keyOf(kind, n), turn: st.turn, t0: st.t0, scenario: st.scenario, player: st.player, fac: st.facs[st.player]?.name ?? '', seed: st.seed, at: Date.now(), kind, n });
const sameGame = (x: { seed: number; scenario: string; player: string; t0: number }, st: GameState) => x.seed === st.seed && x.scenario === st.scenario && x.player === st.player && x.t0 === st.t0;

let store: Store;
let meta: Meta = { auto: [], slots: [] };

// —— 写盘：排着队一件一件来，出了岔子告诉玩家 ——
let queue: Promise<unknown> = Promise.resolve();
let trouble: ((bad: boolean) => void) | null = null, bad = false;
/** 存档写不进去（或又写得进去了）时叫一声 */
export function onTrouble(f: ((bad: boolean) => void) | null) { trouble = f; if (f && bad) f(true); }
async function told(p: Promise<void>): Promise<boolean> {
  const ok = await p.then(() => true, (e) => { console.warn('存档写入失败', e); return false; });
  if (bad === ok) { bad = !ok; trouble?.(bad); }
  return ok;
}
function write(job: () => Promise<void>): Promise<boolean> {
  const p = told(queue.then(job));
  queue = p;
  return p;
}
/** 抄一份、压好。分几帧抄；抄完以前要是下了令、换了局，余下的会先一口气抄完（live.ts） */
function copyOf(st: GameState): Promise<Data> {
  const p = new Promise<Data>((ok, no) => jot((function* () { try { ok(yield* packSteps(st)); } catch (e) { no(e); } })()));
  p.catch(() => {}); // 等轮到写盘时再报
  return p;
}
/** 只留最新一份的地方。hurry：要切出去了，来不及压缩和排队，原样写下去；先前慢的那份轮到时发现过时了，就不写了 */
function spot(key: string) {
  let n = 0, done = 0;
  return (st: GameState | null, hurry = false): Promise<boolean> => {
    const k = ++n, save = async (d: Data | null) => { if (k < done) return; done = k; await (d ? store.put({ [key]: d }) : store.del(key)); };
    if (hurry) return told(save(st && JSON.stringify(st)));
    const data = st && copyOf(st);
    return write(async () => save(data && (await data)));
  };
}

// —— 当前棋局 ——
const putCurrent = spot(CUR);
let cur: GameState | null = null;
let want: GameState | null | undefined, timer = 0; // want：等着写的；undefined 是没有，null 是要放弃本局
export const loadCurrent = () => cur;
/** 记下当前棋局；null 是放弃本局。攒一攒再写，写的时候取这一局最新的样子 */
export function saveCurrent(st: GameState | null) {
  want = cur = st;
  if (typeof document !== 'undefined' && document.hidden) { void flush(true); return; }
  timer ||= setTimeout(flush, LAZY) as unknown as number;
}
/** 钟走着的时候顺手存一次。要在一天的头上叫 */
export function keepCurrent(st: GameState) { cur = st; void putCurrent(st); }
/** 把等着写的立刻写下去，都写完了才算完 */
export async function flush(hurry = false): Promise<boolean> {
  clearTimeout(timer); timer = 0;
  if (want === undefined) { await queue; return !bad; }
  let st = want;
  want = undefined;
  if (st && LIVE.st && sameGame(LIVE.st, st)) { settle(); st = LIVE.st; }
  cur = st;
  return putCurrent(st, hurry === true);
}

// —— 教学局 ——
const putTeach = spot(TEACH);
let taught: GameState | null = null;
export const loadTeach = () => taught;
/** 记下教学局。只在翻到下一步、停表的时候叫，不必攒着；null 是学完了、不要了 */
export function saveTeach(st: GameState | null): Promise<boolean> {
  taught = st;
  return putTeach(st, typeof document !== 'undefined' && document.hidden);
}

// —— 存档簿 ——
/** 一份存档和目录一起写：要么都成，要么都不成 */
async function file(m: SaveMeta, data: Data, next: Meta) {
  await store.put({ [m.key]: data, [META]: JSON.stringify(next) });
  meta = next;
}
/** 每入新季存一份：回到上季就读这份。同一局同一季只留最新的一份 */
export function autosave(st: GameState): Promise<boolean> {
  const data = copyOf(st), of = (n: number) => metaOf(st, 'auto', n), draft = of(0);
  return write(async () => {
    const same = meta.auto.find((x) => x.turn === draft.turn && x.seed === draft.seed && x.scenario === draft.scenario && x.player === draft.player && x.t0 === draft.t0);
    const used = new Set(meta.auto.map((x) => x.n)), oldest = () => meta.auto.reduce((a, b) => (a.at <= b.at ? a : b)).n;
    const n = same ? same.n : meta.auto.length < AUTO_N ? [...Array(AUTO_N).keys()].find((i) => !used.has(i))! : oldest();
    const m = { ...draft, key: keyOf('auto', n), n };
    await file(m, await data, { ...meta, auto: [m, ...meta.auto.filter((x) => x.n !== n)] });
  });
}
export function saveSlot(st: GameState, i: number): Promise<boolean> {
  const data = copyOf(st), m = metaOf(st, 'slot', i);
  return write(async () => file(m, await data, { ...meta, slots: Array.from({ length: SLOT_N }, (_, k) => (k === i ? m : meta.slots[k] ?? null)) }));
}
/** 读一份存档；读不出来（坏了、太旧）返回 null */
export async function loadSave(m: SaveMeta): Promise<GameState | null> {
  await queue;
  return unpack(await store.get(m.key).catch(() => null));
}
export function deleteSave(m: SaveMeta): Promise<boolean> {
  return write(async () => {
    meta = { auto: meta.auto.filter((x) => x.key !== m.key), slots: meta.slots.map((x) => (x?.key === m.key ? null : x)) };
    await store.put({ [META]: JSON.stringify(meta) }); // 先从目录上划掉，再删
    await store.del(m.key);
  });
}
export function listSaves(): Meta {
  return { auto: [...meta.auto].sort((a, b) => b.at - a.at || b.turn - a.turn), slots: Array.from({ length: SLOT_N }, (_, i) => meta.slots[i] ?? null) };
}
/** 本局的上一季存档（回到上季用）：同一局、季数比现在小的里最新的一份 */
export function prevSeason(st: GameState): SaveMeta | null {
  return listSaves().auto.filter((x) => sameGame(x, st) && x.turn < st.turn).sort((a, b) => b.turn - a.turn)[0] ?? null;
}

// —— 开机 ——
/** 当前棋局读不出来时怎么办的：改用了哪一份自动存档；none 是一份能用的都没有；null 是没出事 */
let rescue: SaveMeta | 'none' | null = null;
/** 问一次就忘掉，免得回到主菜单又说一遍 */
export const takeRescue = () => { const r = rescue; rescue = null; return r; };
/** 开机读一次：目录和当前棋局。从前存在 localStorage 里的搬过来 */
export async function openSaves(s?: Store) {
  store = s ?? await openStore();
  if (store.kind !== 'local') await moveOld();
  meta = readMeta(await store.get(META).catch(() => null)) ?? (await recount());
  const raw = await store.get(CUR).catch(() => null);
  cur = await unpack(raw);
  rescue = null;
  if (raw && !cur) {
    rescue = 'none';
    for (const a of listSaves().auto) if ((cur = await loadSave(a))) { rescue = a; break; }
  }
  taught = await unpack(await store.get(TEACH).catch(() => null));
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => { if (document.hidden) void flush(true); });
    window.addEventListener('pagehide', () => void flush(true));
  }
}
function readMeta(raw: Data | null): Meta | null {
  try {
    const m = JSON.parse(raw as string) as Meta | null, ok = (x: SaveMeta | null) => !!x && typeof x.key === 'string' && typeof x.turn === 'number';
    return m && m.auto.every(ok) && m.slots.every((x) => x === null || ok(x)) ? m : null;
  } catch { return null; }
}
/** 目录没了或坏了：照着各份存档重编一本 */
async function recount(): Promise<Meta> {
  const look = async (kind: Kind, n: number) => { const st = await unpack(await store.get(keyOf(kind, n)).catch(() => null)); return st && metaOf(st, kind, n); };
  const all = async (kind: Kind, n: number) => { const L: (SaveMeta | null)[] = []; for (let i = 0; i < n; i++) L.push(await look(kind, i)); return L; };
  return { auto: (await all('auto', AUTO_N)).filter((x) => x !== null), slots: await all('slot', SLOT_N) };
}
async function moveOld() {
  if (typeof localStorage === 'undefined') return;
  try {
    const old = openLocal(), keys = Object.keys(localStorage).filter((k) => /^fenhe-rt-/.test(k));
    if (!old || !keys.length) return;
    for (const k of keys) { const v = await old.get(k); if (v !== null && (await store.get(k)) === null) await store.put({ [k]: v }); }
    for (const k of keys) await old.del(k);
  } catch { /* 搬不动就留在原处，下次再搬 */ }
}
