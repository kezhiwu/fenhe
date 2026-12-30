// 事件场面图和无名之辈的立绘：张张用得上，登记的事件都真有，人脸分得稳、随年纪变
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { TRIBE } from '../src/data/tribes';
import type { Character, GameState } from '../src/engine/core/types';
import { turnOf } from '../src/engine/core/util';
import { genFace, keepFaces } from '../src/engine/people/genface';
import { DEFS } from '../src/engine/tales/events';
import { newGame } from '../src/engine/game/start';
import { BUST_SHEET, HEAD_ATLAS } from '../src/ui/art/art';
import { ART_IDS } from '../src/ui/art/artlist';
import { artId } from '../src/ui/art/portrait';
import { SCENE_IDS } from '../src/ui/art/scenelist';
import { eventScene, SCENE_OF, sceneUrl } from '../src/ui/art/scenes';

const read = (d: string) => readdirSync(d, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts')).map((f) => readFileSync(`${d}/${f}`, 'utf8')).join('\n');
const engine = read('src/engine');
const tales = new Set([...read('src/data/abroad/tales').matchAll(/^[a-z0-9,]+:\w+.* \| (.+)$/gm)].map((m) => m[1]));
const state = (): GameState => newGame({ player: 'cao', scenario: '200', seed: 7 });
const person = (st: GameState, id: string, o: Partial<Character>): Character => {
  const c: Character = { ...st.chars.find((x) => x.name === '曹仁')!, id, name: id, father: undefined, note: undefined, art: undefined, war: 8, wit: 12, born: 175, ...o };
  st.chars.push(c);
  return c;
};

describe('事件场面图', () => {
  it('图都在，张张用得上', () => {
    const used = new Set([...Object.values(SCENE_OF).map((s) => s.id), 'succession', 'wedding', 'w_qingguo_q', 'w_qingguo_x']);
    for (const id of SCENE_IDS) { expect(existsSync('public/' + sceneUrl(id)), id).toBe(true); expect(used.has(id), id).toBe(true); }
    expect(SCENE_IDS.length).toBe(201);
  });

  it('登记的标题，引擎里都真有这件事', () => {
    expect(Object.keys(SCENE_OF).filter((t) => !engine.includes(`'${t}'`) && !tales.has(t))).toEqual([]);
  });

  it('带势力名、人名的标题也认得出；没有图的照旧', () => {
    expect(eventScene({ title: '刘表军遣使求亲' })).toMatchObject({ id: 'hun_yiqin', bust: true });
    expect(eventScene({ title: '亲迎' })?.id).toBe('wedding');
    expect(eventScene({ title: '袁绍军遣使请和' })?.id).toBe('envoy');
    expect(eventScene({ title: '曹丕继立', options: [{ label: '继承大业' }] })?.id).toBe('succession');
    expect(eventScene({ title: '孙刘联姻' })).toMatchObject({ id: 'sun_marry', bust: false });
    expect(eventScene({ title: '夷陵' })).toBeUndefined();
    expect(eventScene({ title: '华佗' })).toBeUndefined();
  });

  it('海外之国不用汉家衣冠的图；大军压境看来的是谁家的兵', () => {
    const st = state(), at = (player: string, title: string, data?: Record<string, string>) => eventScene({ title, data }, { ...st, player } as GameState)?.id;
    expect(at('cao', '战略之争')).toBe('debate');
    expect(at('daqin', '战略之争')).toBe('r_yuanlaoyuan');
    expect(at('daqin', '抱病视事')).toBeUndefined();
    expect(at('daqin', '军团要求赏金')).toBe('r_kaoshang');
    expect(at('daqin', '大疫')).toBe('r_wenyi'); expect(at('cao', '大疫')).toBe('lt_dayi');
    expect(at('daqin', '三顾茅庐')).toBe('longzhong');
    expect(at('cao', '大军压境', { e: 'yuan' })).toBe('w_qingguo');
    expect(at('cao', '大军压境', { e: 'xianbei' })).toBe('w_qingguo_q');
    expect(at('anxi', '大军压境', { e: 'daqin' })).toBe('w_qingguo_x');
  });

  it('横幅截取的高度都在图里', () => {
    for (const t of Object.keys(SCENE_OF)) { const s = eventScene({ title: t }); expect(s, t).toBeTruthy(); expect(s!.y, t).toBeGreaterThanOrEqual(0); expect(s!.y, t).toBeLessThanOrEqual(100); }
  });

  it('大半事件有场面图', () => {
    const src = DEFS.map((d) => d.make.toString());
    const hit = src.filter((s) => Object.keys(SCENE_OF).some((t) => s.includes(t)) || /遣使(求亲|请和|结好)/.test(s)).length;
    expect(hit).toBeGreaterThan(90);
  });
});

describe('无名之辈的立绘', () => {
  it('拼图和头像都在，每张通用立绘都用得上', () => {
    for (const id of ART_IDS) for (const s of [BUST_SHEET, HEAD_ATLAS]) expect(existsSync('public/' + s[id].f.split('?')[0]), id).toBe(true);
    const code = readFileSync('src/engine/people/genface.ts', 'utf8');
    for (const id of ART_IDS.filter((x) => x.startsWith('gen_') && x !== 'gen_gongzhu')) expect(code, id).toContain(`'${id.slice(4).replace(/_[abc]$|^nv_/g, '')}'`);
  });

  it('兄弟四人四张脸，好武的那个是武人相；定下就不变', () => {
    const st = state(), dad = st.chars.find((c) => c.name === '曹操')!;
    const sons = [0, 1, 2, 3].map((i) => person(st, 'g90' + i, { father: dad.id, born: 180 + i, war: i === 2 ? 17 : 6 }));
    keepFaces(st);
    expect(new Set(sons.map((c) => c.art!.split('_')[0])).size).toBe(4);
    expect(sons[2].art).toMatch(/^zi2_/);
    const was = sons.map((c) => c.art);
    keepFaces(st);
    expect(sons.map((c) => c.art)).toEqual(was);
  });

  it('少年、壮年、老年三副面孔，故去后停在最后一副', () => {
    const st = state(), c = person(st, 'g950', { father: st.facs.cao.ruler, born: 190, dies: 260 } as Partial<Character>);
    const at = (y: number) => { st.turn = turnOf(y, 1); keepFaces(st); return c.art!.slice(-1); };
    expect([at(205), at(220), at(240)].join('')).toBe('abc');
    c.status = 'dead';
    expect(at(280)).toBe('c');
    expect(artId(st, c)).toBe('gen_' + c.art);
  });

  it('外族首领、小帅用本族的脸，举荐之人用文士武人的脸', () => {
    const st = state();
    for (const t of Object.values(TRIBE)) {
      const c = person(st, 'g8' + t.id.length + t.id.charCodeAt(0), { name: t.minor, hint: undefined });
      expect(ART_IDS as readonly string[], t.name).toContain(artId(st, c));
      expect(genFace(st, c), t.name).not.toMatch(/^(zi|wen|wu\d)/);
    }
    expect(genFace(st, person(st, 'g960', { war: 17, wit: 5 }))).toMatch(/^wu\d$/);
    expect(genFace(st, person(st, 'g961', { war: 4, wit: 16 }))).toMatch(/^wen\d$/);
    expect(genFace(st, st.chars.find((c) => c.name === '郭嘉')!)).toBeUndefined();
  });

  it('旧存档没有记脸，也照样认得出', () => {
    const st = state(), c = person(st, 'g970', {});
    expect(ART_IDS as readonly string[]).toContain(artId(st, c));
  });
});

it('发布文件不超过 512 个', () => {
  const n = (d: string): number => readdirSync(d, { withFileTypes: true }).reduce((s, f) => s + (f.isDirectory() ? n(`${d}/${f.name}`) : 1), 0);
  expect(n('public') + 1).toBeLessThanOrEqual(508); // 留几个余地
});
