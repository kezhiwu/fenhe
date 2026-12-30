// v0.6 新系统：方略价钱、理念、任务书、征兵编制、战争迷雾
import { describe, expect, it } from 'vitest';
import { season } from './help';
import { scenarioById } from '../src/data/scenarios';
import { SITE_BY_ID } from '../src/data/sites';
import { COMBOS, IDEA_GROUPS, SLOT_AT, TECHS } from '../src/engine/core/content';
import { countiesOf, turnOf } from '../src/engine/core/util';
import { visibleSet } from '../src/engine/world/fog';
import { mod, modsOf } from '../src/engine/world/mods';
import { buyIdea, ideaCost, pickGroup, slotsOpen } from '../src/engine/econ/ideas';
import { techCost, techGap } from '../src/engine/econ/tech';
import { casusBelli } from '../src/engine/realm/diplo';
import { muster, planMuster } from '../src/engine/war/muster';
import { treeOf } from '../src/engine/tree';
import { MISSIONS, rewardLines } from '../src/engine/tree/missions';
import { startNode, treeState, view, whyStart } from '../src/engine/tree/run';
import { buildChars, newGame } from '../src/engine/game/start';

describe('方略', () => {
  it('三支各十二级，年份从 184 排到 266', () => {
    for (const b of ['agri', 'mil', 'civ']) expect(TECHS.filter((t) => t.branch === b).length).toBe(12);
    expect(Math.min(...TECHS.map((t) => t.year))).toBe(184);
    expect(Math.max(...TECHS.map((t) => t.year))).toBe(266);
  });
  it('超前研究更贵，落后更便宜', () => {
    const st = newGame({ player: 'cao', scenario: '200', seed: 1 });
    const F = st.facs.cao;
    const on = TECHS.find((t) => t.year === 200 && t.branch === 'agri')!;
    const ahead = TECHS.find((t) => t.year === 213 && t.branch === 'agri')!;
    expect(techGap(st, on.id)).toBe(0);
    expect(techCost(st, F, ahead.id)).toBeGreaterThan(techCost(st, F, on.id) * 5);
    const st2 = structuredClone(st);
    st2.turn = turnOf(210, 0);
    expect(techCost(st2, st2.facs.cao, on.id)).toBeLessThan(techCost(st, F, on.id));
  });
  it('200 年开局，此前的方略各家都已具备', () => {
    const st = newGame({ player: 'cao', scenario: '200', seed: 1 });
    for (const F of Object.values(st.facs)) expect(F.techs.length, F.id).toBeGreaterThanOrEqual(12);
  });
});

describe('理念', () => {
  it('十二组各五条，组合都指向存在的组', () => {
    expect(IDEA_GROUPS.length).toBe(12);
    for (const g of IDEA_GROUPS) expect(g.ideas.length).toBe(5);
    const ids = new Set(IDEA_GROUPS.map((g) => g.id));
    for (const c of COMBOS) { expect(ids.has(c.a)).toBe(true); expect(ids.has(c.b)).toBe(true); }
  });
  it('方略攒够才开槽；学满一组有组奖励，两组都满有组合奖励', () => {
    const st = newGame({ player: 'cao', scenario: '200', seed: 2 });
    const F = st.facs.cao;
    expect(slotsOpen(F)).toBe(SLOT_AT.filter((n) => F.techs.length >= n).length);
    F.techs = TECHS.map((t) => t.id); // 全部方略
    expect(slotsOpen(F)).toBe(8);
    expect(pickGroup(F, 'bingfa')).toBe(true);
    expect(pickGroup(F, 'qishe')).toBe(true);
    F.sci = 1e6;
    const before = F.sci;
    expect(buyIdea(st, F, 'bingfa')).toBe(true);
    expect(F.sci).toBeLessThan(before);
    expect(ideaCost(st, F)).toBeGreaterThan(0);
    for (let i = 0; i < 4; i++) buyIdea(st, F, 'bingfa');
    for (let i = 0; i < 5; i++) buyIdea(st, F, 'qishe');
    expect(F.ideas.bingfa).toBe(5);
    const m = modsOf(st, F);
    expect(m.flank ?? 0).toBeGreaterThanOrEqual(0.1 + 0.1 + 0.15); // 将略 + 铁骑突阵 + 奇正方略
    expect(mod(st, F, 'cav')).toBeGreaterThan(0.3);
  });
});

