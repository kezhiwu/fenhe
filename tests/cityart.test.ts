// 城市图：处处有图，张张用得上，洛阳、邺、许、秣陵、下邳随局面换图
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { county, turnOf } from '../src/engine/core/util';
import { newGame } from '../src/engine/game/start';
import { cityArt, cityUrl, PLACE, sceneOf } from '../src/ui/art/cityart';
import { CITY_IDS } from '../src/ui/art/citylist';

const at = (scenario: string, player: string) => newGame({ player, scenario, seed: 7 });

describe('城市图', () => {
  it('319 处都有图，文件都在', () => {
    const st = at('200', 'cao');
    for (const c of st.counties) expect(existsSync('public/' + cityUrl(cityArt(st, c))), c.name).toBe(true);
    for (const id of CITY_IDS) expect(existsSync('public/' + cityUrl(id)), id).toBe(true);
  });

  it('每张图至少有一处用到', () => {
    const used = new Set<string>(Object.values(PLACE));
    for (const [s, p] of [['184', 'cao'], ['200', 'cao']]) {
      const st = at(s, p);
      for (const y of [st.turn, turnOf(225, 0)]) { st.turn = y; for (const c of st.counties) used.add(cityArt(st, c)); }
    }
    expect(CITY_IDS.filter((x) => !used.has(x))).toEqual([]);
  });

  it('洛阳：没烧是盛时，烧过是残垣，定都或 221 年后重修', () => {
    const a = at('184', 'cao'), luo = county(a, 'henan');
    expect(cityArt(a, luo)).toBe('luoyang');
    a.turn = turnOf(195, 0);
    expect(cityArt(a, luo)).toBe('luoyang');
    a.flags.luoyang = 'burnt';
    a.facs[luo.owner].capital = 'jingzhao';
    expect(cityArt(a, luo)).toBe('luoyang_ruin');
    a.turn = turnOf(221, 0);
    expect(cityArt(a, luo)).toBe('luoyang');
    const b = at('200', 'cao');
    expect(cityArt(b, county(b, 'henan'))).toBe('luoyang_ruin');
    b.facs[county(b, 'henan').owner].capital = 'henan';
    expect(cityArt(b, county(b, 'henan'))).toBe('luoyang');
  });

  it('邺城有台才有三台，下邳被围才见大水', () => {
    const st = at('200', 'cao'), ye = county(st, 'weijun'), xp = county(st, 'xiapi');
    expect(cityArt(st, ye)).toBe('ye_early');
    ye.wonders = { tongquetai: 1 };
    expect(cityArt(st, ye)).toBe('ye');
    expect(cityArt(st, xp)).toBe('g_north');
    xp.siege = { by: 'cao', p: 0.4 };
    expect(cityArt(st, xp)).toBe('xiapi');
  });

  it('事件标题都真有其事', () => {
    const src = readdirSync('src/engine', { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts')).map((f) => readFileSync('src/engine/' + f, 'utf8')).join('\n');
    expect(Object.keys(PLACE).filter((t) => !src.includes(`'${t}'`))).toEqual([]);
  });

  it('没有人物的事件配此地或自家都城的景', () => {
    const st = at('200', 'cao');
    expect(sceneOf(st, { title: '大疫', portrait: '疫' }).pic).toBe('g_xian');
    expect(sceneOf(st, { title: '边城告警', data: { c: 'wuwei' } }).pic).toBe('guzang');
    expect(sceneOf(st, { title: '求贤令', portrait: '求贤' }).pic).toBe(cityArt(st, county(st, st.facs.cao.capital)));
  });
});
