// 新手教程：十三课都布置得出来、没有坏数据；讲稿里点到的词条、城池、人物、势力都确有其物；教学局里别家不动、不生事
import { faults } from './invariants';
import type { GameState } from '../src/engine/core/types';
import { absDay } from '../src/engine/core/util';
import { tickDay } from '../src/engine/game/clock';
import { LESSON_IDS, teachGame } from '../src/engine/game/teach';
import { CODEX } from '../src/ui/kit/codex';
import { groupOf, SheetId } from '../src/ui/sheet/list';
import type { Op, Step } from '../src/ui/teach/kit';
import { LESSONS } from '../src/ui/teach/lessons';
import { describe, expect, it } from 'vitest';

const made = new Map<string, GameState>();
const lesson = (id: (typeof LESSON_IDS)[number]) => { if (!made.has(id)) made.set(id, teachGame(id)); return structuredClone(made.get(id)!); };
const ops = (o: Op | undefined) => (o === undefined ? [] : typeof o === 'string' ? [o] : o);
const words = (s: Step) => [s.b, ...ops(s.op), ...(s.skip ? [s.skip] : [])];
const all = LESSONS.flatMap((l) => l.steps.map((s, i) => ({ l, s, i, at: `${l.id}#${i} ${s.t}` })));

describe('新手教程', () => {
  it('课目与布置一一对应，先基础后进阶', () => {
    expect(LESSONS.map((l) => l.id)).toEqual([...LESSON_IDS]);
    const basic = LESSONS.map((l) => !!l.basic);
    expect(basic.indexOf(false)).toBe(basic.lastIndexOf(true) + 1);
    for (const l of LESSONS) { expect(l.steps.length, l.name).toBeGreaterThanOrEqual(8); expect(l.sub.length, l.name).toBeGreaterThan(1); expect(l.min, l.name).toBeGreaterThan(0); }
  });

  it('讲稿是客观陈述：不对玩家说话，不用感叹、省略号、破折号', () => {
    const bad: string[] = [];
    for (const { s, at } of all) for (const w of [s.t, ...words(s)]) if (/[你您我咱！？…]|——/.test(w)) bad.push(`${at}：${w}`);
    for (const { s, at } of all) for (const w of words(s)) if (!w.endsWith('。')) bad.push(`${at} 没有句号：${w}`);
    expect(bad).toEqual([]);
  });

  it('要动手的步骤都指明了位置和怎样算办成；带虚线的词都查得到', () => {
    const bad: string[] = [];
    for (const { s, at } of all) {
      if (s.op && !s.done) bad.push(`${at} 没写怎样算办成`);
      if (s.op && !s.at && !s.way && !s.run && !['drag', 'zoom'].includes(s.g ?? '')) bad.push(`${at} 没写点哪里`);
      if (!s.op && s.done) bad.push(`${at} 只看不做，却写了怎样算办成`);
      for (const m of s.b.matchAll(/\[\[([^\]|]+)/g)) if (!CODEX[m[1]]) bad.push(`${at} 没有词条 ${m[1]}`);
      if (s.in?.startsWith('sheet:') && !groupOf(s.in.slice(6) as SheetId)) bad.push(`${at} 没有这一页 ${s.in}`);
    }
    expect(bad).toEqual([]);
  });

  it('典籍里的每个词条都在课里点到过（新加词条时，教程也要跟上）', () => {
    const told = new Set(all.flatMap(({ s }) => [...s.b.matchAll(/\[\[([^\]|]+)/g)].map((m) => m[1])));
    const shown = ['upkeep']; // 第三课让人在「钱」的提示框里亲手点开
    expect(Object.keys(CODEX).filter((k) => !told.has(k) && !shown.includes(k))).toEqual([]);
  });

  for (const l of LESSONS) it(`第${LESSONS.indexOf(l) + 1}课「${l.name}」：起点没有坏数据，点到的人和地方都在`, () => {
    const st = lesson(l.id);
    expect(st.tutorial?.id).toBe(l.id);
    expect(faults(st)).toEqual([]);
    const towns = new Set(st.counties.map((c) => c.id)), people = new Set(st.chars.map((c) => c.id)), bad: string[] = [];
    for (const [i, s] of l.steps.entries()) {
      const at = Array.isArray(s.at) ? s.at.join(' ') : typeof s.at === 'string' ? s.at : '', [kind, id] = (s.in ?? '').split(':');
      for (const t of [...[...at.matchAll(/data-town="([^"]+)"/g)].map((m) => m[1]), ...(s.look ? [s.look] : []), ...(kind === 'city' || kind === 'jun' ? [id] : [])]) if (!towns.has(t)) bad.push(`${i} ${s.t}：没有城池 ${t}`);
      for (const g of [...[...at.matchAll(/data-(?:gen~?|lead)="([^"]+)"/g)].map((m) => m[1]), ...(kind === 'army' || kind === 'who' ? [id] : [])]) if (!people.has(g)) bad.push(`${i} ${s.t}：没有人物 ${g}`);
      for (const f of [...[...at.matchAll(/data-fac="([^"]+)"/g)].map((m) => m[1]), ...(kind === 'fac' ? [id] : [])]) if (!st.facs[f]?.alive) bad.push(`${i} ${s.t}：没有势力 ${f}`);
    }
    expect(bad).toEqual([]);
  });

  it('同一课每次布置都一样', () => { expect(JSON.stringify(teachGame('late'))).toBe(JSON.stringify(lesson('late'))); });

  // 一课最多用到两季：走一百二十天，别家不来打、不换主、不生事，账目不出错
  for (const id of ['city', 'foe', 'event', 'late'] as const) it(`「${id}」走一百二十天：四邻不动，除了课里备好的事件，别无他事`, () => {
    const st = lesson(id), own = st.counties.map((c) => c.owner), d0 = absDay(st), seen = new Set<string>();
    for (let i = 0; i < 120; i++) { tickDay(st); for (const e of st.pending) seen.add(e.def); if (st.over) break; }
    expect(absDay(st) - d0).toBe(120);
    expect(st.counties.map((c) => c.owner)).toEqual(own);
    expect([...seen]).toEqual(id === 'event' ? ['scholar'] : []);
    expect(st.over).toBeFalsy();
    expect(faults(st)).toEqual([]);
  });
});
