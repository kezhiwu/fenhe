// 人事：换东家、下野、被擒、一家覆亡，旧差事都卸干净
import { beforeEach, describe, expect, it } from 'vitest';
import { armiesOf, giveArmy } from '../src/engine/core/armies';
import { setOwner } from '../src/engine/world/land';
import { stale } from '../src/engine/core/memo';
import type { Character, GameState } from '../src/engine/core/types';
import { atWar, char, countiesOf, joinName, manOf, postOf, rel } from '../src/engine/core/util';
import { newGame } from '../src/engine/game/start';
import { join, leave, relieve, seize, strikeOff, vacate } from '../src/engine/world/staff';
import { faults } from './invariants';

let st: GameState, man: Character;
/** 身上还挂着什么 */
const ties = (id: string) => [
  ...st.armies.filter((a) => a.gen === id).map((a) => 'army ' + a.id), ...st.counties.filter((c) => c.governor === id).map((c) => 'county ' + c.id),
  ...Object.values(st.facs).flatMap((F) => [F.advisor === id && 'advisor ' + F.id, F.steward === id && 'steward ' + F.id, F.heir === id && 'heir ' + F.id, ...Object.entries(F.offices ?? {}).filter(([, v]) => v === id).map(([k]) => 'office ' + k)].filter(Boolean)),
];
beforeEach(() => {
  st = newGame({ player: 'cao', scenario: '200', seed: 5 });
  const F = st.facs.cao;
  man = char(st, 'xunyu')!;
  // 一人身上挂满差事
  st.armies.find((a) => a.fac === 'cao')!.gen = man.id;
  countiesOf(st, 'cao')[3].governor = man.id;
  F.advisor = F.steward = F.heir = man.id;
  F.offices = { ...F.offices, junshi: man.id };
  stale(st);
  expect(ties(man.id).length).toBeGreaterThan(5);
});

describe('一个人的去留', () => {
  it('卸差事：只留着嗣位，人还在本家', () => { relieve(st, man.id); expect(ties(man.id)).toEqual(['heir cao']); expect(man.fac).toBe('cao'); });
  it('身故或坐上主位：连嗣位一起空出来', () => { vacate(st, man.id); expect(ties(man.id)).toEqual([]); });
  it('换东家：旧差事全卸，去处写清楚，忠诚不给就照旧', () => {
    const was = man.loyalty;
    join(st, man, 'yuan');
    expect(ties(man.id)).toEqual([]);
    expect([man.fac, man.status, man.loc, man.captor, man.loyalty]).toEqual(['yuan', 'active', undefined, undefined, was]);
    join(st, man, 'liubiao', 61);
    expect([man.fac, man.loyalty]).toEqual(['liubiao', 61]);
  });
  it('下野：流落在哪里记得住', () => { leave(st, man, 'yingchuan'); expect(ties(man.id)).toEqual([]); expect([man.fac, man.status, man.loc]).toEqual(['none', 'free', 'yingchuan']); expect(postOf(st, man.id).kind).toBe('none'); });
  it('被擒：名分还在原来那家，差事没了；放回来重新任职', () => {
    seize(st, man, 'yuan');
    expect(ties(man.id)).toEqual([]);
    expect([man.fac, man.status, man.captor, man.capturedAt]).toEqual(['cao', 'captive', 'yuan', st.turn]);
    join(st, man, 'cao');
    expect([man.status, man.captor]).toEqual(['active', undefined]);
  });
});

describe('一家覆亡', () => {
  /** 刘表亡了：地盘兵马先分好，再除名 */
  const fall = (o: Parameters<typeof strikeOff>[2]) => {
    for (const c of countiesOf(st, 'liubiao')) setOwner(st, c, o?.heir ?? 'none');
    for (const a of armiesOf(st, 'liubiao')) { a.gen = undefined; giveArmy(st, a, o?.heir ?? 'yuan'); }
    strikeOff(st, 'liubiao', o); stale(st);
  };
  it('有人承接：俘虏、附庸、天子都归过去，盟约战事作罢，余下的人下野', () => {
    const cap = char(st, 'guojia')!, sub = st.facs.liubei, own = st.chars.filter((c) => c.fac === 'liubiao' && c.status === 'active');
    seize(st, cap, 'liubiao'); sub.overlord = 'liubiao'; st.flags.emperor = 'liubiao'; rel(st, 'liubiao', 'cao').war = true; rel(st, 'liubiao', 'yuan').ally = true;
    fall({ heir: 'sunce', loc: 'xiangyang' });
    expect(cap.captor).toBe('sunce');
    expect(sub.overlord).toBe('sunce');
    expect(st.flags.emperor).toBe('sunce');
    expect(atWar(st, 'liubiao', 'cao')).toBe(false);
    expect(rel(st, 'liubiao', 'yuan').ally).toBe(false);
    expect(own.length).toBeGreaterThan(5);
    for (const c of own) expect([c.fac, c.status, c.loc], c.name).toEqual(['none', 'free', 'xiangyang']);
    expect(faults(st)).toEqual([]);
  });
  it('无人承接：俘虏回本家，附庸自立', () => {
    const cap = char(st, 'guojia')!, sub = st.facs.liubei;
    seize(st, cap, 'liubiao'); sub.overlord = 'liubiao';
    fall({});
    expect([cap.fac, cap.status]).toEqual(['cao', 'active']);
    expect(sub.overlord).toBeUndefined();
    expect(faults(st)).toEqual([]);
  });
  it('附庸不愿归新主：free 时各自自立', () => { st.facs.liubei.overlord = 'liubiao'; fall({ heir: 'sunce', free: true }); expect(st.facs.liubei.overlord).toBeUndefined(); });
});

it('家世接人名：两头重叠的只写一遍', () => {
  expect(joinName('袁绍军', '文丑')).toBe('袁绍军文丑');
  expect(joinName('南匈奴', '匈奴骨都侯')).toBe('匈奴骨都侯');
  expect(joinName('乌桓', '乌桓小帅')).toBe('乌桓小帅');
  expect(joinName('颍川钟氏', '钟氏')).toBe('颍川钟氏');
  expect(joinName('平原华氏', '华琬')).toBe('平原华氏华琬');
  expect(manOf(st, char(st, 'xunyu')!)).toBe('曹操军荀彧');
});
