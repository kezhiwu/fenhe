// 存档：压缩来回不走样、出错会说、当前棋局坏了能退回自动存档
import { beforeEach, describe, expect, it } from 'vitest';
import { newGame } from '../src/engine/game';
import { autosave, deleteSave, flush, listSaves, loadCurrent, loadSave, onTrouble, openSaves, pack, saveCurrent, saveSlot, unpack } from '../src/ui/saves';
import { memory, type Store } from '../src/ui/store';

const st = newGame({ player: 'cao', scenario: '200', mode: 'expected' });
let store: Store, full = false;
beforeEach(async () => {
  full = false;
  const m = memory();
  store = { ...m, set: async (k, v) => { if (full) throw new Error('满了'); await m.set(k, v); } };
  await openSaves(store);
  for (const x of [...listSaves().auto, ...listSaves().slots]) if (x) await deleteSave(x);
});

describe('存档', () => {
  it('压缩再打开，一个字都不差，而且小得多', async () => {
    const d = await pack(st);
    expect(typeof d).not.toBe('string');
    expect(d.length).toBeLessThan(JSON.stringify(st).length / 3);
    expect(JSON.stringify(await unpack(d))).toBe(JSON.stringify(st));
  });
  it('接连记几次只写最后一次；写的是真要写那一刻的样子', async () => {
    const live = { ...st };
    saveCurrent(() => live);
    live.day = 41;
    await flush();
    expect((await unpack(await store.get('fenhe-rt-cur')))!.day).toBe(41);
  });
  it('写不进去会告诉玩家，好了再说一声', async () => {
    const said: boolean[] = [];
    onTrouble((b) => said.push(b));
    full = true;
    expect(await saveSlot(st, 0)).toBe(false);
    expect(listSaves().slots[0]).toBeNull();
    full = false;
    expect(await saveSlot(st, 0)).toBe(true);
    await flush();
    onTrouble(null);
    expect(said).toEqual([true, false]);
  });
  it('自动存档留五季，同一季只留一份', async () => {
    for (let t = 1; t <= 7; t++) await autosave({ ...st, turn: st.t0 + t });
    await autosave({ ...st, turn: st.t0 + 7 });
    const L = listSaves().auto.map((x) => x.turn - st.t0);
    expect(L.sort()).toEqual([3, 4, 5, 6, 7]);
    expect((await loadSave(listSaves().auto.find((x) => x.turn === st.t0 + 5)!))!.turn).toBe(st.t0 + 5);
  });
  it('当前棋局坏了，退回最近的自动存档', async () => {
    await autosave({ ...st, turn: st.t0 + 2 });
    await store.set('fenhe-rt-cur', '{"坏');
    await openSaves(store);
    expect(loadCurrent()!.turn).toBe(st.t0 + 2);
  });
  it('放弃本局就不再有当前棋局', async () => {
    saveCurrent(() => st);
    await flush();
    saveCurrent(null);
    await flush();
    expect(await store.get('fenhe-rt-cur')).toBeNull();
    expect(loadCurrent()).toBeNull();
  });
});
