// 细作、名目、宿敌、声势：眼线怎么长怎么露馅、拿来办什么事；谁能认作宿敌、声势怎么消长（realm/spy.ts、realm/rival.ts、world/ring.ts、world/rival.ts）
import { describe, expect, it } from 'vitest';
import { fresh } from './fresh';
import { faults } from './invariants';
import { keepArmies } from '../src/engine/core/armies';
import { stale } from '../src/engine/core/memo';
import { RIOT, RIVAL, SPY } from '../src/engine/core/rules';
import type { BattleReport, FacId, GameState } from '../src/engine/core/types';
import { char, claimed, countiesOf, county, idleOf, postOf, rel, startWar, stopWar } from '../src/engine/core/util';
import { causes, casusBelli } from '../src/engine/realm/cause';
import { allyAcceptance, declareWar, makeAlliance, schemeChance } from '../src/engine/realm/diplo';
import { applyTerms, termCost, termsFrom } from '../src/engine/realm/peace';
import { dropRival, nameRival, neverRival, rivalPicks, rivalTick, strike, whyNotRival } from '../src/engine/realm/rival';
import { agents, forge, forgeables, forgeCost, recallSpy, ringRate, riskOf, sendSpy, setGuard, smear, smeared, spyMost, spyTick, stir, stirables, whyForge, whyNever, whySmear, whySpy, whyStir } from '../src/engine/realm/spy';
import { setGovernor } from '../src/engine/people/posts';
import { known, visibleSet } from '../src/engine/world/fog';
import { setOwner } from '../src/engine/world/land';
import { neighbors } from '../src/engine/world/map';
import { modSources, modsOf } from '../src/engine/world/mods';
import { GUEST, depth, inside, ringsInto, whisper } from '../src/engine/world/ring';
import { cheer, isRival, poise } from '../src/engine/world/rival';
import { strikeOff } from '../src/engine/world/staff';
import { borders, power } from '../src/engine/world/facts';
import { waryOf } from '../src/engine/world/wary';

const ME = 'cao', FOE = 'liubiao';
/** 200 年的曹操军，朝中腾出几位闲人，钱够用，与刘表相安无事 */
function game(): GameState {
  const st = fresh({ player: ME, scenario: '200', seed: 5 });
  st.pending = [];
  for (const F of Object.values(st.facs)) { F.claims = []; F.ring = F.rivals = F.forged = F.vigor = F.guard = undefined; }
  st.facs[ME].coin = 900; st.facs[ME].offices = {};
  for (const id of ['xunyu', 'guojia', 'jiaxu', 'chengyu', 'xunyou']) { const c = char(st, id); if (c?.fac === ME) { for (const x of st.counties) if (x.governor === id) x.governor = undefined; for (const k of ['advisor', 'steward'] as const) if (st.facs[ME][k] === id) st.facs[ME][k] = undefined; } }
  stale(st);
  return st;
}
const seasons = (st: GameState, n: number, each?: (st: GameState) => void) => { for (let i = 0; i < n; i++) { spyTick(st); st.turn++; each?.(st); } };
const news = (st: GameState) => [...st.log.map((x) => x.text), ...st.pending.map((e) => e.title)].join('｜');

