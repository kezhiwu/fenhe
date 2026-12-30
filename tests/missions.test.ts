// 任务怎么走：一家一套；前置不齐就锁着；推行中条件一时不够就停下来等，再也达不到就中止退费；目标、危机、互斥各按各的规矩
import { describe, expect, it } from 'vitest';
import { fresh } from './fresh';
import { SCENARIOS } from '../src/data/scenarios';
import { TREE_SRC } from '../src/data/trees';
import { TRIBE } from '../src/data/tribes';
import { keepArmies } from '../src/engine/core/armies';
import type { FacId, GameState } from '../src/engine/core/types';
import { absDay, char, countiesOf, county } from '../src/engine/core/util';
import { setOwner } from '../src/engine/world/land';
import { modsOf } from '../src/engine/world/mods';
import { hasOwn, treeOf } from '../src/engine/tree';
import { MISSIONS, missionsIn } from '../src/engine/tree/missions';
import { linesOf, slotted, startNode, stopNode, treeState, view, whyStart } from '../src/engine/tree/run';
import { tickDay } from '../src/engine/game/clock';

const game = (player: string, scenario: string) => { const st = fresh({ player, scenario, seed: 3 }); return st; };
/** 只看任务本身：别家都停手，城不会易主 */
const still = (st: GameState) => { keepArmies(st, (a) => a.fac === st.player); for (const a of st.armies) { a.order = { k: 'hold' }; a.dest = undefined; } return st; };
const days = (st: GameState, n: number) => { const says: string[] = []; for (let i = 0; i < n; i++) { still(st); st.pending = []; says.push(...tickDay(st, { ask: false }).notes.filter((x) => x.k === 'mission').map((x) => x.text)); } return says; };
/** 当作这几项早已做过（写的是选了第几项，没有选项的写 0） */
const have = (st: GameState, f: FacId, picks: Record<string, number>) => {
  const S = treeState(st, f);
  for (const [id, k] of Object.entries(picks)) if (!(id in S.done)) { S.done[id] = k - 1; S.at[id] = absDay(st); S.order.push(id); }
  S.told = undefined;
  return S;
};
const status = (st: GameState, f: FacId, id: string) => view(st, f).status[id];
const rich = (st: GameState, f: FacId) => Object.assign(st.facs[f], { coin: 9000, grain: 9000 });

describe('一家只有一套', () => {
  it('有专属的只用专属的；没有的，汉地用「天下之志」，海外用本国旧有的几项加「立国之志」，两边不串', () => {
    for (const sc of SCENARIOS) for (const { id } of sc.facs) {
      const T = treeOf(id), of = TRIBE[id]?.of ?? id;
      if (hasOwn(id)) { expect(T.plain, id).toBeFalsy(); continue; }
      const page = new Set(MISSIONS.filter((m) => T.by[m.id]).map((m) => m.tree));
      const far = [...page].some((t) => t === 'r*');
      expect(page.has('*') && far, id).toBe(false);
      for (const t of page) expect(['*', 'r*', of], `${id} 混进了 ${t}`).toContain(t);
      expect(T.nodes.length, id).toBe([...page].reduce((n, t) => n + missionsIn(t).length, 0));
    }
  });
  it('有专属任务树的，旧任务书里不再留一份', () => {
    for (const f of Object.keys(TREE_SRC)) expect(missionsIn(f), f).toEqual([]);
  });
});

