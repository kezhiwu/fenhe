// 附庸：离心从哪里来、贡赋两边对得上、从不从征；抚慰、归并、外援、策动；谁跟着举兵、谁出兵相助；四件事、电脑怎么用
import { describe, expect, it } from 'vitest';
import { fresh } from './fresh';
import { faults } from './invariants';
import { aiEntice, aiLiege } from '../src/engine/ai/liege';
import { armiesOf } from '../src/engine/core/armies';
import { stale } from '../src/engine/core/memo';
import { LIEGE, SPY } from '../src/engine/core/rules';
import type { FacId, GameEvent, GameState } from '../src/engine/core/types';
import { atWar, char, countiesOf, rel, startWar, stopWar } from '../src/engine/core/util';
import { ledger, tributeOf } from '../src/engine/econ/ledger';
import { tickDay } from '../src/engine/game/clock';
import { causes } from '../src/engine/realm/cause';
import { callToArms, defenders, makeAlliance } from '../src/engine/realm/diplo';
import { back, backed, breakFree, daring, followers, makeVassal, mergeLeft, mergeMost, mergeRate, mergeStall, riseOdds, seek, setTax, soothe, sow, startMerge, stopMerge, tilt, unback, vassalTick, whyBack, whyMerge, whySeek, whySoothe, whySow, whyTax } from '../src/engine/realm/liege';
import { DEFS } from '../src/engine/tales/events';
import { power } from '../src/engine/world/facts';
import { setOwner } from '../src/engine/world/land';
import { backerOf, bondOf, gradeOf, liegeOf, strayOf, strayParts, strays, taxRate } from '../src/engine/world/liege';
import { modsOf } from '../src/engine/world/mods';

const ME = 'cao', A = 'zangba', B = 'liubei', C = 'mateng', FOE = 'yuan';
/** 200 年的曹操军，手下三家附庸：臧霸、刘备、马腾；袁绍在旁。各家之间没有别的战事 */
function game(player: FacId = ME): GameState {
  const st = fresh({ player, scenario: '200', seed: 7 });
  st.pending = []; st.nets = undefined;
  for (const r of Object.values(st.rels)) { if (r.war) stopWar(r); r.truce = 0; r.ally = false; r.kin = false; r.hostage = undefined; }
  for (const F of Object.values(st.facs)) { F.overlord = F.bond = F.broke = F.guest = undefined; F.rivals = undefined; F.wary = undefined; F.exhaustion = 0; F.strain = 0; }
  for (const f of [A, B, C]) { const S = st.facs[f]; if (!S.alive) throw new Error(f + '不在'); makeVassal(st, ME, f); S.vassalSince = st.turn - 16; rel(st, ME, f).opinion = 40; }
  st.facs[ME].coin = 900; st.facs[ME].prestige = 200; st.facs[ME].legit = 60;
  stale(st);
  return st;
}
const heed = (st: GameState, s: FacId, v: number) => { const now = strayOf(st, s); const b = (st.facs[s].bond ??= { of: st.facs[s].overlord! }); b.tilt = Math.max(LIEGE.tiltMin, Math.min(LIEGE.tiltMax, (b.tilt ?? 0) + v - now)); if (Math.abs(strayOf(st, s) - v) > 1) rel(st, s, st.facs[s].overlord!).opinion -= (v - strayOf(st, s)) / LIEGE.love; };
const seasons = (st: GameState, n: number, each?: () => void) => { for (let i = 0; i < n; i++) { st.turn++; vassalTick(st); stale(st); each?.(); } };
const news = (st: GameState) => [...st.log.map((x) => x.text), ...st.pending.map((e) => e.title)].join('｜');
const label = (st: GameState, s: FacId, l: string) => strayParts(st, s).parts.find((p) => p.label === l)?.v ?? 0;

