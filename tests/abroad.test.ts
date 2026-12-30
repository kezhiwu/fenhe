// 海外诸国：任务树、专属大事、罗马三分、逐国开局
import { describe, expect, it } from 'vitest';
import { fresh } from './fresh';
import { season } from './help';
import { LENT_FACE } from '../src/data/abroad/faces';
import { NATIONS, ROMAN_PARTS } from '../src/data/abroad/nations';
import { TREES } from '../src/data/abroad/trees';
import { SCENARIOS } from '../src/data/scenarios';
import { ABROAD, SITE_BY_ID } from '../src/data/sites';
import { TRIBE_CHARS, TRIBE_DEFS } from '../src/data/tribes';
import { armiesOf } from '../src/engine/core/armies';
import type { GameState } from '../src/engine/core/types';
import { char, countiesOf, rel } from '../src/engine/core/util';
import { hasOwn, treeOf } from '../src/engine/tree';
import { grant, MISSIONS, missionsIn, rewardLines, treesOf } from '../src/engine/tree/missions';
import { view } from '../src/engine/tree/run';
import { ABROAD_TALES, forRealm } from '../src/engine/tales/abroad';
import { chooseEvent } from '../src/engine/tales/events';
import { ART_IDS } from '../src/ui/art/artlist';

const realms = TRIBE_DEFS.filter((d) => d.sphere && !d.id.startsWith('rm_')).map((d) => d.id);
const scOf = (f: string) => ['190', '184', '200'].find((s) => SCENARIOS.find((x) => x.id === s)!.facs.some((y) => y.id === f))!;
const open = (f: string) => { const st = fresh({ player: f, scenario: scOf(f), seed: 7 }); st.pending = []; return st; };
/** 只看规则、不看当地地名时，借同一局换个主公坐，省得五十多国各开一局 */
const seat = (f: string) => { const sc = scOf(f), st = fresh({ player: { 184: 'liubei', 190: 'daqin', 200: 'cao' }[sc]!, scenario: sc, seed: 7 }); st.pending = []; st.player = f; Object.assign(st.facs[f], { missions: [], tree: undefined }); return st; };
const sane = (st: GameState) => {
  for (const F of Object.values(st.facs)) for (const v of [F.coin, F.grain, F.legit, F.prestige, F.manpower]) expect(Number.isFinite(v), F.id).toBe(true);
  for (const F of Object.values(st.facs)) if (F.alive) expect(['active', 'captive'], F.name + '无主').toContain(char(st, F.ruler)?.status); // 被俘的还可以赎回来
};

describe('任务树', () => {
  it('五十七国各有一棵：专属的，或本国旧有的几项加「立国之志」；格子不撞，前置都在本树', () => {
    expect(realms.length).toBe(57);
    for (const f of realms) expect(hasOwn(f) !== !!TREES[f], f).toBe(true); // 有且只有一套
    const all = MISSIONS.filter((m) => realms.includes(m.tree) || m.tree === 'r*'), by = new Map(all.map((m) => [m.id, m]));
    for (const f of [...Object.keys(TREES)]) {
      const ms = all.filter((m) => m.tree === f), at = ms.map((m) => `${m.x},${m.y}`);
      expect(new Set(at).size, f).toBe(at.length);
      for (const m of ms) for (const r of [...(m.req ?? []), ...(m.reqAny ?? []), ...(m.excl ?? [])]) { expect(by.get(r)?.tree, `${m.id}→${r}`).toBe(f); if (!m.excl?.includes(r)) expect(by.get(r)!.y, `${m.id} 排在 ${r} 上头`).toBeLessThan(m.y); }
    }
  });
  it('海外的主公只看自家的树和立国之志，汉地的主公看不到', () => {
    for (const f of realms) if (!hasOwn(f)) expect(treesOf(f)).toEqual([f, 'r*']);
    expect(treesOf('cao')).toEqual(['*']);
  });
  it('目标和好处写得明白，每项都领得到', () => {
    for (const f of realms) {
      const st = seat(f);
      for (const m of missionsIn(f)) {
        const said = [m.name, m.desc, m.goal?.text ?? '', ...rewardLines(m.reward)].join('|');
        expect(said, m.id).not.toMatch(/undefined|NaN|[a-z]{3}/);
        m.goal?.test(st, f); expect(m.goal?.fail?.(st, f) ?? false, `${m.id} 开局就做不成`).toBe(false);
        grant(st, f, m.id, m.reward);
      }
      sane(st);
    }
  });
});

describe('专属大事', () => {
  it('每国至少两件，文字里没有写漏的', () => {
    for (const f of realms) expect(ABROAD_TALES.filter((d) => d.id.startsWith(`ab_${f}_`)).length, f).toBeGreaterThanOrEqual(2);
    expect(ABROAD_TALES.length).toBeGreaterThan(180);
    expect(new Set(ABROAD_TALES.map((d) => d.id)).size).toBe(ABROAD_TALES.length);
  });
  it('海外的主公遇不到郡县察举、士族清议这类汉地的事', () => {
    for (const id of ['h_lianhuan', 'hj_liebu', 'fx_xianglin']) expect(forRealm(id), id).toBe(false);
    for (const id of ['harvest', 'locust', 'ab_daqin_wudi']) expect(forRealm(id), id).toBe(true);
  });
});

