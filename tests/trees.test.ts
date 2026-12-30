// 任务树：写着的都认得、位置不打架、每条走法都通到结局、奖励不过分、文字合规矩。
import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { outOfPlace } from './artplace';
import { follow } from './walk';
import { TREE_FAR } from '../src/data/people_tree';
import { TREE_SRC } from '../src/data/trees';
import { TRIBE } from '../src/data/tribes';
import { MOD_INFO, type ModKey } from '../src/engine/world/mods';
import { treeOf } from '../src/engine/tree';
import type { Item } from '../src/engine/tree/model';
import { postsIn } from '../src/engine/tree/parse';
import { DEFS } from '../src/engine/tales/events';
import { ART_IDS } from '../src/ui/art/artlist';
import { UNIT_IDS } from '../src/ui/art/unitlist';

/** 客观陈述，不用第二人称、口语、设问和感叹。史书原文放在“”里，不查 */
const TALK = /[你您咱俩谁啥吧呢吗嘛啊呀哦！？]|这一局|本局|就是|一下|没有人|什么|怎么|哪里|哪边|罢了|好看|其实|特别|做成|拿主意|好了|起来|一样|从此|往后|从前|当成|不用|想要|都是|有的|好几|老百姓|打仗|打赢|当兵|当官|的时候|一口气|——|……/;
/** 题目用的毛笔字体没有这几个字 */
const NOBRUSH = /[·亶廆彧惇毌淯濊玚玠罽郃酺闿]/;
const plain = (s: string) => s.replace(/“[^”]*”/g, '');
const FILE: Record<string, string> = { e: 'events/', c: 'cities/', r: 'regions/', i: 'ui/' };
const art = new Set<string>(ART_IDS), unit = new Set<string>(UNIT_IDS);
const hasArt = (img: string) => { const [t, id] = img.split(':'); return t === 'x' || (t === 'p' ? art.has(id) : t === 'u' ? unit.has(id) : existsSync(`public/${FILE[t]}${id}.webp`)); };
/** 一样加成叠到这么多就过头了 */
const TOP = (k: ModKey) => { const d = MOD_INFO[k] as { pct: boolean; pp?: boolean }; return d.pct ? 0.72 : d.pp ? 0.6 : k === 'legit' || k === 'prestige' ? 6 : k === 'loot' ? 100 : 40; };

