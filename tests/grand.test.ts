// 大局：倾国出征、内乱、旧国复起，以及玩家碰上的几件事
import { describe, expect, it } from 'vitest';
import { fresh } from './fresh';
import { season } from './help';
import { registerHouse } from '../src/data/houses';
import { TRIBE } from '../src/data/tribes';
import { armiesOf } from '../src/engine/core/armies';
import type { GameState } from '../src/engine/core/types';
import { atWar, char, countiesOf, county, enemiesOf, size } from '../src/engine/core/util';
import { borders } from '../src/engine/world/facts';
import { grandOf, realmy } from '../src/engine/world/spheres';
import { genChar } from '../src/engine/people/life';
import { CAMPAIGN, campaignCost, grandTick, launch, rise, risings, whyCampaign } from '../src/engine/realm/grand';
import { claimant, sunder, usurp } from '../src/engine/realm/house';
import { chooseEvent } from '../src/engine/tales/events';
import { GRAND_TALES } from '../src/engine/tales/grand_tales';
import { widenWorld } from '../src/engine/game/upgrade';

const open = (player: string, scenario: string) => { const st = fresh({ player, scenario, seed: 7 }); st.pending = []; return st; };
const sane = (st: GameState) => {
  for (const F of Object.values(st.facs)) {
    for (const v of [F.coin, F.grain, F.legit, F.prestige, F.manpower, F.iron, F.horse]) expect(Number.isFinite(v), F.id).toBe(true);
    if (F.alive) { expect(['active', 'captive'], F.name + '无主').toContain(char(st, F.ruler)?.status); expect(char(st, F.ruler)?.fac, F.name).toBe(F.id); }
  }
  for (const a of st.armies) { expect(st.facs[a.fac]?.alive, a.id).toBe(true); if (a.gen && !a.aux) expect(char(st, a.gen)?.fac, `${a.gen}领着${a.fac}的兵`).toBe(a.fac); }
  for (const c of st.counties) if (c.owner !== 'none') expect(st.facs[c.owner]?.alive, c.id).toBe(true);
};
const rich = (st: GameState, f: string) => Object.assign(st.facs[f], { coin: 9000, grain: 9000, manpower: 60, legit: 80, horse: 30 });
const next = (st: GameState, k = 1) => { for (let i = 0; i < k; i++) { st = season(st, { aiAll: true }); if (st.over) st.over = undefined; } return st; };

describe('倾国出征', () => {
  it('付得起、接壤才能出；花的钱粮兵源如数扣掉，点起的营数如数到边上', () => {
    const st = open('cao', '200'), foe = Object.keys(st.facs).find((o) => st.facs[o].alive && o !== 'cao' && borders(st, 'cao', o) && !st.facs[o].overlord)!;
    Object.assign(st.facs.cao, { coin: 10, grain: 10, manpower: 60 });
    expect(whyCampaign(st, 'cao', foe)).toBe('钱不足');
    rich(st, 'cao');
    const k = campaignCost(st, 'cao'), n0 = armiesOf(st, 'cao').reduce((s, a) => s + size(a), 0), c0 = st.facs.cao.coin;
    expect(whyCampaign(st, 'cao', foe)).toBe(null);
    const C = launch(st, 'cao', foe)!;
    expect(C.camps).toBe(k.camps);
    expect(c0 - st.facs.cao.coin).toBe(k.coin);
    expect(armiesOf(st, 'cao').reduce((s, a) => s + size(a), 0) - n0).toBeCloseTo(k.camps, 3);
    expect(atWar(st, 'cao', foe)).toBe(true);
    for (const a of armiesOf(st, 'cao').slice(-2)) expect(county(st, a.loc).owner).toBe('cao');
    sane(st);
    expect(whyCampaign(st, 'cao', foe)).toMatch(/正在/);
  });
  it('到期论成败：一城未下就折名望，还要歇上几年', () => {
    const st = open('cao', '200'), foe = 'yuan';
    rich(st, 'cao'); launch(st, 'cao', foe);
    const p0 = st.facs.cao.prestige;
    st.turn += CAMPAIGN.turns; grandTick(st);
    expect(st.facs.cao.campaign).toBeUndefined();
    expect(st.facs.cao.prestige).toBeLessThan(p0);
    expect(st.pending.some((e) => e.title.includes('收兵'))).toBe(true);
    expect(whyCampaign(st, 'cao', foe)).toMatch(/休整/);
  });
});