describe('眼线', () => {
  it('派人要花钱，人从此有了差事；每季照明细长，至多同时经营两家，称王以后三家', () => {
    const st = game(), F = st.facs[ME], who = agents(st, ME)[0], coin = F.coin;
    expect(whySpy(st, ME, FOE)).toBeNull();
    expect(sendSpy(st, ME, FOE, who.id)).toBe(true);
    expect([F.coin, postOf(st, who.id).kind, idleOf(st, ME).includes(who)]).toEqual([coin - SPY.coin, 'spy', false]);
    const { v, parts } = ringRate(st, ME, FOE);
    expect(v).toBeCloseTo(parts.reduce((s, x) => s + x.v, 0), 6);
    seasons(st, 1);
    expect(depth(st, ME, FOE)).toBeCloseTo(v, 6);
    expect(whySpy(st, ME, FOE)).toBe('已有人在彼处经营');
    const next = Object.keys(st.facs).find((o) => o !== FOE && borders(st, ME, o) && !whySpy(st, ME, o))!;
    expect(sendSpy(st, ME, next)).toBe(true);
    expect(F.ring![next].by).toBe(GUEST);
    const third = Object.keys(st.facs).find((o) => !F.ring![o] && borders(st, ME, o) && !whyNever(st, ME, o))!;
    expect(whySpy(st, ME, third)).toMatch(/至多/);
    F.rank = 2;
    expect([spyMost(F), whySpy(st, ME, third)]).toEqual([3, null]);
    expect(faults(st)).toEqual([]);
  });
  it('谋略高的长得快；对方有人缉捕，打个对折', () => {
    const st = game(), L = agents(st, ME), best = L[0];
    expect(best.wit).toBeGreaterThan(SPY.guest);
    const a = ringRate(st, ME, FOE, best.id).v, g = ringRate(st, ME, FOE, GUEST).v;
    expect(a).toBeGreaterThan(g);
    setGuard(st, FOE, idleOf(st, FOE)[0]?.id ?? st.facs[FOE].advisor);
    st.facs[FOE].guard ??= st.facs[FOE].ruler;
    expect(ringRate(st, ME, FOE, best.id).v).toBeCloseTo(a / 2, 6);
  });
  it('召回之后没人主持，一季季散去，散尽就没有了；人另有任用也算撤回', () => {
    const st = game(), who = agents(st, ME)[0];
    sendSpy(st, ME, FOE, who.id);
    st.facs[ME].ring![FOE].n = 7;
    setGovernor(st, countiesOf(st, ME).find((c) => c.kind === 'seat')!.id, who.id);
    expect(st.facs[ME].ring![FOE].by).toBeUndefined();
    seasons(st, 1);
    expect(depth(st, ME, FOE)).toBe(7 - SPY.rot);
    seasons(st, 2);
    expect(st.facs[ME].ring).toBeUndefined();
    sendSpy(st, ME, FOE); recallSpy(st, ME, FOE);
    expect(st.facs[ME].ring![FOE].by).toBeUndefined();
  });
  it('朝廷、叛军、自家附庸、远在天边的，派不得人', () => {
    const st = game();
    expect(whyNever(st, ME, ME)).toBeTruthy();
    expect(whyNever(st, ME, 'daqin')).toMatch(/过远/);
    st.facs[FOE].overlord = ME;
    expect(whyNever(st, ME, FOE)).toBe('对方为本方附庸');
    const old = fresh({ player: 'liubei', scenario: '184', seed: 5 });
    expect([whyNever(old, 'liubei', 'han'), whyNever(old, 'liubei', 'huangjin')]).toEqual(['朝廷所在，不便遣人', '叛军聚散无常，无从经营']);
  });
  it('深到二十，看得见其军情；越深，围城越快、计策越容易成', () => {
    const st = game();
    const near = visibleSet(st, ME), deep = countiesOf(st, FOE).find((c) => !near.has(c.id))!.id, p0 = schemeChance(st, ME, 'jieliang', FOE); // 与本方不相邻的一处
    expect(known(st, ME, FOE)).toBe(false);
    sendSpy(st, ME, FOE);
    st.facs[ME].ring![FOE].n = SPY.see - 1;
    expect([known(st, ME, FOE), visibleSet(st, ME).has(deep)]).toEqual([false, false]);
    st.facs[ME].ring![FOE].n = 50;
    expect(known(st, ME, FOE)).toBe(true);
    for (const c of countiesOf(st, FOE)) expect(visibleSet(st, ME).has(c.id)).toBe(true);
    expect(inside(st, ME, FOE)).toBeCloseTo(SPY.siege / 2, 9);
    st.facs[ME].ring![FOE].n = 25; // 胜算有顶，浅一些才看得出添了多少
    const more = schemeChance(st, ME, 'jieliang', FOE) - p0, w = whisper(st, ME, FOE); // 对方的防备另打一点折扣
    expect(more).toBeGreaterThan(w * 0.8); expect(more).toBeLessThanOrEqual(w + 1e-9);
  });
  it('深了会露馅：折去一截，两季不长，好感受损，主持的人可能被擒；门客擒不住', () => {
    let caught = 0, blown = 0;
    for (let seed = 1; seed <= 150; seed++) {
      const st = game(); st.rngState = seed * 7919;
      const who = seed % 2 ? agents(st, ME)[0] : undefined, op = rel(st, ME, FOE).opinion;
      sendSpy(st, ME, FOE, who?.id);
      const r = st.facs[ME].ring![FOE];
      r.n = SPY.see - 1; expect(riskOf(st, ME, FOE)).toBe(0);
      r.n = 60; expect(riskOf(st, ME, FOE)).toBeGreaterThan(0);
      setGuard(st, FOE, st.facs[FOE].ruler); // 对方缉捕得紧，容易露馅
      const v = ringRate(st, ME, FOE).v;
      spyTick(st);
      if (r.n > 60) { expect(r.n).toBeCloseTo(60 + v, 6); continue; }
      blown++;
      expect(r.n).toBeCloseTo(60 + v - SPY.drop, 6);
      expect(rel(st, ME, FOE).opinion).toBe(op - SPY.sour);
      const n = r.n; let still = 0;
      for (let i = 0; i < SPY.cold; i++) { st.turn++; if (r.by) { expect(ringRate(st, ME, FOE).v).toBe(0); still++; } }
      expect(r.n).toBe(n); if (r.by) expect(still).toBe(SPY.cold);
      if (who?.status === 'captive') { caught++; expect([who.captor, r.by]).toEqual([FOE, undefined]); expect(news(st)).toContain('细作事泄'); } else if (!who) expect(r.by).toBe(GUEST);
      expect(faults(st)).toEqual([]);
    }
    expect(blown).toBeGreaterThan(4); expect(caught).toBeGreaterThan(0); expect(caught).toBeLessThan(blown);
  });
  it('设了缉捕的人，才查得出境内有谁的眼线；那人被擒或投了别家，差事自然撤去', () => {
    const st = game();
    sendSpy(st, FOE, ME); st.facs[FOE].ring![ME].n = 30;
    expect(ringsInto(st, ME).map((x) => x.f)).toEqual([FOE]);
    const g = agents(st, ME)[0];
    expect(setGuard(st, ME, g.id)).toBe(true);
    expect(postOf(st, g.id).kind).toBe('guard');
    expect(setGuard(st, ME, g.id)).toBe(false); // 已有差事的不能再派
    g.fac = FOE; spyTick(st);
    expect(st.facs[ME].guard).toBeUndefined();
  });
});