describe('离心', () => {
  it('各样来由加起来就是离心；军力强的、怨恨的更高，宗亲、质子、减免使其降低', () => {
    const st = game();
    for (const s of [A, B, C]) { const { v, parts } = strayParts(st, s); expect(v).toBeCloseTo(Math.max(0, Math.min(100, parts.reduce((a, p) => a + p.v, 0))), 6); }
    const v0 = strayOf(st, C), own = label(st, C, '军力与宗主相较');
    expect(own).toBeCloseTo(Math.min(LIEGE.ownMost, (power(st, C) / power(st, ME)) * LIEGE.own), 6);
    rel(st, ME, C).opinion = -40;
    expect(strayOf(st, C) - v0).toBeCloseTo(80 * LIEGE.love, 6);
    rel(st, ME, C).opinion = 40;
    rel(st, ME, C).hostage = { by: ME, ch: 'machao', until: st.turn + 8 };
    expect(label(st, C, '遣子为质')).toBe(-LIEGE.pawn);
    rel(st, ME, C).hostage = { by: C, ch: 'caopi', until: st.turn + 8 };
    expect(label(st, C, '遣子为质')).toBe(0);
    rel(st, ME, C).kin = true;
    expect(label(st, C, '姻亲')).toBe(-LIEGE.wed);
    expect(label(st, B, '其主志在天下')).toBe(LIEGE.proud);
    expect([0, 24.9, 25, 49, 50, 74, 75, 100].map(gradeOf)).toEqual([0, 0, 1, 1, 2, 2, 3, 3]);
  });
  it('朝廷与臣下、客居他处的，讲不上离心', () => {
    const st = game();
    st.facs[A].guest = { host: ME, trust: 50, since: st.turn } as GameState['facs'][string]['guest'];
    expect([liegeOf(st, A), strayOf(st, A), strays(st, A)]).toEqual([undefined, 0, false]);
    st.facs[A].guest = undefined; st.facs[ME].court = true;
    expect([liegeOf(st, B), strayOf(st, B)]).toEqual([undefined, 0]);
    expect(taxRate(st, B)).toBe(LIEGE.tax.fair.rate);
  });
  it('换了宗主，旧约不作数', () => {
    const st = game();
    setTax(st, ME, A, 'light'); tilt(st, A, 20);
    st.facs[A].overlord = FOE;
    expect(bondOf(st, A)).toBeUndefined();
    vassalTick(st);
    expect(st.facs[A].bond).toBeUndefined();
  });
  it('归附者自己的附庸随之改奉新宗主，旗下各家彼此罢兵；客居者仍随其主人', () => {
    const st = game();
    st.facs.gongsundu.overlord = FOE; st.facs.gongsundu.vassalSince = st.turn - 9;
    startWar(st, A, FOE, { by: A }); startWar(st, ME, 'gongsundu', { by: ME });
    st.facs[B].guest = { host: ME, trust: 50, since: st.turn } as GameState['facs'][string]['guest'];
    setTax(st, ME, A, 'heavy');
    makeVassal(st, FOE, ME); stale(st);
    for (const s of [ME, A, C]) { expect(st.facs[s].overlord).toBe(FOE); expect(st.facs[s].vassalSince).toBe(st.turn); expect(bondOf(st, s)).toBeUndefined(); }
    expect(st.facs[B].overlord).toBe(ME);
    expect([atWar(st, A, FOE), atWar(st, ME, 'gongsundu')]).toEqual([false, false]);
    expect(news(st)).toContain('随之改奉');
  });
});