describe('内乱与复国', () => {
  it('中原：有人据地自立，城、兵、人各归各家，一处不丢', () => {
    const st = open('yuan', '200'), n0 = countiesOf(st, 'yuan').length, all = st.counties.length, x = sunder(st, 'yuan', claimant(st, 'yuan').id, 'zheng', 0.35)!;
    expect(x).toBeTruthy();
    expect(countiesOf(st, x).length + countiesOf(st, 'yuan').length).toBe(n0);
    expect(countiesOf(st, x).length).toBeGreaterThan(2);
    expect(st.counties.length).toBe(all);
    expect(atWar(st, x, 'yuan')).toBe(true);
    sane(st); sane(next(structuredClone(st), 3));
  });
  it('海外：裂出来的一半有自己的国名、国风和大业；换一处读档也认得', () => {
    const st = open('cao', '200'), x = sunder(st, 'daqin', claimant(st, 'daqin').id, 'zheng', 0.4)!;
    expect(realmy(x)).toBe(true);
    expect(st.facs[x].name).toMatch(/大秦$/);
    expect(TRIBE[x].cult).toBe('rome');
    expect(grandOf(x).size).toBeGreaterThan(20);
    delete TRIBE[x];
    const back: GameState = JSON.parse(JSON.stringify(st));
    widenWorld(back);
    expect(TRIBE[x]?.of).toBe('daqin');
    sane(back); sane(next(back, 3));
    registerHouse('h_test', { of: 'nowhere', name: '', capital: '', sites: [], color: '#000000' });
    expect(TRIBE.h_test).toBeUndefined();
  });
  it('权臣夺国：旧主去位，忠于旧主的据地讨贼', () => {
    const st = open('cao', '200'), g = genChar(st, 'yuan', { age: 40 });
    const old = st.facs.yuan.ruler, x = usurp(st, 'yuan', g.id);
    expect(st.facs.yuan.ruler).toBe(g.id);
    expect(char(st, old)?.fac).not.toBe('yuan');
    if (x) expect(atWar(st, x, 'yuan')).toBe(true);
    sane(st); sane(next(st, 2));
  });
  it('亡国可以重新举旗：旧主还在就是旧主，城是从占着它的人手里拿回来的', () => {
    let st = open('cao', '190');
    st = next(st, 60);
    const L = risings(st);
    if (!L.length) return;
    const { f, home, host } = L[0], h0 = countiesOf(st, host).length;
    expect(rise(st, f, home)).toBe(true);
    expect(st.facs[f].alive).toBe(true);
    expect(countiesOf(st, host).length).toBeLessThan(h0);
    expect(enemiesOf(st, f)).toContain(host);
    sane(st); sane(next(st, 2));
  }, 240000);
});

describe('玩家碰上的事', () => {
  const force = (st: GameState, id: string) => {
    const me = st.player, foe = Object.keys(st.facs).filter((o) => o !== me && st.facs[o].alive && borders(st, me, o) && !st.facs[o].overlord).sort((a, b) => countiesOf(st, b).length - countiesOf(st, a).length)[0];
    if (id === 'gd_invade') { st.flags.gd_invade = `${foe}|${st.turn - 1}`; const r = Object.keys(st.rels).find((k) => k.split('|').includes(me) && k.split('|').includes(foe)); if (r) st.rels[r].war = false; }
    if (id === 'gd_split') { const x = sunder(st, foe, claimant(st, foe).id, 'zheng', 0.35); if (!x) return false; st.flags.gd_split = `${foe}|${x}|${st.turn}`; }
    if (id === 'gd_zheng') st.flags[`reign_${me}`] = st.turn - 1;
    if (id === 'gd_wait') st.flags.gd_wait = `${claimant(st, me).id}|${st.turn - 17}`;
    if (id === 'gd_bian' || id === 'gd_quan') for (const c of st.chars) if (c.fac === me && c.id !== st.facs[me].ruler) { c.loyalty = 40; c.lead = Math.max(c.lead, 14); c.wit = 15; c.pol = 14; }
    return true;
  };
  for (const [me, sc] of [['cao', '200'], ['daqin', '200'], ['guishuang', '200']] as const) it(`${me}：每件事每个选项都走得通`, () => {
    const base = next(open(me, sc), 6); base.pending = []; rich(base, me);
    let seen = 0;
    for (const d of GRAND_TALES) {
      const st0 = structuredClone(base); st0.pending = []; st0.flags.gd_invade = ''; st0.flags.gd_split = '';
      if (!force(st0, d.id)) continue;
      let ok = false;
      for (let i = 0; i < 80 && !ok; i++) ok = d.who(st0) === me && d.when(st0, me);
      if (!ok) continue;
      seen++;
      const n = d.make(structuredClone(st0), me).options.length;
      for (let i = 0; i < n; i++) {
        const st = structuredClone(st0), ev = { ...d.make(st, me), id: d.id + i, def: d.id };
        st.pending.push(ev);
        expect(ev.body, d.id).not.toMatch(/undefined|NaN|null/);
        for (const o of ev.options) expect([o.label, ...(o.effects ?? [])].join(), d.id).not.toMatch(/undefined|NaN|null/);
        chooseEvent(st, ev.id, ev.options[i].id);
        for (const e of st.pending) expect(e.title + e.body, d.id).not.toMatch(/undefined|NaN|null/);
        sane(st);
      }
    }
    expect(seen).toBeGreaterThanOrEqual(4); // 有几件要看当年天下成了什么样（有没有亡国可复、有没有分得出去的宗亲），不一定都凑得齐
  }, 240000);
});
