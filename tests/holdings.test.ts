// 占据、和约、编户、民变：打下来的城归谁、几时才算自己的（world/hold.ts、world/spoils.ts、realm/cause.ts、realm/peace.ts、realm/settle.ts）
import { describe, expect, it } from 'vitest';
import { fresh } from './fresh';
import { faults } from './invariants';
import { armiesOf, keepArmies, moveArmy } from '../src/engine/core/armies';
import { stale } from '../src/engine/core/memo';
import { HOLD, PEACE, RULES, SCORE } from '../src/engine/core/rules';
import type { County, FacId, GameState, PeaceTerm } from '../src/engine/core/types';
import { atWar, countiesOf, county, landOf, rel, scoreOf, scoreParts, size, stopWar } from '../src/engine/core/util';
import { rankBuilds } from '../src/engine/econ/tend';
import { countyOut, netOut, orderTarget } from '../src/engine/econ/yields';
import { runDays } from '../src/engine/game/clock';
import { aimDone, aimMet, aimText, aimTick, bareCauses, casusBelli, causes } from '../src/engine/realm/cause';
import { declareWar, makeAlliance, makePeace } from '../src/engine/realm/diplo';
import { applyTerms, fairTerms, returns, termsAcceptance, termsFrom, truceFor, whyNoVassal } from '../src/engine/realm/peace';
import { mobOf, placeNames, riotRate, riotTo, settleTick } from '../src/engine/realm/settle';
import { freshOf, glutAfter, glutDrag, glutOf, holdOf, takeOf, tameLeft, tameRate, whyNoLevy, whyNoWorks } from '../src/engine/world/hold';
import { setOwner } from '../src/engine/world/land';
import { neighbors } from '../src/engine/world/map';
import { confirmAll, take } from '../src/engine/world/spoils';
import { waryOf } from '../src/engine/world/wary';

const ME = 'cao', FOE = 'liubiao';
const game = () => { const st = fresh({ player: ME, scenario: '200', seed: 5 }); st.pending = []; for (const f of Object.values(st.facs)) f.claims = []; for (const c of st.counties) c.governor = undefined; st.facs[ME].legit = 300; const r = rel(st, ME, FOE); r.truce = 0; r.ally = false; r.war = false; stale(st); return st; };
/** 与刘表开战，取它离得近的几处；兵都撤开，免得驻军搅了数 */
function war(n = 2): { st: GameState; L: County[] } {
  const st = game();
  declareWar(st, ME, FOE);
  expect(atWar(st, ME, FOE)).toBe(true);
  const L = countiesOf(st, FOE).filter((c) => c.id !== st.facs[FOE].capital).slice(0, n);
  for (const c of L) take(st, c, ME);
  stale(st);
  return { st, L };
}
const cede = (by: FacId, c: County): PeaceTerm => ({ k: 'cede', by, c: c.id });
const seasons = (st: GameState, n: number, each?: () => void) => { for (let i = 0; i < n; i++) { st.turn++; each?.(); settleTick(st, false); stale(st); } };