describe('贡赋与从征', () => {
  it('附庸付出多少，宗主就收多少；四等各有其数，离心的减半', () => {
    const st = game();
    const paid = (s: FacId) => -(ledger(st, s).coin.find((x) => x.label.includes('纳贡'))?.v ?? 0), got = () => ledger(st, ME).coin.find((x) => x.label === '附庸贡赋')?.v ?? 0;
    for (const s of [A, B, C]) expect(paid(s)).toBeCloseTo(tributeOf(st, s), 6);
    expect(got()).toBeCloseTo([A, B, C].reduce((a, s) => a + tributeOf(st, s), 0), 6);
    const fair = tributeOf(st, A);
    expect(setTax(st, ME, A, 'heavy')).toBe(true); stale(st);
    if (!strays(st, A)) expect(tributeOf(st, A) / fair).toBeCloseTo(LIEGE.tax.heavy.rate / LIEGE.tax.fair.rate, 6);
    heed(st, A, 60); stale(st);
    expect(taxRate(st, A)).toBeCloseTo(LIEGE.tax.heavy.rate / 2, 6);
  });
  it('更定之后隔一年才能再改；藩屏免贡、许其增兵，但不能归并', () => {
    const st = game(), v = strayOf(st, C), cap = modsOf(st, st.facs[C]).forceLimit ?? 0;
    expect(setTax(st, ME, C, 'shield')).toBe(true); stale(st);
    expect(v - strayOf(st, C)).toBeCloseTo(Math.min(v, -LIEGE.tax.shield.v), 6);
    expect((modsOf(st, st.facs[C]).forceLimit ?? 0) - cap).toBeCloseTo(LIEGE.shield.forceLimit, 6);
    expect([tributeOf(st, C), whyMerge(st, ME, C), whyTax(st, ME, C, 'fair')]).toEqual([0, '已立为藩屏，不能归并', expect.stringMatching(/季后再议/)]);
    st.turn += LIEGE.taxGap;
    expect(whyTax(st, ME, C, 'fair')).toBeNull();
    expect(whyTax(st, FOE, C, 'fair')).toBe('并非本方附庸');
  });
  it('恭顺的随宗主出兵，离心的按兵不动，也不应召', () => {
    const st = game();
    heed(st, A, 10); heed(st, C, 65); stale(st);
    startWar(st, ME, FOE);
    expect(defenders(st, FOE, ME)).toEqual(expect.arrayContaining([A]));
    expect(defenders(st, FOE, ME)).not.toContain(C);
    vassalTick(st);
    expect([atWar(st, A, FOE), atWar(st, C, FOE)]).toEqual([true, false]);
    expect(callToArms(st, ME, C, FOE)).toEqual({ ok: false, why: '附庸离心，不肯出兵' });
  });
  it('抚慰耗名望，离心暂降，逐季淡去；四季之内不能再来', () => {
    const st = game(), v = strayOf(st, C), f = st.facs[ME].prestige;
    expect(soothe(st, ME, C)).toBe(true); stale(st);
    expect(f - st.facs[ME].prestige).toBe(LIEGE.soothe.fame);
    expect(strayOf(st, C)).toBeLessThan(v - 10);
    expect(whySoothe(st, ME, C)).toMatch(/季后再议/);
    seasons(st, 2);
    expect(bondOf(st, C)!.tilt).toBeCloseTo(LIEGE.soothe.tilt + 2 * LIEGE.fade, 6);
  });
});

describe('归并', () => {
  it('不到年限、好感不够、离心已深，都不能着手；同时至多一家，称王后两家', () => {
    const st = game();
    for (const s of [A, C]) { heed(st, s, 10); rel(st, ME, s).opinion = 60; } stale(st);
    expect(whyMerge(st, ME, A)).toBeNull();
    st.facs[A].vassalSince = st.turn - 3;
    expect(whyMerge(st, ME, A)).toMatch(/归附满十二季/);
    st.facs[A].vassalSince = st.turn - 16; rel(st, ME, A).opinion = 20;
    expect(whyMerge(st, ME, A)).toMatch(/好感须达 40/);
    rel(st, ME, A).opinion = 60; heed(st, A, 55); rel(st, ME, A).opinion = Math.max(40, rel(st, ME, A).opinion); stale(st);
    if (strayOf(st, A) >= 50) expect(whyMerge(st, ME, A)).toMatch(/离心须低于/);
    heed(st, A, 10); rel(st, ME, A).opinion = 60; stale(st);
    expect(startMerge(st, ME, A)).toBe(true);
    expect([whyMerge(st, ME, A), whyMerge(st, ME, C), whyTax(st, ME, A, 'shield')]).toEqual(['正在归并', '同时至多归并一家', '正在归并']);
    st.facs[ME].rank = 2;
    expect([mergeMost(st, ME), whyMerge(st, ME, C)]).toEqual([2, null]);
  });
  it('逐季推进，每季耗名望；离心过深、治所被围、名望不足就停顿，中止前功尽弃', () => {
    const st = game();
    heed(st, A, 5); rel(st, ME, A).opinion = 60; stale(st);
    startMerge(st, ME, A);
    const rate = mergeRate(st, ME, A).v, f = st.facs[ME].prestige;
    seasons(st, 1);
    expect(bondOf(st, A)!.merge).toBeCloseTo(rate, 0);
    expect(f - st.facs[ME].prestige).toBeCloseTo(LIEGE.merge.fame, 6);
    st.facs[ME].prestige = 0;
    expect(mergeStall(st, ME, A)).toBe('名望不足');
    st.facs[ME].prestige = 100;
    const cap = st.counties.find((c) => c.id === st.facs[A].capital)!;
    cap.siege = { by: FOE, p: 0.3 } as typeof cap.siege;
    expect(mergeStall(st, ME, A)).toBe('治所失陷或被围');
    const p = bondOf(st, A)!.merge!; seasons(st, 1);
    expect(bondOf(st, A)!.merge).toBe(p);
    cap.siege = undefined; tilt(st, A, 60); stale(st);
    expect(mergeStall(st, ME, A)).toBe('离心过深');
    stopMerge(st, A);
    expect(bondOf(st, A)!.merge).toBeUndefined();
  });
  it('办成之后疆土、兵马、人物都归宗主；其余附庸离心上升，好感下降', () => {
    const st = game();
    heed(st, A, 5); rel(st, ME, A).opinion = 60; stale(st);
    startMerge(st, ME, A);
    const land = countiesOf(st, A).map((c) => c.id), men = armiesOf(st, A).map((a) => a.id), left = mergeLeft(st, ME, A), v = strayOf(st, C), op = rel(st, ME, C).opinion, who = st.chars.filter((c) => c.fac === A && c.status === 'active').map((c) => c.id);
    let n = 0; while (st.facs[A].alive && n < 60) { st.facs[ME].prestige = 100; tilt(st, A, -10); seasons(st, 1); n++; }
    expect(Math.abs(n - left)).toBeLessThanOrEqual(2);
    expect(land.every((id) => st.counties.find((c) => c.id === id)!.owner === ME)).toBe(true);
    expect(men.every((id) => st.armies.find((a) => a.id === id)?.fac === ME)).toBe(true);
    expect(who.every((id) => char(st, id)!.fac === ME)).toBe(true);
    expect(rel(st, ME, C).opinion).toBeCloseTo(op - LIEGE.merge.sour, 6);
    expect(strayOf(st, C)).toBeGreaterThan(v);
    expect(news(st)).toMatch(/归并臧霸军/);
    expect(faults(st)).toEqual([]);
  });
});