describe('一年五帝', () => {
  const eve = () => {
    const st = open('daqin'); st.turn = 36;
    const go = (id: string, opt: string) => { const d = ABROAD_TALES.find((x) => x.id === id)!; expect(d.who(st), id).toBe('daqin'); expect(d.when!(st, 'daqin')).toBe(true); st.pending.push({ ...d.make(st, 'daqin'), id: 'x' + id, def: id }); chooseEvent(st, 'x' + id, opt); };
    go('ab_daqin_anye', 'a'); expect(char(st, 'commodus')!.status).toBe('dead'); expect(st.facs.daqin.ruler).toBe('pertinax');
    st.turn = 37;
    return { st, go };
  };
  it.each([['a', 'severus', ['rm_nig', 'rm_alb']], ['b', 'niger', ['rm_sev', 'rm_alb']], ['c', 'albinus', ['rm_sev', 'rm_nig']]] as const)('选 %s：拥 %s，另两位各据一方', (o, who, foes) => {
    const { st, go } = eve(), n0 = countiesOf(st, 'daqin').length; go('ab_daqin_wudi', o);
    expect(st.facs.daqin.ruler).toBe(who); expect(countiesOf(st, st.facs.daqin.id).some((c) => c.id === st.facs.daqin.capital)).toBe(true);
    for (const f of foes) { expect(st.facs[f].alive).toBe(true); expect(countiesOf(st, f).length).toBeGreaterThan(8); expect(armiesOf(st, f).length).toBeGreaterThan(0); }
    expect(countiesOf(st, 'daqin').length + foes.reduce((n, f) => n + countiesOf(st, f).length, 0)).toBe(n0);
    expect(foes.filter((f) => rel(st, 'daqin', f).war).length).toBe(1);
    sane(st); let s = st; for (let i = 0; i < 4; i++) { s.pending = []; s = season(s); } sane(s);
  });
  it('赏了近卫军，帝国不分裂', () => {
    const { st, go } = eve(); st.facs.daqin.coin = 900; go('ab_daqin_wudi', 'd');
    expect(st.facs.daqin.ruler).toBe('pertinax'); expect(st.facs.rm_sev?.alive ?? false).toBe(false);
  });
  it('三块合起来是罗马全境', () => {
    const all = Object.values(ROMAN_PARTS).flat(), d = NATIONS.find((x) => x.id === 'daqin')!;
    expect(new Set(all).size).toBe(all.length); expect([...all].sort()).toEqual([...d.sites].sort());
  });
});

describe('逐国开局', () => {
  it('地名、画像都对得上', () => {
    for (const d of NATIONS) for (const s of [...d.sites, ...(d.want ?? [])]) expect(SITE_BY_ID.has(s), `${d.id} ${s}`).toBe(true);
    const ids = new Set(TRIBE_CHARS.map((c) => c[0]));
    for (const [who, art] of Object.entries(LENT_FACE)) { expect(ids.has(who), who).toBe(true); expect((ART_IDS as readonly string[]).includes(art), art).toBe(true); }
  });
  it('开局就有任务可做；中原的事不进海外的消息', () => {
    for (const f of realms) {
      const st = seat(f), v = view(st, f), L = treeOf(f).nodes.filter((n) => v.status[n.id] === 'open' || v.status[n.id] === 'aim');
      expect(L.length, f).toBeGreaterThanOrEqual(1);
      expect(countiesOf(st, f).every((c) => ABROAD.has(c.id) || c.kind === 'tribe'), f).toBe(true);
    }
    let st = open('daqin'); for (let i = 0; i < 6; i++) { st.pending = []; st = season(st); }
    expect(st.log.map((l) => l.text).join()).not.toMatch(/曹操|袁绍|董卓|洛阳/);
  });
  it.each([['wo'], ['guishuang'], ['bosi'], ['ximuye']])('%s：走八季，事事应付，不出错', (f) => {
    let st = open(f);
    for (let i = 0; i < 8 && !st.over; i++) {
      for (let g = 0; st.pending.length && g < 30; g++) { const e = st.pending[0], ok = e.options.filter((o) => !o.disabled); expect(e.title + e.body).not.toMatch(/undefined|NaN/); chooseEvent(st, e.id, (ok[(i + g) % ok.length] ?? e.options[0]).id); if (st.pending[0] === e) st.pending.shift(); }
      st = season(st);
    }
    sane(st);
  });
});

it('一九三年裂出来的三支罗马军团由电脑主持，只走立国之志，不与玩家的罗马共用一棵', () => {
  for (const f of ['rm_sev', 'rm_nig', 'rm_alb']) { expect(treesOf(f)).toEqual(['r*']); expect(hasOwn(f)).toBe(false); }
});