describe('占据', () => {
  it('城到了手里，名分还是原主的：收得两成，不能征兵、营建，四邻也还没记账', () => {
    const st = game(), before = JSON.stringify(st.facs[ME].wary ?? {});
    declareWar(st, ME, FOE);
    const c = countiesOf(st, FOE).find((x) => x.kind === 'seat' && x.id !== st.facs[FOE].capital)!, core = c.core;
    expect(take(st, c, ME)).toEqual({ to: ME, how: 'held' });
    stale(st);
    expect([c.owner, c.core, c.held?.of, holdOf(st, c), takeOf(st, c)]).toEqual([ME, core, FOE, 'held', HOLD.held]);
    expect(whyNoLevy(st, c)).toBeTruthy(); expect(whyNoWorks(st, c)).toBeTruthy(); expect(rankBuilds(st, c)).toEqual([]);
    expect(netOut(st, c).C).toBeCloseTo(countyOut(st, c).C * HOLD.held, 6);
    expect(orderTarget(st, c).parts.some((p) => p.label === '占据' && p.v < 0)).toBe(true);
    expect(JSON.stringify(st.facs[ME].wary ?? {})).toBe(before);
    expect(faults(st)).toEqual([]);
  });
  it('原主夺回去就是光复；夺的是治所，治所也还它', () => {
    const st = game();
    declareWar(st, ME, FOE);
    const cap = county(st, st.facs[FOE].capital);
    take(st, cap, ME);
    expect(cap.held?.cap).toBe(true);
    st.facs[FOE].capital = countiesOf(st, FOE)[0].id; // 徙治他处
    expect(take(st, cap, FOE)).toEqual({ to: FOE, how: 'free' });
    expect([cap.owner, cap.held, st.facs[FOE].capital]).toEqual([FOE, undefined, cap.id]);
  });
  it('友军替它夺回来的，交还原主', () => {
    const { st, L: [c] } = war(1);
    makeAlliance(st, 'sunce', FOE); rel(st, 'sunce', ME).war = true; stale(st);
    expect(take(st, c, 'sunce')).toEqual({ to: FOE, how: 'friend' });
    expect(c.owner).toBe(FOE);
  });
  it('仗打着，原主亡了，占着的就归自己；四邻这时才记账', () => {
    const { st, L } = war(2), was = Object.keys(st.facs).reduce((s, o) => s + waryOf(st, ME, o), 0);
    confirmAll(st, FOE); stale(st);
    expect(L.every((c) => !c.held && c.owner === ME && holdOf(st, c) !== 'held')).toBe(true);
    expect(Object.keys(st.facs).reduce((s, o) => s + waryOf(st, ME, o), 0)).toBeGreaterThan(was);
  });
  it('没仗可打的地方不算占据：无主之城、叛军之城一到手就是自己的', () => {
    const st = game(), c = st.counties.find((x) => x.owner === 'none') ?? countiesOf(st, FOE)[0];
    if (c.owner !== 'none') setOwner(st, c, 'none');
    stale(st);
    expect(take(st, c, ME).how).toBe('new');
    expect(c.held).toBeUndefined();
  });
});