describe('外援与策动', () => {
  it('许了外援，附庸离心随其军力上升；至多两家；与宗主结盟则约定作废', () => {
    const st = game();
    heed(st, C, 40); rel(st, FOE, C).opinion = 10; stale(st);
    const v = strayOf(st, C), coin = st.facs[FOE].coin = 500;
    expect(whyBack(st, FOE, C)).toBeNull();
    expect(back(st, FOE, C)).toBe(true); stale(st);
    expect([backerOf(st, C), coin - st.facs[FOE].coin, backed(st, FOE)]).toEqual([FOE, LIEGE.back.coin, [C]]);
    expect(strayOf(st, C)).toBeGreaterThan(v + 3);
    expect(whyBack(st, 'liubiao', C)).toMatch(/已许其外援|疆界不相接/);
    rel(st, FOE, ME).ally = true;
    seasons(st, 1);
    expect(backerOf(st, C)).toBeUndefined();
  });
  it('约定外泄：宗主有了出兵之名，好感下降；收回则附庸寒心', () => {
    const st = game();
    heed(st, C, 40); rel(st, FOE, C).opinion = 10; st.facs[FOE].coin = 500; stale(st);
    back(st, FOE, C);
    expect(causes(st, ME, FOE).some((x) => x.cb === '诱其藩属')).toBe(false);
    const op = rel(st, FOE, ME).opinion;
    for (let i = 0; i < 80 && !bondOf(st, C)?.back?.seen; i++) { st.turn++; const b = bondOf(st, C)!; b.brew = undefined; vassalTick(st); if (!st.facs[C].overlord) break; }
    if (bondOf(st, C)?.back?.seen) {
      expect(causes(st, ME, FOE).some((x) => x.cb === '诱其藩属')).toBe(true);
      expect(rel(st, FOE, ME).opinion).toBeCloseTo(Math.max(-100, op - LIEGE.back.sour), 6);
      expect(st.pending.some((e) => e.title === '查知外援')).toBe(true);
      const x = rel(st, FOE, C).opinion;
      unback(st, FOE, C);
      expect([backerOf(st, C), x - rel(st, FOE, C).opinion]).toEqual([undefined, 15]);
    } else expect(st.facs[C].overlord).toBeUndefined();
  });
  it('策动要有眼线，耗去三十，离心上升二十；同一家隔八季', () => {
    const st = game(FOE);
    expect(whySow(st, FOE, C)).toMatch(/眼线须达 30/);
    st.facs[FOE].ring = { [C]: { n: 50, by: 'guest', at: st.turn } };
    const v = strayOf(st, C);
    expect(sow(st, FOE, C)).toBe(true); stale(st);
    expect(st.facs[FOE].ring![C].n).toBe(50 - SPY.lure);
    expect(strayOf(st, C)).toBeCloseTo(Math.min(100, v + SPY.tilt), 6);
    st.facs[FOE].ring![C].n = 60;
    expect(whySow(st, FOE, C)).toMatch(/季后方可取信/);
    expect(whySow(st, ME, C)).toBe('对方并非他国附庸');
  });
});

