// v1.3 任务前提与后期军费、名望
import { describe, expect, it } from 'vitest';
import { endTurn, newGame } from '../src/engine/game';
import { aiTurn } from '../src/engine/ai';
import { coinPerBatt, ledger, prestigeCap, total, upkeepScale } from '../src/engine/econ';
import { missionBroken, MISSION, startMission, whyNotStart } from '../src/engine/missions';
import { TECHS } from '../src/engine/content';
import { armiesOf, char, county, size, turnOf } from '../src/engine/util';
import type { GameState } from '../src/engine/types';

const fresh = (player = 'cao', scenario = '200') => { const st = newGame({ player, scenario, seed: 5 }); st.pending = []; return st; };
const step = (st: GameState) => { st = endTurn(st); return st; };

describe('任务：推行中条件不再满足就取消', () => {
  it('小霸王不死：推行中孙策身故，任务取消，不给奖励', () => {
    const st = fresh('sunce');
    const F = st.facs.sunce;
    if (!F.missions.includes('sc_yuxi')) F.missions.push('sc_yuxi');
    F.mission = null;
    expect(F.ruler).toBe('sunce');
    expect(startMission(st, 'sunce', 'sc_xiaoba')).toBe(true);
    // 下一季前孙策遇刺身亡，孙权继位
    const c = char(st, 'sunce')!;
    c.status = 'dead';
    F.ruler = 'sunquan';
    expect(missionBroken(st, 'sunce', MISSION.sc_xiaoba)).toMatch(/孙策仍为主公/);
    const s2 = step(st);
    expect(s2.facs.sunce.mission).toBeNull();
    expect(s2.facs.sunce.missions).not.toContain('sc_xiaoba');
    expect(s2.facs.sunce.buffs?.some((b) => b.label === '小霸王')).toBeFalsy();
    expect(s2.log.some((l) => l.text.includes('任务取消：「小霸王不死」'))).toBe(true);
    expect(s2.pending.some((e) => e.title === '任务取消：小霸王不死')).toBe(true);
    // 前提不在了，也不能再推行
    expect(whyNotStart(s2, 'sunce', 'sc_xiaoba')).toMatch(/孙策仍为主公/);
  });
  it('所需人物死了，目标不可能达成：任务取消；开始前就死了则不能推行', () => {
    const st = fresh('liubei');
    const F = st.facs.liubei;
    for (const id of ['lb_taoyuan', 'lb_yiyong', 'lb_yiren', 'lb_gumao']) if (!F.missions.includes(id)) F.missions.push(id);
    F.mission = null;
    expect(startMission(st, 'liubei', 'lb_longzhong')).toBe(true);
    char(st, 'zhugeliang')!.status = 'dead';
    const s2 = step(st);
    expect(s2.facs.liubei.mission).toBeNull();
    expect(s2.facs.liubei.missions).not.toContain('lb_longzhong');
    expect(whyNotStart(s2, 'liubei', 'lb_longzhong')).toMatch(/不可能达成/);
  });
  it('铜雀台任务要占着邺才能推行，丢了邺就取消', () => {
    const st = fresh('cao');
    const F = st.facs.cao;
    for (const id of ['cc_qibing', 'cc_yanzhou', 'cc_tuntian', 'cc_qiuxian']) if (!F.missions.includes(id)) F.missions.push(id);
    F.mission = null;
    expect(county(st, 'weijun').owner).not.toBe('cao');
    expect(whyNotStart(st, 'cao', 'cc_tongque')).toMatch(/需要/);
    county(st, 'weijun').owner = 'cao';
    expect(startMission(st, 'cao', 'cc_tongque')).toBe(true);
    county(st, 'weijun').owner = 'yuan';
    const s2 = step(st);
    expect(s2.facs.cao.mission).toBeNull();
    expect(s2.facs.cao.missions).not.toContain('cc_tongque');
  });
  it('条件一直满足的任务照常完成', () => {
    const st = fresh('cao');
    const F = st.facs.cao;
    F.mission = null;
    F.missions = F.missions.filter((m) => m !== 'g_nong');
    expect(startMission(st, 'cao', 'g_nong')).toBe(true);
    let s = st;
    for (let i = 0; i < MISSION.g_nong.turns + 1 && !s.facs.cao.missions.includes('g_nong'); i++) s = step(s);
    expect(s.facs.cao.missions).toContain('g_nong');
  });
});

describe('后期军费与名望', () => {
  it('军饷随年代和方略上涨', () => {
    const st = fresh('cao');
    const F = st.facs.cao;
    const k0 = upkeepScale(st, F).k;
    expect(k0).toBeLessThan(1.6);
    st.turn = turnOf(230);
    const k1 = upkeepScale(st, F).k;
    expect(k1).toBeCloseTo(k0 + 0.15 * 30, 5);
    const more = TECHS.filter((t) => !F.techs.includes(t.id)).slice(0, 10).map((t) => t.id);
    F.techs.push(...more);
    expect(upkeepScale(st, F).k).toBeCloseTo(k1 + 0.35 * 10, 5);
    const batt = armiesOf(st, 'cao').reduce((a, x) => a + size(x), 0);
    const line = ledger(st, 'cao').rep.coin.find((l) => l.label.startsWith('军饷'))!;
    expect(line.label).toMatch(/军制 ×/);
    expect(-line.v).toBeCloseTo(batt * coinPerBatt(st, F), 3);
  });
  it('名望超过够用的部分每季消退', () => {
    const st = fresh('cao');
    const F = st.facs.cao;
    F.prestige = 1000;
    const r = ledger(st, 'cao').rep.prestige;
    const fade = r.find((l) => l.label.startsWith('盛名难久'))!;
    expect(fade.v).toBeCloseTo(-(1000 - prestigeCap(F)) * 0.03, 5);
    expect(total(r)).toBeLessThan(0);
  });
  it('电脑入不敷出时裁掉后方的兵', () => {
    const st = fresh('cao');
    const f = 'liuzhang';
    const F = st.facs[f];
    st.turn = turnOf(240);
    for (const a of armiesOf(st, f)) { a.inf *= 6; a.arc *= 6; a.cav *= 6; }
    F.coin = 0;
    const before = armiesOf(st, f).reduce((a, x) => a + size(x), 0);
    const net = total(ledger(st, f).rep.coin);
    expect(net).toBeLessThan(0);
    aiTurn(st, f);
    const after = armiesOf(st, f).reduce((a, x) => a + size(x), 0);
    expect(after).toBeLessThan(before);
  });
});