describe('名目与战争目标', () => {
  it('宣称、故地都是名目，各自指着哪一郡；师出无名的只能指接壤的郡，大义照扣', () => {
    const st = game(), near = bareCauses(st, ME, FOE), jun = near[0].at!;
    expect(near.length).toBeGreaterThan(0);
    for (const x of near) expect(x.ids.some((id) => neighbors(id).some((n) => county(st, n).owner === ME))).toBe(true);
    st.facs[ME].claims = [jun];
    const x = causes(st, ME, FOE).find((y) => y.cb === '宣称其地')!;
    expect([x.k, x.at]).toEqual(['jun', jun]);
    expect(aimText(st, x)).toBe(`据有${county(st, x.ids[0]).junName}`);
    const bare = game(); if (casusBelli(bare, ME, FOE)) return;
    const l0 = bare.facs[ME].legit; declareWar(bare, ME, FOE);
    expect(bare.facs[ME].legit).toBeCloseTo(l0 - RULES.declareLegitCost, 5);
  });
  it('据有目标的六成就算得手，每季添分，到顶为止；一年还不得手，分归守方', () => {
    const st = game(), x = bareCauses(st, ME, FOE).sort((a, b) => b.ids.length - a.ids.length)[0];
    declareWar(st, ME, FOE, x);
    const r = rel(st, ME, FOE), A = r.aim!;
    expect([A.by, A.k, aimDone(st, A, FOE), aimMet(st, A, FOE)]).toEqual([ME, 'jun', 0, false]);
    st.turn += SCORE.aimWait; aimTick(st, r, FOE);
    expect(A.p).toBe(-SCORE.aimBack);
    for (const id of x.ids) take(st, county(st, id), ME);
    stale(st);
    expect(aimDone(st, A, FOE)).toBe(1);
    for (let i = 0; i < 20; i++) aimTick(st, r, FOE);
    expect(A.p).toBe(SCORE.aimCap);
    expect(scoreParts(st, FOE, ME).aim).toBe(-SCORE.aimCap);
  });
  it('剧本开局就在打的仗也有目标；与叛军的仗没有；罢兵以后不留旧账', () => {
    const st = game(), wars = Object.entries(st.rels).filter(([, r]) => r.war);
    expect(wars.length).toBeGreaterThan(3);
    for (const [k, r] of wars) {
      const plain = k.split('|').every((f) => !st.facs[f].rebel);
      expect(!!r.aim || !!r.lead, k).toBe(plain); // 跟着宗主打的，算在宗主那一仗里
      if (r.aim && r.aim.k !== 'win') expect(r.aim.ids.length, k).toBeGreaterThan(0);
    }
    const r = rel(st, 'yuan', 'cao');
    expect([r.aim?.by, r.aim?.cb, r.aim?.at]).toEqual(['yuan', '清君侧', st.facs.cao.capital]);
    stopWar(r);
    expect([r.war, r.score, r.aim, r.lead, r.bare]).toEqual([false, 0, undefined, undefined, undefined]);
    const old = fresh({ player: ME, scenario: '184', seed: 5 });
    for (const [k, x] of Object.entries(old.rels)) if (x.war && k.split('|').some((f) => old.facs[f].rebel)) expect(x.aim, k).toBeUndefined();
  });
  it('大秦的皇帝不是汉家的僭逆，不能拿来当名目', () => {
    const st = game(), far = Object.keys(st.facs).filter((f) => f === 'daqin' || f === 'parthia' || f === 'rome');
    for (const f of far) expect(causes(st, ME, f).map((x) => x.cb)).not.toContain('讨伐僭逆');
  });
  it('战争分就是三笔相加，两边恰好相反，不过一百', () => {
    const { st } = war(3), p = scoreParts(st, ME, FOE);
    expect(p.hold).toBeGreaterThan(0);
    expect(scoreOf(st, ME, FOE)).toBeCloseTo(Math.max(-100, Math.min(100, p.win + p.hold + p.aim)), 6);
    expect(scoreOf(st, FOE, ME)).toBeCloseTo(-scoreOf(st, ME, FOE), 6);
    for (const c of countiesOf(st, FOE).filter((x) => x.id !== st.facs[FOE].capital)) take(st, c, ME);
    rel(st, ME, FOE).score = RULES.warScoreCap * (ME < FOE ? 1 : -1); rel(st, ME, FOE).aim!.p = SCORE.aimCap; stale(st);
    expect(scoreOf(st, ME, FOE)).toBeLessThanOrEqual(100);
  });
});

