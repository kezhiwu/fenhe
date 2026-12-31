// 存档：来回不走样，出错会说；坏了的认得出、救得回；旧版的读得进、玩得下去
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { faults } from './invariants';
import { SITES } from '../src/data/sites';
import { type GameState, SAVE } from '../src/engine/core/types';
import { runDays } from '../src/engine/game/clock';
import { newGame } from '../src/engine/game/start';
import { jsonParts, pack, unpack } from '../src/ui/state/packing';
import { autosave, deleteSave, flush, listSaves, loadCurrent, loadSave, onTrouble, openSaves, saveCurrent, saveSlot, takeRescue } from '../src/ui/state/saves';
import { type Data, memory, type Store } from '../src/ui/state/store';

const CUR = 'fenhe-rt-cur', META = 'fenhe-rt-saves';
const st = newGame({ player: 'cao', scenario: '200', mode: 'expected' });
const olds = ['v6', 'v7', 'v8'].map((v) => [v, new Uint8Array(readFileSync(new URL(`./old/${v}.json.gz`, import.meta.url)))] as const);
let store: Store, full = false;
beforeEach(async () => {
  full = false;
  const m = memory();
  store = { ...m, put: async (all) => { if (full) throw new Error('满了'); await m.put(all); } };
  await openSaves(store);
});

describe('抄写和读回', () => {
  it('分段抄的，接起来和一口气抄的一字不差', async () => {
    const odd = { ...st, a: undefined, b: {}, c: [], many: Object.fromEntries(Array.from({ length: 130 }, (_, i) => ['k' + i, i % 3 ? i : undefined])), none: Object.fromEntries(Array.from({ length: 60 }, (_, i) => ['k' + i, undefined])), list: Array.from({ length: 97 }, (_, i) => (i % 5 ? { i } : undefined)) } as unknown as GameState;
    for (const x of [st, odd, {} as GameState]) expect([...jsonParts(x)].join('')).toBe(JSON.stringify(x));
    expect([...jsonParts(st)].length).toBeGreaterThan(40);
  });
  it('压缩再打开，一个字都不差，而且小得多', async () => {
    const d = await pack(st);
    expect(typeof d).not.toBe('string');
    expect(d.length).toBeLessThan(JSON.stringify(st).length / 3);
    expect(JSON.stringify(await unpack(d))).toBe(JSON.stringify(st));
  });
  it('断了一截、错了一个字节、不是存档，都读不出来，也不报错', async () => {
    const d = (await pack(st)) as Uint8Array, one = d.slice();
    one[d.length >> 1] ^= 0x10;
    for (const x of [d.slice(0, d.length - 100), one, '{"坏', '{}', 'null', '[]', new Uint8Array([1, 2, 3])] as Data[]) expect(await unpack(x)).toBeNull();
  });
  it('太旧的、比这一版还新的，不硬读', async () => {
    for (const version of [5, SAVE + 1]) expect(await unpack(JSON.stringify({ ...st, version }))).toBeNull();
  });
});

describe('旧存档', () => {
  // 添了地方、改了棋局的结构：SAVE 加一，game/upgrade.ts 的 STEPS 末尾添一步，把上一版的档存一份到 tests/old，再改这里的数
  it('地图和存档版本对得上', () => {
    expect([SAVE, SITES.length]).toEqual([9, 525]);
  });
  it.each(olds)('旧版（%s）的后期存档读得进来，接着走一年，不出毛病', async (_, old) => {
    const g = (await unpack(old))!;
    expect(g.version).toBe(SAVE);
    g.pending = [];
    runDays(g, 360);
    expect(faults(g)).toEqual([]);
  }, 60000);
});

describe('存取', () => {
  it('接连记几次只写最后一次；写的是真要写那一刻的样子', async () => {
    const live = { ...st };
    saveCurrent(live);
    live.day = 41;
    await flush();
    expect((await unpack(await store.get(CUR)))!.day).toBe(41);
  });
  it('要切出去了，原样写下去；先前还在压缩的那份不会反过来盖掉它', async () => {
    saveCurrent({ ...st, day: 1 });
    const slow = flush();
    saveCurrent({ ...st, day: 2 });
    await flush(true);
    await slow;
    await flush();
    const d = await store.get(CUR);
    expect(typeof d).toBe('string');
    expect((await unpack(d))!.day).toBe(2);
  });
  it('写不进去会告诉玩家，好了再说一声；原来的档不丢', async () => {
    const said: boolean[] = [];
    onTrouble((b) => said.push(b));
    expect(await saveSlot(st, 0)).toBe(true);
    full = true;
    expect(await saveSlot({ ...st, turn: st.turn + 9 }, 0)).toBe(false);
    expect(listSaves().slots[0]!.turn).toBe(st.turn);
    full = false;
    expect(await saveSlot(st, 1)).toBe(true);
    onTrouble(null);
    expect(said).toEqual([true, false]);
  });
  it('自动存档留五季，同一季只留一份', async () => {
    for (let t = 1; t <= 7; t++) await autosave({ ...st, turn: st.t0 + t });
    await autosave({ ...st, turn: st.t0 + 7 });
    expect(listSaves().auto.map((x) => x.turn - st.t0).sort()).toEqual([3, 4, 5, 6, 7]);
    expect((await loadSave(listSaves().auto.find((x) => x.turn === st.t0 + 5)!))!.turn).toBe(st.t0 + 5);
  });
  it('删掉的不再列出，也不占地方', async () => {
    await saveSlot(st, 2);
    const m = listSaves().slots[2]!;
    await deleteSave(m);
    expect(listSaves().slots[2]).toBeNull();
    expect(await store.get(m.key)).toBeNull();
  });
  it('放弃本局就不再有当前棋局', async () => {
    saveCurrent(st);
    await flush();
    saveCurrent(null);
    await flush();
    expect(await store.get(CUR)).toBeNull();
    expect(loadCurrent()).toBeNull();
  });
});

describe('坏了怎么办', () => {
  it('当前棋局坏了，退到最近一份读得出的自动存档，并且说得出退到了哪里', async () => {
    for (const t of [1, 2, 3]) await autosave({ ...st, turn: st.t0 + t });
    await store.put({ [CUR]: '{"坏', [listSaves().auto.find((x) => x.turn === st.t0 + 3)!.key]: '也坏了' });
    await openSaves(store);
    expect(loadCurrent()!.turn).toBe(st.t0 + 2);
    expect((takeRescue() as { turn: number }).turn).toBe(st.t0 + 2);
    expect(takeRescue()).toBeNull();
  });
  it('一份能用的都没有，照样开得了机', async () => {
    await store.put({ [CUR]: '{"坏' });
    await openSaves(store);
    expect(loadCurrent()).toBeNull();
    expect(takeRescue()).toBe('none');
  });
  it('目录丢了、坏了，照着各份存档重编一本', async () => {
    for (const t of [1, 2]) await autosave({ ...st, turn: st.t0 + t });
    await saveSlot({ ...st, turn: st.t0 + 9 }, 1);
    for (const spoil of [() => store.del(META), () => store.put({ [META]: '{"auto":[{}],"slots":[]}' }), () => store.put({ [META]: '乱' })]) {
      await spoil();
      await openSaves(store);
      expect(listSaves().auto.map((x) => x.turn - st.t0)).toEqual([2, 1]);
      expect(listSaves().slots.map((x) => x && x.turn - st.t0)).toEqual([null, 9, null]);
    }
  });
  it('没存过档，没有话要说', () => { expect(takeRescue()).toBeNull(); });
});