describe('举兵自立', () => {
  it('离心的同僚一同起兵，结为盟友；许了外援的对宗主出兵；此后宗主有名目讨伐', () => {
    const st = game();
    rel(st, FOE, B).opinion = 30; st.facs[FOE].coin = 500;
    heed(st, B, 90); heed(st, C, 90); heed(st, A, 5); stale(st);
    expect(followers(st, B)).toEqual([C]);
    const solo = daring(st, B);
    expect(back(st, FOE, B)).toBe(true); stale(st);
    expect(daring(st, B)).toBeGreaterThan(solo);
    expect(riseOdds(st, B)).toBeGreaterThan(0);
    expect(riseOdds(st, A)).toBe(0);
    breakFree(st, B); stale(st);
    expect([atWar(st, B, ME), atWar(st, C, ME), atWar(st, FOE, ME), st.facs[A].overlord]).toEqual([true, true, true, ME]);
    expect(rel(st, B, C).ally).toBe(true);
    expect(st.pending.some((e) => /举兵自立/.test(e.title))).toBe(true);
    stopWar(rel(st, B, ME));
    expect(causes(st, ME, B).some((x) => x.cb === '讨其背叛')).toBe(true);
    st.turn += LIEGE.sting + 1;
    expect(causes(st, ME, B).some((x) => x.cb === '讨其背叛')).toBe(false);
    expect(faults(st)).toEqual([]);
  });
  it('玩家的附庸先露反状，隔季才举兵；离心消了，反状也就没了', () => {
    let rose = 0;
    for (let k = 0; k < 6; k++) {
      const st = game(); st.rngState = 1000 + k * 77;
      let brewAt = -1;
      for (let i = 0; i < 30 && st.facs[C].overlord; i++) {
        rel(st, ME, C).opinion = -80; tilt(st, C, 30); st.turn++; vassalTick(st); stale(st);
        const b = bondOf(st, C)?.brew;
        if (b !== undefined && brewAt < 0) { brewAt = st.turn; expect(st.facs[C].overlord).toBe(ME); }
      }
      if (!st.facs[C].overlord) { rose++; expect(brewAt).toBeGreaterThan(0); expect(st.turn).toBeGreaterThan(brewAt); }
    }
    expect(rose).toBeGreaterThan(3);
    const st = game(); tilt(st, C, 10); bondOf(st, C)!.brew = st.turn; heed(st, C, 5); stale(st);
    seasons(st, 1);
    expect(bondOf(st, C)?.brew).toBeUndefined();
  });
  it('自己身为附庸：离心不由人算，可向与宗主有隙者求援，自立之日一同出兵', () => {
    const st = game(B);
    expect(strays(st, B)).toBe(false);
    rel(st, FOE, ME).opinion = 20; rel(st, FOE, B).opinion = 40;
    expect(whySeek(st, B, FOE)).toMatch(/并无嫌隙/);
    rel(st, FOE, ME).opinion = -50;
    expect(whySeek(st, B, FOE)).toBeNull();
    expect(seek(st, B, FOE)).toBe(true);
    breakFree(st, B);
    expect([st.facs[B].overlord, atWar(st, B, ME), atWar(st, FOE, ME)]).toEqual([undefined, true, true]);
    expect(st.pending.at(-1)!.title).toBe('举兵自立');
  });
});

