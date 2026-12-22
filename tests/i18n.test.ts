// 英文界面：译文表覆盖全部源码字面量，常见拼接句能整句译出
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'fs';
import { trForce } from '../src/i18n/tr';

const CJK = /[㐀-鿿]/;
const strings: { id: string; zh: string; args?: string[] }[] = JSON.parse(readFileSync(new URL('../i18n/strings.json', import.meta.url), 'utf8'));

describe('i18n 英文', () => {
  it('源码里每一条不带插值的中文都有译文', () => {
    // 译文表里标 @skip 的是不上界面的字（数字表、程序画像的外貌词、随机人名用字）
    const dir = new URL('../i18n/en/', import.meta.url);
    const skip = new Set<string>();
    for (const f of readdirSync(dir)) for (const ln of readFileSync(new URL(f, dir), 'utf8').split('\n')) { const m = ln.match(/^([0-9a-f]{8})\t@skip/); if (m) skip.add(m[1]); }
    const bad = strings.filter((s) => !skip.has(s.id) && !/\{\d+\}/.test(s.zh) && CJK.test(trForce(s.zh)));
    expect(bad.map((s) => s.zh).slice(0, 10)).toEqual([]);
  });
  it('年号、季节、势力名', () => {
    expect(trForce('建安五年')).toBe("Jian'an 5");
    expect(trForce('建安六年秋')).toBe("Jian'an 6, Autumn");
    expect(trForce('曹操军')).toBe("Cao Cao's Host");
  });
  it('拼起来的界面文字', () => {
    for (const s of ['袁绍军（存粮 5,618,000） · Odds 7 in 10', '张绣（董卓军，忠诚 40）', '郡治 · 司隶 · 治洛阳 · 治所', '3程 · 马腾军，彼得 32,000', '大义 30（无天子诏命，多要 10）（现 12）', '袁绍军攻下高唐（原属曹操军）'])
      expect(trForce(s)).not.toMatch(CJK);
  });
  it('几条原文连成一段也能整段译出', () => {
    const r = trForce('朝廷下诏：凡因军功当上地方官的，一律裁汰。督邮来到你的任所，称病不见，意在索贿。张飞大怒，把督邮绑在县前马桩上，折柳条鞭打。（《三国志》记作刘备亲自鞭杖二百，《演义》改成张飞。）');
    expect(r).not.toMatch(CJK);
    expect(r).toMatch(/Zhang Fei/);
  });
  it('人名加动作', () => {
    expect(trForce('曹操病逝')).toBe('Cao Cao dies of illness');
  });
});
