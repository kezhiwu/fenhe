// 天下全图：左右循环、远近比例、外国势力、旧存档补地方
import { describe, expect, it } from 'vitest';
import { FAR_LANDS, NEAR_LANDS } from '../src/data/lands';
import { SCENARIOS } from '../src/data/scenarios';
import { FAR_SITE, SITES } from '../src/data/sites';
import { isFar, TRIBE_DEFS } from '../src/data/tribes';
import { allyAcceptance, apart, canDeclare } from '../src/engine/diplo';
import { endTurn, newGame, widenWorld } from '../src/engine/game';
import { crossing, neighbors, P, WORLD_H, WORLD_W } from '../src/engine/map';
import { armiesOf, countiesOf, county, rel, size } from '../src/engine/util';
import { stripOf } from '../src/ui/geo';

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
    expect(crossing('yidu', 'bianhan')).toBe('海');
  });
  it('新地点 id 不与旧的重复', () => {
    expect(new Set(SITES.map((s) => s.id)).size).toBe(SITES.length);
    expect(FAR_SITE.size).toBe(FAR_LANDS.length);
    expect(NEAR_LANDS.every((l) => !FAR_SITE.has(l[0]))).toBe(true);
  });
});

describe('外国势力', () => {
  it('三个剧本都有外国，有主、有城、有兵', () => {
    for (const sc of SCENARIOS) {
      const st = newGame({ player: sc.facs[0].id, scenario: sc.id, seed: 1 });
      for (const d of far) {
        if (d.id === 'linyi' && sc.id !== '200') { expect(st.facs.linyi?.alive ?? false).toBe(false); continue; }
        expect(st.facs[d.id]?.alive, d.name).toBe(true);
        expect(countiesOf(st, d.id).length, d.name).toBe(d.sites.length);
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
    county(st, 'mahan').owner = 'cao'; county(st, 'bianhan').owner = 'cao';
    expect(apart(st, 'cao', 'wo')).toBe(false);
  });
  it('电脑自己走 30 季，外国不侵入汉地，也不会散掉', () => {
    let st = newGame({ player: 'cao', scenario: '200', seed: 4 });
    for (let i = 0; i < 30 && !st.over; i++) { st.pending = []; st = endTurn(st, { aiAll: true }); }
    for (const d of far) {
      expect(st.facs[d.id].alive, d.name).toBe(true);
      expect(countiesOf(st, d.id).filter((c) => c.kind === 'seat'), d.name).toEqual([]);
    }
    expect(Object.keys(st.rels).length).toBeLessThan(900);
  });
});

describe('旧存档', () => {
  it('补上新地方和外国，原有的一概不动', () => {
    const now = newGame({ player: 'cao', scenario: '200', seed: 2 });
    const fresh = new Set([...NEAR_LANDS, ...FAR_LANDS].map((l) => l[0]));
    const added = new Set(TRIBE_DEFS.filter((d) => d.sites.every((s) => fresh.has(s))).map((d) => d.id));
    const old = JSON.parse(JSON.stringify(now)) as typeof now;
    old.counties = old.counties.filter((c) => !fresh.has(c.id));
    old.armies = old.armies.filter((a) => !added.has(a.fac));
    old.chars = old.chars.filter((c) => !added.has(c.fac) && !(c.hint && added.has(c.hint)));
    for (const id of added) delete old.facs[id];
    const before = old.counties.map((c) => [c.id, c.owner, c.pop].join());
    widenWorld(old);
    expect(old.counties.map((c) => c.id)).toEqual(now.counties.map((c) => c.id));
    expect(old.counties.filter((c) => !fresh.has(c.id)).map((c) => [c.id, c.owner, c.pop].join())).toEqual(before);
    for (const id of added) { expect(old.facs[id]?.alive, id).toBe(now.facs[id]?.alive); expect(countiesOf(old, id).length, id).toBe(countiesOf(now, id).length); expect(old.chars.some((c) => c.id === old.facs[id].ruler)).toBe(true); }
    let st = old;
    for (let i = 0; i < 4; i++) { st.pending = []; st = endTurn(st, { aiAll: true }); }
    expect(st.counties.length).toBe(SITES.length);
    widenWorld(st);
    expect(st.counties.length).toBe(SITES.length);
  });
  it('外国的 id 都在名册里', () => { for (const d of TRIBE_DEFS) expect(isFar(d.id)).toBe(!!d.far); });
});
