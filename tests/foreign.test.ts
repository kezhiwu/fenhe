import { describe, expect, it } from 'vitest';
import { fresh } from './fresh';
import { season } from './help';
import { REALM } from '../src/data/realms';
import { isFar, TRIBE_CHARS } from '../src/data/tribes';
import { hasCJK, trForce } from '../src/i18n/tr';
import { armiesOf, moveArmy } from '../src/engine/core/armies';
import { drain } from '../src/engine/core/steps';
import type { BattleReport, GameState } from '../src/engine/core/types';
import { char, countiesOf, county, postOf, rel, size } from '../src/engine/core/util';
import { FAR_IDS, fiefOf, martOf } from '../src/engine/world/facts';
import { G, type Goal } from '../src/engine/world/goals';
import { roadTo } from '../src/engine/world/roads';
import { alienAt, supplyWork } from '../src/engine/econ/supply';
import { kill } from '../src/engine/people/life';
import { declareWar } from '../src/engine/realm/diplo';
import { transfer } from '../src/engine/realm/factions';
import { contact, enfeoff, envoys, fiefTitle, foreignTick, met, sendTrip, tripAt, tripCost, tripOdds, tripSeasons, whyFief, whyTrip } from '../src/engine/realm/foreign';
import { borrow, borrowCost, openMart, whyBorrow, whyMart } from '../src/engine/realm/tribe';
import { battleAt } from '../src/engine/war/war';
import { checkEvents, chooseEvent } from '../src/engine/tales/events';
import { FOREIGN_TALES } from '../src/engine/tales/foreign_tales';

