// 棋局和存档之间的来回：抄成文字、压小、再读回来。九百 KB 的棋局压到一百多 KB。
// 抄写、压缩都分成许多小段：钟走着的时候，一帧只做几段，画面不停顿。
import type { GameState } from '../../engine/core/types';
import { revive } from '../../engine/game/upgrade';
import type { Data } from './store';

const canZip = typeof CompressionStream !== 'undefined' && typeof DecompressionStream !== 'undefined';
/** 长名单一次抄几项；攒够多少字交给压缩一次 */
const N = 48, LUMP = 16000;

/** 抄成文字，一段一段地给。接起来和 JSON.stringify(st) 一字不差 */
export function* jsonParts(st: GameState): Generator<string, void> {
  let sep = '{';
  for (const [k, v] of Object.entries(st) as [string, unknown][]) {
    if (v === undefined) continue;
    const head = `${sep}${JSON.stringify(k)}:`;
    sep = ',';
    if (Array.isArray(v) && v.length > N) {
      for (let i = 0; i < v.length; i += N) yield (i ? ',' : head + '[') + JSON.stringify(v.slice(i, i + N)).slice(1, -1);
      yield ']';
    } else if (v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length > N) {
      const E = Object.entries(v);
      let lead = head + '{';
      for (let i = 0; i < E.length; i += N) { const x = JSON.stringify(Object.fromEntries(E.slice(i, i + N))).slice(1, -1); if (x) { yield lead + x; lead = ','; } }
      yield lead === ',' ? '}' : lead + '}';
    } else yield head + JSON.stringify(v);
  }
  yield sep === '{' ? '{}' : '}';
}
/** 抄好、压好。抄的时候棋局不能动，所以先抄完，再慢慢压 */
export function* packSteps(st: GameState): Generator<string, Promise<Data>> {
  const lumps: string[] = [];
  let lump = '';
  for (const s of jsonParts(st)) { lump += s; if (lump.length >= LUMP) { lumps.push(lump); lump = ''; yield 'save'; } }
  lumps.push(lump);
  return canZip ? squeeze(lumps) : Promise.resolve(lumps.join(''));
}
/** 压缩算在画面这条线上：一次只压一小块，块与块之间让画面先走。切到后台时计时器会被放慢，就不歇了 */
const breath = () => (typeof document === 'undefined' || document.hidden ? undefined : new Promise((ok) => setTimeout(ok, 6)));
async function squeeze(lumps: string[]): Promise<Data> {
  const z = new CompressionStream('gzip'), into = z.writable.getWriter(), text = new TextEncoder(), out = new Response(z.readable).arrayBuffer();
  const feed = async () => { for (const s of lumps) { await into.write(text.encode(s)); await breath(); } await into.close(); };
  const [b] = await Promise.all([out, feed()]);
  return new Uint8Array(b);
}
/** 一口气抄完 */
export function pack(st: GameState): Promise<Data> {
  const w = packSteps(st);
  for (;;) { const r = w.next(); if (r.done) return r.value; }
}
/** 读回来。坏了、断了、太旧、比这一版还新，都返回 null（gzip 自带校验，少一个字节也认得出来） */
export async function unpack(d: Data | null): Promise<GameState | null> {
  if (!d) return null;
  try {
    const text = typeof d === 'string' ? d : await new Response(new Blob([d as BlobPart]).stream().pipeThrough(new DecompressionStream('gzip') as ReadableWritablePair<Uint8Array, BufferSource>)).text();
    return revive(JSON.parse(text) as GameState);
  } catch { return null; }
}
