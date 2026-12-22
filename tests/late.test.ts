import { describe, expect, it } from 'vitest';
import { annalText, avgOrder, chronicle, note, tally, tallyOf } from '../src/engine/annals';
import { blocSeats, closeGame, closings, proclaim, SUMMON, summonCost, summonOdds, summonTick, totalSeats, tripodWith, whyProclaim, whySummon } from '../src/engine/closing';
import { declareWar } from '../src/engine/diplo';
import { applyEconomy, ledger, spoil } from '../src/engine/econ';
import { checkEvents, chooseEvent } from '../src/engine/events';
import { transfer } from '../src/engine/factions';
import { endTurn, newGame } from '../src/engine/game';
import { LATE_TALES, revolt } from '../src/engine/late_tales';
import { SHI, verdict } from '../src/engine/verdict';
import { aiWorks, startWork, stopWork, whyWork, WORK, workCost } from '../src/engine/works';
import { isFar } from '../src/data/tribes';
import { mod } from '../src/engine/mods';
import { hasCJK, trForce } from '../src/i18n/tr';
import type { GameState } from '../src/engine/types';
import { isTribe } from '../src/engine/tribe';
import { atWar, char, yearOf } from '../src/engine/util';

const game = (player = 'cao', scenario = '200', seed = 7) => { const st = newGame({ player, scenario, seed }); st.pending = []; const F = st.facs[player]; F.coin = 5000; F.grain = 5000; F.prestige = 200; return st; };
/** 让 f 吞下别家的郡，到 n 郡为止（keep 里的不动） */
const grow = (st: GameState, f: string, n: number, keep: string[] = []) => {
  const jun = [...new Set(st.counties.filter((c) => c.kind === 'seat' && c.owner !== f && !keep.includes(c.owner)).map((c) => c.jun))];
  for (const j of jun) { if (blocSeats(st, f) >= n) break; for (const c of st.counties) if (c.jun === j && c.kind !== 'tribe' && c.owner !== f) transfer(st, c.id, f); }
  return st;
};
const english = (s: string) => { const t = trForce(s); expect(hasCJK(t), `${s} → ${t}`).toBe(false); };
const sound = (st: GameState) => { expect(JSON.stringify(st)).not.toMatch(/NaN|undefined|\[object/); };

describe('国之大役', () => {
  it('十五郡才能动工，一次一件，按人口算钱', () => {
    const st = game();
    grow(st, 'cao', 20);
    const W = WORK.tuntian, c = workCost(st, 'cao', W);
    expect(whyWork(st, 'cao', W)).toBeNull();
    const small = game(); const mine = small.counties.filter((x) => x.kind === 'seat' && x.owner === 'cao').length;
    if (mine < 15) expect(whyWork(small, 'cao', W)).toContain('15');
    startWork(st, 'cao', 'tuntian');
    expect(whyWork(st, 'cao', WORK.caoqu)).toBe('一次只能兴一件大役');
    expect(c.coin).toBeGreaterThan(20);
    grow(st, 'cao', 40);
    expect(workCost(st, 'cao', W).coin).toBeGreaterThan(c.coin);
  });
  it('分季付钱；付不出停工；办成给永久好处和一张告成的卡片', () => {
    const st = grow(game(), 'cao', 20), F = st.facs.cao;
    startWork(st, 'cao', 'pingdi', 2);
    F.coin = 0; F.grain = 0;
    applyEconomy(st, 'cao');
    expect(F.work!.done).toBe(0);
    const base = mod(st, F, 'store');
    for (let i = 0; i < 20 && F.work; i++) { F.coin = 90000; F.grain = 90000; applyEconomy(st, 'cao'); }
    expect(F.works).toEqual(['pingdi']);
    expect(mod(st, F, 'store')).toBeGreaterThan(base);
    expect(st.pending.some((e) => e.title === '大役告成')).toBe(true);
    expect(st.annals!.some((a) => a.k === 'work')).toBe(true);
  });
  it('罢役不退钱；电脑有余钱也会兴役', () => {
    const st = grow(game(), 'cao', 20), F = st.facs.cao;
    startWork(st, 'cao', 'tuntian'); const c = F.coin; stopWork(st, 'cao');
    expect(F.work).toBeUndefined(); expect(F.coin).toBe(c);
    F.coin = 90000; F.grain = 90000; aiWorks(st, 'cao');
    expect(F.work).toBeTruthy();
  });
  it('国用随疆域上涨；超出仓储的粮霉坏，堆在露天的坏得更多', () => {
    const st = grow(game(), 'cao', 20);
    const label = (s: GameState) => ledger(s, 'cao').rep.coin.find((l) => l.label.startsWith('国用'))?.v ?? 0;
    const small = label(st); grow(st, 'cao', 80);
    expect(label(st)).toBeLessThan(small);
    expect(spoil(100, 100)).toBe(0);
    expect(spoil(200, 100)).toBeCloseTo(15);
    expect(spoil(300, 100)).toBeCloseTo(15 + 40);
  });
});

describe('招降与传檄', () => {
  const setup = (seed = 7) => { const st = grow(game('cao', '200', seed), 'cao', 70, ['shixie', 'gongsundu', 'sunce']); for (const a of st.armies) if (a.fac === 'cao') a.inf *= 30; return st; };
  it('疆域要大四倍、兵势压得住、地界相接才能去劝', () => {
    const st = game();
    const t = Object.values(st.facs).find((o) => o.alive && o.id !== 'cao' && blocSeats(st, o.id) >= 3 && !o.court)!.id;
    expect(whySummon(st, 'cao', t)).toBeTruthy();
    const s = setup(); const near = ['sunce', 'gongsundu', 'shixie'].filter((x) => s.facs[x]?.alive && !whySummon(s, 'cao', x));
    expect(near.length).toBeGreaterThan(0);
    const a = summonOdds(s, 'cao', near[0]).p, b = summonOdds(s, 'cao', near[0], true).p;
    expect(b).toBeGreaterThan(a);
    expect(summonCost(s, 'cao', near[0], true)).toBeGreaterThan(summonCost(s, 'cao', near[0]));
    s.flags.xiang_kill_cao = 1; expect(summonOdds(s, 'cao', near[0]).p).toBeLessThan(a);
  });
  it('劝成了举国来降，还要议怎么安置其主；劝不成过几季再去', () => {
    let won = 0, lost = 0;
    for (let seed = 1; seed <= 14 && !(won && lost); seed++) {
      const st = setup(seed); st.rngState = seed * 7919; const t = ['gongsundu', 'sunce', 'shixie'].find((x) => st.facs[x]?.alive && !whySummon(st, 'cao', x))!;
      const r = st.facs[t].ruler;
      st.facs.cao.summon = { to: t, bribe: true }; summonTick(st, 'cao');
      if (!st.facs[t].alive) { won++; expect(char(st, r)!.fac).toBe('cao'); expect(String(st.flags.lt_xiang)).toContain(t); expect(tallyOf(st, 'xiang')).toBe(1); st.flags.lt_next = 0; st.pending = []; checkEvents(st); expect(st.pending.some((e) => e.def === 'lt_xiang')).toBe(true); }
      else { lost++; expect(whySummon(st, 'cao', t)).toContain(String(SUMMON.cooldown)); }
      sound(st);
    }
    expect(won).toBeGreaterThan(0); expect(lost).toBeGreaterThan(0);
  });
  it('电脑派使者来劝玩家，只来劝，不替玩家做主', () => {
    const st = setup(); const t = 'sunce'; st.player = t; st.facs.cao.summon = { to: t, bribe: false };
    if (!whySummon(st, 'cao', t)) { summonTick(st, 'cao'); expect(st.facs[t].alive).toBe(true); expect(st.flags.lt_quan).toBe('cao'); }
  });
  it('过半天下才能传檄；檄到有人来有人不来；十二季内不再传', () => {
    expect(whyProclaim(game(), 'cao')).toContain('天下过半');
    let came = 0;
    for (let seed = 1; seed <= 4; seed++) { const st = setup(seed); expect(whyProclaim(st, 'cao')).toBeNull(); const r = proclaim(st, 'cao'); came += r.came.length; expect(whyProclaim(st, 'cao')).toContain('12'); sound(st); }
    expect(came).toBeGreaterThan(0);
  });
});

describe('提前收官', () => {
  it('开局什么也收不了', () => { expect(closings(game()).every((c) => !c.ok)).toBe(true); });
  it('大势已定：六成半、无敌手', () => {
    const st = grow(game(), 'cao', Math.ceil(totalSeats(game()) * 0.65) + 14);
    const c = closings(st).find((x) => x.id === 'settle')!; expect(c.reqs.map((r) => `${r.ok}${r.label}`).join()).not.toContain('false'); expect(c.ok).toBe(true);
    closeGame(st, 'settle'); expect(st.over).toMatchObject({ win: true, kind: 'settle' }); sound(st);
    const s2 = endTurn(st); expect(s2.over?.kind).toBe('settle');
  });
  it('鼎足会盟：230 年以后，与别家并立而无战事', () => {
    const st = grow(grow(game(), 'cao', 30, ['liubei', 'sunce']), 'cao', 30); st.turn = (230 - 200) * 4 + st.turn;
    const o = tripodWith(st, 'cao')[0]; if (!o) grow(st, 'sunce', 20, ['cao']);
    expect(yearOf(st.turn)).toBeGreaterThanOrEqual(230);
    const c = () => closings(st).find((x) => x.id === 'tripod')!;
    for (const x of tripodWith(st, 'cao')) st.rels[[x.f, 'cao'].sort().join('|')].war = false;
    expect(c().ok, c().reqs.map((r) => `${r.ok} ${r.label}`).join('\n')).toBe(true);
    const foe = tripodWith(st, 'cao')[0].f; declareWar(st, 'cao', foe); expect(c().ok).toBe(false);
  });
  it('归命：只剩几郡而别家据天下之半', () => {
    const st = game('sunce'); st.facs.sunce.overlord = undefined; grow(st, 'cao', 60, ['sunce']); for (const c of st.counties.filter((x) => x.owner === 'sunce' && x.kind === 'seat').slice(6)) transfer(st, c.id, 'cao');
    expect(closings(st).find((x) => x.id === 'submit')!.ok).toBe(true);
    closeGame(st, 'submit'); expect(st.over).toMatchObject({ win: false, kind: 'submit' }); expect(verdict(st).paras.length).toBeGreaterThan(3);
  });
});

describe('后半局的事', () => {
  it('边将据地而叛，连城自立一家，与旧主交战', () => {
    const st = grow(game(), 'cao', 40); const g = st.chars.find((c) => c.fac === 'cao' && c.status === 'active' && c.lead >= 12 && c.id !== st.facs.cao.ruler)!;
    const n = blocSeats(st, 'cao'), f = revolt(st, 'cao', g.id)!;
    expect(f).toBeTruthy(); expect(st.facs[f].alive).toBe(true); expect(char(st, g.id)!.fac).toBe(f); expect(blocSeats(st, 'cao')).toBeLessThan(n); sound(st); sound(endTurn(st));
  });
  it('每件事的每个选项都能选，英文没有漏译', () => {
    const seen = new Set<string>();
    for (const [scenario, player, seats] of [['200', 'cao', 72], ['200', 'cao', 34], ['190', 'yuan', 60]] as const) {
      const base = grow(game(player, scenario, 11), player, seats, ['liuzhang']); base.turn = (238 - +scenario) * 4 + 1;
      const F = base.facs[player], men = base.chars.filter((c) => c.fac === player && c.status === 'active' && c.id !== F.ruler);
      men.forEach((c, i) => { c.loyalty = i % 2 ? 60 : 85; c.born = 238 - (30 + (i * 7) % 40); c.dies = 260; });
      base.flags.emperor = player; F.rank = 3; F.exhaustion = 20; F.coin = 1e6; base.tally = { bao: 9, rulers: 1, lossMe: 99 };
      if (seats < 40 && !atWar(base, player, 'liuzhang')) declareWar(base, player, 'liuzhang');
      const tr = Object.values(base.facs).find((o) => o.alive && isTribe(o.id) && !isFar(o.id))!; tr.overlord = player;
      Object.assign(men[1], { wit: 18, lead: 16, pol: 18, loyalty: 60, born: 190, traits: [] }); Object.assign(men[3], { wit: 15, pol: 15, born: 168 });
      const dead = Object.values(base.facs).find((o) => o.alive && !['liuzhang', player].includes(o.id) && blocSeats(base, o.id) > 0 && !o.court && !isTribe(o.id));
      if (dead) { for (const c of base.counties) if (c.owner === dead.id) transfer(base, c.id, player); dead.alive = false; dead.ruler = men[2].id; }
      for (const c of base.counties.filter((x) => x.owner === player && x.kind === 'seat').slice(0, 30)) c.core = 'liuzhang';
      base.flags.jian_xiaoshi = 1;
      for (const d of LATE_TALES) {
        const st = structuredClone(base); st.flags.lt_next = 0;
        if (d.id === 'lt_youlie') char(st, F.ruler)!.born = 220;
        if (d.id === 'lt_zhulin') st.turn += 32;
        if (d.id === 'lt_shuihuan') st.turn += 1;
        if (d.id === 'lt_quan') st.flags.lt_quan = 'liuzhang';
        if (d.id === 'lt_xiang') st.flags.lt_xiang = `${men[0].id}|liuzhang|${F.capital}`;
        if (d.id === 'lt_zhuwang') st.flags.lt_zong = 'feng';
        let f: string | null = null, k = 0;
        for (; k < 60; k++) { st.rngState = 31 + k * 7919; const w = d.who(st), x = Array.isArray(w) ? w[0] : w; if (x && d.when(st, x)) { f = x; break; } }
        if (!f) continue;
        seen.add(d.id);
        const ev = { ...d.make(st, f), id: 'x', def: d.id }; [ev.title, ev.body].forEach(english);
        for (const o of ev.options) {
          [o.label, ...o.effects].forEach(english);
          const s = structuredClone(st); s.pending = [structuredClone(ev)]; const l0 = s.log.length;
          chooseEvent(s, 'x', o.id); sound(s);
          for (const l of s.log.slice(l0)) english(l.text ?? String(l));
          for (const p of s.pending) { english(p.title); english(p.body); }
          expect(s.pending.some((p) => p.id === 'x')).toBe(false);
        }
      }
    }
    const miss = LATE_TALES.map((d) => d.id).filter((x) => !seen.has(x));
    expect(miss, miss.join()).toEqual([]);
  });
});

describe('起居注与史评', () => {
  it('打上几年就有记录；终局的史评各段都有话说，英文没有漏译', () => {
    let st = game('cao', '200', 5);
    for (let i = 0; i < 14; i++) { st = endTurn(st, { aiAll: true }); st.pending = []; }
    expect(st.hist!.length).toBeGreaterThanOrEqual(3); expect(st.annals!.length).toBeGreaterThan(0);
    for (const kind of ['unify', 'settle', 'tripod', 'submit', 'fall', 'other', 'time'] as const) for (const [ren, bao, lose, years] of [[12, 1, 2, 60], [1, 14, 60, 1]] as const) {
      const s = structuredClone(st); s.over = { win: kind === 'unify', title: '', text: '', kind };
      s.tally = { ren, bao, win: 30, lose, lossMe: lose * 9, lossFoe: 200, relief: ren, xiang: ren > 5 ? 3 : 0, jian: bao > 5 ? 1 : 0, nujian: bao > 5 ? 2 : 0, tac: 9, rulers: bao > 5 ? 2 : 0 }; s.turn += years * 4;
      s.facs.cao.works = ren > 5 ? ['caoqu', 'guoshi'] : [];
      const v = verdict(s); expect(SHI[v.shi.id]).toBeTruthy(); english(`群臣议谥：${v.shi.gloss}。`);
      expect(v.paras.map((p) => p.h)).toEqual(expect.arrayContaining(['起家', '用兵', '治民', '名分', '得失']));
      for (const p of v.paras) { english(p.h); p.t.forEach(english); }
    }
    for (const e of chronicle(st)) { english(e.when); english(e.text); }
  });
  it('杀降拒谏的得恶谥，宽厚的不会', () => {
    const st = game(); st.over = { win: true, title: '', text: '', kind: 'settle' };
    st.tally = { jian: 4, bao: 20, ren: 1 }; expect(verdict(st).shi.id).toBe('li');
    st.tally = { ren: 20, bao: 1, win: 20 }; expect(['li', 'yang']).not.toContain(verdict(st).shi.id);
  });
  it('大事记挑重要的，按年排，不让一类占满', () => {
    const st = game();
    for (let i = 0; i < 40; i++) { st.turn = i + 1; note(st, 'end', `甲${i}`); if (i % 3 === 0) note(st, 'ev', '日有食之', '天行有常，命太史推算其期'); }
    note(st, 'rank', '魏公');
    const c = chronicle(st); expect(c.length).toBeLessThanOrEqual(18); expect(c.some((e) => e.k === 'rank')).toBe(true); expect(c.filter((e) => e.k === 'end').length).toBeLessThanOrEqual(9); expect(c.filter((e) => e.k === 'ev').length).toBeGreaterThanOrEqual(5);
    expect(c.map((e) => e.t)).toEqual([...c.map((e) => e.t)].sort((a, b) => a - b)); expect(annalText({ t: 1, k: 'emp', a: '' })).toBeTruthy(); tally(st, 'ren', 2); expect(tallyOf(st, 'ren')).toBe(2);
  });
  it('旧存档没有记录也能收场', () => {
    const st = game(); delete st.annals; delete st.hist; delete st.tally; delete st.mark; st.over = { win: false, title: '势力覆灭', text: '' } as GameState['over'];
    expect(verdict(st).paras.length).toBeGreaterThan(2); expect(chronicle(st)).toEqual([]);
    delete st.over; const s = endTurn(st); expect(s.hist).toBeTruthy(); sound(s); expect(avgOrder(s, 'cao')).toBeGreaterThan(0);
  });
});