for (const id of Object.keys(TREE_SRC)) describe(`${id} 的任务树`, () => {
  const T = treeOf(id), all = (n: (typeof T.nodes)[number]): Item[] => [...n.gains, ...n.costs, ...n.onset, ...n.opts.flatMap((o) => o.items)];
  it('每一句都认得', () => {
    const bad: string[] = [];
    for (const n of T.nodes) {
      for (const x of all(n)) if (x.bad) bad.push(`${n.id} ${x.bad}「${x.text}」`);
      for (const c of [...n.conds, ...(n.skip ? [n.skip] : []), ...n.opts.flatMap((o) => (o.need ? [o.need] : []))]) if (c.bad) bad.push(`${n.id} ${c.bad}「${c.text}」`);
    }
    for (const d of T.deeds) for (const x of [...d.costs, ...d.gains]) if (x.bad) bad.push(`行动 ${d.name} ${x.bad}`);
    expect(bad).toEqual([]);
  });
  it('位置、前置、互斥、记号都对得上', () => {
    const bad: string[] = [], pos: Record<string, string> = {};
    for (const n of T.nodes) {
      const k = `${n.x},${n.y}`;
      if (pos[k]) bad.push(`${n.id} 与 ${pos[k]} 同在 ${k}`);
      pos[k] = n.id;
      if (n.x >= T.cols) bad.push(`${n.id} 出格`);
      for (const r of n.req.flat()) if (!T.by[r]) bad.push(`${n.id} 没有前置 ${r}`); else if (T.by[r].y >= n.y) bad.push(`${n.id} 的前置 ${r} 不在上面`);
      for (const r of n.excl) if (!T.by[r]?.excl.includes(n.id) || T.by[r].y !== n.y) bad.push(`${n.id}^${r}`);
      for (const f of n.flags) if (!T.from[f]) bad.push(`${n.id} 的记号「${f}」没有来处`);
      for (const e of [...n.conds, ...n.opts.flatMap((o) => (o.need ? [o.need] : []))].flatMap((c) => (c.expr ? c.expr.split(/[/&]/) : []))) {
        const t = e.replace(/^[!@]/, '');
        if (/[<>]/.test(t) ? !T.meters.some((m) => m.id === t.replace(/[<>=\d]+/, '')) : /^[a-z]\d+$/.test(t) ? !T.by[t] : !T.from[t]) bad.push(`${n.id} 条件式里的 ${e}`);
      }
      if (n.kind === '功' && !n.conds.length) bad.push(`${n.id} 没有条件`);
      if (n.crisis && (!n.conds.length || !n.term)) bad.push(`${n.id} 危机没写条件`);
      if (n.kind === '事' && n.opts.length < 2) bad.push(`${n.id} 事件没有选项`);
      if (n.kind !== '志' && !all(n).some((x) => x.type)) bad.push(`${n.id} 没有宣称、解锁、人物或修正`);
      n.opts.forEach((o, i) => { if (!o.items.some((x) => x.type)) bad.push(`${n.id} 选项 ${i + 1} 没有宣称、解锁、人物或修正`); });
    }
    for (const x of T.notes) if (x.node ? !T.by[x.node] : !T.from[x.flag]) bad.push(`收场 ${x.flag}`);
    for (const [y, L] of Object.entries(T.starts)) for (const [k, o] of Object.entries(L)) if (!T.by[k] || (T.by[k].opts.length ? !T.by[k].opts[o] : o !== -1 && !(o === -2 && T.by[k].crisis))) bad.push(`开局 ${y} ${k}`);
    for (const e of T.takes) if (!DEFS.some((d) => d.id === e)) bad.push(`旧事件 ${e}`);
    for (const [k, to] of Object.entries(T.olds)) if (!/^[a-z]+_\w+$/.test(k) || !T.by[to.split('.')[0]]) bad.push(`旧档 ${k}=${to}`);
    // 要解锁的行动、官职，树里得写着；锁着的，得有人来解锁
    const opens = new Set(T.nodes.flatMap(all).map((x) => x.opens).filter(Boolean));
    for (const o of opens) if (!T.deeds.some((d) => d.name === o) && !T.posts.some((d) => d.name === o)) bad.push(`没有行动或官职「${o}」`);
    for (const d of [...T.deeds.filter((x) => x.locked), ...T.posts]) if (!opens.has(String(d.name))) bad.push(`「${d.name}」无从解锁`);
    const perm: Record<string, string> = {};
    for (const n of T.nodes) for (const x of all(n)) if (x.type === '永久') { if (perm[x.name!] && perm[x.name!] !== n.id) bad.push(`永久修正重名「${x.name}」`); perm[x.name!] = n.id; }
    expect(bad).toEqual([]);
  });
  it('图齐全，文字合规矩', () => {
    const bad: string[] = [];
    const say = (at: string, t: string) => { const w = plain(t).match(TALK); if (w) bad.push(`${at} 用词「${w[0]}」：${t}`); };
    for (const n of T.nodes) {
      if (!n.img || !hasArt(n.img)) bad.push(`${n.id} 图 ${n.img}`);
      else if (outOfPlace(id, TRIBE[id]?.cult, n.img)) bad.push(`${n.id} ${n.name} 的图 ${n.img} 不是当地的`);
      if ([...n.name].length > 7) bad.push(`${n.id} 名字太长 ${n.name}`);
      if (NOBRUSH.test(n.name)) bad.push(`${n.id} 名字里有毛笔字体没有的字 ${n.name}`);
      const len = [...n.desc].length;
      if (len < 22 || len > 104) bad.push(`${n.id} 说明 ${len} 字`);
      if (!n.src) bad.push(`${n.id} 没写出处`);
      for (const t of [n.name, n.desc, ...n.conds.map((c) => c.text), ...all(n).map((x) => (x.name ?? '') + x.text), ...n.opts.map((o) => o.text + (o.need?.text ?? ''))]) say(n.id, t);
    }
    for (const t of [T.title, T.about, T.keep?.text ?? '', ...T.meters.map((m) => m.text), ...T.vols.map((v) => v.line), ...T.notes.map((x) => x.text), ...T.deeds.map((d) => d.text), ...T.posts.map((d) => d.note)]) say('题头', t);
    expect(bad).toEqual([]);
  });
  for (const r of T.routes) it(`${r.name}走得通，永久修正不过分`, () => {
    const w = follow(T, r), sum: Partial<Record<ModKey, number>> = {}, bad: string[] = [];
    expect(Object.keys(r.picks).filter((k) => !(k in w.done)), '走法里用不上的').toEqual([]);
    expect(w.done, '到不了结局').toHaveProperty(r.end);
    expect(T.nodes.filter((n) => n.final).some((n) => n.id in w.done) || !T.nodes.some((n) => n.final), '到不了最终结局').toBe(true);
    for (const { node, it } of w.items) if (it.type === '永久' && !node.final) for (const [k, v] of Object.entries(it.mods!)) sum[k as ModKey] = (sum[k as ModKey] ?? 0) + v!;
    for (const [k, v] of Object.entries(sum)) if (Math.abs(v!) > TOP(k as ModKey) && k !== 'turmoil') bad.push(`${MOD_INFO[k as ModKey].n} ${Math.round(v! * 100) / 100}`);
    expect(bad).toEqual([]);
  });
});
describe('任务树里添的人', () => {
  it('塞外与海外的，去向都是一国（画像按那一国的装束认）', () => {
    expect(TREE_FAR.filter((r) => !TRIBE[r[10] ?? '']).map((r) => r[1])).toEqual([]);
  });
});

it('读档时只认开头几行的官职，和整本读出来的一样', () => { for (const id of Object.keys(TREE_SRC)) expect(postsIn(TREE_SRC[id]), id).toEqual(treeOf(id).posts); });
