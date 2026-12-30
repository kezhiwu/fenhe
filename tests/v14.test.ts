// v1.4：势力按史书命名、国号、主公降敌、地图势力名不重叠
import { describe, expect, it } from 'vitest';
import { season } from './help';
import { char } from '../src/engine/core/util';
import { persuade } from '../src/engine/people/court';
import { kill, stateName } from '../src/engine/people/life';
import { newGame } from '../src/engine/game/start';
import { boxOf, layoutRealms, overlap } from '../src/ui/map/realm';

describe('势力名', () => {
  it('割据势力叫“主公＋军”，朝廷、起义军、部族用史书叫法', () => {
    const st = newGame({ player: 'cao', scenario: '200', seed: 1 });
    expect(st.facs.cao.name).toBe('曹操军');
    expect(st.facs.liubei.name).toBe('刘备军');
    expect(st.facs.gongsundu.name).toBe('公孙度军');
    expect(st.facs.zhangyan.name).toBe('黑山军');
    expect(st.facs.xiongnu.name).toBe('南匈奴');
    expect(st.facs.nanman.name).toBe('南中');
    const s184 = newGame({ player: 'liubei', scenario: '184', seed: 1 });
    expect(s184.facs.han.name).toBe('汉廷');
    expect(s184.facs.huangjin.name).toBe('黄巾');
    const s190 = newGame({ player: 'cao', scenario: '190', seed: 1 });
    expect(s190.facs.chenwang.name).toBe('陈国');
    expect(s190.facs.huangjin.name).toBe('青州黄巾');
  });
  it('主公换人，名字跟着换；固定叫法不变', () => {
    const st = newGame({ player: 'liubei', scenario: '200', seed: 2 });
    kill(st, char(st, 'caocao')!, '病逝');
    const r = char(st, st.facs.cao.ruler)!;
    expect(st.facs.cao.name).toBe(r.name + '军');
    expect(st.facs.cao.name).not.toBe('曹操军');
    kill(st, char(st, st.facs.zhangyan.ruler)!, '病逝');
    if (st.facs.zhangyan.alive) expect(st.facs.zhangyan.name).toBe('黑山军');
  });
  it('国号：史实家系用史实国号，别家用都城郡名，不再出现战国国号', () => {
    const st = newGame({ player: 'cao', scenario: '200', seed: 1 });
    expect(stateName(st, 'cao')).toBe('魏');
    expect(stateName(st, 'liubei')).toBe('汉');
    expect(stateName(st, 'sunce')).toBe('吴');
    expect(stateName(st, 'gongsundu')).toBe('燕');
    expect(stateName(st, 'yuan')).not.toBe('魏'); // 都城在魏郡，但“魏”留给曹氏
    expect(stateName(st, 'yuan')).not.toBe('赵');
    expect(stateName(st, 'liubiao')).toBe('襄阳');
    for (const f of Object.keys(st.facs)) expect(['秦', '赵', '齐', '鲁', '梁', '楚', '越', '新']).not.toContain(stateName(st, f));
  });
});

describe('主公被俘归降', () => {
  it('降了的主公不再是原来那家的主公，原家另立新主', () => {
    const st = newGame({ player: 'cao', scenario: '200', seed: 3 });
    const lb = char(st, 'liubei')!;
    lb.status = 'captive'; lb.captor = 'cao';
    st.facs.cao.prestige = 999;
    st.facs.cao.legit = 100;
    let ok = false;
    for (let i = 0; i < 60 && !ok; i++) { lb.status = 'captive'; lb.captor = 'cao'; lb.fac = 'liubei'; ok = persuade(st, 'cao', 'liubei'); }
    expect(ok).toBe(true);
    expect(lb.fac).toBe('cao');
    const F = st.facs.liubei;
    if (F.alive) { expect(F.ruler).not.toBe('liubei'); expect(F.name).toBe(char(st, F.ruler)!.name + '军'); }
  });
});

describe('地图势力名', () => {
  const check = (st: ReturnType<typeof newGame>) => {
    const L = layoutRealms(st);
    const B = L.map(boxOf);
    for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) expect(overlap(B[i], B[j]), `${L[i].name} 压住 ${L[j].name}`).toBe(false);
    return L;
  };
  it('190 年关东诸侯挤在一起也不互相压字', () => {
    const st = newGame({ player: 'cao', scenario: '190', seed: 1 });
    const L = check(st);
    expect(L.length).toBeGreaterThan(15);
    expect(L.find((l) => l.fac === 'dong')).toBeTruthy();
  });
  it('打了几十季以后也不重叠，字号随地盘大小', () => {
    let st = newGame({ player: 'cao', scenario: '200', seed: 5, aiAll: true });
    for (let i = 0; i < 40; i++) st = season(st, { aiAll: true });
    const L = check(st);
    const big = L.find((l) => l.fac === 'cao' || l.fac === 'yuan')!;
    const small = L.find((l) => l.fac === 'zhangyan');
    if (small) expect(big.fs).toBeGreaterThan(small.fs);
  });
});
