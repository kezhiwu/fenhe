import { describe, expect, it } from 'vitest';
import { moveArmy } from '../src/engine/core/armies';
import { drain } from '../src/engine/core/steps';
import type { GameState } from '../src/engine/core/types';
import { absDay, ageOf, char, rel, surnameOf } from '../src/engine/core/util';
import { heirCandidates, isF, mainWife, wivesOf } from '../src/engine/world/family';
import { type DeedId, deedOdds, DEEDS, deedsFor, startDeed } from '../src/engine/people/deeds';
import { babyNames, bear, candidates, comeOfAge, homeFall, homeWork, kidsOf, myKin, propose, serve, single, suitOdds, suitTick, wed, whyServe } from '../src/engine/people/home';
import { kill } from '../src/engine/people/life';
import { bothFeel, circle, feel, liking, owe, secretOf, temperOf, view, weight } from '../src/engine/people/ties';
import { chooseEvent, DEFS } from '../src/engine/tales/events';
import { tickDay } from '../src/engine/game/clock';
import { newGame } from '../src/engine/game/start';

const fresh = (player = 'cao', scenario = '200', seed = 5) => { const st = newGame({ player, scenario, seed }); st.pending = []; return st; };
const R = (st: GameState) => char(st, st.facs[st.player].ruler)!;

describe('家室', () => {
  it('每个剧本：主公都有家室，夫妻、母子对得上，未成年的不婚配', () => {
    for (const sc of ['184', '190', '200']) {
      const st = fresh(sc === '184' ? 'liubei' : 'cao', sc);
      for (const c of st.chars) {
        if (c.spouse && c.status !== 'dead') { const m = char(st, c.spouse); expect(m, c.name).toBeTruthy(); expect(isF(c), c.name).toBe(true); expect(ageOf(st, c), c.name).toBeGreaterThanOrEqual(18); }
        if (c.sex === 'f' && c.status === 'home') expect(ageOf(st, c), c.name).toBeGreaterThanOrEqual(18);
      }
    }
    const st = fresh();
    expect(mainWife(st, 'caocao')?.name).toBe('丁氏');
    expect(wivesOf(st, 'caocao').map((w) => w.name)).toContain('卞氏');
    expect(kidsOf(st, 'caocao').map((k) => k.name)).toEqual(expect.arrayContaining(['曹丕', '曹植']));
  });
  it('人选：都已成年、未嫁、不同姓；两次看是同一批人', () => {
    const st = fresh();
    const L = candidates(st, 'cao', 'caocao');
    expect(L.length).toBeGreaterThan(6);
    for (const c of L) { expect(ageOf(st, c.ch), c.ch.name).toBeGreaterThanOrEqual(18); expect(ageOf(st, c.ch), c.ch.name).toBeLessThanOrEqual(42); if (c.kind !== 'far') expect(surnameOf(c.ch.name)).not.toBe('曹'); expect(c.ch.sex).toBe('f'); }
    expect(candidates(st, 'cao', 'caocao').map((c) => c.key)).toEqual(L.map((c) => c.key));
    expect(new Set(L.map((c) => c.kind)).size).toBeGreaterThanOrEqual(3);
  });
  it('遣媒：先付聘礼，到日子有回话；成了入门，娘家父兄更忠心', () => {
    const st = fresh();
    const c = candidates(st, 'cao', 'caocao').find((x) => x.kind === 'officer' && !suitOdds(st, 'cao', 'caocao', x, 'con', 1).block)!;
    const pa = char(st, c.ch.kinOf)!, loy = (pa.loyalty = 60), coin = st.facs.cao.coin;
    expect(suitOdds(st, 'cao', 'caocao', c, 'wife', 1).block).toContain('已有正室');
    expect(propose(st, 'cao', 'caocao', c.key, 'con', 1, absDay(st))).toBe(true);
    expect(st.facs.cao.coin).toBeLessThan(coin);
    expect(propose(st, 'cao', 'caocao', c.key, 'con', 1, absDay(st))).toBe(false); // 一次一家
    st.facs.cao.suits![0].p = 1;
    expect(suitTick(st, 'cao', absDay(st))).toEqual([]);
    const e = suitTick(st, 'cao', absDay(st) + 60);
    expect(e[0].ok).toBe(true);
    const w = char(st, c.key)!;
    expect(w.spouse).toBe('caocao'); expect(w.rank).toBe('con'); expect(w.fac).toBe('cao');
    expect(pa.loyalty).toBeGreaterThan(loy);
    expect(view(st, pa, R(st)).parts.some((p) => p.label === '结为姻亲')).toBe(true);
  });
  it('与诸侯联姻：两家成姻亲；交战中不能提亲', () => {
    const st = fresh();
    const L = candidates(st, 'cao', 'caocao').filter((x) => x.kind === 'lord' || x.kind === 'far');
    expect(L.length).toBeGreaterThan(0);
    const war = L.find((x) => x.ch.kinFac === 'liubei'); if (war) expect(suitOdds(st, 'cao', 'caocao', war, 'con', 2).block).toContain('交战');
    const c = L.find((x) => !suitOdds(st, 'cao', 'caocao', x, 'con', 2).block)!;
    propose(st, 'cao', 'caocao', c.key, 'con', 2, 0); st.facs.cao.suits![0].p = 1; suitTick(st, 'cao', 999);
    const k = [c.ch.kinFac!, 'cao'].sort().join('|');
    expect(st.rels[k]?.kin ?? st.rels[k.split('|').reverse().join('|')]?.kin).toBe(true);
  });
  it('孩子像父母，由玩家取名；女儿成年后是大人，可以出仕、可以立储', () => {
    const st = fresh();
    const fa = R(st), mo = mainWife(st, fa.id)!;
    const names = babyNames(st, fa, true);
    expect(names).toHaveLength(3); for (const n of names) expect(n[0]).toBe('曹');
    const g = bear(st, fa, mo, names[1], true);
    expect(g.name).toBe(names[1]); expect(g.father).toBe(fa.id); expect(g.mother).toBe(mo.id); expect(g.status).toBe('unborn');
    g.born -= 19; g.wit = 15; comeOfAge(st, g);
    expect(g.status).toBe('home'); expect(g.fac).toBe('cao'); expect(single(st, g)).toBe(true);
    expect(whyServe(st, g.id)).toBeNull(); serve(st, g.id); expect(g.status).toBe('active');
    st.facs.cao.heir = g.id;
    expect(heirCandidates(st, 'cao', fa.id)[0].id).toBe(g.id);
    kill(st, fa, '病逝');
    expect(st.facs.cao.ruler).toBe(g.id);
    expect(st.facs.cao.alive).toBe(true);
    drain(homeWork(st));
    expect(candidates(st, 'cao', g.id).every((c) => !isF(c.ch))).toBe(true); // 女主择婿
  });
});

