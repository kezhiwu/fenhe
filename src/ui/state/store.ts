// 存档放在哪里：iPhone 上写成文件（跟着系统备份走），网页上用 IndexedDB，都不行才退到 localStorage、内存。
// 上层（saves.ts）只管按名字存取，不用知道是哪一种。
import { NATIVE } from './native';

export type Data = Uint8Array | string;
export interface Store {
  readonly kind: 'file' | 'idb' | 'local' | 'memory';
  get(key: string): Promise<Data | null>;
  /** 几样一起写。网页上要么都成、要么都不成；别处按先后一样一样写。写不进去就抛错，由上层告诉玩家 */
  put(all: Record<string, Data>): Promise<void>;
  del(key: string): Promise<void>;
}

// —— 字节和 base64 互转 ——
function toB64(b: Uint8Array): string {
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}
function fromB64(s: string): Uint8Array {
  const bin = atob(s), b = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i);
  return b;
}

/** iPhone：每份存档一个文件。先写新的，再换掉旧的，写到一半断电也留着旧档 */
async function files(): Promise<Store> {
  const { Filesystem, Directory } = await import('@capacitor/filesystem');
  const directory = Directory.Library, path = (k: string) => `saves/${k}`;
  const read = async (k: string): Promise<Data | null> => {
    try {
      const { data } = await Filesystem.readFile({ directory, path: path(k) });
      const b = fromB64(data as string);
      return b[0] === 0x1f ? b : new TextDecoder().decode(b); // gzip 开头是 1f 8b
    } catch { return null; }
  };
  const save = async (k: string, v: Data) => {
    const data = toB64(typeof v === 'string' ? new TextEncoder().encode(v) : v);
    await Filesystem.writeFile({ directory, path: path(k + '.new'), data, recursive: true });
    try { await Filesystem.deleteFile({ directory, path: path(k) }); } catch { /* 头一次写 */ }
    await Filesystem.rename({ directory, from: path(k + '.new'), to: path(k) });
  };
  return {
    kind: 'file',
    get: async (k) => (await read(k)) ?? read(k + '.new'),
    put: async (all) => { for (const [k, v] of Object.entries(all)) await save(k, v); },
    del: async (k) => { for (const f of [k, k + '.new']) try { await Filesystem.deleteFile({ directory, path: path(f) }); } catch { /* 本来就没有 */ } },
  };
}

/** 网页：IndexedDB，容量比 localStorage 大得多，也不卡画面 */
async function idb(): Promise<Store | null> {
  const db = await new Promise<IDBDatabase | null>((ok) => {
    const late = setTimeout(() => ok(null), 3000); // 有的浏览器会一直不回话
    try {
      const q = indexedDB.open('fenhe', 1);
      q.onupgradeneeded = () => q.result.createObjectStore('saves');
      q.onsuccess = () => { clearTimeout(late); ok(q.result); };
      q.onerror = q.onblocked = () => { clearTimeout(late); ok(null); };
    } catch { clearTimeout(late); ok(null); }
  });
  if (!db) return null;
  const run = <T,>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>) => new Promise<T>((ok, no) => {
    const t = db.transaction('saves', mode), q = f(t.objectStore('saves'));
    if (mode === 'readwrite') t.commit?.(); // 不等回话就交：网页正在关掉时，不这样会整笔作废
    t.oncomplete = () => ok(q.result);
    t.onerror = t.onabort = () => no(t.error ?? new Error('IndexedDB'));
  });
  void navigator.storage?.persist?.().catch(() => false); // 请浏览器别随手清掉
  return {
    kind: 'idb',
    get: async (k) => ((await run('readonly', (s) => s.get(k))) as Data | undefined) ?? null,
    put: async (all) => { await run('readwrite', (s) => Object.entries(all).map(([k, v]) => s.put(v, k)).pop()!); },
    del: async (k) => { await run('readwrite', (s) => s.delete(k)); },
  };
}

/** 从前的存法，也是最后的退路：只有 5 MB 左右 */
export function openLocal(): Store | null {
  try { localStorage.setItem('fenhe-probe', '1'); localStorage.removeItem('fenhe-probe'); } catch { return null; }
  return {
    kind: 'local',
    get: async (k) => { const s = localStorage.getItem(k); return s?.startsWith('gz:') ? fromB64(s.slice(3)) : s; },
    put: async (all) => { for (const [k, v] of Object.entries(all)) localStorage.setItem(k, typeof v === 'string' ? v : 'gz:' + toB64(v)); },
    del: async (k) => localStorage.removeItem(k),
  };
}

export function memory(): Store {
  const m = new Map<string, Data>();
  return { kind: 'memory', get: async (k) => m.get(k) ?? null, put: async (all) => { for (const [k, v] of Object.entries(all)) m.set(k, v); }, del: async (k) => { m.delete(k); } };
}

export async function openStore(): Promise<Store> {
  if (NATIVE) try { return await files(); } catch { /* 插件没装上就用网页那一套 */ }
  return (await idb()) ?? openLocal() ?? memory();
}