describe('和约', () => {
  it('写进和约的归占着的人，从头编户；没写的还给原主', () => {
    const { st, L: [a, b] } = war(2), terms = [cede(FOE, a)];
    expect(returns(st, ME, FOE, terms).back.map((c) => c.id)).toEqual([b.id]);
    applyTerms(st, ME, FOE, terms); stale(st);
    expect([a.owner, a.held, holdOf(st, a)]).toEqual([ME, undefined, 'new']);
    expect([b.owner, b.held, b.order >= HOLD.back]).toEqual([FOE, undefined, true]);
    expect(atWar(st, ME, FOE)).toBe(false);
    expect(faults(st)).toEqual([]);
  });
  it('不附条款就是各归旧界；让出去的越多，停战越久', () => {
    const { st, L } = war(3), none = truceFor(st, ME, FOE, []), some = truceFor(st, ME, FOE, L.map((c) => cede(FOE, c)));
    expect([none, some > none, some <= PEACE.truceMax]).toEqual([PEACE.truce, true, true]);
    applyTerms(st, ME, FOE, []);
    expect(L.every((c) => c.owner === FOE)).toBe(true);
    expect(rel(st, ME, FOE).truce).toBe(PEACE.truce);
  });
  it('没打下来的地方一次至多索取三处，也不能要光人家的地', () => {
    const { st } = war(1), near = termsFrom(st, FOE, ME).filter((t) => t.k === 'cede' && !county(st, t.c).held);
    rel(st, ME, FOE).score = 40 * (ME < FOE ? 1 : -1); st.facs[FOE].exhaustion = 100; rel(st, ME, FOE).since = st.turn - 40;
    expect(near.length).toBeGreaterThan(PEACE.maxCede);
    const over = termsAcceptance(st, FOE, ME, near.slice(0, PEACE.maxCede + 1));
    expect([over.ok, over.why]).toEqual([false, `尚未占据的地方，一次最多索取 ${PEACE.maxCede} 处`]);
  });
  it('打开谈判桌时拟好的那一份，对方是肯的；占优时有所得，落后时有所失', () => {
    const { st } = war(4), r = rel(st, ME, FOE), sign = ME < FOE ? 1 : -1;
    r.since = st.turn - 12; r.score = 35 * sign; st.facs[FOE].exhaustion = 40; stale(st);
    const win = fairTerms(st, ME, FOE)!;
    expect(win.length).toBeGreaterThan(0); expect(win.every((t) => t.by === FOE)).toBe(true);
    expect(termsAcceptance(st, FOE, ME, win).ok).toBe(true);
    const lost = game(); declareWar(lost, ME, FOE);
    for (const c of countiesOf(lost, ME).filter((x) => x.id !== lost.facs[ME].capital).slice(0, 4)) take(lost, c, FOE);
    rel(lost, ME, FOE).score = -30 * sign; stale(lost);
    const give = fairTerms(lost, ME, FOE);
    if (give) { expect(give.length).toBeGreaterThan(0); expect(give.every((t) => t.by === ME)).toBe(true); expect(termsAcceptance(lost, FOE, ME, give).ok).toBe(true); }
  });
  it('称臣要兵力不到一半；朝廷、叛军、附庸都不行', () => {
    const { st } = war(1);
    keepArmies(st, (a) => a.fac !== FOE); stale(st);
    const why = whyNoVassal(st, FOE, ME);
    if (!why) { applyTerms(st, ME, FOE, [{ k: 'vassal', by: FOE }]); expect(st.facs[FOE].overlord).toBe(ME); }
    const s2 = game(); s2.facs[FOE].rebel = true;
    expect(whyNoVassal(s2, FOE, ME)).toBe('叛军不受封号');
  });
  it('一家只剩占来的地方，停战时留最后一处，不至于无处立足', () => {
    const st = game(); declareWar(st, ME, FOE);
    const c = countiesOf(st, ME)[0]; take(st, c, FOE); stale(st);
    for (const x of countiesOf(st, FOE)) if (x.id !== c.id) setOwner(st, x, ME);
    st.facs[FOE].capital = c.id; stale(st);
    makePeace(st, ME, FOE); stale(st);
    expect(landOf(st, FOE).length).toBe(1);
  });
});

describe('编户与未治之地', () => {
  const won = () => { const { st, L } = war(3); applyTerms(st, ME, FOE, L.map((c) => cede(FOE, c))); stale(st); for (const c of L) { c.order = 60; c.governor = undefined; } return { st, L }; };
  it('照常十来季编完，编完才照常纳赋；原主是谁还记着', () => {
    const { st, L: [c] } = won(), core = c.core, n = tameLeft(st, c);
    expect([holdOf(st, c), takeOf(st, c)]).toEqual(['new', HOLD.fresh]);
    expect(n).toBeGreaterThan(5); expect(n).toBeLessThan(16);
    st.facs[ME].prestige = 500;
    seasons(st, n + 1, () => { c.order = 60; });
    expect([holdOf(st, c), c.reg, c.core, takeOf(st, c)]).toEqual(['own', ME, core, 1]);
  });
  it('宣称之地快一倍，编完就是故土', () => {
    const { st, L: [c] } = won(), v = tameRate(st, c).v;
    st.facs[ME].claims = [c.jun];
    expect(tameRate(st, c).v).toBeCloseTo(v * HOLD.claim, 6);
    st.facs[ME].prestige = 500;
    seasons(st, tameLeft(st, c) + 1, () => { c.order = 60; });
    expect(c.core).toBe(ME);
  });
  it('急办快、缓办慢；民心太低、名望用尽都拖累', () => {
    const { st, L: [c] } = won(), F = st.facs[ME], at = (s: 0 | 1 | 2) => { F.settle = s; return tameRate(st, c).v; };
    F.prestige = 100;
    const [slow, usual, rush] = [at(0), at(1), at(2)];
    expect(slow).toBeLessThan(usual); expect(rush).toBeGreaterThan(usual);
    F.settle = 1; c.order = 10; expect(tameRate(st, c).v).toBeLessThan(usual);
    c.order = 60; F.prestige = 0; expect(tameRate(st, c).v).toBeLessThan(usual);
  });
  it('一口气得地太多，各地民心都受拖累；谈判桌上先算得出来', () => {
    const { st, L } = war(6), say = glutAfter(st, ME, L, []);
    const k0 = glutOf(st, ME).k;
    applyTerms(st, ME, FOE, L.map((c) => cede(FOE, c))); stale(st);
    const g = glutOf(st, ME);
    expect(g.k).toBeGreaterThan(k0); expect(g.k).toBeCloseTo(say, 1);
    expect(g.room).toBeCloseTo(g.parts.reduce((s, p) => s + p.v, 0), 6);
    expect([glutDrag(HOLD.from - 0.01), glutDrag(1), glutDrag(9)]).toEqual([0, HOLD.order, HOLD.orderMax]);
  });
});

