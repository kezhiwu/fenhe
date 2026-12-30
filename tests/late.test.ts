// 二二〇年以后的海外：每件大事每个选项都走得通；二六〇年罗马一分为三
import { describe, expect, it } from 'vitest';
import { fresh } from './fresh';
import { season } from './help';
import { LATE_TALES_ABROAD } from '../src/data/abroad/tales/late';
import { SCENARIOS } from '../src/data/scenarios';
import { SITE_BY_ID } from '../src/data/sites';
import { TRIBE, TRIBE_CHARS, TRIBE_DEFS } from '../src/data/tribes';
import { armiesOf } from '../src/engine/core/armies';
import type { GameState } from '../src/engine/core/types';
import { atWar, char, countiesOf, county, rel, yearOf } from '../src/engine/core/util';
import { setOwner } from '../src/engine/world/land';
import { ABROAD_TALES } from '../src/engine/tales/abroad';
import { chooseEvent } from '../src/engine/tales/events';
import { widenWorld } from '../src/engine/game/upgrade';

const sane = (st: GameState, at = '') => {
  for (const F of Object.values(st.facs)) {
    for (const v of [F.coin, F.grain, F.legit, F.prestige, F.manpower, F.iron, F.horse]) expect(Number.isFinite(v), at + F.id).toBe(true);
    if (F.alive) { expect(['active', 'captive'], at + F.name + '无主').toContain(char(st, F.ruler)?.status); expect(char(st, F.ruler)?.fac, at + F.name).toBe(F.id); }
  }
  for (const a of st.armies) if (a.gen && !a.aux) expect(char(st, a.gen)?.fac, `${at}${a.gen}领着${a.fac}的兵`).toBe(a.fac);
};
const scOf = (f: string) => ['200', '190', '184'].find((s) => SCENARIOS.find((x) => x.id === s)!.facs.some((y) => y.id === f))!;
/** 换个主公坐，日子拨到那一年，把那时候该在的人请来 */
const late = (f: string, year: number) => {
  const st = fresh({ player: 'cao', scenario: scOf(f), seed: 7 }); st.pending = []; st.player = f; Object.assign(st.facs[f], { missions: [], tree: undefined, coin: 3000, grain: 3000, manpower: 60, horse: 40, iron: 40, legit: 60 });
  while (yearOf(st.turn) < year) st.turn++;
  for (const r of TRIBE_CHARS) if (r[10] === f) { const c = char(st, r[0]); if (c && c.status === 'unborn') Object.assign(c, { status: 'active', fac: f, loc: st.facs[f].capital, loyalty: 80 }); }
  return st;
};
const mine = new Set(LATE_TALES_ABROAD.trim().split(/\n\s*\n/).map((s) => s.split(' ')[0]));
const TALES = ABROAD_TALES.filter((d) => mine.has(d.id.slice(3).replace('_', ':')));
const lateOf = (key: string) => { const seg = LATE_TALES_ABROAD.trim().split(/\n\s*\n/).find((s) => s.startsWith(key + ' '))!; return { y: Number(seg.match(/ y(\d+)/)![1]), who: key.split(':')[0], seg }; };

describe('二二〇年以后的海外大事', () => {
  it('写法齐全：年份在后半局，地名人名都有着落', () => {
    expect(TALES.length).toBe(mine.size); expect(mine.size).toBeGreaterThan(70);
    const people = new Set(TRIBE_CHARS.map((c) => c[0]));
    for (const k of mine) {
      const { y, seg } = lateOf(k); expect(y, k).toBeGreaterThanOrEqual(222);
      for (const m of seg.matchAll(/(?:^|\s)!([a-z][a-z_,\d]+)/g)) for (const s of m[1].split(',')) expect(SITE_BY_ID.has(s), `${k} ${s}`).toBe(true);
      for (const m of seg.matchAll(/ [UKcR=]:?([a-z][a-z_\d]+)(?= |$)/gm)) if (/ [UK]:/.test(m[0])) expect(people.has(m[1]), `${k} ${m[1]}`).toBe(true);
    }
  });
  it('每个选项都落得下去，国不会无主', () => {
    for (const d of TALES) {
      const key = d.id.slice(3).replace('_', ':'), { y, who } = lateOf(key), f = TRIBE[who] ? who : TRIBE_DEFS.find((t) => t.cult === who && t.sphere)!.id, st0 = late(f, y);
      const e = d.make(st0, f);
      expect(e.title + e.body + e.options.flatMap((o) => [o.label, ...o.effects]).join(), key).not.toMatch(/undefined|NaN|[a-z]{3}/);
      for (const o of e.options) { const st = structuredClone(st0); st.pending.push({ ...e, id: 'x', def: d.id }); chooseEvent(st, 'x', o.id); sane(st, `${key}.${o.id} `); }
    }
  }, 60_000);
});

describe('二六〇年，罗马三分', () => {
  const eve = () => { const st = late('daqin', 260); for (const c of st.counties) if (TRIBE.daqin.sites.includes(c.id)) setOwner(st, c, 'daqin'); st.turn += (3 - (st.turn % 3)) % 3; return st; };
  const d = ABROAD_TALES.find((x) => x.id === 'ab_daqin_sanfen')!;
  it.each([['a', true, true], ['b', true, false], ['c', false, true], ['d', false, false]] as const)('选 %s', (o, west, east) => {
    const st = eve(), n0 = countiesOf(st, 'daqin').length; expect(d.who(st)).toBe('daqin'); expect(d.when!(st, 'daqin')).toBe(true);
    st.pending.push({ ...d.make(st, 'daqin'), id: 'x', def: d.id }); chooseEvent(st, 'x', o); sane(st);
    expect(!!st.facs.h_gallia?.alive).toBe(west); expect(!!st.facs.h_palmyra?.alive).toBe(east);
    if (west) { expect(st.facs.h_gallia.ruler).toBe('postumus'); expect(county(st, st.facs.h_gallia.capital).zhou).toBe('高卢'); expect(atWar(st, 'daqin', 'h_gallia')).toBe(true); expect(armiesOf(st, 'h_gallia').length).toBeGreaterThan(0); }
    if (east) { expect(st.facs.h_palmyra.ruler).toBe('odaenathus'); expect(char(st, 'zenobia')!.fac).toBe('h_palmyra'); expect(rel(st, 'daqin', 'h_palmyra').war).toBeFalsy(); expect(st.facs.h_palmyra.capital).toBe('qielan'); }
    expect(['daqin', 'h_gallia', 'h_palmyra'].reduce((n, f) => n + (st.facs[f] ? countiesOf(st, f).length : 0), 0)).toBe(n0);
    if (o === 'a') { let s = JSON.parse(JSON.stringify(st)) as GameState; widenWorld(s); expect(TRIBE.h_gallia.name).toBe('高卢帝国'); for (let i = 0; i < 3; i++) { s.pending = []; s = season(s); } sane(s); }
  });
});
