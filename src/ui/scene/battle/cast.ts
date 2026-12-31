// 战斗画面的排场：按战报里两边的兵种和人数挑小人、定人数，摆到沙盘上。
import { CORPS_BY } from '../../../data/corps';
import type { BattleReport, GameState, Ranks } from '../../../engine/core/types';
import { troopArt, unitArt } from '../../art/unitart';
import { seeded } from '../layout';
import { Field, GATE, type Host, type Kind, type Man, WALL } from './field';
import { MEN } from './men.gen';

/** 马头朝后、回身射箭的几种：张弓时要掉过头来 */
export const PARTHIAN = new Set(['nomad_elite', 'pers_arc', 'arab_cav']);
/** 图里画的是船、是步行的，上阵时借寻常骑兵、步兵的样子 */
const SWAP: Record<string, string> = { nan_elite: 'nan_inf', xiliang: 'han_cav' };
/** 城上步行的主将用谁的样子：按国风 */
const LORD: Record<string, string> = { han: 'jiefan', rome: 'rome_elite', pers: 'kush_inf', kush: 'kush_inf', ind: 'tam_elite', tam: 'tam_elite', ger: 'ger_elite', arab: 'arab_inf', kor: 'xi_elite', wa: 'wa_inf', nan: 'danyang', nomad: 'nomad_inf', xi: 'xi_elite' };
const kindOf = (art: string): string => art.split('_')[0];
/** 一个人站着多宽（横向单位） */
const wide = (art: string) => { const f = MEN[art]; return Math.max(3.4, Math.min(11, (f[2] / f[5]) * 6.4)); };
/** 图里是骑着马的 */
const mounted = (art: string) => { const f = MEN[art]; return f[3] > f[5] * 1.25; };
/** 人数（营）→ 画几个小人：人多的一方看得出多，又不至于挤满 */
const figures = (n: number) => Math.max(6, Math.min(30, Math.round(5 + 4 * Math.sqrt(Math.max(0, n)))));

function man(F: Field, art: string, kind: Kind, side: 0 | 1): Man {
  return { art, kind, side, wide: wide(art), x: side ? 108 : -8, z: 0.5, up: 0, face: side ? -1 : 1, pose: 'idle', ph: F.rnd() * 10, gait: 0, a: 1, show: 1, dead: -1, shot: 9 };
}
/** 每样兵各出几个小人 */
function pick(fac: string, ranks: Ranks, total: number): { art: string; kind: Kind }[] {
  const all = ranks.reduce((s, [, n]) => s + n, 0) || 1, out: { art: string; kind: Kind }[] = [];
  for (const [k, n] of ranks) {
    const c = CORPS_BY[k], u = (c?.u ?? k) as 'inf' | 'arc' | 'cav', id = (c ? unitArt(c, fac) : troopArt(fac, u)) ?? `han_${u}`, art = MEN[id] ? SWAP[id] ?? id : `han_${u}`;
    const looks = [art, `${art}_2`, `${art}_3`].filter((x) => MEN[x] && x !== 'han_arc_2');
    let left = Math.max(1, Math.round((n / all) * total));
    for (let i = 0; left > 0; i++) { const a = looks[i % looks.length], per = Math.min(3, MEN[a][6]); out.push({ art: a, kind: u }); left -= per; }
  }
  return out;
}

export interface Bill { f: string; n: number; ranks: Ranks }
/** 旧档没记兵种的，按寻常的比例排 */
const usual = (n: number): Ranks => [['inf', n * 0.6], ['arc', n * 0.3], ['cav', n * 0.1]];

/** 照一场仗的战报摆好沙盘。两边折损多少，按比例折成要倒下几个 */
export function muster(st: GameState, b: BattleReport, hear: ConstructorParameters<typeof Field>[1]): { F: Field; down: [number, number] } {
  const T = b.tac!, F = new Field(`${b.county}${b.att.fac}${Math.round(b.d * 1e4)}${st.t0}`, hear), rnd = seeded(b.county), field = T.acts ? T.acts[1] === 'host' : !b.garrison;
  const fill = (H: Host, bill: Bill) => {
    const side = H.side, L = pick(bill.f, bill.ranks, figures(bill.n)).map((x) => man(F, x.art, x.kind, side)), horse = troopArt(bill.f, 'cav') ?? 'han_cav';
    if (side ? T.genD : T.genA) { H.gen = man(F, horse === 'han_cav' && !side ? 'hubaoqi' : SWAP[horse] ?? horse, 'gen', side); if (PARTHIAN.has(H.gen.art)) H.gen.art = 'nomad_cav'; }
    H.men = L;
  };
  fill(F.A, { f: b.att.fac, n: b.att.n, ranks: T.ranks?.[0] ?? usual(b.att.n) });
  fill(F.D, { f: b.def.fac, n: b.def.n, ranks: T.ranks?.[1] ?? usual(b.def.n) });
  if (F.D.gen) { const l = man(F, LORD[kindOf(troopArt(b.def.fac, 'inf') ?? 'han_inf')] ?? 'jiefan', 'gen', 1); l.x = GATE; l.z = 0.02; l.up = 1; F.D.lord = l; }
  // 守方：弓手先上城，有大军的留六成在城下；只有守备的全在城上，站不下的藏在城里
  const D = F.D.men.sort((x, y) => ['arc', 'inf', 'cav'].indexOf(x.kind) - ['arc', 'inf', 'cav'].indexOf(y.kind)), up = Math.min(field ? Math.max(4, Math.round(D.length * 0.36)) : 9, D.length);
  let x = WALL + 1.5, on = 0;
  D.forEach((m) => { if (on < up && m.kind !== 'cav' && !mounted(m.art) && x < 99) { on++; m.x = x; m.z = 0.02; m.up = 1; x += Math.max(3.3, m.wide * 0.8) + rnd() * 0.8 + (Math.abs(x - GATE + 2) < 2.5 ? 3.5 : 0); } else { m.x = GATE; m.z = 0.1; m.a = m.show = 0; } });
  if (F.D.gen) F.D.gen.a = F.D.gen.show = 0;
  F.D.flag = { show: 1, a: 1, x: GATE - 8, z: 0, up: 1, down: 0 }; F.A.flag.x = -12;
  // 折损：画得比实数重一点，不然看不出来
  const part = (loss: number, n: number) => (loss <= 0 ? 0 : Math.max(0.08, Math.min(0.6, (loss / Math.max(0.1, n)) * 2.4)));
  return { F, down: [Math.round(F.A.men.length * part(T.lossA, b.att.n)), Math.round(D.length * part(T.lossD, b.def.n))] };
}