describe('前置不齐，任务锁着', () => {
  for (const [who, sc] of [['cao', '200'], ['liubei', '184'], ['sunce', '200'], ['huangjin', '184'], ['daqin', '190'], ['gaogouli', '190'], ['xiongnu', '190'], ['guishuang', '190']] as const) it(`${who} ${sc}：每一项要么前置全齐，要么推行不了，还说得出差在哪`, () => {
    const st = game(who, sc), v0 = view(st, who);
    rich(st, who);
    let ready = 0, locked = 0;
    for (const n of v0.T.nodes) {
      const v = view(st, who), s = v.status[n.id], short = linesOf(v, n).filter((x) => !x.ok);
      if (s === 'done' || s === 'out' || s === 'skip' || n.crisis) continue;
      if (short.length) {
        locked++;
        expect(['locked', 'aim'], n.name).toContain(s);
        expect(whyStart(v, n), n.name).toBeTruthy();
        expect(startNode(st, who, n.id, n.opts.length ? 0 : -1), n.name).toBe(false);
        expect(v.S.run).toBeNull();
      } else {
        ready++;
        expect(s, n.name).toBe('open');
        if (slotted(n)) { expect(startNode(st, who, n.id, n.opts.length ? 0 : -1), n.name).toBe(true); stopNode(st, who); rich(st, who); }
      }
    }
    expect(ready).toBeGreaterThan(0);
    expect(locked).toBeGreaterThan(ready);
  });

  it('前头的任务、年份、要做到的事，差哪一条都锁着；补齐了才开', () => {
    const st = game('cao', '200'), id = 'h2';
    rich(st, 'cao');
    const red = () => linesOf(view(st, 'cao'), treeOf('cao').by[id]).filter((x) => !x.ok).map((x) => x.text);
    expect(red()).toEqual(['「颁行租调令」', '据有邺城、南皮']);
    have(st, 'cao', { e5: 0, e6: 1, e7: 1, g1: 0, h1: 0 });
    expect(red()).toEqual(['据有邺城、南皮']); expect(status(st, 'cao', id)).toBe('locked'); expect(startNode(st, 'cao', id)).toBe(false);
    setOwner(st, county(st, 'weijun'), 'cao'); expect(startNode(st, 'cao', id)).toBe(false);
    setOwner(st, county(st, 'bohai'), 'cao'); expect(red()).toEqual([]); expect(startNode(st, 'cao', id)).toBe(true);
    // 年份没到
    const lu = game('cao', '190'); have(lu, 'cao', { a1: 0, a3: 1 });
    expect(linesOf(view(lu, 'cao'), treeOf('cao').by.a4).filter((x) => !x.ok).map((x) => x.text)).toEqual(['192 年以后']);
  });

  it('选了一支，另一支连同它后头的都不再可选', () => {
    const st = game('cao', '200'), S = treeState(st, 'cao');
    expect('b1' in S.done).toBe(true);
    for (const id of ['c1', 'c2', 'c3', 'c4', 'z4']) expect(status(st, 'cao', id), id).toBe('out');
  });
});

describe('推行中', () => {
  /** 自立一路的「重建洛阳」：要据有河南尹 */
  const setup = () => {
    const st = still(game('cao', '190'));
    rich(st, 'cao');
    have(st, 'cao', { a1: 0, a3: 1, a12: 0, c1: 0, c2: 0, c3: 0 });
    setOwner(st, county(st, 'henan'), 'cao');
    return st;
  };
  it('一天天推行，数满就成；花费在开头付清', () => {
    const st = setup(), S = treeState(st, 'cao'), n = treeOf('cao').by.c4, coin = st.facs.cao.coin;
    expect(startNode(st, 'cao', 'c4')).toBe(true);
    expect(st.facs.cao.coin).toBe(coin - n.coin);
    expect(startNode(st, 'cao', 'a15')).toBe(false); // 一次只推行一项
    S.run!.days = n.time * 30 - 4;
    days(st, 3); expect('c4' in S.done).toBe(false);
    days(st, 1); expect(S.done.c4).toBe(-1); expect(S.run).toBeNull();
    expect(st.facs.cao.buffs.some((b) => b.id.startsWith('t:c4:'))).toBe(true);
  });
  it('丢了地方就停下来等，拿回来接着走', () => {
    const st = setup(), S = treeState(st, 'cao');
    startNode(st, 'cao', 'c4');
    days(st, 5);
    const was = S.run!.days;
    expect(was).toBe(5);
    setOwner(st, county(st, 'henan'), 'dong');
    days(st, 4); expect(S.run?.days).toBe(was); // 日子不走，任务也不丢
    setOwner(st, county(st, 'henan'), 'cao');
    days(st, 3); expect(S.run?.days).toBe(was + 3);
  });
  it('自己停下来，花费退一半', () => {
    const st = setup(), n = treeOf('cao').by.c4;
    startNode(st, 'cao', 'c4');
    const coin = st.facs.cao.coin; stopNode(st, 'cao');
    expect(st.facs.cao.coin).toBe(coin + n.coin / 2); expect(status(st, 'cao', 'c4')).toBe('open');
  });
  it('要的人不在了，再也做不成：中止，花费全退，那一项不再可选', () => {
    const st = still(game('cao', '200')), S = have(st, 'cao', { p1: 0 }), n = treeOf('cao').by.p2;
    const pi = char(st, 'caopi')!; Object.assign(pi, { status: 'active', fac: 'cao' });
    rich(st, 'cao');
    expect(startNode(st, 'cao', 'p2')).toBe(true);
    const coin = st.facs.cao.coin;
    pi.status = 'dead'; still(st); st.pending = []; tickDay(st, { ask: false });
    expect(S.run).toBeNull(); expect(st.facs.cao.coin).toBeGreaterThanOrEqual(coin + n.coin - 1);
    expect(st.log.some((l) => l.text.includes('任务中止：「立曹丕」'))).toBe(true);
    expect(st.pending.some((e) => e.def === 'tree' && /已无法达成/.test(e.body))).toBe(true);
    expect(status(st, 'cao', 'p2')).toBe('out');
  });
  it('前置凑齐了会报一声，只报一回', () => {
    const st = still(game('cao', '200'));
    have(st, 'cao', { e5: 0, e6: 1, e7: 1, g1: 0, h1: 0 });
    setOwner(st, county(st, 'weijun'), 'cao'); rich(st, 'cao');
    days(st, 12);
    setOwner(st, county(st, 'bohai'), 'cao');
    expect(days(st, 24).filter((x) => x.includes('白沟与平虏渠'))).toHaveLength(1);
  });
});