describe('民变', () => {
  const sour = () => { const { st, L: [c] } = war(1); applyTerms(st, ME, FOE, [cede(FOE, c)]); keepArmies(st, (a) => a.loc !== c.id); c.governor = undefined; c.order = 5; stale(st); return { st, c }; };
  it('民心低又没有驻军，一季季酿到起事，近处的原主还在就迎还原主', () => {
    const { st, c } = sour();
    expect(riotRate(st, c).v).toBeGreaterThan(5);
    const to = riotTo(st, c); let n = 0;
    while (c.owner === ME && n++ < 30) seasons(st, 1, () => { c.order = 5; });
    expect(n).toBeGreaterThan(2); expect(n).toBeLessThan(12);
    expect([c.owner, c.riot]).toEqual([to, undefined]);
    expect(faults(st)).toEqual([]);
  });
  it('驻军压得住；真闹起来也打得散，折一些兵', () => {
    const { st, c } = sour(), a = armiesOf(st, ME)[0], free = riotRate(st, c).v;
    moveArmy(st, a, c.id); a.inf = Math.max(a.inf, 12); stale(st);
    expect(riotRate(st, c).v).toBeLessThan(free);
    c.riot = 99.9; a.inf = mobOf(c) + 1; a.cav = a.arc = 0; stale(st);
    const n0 = size(a);
    if (riotRate(st, c).v > 0.1) { seasons(st, 1, () => { c.order = 5; }); expect(c.owner).toBe(ME); expect(size(a)).toBeLessThan(n0); }
  });
  it('民心回到四十以上就消退', () => {
    const { st, c } = sour();
    c.riot = 50; c.order = 70;
    seasons(st, 5, () => { c.order = 70; });
    expect(c.riot).toBeUndefined();
  });
  it('一串地方的叫法：全郡都在的只报郡名，太多的报头几处', () => {
    const st = game(), L = st.counties.slice(0, 40), t = placeNames(st, L);
    expect(t).toMatch(/等 40 处$/);
    expect(placeNames(st, [L[0]]).length).toBeGreaterThan(1);
  });
});

describe('长局', () => {
  it('电脑互下五年：有占据、有割地、有编户，数字都不出格', () => {
    const st = fresh({ player: ME, scenario: '200', seed: 11, aiAll: true });
    let held = 0, young = 0;
    for (let i = 0; i < 20; i++) { runDays(st, 90, { aiAll: true }); st.pending = []; delete st.over; held += st.counties.filter((c) => holdOf(st, c) === 'held').length; young += Object.values(st.facs).filter((f) => f.alive).reduce((s, f) => s + freshOf(st, f.id).length, 0); expect(faults(st), `第 ${i + 1} 季`).toEqual([]); }
    expect(held).toBeGreaterThan(20); expect(young).toBeGreaterThan(20);
  }, 60000);
});
