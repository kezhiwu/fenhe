// 图式：二十种都算得出来，颜色、分档、图上的数、指着看的明细没有写坏的；换了眼光看到的是那一家的邦交；英文里不留中文
import { readFileSync } from 'fs';
import type { GameState } from '../src/engine/core/types';
import { county, rel } from '../src/engine/core/util';
import { newGame } from '../src/engine/game/start';
import { learnNames } from '../src/i18n/learn';
import { trForce } from '../src/i18n/tr';
import { HOT } from '../src/ui/app/MapModes';
import { armyTip, placeTip } from '../src/ui/app/mapTip';
import { CODEX } from '../src/ui/kit/codex';
import { cutsOf, eyeOf, GROUPS, MODE_IDS, MODES } from '../src/ui/map/modes';
import type { MapMode } from '../src/ui/map/parts';
import { fillOf, hits, type Survey, survey, tagOf } from '../src/ui/map/survey';
import { SHEET_MAP } from '../src/ui/sheet/list';
import { unpack } from '../src/ui/state/packing';
import { beforeAll, describe, expect, it } from 'vitest';
import { season } from './help';

const HEX = /^(#[0-9A-Fa-f]{6}|rgb\(\d+,\d+,\d+\))$/, CJK = /[㐀-鿿]/, BAD = /NaN|undefined|Infinity|\[object|\d\.\d{2}|−0(?!\d)/;
/** 开局、海外、部族、走了两年的、后期接着下的，各来一局 */
const games: [string, GameState][] = [];
beforeAll(async () => {
  games.push(['200 曹操', newGame({ player: 'cao', scenario: '200', seed: 3 })], ['184 刘备', newGame({ player: 'liubei', scenario: '184', seed: 5 })]);
  for (const p of ['daqin', 'gaogouli', 'xianbei']) games.push([p, newGame({ player: p, scenario: '200', seed: 7 })]);
  let st = newGame({ player: 'yuan', scenario: '200', seed: 11 });
  for (let i = 0; i < 6; i++) st = season(st, { aiAll: true });
  games.push(['走了六季的袁绍', st]);
  for (const v of ['v8', 'v9end']) games.push([v, (await unpack(new Uint8Array(readFileSync(new URL(`./old/${v}.json.gz`, import.meta.url)))))!]);
}, 60000);
const look = (st: GameState, m: MapMode, eye = st.player) => survey(st, m, eye);

describe('图式', () => {
  it('每一种的每一处都有颜色，图例的格子对得上，数写得干净', () => {
    const off: string[] = [];
    for (const [who, st] of games) for (const m of MODE_IDS) {
      const S = look(st, m), K = S.look.keys, at = `${who} ${MODES[m].name}`;
      if (new Set(K.map((k) => k.t)).size !== K.length) off.push(`${at} 图例有两格同名`);
      for (const k of K) if ((k.c && !HEX.test(k.c)) || (k.bar && !HEX.test(k.bar)) || (!k.c && !k.bar) || BAD.test(k.t)) off.push(`${at} 图例「${k.t}」写坏了`);
      if (S.shown.some((i) => !K[i])) off.push(`${at} 图例多出一格`);
      for (const c of st.counties) {
        const s = S.spots.get(c.id)!;
        if (s.k < -1 || s.k >= K.length || (s.k === -1 && !s.fill) || !HEX.test(fillOf(S, s, null)) || (s.bar && !HEX.test(s.bar))) off.push(`${at} ${c.name} ${JSON.stringify(s)}`);
        if (s.k >= 0 && !S.shown.includes(s.k)) off.push(`${at} ${c.name} 的颜色图例里没列`);
        if (s.num !== undefined && (!s.num || BAD.test(s.num))) off.push(`${at} ${c.name} 写着「${s.num}」`);
      }
    }
    expect(off.slice(0, 8)).toEqual([]);
  });

  it('由低到高的几档：分界递增，不多于五档，没有数也不出错', () => {
    expect(cutsOf([])).toEqual([]);
    expect(cutsOf([0, 0, 5])).toHaveLength(cutsOf([5]).length);
    for (const vals of [[1, 2, 3, 4, 5, 6, 7, 8, 9, 200], Array.from({ length: 300 }, (_, i) => (i * i) % 977), [100000, 100000, 100000, 200000, 900000]]) {
      const cut = cutsOf(vals), top = Math.max(...vals);
      expect(cut.length).toBeGreaterThan(0); expect(cut.length).toBeLessThan(6);
      expect(cut).toEqual([...new Set(cut)].sort((a, b) => a - b));
      expect(cut.every((v) => v <= top)).toBe(true);
    }
    // 自家天下里，几档都用得上：人口、赋税不能全挤在一档
    for (const [who, st] of games.filter(([n]) => /^(200|184|v8|走)/.test(n))) for (const m of ['pop', 'coin', 'fort'] as MapMode[]) {
      const S = look(st, m), used = new Set(st.counties.map((c) => S.spots.get(c.id)!.k));
      expect(used.size, `${who} ${MODES[m].name}`).toBeGreaterThan(2);
    }
  });

  it('选中别家，邦交几种图改以那一家的眼光看；没通使的不改', () => {
    const st = games[0][1], me = st.player, foe = 'yuan', seat = st.facs[foe].capital;
    for (const sel of [{ kind: 'fac', id: foe }, { kind: 'county', id: seat }, { kind: 'jun', id: county(st, seat).jun }, { kind: 'army', id: st.armies.find((a) => a.fac === foe)!.id }] as const) expect(eyeOf(st, sel)).toBe(foe);
    expect(eyeOf(st, null)).toBe(me);
    expect(eyeOf(st, { kind: 'fac', id: 'daqin' })).toBe(me);
    const S = look(st, 'love', foe), v = Math.round(rel(st, foe, 'liubiao').opinion);
    expect(S.look.title).toContain(st.facs[foe].name);
    expect(S.spots.get(seat)!.k).toBe(-1); // 自家的地方不分好恶
    if (Math.abs(v) >= 5) expect(tagOf(st, S, 'liubiao')).toBe(`${v > 0 ? '+' : '−'}${Math.abs(v)}`);
    // 开战的两家，互相看都是交战
    const war = Object.keys(st.facs).filter((f) => f !== me && st.facs[f].alive && rel(st, me, f).war);
    for (const f of war) for (const [a, b] of [[me, f], [f, me]]) { const X = look(st, 'diplo', a), s = X.spots.get(st.facs[b].capital!)!; expect(X.look.keys[s.k].t).toBe('交战'); }
  });

  it('只看图例的一格：别的都褪成纸色', () => {
    const st = games[0][1], S: Survey = look(st, 'order'), k = S.spots.get(st.facs.cao.capital!)!.k;
    for (const c of st.counties) { const s = S.spots.get(c.id)!; expect(fillOf(S, s, k) === S.look.keys[k].c, c.name).toBe(hits(S, k, s)); }
  });

  it('分组、快捷键、说明、从各页跳过去的都对得上', () => {
    const ids = GROUPS.map(([g]) => g);
    for (const m of MODE_IDS) { expect(ids).toContain(MODES[m].g); expect(MODES[m].say).toMatch(/^[^你您我咱！？…]{6,50}。$/); }
    expect(new Set(MODE_IDS.map((m) => MODES[m].name)).size).toBe(MODE_IDS.length);
    const hot = MODE_IDS.flatMap((m) => MODES[m].hot ?? []);
    expect(HOT.size).toBe(hot.length); // 没有两种共用一个键
    expect(hot.every((k) => /^[A-MO-Z]$/.test(k))).toBe(true); // N 是推进至下一事件
    for (const m of Object.values(SHEET_MAP)) expect(MODE_IDS).toContain(m);
    for (const [, name] of GROUPS) expect(CODEX.modes.b).toContain(name);
  });
});

describe('指着地图看明细', () => {
  it('每种图式、每一处都说得出话，没有空的、写坏的', () => {
    const off: string[] = [];
    for (const [who, st] of games) for (const m of MODE_IDS) for (const c of st.counties) {
      const t = placeTip(st, m, st.player, c.id), at = `${who} ${MODES[m].name} ${c.name}`;
      if (!t?.h || !(t.rows?.length || t.b || t.why?.length || t.ok?.length)) { off.push(`${at} 没有话`); continue; }
      const words = [t.h, t.s ?? '', t.b ?? '', ...(t.rows ?? []).flat(), ...(t.why ?? []), ...(t.ok ?? [])].map(String);
      if (words.some((w) => BAD.test(w)) || (t.rows ?? []).some(([a, b]) => !a || !b)) off.push(`${at} ${JSON.stringify(t)}`);
    }
    expect(off.slice(0, 6)).toEqual([]);
  });
  it('一面旗：几支合在一处的分列，独自一支的说兵种和军令', () => {
    for (const [who, st] of games) for (const a of st.armies) { const t = armyTip(st, a.id)!, words = JSON.stringify(t); expect(BAD.test(words), `${who} ${words}`).toBe(false); expect(t.rows!.length).toBeGreaterThan(1); }
    expect(armyTip(games[0][1], '没有这支')).toBeNull();
  });
  it('英文界面：图例、标题、图上的数、明细都译得出来', () => {
    learnNames();
    const left = new Set<string>(), say = (s: string | undefined) => { const t = s?.replace(/\d+万(\d千)?|\d千/g, '1,000'); if (t && CJK.test(trForce(t))) left.add(t); }; // 英文界面的人数本来就写成 1,000
    for (const [, st] of games) for (const m of MODE_IDS) {
      const S = look(st, m);
      say(MODES[m].name); say(MODES[m].say); say(S.look.title); for (const k of S.look.keys) say(k.t);
      for (const s of S.spots.values()) say(s.num);
      for (const c of st.counties) { say(S.look.zone?.(c.zhou)); const t = placeTip(st, m, st.player, c.id)!; say(t.h); say(t.s); say(t.b); for (const r of t.rows ?? []) { say(r[0]); say(r[1]); } for (const w of [...(t.why ?? []), ...(t.ok ?? [])]) say(w); }
    }
    for (const [, st] of games) for (const a of st.armies) { const t = armyTip(st, a.id)!; say(t.h); say(t.s); for (const r of t.rows ?? []) { say(r[0]); say(r[1]); } }
    expect([...left].slice(0, 20)).toEqual([]);
  });
});