describe('造作名目、煽动、边报', () => {
  const deep = (n = 100) => { const st = game(); sendSpy(st, ME, FOE); st.facs[ME].ring![FOE].n = n; return st; };
  it('眼线够、挨着边，才造得出名目；十年之内据此宣战不损大义，议和要地也便宜', () => {
    const st = deep(SPY.claim - 1);
    expect(whyForge(st, ME, FOE)).toMatch(/眼线须达/);
    st.facs[ME].ring![FOE].n = 60;
    const L = forgeables(st, ME, FOE), x = L[0], c = x.L.find((y) => y.id !== st.facs[FOE].capital) ?? x.L[0];
    expect(L.length).toBeGreaterThan(0);
    for (const y of L) expect(y.L.some((z) => neighbors(z.id).some((n) => county(st, n).owner === ME))).toBe(true);
    expect(casusBelli(st, ME, FOE)).not.toBe('宣称其地');
    const dear = termCost(st, { k: 'cede', by: FOE, c: c.id }, ME), op = rel(st, ME, FOE).opinion;
    expect(forge(st, ME, FOE, x.jun)).toBe(true);
    expect([claimed(st, ME, x.jun), depth(st, ME, FOE), rel(st, ME, FOE).opinion]).toEqual([true, 60 - SPY.claim, op - SPY.claimSour]);
    expect(causes(st, ME, FOE).some((y) => y.cb === '宣称其地' && y.at === x.jun)).toBe(true);
    expect(termCost(st, { k: 'cede', by: FOE, c: c.id }, ME)).toBeLessThanOrEqual(dear);
    expect(forgeCost(st, ME)).toBe(Math.round(SPY.claim * (1 + SPY.claimMore))); // 手里已有一桩，下一桩贵两成半
    expect(forge(st, ME, FOE, x.jun)).toBe(false);
    const legit = st.facs[ME].legit;
    declareWar(st, ME, FOE, causes(st, ME, FOE).find((y) => y.cb === '宣称其地')!);
    expect(st.facs[ME].legit).toBe(legit);
  });
  it('名目满十年失效；已是故土、已有永久宣称的，不必再留', () => {
    const st = deep(60), x = forgeables(st, ME, FOE)[0];
    forge(st, ME, FOE, x.jun);
    recallSpy(st, ME, FOE);
    seasons(st, SPY.claimFor - 1);
    expect(claimed(st, ME, x.jun)).toBe(true);
    seasons(st, 1);
    expect([claimed(st, ME, x.jun), st.facs[ME].forged]).toEqual([false, undefined]);
    const s2 = deep(60), y = forgeables(s2, ME, FOE)[0];
    forge(s2, ME, FOE, y.jun); s2.facs[ME].claims.push(y.jun);
    seasons(s2, 1);
    expect([claimed(s2, ME, y.jun), s2.facs[ME].forged]).toEqual([true, undefined]);
  });
  it('盟友、宗主面前不用这些手段', () => {
    const st = deep();
    rel(st, ME, FOE).ally = true;
    expect([whyForge(st, ME, FOE), whyStir(st, ME, FOE), whySmear(st, ME, FOE)]).toEqual(Array(3).fill('两家有盟约或主从之分'));
  });
  it('煽动：民变添一截，民心降一截，治所动不得', () => {
    const st = deep(), L = stirables(st, FOE), c = L[0], order = c.order;
    expect(L.some((x) => x.id === st.facs[FOE].capital)).toBe(false);
    expect(stir(st, ME, st.facs[FOE].capital)).toBe(false);
    expect(stir(st, ME, c.id)).toBe(true);
    expect([c.riot, c.order, depth(st, ME, FOE)]).toEqual([SPY.riot, Math.max(0, order - SPY.order), 100 - SPY.stir]);
    c.order = RIOT.at - 20; st.facs[ME].ring![FOE].n = 100;
    stir(st, ME, c.id); stir(st, ME, c.id);
    expect(c.riot).toBeLessThanOrEqual(100);
  });
  it('边报：四邻对它的戒心各添一截；同一家两年之内只有人信一回，不论谁造的', () => {
    const st = deep(), L = smeared(st, ME, FOE);
    expect(L.length).toBeGreaterThan(0); expect(L).not.toContain(ME);
    const was = L.map((x) => waryOf(st, FOE, x));
    expect(smear(st, ME, FOE)).toBe(true);
    L.forEach((x, i) => expect(waryOf(st, FOE, x)).toBeCloseTo(Math.min(100, was[i] + SPY.dread), 6));
    st.facs[ME].ring![FOE].n = 100;
    expect(whySmear(st, ME, FOE)).toMatch(/季后方可取信/);
    const other = L[0]; st.facs[other].ring = { [FOE]: { n: 100, by: GUEST, at: st.turn } };
    expect(whySmear(st, other, FOE)).toMatch(/季后方可取信/);
    st.turn += SPY.smearGap;
    expect(whySmear(st, ME, FOE)).toBeNull();
  });
});

