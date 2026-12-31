import { describe, expect, it } from 'vitest';
import { fresh } from './fresh';
import { season } from './help';
import { SCENARIOS } from '../src/data/scenarios';
import { ABROAD, SITES } from '../src/data/sites';
import { HOME_TRIBE, TRIBE, TRIBE_CHARS, TRIBE_DEFS } from '../src/data/tribes';
import { armiesOf, keepArmies, moveArmy } from '../src/engine/core/armies';
import { drain } from '../src/engine/core/steps';
import type { GameState } from '../src/engine/core/types';
import { char, countiesOf, county, rel, size } from '../src/engine/core/util';
import { auxOf, isTribe, power } from '../src/engine/world/facts';
import { garrison } from '../src/engine/world/field';
import { setOwner } from '../src/engine/world/land';
import { kill } from '../src/engine/people/life';
import { casusBelli } from '../src/engine/realm/cause';
import { declareWar } from '../src/engine/realm/diplo';
import { transfer } from '../src/engine/realm/factions';
import { makeVassal, vassalAcceptance } from '../src/engine/realm/liege';
import { borrow, incite, inciteTarget, moodOf, openMart, raidOdds, revoltOdds, rise, sendHome, tribeWork, whyBorrow, whyMart } from '../src/engine/realm/tribe';
import { mergeArmies } from '../src/engine/war/war';
import { chooseEvent } from '../src/engine/tales/events';
import { TRIBE_TALES } from '../src/engine/tales/tribe_tales';
import { newGame } from '../src/engine/game/start';

const game = (player: string, scenario = '200', seed = 7) => fresh({ player, scenario, seed });
const fire = (st: GameState, id: string, f: string, opt: string) => {
  const d = TRIBE_TALES.find((x) => x.id === id)!;
  const ev = { ...d.make(st, f), id: 'x', def: id };
  expect(ev.options.length).toBeGreaterThanOrEqual(3);
  st.pending.push(ev);
  chooseEvent(st, 'x', opt);
  return ev;
};

describe('部族成为势力', () => {
  it('三个剧本开局：部族各有首领、兵马，世居之地不再是空地', () => {
    for (const S of ['184', '190', '200']) {
      const st = game(S === '200' ? 'liubei' : 'cao', S);
      for (const d of TRIBE_DEFS) {
        const F = st.facs[d.id];
        if (!SCENARIOS.find((x) => x.id === S)!.facs.some((f) => f.id === d.id)) { expect(F?.alive ?? false, d.id + S).toBe(false); continue; } // 林邑到一九〇年才自立，倭国大乱后伊都、投马并入邪马台，罗马三分要等一九三年
        expect(F?.alive, d.id + S).toBe(true);
        expect(char(st, F.ruler)?.status, d.id + S).toBe('active');
        expect(countiesOf(st, d.id).length, d.id + S).toBeGreaterThan(0);
        expect(armiesOf(st, d.id).length, d.id + S).toBeGreaterThan(0);
      }
      const empty = st.counties.filter((c) => c.kind === 'tribe' && c.owner === 'none' && !ABROAD.has(c.id)).map((c) => c.id);
      expect(empty.filter((id) => !['yizhoudao', 'zhuya', 'yiwu'].includes(id))).toEqual([]); // 夷洲、珠崖、伊吾本来就没有归属
      expect(st.counties.filter((c) => ABROAD.has(c.id) && c.owner === 'none').length).toBeLessThan(20); // 海外也留着几处无主之地
    }
  });
  it('地名都对得上，人物不重名，生卒合理', () => {
    const ids = new Set(SITES.map((s) => s.id));
    for (const s of Object.keys(HOME_TRIBE)) expect(ids.has(s), s).toBe(true);
    const st = game('liubei');
    expect(new Set(st.chars.map((c) => c.id)).size).toBe(st.chars.length);
    for (const c of TRIBE_CHARS) { expect(c[8]).toBeGreaterThan(c[7]); expect(c[9]).toBeGreaterThanOrEqual(c[7]); }
    expect(SCENARIOS.find((s) => s.id === '200')!.facs.filter((f) => TRIBE[f.id]).length).toBe(TRIBE_DEFS.filter((d) => !/^(yidu|touma|rm_\w+)$/.test(d.id)).length);
  });
  it('守自家山谷比寻常驻军强', () => {
    const st = game('liubei');
    const c = county(st, 'wuxi'), g = garrison(st, c);
    setOwner(st, c, 'liubiao');
    expect(garrison(st, c)).toBeLessThan(g);
  });
});

