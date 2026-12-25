// 英文界面：译文表覆盖全部源码字面量，常见拼接句能整句译出
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'fs';
import { knowNames, trForce } from '../src/i18n/tr';
import { NATIONS } from '../src/data/abroad/nations';
import { TRIBE_CHARS } from '../src/data/tribes';
import { openBio } from '../src/engine/abroad/tales';

const CJK = /[㐀-鿿]/;
const strings: { id: string; zh: string; args?: string[] }[] = JSON.parse(readFileSync(new URL('../i18n/strings.json', import.meta.url), 'utf8'));

describe('i18n 英文', () => {
  it('源码里每一条不带插值的中文都有译文', () => {
    // 译文表里标 @skip 的是不上界面的字（数字表、程序画像的外貌词、随机人名用字）
    const dir = new URL('../i18n/en/', import.meta.url);
    const skip = new Set<string>();
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.txt'))) for (const ln of readFileSync(new URL(f, dir), 'utf8').split('\n')) { const m = ln.match(/^([0-9a-f]{8})\t@skip/); if (m) skip.add(m[1]); }
    const bad = strings.filter((s) => !skip.has(s.id) && !/\{\d+\}/.test(s.zh) && CJK.test(trForce(s.zh.replace(/\{[王都]\}/g, '曹操'))));
    expect(bad.map((s) => s.zh).slice(0, 10)).toEqual([]);
  });
  it('年号、季节、势力名', () => {
    expect(trForce('建安五年')).toBe("Jian'an 5");
    expect(trForce('建安六年秋')).toBe("Jian'an 6, Autumn");
    expect(trForce('曹操军')).toBe("Cao Cao's Host");
  });
  it('拼起来的界面文字', () => {
    for (const s of ['袁绍军（存粮 5,618,000） · Odds 7 in 10', '张绣（董卓军，忠诚 40）', '郡治 · 司隶 · 治洛阳 · 治所', '3程 · 马腾军，彼得 32,000', '大义 30（无天子诏命，另需 10）（现 12）', '袁绍军攻下高唐（原属曹操军）'])
      expect(trForce(s)).not.toMatch(CJK);
  });
  it('几条原文连成一段也能整段译出', () => {
    const r = trForce('朝廷下诏，凡因军功授官的地方长吏一律裁汰。督邮抵达本县，称病不见，意在索贿。张飞大怒，将督邮缚于县前马桩，折柳条鞭打。（据《三国志》，鞭杖督邮者为刘备本人；《三国演义》改作张飞。）');
    expect(r).not.toMatch(CJK);
    expect(r).toMatch(/Zhang Fei/);
  });
  it('海外各国开场白里的国主都有英文，且不是硬凑的', () => {
    knowNames(TRIBE_CHARS.map((c) => c[1]), NATIONS.map((n) => n.name));
    const bad: string[] = [];
    for (const n of NATIONS) for (const id of new Set(Object.values(n.start?.ruler ?? {}))) {
      const c = TRIBE_CHARS.find((x) => x[0] === id)!, bio = openBio(n.id, id, c.find((x, i) => i > 8 && typeof x === 'string' && x.length > 1 && CJK.test(x)) as string);
      const en = trForce(bio ? `${c[1]}，${bio}` : c[1]);
      if (CJK.test(en) || /King's|Sun$/.test(en)) bad.push(`${n.id} ${c[1]}，${bio} → ${en}`);
    }
    expect(bad).toEqual([]);
  });
  it('人名加动作、地名加营建、名字清单', () => {
    knowNames([], [], ['河南尹', '邺城']);
    expect(trForce('曹操病逝')).toBe('Cao Cao dies of illness');
    expect(trForce('本月河南尹矿冶落成')).toBe('Built this month: Henan mines and forges');
    expect(() => trForce('河南尹矿冶\n又一行没有译文的字')).not.toThrow();
    expect(trForce('河南尹矿冶二级')).toBe('Henan mines and forges (level 2)');
    expect(trForce('✗ 230 年之后方可提出')).toMatch(/^✗ /);
    expect(trForce('女王国、伊都国、投马国')).toBe("the Queen's Country, Ito, Toma");
  });
});
