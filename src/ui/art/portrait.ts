// 人物画像：按人物的年龄、身份、出身、势力由程序画出木刻风格的头像（SVG），同一人每次都一样。
// 名人另有专属特征（关羽赤面长髯、张飞环眼虬髯、诸葛亮纶巾羽扇……）。全部原创，不借任何现成游戏的立绘。
// 有正式立绘的人用立绘（art.ts），没有的才用这里画的。

import { LENT_FACE } from '../../data/abroad/faces';
import { TRIBE_CHARS, TRIBE as TRIBES } from '../../data/tribes';
import type { Character, GameState } from '../../engine/core/types';
import { ageOf, yearOf } from '../../engine/core/util';
import { genFace, ladyFace, nameless } from '../../engine/people/genface';
import { ART_IDS } from './artlist';


type Eye = 'almond' | 'phoenix' | 'round' | 'narrow' | 'calm' | 'female';
type Brow = 'normal' | 'fierce' | 'silk' | 'thin' | 'flat';
type Beard = 'none' | 'mous' | 'goatee' | 'short' | 'long' | 'bristle' | 'full';
type Hat = 'jinxian' | 'yuanyou' | 'mian' | 'wuguan' | 'helmet' | 'lunjin' | 'ze' | 'yellow' | 'dao' | 'topknot' | 'bun' | 'veil' | 'fur' | 'kun' | 'feather' | 'zijin';
type Body = 'robe' | 'armor' | 'fur' | 'imperial' | 'dao' | 'female' | 'crane';

interface Look {
  face: 'oval' | 'long' | 'square' | 'round' | 'fat';
  skin: string;
  eye: Eye;
  eyeColor?: string;
  brow: Brow;
  nose: 0 | 1 | 2;
  mouth: 'neutral' | 'frown' | 'smile' | 'female';
  beard: Beard;
  mous: boolean; // 另加八字胡
  beardLen: number;
  hair: string;
  beardColor: string;
  hat: Hat;
  hatColor?: string;
  helmColor?: string;
  body: Body;
  robe: string;
  halo: string;
  age: number;
  jw: number; // 脸宽微调
  je: number; // 眼位微调
  bun?: number; // 女子发式：0 高髻步摇 1 堕马髻 2 双环 3 巾帼低髻 4 丫髻（女童）
  orn?: string; // 簪饰的颜色
  extras: string[]; // fan 羽扇、patch 眼罩、earring 耳环、paint 面纹、bigears 大耳、braid 发辫、feather 雉翎、eunuch
}

const INK = '#1E1A16';
const PAPER = '#F4ECDA';

