// 各国官职与精兵：名单对得上，任免、成军、打仗、折损、合分兵都算得清
import { describe, expect, it } from 'vitest';
import { CULTS } from '../src/data/cultures';
import { CORPS, CORPS_BY } from '../src/data/corps';
import { OFFICES } from '../src/data/offices';
import { TRIBE, TRIBE_DEFS } from '../src/data/tribes';
import { corpsCap, corpsEdge, corpsFor, corpsGoal, corpsHeld, corpsText, corpsTick, raiseCorps, whyCorps } from '../src/engine/corps';
import { endTurn } from '../src/engine/game';
import { MOD_INFO, modsOf } from '../src/engine/mods';
import { fillOffices, holderOf, officeOpen, officeSet, officesOf, officeTick, setOffice } from '../src/engine/office';
import type { GameState } from '../src/engine/types';
import { armiesOf, char, county, isFree, postOf, size } from '../src/engine/util';
import { mergeArmies, splitArmy } from '../src/engine/war';
import { fresh } from './fresh';
import { setGeneral as setGeneralOf } from '../src/engine/posts';

const open = (player: string, scenario = '200') => { const st = fresh({ player, scenario, seed: 7 }); st.pending = []; return st; };
const rich = (st: GameState, f: string) => Object.assign(st.facs[f], { coin: 9000, grain: 9000, manpower: 80, iron: 300, horse: 300, legit: 80, prestige: 200, rank: 2 });

describe('官职', () => {
  it('十三种国风加汉地各有五职，加成的名目都认得', () => {
    for (const k of ['han', ...Object.keys(CULTS)]) {
      const L = OFFICES[k as 'han']; expect(L?.length, k).toBe(5); expect(new Set(L.map((d) => d.id)).size, k).toBe(5);
      for (const d of L) { for (const m in d.mods) expect(m in MOD_INFO, `${k} ${m}`).toBe(true); expect(d.note.length, k + d.id).toBeGreaterThan(8); }
    }
  });
  it('任命当场生效；一人一职；改去带兵就让出来；人死了椅子空着', () => {
    const st = open('cao'), F = st.facs.cao; F.offices = {}; F.rank = 2;
    const c = st.chars.filter((x) => x.fac === 'cao' && x.status === 'active' && isFree(st, x.id) && x.id !== F.ruler).sort((a, b) => b.pol - a.pol)[0], g0 = modsOf(st, F).grain ?? 0;
    setOffice(st, 'cao', 'nong', c.id);
    expect(postOf(st, c.id)).toEqual({ kind: 'office', ref: 'nong' }); expect(modsOf(st, F).grain!).toBeGreaterThan(g0);
    setOffice(st, 'cao', 'xue', c.id); expect(holderOf(st, F, 'nong')).toBeUndefined(); expect(holderOf(st, F, 'xue')?.id).toBe(c.id); expect(modsOf(st, F).grain ?? 0).toBeCloseTo(g0);
    setGeneralOf(st, armiesOf(st, 'cao')[0].id, c.id); expect(holderOf(st, F, 'xue')).toBeUndefined(); expect(postOf(st, c.id).kind).toBe('general');
    setOffice(st, 'cao', 'jian', c.id); expect(armiesOf(st, 'cao').some((a) => a.gen === c.id)).toBe(false);
    c.status = 'dead'; officeTick(st); expect(F.offices!.jian).toBeUndefined();
  });
  it('位号低，能设的官就少；电脑也会补缺', () => {
    const st = open('cao'); st.facs.cao.offices = {}; st.facs.cao.rank = 0;
    const extra = officesOf('cao').filter((d) => d.id.startsWith('t_') && officeSet(st, st.facs.cao, d)).length; // 任务里另设的官，不占名额
    expect(fillOffices(st, 'cao', 1)).toBeLessThanOrEqual(officeOpen(st.facs.cao) + extra); expect(officeOpen(st.facs.cao)).toBe(3);
    expect(['yuan', 'daqin', 'guishuang'].some((f) => Object.keys(st.facs[f].offices ?? {}).length > 0)).toBe(true);
    expect(officesOf('daqin')[0].name).toBe('粮务长官'); expect(officesOf('xiongnu').filter((d) => !d.id.startsWith('t_'))).toEqual([]); // 塞外只有任务里另设的官
  });
});

