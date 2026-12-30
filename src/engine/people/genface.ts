// 无名之辈的脸：主公的儿子四张脸，每张分少年、壮年、老年；举荐来的文士武人十张；外族首领、小帅按族类各有一两张。
// 分到哪张脸就一直是哪张（记在 ch.art），只有主公家的子弟会随年纪换图。
import { TRIBE } from '../../data/tribes';
import type { Character, GameState } from '../core/types';
import { ageOf } from '../core/util';
import { temperOf } from './ties';

/** 名册上没有、由 genChar 生出来的人 */
export const nameless = (ch: Character) => /^(g\d+$|nv[a-z]_|zgh_|qi_)/.test(ch.id);
/** 女子的脸：中原四张（温雅、英武、才学、骄贵），各分青年和年长；外族按地方各一张 */
const NV: Record<string, string> = { hao: 'nv2', gang: 'nv2', jing: 'nv3', ji: 'nv3', ming: 'nv4', tan: 'nv4', yuan: 'nv1', yi: 'nv1' };
const NV_KIND: Record<string, string> = { qi: 'qi', qiang: 'qi', di: 'qi', xi: 'xi', dong: 'dong', nan: 'nan', man: 'nan', yue: 'nan', zhu: 'zhu', qin: 'qin', wo: 'wo' };

/** 族 → [小帅的脸, 首领的脸] */
const TRIBE_FACE: Record<string, [string, string]> = {
  gaogouli: ['dong1', 'dong1'], fuyu: ['dong1', 'dong1'], wuhu: ['man', 'man'],
};
const KIND_FACE: Record<string, [string, string]> = {
  qi: ['qi1', 'qi2'], qiang: ['qiang', 'qiang'], di: ['qiang', 'qiang'], man: ['man', 'man'], yue: ['yue', 'yue'], xi: ['xi1', 'xi2'], wo: ['wo', 'wo'], nan: ['nan', 'nan'], dong: ['dong1', 'dong1'], zhu: ['zhu1', 'zhu1'], qin: ['qin1', 'qin1'],
};
/** 海外诸国按风土分：[打仗的脸, 办事的脸, 女子的脸]。*/
const CULT_FACE: Record<string, [war: string[], wit: string[], lady: string]> = {
  rome: [['rm1', 'rm3', 'qin2'], ['rm2', 'rm3', 'qin2'], 'rome'], pers: [['pa1', 'qin1'], ['pa2', 'qin1'], 'qin'],
  arab: [['ara1', 'qin1'], ['scr1', 'qin1'], 'ara'], ger: [['ger1'], ['ger1'], 'ger'],
  ind: [['in1', 'zhu2'], ['in2', 'zhu2'], 'zhu'], tam: [['tam1', 'zhu2'], ['in2', 'zhu2'], 'zhu'], kush: [['ku1', 'zhu1'], ['zhu1', 'ku1'], 'zhu'],
};
/** 同一风土里另有长相的几家 */
const LAND_FACE: Record<string, [war: string[], wit: string[], lady: string]> = {
  akesumu: [['aks1'], ['aks1'], 'aks'], kushi: [['aks1'], ['aks1'], 'aks'], sarmat: [['sar1'], ['sar1'], 'ger'],
  silu: [['kor1', 'dong2'], ['dong2'], 'dong'], baiji: [['kor1', 'dong2'], ['dong2'], 'dong'], gouye: [['kor1', 'dong2'], ['dong2'], 'dong'], han3: [['kor1', 'dong2'], ['dong2'], 'dong'],
};
const farFace = (t: string) => LAND_FACE[t] ?? CULT_FACE[TRIBE[t]?.cult ?? ''];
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

/** 女子的通用立绘：嫁来的、海外的看风土，中原的看脾气和本事，过了四十换年长的那张 */
export function ladyFace(st: GameState, ch: Character): string {
  const t = ch.kinFac && TRIBE[ch.kinFac] ? ch.kinFac : !ch.house && TRIBE[ch.fac]?.cult ? ch.fac : undefined;
  // 海东各家的夫人，过了四十换年长的那张
  const sea = t && (TRIBE[t].cult === 'wa' || TRIBE[t].cult === 'kor') && ageOf(st, ch) >= 40;
  return t ? 'nv_' + (sea ? 'wo2' : farFace(t)?.[2] ?? NV_KIND[TRIBE[t].kind] ?? 'qi') : `${ch.war >= 12 ? 'nv2' : ch.wit >= 15 ? 'nv3' : NV[temperOf(ch)]}_${ageOf(st, ch) < 40 ? 'b' : 'c'}`;
}

/** 此人该用哪张通用立绘（文件名去掉 gen_）；不是无名之辈返回 undefined */
export function genFace(st: GameState, ch: Character): string | undefined {
  if (!nameless(ch)) return undefined;
  if (ch.sex === 'f') return ladyFace(st, ch);
  let b = base(ch.art);
  if (!b) {
    const wu = ch.war >= 13 && ch.war >= ch.wit;
    const t = TRIBE_BY_NAME.get(ch.name) ?? (TRIBE[ch.fac] ? ch.fac : ch.hint && TRIBE[ch.hint] ? ch.hint : undefined);
    const far = t && farFace(t);
    if (far) b = pick(far[ch.war >= ch.wit ? 0 : 1], st.chars.filter((c) => c.id !== ch.id && c.fac === ch.fac && c.status === 'active' && nameless(c)).map((c) => base(c.art)), ch.id + ch.name);
    else if (t) b = (TRIBE_FACE[t] ?? KIND_FACE[TRIBE[t].kind])[ch.name === TRIBE[t].chief ? 1 : 0];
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