describe('抚夷', () => {
  it('互市：每季有进项，好感渐长；开战就停', () => {
    const st = game('liubiao');
    st.facs.liubiao.coin = 500; rel(st, 'liubiao', 'wuxi').opinion = 0;
    expect(whyMart(st, 'liubiao', 'wuxi')).toBeNull();
    openMart(st, 'liubiao', 'wuxi');
    expect(rel(st, 'liubiao', 'wuxi').mart).toBe(st.turn);
    expect(raidOdds(st, 'wuxi', 'liubiao')).toBe(0);
    declareWar(st, 'liubiao', 'wuxi');
    drain(tribeWork(st));
    expect(rel(st, 'liubiao', 'wuxi').mart).toBeUndefined();
  });
  it('借兵自成一营，到期归部，不与本部合并', () => {
    const st = game('liubiao');
    st.facs.liubiao.coin = 500;
    expect(whyBorrow(st, 'liubiao', 'wuxi')).toContain('好感');
    rel(st, 'liubiao', 'wuxi').opinion = 60;
    const had = armiesOf(st, 'wuxi').reduce((s, a) => s + size(a), 0);
    borrow(st, 'liubiao', 'wuxi');
    const [x] = auxOf(st, 'liubiao', 'wuxi');
    expect(size(x)).toBeGreaterThan(1);
    expect(armiesOf(st, 'wuxi').reduce((s, a) => s + size(a), 0)).toBeLessThan(had);
    const mine = armiesOf(st, 'liubiao').find((a) => !a.aux)!; moveArmy(st, mine, x.loc);
    mergeArmies(st, mine, x);
    expect(auxOf(st, 'liubiao').length).toBe(1);
    sendHome(st, x);
    expect(auxOf(st, 'liubiao').length).toBe(0);
    expect(whyBorrow(st, 'liubiao', 'wuxi')).toContain('借兵方毕');
  });
  it('煽动：成了就在敌后开战', () => {
    let hit = false;
    for (let s = 1; s < 30 && !hit; s++) {
      const st = game('sunce', '200', s);
      st.facs.sunce.coin = 500; st.facs.sunce.prestige = 100;
      declareWar(st, 'sunce', 'liubiao'); rel(st, 'sunce', 'liubiao').war = true;
      const e = inciteTarget(st, 'sunce', 'wuxi');
      expect(e).toBe('liubiao');
      rel(st, 'sunce', 'wuxi').opinion = 80;
      if (incite(st, 'sunce', 'wuxi')) { hit = true; expect(rel(st, 'wuxi', 'liubiao').war).toBe(true); }
    }
    expect(hit).toBe(true);
  });
  it('归附看威望、交情、兵势，不看地盘', () => {
    const st = game('liubiao');
    st.facs.liubiao.prestige = 60; rel(st, 'liubiao', 'wuxi').opinion = 50;
    expect(power(st, 'liubiao')).toBeGreaterThan(power(st, 'wuxi') * 2);
    expect(vassalAcceptance(st, 'liubiao', 'wuxi').ok).toBe(true);
    st.facs.liubiao.prestige = 10;
    expect(vassalAcceptance(st, 'liubiao', 'wuxi').why).toContain('名望');
    makeVassal(st, 'liubiao', 'wuxi');
    expect(raidOdds(st, 'wuxi', 'liubiao')).toBe(0);
  });
  it('怨望才犯边；犯过边，讨它就师出有名', () => {
    const st = game('liubiao');
    rel(st, 'liubiao', 'wuxi').opinion = 0;
    expect(raidOdds(st, 'wuxi', 'liubiao')).toBe(0);
    rel(st, 'liubiao', 'wuxi').opinion = -60;
    expect(raidOdds(st, 'wuxi', 'liubiao')).toBeGreaterThan(0);
    expect(moodOf(-60)).toBe('仇视');
    st.flags.raidBy = 'wuxi'; st.flags.raidAt = 'wuling';
    fire(st, 'tr_raid', 'liubiao', 'shou');
    expect(casusBelli(st, 'liubiao', 'wuxi')).toBe('惩其犯边');
  });
  it('攻下的部族之地：民心不附又无驻军会复叛，亡了的部族能再起', () => {
    const st = game('liubiao');
    for (const id of ['wuxi', 'linjun']) transfer(st, id, 'liubiao');
    keepArmies(st, (a) => a.fac !== 'wuxi'); st.facs.wuxi.alive = false;
    const c = county(st, 'linjun'); c.order = 10;
    expect(revoltOdds(st, c)).toBeGreaterThan(0.05);
    rise(st, 'wuxi', 'linjun', 'liubiao');
    expect(st.facs.wuxi.alive).toBe(true);
    expect(st.facs.wuxi.name).toBe('五溪蛮');
    expect(county(st, 'linjun').owner).toBe('wuxi');
    expect(rel(st, 'wuxi', 'liubiao').war).toBe(true);
    expect(char(st, st.facs.wuxi.ruler)?.status).toBe('active');
  });
  it('酋长死了，立的是族里的人，不会冒出一个汉姓', () => {
    const st = game('liubei');
    kill(st, char(st, 'shamoke')!);
    expect(st.facs.wuxi.alive).toBe(true);
    expect(char(st, st.facs.wuxi.ruler)?.name).toBe('五溪大帅');
  });
});

