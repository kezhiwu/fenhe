// 天下全图：左右循环、远近比例、外国势力、旧存档补地方
import { describe, expect, it } from 'vitest';
import { season } from './help';
import { REGIONS } from '../src/data/abroad/nations';
import { NEAR_LANDS } from '../src/data/lands';
import { SCENARIOS } from '../src/data/scenarios';
import { ABROAD, FAR_SITE, SITES } from '../src/data/sites';
import { isFar, TRIBE_DEFS } from '../src/data/tribes';
import { armiesOf, keepArmies, moveArmy } from '../src/engine/core/armies';
import { countiesOf, county, rel, size } from '../src/engine/core/util';
import { apart } from '../src/engine/world/facts';
import { setOwner } from '../src/engine/world/land';
import { crossing, neighbors, P, WORLD_H, WORLD_W } from '../src/engine/world/map';
import { aimsOf } from '../src/engine/world/spheres';
import { allyAcceptance, canDeclare } from '../src/engine/realm/diplo';
import { newGame } from '../src/engine/game/start';
import { widenWorld } from '../src/engine/game/upgrade';
import { stripOf } from '../src/ui/map/geo';

const far = TRIBE_DEFS.filter((d) => d.far);

describe('天下全图', () => {
  it('地点都在图内，全图同一个比例', () => {
    for (const s of SITES) { const [x, y] = P(s.lon, s.lat); expect(x).toBeGreaterThan(0); expect(x).toBeLessThan(WORLD_W); expect(y).toBeGreaterThan(0); expect(y).toBeLessThan(WORLD_H); }
    const w = (a: number, b: number) => P(b, 34)[0] - P(a, 34)[0];
    expect(w(105, 115)).toBeCloseTo(w(110, 120), 5);
    expect(w(60, 70) / w(105, 115)).toBeCloseTo(1, 5);
    expect(w(20, 30) / w(105, 115)).toBeCloseTo(1, 5);
    expect(stripOf(-1)).toBe(0);
  });
  it('每处都走得到，路是双向的', () => {
    const seen = new Set(['luoyang' in Object.fromEntries(SITES.map((s) => [s.id, 1])) ? 'luoyang' : SITES[0].id]), q = [...seen];
    while (q.length) for (const n of neighbors(q.pop()!)) if (!seen.has(n)) { seen.add(n); q.push(n); expect(neighbors(n).length).toBeGreaterThan(0); }
    expect(SITES.filter((s) => !seen.has(s.id)).map((s) => s.name)).toEqual([]);
    for (const s of SITES) for (const n of neighbors(s.id)) expect(neighbors(n)).toContain(s.id);
    expect(crossing('yidu', 'yizhi')).toBe('海');
  });
  it('新地点 id 不与旧的重复', () => {
    expect(new Set(SITES.map((s) => s.id)).size).toBe(SITES.length);
    expect(ABROAD.size).toBe(REGIONS.flatMap((r) => r.provs).reduce((n, x) => n + x.rows.length, 0));
    expect(ABROAD.size).toBeGreaterThan(230);
    expect(NEAR_LANDS.every((l) => !FAR_SITE.has(l[0]))).toBe(true);
  });
});