describe('交情与来往', () => {
  it('每条看法都有缘由；小事渐淡，大事不忘；旧交旧怨开局就在', () => {
    const st = fresh();
    const a = char(st, 'guanyu')!, b = char(st, 'zhangliao')!;
    expect(view(st, a, b).parts.some((p) => p.label === '以兄弟相待')).toBe(true);
    const v0 = liking(st, a, b);
    feel(st, a, b, 12, '赠马'); feel(st, a, b, 20, '救命', true);
    expect(liking(st, a, b)).toBeGreaterThan(v0 + 25);
    st.turn += 24;
    const t = a.ties!.filter((x) => x.to === b.id);
    expect(weight(st, t.find((x) => x.why === '赠马')!)).toBe(0);
    expect(weight(st, t.find((x) => x.why === '救命')!)).toBe(20);
  });
  it('杀了他的至交，他会记恨', () => {
    const st = fresh();
    const a = char(st, 'xunyu')!, b = char(st, 'guojia')!;
    bothFeel(st, a, b, 40, '同甘共苦', true);
    kill(st, b, '被杀', true, 'yuan');
    expect(liking(st, a, char(st, 'yuanshao')!)).toBeLessThan(-20);
  });
  it('明里一件、暗里一件；到日子才见分晓；一季只来往一回', () => {
    const st = fresh();
    const to = char(st, 'xiahouyuan')!, now = absDay(st);
    expect(deedsFor(st, 'cao', to)).toEqual(expect.arrayContaining(['visit', 'drink', 'hunt', 'gift', 'probe']));
    expect(startDeed(st, 'cao', 'hunt', to.id, now)).toBeNull();
    expect(deedOdds(st, 'cao', 'visit', char(st, 'xunyu')!).block).toContain('正在进行');
    expect(deedOdds(st, 'cao', 'probe', char(st, 'xunyu')!).block).toBeUndefined();
    st.facs.cao.deeds!.open!.p = 1;
    const notes: string[] = [];
    for (let i = 0; i < DEEDS.hunt.days + 1; i++) notes.push(...tickDay(st, { ask: false }).notes.filter((n) => n.k === 'home').map((n) => n.text));
    expect(notes).toHaveLength(1);
    expect(st.facs.cao.deeds).toBeUndefined();
    expect(deedOdds(st, 'cao', 'hunt', to).block).toContain('本季');
  });
  it('把柄：要挟得忠诚也结仇，遮掩得人情，人情能讨还', () => {
    const st = fresh();
    const L = st.chars.filter((c) => c.status === 'active' && c.fac === 'cao' && c.id !== 'caocao' && secretOf(c));
    expect(L.length).toBeGreaterThan(1);
    const [a, b] = L; a.grip = b.grip = { by: 'cao', k: secretOf(a)!, t: st.turn }; a.loyalty = b.loyalty = 40;
    const v = liking(st, a, R(st));
    startDeed(st, 'cao', 'force', a.id, 0); expect(a.loyalty).toBeGreaterThan(70); expect(liking(st, a, R(st))).toBeLessThan(v);
    startDeed(st, 'cao', 'hush', b.id, 0); expect(b.owes?.[0].to).toBe('caocao'); expect(deedsFor(st, 'cao', b)).toContain('claim');
    b.loyalty = 40; startDeed(st, 'cao', 'claim', b.id, 0); expect(b.loyalty).toBe(65); expect(b.owes).toBeUndefined();
    const free = st.chars.find((c) => c.status === 'free')!; owe(st, free, R(st), '旧恩'); startDeed(st, 'cao', 'claim', free.id, 0); expect(free.fac).toBe('cao');
  });
  it('每种来往对每种人都算得出成算，文字齐全', () => {
    const st = fresh();
    for (const c of st.chars.filter((x) => x.status !== 'dead' && x.status !== 'unborn')) {
      expect(temperOf(c)).toBeTruthy(); circle(st, c);
      for (const d of deedsFor(st, 'cao', c) as DeedId[]) { const o = deedOdds(st, 'cao', d, c); if (!o.block) { expect(o.p).toBeGreaterThan(0); expect(o.parts.length).toBeGreaterThan(0); } }
    }
  });
  it('家事、帐下事：能触发的都造得出来，每个选项都走得通', () => {
    const seen = new Set<string>();
    const defs = DEFS.filter((d) => /^(hm|rq)_/.test(d.id));
    for (let seed = 1; seed <= 3; seed++) {
      const st = fresh('cao', '200', seed);
      st.turn += 8; const boy = char(st, 'caopi')!; boy.born -= 8;
      for (const c of st.chars) if (c.status === 'active' && c.fac === 'cao') { c.loyalty = 45 + (c.id.length % 5) * 8; }
      const w = wivesOf(st, 'caocao'); bothFeel(st, w[0], w[1], -40, '试'); owe(st, R(st), char(st, 'xunyu')!, '旧恩'); R(st).owes![0].t = 0; st.facs.cao.feast = st.turn;
      // 部将之女、诸侯之女入门，各有一子；与她娘家开战；女儿长大；丧妻；灭了一家；旧友在别处
      const L = candidates(st, 'cao', 'caocao'), o1 = L.find((c) => c.kind === 'officer')!, l1 = L.find((c) => c.kind === 'lord' && c.ch.kinFac && st.facs[c.ch.kinFac].alive && c.ch.kinOf)!;
      wed(st, 'cao', R(st), o1, 'con'); wed(st, 'cao', R(st), l1, 'con'); rel(st, 'cao', l1.ch.kinFac!).war = true;
      bear(st, R(st), char(st, o1.key), undefined, false).born -= 9;
      const girl = char(st, 'caojie_f') ?? kidsOf(st, 'caocao').find((c) => isF(c))!; girl.born = 183; comeOfAge(st, girl);
      kill(st, char(st, 'dingshi')!, '病逝');
      { const ws = wivesOf(st, 'caocao'); bothFeel(st, ws[0], ws[1], -60, '争宠', true); }
      homeFall(st, 'yuan', 'cao'); for (const c of st.chars) if (st.flags[`fell_${c.id}`] !== undefined && c.sex === 'f') { c.spouse = undefined; }
      feel(st, char(st, 'xunyou')!, char(st, 'zhanghe')!, 45, '旧友', true); feel(st, char(st, 'zhanghe')!, char(st, 'xunyou')!, 45, '旧友', true); char(st, 'zhanghe')!.loyalty = 40;
      // 主公领兵在外，都城被围
      { const a = st.armies.find((x) => x.fac === 'cao')!, cap = st.facs.cao.capital; a.gen = 'caocao'; moveArmy(st, a, st.counties.find((c) => c.owner === 'cao' && c.id !== cap)!.id); st.counties.find((c) => c.id === cap)!.siege = { by: 'yuan', p: 0.6 }; }
      st.report = { turn: st.turn, notes: [], facs: {}, battles: [{ d: 0.5, att: { fac: 'cao' }, def: { fac: 'yuan' } }] } as never;
      for (const d of defs) for (let k = 0; k < 80; k++) {
        st.rngState = seed * 1000003 + k * 7919;
        const f = d.who(st) as string | null; if (!f || !d.when(st, f)) continue;
        const e = d.make(st, f);
        expect(e.options.length, d.id).toBeGreaterThan(1); seen.add(d.id);
        for (const o of e.options) { const x = structuredClone(st); x.pending = [{ id: 't', def: d.id, ...e } as never]; chooseEvent(x, 't', o.id); }
        break;
      }
    }
    expect(defs.map((d) => d.id).filter((x) => !seen.has(x) && !['hm_ming', 'hm_wed'].includes(x))).toEqual([]); // 这两件由添丁、成婚直接送来
    expect(myKin(fresh(), 'cao').length).toBeGreaterThan(0);
  });

  it('海外的王后开局就在家里，改嫁的跟着后夫', () => {
    const wife = (scenario: string, id: string) => { const st = newGame({ player: 'daqin', scenario, seed: 3 }); return wivesOf(st, id).map((c) => c.id); };
    expect(wife('184', 'commodus')).toEqual(['marcia']);
    expect(wife('184', 'nanwu')).toEqual(['yushi']);
    expect(wife('200', 'severus')).toEqual(['domna']);
    expect(wife('200', 'yanyou')).toEqual(['yushi']);
    expect(char(newGame({ player: 'daqin', scenario: '200', seed: 3 }), 'caracalla')!.mother).toBe('domna');
  });
});