// —— 随机数（按人物 id 固定） ——
function hash(s: string) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function rng(seed: string) {
  let a = hash(seed);
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const pick = <T,>(r: () => number, xs: T[]) => xs[Math.floor(r() * xs.length)];

// —— 出身 ——
const TRIBE: Record<string, string> = {};
for (const id of ['qiangqu', 'yufuluo', 'huchuquan', 'liubao', 'qubei']) TRIBE[id] = 'xiongnu';
for (const id of ['kebineng', 'helian', 'kuitou', 'budugen', 'suli']) TRIBE[id] = 'xianbei';
for (const id of ['tadun', 'qiuliju', 'loupan', 'nanlou', 'supuyan', 'wuyan']) TRIBE[id] = 'wuhuan';
for (const id of ['menghuo', 'mengyou', 'zhurong', 'dailai', 'wutugu', 'mulu', 'duosi', 'gaoding']) TRIBE[id] = 'nanman';
TRIBE.beigongboyu = 'qiang';
// 后起诸部：按风俗归到相近的装束。高句丽、夫余、西域诸国衣冠自成一路
const GARB: Record<string, string> = { man: 'nanman', yue: 'wuhuan', qiang: 'qiang', di: 'qiang', dong: 'dong', xi: 'xi', qi: 'xiongnu', wo: 'dong', nan: 'nanman', zhu: 'xi', qin: 'xi' };
for (const [id, , , , , , , , , , hint] of TRIBE_CHARS) if (hint) TRIBE[id] = GARB[TRIBES[hint].kind];
export const TRIBE_OF = (id: string) => TRIBE[id];
const ROBES = ['#B5402E', '#3F5F7F', '#6E7F5A', '#7A3F6A', '#A5792A', '#4F7A78', '#B56A6A', '#5A4F7A', '#8F4A3A', '#48705E'];
const EUNUCH = new Set(['zhangrang', 'zhaozhong', 'jianshuo']);
const DAO = new Set(['zhangjiao', 'zhangbao', 'zhangliang', 'zhanglu']);
const YELLOW = new Set(['bocai', 'zhangmancheng', 'zhaohong', 'hanzhong', 'sunzhong', 'pengtuo', 'buji', 'chengyuanzhi', 'dengmao', 'guanhai', 'peiyuanshao', 'heyi', 'huangshao', 'heman', 'liupi', 'gongdu']);

// —— 名人专属 ——
const FAMOUS: Record<string, Partial<Look> & { young?: boolean }> = {
  guanyu: { skin: '#B5452E', eye: 'phoenix', brow: 'silk', beard: 'long', beardLen: 34, mous: true, hat: 'ze', hatColor: '#3E6B4A', body: 'armor', robe: '#4F7A55', face: 'long', mouth: 'neutral' },
  zhangfei: { skin: '#9C7452', eye: 'round', brow: 'fierce', beard: 'bristle', beardLen: 9, mous: true, hat: 'ze', body: 'armor', face: 'round', mouth: 'frown' },
  liubei: { eye: 'calm', brow: 'normal', beard: 'goatee', beardLen: 5, mous: true, extras: ['bigears'], mouth: 'smile', face: 'oval' },
  caocao: { eye: 'narrow', brow: 'normal', beard: 'goatee', beardLen: 7, mous: true, face: 'long', mouth: 'neutral' },
  zhugeliang: { eye: 'calm', brow: 'thin', beard: 'goatee', beardLen: 6, mous: true, hat: 'lunjin', hatColor: '#566670', body: 'crane', extras: ['fan'], mouth: 'smile', face: 'long' },
  sunquan: { eyeColor: '#3E7A5E', beard: 'short', beardLen: 6, mous: true, beardColor: '#6A3F78', face: 'square' },
  lvbu: { hat: 'zijin', body: 'armor', brow: 'fierce', eye: 'almond', beard: 'none', mous: false, young: true, mouth: 'frown', face: 'square' },
  zhaoyun: { hat: 'helmet', helmColor: '#D6D0C2', body: 'armor', beard: 'none', mous: false, young: true, brow: 'normal', eye: 'almond', face: 'oval' },
  machao: { hat: 'helmet', helmColor: '#D6D0C2', body: 'armor', beard: 'none', mous: false, young: true, brow: 'fierce', face: 'oval' },
  huangzhong: { hat: 'helmet', body: 'armor', beard: 'long', beardLen: 26, mous: true, brow: 'fierce' },
  dianwei: { skin: '#8E6A4A', eye: 'round', brow: 'fierce', beard: 'bristle', beardLen: 8, mous: true, face: 'square', hat: 'ze', body: 'armor', mouth: 'frown' },
  xuchu: { face: 'fat', eye: 'round', brow: 'flat', beard: 'short', beardLen: 4, mous: false, hat: 'kun', body: 'armor', mouth: 'frown' },
  zhouyu: { beard: 'none', mous: true, young: true, eye: 'almond', brow: 'thin', hat: 'wuguan', body: 'robe', mouth: 'smile', face: 'oval' },
  sunce: { beard: 'none', mous: false, young: true, brow: 'fierce', hat: 'helmet', body: 'armor', face: 'oval' },
  dongzhuo: { face: 'fat', eye: 'narrow', nose: 1, beard: 'full', beardLen: 6, mous: true, brow: 'flat', mouth: 'frown' },
  yuanshao: { face: 'long', eye: 'almond', beard: 'long', beardLen: 14, mous: true, brow: 'normal' },
  xiahoudun: { extras: ['patch'], brow: 'fierce', beard: 'short', beardLen: 5, mous: true, hat: 'helmet', body: 'armor' },
  ganning: { hat: 'ze', extras: ['feather'], brow: 'fierce', beard: 'mous', body: 'armor' },
  zhangjiao: { hat: 'dao', hatColor: '#C9A227', body: 'dao', robe: '#C9A227', beard: 'long', beardLen: 20, mous: true, eye: 'calm' },
  zhangbao: { hat: 'dao', hatColor: '#C9A227', body: 'dao', robe: '#B8922A', beard: 'short', beardLen: 6, mous: true },
  zhangliang: { hat: 'dao', hatColor: '#C9A227', body: 'dao', robe: '#B8922A', beard: 'goatee', beardLen: 6, mous: true },
  menghuo: { beard: 'bristle', beardLen: 7, mous: true, brow: 'fierce', eye: 'round' },
  pangtong: { skin: '#A07A56', brow: 'flat', nose: 1, beard: 'bristle', beardLen: 5, mous: true, hat: 'lunjin', hatColor: '#3E3A34', body: 'robe', face: 'round' },
  lingdi: { hat: 'mian', body: 'imperial', beard: 'mous', eye: 'calm' },
  jiangwei: { hat: 'helmet', body: 'armor', beard: 'short', beardLen: 5, mous: true },
  simayi: { eye: 'narrow', beard: 'goatee', beardLen: 9, mous: true, face: 'long' },
  huanggai: { hat: 'helmet', body: 'armor', beard: 'full', beardLen: 10, mous: true },
  taishici: { hat: 'helmet', body: 'armor', beard: 'short', beardLen: 5, mous: true, brow: 'fierce' },
  zhangliao: { hat: 'helmet', body: 'armor', beard: 'short', beardLen: 7, mous: true, brow: 'fierce' },
  yanliang: { hat: 'helmet', body: 'armor', beard: 'bristle', beardLen: 6, mous: true, brow: 'fierce', eye: 'round' },
  wenchou: { hat: 'helmet', body: 'armor', beard: 'full', beardLen: 7, mous: true, brow: 'fierce', skin: '#A27C58' },
  luxun: { beard: 'none', mous: true, young: true, hat: 'jinxian', body: 'robe', eye: 'calm' },
  zhaozhong: { beard: 'none', mous: false },
  zhangrang: { beard: 'none', mous: false },
};

// —— 事件里的过客：不在名册上，也该有张脸 ——
const VISITOR: Record<string, { id: string; garb?: string; age: number; look: Partial<Look> }> = {
  秦论: { id: 'qinlun', garb: 'xi', age: 45, look: { skin: '#D8A97C', eye: 'round', nose: 2, brow: 'fierce', beard: 'full', beardLen: 9, mous: true, hair: '#6B3F22', beardColor: '#6B3F22', hat: 'ze', hatColor: '#7A2E3A', body: 'robe', robe: '#6E7F5A', mouth: 'smile', halo: '#A67C3A' } },
  康泰: { id: 'kangtai', age: 27, look: { eye: 'almond', brow: 'normal', beard: 'none', mous: true, hat: 'jinxian', body: 'robe', robe: '#5E7F86', mouth: 'smile', face: 'oval', halo: '#5E8F96' } },
  支富: { id: 'zhifu', garb: 'xi', age: 36, look: { skin: '#C99A6B', eye: 'round', nose: 2, brow: 'fierce', beard: 'full', beardLen: 7, mous: true, hat: 'fur', body: 'fur', robe: '#8A6A45', mouth: 'neutral', halo: '#B08A4E' } },
  康植: { id: 'kangzhi', garb: 'xi', age: 34, look: { skin: '#D3A67A', eye: 'narrow', nose: 1, brow: 'flat', beard: 'short', beardLen: 5, mous: true, hat: 'fur', body: 'fur', robe: '#6B5A6E', halo: '#8A7790' } },
  胡僧: { id: 'huseng', garb: 'xi', age: 40, look: { skin: '#C9996C', eye: 'almond', nose: 2, brow: 'normal', beard: 'short', beardLen: 4, mous: true, hat: 'kun', body: 'robe', robe: '#A5583A', mouth: 'smile', halo: '#C9A227' } },
  幻人: { id: 'huanren', garb: 'xi', age: 32, look: { skin: '#B88458', eye: 'round', nose: 1, brow: 'normal', beard: 'mous', mous: false, hat: 'ze', hatColor: '#B8862E', body: 'robe', robe: '#7A3F6A', mouth: 'smile', halo: '#A8322A', extras: ['earring'] } },
  华佗: { id: 'huatuo', age: 62, look: { eye: 'calm', brow: 'silk', beard: 'long', beardLen: 26, mous: true, hair: '#E4DFD4', beardColor: '#E4DFD4', hat: 'ze', hatColor: '#E9DFC8', body: 'robe', robe: '#D8CCB0', mouth: 'smile', halo: '#8FA77A' } },
  孙夫人: { id: 'sunfuren', age: 20, look: { skin: '#F0D6B8', eye: 'female', brow: 'normal', beard: 'none', mous: false, hat: 'bun', body: 'female', robe: '#B5402E', mouth: 'female', face: 'oval', halo: '#A8322A' } },
  汉献帝: { id: 'xiandi', age: 39, look: { eye: 'calm', brow: 'thin', beard: 'mous', mous: true, hat: 'mian', body: 'imperial', robe: '#2A2622', mouth: 'neutral', face: 'long', halo: '#8A7E6A' } },
  宗女: { id: 'gen_gongzhu', age: 18, look: { skin: '#F0D6B8', eye: 'female', brow: 'thin', beard: 'none', mous: false, hat: 'bun', body: 'female', robe: '#B5402E', mouth: 'female', face: 'oval', halo: '#A8322A' } },
  安息王子: { id: 'anxiwangzi', garb: 'xi', age: 26, look: { skin: '#D8AE84', eye: 'almond', nose: 2, brow: 'normal', beard: 'short', beardLen: 5, mous: true, hat: 'fur', body: 'robe', robe: '#3F5F7F', halo: '#4F7F9F' } },
};
/** 名册上没有的过客，临时凑一个人出来给事件卡画像 */
export function visitor(st: GameState, name?: string): Character | undefined {
  const v = name ? VISITOR[name] : undefined;
  if (!v) return undefined;
  const born = yearOf(st.turn) - v.age;
  return { id: v.id, name: name!, fac: 'none', lead: 9, war: 9, wit: 11, pol: 11, loyalty: 60, loyMod: 0, status: 'free', born, dies: born + 70, traits: [] };
}

function mix(a: string, b: string, t: number) {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('');
}

/** 由人物和局面算出长相（年龄、在位与否、势力颜色会变） */
export function lookOf(st: GameState, ch: Character): Look {
  const guest = VISITOR[ch.name];
  const r = rng(guest ? ch.name : ch.id);
  const age = ch.status === 'unborn' ? 12 : Math.max(12, ageOf(st, ch));
  const tribe = TRIBE[ch.id] ?? (/^(xiongnu|xianbei|wuhuan|nanman)/.test(ch.hint ?? '') ? (ch.hint ?? '').replace(/_.*/, '') : ch.sex === 'f' ? (ch.kinFac && TRIBES[ch.kinFac] ? GARB[TRIBES[ch.kinFac].kind] : undefined) : TRIBES[ch.fac] ? GARB[TRIBES[ch.fac].kind] : guest?.garb);
  const female = ch.sex === 'f' || guest?.look.mouth === 'female';
  const F = st.facs[ch.fac];
  const isRuler = !!F && F.alive && F.ruler === ch.id;
  const wu = (ch.war >= 13 && ch.war >= ch.wit) || ch.traits.includes('勇猛') || ch.traits.includes('骑将');
  const fame: Partial<Look> & { young?: boolean } = FAMOUS[ch.id] ?? guest?.look ?? {};
  const ageShift = Math.floor(r() * 10) - 5; // 有人早白头
  const look = age + ageShift + (fame.young ? -12 : 0);
  const hair = look >= 60 ? '#D2CDC3' : look >= 48 ? '#7A746C' : pick(r, ['#1E1A16', '#1E1A16', '#2E241C']);
  const skin = female ? (tribe === 'nanman' ? '#C99468' : tribe ? pick(r, ['#E0B68A', '#DDB088', '#E8C49C']) : pick(r, ['#F2DCC0', '#F0D6B8', '#EDCFAE'])) : tribe === 'nanman' ? pick(r, ['#B88458', '#AD7B50']) : tribe ? pick(r, ['#C99A6B', '#C4946A']) : pick(r, ['#E9C9A2', '#E3BE94', '#EDD2AE', '#DDB48A']);
  const facColor = F?.color ?? '#8A7E6A';

  const L: Look = {
    face: pick(r, ['oval', 'oval', 'long', 'square', 'round']),
    skin,
    eye: female ? 'female' : wu ? pick(r, ['almond', 'almond', 'round', 'narrow']) : pick(r, ['almond', 'calm', 'calm', 'narrow', 'phoenix']),
    brow: female ? 'thin' : wu ? pick(r, ['fierce', 'fierce', 'flat', 'normal']) : pick(r, ['normal', 'normal', 'thin', 'flat']),
    nose: pick(r, [0, 0, 1, 2]) as 0 | 1 | 2,
    mouth: female ? 'female' : wu ? pick(r, ['neutral', 'frown']) : pick(r, ['neutral', 'smile']),
    beard: 'none', mous: false, beardLen: 5,
    hair, beardColor: hair,
    hat: 'ze',
    body: wu ? 'armor' : 'robe',
    robe: mix(facColor, '#E9DFC8', 0.18),
    halo: facColor,
    age,
    jw: Math.round((r() - 0.5) * 16) / 10,
    je: Math.round((r() - 0.5) * 14) / 10,
    extras: [],
  };
  // 胡须：随年龄长
  if (!female && !EUNUCH.has(ch.id)) {
    if (look >= 22) {
      const opts: Beard[] = wu ? ['short', 'full', 'bristle', 'goatee', 'mous', 'long'] : ['goatee', 'goatee', 'long', 'short', 'mous'];
      L.beard = pick(r, opts);
      L.mous = L.beard !== 'mous' && r() < 0.8;
      L.beardLen = L.beard === 'long' ? 14 + Math.floor(r() * 12) + (look >= 50 ? 6 : 0) : L.beard === 'goatee' ? 4 + Math.floor(r() * 5) : 4 + Math.floor(r() * 4);
      if (look < 28 && L.beard === 'long') L.beard = 'goatee';
    } else if (look >= 18 && r() < 0.4) L.beard = 'mous';
  }
  // 冠帽
  if (wu) L.hat = look < 24 ? pick(r, ['ze', 'helmet']) : pick(r, ['helmet', 'helmet', 'wuguan', 'ze']);
  else L.hat = pick(r, ['jinxian', 'jinxian', 'lunjin', 'ze']);
  if (!wu && L.hat === 'jinxian' && ch.traits.includes('奇谋') && r() < 0.5) L.hat = 'lunjin';
  if (L.hat === 'lunjin') L.hatColor = pick(r, ['#566670', '#6A6458', '#3E3A34']);
  if (L.hat === 'helmet') L.helmColor = pick(r, ['#5D5852', '#5D5852', '#6B5A44']);
  if (wu && L.hat === 'ze' && r() < 0.35) L.body = 'robe';
  if (age < 16) { L.hat = 'topknot'; L.body = 'robe'; L.beard = 'none'; L.mous = false; }
  if (YELLOW.has(ch.id) || (ch.fac === 'huangjin' && !DAO.has(ch.id))) { L.hat = 'yellow'; L.body = wu ? 'armor' : 'robe'; }
  if (DAO.has(ch.id)) { L.hat = 'dao'; L.body = 'dao'; L.robe = '#8A7E6A'; }
  if (EUNUCH.has(ch.id)) { L.hat = 'wuguan'; L.body = 'robe'; L.extras.push('eunuch'); }
  // 出身
  if (tribe) {
    L.body = 'fur';
    if (tribe === 'nanman') { L.hat = 'feather'; L.extras.push('earring', 'paint'); }
    else if (tribe === 'xianbei') { L.hat = 'fur'; L.extras.push('braid'); }
    else if (tribe === 'wuhuan') { L.hat = 'kun'; L.extras.push('earring'); }
    else if (tribe === 'dong') { L.body = wu ? 'armor' : 'robe'; L.hat = wu ? 'ze' : 'wuguan'; }
    else if (tribe === 'xi') { L.body = 'robe'; L.hat = 'fur'; L.extras.push('earring'); }
    else L.hat = 'fur';
    if (L.beard === 'goatee' || L.beard === 'long') L.beard = 'full';
  }
  if (female) {
    const far = tribe === 'xi', step = tribe && !far && tribe !== 'nanman' && tribe !== 'dong';
    L.hat = tribe === 'nanman' ? 'feather' : step ? 'fur' : far ? 'veil' : 'bun';
    L.body = wu && age >= 18 ? 'armor' : 'female';
    L.robe = mix(pick(r, ROBES), '#F4ECDA', 0.12 + r() * 0.2); L.halo = mix(L.robe, '#E6DAC0', 0.3);
    L.face = pick(r, ['oval', 'oval', 'long', 'round']); L.nose = 0; L.jw = 0;
    L.brow = wu ? 'normal' : pick(r, ['thin', 'thin', 'silk2' as Brow]); if (L.brow === ('silk2' as Brow)) L.brow = 'thin';
    L.eye = pick(r, ['female', 'female', 'calm']);
    L.bun = age < 14 ? 4 : age < 20 ? pick(r, [2, 2, 1]) : age >= 45 ? 3 : pick(r, [0, 0, 1, 1, 3]);
    L.orn = pick(r, ['#C9A227', '#C9A227', '#3E7A5E', '#A8322A', '#E9DFC8']);
    L.extras = step ? ['braid', 'earring'] : age >= 16 ? ['earring'] : [];
    if (L.body === 'armor') L.helmColor = undefined;
  }
  // 在位的主公
  if (isRuler && !tribe && !DAO.has(ch.id) && !female && age >= 16) {
    if (F.rank >= 3) { L.hat = 'mian'; L.body = 'imperial'; }
    else if (F.rank >= 1) { L.hat = 'yuanyou'; L.body = L.body === 'armor' ? 'armor' : 'robe'; }
    else if (L.hat !== 'helmet' && L.hat !== 'yellow') L.hat = wu ? 'wuguan' : 'jinxian';
  }
  // 名人
  const { young: _y, ...fm } = fame;
  Object.assign(L, fm);
  if (fame.extras) L.extras = [...new Set([...L.extras, ...fame.extras])];
  if (fame.beardColor) L.beardColor = fame.beardColor; else L.beardColor = L.hair;
  if (isRuler && FAMOUS[ch.id] && !tribe && age >= 16 && F.rank >= 1 && !DAO.has(ch.id)) {
    // 名人称王称帝后也换冠服，保留脸和胡须
    if (F.rank >= 3) { L.hat = 'mian'; L.body = 'imperial'; } else if ((L.hat as Hat) !== 'zijin') { L.hat = 'yuanyou'; if (L.body !== 'armor') L.body = 'robe'; }
    L.extras = L.extras.filter((e) => e !== 'feather');
  }
  if (fame.young && L.beard !== 'none' && look < 22) { L.beard = 'none'; }
  if (look < 18) { L.beard = 'none'; L.mous = false; }
  return L;
}

// —— 绘制 ——
const f2 = (x: number) => (Math.round(x * 10) / 10).toString();
function path(d: string, fill = 'none', stroke = INK, sw = 1, extra = '') {
  return `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round"${extra}/>`;
}
const mirror = (s: string) => `<g transform="translate(100,0) scale(-1,1)">${s}</g>`;
const both = (s: string) => s + mirror(s);

interface Geo { cx: number; T: number; C: number; w: number; E: number; N: number; M: number; cheek: number; jaw: number }

function geo(L: Look): Geo {
  const cx = 50, T = 44;
  const H = L.face === 'long' ? 42 : L.face === 'round' ? 37 : L.face === 'fat' ? 40 : 39;
  const w = (L.face === 'fat' ? 20 : L.face === 'round' ? 17.5 : L.face === 'square' ? 17 : L.face === 'long' ? 15.2 : 16) - (L.age < 18 ? 0.6 : 0);
  const jaw = L.face === 'square' ? 0.82 : L.face === 'fat' ? 0.95 : L.face === 'round' ? 0.78 : L.face === 'long' ? 0.6 : 0.66;
  const C = T + H;
  return { cx, T, C, w, jaw, cheek: T + H * 0.5, E: T + H * 0.42 + (L.je ?? 0), N: T + H * 0.66 + (L.je ?? 0) * 0.5, M: T + H * 0.81 };
}

function faceD(g: Geo) {
  const { cx, T, C, w, jaw, cheek } = g;
  return `M${cx},${T - 2} C${f2(cx + w * 0.8)},${T - 2} ${f2(cx + w)},${T + 5} ${f2(cx + w)},${f2(cheek)} C${f2(cx + w)},${f2(cheek + 9)} ${f2(cx + w * jaw)},${C - 4} ${cx},${C} C${f2(cx - w * jaw)},${C - 4} ${f2(cx - w)},${f2(cheek + 9)} ${f2(cx - w)},${f2(cheek)} C${f2(cx - w)},${T + 5} ${f2(cx - w * 0.8)},${T - 2} ${cx},${T - 2} Z`;
}

function eyeSvg(kind: Eye, x: number, y: number, col: string, old: boolean) {
  let s = '';
  switch (kind) {
    case 'almond':
      s += path(`M${f2(x - 4.5)},${f2(y + 0.3)} C${f2(x - 2)},${f2(y - 2.6)} ${f2(x + 2)},${f2(y - 2.8)} ${f2(x + 4.8)},${f2(y - 0.4)}`, 'none', INK, 1.5);
      s += path(`M${f2(x - 3.8)},${f2(y + 0.6)} C${f2(x - 1)},${f2(y + 1.9)} ${f2(x + 2)},${f2(y + 1.9)} ${f2(x + 4.4)},${f2(y)}`, 'none', INK, 0.6);
      s += `<circle cx="${f2(x + 0.2)}" cy="${f2(y - 0.4)}" r="1.35" fill="${col}"/>`;
      break;
    case 'phoenix':
      s += path(`M${f2(x - 4.6)},${f2(y + 0.6)} C${f2(x - 1.5)},${f2(y - 1.6)} ${f2(x + 2.5)},${f2(y - 2.2)} ${f2(x + 6)},${f2(y - 2.8)}`, 'none', INK, 1.6);
      s += path(`M${f2(x - 3.8)},${f2(y + 0.8)} C${f2(x - 0.5)},${f2(y + 1.4)} ${f2(x + 3)},${f2(y + 0.8)} ${f2(x + 5.6)},${f2(y - 2.3)}`, 'none', INK, 0.6);
      s += `<circle cx="${f2(x + 0.4)}" cy="${f2(y - 0.4)}" r="1.1" fill="${col}"/>`;
      break;
    case 'round':
      s += `<circle cx="${f2(x)}" cy="${f2(y - 0.3)}" r="3" fill="${PAPER}" stroke="${INK}" stroke-width="1.2"/>`;
      s += `<circle cx="${f2(x + 0.2)}" cy="${f2(y - 0.3)}" r="1.6" fill="${col}"/>`;
      break;
    case 'narrow':
      s += path(`M${f2(x - 4.6)},${f2(y + 0.2)} C${f2(x - 1.5)},${f2(y - 1.4)} ${f2(x + 2)},${f2(y - 1.6)} ${f2(x + 5.2)},${f2(y - 1.6)}`, 'none', INK, 1.5);
      s += path(`M${f2(x - 3.4)},${f2(y + 0.7)} C${f2(x)},${f2(y + 1.3)} ${f2(x + 2.5)},${f2(y + 0.8)} ${f2(x + 4.6)},${f2(y - 0.7)}`, 'none', INK, 0.5);
      s += `<ellipse cx="${f2(x + 0.5)}" cy="${f2(y - 0.5)}" rx="1.1" ry="0.8" fill="${col}"/>`;
      break;
    case 'calm':
      s += path(`M${f2(x - 4.4)},${f2(y)} C${f2(x - 2)},${f2(y - 1.7)} ${f2(x + 2)},${f2(y - 1.8)} ${f2(x + 4.7)},${f2(y - 0.2)}`, 'none', INK, 1.4);
      s += path(`M${f2(x - 1.3)},${f2(y - 1.3)} A1.3 1.3 0 0 0 ${f2(x + 1.3)},${f2(y - 1.3)} Z`, col, 'none', 0);
      s += path(`M${f2(x - 3.4)},${f2(y + 0.9)} Q${f2(x)},${f2(y + 1.8)} ${f2(x + 3.6)},${f2(y + 0.6)}`, 'none', INK, 0.5);
      break;
    case 'female':
      s += path(`M${f2(x - 4)},${f2(y + 0.3)} C${f2(x - 1.8)},${f2(y - 2.4)} ${f2(x + 1.8)},${f2(y - 2.6)} ${f2(x + 4.4)},${f2(y - 0.6)} l1.4,-1.2`, 'none', INK, 1.3);
      s += path(`M${f2(x - 3.2)},${f2(y + 0.6)} C${f2(x - 1)},${f2(y + 1.7)} ${f2(x + 2)},${f2(y + 1.7)} ${f2(x + 4)},${f2(y)}`, 'none', INK, 0.5);
      s += `<circle cx="${f2(x + 0.2)}" cy="${f2(y - 0.4)}" r="1.3" fill="${col}"/>`;
      break;
  }
  if (old) {
    s += path(`M${f2(x - 3)},${f2(y + 2.8)} Q${f2(x)},${f2(y + 3.8)} ${f2(x + 3.4)},${f2(y + 2.5)}`, 'none', INK, 0.45, ' opacity=".55"');
    s += path(`M${f2(x + 5.4)},${f2(y - 0.6)} l2,-1 M${f2(x + 5.4)},${f2(y + 0.4)} l2,0.6`, 'none', INK, 0.45, ' opacity=".55"');
  }
  return s;
}

function browSvg(kind: Brow, x: number, y: number, col: string) {
  const c = col === '#D2CDC3' ? '#BDB7AC' : col;
  switch (kind) {
    case 'normal': return path(`M${f2(x - 4.5)},${f2(y - 4.6)} Q${f2(x)},${f2(y - 6.6)} ${f2(x + 5.2)},${f2(y - 5.2)}`, 'none', c, 1.8);
    case 'fierce': return path(`M${f2(x - 4.6)},${f2(y - 3.8)} L${f2(x + 5.6)},${f2(y - 8)} L${f2(x + 6)},${f2(y - 6.4)} L${f2(x - 4.2)},${f2(y - 2.6)} Z`, c, INK, 0.4);
    case 'silk': return path(`M${f2(x - 4.8)},${f2(y - 4.2)} C${f2(x - 2)},${f2(y - 8)} ${f2(x + 3)},${f2(y - 8)} ${f2(x + 6.2)},${f2(y - 5.6)}`, 'none', c, 3);
    case 'thin': return path(`M${f2(x - 4)},${f2(y - 5)} Q${f2(x + 0.5)},${f2(y - 6.8)} ${f2(x + 5)},${f2(y - 5.4)}`, 'none', c, 0.9);
    case 'flat': return path(`M${f2(x - 4.8)},${f2(y - 5)} L${f2(x + 5.2)},${f2(y - 5.8)}`, 'none', c, 2.4);
  }
}

function noseSvg(n: 0 | 1 | 2, g: Geo) {
  const { cx, E, N } = g;
  if (n === 1) return path(`M${f2(cx - 1)},${f2(E + 3)} Q${f2(cx - 2)},${f2(N - 1)} ${f2(cx - 3.8)},${f2(N + 0.4)} Q${f2(cx - 1.5)},${f2(N + 2.4)} ${f2(cx)},${f2(N + 1.6)} Q${f2(cx + 1.5)},${f2(N + 2.4)} ${f2(cx + 3.8)},${f2(N + 0.4)}`, 'none', INK, 1.1)
    + `<circle cx="${f2(cx - 1.8)}" cy="${f2(N + 0.9)}" r=".5" fill="${INK}"/><circle cx="${f2(cx + 1.8)}" cy="${f2(N + 0.9)}" r=".5" fill="${INK}"/>`;
  if (n === 2) return path(`M${f2(cx - 0.6)},${f2(E + 1)} L${f2(cx - 1.8)},${f2(N)} Q${f2(cx - 1.2)},${f2(N + 2)} ${f2(cx + 0.4)},${f2(N + 1.6)} M${f2(cx - 3)},${f2(N + 0.6)} Q${f2(cx - 2)},${f2(N + 1.8)} ${f2(cx - 0.6)},${f2(N + 1.7)} M${f2(cx + 3)},${f2(N + 0.6)} Q${f2(cx + 2)},${f2(N + 1.8)} ${f2(cx + 1.2)},${f2(N + 1.7)}`, 'none', INK, 1);
  return path(`M${f2(cx - 0.8)},${f2(E + 3)} Q${f2(cx - 1.6)},${f2(N - 1)} ${f2(cx - 3)},${f2(N + 0.6)} Q${f2(cx - 1)},${f2(N + 2)} ${f2(cx)},${f2(N + 1.6)} Q${f2(cx + 1)},${f2(N + 2)} ${f2(cx + 3)},${f2(N + 0.6)}`, 'none', INK, 1.1);
}

function mouthSvg(L: Look, g: Geo) {
  const { cx, M } = g;
  let s = '';
  if (L.mouth === 'female') s += path(`M${f2(cx - 3)},${f2(M)} Q${f2(cx - 1.5)},${f2(M - 1.3)} ${f2(cx)},${f2(M - 0.4)} Q${f2(cx + 1.5)},${f2(M - 1.3)} ${f2(cx + 3)},${f2(M)} Q${f2(cx)},${f2(M + 2.2)} ${f2(cx - 3)},${f2(M)} Z`, '#A8322A', INK, 0.4);
  else if (L.mouth === 'frown') s += path(`M${f2(cx - 4.2)},${f2(M + 0.9)} Q${f2(cx)},${f2(M - 0.7)} ${f2(cx + 4.2)},${f2(M + 0.9)}`, 'none', INK, 1.3);
  else if (L.mouth === 'smile') s += path(`M${f2(cx - 4)},${f2(M - 0.3)} Q${f2(cx)},${f2(M + 1.8)} ${f2(cx + 4)},${f2(M - 0.3)}`, 'none', INK, 1.2);
  else s += path(`M${f2(cx - 4)},${f2(M)} Q${f2(cx)},${f2(M + 1)} ${f2(cx + 4)},${f2(M)}`, 'none', INK, 1.2);
  if (L.mouth !== 'female') s += path(`M${f2(cx - 1.8)},${f2(M + 2.5)} Q${f2(cx)},${f2(M + 3.1)} ${f2(cx + 1.8)},${f2(M + 2.5)}`, 'none', INK, 0.5, ' opacity=".7"');
  return s;
}

/** 腮颔的胡须：沿下颌的一圈，留出嘴 */
function jawBeard(L: Look, g: Geo, depth: number, jag: number, taper: number) {
  const { cx, w, E, M, N } = g;
  const cy = E + 2, rx = w + 0.4, ry = g.C + depth - cy;
  const pts: [number, number][] = [];
  const n = 22;
  for (let i = 0; i <= n; i++) {
    const th = (-8 + (196 * i) / n) * Math.PI / 180;
    const s = Math.sin(th);
    const shrink = 1 - taper * Math.pow(Math.max(0, s), 6);
    const j = s > 0.35 ? (i % 2 ? jag : -jag * 0.3) : 0;
    pts.push([cx + (rx + j) * Math.cos(th) * shrink, cy + (ry + j) * s]);
  }
  const inner: [number, number][] = [[cx - w + 2.2, E + 4], [cx - w + 3.6, N + 1], [cx - 6.4, M - 0.2], [cx - 3.8, M + 3.4], [cx, M + 4.2], [cx + 3.8, M + 3.4], [cx + 6.4, M - 0.2], [cx + w - 3.6, N + 1], [cx + w - 2.2, E + 4]];
  const all = [...pts, ...inner];
  let d = `M${all.map(([x, y]) => `${f2(x)},${f2(y)}`).join(' L')} Z`;
  let s = path(d, L.beardColor, INK, 0.7);
  // 须纹
  const strands = Math.max(4, Math.round(depth / 3));
  d = '';
  for (let k = -strands; k <= strands; k++) {
    const x0 = cx + k * (w / strands) * 0.8, y0 = M + 5 + Math.abs(k) * 0.6;
    const y1 = g.C + depth * (1 - Math.abs(k) / (strands + 2)) - 2;
    if (y1 <= y0 + 1) continue;
    d += `M${f2(x0)},${f2(y0)} Q${f2(x0 + k * 0.3)},${f2((y0 + y1) / 2)} ${f2(cx + (x0 - cx) * (1 - taper * 0.8))},${f2(y1)} `;
  }
  s += path(d, 'none', L.beardColor === '#D2CDC3' ? '#8E887E' : '#5A5047', 0.45, ' opacity=".8"');
  return s;
}

function beardSvg(L: Look, g: Geo) {
  const { cx, M, C } = g;
  let s = '';
  const bc = L.beardColor;
  switch (L.beard) {
    case 'goatee': {
      const len = L.beardLen;
      s += path(`M${f2(cx - 2.8)},${f2(M + 2.6)} Q${f2(cx)},${f2(M + 1.8)} ${f2(cx + 2.8)},${f2(M + 2.6)} L${f2(cx + 1.6)},${f2(C + len)} Q${f2(cx)},${f2(C + len + 2.2)} ${f2(cx - 1.6)},${f2(C + len)} Z`, bc, INK, 0.6);
      s += path(`M${f2(cx - 0.8)},${f2(M + 4)} L${f2(cx - 0.4)},${f2(C + len - 1)} M${f2(cx + 0.8)},${f2(M + 4)} L${f2(cx + 0.4)},${f2(C + len - 1)}`, 'none', '#5A5047', 0.4);
      break;
    }
    case 'short': s += jawBeard(L, g, L.beardLen, 0.5, 0.15); break;
    case 'full': s += jawBeard(L, g, L.beardLen + 3, 0.9, 0.1); break;
    case 'long': s += jawBeard(L, g, L.beardLen, 0.6, 0.55); break;
    case 'bristle': {
      s += jawBeard(L, g, L.beardLen, 2.2, 0.05);
      let d = '';
      for (const side of [-1, 1]) for (let k = 0; k < 5; k++) {
        const y = g.E + 7 + k * 3.2, x = cx + side * (g.w + 0.5 - k * 0.6);
        d += `M${f2(x)},${f2(y)} l${f2(side * (3.5 + (k % 2) * 1.5))},${f2(-1.2 + k * 0.7)} `;
      }
      s += path(d, 'none', bc === '#D2CDC3' ? '#8E887E' : INK, 0.9);
      break;
    }
  }
  if (L.mous || L.beard === 'mous') {
    const sh = `M${f2(cx + 0.6)},${f2(M - 2.4)} C${f2(cx + 3.5)},${f2(M - 3.5)} ${f2(cx + 6)},${f2(M - 2)} ${f2(cx + 7.4)},${f2(M + 2.6)} C${f2(cx + 5)},${f2(M)} ${f2(cx + 3)},${f2(M - 1)} ${f2(cx + 0.6)},${f2(M - 1.3)} Z`;
    s += both(path(sh, bc, INK, 0.5));
  }
  return s;
}

function hairCap(L: Look, g: Geo) {
  const { cx, T, E, w } = g;
  const h = L.hair;
  let s = path(`M${f2(cx - w - 0.9)},${f2(E - 1)} C${f2(cx - w - 1.6)},${T - 13} ${f2(cx + w + 1.6)},${T - 13} ${f2(cx + w + 0.9)},${f2(E - 1)} L${f2(cx + w - 0.4)},${T + 3} Q${cx},${T - 1.5} ${f2(cx - w + 0.4)},${T + 3} Z`, h, INK, 0.8);
  // 鬓角
  s += both(path(`M${f2(cx + w + 0.9)},${f2(E - 2)} L${f2(cx + w + 0.6)},${f2(E + 4)} L${f2(cx + w - 1.2)},${f2(E - 1)} Z`, h, INK, 0.5));
  return s;
}

function hatSvg(L: Look, g: Geo, back: boolean) {
  const { cx, T, E, w } = g;
  const hc = L.hatColor ?? INK;
  let s = '';
  const zeBase = () => path(`M${f2(cx - w - 1.6)},${T + 1.5} C${f2(cx - w - 2.2)},${T - 14} ${f2(cx + w + 2.2)},${T - 14} ${f2(cx + w + 1.6)},${T + 1.5} Q${cx},${T - 3} ${f2(cx - w - 1.6)},${T + 1.5} Z`, hc, INK, 1);
  const strings = () => both(path(`M${f2(cx + w + 1)},${T + 1} Q${f2(cx + w + 0.5)},${f2(E + 10)} ${f2(cx + w * 0.55)},${f2(g.C + 1)}`, 'none', INK, 0.55, ' opacity=".7"'));
  switch (L.hat) {
    case 'ze':
      if (back) return '';
      s += zeBase();
      s += path(`M${cx - 7},${T - 8} Q${cx},${T - 19} ${cx + 7},${T - 8} Z`, hc, INK, 1);
      s += path(`M${f2(cx - w)},${T - 1} Q${cx},${T - 6} ${f2(cx + w)},${T - 1}`, 'none', PAPER, 0.5, ' opacity=".4"');
      if (L.extras.includes('feather')) s += path(`M${cx + 5},${T - 12} C${cx + 10},${T - 22} ${cx + 18},${T - 30} ${cx + 26},${T - 34}`, 'none', '#A8322A', 2.4) + `<circle cx="${cx + 6}" cy="${T - 11}" r="1.6" fill="#C9A227" stroke="${INK}" stroke-width=".5"/>`;
      return s;
    case 'jinxian':
    case 'yuanyou': {
      if (back) return '';
      s += zeBase();
      const tall = L.hat === 'yuanyou';
      const top = tall ? T - 30 : T - 25;
      s += path(`M${f2(cx - w * 0.55)},${T - 7} L${f2(cx - w * 0.2)},${top} Q${f2(cx + w * 0.6)},${top + (tall ? -1 : 1)} ${f2(cx + w * 0.98)},${top + 8} L${f2(cx + w * 0.72)},${T - 7} Z`, hc, INK, 1);
      const ridges = tall ? 3 : 2;
      let d = '';
      for (let k = 1; k <= ridges; k++) { const t = k / (ridges + 1); d += `M${f2(cx - w * 0.55 + t * w * 1.27)},${T - 7.5} L${f2(cx - w * 0.2 + t * w * 1.15)},${f2(top + 1.5 + t * 6)} `; }
      s += path(d, 'none', tall ? '#C9A227' : PAPER, 0.6, ' opacity=".7"');
      if (tall) s += path(`M${f2(cx - w * 0.2)},${top} Q${f2(cx + w * 0.6)},${top - 1} ${f2(cx + w * 0.98)},${top + 8}`, 'none', '#C9A227', 1.1) + `<circle cx="${f2(cx + w * 0.3)}" cy="${top + 1}" r="1.8" fill="#C9A227" stroke="${INK}" stroke-width=".5"/>`;
      s += path(`M${f2(cx - w - 7)},${T - 11} L${f2(cx + w + 7)},${T - 14.5}`, 'none', '#B89B5E', 1.4) + `<circle cx="${f2(cx - w - 7)}" cy="${T - 11}" r="1.2" fill="#B89B5E" stroke="${INK}" stroke-width=".4"/>`;
      s += strings();
      return s;
    }
    case 'mian': {
      if (back) return '';
      s += zeBase();
      s += path(`M${cx - 8},${T - 6} L${cx - 8},${T - 19} L${cx + 8},${T - 20} L${cx + 8},${T - 6} Z`, INK, INK, 1);
      s += path(`M${f2(cx - w - 11)},${T - 20} L${f2(cx + w + 11)},${T - 24} L${f2(cx + w + 11)},${T - 20.5} L${f2(cx - w - 11)},${T - 16.5} Z`, INK, '#A8322A', 0.9);
      const cols = ['#A8322A', '#EDE5D3', '#3E7A5E'];
      for (const [x0, y0, slope] of [[cx - w - 10, T - 16.5, 1], [cx + w + 10, T - 20.5, 1]] as const) {
        for (let k = 0; k < 4; k++) {
          const x = x0 + (x0 < cx ? k * 2.6 : -k * 2.6);
          const y = y0 + (x0 < cx ? -k * 0.25 : k * 0.25) * slope;
          s += path(`M${f2(x)},${f2(y)} L${f2(x)},${f2(y + 13)}`, 'none', INK, 0.4);
          for (let b = 0; b < 4; b++) s += `<circle cx="${f2(x)}" cy="${f2(y + 2 + b * 3.4)}" r="0.95" fill="${cols[(k + b) % 3]}" stroke="${INK}" stroke-width=".25"/>`;
        }
      }
      s += path(`M${f2(cx - w - 7)},${T - 10} L${f2(cx + w + 7)},${T - 12.5}`, 'none', '#C9A227', 1.4);
      s += both(`<circle cx="${f2(cx + w + 3)}" cy="${f2(E + 6)}" r="1.5" fill="#C9A227" stroke="${INK}" stroke-width=".4"/>` + path(`M${f2(cx + w + 3)},${T - 2} L${f2(cx + w + 3)},${f2(E + 4.5)}`, 'none', INK, 0.4));
      return s;
    }
    case 'wuguan': {
      if (back) return '';
      s += path(`M${f2(cx - w - 2.2)},${T + 3} C${f2(cx - w - 4.5)},${T - 19} ${f2(cx + w + 4.5)},${T - 19} ${f2(cx + w + 2.2)},${T + 3} Q${cx},${T - 4} ${f2(cx - w - 2.2)},${T + 3} Z`, hc, INK, 1);
      s += path(`M${f2(cx - w - 1)},${T - 3} Q${cx},${T - 9} ${f2(cx + w + 1)},${T - 3}`, 'none', PAPER, 0.6, ' opacity=".5"');
      if (L.extras.includes('eunuch')) s += path(`M${cx + w - 1},${T - 10} C${cx + w + 6},${T - 18} ${cx + w + 10},${T - 24} ${cx + w + 8},${T - 32}`, 'none', '#6B5A44', 3) + `<circle cx="${cx}" cy="${T - 9}" r="2.2" fill="#C9A227" stroke="${INK}" stroke-width=".5"/>`;
      else {
        // 武弁：冠后竖一块，侧插一根鹖尾
        s += path(`M${cx - 6},${T - 12} L${cx - 4},${T - 21} Q${cx + 2},${T - 23} ${cx + 6},${T - 19} L${cx + 6},${T - 12} Z`, hc, INK, 0.9);
        s += path(`M${f2(cx + w - 1)},${T - 8} C${f2(cx + w + 4)},${T - 16} ${f2(cx + w + 5)},${T - 26} ${f2(cx + w + 1)},${T - 33}`, 'none', '#3A332C', 2.2) + path(`M${f2(cx + w - 1)},${T - 8} C${f2(cx + w + 4)},${T - 16} ${f2(cx + w + 5)},${T - 26} ${f2(cx + w + 1)},${T - 33}`, 'none', '#8A7E6A', 0.5);
        s += `<circle cx="${cx}" cy="${T - 6}" r="1.5" fill="#C9A227" stroke="${INK}" stroke-width=".4"/>`;
      }
      s += strings();
      return s;
    }
    case 'helmet': {
      const mc = L.helmColor ?? '#5D5852';
      if (back) {
        // 护颈、护耳在脸后
        return both(path(`M${f2(cx + w + 3.6)},${T + 2} L${f2(cx + w + 5.2)},${f2(E + 11)} L${f2(cx + w - 1)},${f2(E + 13)} L${f2(cx + w - 1)},${T + 3} Z`, mc, INK, 0.9)
          + path(`M${f2(cx + w + 4)},${f2(E + 2)} L${f2(cx + w - 0.5)},${f2(E + 3)} M${f2(cx + w + 4.6)},${f2(E + 7)} L${f2(cx + w - 0.8)},${f2(E + 8)}`, 'none', INK, 0.5));
      }
      s += path(`M${f2(cx - w - 3.4)},${T + 2} C${f2(cx - w - 4.6)},${T - 21} ${f2(cx + w + 4.6)},${T - 21} ${f2(cx + w + 3.4)},${T + 2} Z`, mc, INK, 1.3);
      let d = '';
      for (const k of [-0.6, -0.2, 0.2, 0.6]) d += `M${f2(cx + k * (w + 2))},${T + 1} Q${f2(cx + k * (w + 1) * 0.9)},${T - 12} ${f2(cx + k * 3)},${T - 16.5} `;
      s += path(d, 'none', INK, 0.6, ' opacity=".7"');
      s += path(`M${f2(cx - w - 4)},${T + 1.6} Q${cx},${T - 3} ${f2(cx + w + 4)},${T + 1.6} L${f2(cx + w + 4)},${T + 5.2} Q${cx},${T + 0.6} ${f2(cx - w - 4)},${T + 5.2} Z`, mix(mc, INK, 0.35), INK, 0.9);
      for (let k = -3; k <= 3; k++) s += `<circle cx="${f2(cx + k * (w / 3.2))}" cy="${f2(T + 3 - (3 - Math.abs(k)) * 0.75)}" r=".55" fill="${PAPER}" opacity=".8"/>`;
      s += `<rect x="${cx - 1.4}" y="${T - 23}" width="2.8" height="6" fill="${mc}" stroke="${INK}" stroke-width=".6"/>`;
      s += path(`M${cx},${T - 22} C${cx - 9},${T - 25} ${cx - 10},${T - 34} ${cx - 3},${T - 37} C${cx},${T - 32} ${cx + 1},${T - 32} ${cx + 3},${T - 37} C${cx + 10},${T - 34} ${cx + 9},${T - 25} ${cx},${T - 22} Z`, '#A8322A', INK, 0.7);
      s += path(`M${cx},${T - 23} L${cx - 5},${T - 33} M${cx},${T - 23} L${cx},${T - 34} M${cx},${T - 23} L${cx + 5},${T - 33}`, 'none', '#6E1E18', 0.5);
      return s;
    }
    case 'lunjin': {
      if (back) return both(path(`M${f2(cx + w - 1)},${T - 4} Q${f2(cx + w + 8)},${f2(E + 6)} ${f2(cx + w + 6)},${f2(g.C + 8)}`, 'none', hc, 2.4) + path(`M${f2(cx + w - 1)},${T - 4} Q${f2(cx + w + 8)},${f2(E + 6)} ${f2(cx + w + 6)},${f2(g.C + 8)}`, 'none', INK, 0.4, ' opacity=".6"'));
      s += path(`M${f2(cx - w - 2)},${T + 2} C${f2(cx - w - 3)},${T - 15} ${cx - 5},${T - 23} ${cx + 1},${T - 20} C${f2(cx + w + 2)},${T - 18} ${f2(cx + w + 3)},${T - 8} ${f2(cx + w + 2)},${T + 2} Q${cx},${T - 3} ${f2(cx - w - 2)},${T + 2} Z`, hc, INK, 1);
      s += path(`M${cx - 9},${T - 1} Q${cx - 6},${T - 12} ${cx - 1},${T - 19} M${cx - 2},${T - 2} Q${cx + 1},${T - 11} ${cx + 6},${T - 17} M${cx + 5},${T - 2} Q${cx + 8},${T - 9} ${cx + 12},${T - 12}`, 'none', INK, 0.6, ' opacity=".55"');
      return s;
    }
    case 'yellow': {
      if (back) return '';
      s += `<circle cx="${cx}" cy="${T - 10}" r="6" fill="${L.hair}" stroke="${INK}" stroke-width="1"/>`;
      s += path(`M${f2(cx - w - 1.6)},${T + 1} Q${cx},${T - 5} ${f2(cx + w + 1.6)},${T + 1} L${f2(cx + w + 1.6)},${T + 5.6} Q${cx},${T - 0.4} ${f2(cx - w - 1.6)},${T + 5.6} Z`, '#D9A824', INK, 0.9);
      s += path(`M${f2(cx + w + 1)},${T + 2} l9,5 l-1.6,2.6 Z M${f2(cx + w + 1)},${T + 3.5} l6,9 l-2.6,1 Z`, '#D9A824', INK, 0.7);
      return s;
    }
    case 'dao':
    case 'topknot': {
      if (back) return '';
      s += `<circle cx="${cx}" cy="${T - 9}" r="5.4" fill="${L.hair}" stroke="${INK}" stroke-width="1"/>`;
      if (L.hat === 'dao') s += path(`M${cx - 5},${T - 9} L${cx - 4},${T - 17} L${cx - 1.6},${T - 12} L${cx},${T - 18.5} L${cx + 1.6},${T - 12} L${cx + 4},${T - 17} L${cx + 5},${T - 9} Z`, L.hatColor ?? '#B89B5E', INK, 0.8);
      s += path(`M${cx - 9},${T - 9.5} L${cx + 9},${T - 10.5}`, 'none', '#B89B5E', 1.2);
      return s;
    }
    case 'bun': {
      const v = L.bun ?? 0, H = L.hair, G = L.orn ?? '#C9A227';
      if (back) {
        if (v === 4) return '';
        if (v === 3) return path(`M${f2(cx - w - 1.6)},${T + 4} C${f2(cx - w - 4)},${f2(E + 4)} ${f2(cx - w - 1)},${f2(E + 11)} ${f2(cx - w + 3)},${f2(E + 13)} L${f2(cx + w - 3)},${f2(E + 13)} C${f2(cx + w + 1)},${f2(E + 11)} ${f2(cx + w + 4)},${f2(E + 4)} ${f2(cx + w + 1.6)},${T + 4} Z`, H, INK, 0.8);
        const long = v === 2 ? 22 : 15; // 垂在背后的长发
        return path(`M${f2(cx - w - 1.6)},${T + 2} C${f2(cx - w - 5)},${f2(E + 10)} ${f2(cx - w - 3)},${f2(g.C + 4)} ${f2(cx - w - 5)},${f2(g.C + long)} L${f2(cx + w + 5)},${f2(g.C + long)} C${f2(cx + w + 3)},${f2(g.C + 4)} ${f2(cx + w + 5)},${f2(E + 10)} ${f2(cx + w + 1.6)},${T + 2} Z`, H, INK, 0.8);
      }
      const line = H === '#D2CDC3' ? '#9A948A' : '#5A5047';
      const strands = (d: string) => path(d, 'none', line, 0.45, ' opacity=".9"');
      // 中分的鬓发，拢向耳后
      const part = () => path(`M${cx},${T - 9} C${f2(cx - w * 0.9)},${T - 10} ${f2(cx - w - 2.2)},${T - 2} ${f2(cx - w - 1.4)},${f2(E + 1)} C${f2(cx - w * 0.95)},${T + 7} ${f2(cx - w * 0.5)},${T + 3.5} ${cx},${T - 0.5} C${f2(cx + w * 0.5)},${T + 3.5} ${f2(cx + w * 0.95)},${T + 7} ${f2(cx + w + 1.4)},${f2(E + 1)} C${f2(cx + w + 2.2)},${T - 2} ${f2(cx + w * 0.9)},${T - 10} ${cx},${T - 9} Z`, H, INK, 0.8)
        + strands(`M${cx - 2},${T - 2} C${f2(cx - w * 0.6)},${T - 1} ${f2(cx - w * 0.95)},${T + 3} ${f2(cx - w - 0.8)},${f2(E - 2)} M${cx + 2},${T - 2} C${f2(cx + w * 0.6)},${T - 1} ${f2(cx + w * 0.95)},${T + 3} ${f2(cx + w + 0.8)},${f2(E - 2)} M${cx - 3},${T - 5.5} C${f2(cx - w * 0.7)},${T - 5} ${f2(cx - w)},${T} ${f2(cx - w - 1.4)},${f2(E - 5)} M${cx + 3},${T - 5.5} C${f2(cx + w * 0.7)},${T - 5} ${f2(cx + w)},${T} ${f2(cx + w + 1.4)},${f2(E - 5)}`);
      const drop = (x: number, y: number) => path(`M${f2(x)},${f2(y)} l0,7 M${f2(x + 2.2)},${f2(y - 0.6)} l0,9`, 'none', INK, 0.4) + `<circle cx="${f2(x)}" cy="${f2(y + 7.6)}" r="1.1" fill="${G}" stroke="${INK}" stroke-width=".3"/><circle cx="${f2(x + 2.2)}" cy="${f2(y + 9)}" r="1.1" fill="#A8322A" stroke="${INK}" stroke-width=".3"/>`;
      const flower = (x: number, y: number, c: string) => [0, 72, 144, 216, 288].map((a) => `<ellipse cx="${f2(x)}" cy="${f2(y - 2)}" rx="1.3" ry="1.9" fill="${c}" stroke="${INK}" stroke-width=".3" transform="rotate(${a} ${f2(x)} ${f2(y)})"/>`).join('') + `<circle cx="${f2(x)}" cy="${f2(y)}" r="1" fill="#E9C94A"/>`;
      if (v === 4) { // 丫髻：两个小鬏，系红绳
        s += both(`<circle cx="${f2(cx + w * 0.85)}" cy="${T - 9}" r="6" fill="${H}" stroke="${INK}" stroke-width="1"/>` + strands(`M${f2(cx + w * 0.85 - 3)},${T - 11} q3,-3 6,0 M${f2(cx + w * 0.85 - 4)},${T - 8} q4,-3 8,0`) + path(`M${f2(cx + w * 0.85 - 4.5)},${T - 4.8} q4,2.6 8,0.4 l1.6,4.6 M${f2(cx + w * 0.85 + 2.6)},${T - 4} l-0.6,4.6`, 'none', '#A8322A', 1.5));
        return s + part();
      }
      if (v === 2) { // 双环
        const ring = `<ellipse cx="${f2(cx + 8.5)}" cy="${T - 17}" rx="5.4" ry="8.4" fill="none" stroke="${INK}" stroke-width="5.6" transform="rotate(16 ${f2(cx + 8.5)} ${T - 17})"/><ellipse cx="${f2(cx + 8.5)}" cy="${T - 17}" rx="5.4" ry="8.4" fill="none" stroke="${H}" stroke-width="4" transform="rotate(16 ${f2(cx + 8.5)} ${T - 17})"/>`;
        s += both(ring) + part();
        s += path(`M${cx - 6},${T - 9} Q${cx},${T - 13} ${cx + 6},${T - 9} L${cx + 5},${T - 6.4} Q${cx},${T - 10} ${cx - 5},${T - 6.4} Z`, G, INK, 0.6) + `<circle cx="${cx}" cy="${T - 9.4}" r="1.5" fill="#A8322A" stroke="${INK}" stroke-width=".4"/>`;
        return s;
      }
      if (v === 1) { // 堕马髻：发髻侧垂一边
        s += part();
        s += `<g transform="rotate(-20 ${cx - 9} ${T - 11})"><ellipse cx="${cx - 9}" cy="${T - 12}" rx="13" ry="8" fill="${H}" stroke="${INK}" stroke-width="1"/>${strands(`M${cx - 20},${T - 12} q11,-8 21,-1 M${cx - 19},${T - 9} q10,-7 20,-0.6 M${cx - 15},${T - 6} q7,-4 14,-0.4`)}</g>`;
        s += path(`M${f2(cx - w - 1)},${T - 5} C${f2(cx - w - 7)},${T + 4} ${f2(cx - w - 2)},${f2(E + 4)} ${f2(cx - w - 4)},${f2(E + 12)}`, 'none', H, 2.6);
        s += flower(cx + 4, T - 12, L.orn === '#E9DFC8' ? '#F2EADB' : '#C9574A') + flower(cx + 8.5, T - 9, '#E3A79A');
        s += path(`M${cx - 2},${T - 14} L${cx - 24},${T - 7}`, 'none', G, 1.3) + `<circle cx="${cx - 24}" cy="${T - 7}" r="1.4" fill="${G}" stroke="${INK}" stroke-width=".4"/>`;
        return s;
      }
      if (v === 3) { // 巾帼：低髻束带，额前一枚饰片
        s += `<ellipse cx="${cx}" cy="${T - 11}" rx="11" ry="6.5" fill="${H}" stroke="${INK}" stroke-width="1"/>` + strands(`M${cx - 9},${T - 12} q9,-6 18,0 M${cx - 8},${T - 9.4} q8,-5 16,0`) + part();
        s += path(`M${f2(cx - w - 1.8)},${T - 0.5} Q${cx},${T - 9.5} ${f2(cx + w + 1.8)},${T - 0.5} L${f2(cx + w + 1.6)},${T + 3} Q${cx},${T - 5.4} ${f2(cx - w - 1.6)},${T + 3} Z`, mix(L.robe, INK, 0.25), INK, 0.7);
        s += path(`M${cx - 3},${T - 6.6} L${cx},${T - 9.4} L${cx + 3},${T - 6.6} L${cx},${T - 3} Z`, G, INK, 0.6) + `<circle cx="${cx}" cy="${T - 6.3}" r="1" fill="#A8322A"/>`;
        return s;
      }
      // 高髻步摇
      s += path(`M${cx - 10},${T - 8} C${cx - 14},${T - 20} ${cx - 9},${T - 31} ${cx + 1},${T - 31} C${cx + 11},${T - 31} ${cx + 13},${T - 19} ${cx + 9},${T - 8} Z`, H, INK, 1);
      s += strands(`M${cx - 7},${T - 9} C${cx - 10},${T - 20} ${cx - 5},${T - 28} ${cx + 1},${T - 28} M${cx - 3},${T - 9} C${cx - 5},${T - 19} ${cx - 1},${T - 25} ${cx + 3},${T - 25.5} M${cx + 2},${T - 9} C${cx + 1},${T - 18} ${cx + 5},${T - 22} ${cx + 8},${T - 21}`);
      s += part();
      s += path(`M${cx - 9.6},${T - 12} Q${cx},${T - 17} ${cx + 9.6},${T - 12} L${cx + 9.2},${T - 9} Q${cx},${T - 13.6} ${cx - 9.2},${T - 9} Z`, G, INK, 0.6);
      s += path(`M${cx + 5},${T - 18} L${cx + 19},${T - 23}`, 'none', G, 1.4) + drop(cx + 16.5, T - 22) + path(`M${cx - 6},${T - 19} L${cx - 17},${T - 23}`, 'none', G, 1.4) + `<circle cx="${cx - 17}" cy="${T - 23}" r="1.7" fill="#A8322A" stroke="${INK}" stroke-width=".4"/>`;
      return s;
    }
    case 'veil': { // 披巾：一方长巾从头顶垂到肩上，额前一串金叶
      const V = mix(L.robe, '#F4ECDA', 0.35);
      if (back) return path(`M${f2(cx - w - 4)},${T} C${f2(cx - w - 9)},${f2(E + 12)} ${f2(cx - w - 8)},${f2(g.C + 6)} ${f2(cx - w - 13)},${f2(g.C + 24)} L${f2(cx + w + 13)},${f2(g.C + 24)} C${f2(cx + w + 8)},${f2(g.C + 6)} ${f2(cx + w + 9)},${f2(E + 12)} ${f2(cx + w + 4)},${T} C${f2(cx + w + 1)},${T - 20} ${f2(cx - w - 1)},${T - 20} ${f2(cx - w - 4)},${T} Z`, V, INK, 1);
      s += path(`M${f2(cx - w - 3.6)},${f2(E + 3)} C${f2(cx - w - 5)},${T - 22} ${f2(cx + w + 5)},${T - 22} ${f2(cx + w + 3.6)},${f2(E + 3)} C${f2(cx + w + 0.6)},${T + 2} ${f2(cx + w * 0.6)},${T - 7} ${cx},${T - 7} C${f2(cx - w * 0.6)},${T - 7} ${f2(cx - w - 0.6)},${T + 2} ${f2(cx - w - 3.6)},${f2(E + 3)} Z`, V, INK, 1);
      s += path(`M${f2(cx - w * 0.9)},${T - 2} Q${cx},${T - 9} ${f2(cx + w * 0.9)},${T - 2}`, 'none', L.orn ?? '#C9A227', 1.5);
      for (let k = -4; k <= 4; k++) s += `<circle cx="${f2(cx + k * w * 0.2)}" cy="${f2(T - 3.6 + k * k * 0.16)}" r="1.25" fill="#D9B23A" stroke="${INK}" stroke-width=".35"/>`;
      s += path(`M${f2(cx - w - 4)},${f2(E + 6)} Q${f2(cx - w - 7)},${f2(g.C)} ${f2(cx - w - 8)},${f2(g.C + 14)} M${f2(cx + w + 4)},${f2(E + 6)} Q${f2(cx + w + 7)},${f2(g.C)} ${f2(cx + w + 8)},${f2(g.C + 14)}`, 'none', mix(V, INK, 0.45), 0.6);
      return s;
    }
    case 'fur': {
      if (back) {
        if (L.extras.includes('braid')) return both(path(`M${f2(cx + w + 1)},${f2(E)} Q${f2(cx + w + 4)},${f2(g.C)} ${f2(cx + w + 2)},${f2(g.C + 16)}`, 'none', L.hair, 3.2) + path(`M${f2(cx + w + 1.5)},${f2(E + 4)} l2,1.5 M${f2(cx + w + 2.8)},${f2(E + 12)} l2,1.5 M${f2(cx + w + 3)},${f2(g.C + 4)} l2,1.5`, 'none', INK, 0.5));
        return both(path(`M${f2(cx + w + 3)},${T + 2} L${f2(cx + w + 5)},${f2(E + 9)} L${f2(cx + w - 0.5)},${f2(E + 7)} Z`, '#6B4A35', INK, 0.8));
      }
      s += path(`M${f2(cx - w - 3)},${T + 2} C${f2(cx - w - 3)},${T - 21} ${f2(cx + w + 3)},${T - 21} ${f2(cx + w + 3)},${T + 2} Z`, '#6B4A35', INK, 1);
      let d = `M${f2(cx - w - 4)},${T + 4}`;
      for (let k = 0; k <= 12; k++) { const x = cx - w - 4 + ((2 * w + 8) * k) / 12; d += ` L${f2(x)},${f2(T - 2 - (k % 2) * 2 - Math.sin((k / 12) * Math.PI) * 3)}`; }
      d += ` L${f2(cx + w + 4)},${T + 4} Q${cx},${T + 1} ${f2(cx - w - 4)},${T + 4} Z`;
      s += path(d, '#B49A72', INK, 0.8);
      return s;
    }
    case 'kun': {
      if (back) return '';
      // 髡头：头顶剃光，两侧留发
      const dome = `M${f2(cx - w - 0.8)},${f2(E - 1)} C${f2(cx - w - 1.6)},${T - 13} ${f2(cx + w + 1.6)},${T - 13} ${f2(cx + w + 0.8)},${f2(E - 1)}`;
      s += path(`${dome} L${f2(cx + w - 1)},${f2(E - 8)} Q${cx},${f2(E - 11)} ${f2(cx - w + 1)},${f2(E - 8)} Z`, L.skin, 'none', 0); // 只盖住头顶，不压眉眼
      s += path(dome, 'none', INK, 0.9);
      s += path(`M${f2(cx - 6)},${T - 6} Q${cx},${T - 9} ${f2(cx + 6)},${T - 6}`, 'none', INK, 0.5, ' opacity=".4"');
      s += both(path(`M${f2(cx + w + 1)},${T - 2} Q${f2(cx + w + 3)},${f2(E + 2)} ${f2(cx + w + 0.5)},${f2(E + 5)} L${f2(cx + w - 1.5)},${f2(T + 2)} Z`, L.hair, INK, 0.6));
      return s;
    }
    case 'feather': {
      if (back) return path(`M${f2(cx - w - 1.5)},${T + 2} C${f2(cx - w - 5)},${f2(E + 8)} ${f2(cx - w - 3)},${f2(g.C)} ${f2(cx - w - 5)},${f2(g.C + 8)} L${f2(cx + w + 5)},${f2(g.C + 8)} C${f2(cx + w + 3)},${f2(g.C)} ${f2(cx + w + 5)},${f2(E + 8)} ${f2(cx + w + 1.5)},${T + 2} Z`, L.hair, INK, 0.8);
      const cols = ['#A8322A', '#C9A227', '#3E7A5E', '#A8322A', '#2F5E7A'];
      for (let k = -2; k <= 2; k++) {
        const x = cx + k * 5.5, top = T - 26 + Math.abs(k) * 4;
        s += path(`M${f2(x)},${T - 2} C${f2(x + k * 1.5 - 3.5)},${f2(top + 10)} ${f2(x + k * 2 - 2)},${f2(top)} ${f2(x + k * 2.2)},${f2(top - 2)} C${f2(x + k * 2 + 2)},${f2(top)} ${f2(x + k * 1.5 + 3.5)},${f2(top + 10)} ${f2(x)},${T - 2} Z`, cols[k + 2], INK, 0.7);
        s += path(`M${f2(x)},${T - 2} L${f2(x + k * 2.1)},${f2(top)}`, 'none', INK, 0.4);
      }
      s += hairCap(L, g);
      s += path(`M${f2(cx - w - 1.6)},${T + 1} Q${cx},${T - 4} ${f2(cx + w + 1.6)},${T + 1} L${f2(cx + w + 1.6)},${T + 4.6} Q${cx},${T - 0.4} ${f2(cx - w - 1.6)},${T + 4.6} Z`, '#A8322A', INK, 0.8);
      let d = '';
      for (let k = -3; k <= 3; k++) d += `M${f2(cx + k * 4)},${f2(T + 2.6 - (3 - Math.abs(k)) * 0.7)} l1,0 `;
      s += path(d, 'none', '#C9A227', 1.2);
      return s;
    }
    case 'zijin': {
      if (back) {
        // 雉翎：两根长翎向上向外弯
        let s2 = '';
        for (const side of [-1, 1]) {
          const d = `M${cx + side * 3},${T - 14} C${cx + side * 10},${T - 30} ${cx + side * 24},${T - 40} ${cx + side * 46},${T - 38}`;
          s2 += path(d, 'none', '#7A5A30', 2.6) + path(d, 'none', '#D9B860', 0.8);
          let b = '';
          for (let k = 1; k < 9; k++) {
            const t = k / 9, x = cx + side * (3 + t * 43), y = T - 14 - Math.sin(t * Math.PI * 0.75) * 26 - t * 4;
            b += `M${f2(x)},${f2(y)} l${f2(side * 1.5)},-2.4 M${f2(x)},${f2(y)} l${f2(-side * 0.6)},2.4 `;
          }
          s2 += path(b, 'none', '#5A4020', 0.6);
        }
        return s2;
      }
      s += `<circle cx="${cx}" cy="${T - 9}" r="5.4" fill="${L.hair}" stroke="${INK}" stroke-width="1"/>`;
      s += path(`M${cx - 9},${T - 7} L${cx - 8},${T - 17} L${cx - 4},${T - 13} L${cx},${T - 21} L${cx + 4},${T - 13} L${cx + 8},${T - 17} L${cx + 9},${T - 7} Z`, '#6E4A7E', '#C9A227', 1.1);
      s += `<circle cx="${cx}" cy="${T - 12}" r="1.8" fill="#A8322A" stroke="#C9A227" stroke-width=".6"/>`;
      s += path(`M${f2(cx - w - 1.4)},${T + 1} Q${cx},${T - 5} ${f2(cx + w + 1.4)},${T + 1} L${f2(cx + w + 1.4)},${T + 4} Q${cx},${T - 2} ${f2(cx - w - 1.4)},${T + 4} Z`, '#6E4A7E', '#C9A227', 0.8);
      return s;
    }
  }
  return s;
}

function bodySvg(L: Look, g: Geo) {
  const { cx, C } = g;
  const y0 = C + 7;
  const shoulders = `M2,140 C4,${y0 + 20} 16,${y0 + 4} ${cx - 10},${y0} L${cx + 10},${y0} C${84},${y0 + 4} 96,${y0 + 20} 98,140 Z`;
  let s = '';
  const robe = L.body === 'imperial' ? '#2A221C' : L.body === 'fur' ? '#7A5A3E' : L.body === 'crane' ? '#E2DCCD' : L.robe;
  s += path(shoulders, robe, INK, 1.3);
  // 衣褶
  s += path(`M20,140 Q22,${y0 + 22} 28,${y0 + 14} M80,140 Q78,${y0 + 22} 72,${y0 + 14}`, 'none', INK, 0.6, ' opacity=".5"');
  // 右肩阴影排线
  let h = '';
  for (let k = 0; k < 9; k++) h += `M${70 + k * 3},140 l8,-14 `;
  s += path(h, 'none', INK, 0.5, ' opacity=".28"');
  const collar = (c: string, edge: string) => path(`M${cx + 5.5},${y0 - 1} L${cx + 11},${y0 + 0.5} L${cx - 9},140 L${cx - 15},140 Z`, c, edge, 0.9) + path(`M${cx - 5.5},${y0 - 1} L${cx - 11},${y0 + 0.5} L${cx - 1},${y0 + 16} Z`, c, edge, 0.9);
  switch (L.body) {
    case 'robe': s += collar('#EDE5D3', INK); break;
    case 'crane': s += collar(INK, INK); break;
    case 'dao': s += collar(INK, INK); break;
    case 'imperial':
      s += collar('#A8322A', '#C9A227');
      s += path(`M22,${y0 + 18} c3,-4 8,-2 6,2 c-2,4 -7,2 -4,-2 M74,${y0 + 22} c-3,-4 -8,-2 -6,2 c2,4 7,2 4,-2`, 'none', '#C9A227', 0.9);
      break;
    case 'female':
      s += collar('#EDE5D3', INK);
      s += path(`M6,${y0 + 26} C20,${y0 + 6} 34,${y0 + 12} 40,140 M94,${y0 + 26} C80,${y0 + 6} 66,${y0 + 12} 60,140`, 'none', '#E7C9C0', 3) + path(`M6,${y0 + 26} C20,${y0 + 6} 34,${y0 + 12} 40,140 M94,${y0 + 26} C80,${y0 + 6} 66,${y0 + 12} 60,140`, 'none', INK, 0.4, ' opacity=".5"');
      break;
    case 'fur': {
      let d = `M${cx - 22},${y0 + 4}`;
      for (let k = 0; k <= 14; k++) d += ` L${f2(cx - 22 + (44 * k) / 14)},${f2(y0 + 4 + (k % 2 ? 4 : 0) + Math.sin((k / 14) * Math.PI) * 6)}`;
      d += ` L${cx + 22},${y0 + 4} C${cx + 14},${y0 - 3} ${cx - 14},${y0 - 3} ${cx - 22},${y0 + 4} Z`;
      s += path(d, mix(L.robe, '#B49A72', 0.6), INK, 0.8);
      break;
    }
    case 'armor': {
      const mc = L.helmColor && L.helmColor !== '#5D5852' ? L.helmColor : '#5D5852';
      // 胸甲
      s += path(`M${cx - 19},${y0 + 10} Q${cx},${y0 + 6} ${cx + 19},${y0 + 10} L${cx + 21},140 L${cx - 21},140 Z`, mc, INK, 1);
      let sc = '';
      for (let row = 0; row < 9; row++) {
        const y = y0 + 12 + row * 3.4;
        if (y > 138) break;
        const off = row % 2 ? 2 : 0;
        sc += `M${cx - 19 + off},${f2(y)}`;
        for (let x = cx - 19 + off; x < cx + 19; x += 4) sc += ` q2,2.6 4,0`;
        sc += ' ';
      }
      s += path(sc, 'none', INK, 0.45, ' opacity=".75"');
      // 护心镜
      s += `<circle cx="${cx}" cy="${y0 + 22}" r="4.6" fill="${mix(mc, PAPER, 0.35)}" stroke="${INK}" stroke-width=".9"/><circle cx="${cx - 1.2}" cy="${y0 + 20.8}" r="1.4" fill="${PAPER}" opacity=".6"/>`;
      // 披膊
      for (const side of [-1, 1]) {
        const x = cx + side * 26;
        let p = `M${x - 13},${y0 + 14} Q${x},${y0 + 1} ${x + 13},${y0 + 14} L${x + 11},${y0 + 24} Q${x},${y0 + 18} ${x - 11},${y0 + 24} Z`;
        s += path(p, mc, INK, 0.9);
        p = '';
        for (let r2 = 0; r2 < 3; r2++) { p += `M${x - 10},${y0 + 13 + r2 * 3.6}`; for (let k = 0; k < 5; k++) p += ' q2,2.4 4,0'; p += ' '; }
        s += path(p, 'none', INK, 0.4, ' opacity=".7"');
      }
      // 领巾
      s += path(`M${cx - 10},${y0 - 1} Q${cx},${y0 + 6} ${cx + 10},${y0 - 1} L${cx + 11},${y0 + 5} Q${cx},${y0 + 12} ${cx - 11},${y0 + 5} Z`, L.robe, INK, 0.8);
      break;
    }
  }
  return s;
}

function extrasSvg(L: Look, g: Geo) {
  const { cx, E, w } = g;
  let s = '';
  if (L.extras.includes('patch')) {
    const x = cx + w * 0.44;
    s += path(`M${f2(cx - w - 1)},${f2(E - 8)} L${f2(cx + w + 1)},${f2(E - 3)}`, 'none', INK, 0.9);
    s += `<ellipse cx="${f2(x)}" cy="${f2(E - 0.4)}" rx="4.6" ry="3.6" fill="${INK}"/>`;
  }
  if (L.extras.includes('paint')) s += both(path(`M${f2(cx + w * 0.35)},${f2(g.N - 1)} l5,1 M${f2(cx + w * 0.35)},${f2(g.N + 1.6)} l5,1`, 'none', '#A8322A', 1.1));
  if (L.extras.includes('earring')) s += both(`<circle cx="${f2(cx + w + 0.8)}" cy="${f2(E + 9)}" r="2.2" fill="none" stroke="#C9A227" stroke-width="1.1"/>`);
  if (L.extras.includes('fan')) {
    const hx = 33, hy = 128;
    s += path(`M${hx},${hy} L${hx + 2},140`, 'none', '#6B4A35', 2.2);
    s += path(`M${hx},${hy} C${hx - 16},${hy - 2} ${hx - 20},${hy - 22} ${hx - 10},${hy - 31} C${hx - 2},${hy - 36} ${hx + 10},${hy - 30} ${hx + 12},${hy - 21} C${hx + 12},${hy - 11} ${hx + 6},${hy - 3} ${hx},${hy} Z`, '#F2EEE4', INK, 1);
    let d = '';
    for (let k = 0; k < 7; k++) { const a = (-150 + k * 22) * Math.PI / 180; d += `M${hx},${hy} L${f2(hx + Math.cos(a) * 22)},${f2(hy + Math.sin(a) * 24)} `; }
    s += path(d, 'none', INK, 0.4, ' opacity=".55"');
  }
  return s;
}

function wrinkles(L: Look, g: Geo) {
  const { cx, N, M, T } = g;
  let s = '';
  if (L.age >= 45) s += both(path(`M${f2(cx + 3.6)},${f2(N + 1.2)} Q${f2(cx + 6.2)},${f2(M - 1)} ${f2(cx + 5.8)},${f2(M + 2.6)}`, 'none', INK, 0.55, ' opacity=".55"'));
  if (L.age >= 55) s += path(`M${cx - 7},${T + 6} Q${cx},${T + 4.6} ${cx + 7},${T + 6} M${cx - 5},${T + 8.6} Q${cx},${T + 7.4} ${cx + 5},${T + 8.6}`, 'none', INK, 0.45, ' opacity=".45"');
  return s;
}

function render(L: Look) {
  const g = geo(L);
  const { cx, w, E, T, C } = g;
  const face = faceD(g);
  let s = '';
  // 背景：宣纸、木纹、势力色的光环
  s += `<rect width="100" height="140" fill="#E6DAC0"/>`;
  s += `<circle cx="50" cy="${T + 14}" r="38" fill="${L.halo}" opacity=".26"/>`;
  let gr = '';
  for (let k = 0; k < 7; k++) gr += `M0,${12 + k * 19} q25,${k % 2 ? 3 : -3} 50,0 t50,0 `;
  s += path(gr, 'none', INK, 0.5, ' opacity=".09"');
  s += hatSvg(L, g, true);
  s += bodySvg(L, g);
  // 脖子
  s += path(`M${cx - 6.5},${C - 6} L${cx - 7},${C + 9} Q${cx},${C + 12} ${cx + 7},${C + 9} L${cx + 6.5},${C - 6} Z`, L.skin, INK, 0.9);
  s += path(`M${cx - 5},${C + 2} l9,-3 M${cx - 5},${C + 5} l10,-3`, 'none', INK, 0.5, ' opacity=".35"');
  if (L.body === 'armor') s += path(`M${cx - 10},${C + 6} Q${cx},${C + 13} ${cx + 10},${C + 6} L${cx + 11},${C + 12} Q${cx},${C + 19} ${cx - 11},${C + 12} Z`, L.robe, INK, 0.8);
  // 耳
  const big = L.extras.includes('bigears');
  s += both(`<ellipse cx="${f2(cx + w + 0.4)}" cy="${f2(E + (big ? 6 : 3.5))}" rx="2.8" ry="${big ? 9.5 : 5.6}" fill="${L.skin}" stroke="${INK}" stroke-width=".9"/>` + path(`M${f2(cx + w + 0.8)},${f2(E + (big ? 1 : 1))} q1.4,3 0,${big ? 9 : 5}`, 'none', INK, 0.5, ' opacity=".6"'));
  // 脸
  s += path(face, L.skin, INK, 1.3);
  // 木刻排线：脸右侧阴影
  s += `<clipPath id="fc"><path d="${face}"/></clipPath>`;
  let hz = '';
  for (let k = 0; k < 9; k++) hz += `M${f2(cx + w * 0.5 + k * 2.1)},${C + 2} l14,-30 `;
  s += `<g clip-path="url(#fc)">${path(hz, 'none', INK, 0.5, ' opacity=".22"')}${path(`M${cx - w},${C - 3} Q${cx},${C + 6} ${cx + w},${C - 3}`, 'none', INK, 3, ' opacity=".08"')}</g>`;
  if (L.hat !== 'kun' && L.hat !== 'feather' && L.hat !== 'bun') s += hairCap(L, g);
  s += wrinkles(L, g);
  // 眉眼
  const ex = w * 0.44;
  const ec = L.eyeColor ?? INK;
  const old = L.age >= 50;
  s += eyeSvg(L.eye, cx + ex, E, ec, old) + mirror(eyeSvg(L.eye, cx + ex, E, ec, old));
  s += browSvg(L.brow, cx + ex, E, L.hair) + mirror(browSvg(L.brow, cx + ex, E, L.hair));
  s += noseSvg(L.nose, g);
  if (L.mouth === 'female') s += both(`<ellipse cx="${f2(cx + w * 0.55)}" cy="${f2(g.N + 2)}" rx="3" ry="1.6" fill="#D98A7A" opacity=".35"/>`);
  s += mouthSvg(L, g);
  s += beardSvg(L, g);
  s += hatSvg(L, g, false);
  s += extrasSvg(L, g);
  return s;
}

const cache = new Map<string, string>();
/** 画像的 data URI。head=true 时只取头部（用于小头像） */
function portraitUri(L: Look, head = false) {
  const key = JSON.stringify(L) + head;
  const hit = cache.get(key);
  if (hit) return hit;
  const body = render(L);
  const svg = head
    ? `<svg xmlns="http://www.w3.org/2000/svg" viewBox="19 ${L.hat === 'helmet' || L.hat === 'yuanyou' || L.hat === 'mian' || L.hat === 'feather' || L.hat === 'zijin' ? 19 : 24} 62 62">${body}</svg>`
    : `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 140">${body}<rect x="1" y="1" width="98" height="138" fill="none" stroke="${INK}" stroke-width="2.4"/></svg>`;
  const uri = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  if (cache.size > 600) cache.delete(cache.keys().next().value!);
  cache.set(key, uri);
  return uri;
}

/** 立绘的文件名：过客后来投到帐下，仍用他那张脸；无名之辈用通用立绘 */
const PAINTED = new Set<string>(ART_IDS);
const generic = (f: string) => 'gen_' + f;
export const artId = (st: GameState, ch: Character) => VISITOR[ch.name]?.id ?? (nameless(ch) ? generic(genFace(st, ch)!) : PAINTED.has(ch.id) ? ch.id : LENT_FACE[ch.id] ?? (ch.sex === 'f' ? generic(ladyFace(st, ch)) : ch.id));
/** 程序画的像：没有立绘，或立绘载入失败（比如单独打开 HTML、没带 portraits 文件夹）时用 */
export const drawnFace = (st: GameState, ch: Character, head = false) => portraitUri(lookOf(st, ch), head);

// —— 外貌说明（给自己生成正式立绘时参考） ——
const ZH: Record<string, string> = {
  oval: '鹅蛋脸', long: '长脸', square: '方脸', round: '圆脸', fat: '胖脸',
  almond: '杏眼', phoenix: '丹凤眼', round_e: '环眼', narrow: '细长眼', calm: '垂目', female: '秀目',
  normal: '剑眉', fierce: '浓眉倒竖', silk: '卧蚕眉', thin: '细眉', flat: '一字粗眉',
  none: '无须', mous: '八字胡', goatee: '山羊须', short: '短须', long_b: '长髯', bristle: '虬髯', full: '络腮胡',
  jinxian: '进贤冠', yuanyou: '远游冠', mian: '冕旒', wuguan: '武弁大冠', helmet: '兜鍪（红缨）', lunjin: '纶巾', ze: '帻', yellow: '黄巾', dao: '道冠', topknot: '总发', bun: '高髻步摇', veil: '披巾金叶', fur: '皮帽', kun: '髡头', feather: '羽冠', zijin: '紫金冠插雉翎',
  robe: '交领袍', armor: '鱼鳞甲', fur_b: '皮袍毛领', imperial: '玄衣纁裳', dao_b: '道袍', female_b: '襦裙披帛', crane: '鹤氅',
  fan: '羽扇', patch: '眼罩', earring: '金耳环', paint: '面纹', bigears: '两耳垂肩', braid: '发辫', eunuch: '貂蝉冠饰', feather_x: '帽插羽毛',
};
const EN: Record<string, string> = {
  oval: 'oval face', long: 'long face', square: 'square jaw', round: 'round face', fat: 'heavy fleshy face',
  almond: 'almond eyes', phoenix: 'upswept phoenix eyes', round_e: 'large round glaring eyes', narrow: 'narrow eyes', calm: 'calm half-lidded eyes', female: 'graceful eyes',
  normal: 'straight brows', fierce: 'thick angry brows', silk: 'thick silkworm brows', thin: 'thin brows', flat: 'heavy straight brows',
  none: 'clean-shaven', mous: 'thin mustache', goatee: 'goatee', short: 'short beard', long_b: 'very long flowing beard', bristle: 'bristly tiger whiskers', full: 'full beard',
  jinxian: 'Han scholar-official cap', yuanyou: 'tall noble crown', mian: 'imperial mianguan crown with bead tassels', wuguan: 'Han military cap with pheasant feather', helmet: 'iron helmet with red plume', lunjin: 'silk scarf cap', ze: 'cloth headwrap', yellow: 'yellow headband', dao: 'small Taoist crown', topknot: 'hair in a topknot', bun: 'high hair bun with dangling hairpins', veil: 'long veil with gold leaves on the brow', fur: 'fur hat', kun: 'shaved crown with side locks', feather: 'tribal feather crown', zijin: 'purple-gold crown with two long pheasant tail feathers',
  robe: 'cross-collared robe', armor: 'lamellar armor', fur_b: 'leather robe with fur collar', imperial: 'black imperial robe with red trim', dao_b: 'Taoist robe', female_b: 'Han dress with silk shawl', crane: 'white crane-feather cloak',
  fan: 'holding a white feather fan', patch: 'eye patch over left eye', earring: 'gold earrings', paint: 'red face paint', bigears: 'very long earlobes', braid: 'braids', eunuch: 'eunuch court ornament', feather_x: 'feather in cap',
};
const key = (L: Look) => ({
  beard: L.beard === 'long' ? 'long_b' : L.beard,
  ex: L.extras.map((e) => (e === 'feather' ? 'feather_x' : e)),
  eye: L.eye === 'round' ? 'round_e' : L.eye,
  body: L.body === 'fur' ? 'fur_b' : L.body === 'dao' ? 'dao_b' : L.body === 'female' ? 'female_b' : L.body,
});
export function describeLook(L: Look) {
  const k = key(L);
  const fem = L.mouth === 'female';
  const green = L.hat === 'ze' && L.hatColor === '#3E6B4A';
  const zh = [ZH[L.face], L.skin === '#B5452E' ? '面如重枣' : L.skin < '#B0' ? '面色黝黑' : '', ZH[k.eye], L.eyeColor ? '碧眼' : '', ZH[L.brow], fem ? '' : L.beard === 'none' && L.mous ? '八字胡' : ZH[k.beard] + (L.mous && L.beard !== 'mous' && L.beard !== 'none' ? '、八字胡' : ''), L.beardColor === '#6A3F78' ? '紫髯' : L.hair === '#D2CDC3' ? '须发皆白' : L.hair === '#7A746C' ? '须发斑白' : '', green ? '绿巾' : ZH[L.hat], ZH[k.body], ...k.ex.map((e) => ZH[e] ?? '')].filter(Boolean).join('、');
  const en = [EN[L.face], L.skin === '#B5452E' ? 'deep red complexion' : L.skin < '#B0' ? 'dark weathered skin' : '', EN[k.eye], L.eyeColor ? 'green eyes' : '', EN[L.brow], fem ? '' : L.beard === 'none' && L.mous ? EN.mous : EN[k.beard], L.beardColor === '#6A3F78' ? 'purple-tinged beard' : L.hair === '#D2CDC3' ? 'white hair and beard' : L.hair === '#7A746C' ? 'graying hair' : '', green ? 'green headwrap' : EN[L.hat], EN[k.body], ...k.ex.map((e) => EN[e] ?? '')].filter(Boolean).join(', ');
  return { zh, en };
}
