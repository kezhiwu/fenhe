// v2.0 第一步：不白送城、招抚、客军、失城出奔、天下大事
import { describe, expect, it } from 'vitest';
import { season } from './help';
import { armiesOf, keepArmies } from '../src/engine/core/armies';
import type { GameEvent, GameState } from '../src/engine/core/types';
import { char, countiesOf, county, rel, size, turnOf } from '../src/engine/core/util';
import { setOwner } from '../src/engine/world/land';
import { neighbors } from '../src/engine/world/map';
import { transfer } from '../src/engine/realm/factions';
import { hostWill, joinHost, leaveHost, standUp, usurp, usurpOdds } from '../src/engine/realm/guest';
import { whyWoo, wooCost, wooOdds, wooTick } from '../src/engine/realm/woo';
import { HISTORY } from '../src/engine/tales/history';
import { HISTORY194 } from '../src/engine/tales/history194';
import { newGame } from '../src/engine/game/start';

const owners = (st: GameState) => Object.fromEntries(st.counties.map((c) => [c.id, c.owner]));
/** 跑到某季，记每家每季“不靠打也不靠招抚”新得的最多处数（附庸绝嗣、宗主接收的不算；罢兵时别家还回来的，本来就是它的，也不算） */
function giftPeak(scenario: string, player: string, seed: number, turns: number) {
  let st = newGame({ player, scenario, seed, aiAll: true });
  const peak: Record<string, number> = {};
  for (let i = 0; i < turns && !st.over; i++) {
    const was = owners(st), due = Object.fromEntries(st.counties.map((c) => [c.id, c.held?.of])), lord = Object.fromEntries(Object.values(st.facs).map((f) => [f.id, f.overlord])), caps = Object.fromEntries(Object.values(st.facs).map((f) => [f.id, f.caps])), alive = new Set(Object.values(st.facs).filter((f) => f.alive).map((f) => f.id));
    st = season(st, { aiAll: true });
    for (const F of Object.values(st.facs)) {
      if (!F.alive || !alive.has(F.id) || F.court) continue;
      const got = st.counties.filter((c) => c.owner === F.id && was[c.id] !== F.id && lord[was[c.id]] !== F.id && due[c.id] !== F.id).length - (F.caps - (caps[F.id] ?? 0));
      peak[F.id] = Math.max(peak[F.id] ?? 0, got);
    }
  }
  return { st, peak };
}

describe('不白送城', () => {
  it('184 剧本 60 季：没有哪家一季白得超过六处', () => {
    const { peak } = giftPeak('184', 'liubei', 1001, 60);
    // 董卓入京接管朝廷直辖各郡是剧情（只给电脑董卓），不算
    for (const [f, n] of Object.entries(peak)) if (f !== 'dong') expect(n, f).toBeLessThanOrEqual(6);
  });
  it('190 剧本 50 季：同样', () => {
    const { peak } = giftPeak('190', 'liubei', 2001, 50);
    for (const [f, n] of Object.entries(peak)) expect(n, f).toBeLessThanOrEqual(6);
  });
  it('三让徐州：先救过徐州才轮得到你，受了也只得下邳一郡', () => {
    const st = newGame({ player: 'liubei', scenario: '190', seed: 3 });
    st.turn = turnOf(194, 2);
    const d = HISTORY194.find((x) => x.id === 'h_sanrang')!;
    expect(d.who(st)).toBeNull();
    st.flags.jiuxu = 'liubei'; st.facs.liubei.prestige = 40; st.facs.liubei.overlord = undefined;
    expect(d.who(st)).toBe('liubei');
    const xz = countiesOf(st, 'taoqian').length, had = countiesOf(st, 'liubei').length;
    d.apply(st, 'liubei', 'take', {} as GameEvent);
    expect(county(st, 'xiapi').owner).toBe('liubei');
    const got = countiesOf(st, 'liubei').length - had;
    expect(got).toBeGreaterThan(0);
    expect(got).toBeLessThan(xz);
    expect(st.facs.liubei.claims).toContain('guangling');
    expect(char(st, 'taoqian')!.status).toBe('dead');
  });
  it('入蜀不只刘备：荆州有立足之地、有名望、有兵的玩家都能受邀', () => {
    const st = newGame({ player: 'cao', scenario: '200', seed: 3 });
    st.turn = turnOf(209, 1);
    const d = HISTORY.find((x) => x.id === 'rushu')!;
    transfer(st, 'nanjun', 'cao'); st.facs.cao.prestige = 60;
    rel(st, 'cao', 'liuzhang').war = false;
    expect(d.who(st)).toBe('cao');
    d.apply(st, 'cao', 'go', { data: { g: 'cao' } } as unknown as GameEvent);
    expect(county(st, 'jianmeng').owner).toBe('cao');
    expect(st.flags.rushuBy).toBe('cao');
  });
});

