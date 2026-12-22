// 无名之辈的脸：主公的儿子四张脸，每张分少年、壮年、老年；举荐来的文士武人十张；外族首领、小帅按族类各有一两张。
// 分到哪张脸就一直是哪张（记在 ch.art），只有主公家的子弟会随年纪换图。
import { TRIBE } from '../data/tribes';
import type { Character, GameState } from './types';
import { ageOf } from './util';

/** 名册上没有、由 genChar 生出来的人 */
export const nameless = (ch: Character) => /^g\d+$/.test(ch.id);

/** 族 → [小帅的脸, 首领的脸] */
const TRIBE_FACE: Record<string, [string, string]> = {
  gaogouli: ['dong1', 'dong1'], fuyu: ['dong1', 'dong1'], han3: ['dong2', 'dong2'], wuhu: ['man', 'man'],
  guishuang: ['zhu1', 'zhu1'], tianzhu: ['zhu2', 'zhu2'], anxi: ['qin1', 'qin1'], daqin: ['qin2', 'qin2'],
};
const KIND_FACE: Record<string, [string, string]> = {
  qi: ['qi1', 'qi2'], qiang: ['qiang', 'qiang'], di: ['qiang', 'qiang'], man: ['man', 'man'], yue: ['yue', 'yue'], xi: ['xi1', 'xi2'], wo: ['wo', 'wo'], nan: ['nan', 'nan'], dong: ['dong1', 'dong1'], zhu: ['zhu1', 'zhu1'], qin: ['qin1', 'qin1'],
};
const TRIBE_BY_NAME = new Map(Object.values(TRIBE).flatMap((d) => [[d.chief, d.id], [d.minor, d.id], [`${d.name}侍子`, d.id]] as [string, string][]));

const SONS = ['zi1', 'zi2', 'zi3', 'zi4'], WEN = ['wen1', 'wen2', 'wen3', 'wen4', 'wen5', 'wen6'], WU = ['wu1', 'wu2', 'wu3', 'wu4'];
const NOTE: [RegExp, string][] = [[/^寒门书生/, 'wen1'], [/^贵游/, 'wen2'], [/^竹林/, 'wen4']];

function hash(s: string) { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return h; }
/** 从 pool 里挑同伴中用得最少的一张；一样少就按名字定，每次都一样 */
function pick(pool: string[], used: string[], seed: string) {
  const n = (f: string) => used.filter((u) => u === f).length, h = hash(seed) % pool.length;
  return pool.map((_, i) => pool[(i + h) % pool.length]).reduce((a, b) => (n(b) < n(a) ? b : a));
}
const base = (art?: string) => (art ?? '').split('_')[0];
const stage = (age: number) => (age < 22 ? 'a' : age < 46 ? 'b' : 'c');

/** 此人该用哪张通用立绘（文件名去掉 gen_）；不是无名之辈返回 undefined */
export function genFace(st: GameState, ch: Character): string | undefined {
  if (!nameless(ch)) return undefined;
  let b = base(ch.art);
  if (!b) {
    const wu = ch.war >= 13 && ch.war >= ch.wit;
    const t = TRIBE_BY_NAME.get(ch.name) ?? (TRIBE[ch.fac] ? ch.fac : ch.hint && TRIBE[ch.hint] ? ch.hint : undefined);
    if (t) b = (TRIBE_FACE[t] ?? KIND_FACE[TRIBE[t].kind])[ch.name === TRIBE[t].chief ? 1 : 0];
    else if (ch.father || /宗族|宗亲|幼主|功臣之后/.test(ch.note ?? '')) {
      const kin = st.chars.filter((c) => c.id !== ch.id && nameless(c) && ch.father && (c.father === ch.father || c.id === ch.father)).map((c) => base(c.art));
      // zi2 是武人相：好武的先用；别的兄弟等另三张都有人了才用它
      const mild = SONS.filter((x) => x !== 'zi2');
      b = wu && !kin.includes('zi2') ? 'zi2' : pick(mild.every((x) => kin.includes(x)) ? SONS : mild, kin, ch.father ?? ch.id);
    } else {
      const peers = st.chars.filter((c) => c.id !== ch.id && c.fac === ch.fac && c.status === 'active' && nameless(c)).map((c) => base(c.art));
      const old = ageOf(st, ch) >= 32, pool = (wu ? WU : WEN).filter((f) => (f !== 'wen3' && f !== 'wu2') || old);
      b = NOTE.find(([r]) => r.test(ch.note ?? ''))?.[1] ?? pick(pool, peers, ch.id + ch.name);
    }
  }
  // 人死了，脸停在最后那个年纪
  if (!b.startsWith('zi')) return b;
  return ch.status === 'dead' && ch.art ? ch.art : `${b}_${stage(ageOf(st, ch))}`;
}

/** 每季末：给新来的无名之辈定下脸，子弟长大了换图 */
export function keepFaces(st: GameState) {
  for (const c of st.chars) if (nameless(c) && (c.status !== 'dead' || !c.art)) c.art = genFace(st, c);
}
