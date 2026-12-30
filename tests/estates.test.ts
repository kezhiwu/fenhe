// v1.1 世家豪族与政令
import { describe, expect, it } from 'vitest';
import { season } from './help';
import { EST_IDS, ORIGIN, POLICIES } from '../src/engine/core/estdata';
import { dropMods } from '../src/engine/core/memo';
import type { GameState } from '../src/engine/core/types';
import { char, countiesOf, turnOf } from '../src/engine/core/util';
import { total } from '../src/engine/world/facts';
import { mod, modParts } from '../src/engine/world/mods';
import { granaryCap, ledger } from '../src/engine/econ/ledger';
import { ask, canConcede, crisisCandidate, curb, estateTarget, gift, giftCost, policyCost, polOf, refuse, setPolicy, whyGift, whyPolicy } from '../src/engine/people/estates';
import { estateOf } from '../src/engine/people/posts';
import { checkEvents } from '../src/engine/tales/events';
import { newGame } from '../src/engine/game/start';

const fresh = (player = 'cao', scenario = '200') => { const st = newGame({ player, scenario, seed: 5 }); st.pending = []; return st; };
const step = (st: GameState, n = 1) => { for (let i = 0; i < n; i++) { st = season(st); st.pending = []; } return st; };

describe('集团与出身', () => {
  it('开局各家都有五个集团，影响力合计为 1；朝廷、叛军不设', () => {
    const st = fresh('cao', '184');
    for (const F of Object.values(st.facs)) {
      if (!F.alive) continue;
      if (F.court || F.rebel) { expect(F.estates).toBeUndefined(); continue; }
      const sum = EST_IDS.reduce((s, g) => s + F.estates![g]!.sh, 0);
      expect(sum).toBeCloseTo(1, 5);
    }
  });
  it('出身：名门、豪强、道门按史，宗亲按主公同族', () => {
    const st = fresh();
    expect(estateOf(st, char(st, 'xunyu')!)).toBe('shizu');
    expect(estateOf(st, char(st, 'xuchu')!)).toBe('haoqiang');
    expect(estateOf(st, char(st, 'caoren')!)).toBe('waiqi');
    expect(estateOf(st, char(st, 'xiahoudun')!)).toBe('waiqi'); // 夏侯氏算曹氏宗亲
    expect(estateOf(st, char(st, 'zhanglu')!)).toBe('daomen');
    expect(estateOf(st, char(st, 'yanliang')!)).toBe('jiangmen');
    for (const id of Object.keys(ORIGIN)) expect(st.chars.some((c) => c.id === id), id).toBe(true);
  });
  it('200 年曹操已行屯田，张鲁宽容道门', () => {
    const st = fresh();
    expect(polOf(st.facs.cao, 'land')).toBe('tuntian');
    expect(polOf(st.facs.zhanglu, 'faith')).toBe('rongdao');
    expect(polOf(st.facs.yuan, 'land')).toBe('mingtian');
  });
});

describe('政令', () => {
  it('推行要钱、四季见全效，同类十二季内不能再改，各集团好感随之动', () => {
    let st = fresh();
    const F = st.facs.cao;
    F.coin = 5000;
    const hq0 = F.estates!.haoqiang!.app;
    const cost = policyCost(st, 'cao');
    expect(whyPolicy(st, 'cao', 'yantie')).toBeNull();
    setPolicy(st, 'cao', 'yantie');
    expect(F.coin).toBe(5000 - cost);
    expect(F.estates!.haoqiang!.app).toBeLessThan(hq0 - 5);
    expect(mod(st, F, 'tradeC')).toBe(0); // 当季还没生效
    expect(whyPolicy(st, 'cao', 'qingyao')).toMatch(/不宜再改/);
    st = step(st, 2);
    const half = mod(st, st.facs.cao, 'tradeC');
    expect(half).toBeGreaterThan(0.3);
    expect(half).toBeLessThan(1);
    st = step(st, 3);
    expect(mod(st, st.facs.cao, 'tradeC')).toBeCloseTo(1, 5);
    expect(modParts(st, st.facs.cao, 'coin').some((p) => p.label.includes('盐铁官营'))).toBe(true);
    expect(estateTarget(st, 'cao', 'haoqiang').parts.some((p) => p.label.includes('盐铁官营') && p.v < 0)).toBe(true);
  });
  it('有年份要求的政令，未到年份不能行', () => {
    const st = fresh();
    st.facs.cao.coin = 5000;
    expect(whyPolicy(st, 'cao', 'jiupin')).toMatch(/218/);
    expect(POLICIES.filter((p) => p.cat === 'office')).toHaveLength(3);
  });
});