describe('精兵', () => {
  it('五十七国每一国都有自己的精兵；条件写得明白', () => {
    const st = open('cao');
    expect(new Set(CORPS.map((d) => d.id)).size).toBe(CORPS.length);
    for (const d of TRIBE_DEFS.filter((x) => x.sphere)) expect(corpsFor(st, d.id).length, d.id).toBeGreaterThan(0);
    for (const f of ['cao', 'daqin', 'bosi', 'wo', 'nanman']) for (const d of corpsFor(st, f)) { expect(d.name + corpsText(d) + (corpsGoal(d, f)?.text ?? ''), d.id).not.toMatch(/undefined|NaN|[a-z]{3}/); whyCorps(st, f, d); }
    for (const d of CORPS) for (const w of d.who) if (w !== 'han' && !w.startsWith('cult.') && w !== 'huangjin' && w !== 'h_palmyra') expect(TRIBE[w], `${d.id} ${w}`).toBeTruthy();
  });
  it('练成虎豹骑：钱马兵铁如数扣，不许练第二支同名的；合兵、分兵、折损都跟着走', () => {
    const st = open('cao'); rich(st, 'cao'); const F = st.facs.cao, m0 = F.manpower, n0 = armiesOf(st, 'cao').reduce((s, a) => s + size(a), 0);
    const cc = char(st, 'caoren')!; expect(cc.fac).toBe('cao');
    const a = raiseCorps(st, 'cao', 'hubaoqi')!; expect(a).toBeTruthy();
    const n = a.corps![0].n; expect(m0 - F.manpower).toBe(n); expect(a.cav).toBe(n); expect(armiesOf(st, 'cao').reduce((s, x) => s + size(x), 0)).toBeCloseTo(n0 + n);
    expect(whyCorps(st, 'cao', CORPS_BY.hubaoqi)).toBe('已在军中'); expect(raiseCorps(st, 'cao', 'hubaoqi')).toBeNull();
    const b = splitArmy(st, a)!; expect(b.corps![0].n + a.corps![0].n).toBeCloseTo(n); mergeArmies(st, a, b); expect(a.corps!.length).toBe(1); expect(a.corps![0].n).toBeCloseTo(n);
    a.corps![0].n = n / 2; corpsTick(st); expect(a.corps![0].n).toBeGreaterThan(n / 2); expect(corpsHeld(st, 'cao').size).toBeLessThanOrEqual(corpsCap(st, 'cao'));
  });
  it('平野上虎豹骑更凶，先登专克骑兵；没有精兵就没有加成', () => {
    const st = open('cao'), plain = st.counties.find((c) => c.terrain === 'plain')!, hill = st.counties.find((c) => c.terrain === 'mountain')!;
    const A = { id: 'x', fac: 'cao', inf: 6, cav: 3, arc: 0, morale: 80, loc: plain.id, order: { k: 'hold' as const }, corps: [{ id: 'hubaoqi', n: 3 }] };
    const foe = { n: 10, cav: 5 };
    expect(corpsEdge([A], 9, 'att', plain, foe).k).toBeGreaterThan(corpsEdge([A], 9, 'att', hill, foe).k);
    expect(corpsEdge([{ ...A, corps: undefined }], 9, 'att', plain, foe).k).toBe(1);
    const X = { ...A, arc: 3, cav: 0, corps: [{ id: 'xiandeng', n: 3 }] };
    expect(corpsEdge([X], 9, 'def', plain, foe).k).toBeGreaterThan(corpsEdge([X], 9, 'def', plain, { n: 10, cav: 0 }).k);
    expect(corpsEdge([{ ...A, cav: 0 }], 6, 'att', plain, foe).k).toBe(1); // 马都没了，名号也撑不起来
  });
  it('电脑也养精兵；走两年账目不乱', () => {
    let st = open('cao'); for (const f of ['yuan', 'sunce', 'daqin', 'guishuang']) if (st.facs[f]) rich(st, f);
    for (let i = 0; i < 8; i++) { st.pending = []; st = endTurn(st, { aiAll: true }); st.over = undefined; }
    expect(st.armies.some((a) => a.corps?.length)).toBe(true);
    for (const a of st.armies) for (const x of a.corps ?? []) { expect(Number.isFinite(x.n)).toBe(true); expect(CORPS_BY[x.id]).toBeTruthy(); }
    for (const F of Object.values(st.facs)) for (const v of [F.coin, F.iron, F.horse, F.manpower]) expect(Number.isFinite(v), F.id).toBe(true);
    expect(county(st, st.facs.cao.capital)).toBeTruthy();
  });
});