describe('沙摩柯', () => {
  it('招抚、请战、断后、遗孤一条线走得通', () => {
    const st = game('liubiao');
    const F = st.facs.liubiao; F.coin = 900; F.grain = 900; F.prestige = 150;
    let ok = false;
    for (let i = 0; i < 12 && !ok; i++) { fire(st, 'sm_zhao', 'liubiao', 'shi'); ok = st.facs.wuxi.overlord === 'liubiao'; F.coin = 900; }
    expect(ok).toBe(true);
    declareWar(st, 'liubiao', 'sunce'); rel(st, 'liubiao', 'sunce').war = true;
    fire(st, 'sm_zhu', 'liubiao', 'feng');
    const a = auxOf(st, 'liubiao', 'wuxi')[0];
    expect(a.gen).toBe('shamoke');
    st.flags.yl_burn = 'liubiao'; st.flags.yl_by = 'sunce'; st.flags.yl_at = st.turn;
    const d = TRIBE_TALES.find((x) => x.id === 'sm_duan')!;
    expect(d.who(st)).toBe('liubiao');
    for (let i = 0; i < 20 && char(st, 'shamoke')?.status === 'active'; i++) fire(st, 'sm_duan', 'liubiao', 'duan');
    expect(char(st, 'shamoke')?.status).toBe('dead');
    expect(TRIBE_TALES.find((x) => x.id === 'sm_gu')!.who(st)).toBe('liubiao');
    const op = rel(st, 'liubiao', 'wuxi').opinion;
    fire(st, 'sm_gu', 'liubiao', 'ji');
    expect(rel(st, 'liubiao', 'wuxi').opinion).toBeGreaterThan(op);
  });
});

describe('全电脑代打', () => {
  it.each([['200', 'liubei'], ['190', 'yuan']])('%s 年四十季：部族有存有亡，也有归附，不出错', (S, P) => {
    let st = newGame({ player: P, scenario: S, seed: 3, aiAll: true });
    for (let i = 0; i < 40 && !st.over; i++) st = season(st, { aiAll: true });
    const left = TRIBE_DEFS.filter((d) => st.facs[d.id]?.alive);
    expect(left.length).toBeGreaterThanOrEqual(6);
    for (const d of left) for (const ch of st.chars) if (ch.status === 'active' && ch.fac === d.id) expect(ch.name.length).toBeGreaterThan(1);
    for (const F of Object.values(st.facs)) for (const v of [F.grain, F.coin, F.manpower, F.horse, F.iron]) expect(Number.isFinite(v)).toBe(true);
    expect(isTribe(P)).toBe(false);
  }, 300000);
});