describe('外国势力', () => {
  it('三个剧本都有外国，有主、有城、有兵', () => {
    for (const sc of SCENARIOS) {
      const st = newGame({ player: sc.facs[0].id, scenario: sc.id, seed: 1 });
      for (const d of far) {
        if (!sc.facs.some((f) => f.id === d.id)) { expect(st.facs[d.id]?.alive ?? false).toBe(false); continue; }
        expect(st.facs[d.id]?.alive, d.name).toBe(true);
        expect(countiesOf(st, d.id).length, d.name).toBeGreaterThan(0);
        expect(armiesOf(st, d.id).reduce((s, a) => s + size(a), 0), d.name).toBeGreaterThan(0);
        expect(st.chars.find((c) => c.id === st.facs[d.id].ruler)?.status, d.name).toBe('active');
      }
    }
  });
  it('没通使、不接壤，就不能宣战结盟；接壤或通了使就说得上话', () => {
    const st = newGame({ player: 'cao', scenario: '200', seed: 1 });
    expect(apart(st, 'cao', 'daqin')).toBe(true);
    expect(canDeclare(st, 'cao', 'daqin')).toBeTruthy();
    expect(allyAcceptance(st, 'daqin', 'cao')).toMatchObject({ ok: false });
    rel(st, 'cao', 'daqin').envoy = 1;
    expect(apart(st, 'cao', 'daqin')).toBe(false);
    setOwner(st, county(st, 'mahan'), 'cao'); setOwner(st, county(st, 'bianhan'), 'cao');
    expect(apart(st, 'cao', 'wo')).toBe(false);
  });
  it('电脑自己走 30 季：海外各自攻伐，汉地只取本就志在必得的几处（林邑之于日南、九真），也不会一家独大', () => {
    let st = newGame({ player: 'cao', scenario: '200', seed: 4 });
    const n0 = Object.fromEntries(far.map((d) => [d.id, countiesOf(st, d.id).length]));
    for (let i = 0; i < 30 && !st.over; i++) { st.pending = []; st = season(st, { aiAll: true }); }
    for (const d of far) if (st.facs[d.id]?.alive) expect(countiesOf(st, d.id).filter((c) => c.kind === 'seat' && !ABROAD.has(c.id) && !aimsOf(d.id).has(c.id)).map((c) => c.name), d.name).toEqual([]);
    const left = far.filter((d) => n0[d.id] && st.facs[d.id]?.alive);
    expect(left.length).toBeGreaterThan(far.filter((d) => n0[d.id]).length * 0.6);
    expect(far.some((d) => st.facs[d.id]?.alive && n0[d.id] !== countiesOf(st, d.id).length)).toBe(true);
    for (const d of left) if (d.id !== 'daqin') expect(countiesOf(st, d.id).length, d.name).toBeLessThan(45);
  });
});

describe('旧存档', () => {
  it('补上新地方和外国，汉地一概不动', () => {
    const now = newGame({ player: 'cao', scenario: '200', seed: 2 });
    const sea = new Set([...NEAR_LANDS.map((l) => l[0]), ...ABROAD]);
    const added = new Set(TRIBE_DEFS.filter((d) => d.sphere && now.facs[d.id]?.alive && d.sites.every((s) => sea.has(s))).map((d) => d.id));
    const old = JSON.parse(JSON.stringify(now)) as typeof now;
    old.counties = old.counties.filter((c) => !sea.has(c.id));
    keepArmies(old, (a) => !added.has(a.fac));
    old.chars = old.chars.filter((c) => !added.has(c.fac) && !(c.hint && added.has(c.hint)));
    for (const id of added) delete old.facs[id];
    const before = old.counties.map((c) => [c.id, c.owner, c.pop].join());
    widenWorld(old);
    expect(old.counties.map((c) => c.id)).toEqual(now.counties.map((c) => c.id));
    expect(old.counties.filter((c) => !sea.has(c.id)).map((c) => [c.id, c.owner, c.pop].join())).toEqual(before);
    for (const id of added) { expect(old.facs[id]?.alive, id).toBe(true); expect(countiesOf(old, id).length, id).toBe(countiesOf(now, id).length); expect(old.chars.some((c) => c.id === old.facs[id].ruler), id).toBe(true); }
    let st = old;
    for (let i = 0; i < 3; i++) { st.pending = []; st = season(st, { aiAll: true }); }
    expect(st.counties.length).toBe(SITES.length);
    widenWorld(st);
    expect(st.counties.length).toBe(SITES.length);
  });
  it('海外还没细分时的存档：撤掉的地方不留兵马，外国按新图重立', () => {
    const old = structuredClone(newGame({ player: 'cao', scenario: '200', seed: 2 }));
    // 仿旧图：大秦只有四处，其中一处是新图上已经没有的“海西”
    const roman = new Set(countiesOf(old, 'daqin').map((c) => c.id)), keep = new Set([...roman].slice(0, 3));
    old.counties = old.counties.filter((c) => !roman.has(c.id) || keep.has(c.id));
    old.counties.push({ ...structuredClone(county(old, 'daqin')), id: 'haixi_old', name: '海西' });
    moveArmy(old, armiesOf(old, 'daqin')[0], 'haixi_old'); moveArmy(old, armiesOf(old, 'cao')[0], 'haixi_old');
    widenWorld(old);
    const ids = new Set(SITES.map((s) => s.id));
    expect(old.counties.map((c) => c.id)).toEqual(SITES.map((s) => s.id));
    expect(old.armies.every((a) => ids.has(a.loc))).toBe(true);
    expect(countiesOf(old, 'daqin').length).toBe(roman.size);
    expect(new Set(old.chars.map((c) => c.id)).size).toBe(old.chars.length);
    expect(season(old).turn).toBe(old.turn + 1);
  });
  it('外国的 id 都在名册里', () => { for (const d of TRIBE_DEFS) expect(isFar(d.id)).toBe(!!d.far); });
});