describe('目标与名分', () => {
  it('轮到要取地的目标，那几郡先有宣称；地到手，当即完成', () => {
    const st = still(game('cao', '200')), F = st.facs.cao, S = have(st, 'cao', { e5: 0, e6: 1, e7: 1 });
    F.claims = F.claims.filter((x) => x !== 'weijun');
    expect(status(st, 'cao', 'g1')).toBe('aim'); expect(startNode(st, 'cao', 'g1')).toBe(false);
    days(st, 12); expect(F.claims).toContain('weijun');
    setOwner(st, county(st, 'weijun'), 'cao');
    days(st, 1); expect(S.done.g1).toBe(-1);
  });
  it('电脑诸侯也走自家的树，不走架空的，永久修正打折', () => {
    let st = fresh({ player: 'liubiao', scenario: '190', seed: 6, aiAll: true });
    expect(modsOf(st, st.facs.cao)).toBeTruthy();
    const S = treeState(st, 'cao');
    expect(S.order.every((id) => treeOf('cao').by[id].src !== '想')).toBe(true);
    st = structuredClone(st);
    expect(treeState(st, 'cao').order).toEqual(S.order);
  });
});

describe('危机', () => {
  const crisis = () => {
    const st = still(game('cao', '190')), S = have(st, 'cao', { a1: 0, a3: 1, a17: 0, a4: 0 });
    for (const id of ['dongjun', 'chenliu', 'jiyin']) setOwner(st, county(st, id), 'cao');
    days(st, 1); expect('a6' in S.done).toBe(true);
    for (let i = 0; i < 40 && !S.risk.a18; i++) days(st, 1);
    expect(S.risk.a18).toBeTruthy();
    return { st, S };
  };
  it('期满守住了是一样，没守住是另一样，都不挡后头的路', () => {
    for (const hold of [true, false]) {
      const { st, S } = crisis(), left = S.risk.a18.till - absDay(st);
      if (!hold) for (const c of countiesOf(st, 'cao')) if (c.zhou === '兖州' && c.id !== st.facs.cao.capital) setOwner(st, c, 'huangjin' in st.facs ? 'huangjin' : 'yuan');
      S.risk.a18.till = absDay(st) + Math.min(left, 3);
      days(st, 4);
      expect(S.done.a18, String(hold)).toBe(hold ? -1 : -2);
      expect(status(st, 'cao', 'a18')).toBe(hold ? 'done' : 'fail');
      expect(['open', 'done']).toContain(status(st, 'cao', 'a9'));
    }
  });
});

it('每个能选的开局，一上来都有推行得了的任务，或有看得见的目标', () => {
  for (const sc of SCENARIOS) for (const who of sc.playable) {
    const st = fresh({ player: who, scenario: sc.id, seed: 3 }); // 由玩家来当：电脑一开局就会把轮到的几项办掉
    const v = view(st, who), L = Object.values(v.status).filter((s) => s === 'open' || s === 'aim' || s === 'run');
    expect(L.length, `${who} ${sc.id}`).toBeGreaterThan(0);
  }
});