const game = (player = 'cao', scenario = '200', seed = 7) => { const st = fresh({ player, scenario, seed }); st.pending = []; const F = st.facs[player]; F.coin = 900; F.prestige = 200; F.iron = 40; return st; };
const def = (id: string) => FOREIGN_TALES.find((x) => x.id === id)!;
const fire = (st: GameState, id: string, f: string, opt?: string) => {
  const ev = { ...def(id).make(st, f), id: 'x', def: id };
  st.pending.push(ev);
  const o = ev.options.find((x) => (opt ? x.id === opt : !x.disabled))!;
  chooseEvent(st, 'x', o.id);
  return ev;
};
const sound = (st: GameState) => { const s = JSON.stringify(st); expect(s).not.toMatch(/NaN|undefined|\[object/); for (const F of Object.values(st.facs)) for (const k of ['coin', 'prestige', 'legit', 'sci', 'manpower'] as const) expect(Number.isFinite(F[k])).toBe(true); };

describe('往外国的路', () => {
  it('到十二国都有路；与人开战后绕开敌境，绕不开才硬闯', () => {
    const st = game();
    for (const t of FAR_IDS.filter((x) => st.facs[x]?.alive)) { const r = roadTo(st, 'cao', st.facs.cao.capital, st.facs[t].capital)!; expect(r, t).toBeTruthy(); expect(r.path[0]).toBe(st.facs.cao.capital); expect(r.path.at(-1)).toBe(st.facs[t].capital); }
    const free = roadTo(st, 'cao', 'yingchuan', st.facs.guishuang.capital)!;
    const via = county(st, free.path.find((id) => ['mateng', 'hansui'].includes(county(st, id).owner))!).owner;
    const s2 = game(); declareWar(s2, 'cao', via); const other = roadTo(s2, 'cao', 'yingchuan', s2.facs.guishuang.capital)!;
    expect(other.path.join()).not.toBe(free.path.join());
  });
  it('越远越久越险；使者有才胜过只派译长', () => {
    const st = game();
    expect(tripSeasons(st, 'cao', 'daqin')).toBeGreaterThan(tripSeasons(st, 'cao', 'wo'));
    expect(tripCost(st, 'cao', 'daqin').coin).toBeGreaterThan(tripCost(st, 'cao', 'wo').coin);
    expect(tripOdds(st, 'cao', 'daqin', envoys(st, 'cao')[0]).p).toBeLessThan(tripOdds(st, 'cao', 'wusun', envoys(st, 'cao')[0]).p);
    expect(tripOdds(st, 'cao', 'wusun', envoys(st, 'cao')[0]).p).toBeGreaterThan(tripOdds(st, 'cao', 'wusun').p);
  });
});

describe('遣使、通商、册封、借兵', () => {
  it('使者在途不能另任；归来便通使；半年内不再派', () => {
    let home = 0;
    for (let seed = 1; seed <= 12; seed++) {
      let st = game('cao', '200', seed);
      const e = envoys(st, 'cao')[0], coin = st.facs.cao.coin, k = tripCost(st, 'cao', 'wusun');
      sendTrip(st, 'cao', 'wusun', e.id);
      expect(st.facs.cao.coin).toBeCloseTo(coin - k.coin);
      expect(postOf(st, e.id).kind).toBe('envoy');
      expect(whyTrip(st, 'cao', 'wusun')).toBe('使者已在途中');
      const x = st.facs.cao.trips![0];
      expect(x.path).toContain(tripAt(st, x).id);
      for (let i = 0; i < 12 && st.facs.cao.trips; i++) { st.turn++; foreignTick(st); }
      expect(st.facs.cao.trips).toBeUndefined();
      if (met(st, 'cao', 'wusun')) { home++; expect(whyTrip(st, 'cao', 'wusun')).toMatch(/使者新近归来/); expect(char(st, e.id)!.status).toBe('active'); checkEvents(st); expect(st.pending.some((p) => p.def === 'fx_gui')).toBe(true); }
      st = structuredClone(st); sound(st);
    }
    expect(home).toBeGreaterThanOrEqual(6);
  });
  it('没通使不能通商、册封、借兵；通了使、好感够了才行', () => {
    const st = game();
    expect(whyMart(st, 'cao', 'wusun')).toBeTruthy(); expect(whyFief(st, 'cao', 'wusun')).toBe('尚未通使'); expect(whyBorrow(st, 'cao', 'wusun')).toBeTruthy();
    contact(st, 'cao', 'wusun', undefined, 60);
    expect(whyMart(st, 'cao', 'wusun')).toBeNull();
    openMart(st, 'cao', 'wusun'); expect(rel(st, 'cao', 'wusun').mart).toBeDefined(); expect(martOf('wusun').horse).toBeGreaterThan(0);
    st.flags.emperor = 'cao'; expect(whyFief(st, 'cao', 'wusun')).toBeNull();
    expect(fiefTitle(st, 'cao', 'wusun')).toMatch(/^亲汉/);
    enfeoff(st, 'cao', 'wusun'); expect(fiefOf(st, 'wusun')).toBe('cao'); expect(whyFief(st, 'cao', 'wusun')).toBe('已受本方册封');
    const coin = st.facs.cao.coin, n = st.armies.length;
    if (!whyBorrow(st, 'cao', 'wusun')) { borrow(st, 'cao', 'wusun'); expect(st.facs.cao.coin).toBe(coin - borrowCost('wusun')); expect(st.armies.length).toBe(n + 1); }
    expect(whyFief(st, 'cao', 'daqin')).toBe('其国自视甚高，不受册封');
  });
  it('受封之国春天来贡；别家更得其心，封号可以易主', () => {
    const st = game(); st.flags.emperor = 'cao';
    contact(st, 'cao', 'wo', undefined, 60); enfeoff(st, 'cao', 'wo');
    const p = st.facs.cao.prestige; st.turn += (5 - (st.turn % 4)) % 4; foreignTick(st);
    expect(st.facs.cao.prestige).toBeGreaterThan(p);
    st.facs.sunce.rank = 3; st.facs.sunce.title = '吴'; st.facs.sunce.coin = 500; st.facs.sunce.prestige = 90; contact(st, 'sunce', 'wo', undefined, 40);
    rel(st, 'sunce', 'wo').opinion = 40; rel(st, 'cao', 'wo').opinion = 35; expect(whyFief(st, 'sunce', 'wo')).toMatch(/好感更高/);
    rel(st, 'sunce', 'wo').opinion = 80; enfeoff(st, 'sunce', 'wo'); expect(fiefOf(st, 'wo')).toBe('sunce'); expect(fiefTitle(st, 'sunce', 'wo')).toMatch(/^亲吴/);
  });
  it('十二国都有特产和好处；大宛出马，安息大秦不受封', () => {
    for (const t of FAR_IDS) { const R = REALM[t]; expect(R, t).toBeTruthy(); expect(R.mart.good.length).toBeGreaterThan(0); expect(Object.keys(R.boon.mods).length).toBeGreaterThan(0); }
    expect(REALM.anxi.wang).toBeUndefined(); expect(REALM.daqin.wang).toBeUndefined();
    expect(TRIBE_CHARS.filter((c) => isFar(c[10] as string)).length).toBeGreaterThan(12);
  });
});

describe('远征', () => {
  it('中原兵到外国水土不服，外国兵在自家不受影响', () => {
    expect(alienAt('cao', 'yidu')).toBe(true); expect(alienAt('wo', 'yidu')).toBe(false); expect(alienAt('cao', 'yingchuan')).toBe(false);
    const st = game(); declareWar(st, 'cao', 'wo');
    const a = armiesOf(st, 'cao')[0]; transfer(st, 'touma', 'cao'); moveArmy(st, a, 'touma'); const n = size(a);
    drain(supplyWork(st)); expect(size(a)).toBeLessThan(n * 0.97); expect(st.log.some((x) => x.text.includes('水土不服'))).toBe(true);
    const rep: BattleReport[] = []; battleAt(st, county(st, 'yematai'), [a], rep);
    expect(JSON.stringify(rep)).toContain('水土不服');
  });
  it('兵士在本国作战没有这一条', () => {
    const st = game(); const a = armiesOf(st, 'cao')[0]; const n = size(a); drain(supplyWork(st)); expect(st.log.some((x) => x.text.includes('水土不服'))).toBe(false); expect(size(a)).toBeGreaterThan(n * 0.9);
  });
});

describe('外国的故事', () => {
  // 每件事先摆好它要的局面，看条件认不认，再把每个选项都走一遍
  const own = (st: GameState, f: string, ...ids: string[]) => ids.forEach((id) => transfer(st, id, f));
  const stage: Record<string, { p?: string; s?: string; set: (st: GameState, f: string) => void }> = {
    fx_gui: { set: (st) => { contact(st, 'cao', 'daqin'); st.flags.fx_gui = `daqin|${envoys(st, 'cao')[0].id}|1`; } },
    fx_huxue: { set: (st) => { contact(st, 'yuan', 'wo'); sendTrip(st, 'cao', 'wo', envoys(st, 'cao')[0].id); st.flags.fx_hx = 'wo|yuan'; } },
    fx_danzhou: { set: (st) => { st.flags.fx_dan = envoys(st, 'cao')[0].id; } },
    fx_wonv: { set: (st) => { st.turn += 12; contact(st, 'cao', 'wo'); } },
    fx_yiyu: { set: (st) => { contact(st, 'cao', 'wo'); kill(st, char(st, 'beimihu')!, '病卒', false); } },
    fx_yizhou: { p: 'sunce', set: (st) => { st.turn += 14; } },
    fx_xianglin: { p: 'cao', s: '184', set: (st, f) => { st.turn += 33; own(st, f, 'rinan', 'jiaozhi'); } },
    fx_qinlun: { p: 'liubiao', set: (st, f) => { st.turn += 16; own(st, f, 'jiaozhi', 'nanhai'); } },
    fx_kangtai: { p: 'liubiao', set: (st, f) => { st.turn += 18; own(st, f, 'jiaozhi', 'nanhai'); contact(st, f, 'funan'); } },
    fx_hanxue: { set: (st) => { contact(st, 'cao', 'dawan'); } },
    fx_wusun: { set: (st) => { contact(st, 'cao', 'wusun'); } },
    fx_zhifu: { set: (st, f) => { own(st, f, 'wuwei', 'longxi'); contact(st, f, 'kangju'); contact(st, f, 'guishuang'); } },
    fx_bosi: { set: (st) => { contact(st, 'cao', 'anxi'); for (const c of countiesOf(st, 'anxi')) transfer(st, c.id, 'bosi'); st.facs.anxi.alive = false; } },
    fx_huseng: { set: (st) => { contact(st, 'cao', 'tianzhu'); } },
    fx_huanren: { set: (st) => { contact(st, 'cao', 'shanguo'); } },
    fx_chengxiang: { set: () => {} },
    fx_laichao: { set: (st) => { for (const t of ['wo', 'linyi', 'funan', 'wusun', 'dawan', 'kangju', 'guishuang']) if (st.facs[t]?.alive) contact(st, 'cao', t); } },
  };
  it('十七件事都有局面，至少三条路', () => {
    expect(Object.keys(stage).sort()).toEqual(FOREIGN_TALES.map((d) => d.id).sort());
  });
  for (const d of FOREIGN_TALES) it(`${d.id}：条件满足才来，条条路走得通`, () => {
    const S = stage[d.id], me = S.p ?? 'cao';
    const make = () => { const st = game(me, S.s ?? '200', 5); S.set(st, me); return st; };
    const w = d.who(make()); expect(Array.isArray(w) ? w : [w], '谁会遇上').toContain(me);
    const opts = d.make(make(), me).options; expect(opts.length).toBeGreaterThanOrEqual(3);
    for (const o of opts) {
      const st = make(), n0 = st.log.length, had = new Set((st.news ?? []).map((x) => x.h)); const ev = fire(st, d.id, me, o.id);
      const said = [ev.title, ev.body, ...ev.options.flatMap((x) => [x.label, ...x.effects, ...(x.disabled ? [x.disabled] : [])]), ...st.log.slice(0, st.log.length - n0).map((x) => x.text), ...(st.news ?? []).filter((x) => !had.has(x.h)).flatMap((x) => [x.h, x.b])];
      expect(said.filter((x) => x && hasCJK(trForce(x))), '英文版里还有中文').toEqual([]);
      expect(ev.title.length + ev.body.length).toBeGreaterThan(20); expect(ev.title + ev.body).not.toMatch(/undefined|NaN/);
      sound(st); st.pending = []; season(st);
    }
  });
  it('象林之变后林邑立国，有主有地', () => {
    const st = game('cao', '184', 5); expect(st.facs.linyi).toBeUndefined();
    stage.fx_xianglin.set(st, 'cao'); fire(st, 'fx_xianglin', 'cao', 'feng');
    expect(st.facs.linyi.alive).toBe(true); expect(county(st, 'dianchong').owner).toBe('linyi'); expect(met(st, 'cao', 'linyi')).toBe(true); expect(char(st, st.facs.linyi.ruler)?.name).toBe('区连');
  });
  it('倭国之乱：立壹与为王', () => {
    const st = game(); stage.fx_yiyu.set(st, 'cao'); fire(st, 'fx_yiyu', 'cao', 'xi'); expect(st.facs.wo.ruler).toBe('yiyu');
  });
});

describe('与外国打交道的完成条件', () => {
  it('通使、互市、册封、借兵一样样长进，都能做成', () => {
    const st = game('cao'), F = st.facs.cao;
    st.flags.emperor = 'cao';
    const ok = (g: Goal) => g.test(st, 'cao'), n = (g: Goal) => g.prog!(st, 'cao')[0];
    const west = G.met(2, 'wusun', 'dawan', 'kangju'), sea = G.met(2, 'wo', 'linyi', 'funan');
    expect(ok(G.metAny(1))).toBe(false);
    contact(st, 'cao', 'wusun', undefined, 40); expect(ok(G.metAny(1))).toBe(true); expect(n(west)).toBe(1); expect(ok(west)).toBe(false);
    contact(st, 'cao', 'dawan', undefined, 40); expect(ok(west)).toBe(true);
    for (const t of ['wo', 'linyi', 'funan', 'tianzhu', 'daqin', 'kangju']) contact(st, 'cao', t, undefined, 60);
    for (const g of [sea, G.met(1, 'guishuang', 'tianzhu'), G.met(1, 'daqin'), G.metAny(8)]) expect(ok(g), g.text).toBe(true);
    for (const t of ['dawan', 'wo', 'funan']) rel(st, 'cao', t).mart = st.turn;
    expect(ok(G.marts(1, 'dawan', 'wusun'))).toBe(true); expect(ok(G.marts(3))).toBe(true);
    for (const t of ['wo', 'linyi', 'funan']) enfeoff(st, 'cao', t, true); expect(ok(G.fiefs(3))).toBe(true);
    F.coin = 2000; F.grain = 5000; borrow(st, 'cao', 'wo'); expect(ok(G.farAux())).toBe(true);
  });
});