describe('招抚', () => {
  it('花名望和钱，季末结算；被拒则要等一年', () => {
    const st = newGame({ player: 'cao', scenario: '200', seed: 9 });
    const id = countiesOf(st, 'cao').flatMap((c) => neighbors(c.id)).find((n) => county(st, n).owner !== 'cao' && county(st, n).kind !== 'tribe')!;
    transfer(st, id, 'none');
    st.facs.cao.prestige = 120; st.facs.cao.coin = 2000;
    expect(whyWoo(st, 'cao', id)).toBeNull();
    const o = wooOdds(st, 'cao', id), k = wooCost(st, 'cao', county(st, id));
    expect(o.p).toBeGreaterThan(0.05); expect(o.p).toBeLessThanOrEqual(0.92);
    const p0 = st.facs.cao.prestige, c0 = st.facs.cao.coin;
    st.facs.cao.woo = id; wooTick(st, 'cao');
    expect(st.facs.cao.prestige).toBe(p0 - k.prestige);
    expect(st.facs.cao.coin).toBe(c0 - k.coin);
    if (county(st, id).owner !== 'cao') expect(whyWoo(st, 'cao', id)).toContain('被拒');
  });
  it('不相接的城不能招抚，有主的也不能', () => {
    const st = newGame({ player: 'cao', scenario: '200', seed: 9 });
    expect(whyWoo(st, 'cao', 'shujun')).toBeTruthy();
  });
});

describe('客军', () => {
  const lone = () => {
    const st = newGame({ player: 'liubei', scenario: '200', seed: 4 });
    for (const c of countiesOf(st, 'liubei')) { setOwner(st, c, 'none'); c.core = 'none'; }
    for (const k of Object.keys(st.rels)) if (k.split('|').includes('liubei')) { st.rels[k].war = false; }
    st.facs.liubei.overlord = undefined; st.facs.liubei.prestige = 60;
    rel(st, 'liubei', 'liubiao').opinion = 40;
    return st;
  };
  it('投奔刘表，借得一城；辞行则还城，两家好聚好散', () => {
    const st = lone();
    expect(hostWill(st, 'liubiao', 'liubei').ok).toBe(true);
    joinHost(st, 'liubei', 'liubiao');
    const site = st.facs.liubei.guest!.site!;
    expect(county(st, site).owner).toBe('liubei');
    leaveHost(st, 'liubei');
    expect(county(st, site).owner).toBe('liubiao');
    expect(st.facs.liubei.guest).toBeUndefined();
    expect(rel(st, 'liubei', 'liubiao').war).toBeFalsy();
  });
  it('据城自立留下借来的城；反客为主要六季、宾主之谊到 45，至多取三城', () => {
    const a = lone(); joinHost(a, 'liubei', 'liubiao'); const site = a.facs.liubei.guest!.site!;
    standUp(a, 'liubei');
    expect(county(a, site).owner).toBe('liubei'); expect(a.facs.liubei.overlord).toBeUndefined();
    const b = lone(); joinHost(b, 'liubei', 'liubiao');
    expect(usurpOdds(b, 'liubei').why).toBeTruthy();
    b.turn += 8; b.facs.liubei.guest!.trust = 70;
    const o = usurpOdds(b, 'liubei');
    expect(o.why).toBeNull(); expect(o.sites.length).toBeLessThanOrEqual(3);
    const n = countiesOf(b, 'liubei').length;
    const ok = usurp(b, 'liubei');
    expect(countiesOf(b, 'liubei').length).toBe(ok ? n + o.sites.length : n);
    expect(rel(b, 'liubei', 'liubiao').war).toBe(true);
  });
  it('无城又打光了兵，还能收拢旧部，不立刻结束', () => {
    let st = lone();
    keepArmies(st, (a) => a.fac !== 'liubei');
    st = season(st, {});
    expect(st.over).toBeUndefined();
    expect(armiesOf(st, 'liubei').reduce((s, a) => s + size(a), 0)).toBeGreaterThan(1);
  });
});

describe('天下大事', () => {
  it('与玩家无关的进季报，不弹窗', () => {
    let st = newGame({ player: 'shixie', scenario: '190', seed: 2 });
    let news = 0, pop = 0;
    for (let i = 0; i < 16 && !st.over; i++) { st = season(st, {}); news += (st.news ?? []).filter((n) => n.t === st.turn - 1).length; pop += st.pending.filter((e) => e.def === 'notice').length; st.pending = []; }
    expect(news).toBeGreaterThan(3);
    expect(pop).toBeLessThanOrEqual(3);
  });
});
