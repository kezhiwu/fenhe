// 守住架构：规则不碰界面；同一层的模块不许互相绕成一圈；写了的模块都要有人用
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { expect, it } from 'vitest';

const ROOT = resolve(__dirname, '../src');
const files: string[] = [];
(function walk(d: string) {
  for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (/\.tsx?$/.test(f)) files.push(p); }
})(ROOT);
const known = new Set(files);
const G = new Map(files.map((f) => {
  const out: string[] = [];
  for (const m of readFileSync(f, 'utf8').matchAll(/^(?:import|export)\s+(?!type\b)[^;]*?from '(\.[^']+)'/gm)) {
    const b = resolve(dirname(f), m[1]), t = [b + '.ts', b + '.tsx', join(b, 'index.ts')].find((x) => known.has(x));
    if (t) out.push(t);
  }
  return [f, out] as const;
}));
const name = (f: string) => relative(ROOT, f), layer = (f: string) => name(f).split('/')[0];

/** 文件夹的上下次序：只许引用自己这一格和更下面的（前面的）。新开文件夹要先在这里排上 */
const ORDER: Record<string, string[]> = {
  engine: ['core', 'world', 'econ', 'people', 'realm', 'war', 'tree', 'tales', 'ai', 'game'],
  ui: ['art', 'kit', 'sound', 'state', 'map', 'scene', 'panel', 'sheet', 'tree', 'window', 'teach', 'app'],
};
it('文件夹分上下层，下层不引用上层', () => {
  const bad: string[] = [];
  for (const f of files) {
    const [top, dir] = name(f).split('/'), L = ORDER[top];
    if (!L) continue;
    if (!L.includes(dir)) { bad.push(`${name(f)}：不在任何一层里`); continue; }
    for (const t of G.get(f)!) { const [t0, d] = name(t).split('/'); if (t0 === top && L.indexOf(d) > L.indexOf(dir)) bad.push(`${name(f)} → ${name(t)}`); }
  }
  expect(bad).toEqual([]);
});

it('规则层和史料层不引用界面', () => {
  const bad = files.filter((f) => ['engine', 'data'].includes(layer(f))).flatMap((f) => G.get(f)!.filter((t) => layer(t) === 'ui').map((t) => `${name(f)} → ${name(t)}`));
  expect(bad).toEqual([]);
});

it('模块之间没有循环引用', () => {
  const seen = new Map<string, 1 | 2>(), rings: string[] = [];
  const go = (f: string, path: string[]) => {
    if (seen.get(f) === 2) return;
    if (seen.get(f) === 1) { rings.push([...path.slice(path.indexOf(f)), f].map(name).join(' → ')); return; }
    seen.set(f, 1);
    for (const t of G.get(f)!) go(t, [...path, f]);
    seen.set(f, 2);
  };
  for (const f of files) go(f, []);
  expect(rings).toEqual([]);
});

it('每个模块都有人用（语言切换曾经写着却没放进设置）', () => {
  const src = new Map(files.map((f) => [f, readFileSync(f, 'utf8')]));
  const seen = new Set<string>(), todo = [join(ROOT, 'main.tsx')];
  while (todo.length) {
    const f = todo.pop()!;
    if (seen.has(f)) continue;
    seen.add(f);
    for (const m of src.get(f)!.matchAll(/(?:from |import\(|import )'(\.[^']+)'/g)) {
      const b = resolve(dirname(f), m[1]), t = [b + '.ts', b + '.tsx', join(b, 'index.ts'), b].find((x) => known.has(x));
      if (t) todo.push(t);
    }
  }
  expect(files.filter((f) => !seen.has(f)).map(name)).toEqual([]);
});

it('开始界面的设置和局内菜单都能换语言', () => {
  for (const f of ['ui/app/App.tsx', 'ui/app/Pause.tsx']) expect(readFileSync(join(ROOT, f), 'utf8'), f).toContain('<LangCtl />');
});

it('界面上写的版本号和 package.json 是同一个', () => {
  const a = /VERSION = 'v(.+?)'/.exec(readFileSync(join(ROOT, 'version.ts'), 'utf8'))![1], b = JSON.parse(readFileSync(join(ROOT, '../package.json'), 'utf8')).version as string;
  expect(b.startsWith(a + '.')).toBe(true);
});