describe('藩属的几件事', () => {
  const def = (id: string) => DEFS.find((d) => d.id === id)!;
  /** 每个选项各走一遍，走完没有坏数据 */
  const every = (st: GameState, id: string, look?: (s: GameState, opt: string, ev: GameEvent) => void) => {
    const d = def(id); expect(d.who(st), id).toBe(st.player);
    const card = d.make(structuredClone(st), st.player);
    expect(card.options.length).toBeGreaterThan(2);
    for (const o of card.options) {
      if (o.disabled) continue;
      const s = structuredClone(st); stale(s);
      const ev = { id: 'x', def: id, ...d.make(s, s.player) } as GameEvent;
      d.apply(s, s.player, o.id, ev); stale(s);
      expect(faults(s), `${id} ${o.id}`).toEqual([]);
      look?.(s, o.id, ev);
    }
    d.make(st, st.player);
    return st;
  };
  it('藩属将叛：赏赐、质子、讨伐各有结果；报过一回不再报', () => {
    const st = game(); heed(st, C, 80); bondOf(st, C)!.brew = st.turn; stale(st);
    const v = strayOf(st, C);
    every(st, 'li_brew', (s, opt) => {
      if (opt === 'ci') { expect(strayOf(s, C)).toBeLessThan(v - 20); expect(bondOf(s, C)!.brew).toBeUndefined(); }
      if (opt === 'zhi') expect(!!rel(s, ME, C).hostage || atWar(s, ME, C)).toBe(true);
      if (opt === 'xian') { expect(atWar(s, ME, C)).toBe(true); expect(s.facs[A].overlord).toBe(ME); }
      if (opt === 'jing') expect(bondOf(s, C)!.brew).toBeDefined();
    });
    expect(def('li_brew').who(st)).toBeNull();
  });
  it('藩属请封：册封、监国、收城', () => {
    const st = game(); st.flags[`reign_${C}`] = st.turn; stale(st);
    const n = countiesOf(st, C).length, since = st.facs[C].vassalSince!;
    every(st, 'li_heir', (s, opt) => {
      if (opt === 'jian') expect(s.facs[C].vassalSince).toBe(since - 8);
      if (opt === 'shou') expect(countiesOf(s, C).length).toBe(n - 1);
    });
    expect(def('li_heir').who(st)).toBeNull();
  });
  it('他国藩属求援：许了就是外援；告了密，两家交恶', () => {
    const st = game(FOE); heed(st, C, 70); st.facs[FOE].coin = 500; rel(st, FOE, C).opinion = 20; stale(st);
    every(st, 'li_plea', (s, opt, ev) => {
      const x = String(ev.data?.s);
      if (opt === 'xu') expect(backerOf(s, x)).toBe(FOE);
      if (opt === 'gao') expect(rel(s, FOE, ME).opinion).toBeGreaterThan(rel(st, FOE, ME).opinion);
    });
    expect(def('li_plea').who(st)).toBeNull();
  });
  it('密使来约：受了就有外援；送交宗主，贡赋改为减免', () => {
    const st = game(B); rel(st, FOE, ME).opinion = -60; rel(st, FOE, B).opinion = 40; stale(st);
    every(st, 'li_offer', (s, opt) => {
      if (opt === 'shou') expect(backerOf(s, B)).toBeTruthy();
      if (opt === 'song') expect(bondOf(s, B)!.tax).toBe('light');
    });
  });
});

describe('电脑也照着来', () => {
  it('离心的宽待，安分的逐季归并；有仇的去拉拢其附庸', () => {
    const st = game(FOE);
    st.facs[ME].coin = 500; heed(st, C, 60); stale(st);
    for (let i = 0; i < 12; i++) { aiLiege(st, ME); st.turn++; stale(st); }
    expect(['light', 'shield']).toContain(bondOf(st, C)!.tax);
    for (const s of [A]) { heed(st, s, 5); rel(st, ME, s).opinion = 70; st.facs[s].vassalSince = st.turn - 20; } stale(st);
    st.facs[ME].prestige = 300;
    const going = () => [A, B, C].filter((s) => bondOf(st, s)?.merge !== undefined);
    for (let i = 0; i < 60 && !going().length; i++) aiLiege(st, ME);
    expect(going().length).toBe(1); // 同时至多一家
    const s2 = game('liubiao'); s2.facs[FOE].coin = 900; startWar(s2, FOE, ME); heed(s2, C, 60); rel(s2, FOE, C).opinion = 20; stale(s2);
    for (let i = 0; i < 200 && !backed(s2, FOE).length; i++) aiEntice(s2, FOE);
    expect(backed(s2, FOE).length).toBe(1);
  });
  it('走上两年，约都对得上，没有坏数据', () => {
    const st = game();
    makeAlliance(st, FOE, 'liubiao');
    setOwner(st, st.counties.find((c) => c.owner === 'none') ?? st.counties[0], ME);
    for (let i = 0; i < 90 * 8 && !st.over; i++) { tickDay(st, { aiAll: true } as never); }
    expect(faults(st)).toEqual([]);
  });
});