describe('赏赐、借重、抑制、闹事', () => {
  it('赏赐花钱涨好感，有冷却；借重拿资源掉好感；抑制减影响力', () => {
    const st = fresh();
    const F = st.facs.cao;
    F.coin = 5000; F.grain = 5000;
    const c = giftCost(st, 'cao', 'jiangmen').coin;
    const a0 = F.estates!.jiangmen!.app;
    gift(st, 'cao', 'jiangmen');
    expect(F.coin).toBe(5000 - c);
    expect(F.estates!.jiangmen!.app).toBeCloseTo(Math.min(100, a0 + 25), 5);
    expect(whyGift(st, 'cao', 'jiangmen')).toMatch(/季后/);
    const n0 = st.armies.filter((a) => a.fac === 'cao').length;
    ask(st, 'cao', 'jiangmen');
    expect(st.armies.filter((a) => a.fac === 'cao').length).toBe(n0 + 1);
    const sh0 = F.estates!.shizu!.sh;
    curb(st, 'cao', 'shizu');
    expect(F.estates!.shizu!.sh).toBeLessThan(sh0 * 0.8);
  });
  it('拥戴给加成，怨望给减益；怨望且影响够大会闹事', () => {
    const st = fresh();
    const F = st.facs.cao;
    F.estates!.haoqiang!.app = 80;
    for (const F of Object.values(st.facs)) dropMods(F); // 加成重算
    expect(modParts(st, F, 'grain').some((p) => p.label === '豪强拥戴')).toBe(true);
    F.estates!.haoqiang!.app = -90;
    F.estates!.haoqiang!.sh = 0.3;
    st.turn += 1;
    expect(modParts(st, F, 'coin').find((p) => p.label === '豪强怨望')!.v).toBeLessThan(-0.1);
    expect(crisisCandidate(st, F)).toBe('haoqiang');
    const n0 = countiesOf(st, 'cao').length;
    refuse(st, 'cao', 'haoqiang');
    expect(countiesOf(st, 'cao').length).toBe(n0 - 1); // 一处据坞自立
    expect(crisisCandidate(st, F)).toBeNull(); // 刚闹过，有冷却
  });
  it('玩家的集团闹事走事件卡，可以花钱让步', () => {
    const st = fresh();
    const F = st.facs.cao;
    F.coin = 9999;
    F.estates!.shizu!.app = -95; F.estates!.shizu!.sh = 0.4;
    let fired = false;
    for (let i = 0; i < 80 && !fired; i++) { checkEvents(st); fired = st.pending.some((e) => e.def === 'estate_crisis'); }
    expect(fired).toBe(true);
    expect(canConcede(st, 'cao', 'shizu')).toBe(true);
  });
});

describe('史实事件与钱粮出路', () => {
  it('210 年曹操下求贤令，推行唯才是举', () => {
    let st = newGame({ player: 'yuan', scenario: '200', seed: 8 });
    st.turn = turnOf(210, 0);
    st.facs.cao.ruler = 'caocao';
    checkEvents(st);
    expect(polOf(st.facs.cao, 'office')).toBe('weicai');
    st = step(st, 1);
    expect(st.facs.cao.policies!.office!.id).toBe('weicai');
  });
  it('粮仓有上限，超出的陈粮每季腐坏', () => {
    const st = fresh();
    const F = st.facs.cao;
    const cap = granaryCap(st, 'cao');
    F.grain = cap + 10000;
    const line = ledger(st, 'cao').grain.find((l) => l.label.startsWith('存粮腐坏'))!;
    expect(line.v).toBeLessThan(-1000);
    F.grain = cap - 10;
    expect(ledger(st, 'cao').grain.some((l) => l.label.startsWith('存粮腐坏'))).toBe(false);
    expect(total(ledger(st, 'cao').grain)).toBeGreaterThan(-1000);
  });
});