describe('宿敌与声势', () => {
  const report = (w: FacId, l: FacId) => ({ d: 1, att: { fac: w }, def: { fac: l } }) as unknown as BattleReport;
  it('够得着、旗鼓相当、没有盟约的才认得；至多三家', () => {
    const st = game(), L = rivalPicks(st, ME);
    expect(L.length).toBeGreaterThan(3);
    for (const o of L) expect(power(st, o)).toBeGreaterThanOrEqual(power(st, ME) * RIVAL.weak);
    const op = rel(st, ME, L[0]).opinion;
    for (const o of L.slice(0, 3)) expect(nameRival(st, ME, o)).toBe(true);
    expect(rel(st, ME, L[0]).opinion).toBe(Math.max(-100, op - RIVAL.sour));
    expect(whyNotRival(st, ME, L[3])).toMatch(/至多/);
    expect([isRival(st, ME, L[0]), isRival(st, L[0], ME), nameRival(st, ME, L[0])]).toEqual([true, false, false]);
    expect(neverRival(st, ME, 'daqin')).toBe('相距过远');
    const weak = Object.keys(st.facs).find((o) => st.facs[o].alive && !neverRival(st, ME, o) && power(st, o) < power(st, ME) * RIVAL.weak && !st.facs[o].overlord && !rel(st, ME, o).ally)!;
    expect(whyNotRival(st, ME, weak, false)).toMatch(/不及本方四成/);
    expect(faults(st)).toEqual([]);
  });
  it('宿敌之间结不得盟；若因故成了盟友，宿敌之名自去', () => {
    const st = game();
    nameRival(st, FOE, ME);
    expect(allyAcceptance(st, FOE, ME)).toEqual({ ok: false, why: '宿敌之间不能结盟' });
    makeAlliance(st, ME, FOE);
    expect(isRival(st, FOE, ME)).toBe(false);
  });
  it('向宿敌宣战师出有名，声势见长，两年之内只算一回', () => {
    const st = game(), legit = st.facs[ME].legit;
    nameRival(st, ME, FOE);
    expect(causes(st, ME, FOE).map((x) => x.cb)).toContain('折其威势');
    expect(causes(st, FOE, ME).map((x) => x.cb)).not.toContain('折其威势'); // 单方面认的，只有这一方有名目
    declareWar(st, ME, FOE, causes(st, ME, FOE).find((x) => x.cb === '折其威势')!);
    expect([st.facs[ME].legit, st.facs[ME].vigor]).toEqual([legit, RIVAL.war]);
    strike(st, ME, FOE); expect(st.facs[ME].vigor).toBe(RIVAL.war);
    st.turn += RIVAL.again; strike(st, ME, FOE); expect(st.facs[ME].vigor).toBe(RIVAL.war * 2);
  });
  it('胜负、得地、谢罪都折成声势；一季的战功有封顶；平日向底子回落', () => {
    const st = game();
    nameRival(st, ME, FOE); nameRival(st, FOE, ME);
    cheer(st, FOE, 50);
    rivalTick(st, Array(6).fill(report(ME, FOE)));
    expect(st.facs[ME].vigor).toBe(RIVAL.winMost + RIVAL.fade); // 底子四分，头一季往上添一分
    expect(st.facs[FOE].vigor).toBe(50 - RIVAL.winMost - RIVAL.fade);
    st.facs[ME].vigor = 30; const had = st.facs[FOE].vigor!, fame = st.facs[FOE].prestige;
    startWar(st, ME, FOE);
    expect(termsFrom(st, FOE, ME).some((t) => t.k === 'humble')).toBe(true);
    applyTerms(st, ME, FOE, [{ k: 'humble', by: FOE }]);
    expect([st.facs[ME].vigor, st.facs[FOE].vigor, st.facs[FOE].prestige]).toEqual([30 + RIVAL.humble, had - RIVAL.humble > 0.5 ? had - RIVAL.humble : undefined, Math.max(0, fame - RIVAL.shame)]);
    st.facs[ME].vigor = 5.5; rivalTick(st, []); expect(st.facs[ME].vigor).toBe(4.5); rivalTick(st, []); expect(st.facs[ME].vigor).toBe(poise(st, ME));
  });
  it('不是宿敌，和约里没有谢罪这一条', () => {
    const st = game(); startWar(st, ME, FOE);
    expect(termsFrom(st, FOE, ME).some((t) => t.k === 'humble')).toBe(false);
    stopWar(rel(st, ME, FOE));
  });
  it('五年以内解除要折名望；对方势衰、依附他人或覆灭，自然除名', () => {
    const st = game(), F = st.facs[ME];
    F.prestige = 30;
    nameRival(st, ME, FOE);
    expect(dropRival(st, ME, FOE)).toBe(true); expect(F.prestige).toBe(30 - RIVAL.fame); expect(F.rivals).toBeUndefined();
    nameRival(st, ME, FOE); st.turn += RIVAL.keep;
    dropRival(st, ME, FOE); expect(F.prestige).toBe(30 - RIVAL.fame);
    nameRival(st, ME, FOE); st.turn += RIVAL.again;
    keepArmies(st, (a) => a.fac !== FOE);
    for (const c of countiesOf(st, FOE).filter((x) => x.id !== st.facs[FOE].capital)) setOwner(st, c, 'none');
    stale(st);
    const v = F.vigor ?? 0;
    expect(power(st, FOE)).toBeLessThan(power(st, ME) * RIVAL.gone);
    rivalTick(st, []);
    expect([F.rivals, (F.vigor ?? 0) - v]).toEqual([undefined, RIVAL.wane + RIVAL.fade]);
  });
  it('与之交战而看着宿敌覆灭的，声势大振；眼线、名目、宿敌随之了结', () => {
    const st = game();
    nameRival(st, ME, FOE); sendSpy(st, ME, FOE); st.facs[ME].ring![FOE].n = 40;
    startWar(st, ME, FOE);
    for (const c of countiesOf(st, FOE)) setOwner(st, c, ME);
    keepArmies(st, (a) => a.fac !== FOE);
    strikeOff(st, FOE, { heir: ME }); stale(st);
    expect(st.facs[ME].vigor).toBe(RIVAL.fall);
    expect([st.facs[ME].rivals, st.facs[ME].ring?.[FOE], st.facs[FOE].rivals]).toEqual([undefined, undefined, undefined]);
  });
  it('声势越高好处越多，过五十另有一份；写在加成的明细里', () => {
    const st = game(), F = st.facs[ME], s0 = modsOf(st, F).sci ?? 0, l0 = modsOf(st, F).loyalty ?? 0;
    cheer(st, ME, 40);
    expect((modsOf(st, F).loyalty ?? 0) - l0).toBeCloseTo(RIVAL.full.loyalty * 0.4, 6); expect(modsOf(st, F).sci ?? 0).toBeCloseTo(s0, 6);
    cheer(st, ME, 20);
    expect((modsOf(st, F).sci ?? 0) - s0).toBeCloseTo(RIVAL.more.sci, 6);
    expect(modSources(st, F).some((x) => x.kind === 'vigor' && x.label === '声势 60')).toBe(true);
    cheer(st, ME, 500); expect(F.vigor).toBe(100); cheer(st, ME, -500); expect(F.vigor).toBeUndefined();
  });
});