describe('任务书', () => {
  it('通用任务的前置、互斥、人物、地名都对得上', () => {
    const chars = new Set(buildChars(scenarioById('200')).map((c) => c.id).concat(buildChars(scenarioById('184')).map((c) => c.id)));
    const by = new Map(MISSIONS.map((m) => [m.id, m]));
    for (const m of MISSIONS) {
      for (const r of [...(m.req ?? []), ...(m.reqAny ?? []), ...(m.excl ?? [])]) expect(by.has(r), `${m.id}→${r}`).toBe(true);
      for (const c of m.reward.chars ?? []) expect(chars.has(c), `${m.id} 人物 ${c}`).toBe(true);
      if (m.reward.army?.gen) expect(chars.has(m.reward.army.gen), `${m.id} 将 ${m.reward.army.gen}`).toBe(true);
      for (const id of [...(m.reward.claims ?? []), ...(m.reward.land ?? [])]) expect(SITE_BY_ID.has(id), `${m.id} 地 ${id}`).toBe(true);
      // 目标文字里出现英文，说明地名 id 写错了
      expect(/[a-z]/.test(m.goal?.text ?? ''), `${m.id}：${m.goal?.text}`).toBe(false);
      expect(rewardLines(m.reward).length, m.id).toBeGreaterThan(0);
    }
  });
  it('按季走的局：推行、期满完成、得到永久修正；一次只推行一项', () => {
    let st = newGame({ player: 'songjian', scenario: '190', seed: 3 });
    st.pending = [];
    expect(treeOf('songjian').plain).toBe(true);
    expect(startNode(st, 'songjian', 'g_nong')).toBe(true);
    const v = view(st, 'songjian'); expect(whyStart(v, v.T.by.g_bing)).toBe('正在推行「劝课农桑」');
    for (let i = 0; i < 6 && !('g_nong' in treeState(st, 'songjian').done); i++) { st = season(st); st.pending = []; }
    expect(treeState(st, 'songjian').done.g_nong).toBe(-1);
    expect(mod(st, st.facs.songjian, 'grain')).toBeGreaterThan(0.1);
  });
  it('200 年开局：曹操已奉天子，宣战有名；自取天下那一支随即关闭', () => {
    const st = newGame({ player: 'cao', scenario: '200', seed: 1 });
    expect(casusBelli(st, 'cao', 'liubiao')).toBe('奉天子以讨不臣');
    const v = view(st, 'cao');
    expect(v.status.b1).toBe('done'); expect(v.status.c1).toBe('out');
    expect(st.facs.cao.buffs.some((b) => b.label === '奉天子以令不臣')).toBe(true);
  });
});

describe('征兵编制与迷雾', () => {
  it('按编制一次征齐，在集结地成军', () => {
    const st = newGame({ player: 'cao', scenario: '200', seed: 4 });
    const F = st.facs.cao;
    F.coin = 5000; F.manpower = 100; F.iron = 50; F.horse = 50;
    const t = F.templates[0];
    const p = planMuster(st, 'cao', t, F.capital);
    expect(p.why).toBeNull();
    const n0 = st.armies.length;
    const a = muster(st, 'cao', t, F.capital)!;
    expect(a).toBeTruthy();
    expect(st.armies.length).toBe(n0 + 1);
    expect([a.inf, a.arc, a.cav]).toEqual([t.inf, t.arc, t.cav]);
    expect(F.coin).toBe(5000 - p.cost.coin);
    expect(countiesOf(st, 'cao').reduce((s, c) => s + (c.rec ?? 0), 0)).toBe(p.n);
  });
  it('看得到自家地界和边上一圈，看不到远方', () => {
    const st = newGame({ player: 'cao', scenario: '200', seed: 5 });
    const vis = visibleSet(st, 'cao');
    for (const c of countiesOf(st, 'cao')) expect(vis.has(c.id)).toBe(true);
    expect(vis.has('dunhuang')).toBe(false); // 敦煌
    expect(vis.has('yongchang')).toBe(false); // 永昌
  });
  it('电脑跑几年，会研究、选理念、推行任务', () => {
    let st = newGame({ player: 'cao', scenario: '190', seed: 6, aiAll: true });
    for (let i = 0; i < 40 && !st.over; i++) st = season(st, { aiAll: true });
    const big = Object.values(st.facs).filter((f) => f.alive && !f.court).sort((a, b) => countiesOf(st, b.id).length - countiesOf(st, a.id).length)[0];
    expect(big.techs.length).toBeGreaterThan(5);
    expect(treeState(st, big.id).order.length).toBeGreaterThan(1);
    expect(big.groups.length).toBeGreaterThan(0);
  });
});
