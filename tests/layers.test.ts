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
  for (const f of ['ui/App.tsx', 'ui/Game.tsx']) expect(readFileSync(join(ROOT, f), 'utf8'), f).toContain('<LangCtl />');
});
