// 战斗画面开演前的准备：载图、认旗号、搭好天地和城。
import type { BattleReport, County, GameState } from '../../../engine/core/types';
import { char, facName, surnameOf } from '../../../engine/core/util';
import { EN } from '../../../i18n/lang';
import { initial } from '../../../i18n/tr';
import { regionArt } from '../../art/cityart';
import { styleOf } from '../layout';
import type { Pic, Place } from './craft';
import { build, type Side, type Stage } from './draw';

const bank = new Map<string, Promise<Pic | undefined>>();
/** 载一张图，先解成点阵，头一帧才不会顿一下；载不到的当没有 */
function picture(src: string) {
  let w = bank.get(src);
  if (!w) {
    w = new Promise<Pic | undefined>((ok) => { const im = new Image(); im.onload = () => { createImageBitmap(im).then(ok, () => ok(im)); }; im.onerror = () => { bank.delete(src); ok(undefined); }; im.src = src; });
    bank.set(src, w);
  }
  return w;
}
/** 先把小人图集载好，等仗打完就能开演 */
export const warm = () => { void picture('unit/men.webp'); void picture('tiles/life.webp'); };

/** 网慢，等过这么久就不等了：只演文字 */
const late = (ms: number) => new Promise<undefined>((ok) => { setTimeout(() => ok(undefined), ms); });

/** 帅旗上写什么：主将的姓；没有主将写这一家的头一个字 */
const flagOf = (st: GameState, gen: string | undefined, f: string): Side => {
  const g = char(st, gen);
  return { color: st.facs[f]?.color ?? '#8A7F68', name: g ? (EN ? initial(g.name) : surnameOf(g.name).slice(0, 1)) : initial(f === 'none' ? '守' : facName(st, f)) };
};

/** 这一仗的天地和两边的旗号。图还没载好就等；连小人都载不到的返回 undefined，只演文字 */
export async function mount(st: GameState, b: BattleReport, c: County, w: number, h: number, turn = st.turn): Promise<{ stage: Stage; sides: [Side, Side] } | undefined> {
  const T = b.tac!, sides: [Side, Side] = [flagOf(st, T.genA, b.att.fac), flagOf(st, T.genD, b.def.fac)], far = regionArt(c), font = getComputedStyle(document.documentElement).getPropertyValue('--brush') || 'serif';
  const [men, life, pic] = await Promise.all([Promise.race([picture('unit/men.webp'), late(6000)]), picture('tiles/life.webp'), far ? picture(far) : undefined, document.fonts?.load(`40px ${font}`, sides[0].name + sides[1].name).catch(() => {})]);
  if (!men) return undefined;
  const season = (turn - 1) % 4, P: Place = { terrain: c.terrain, season, snow: T.acts ? T.acts[0].startsWith('snow') || (season === 3 && c.lat > 33) : season === 3 && c.lat > 33, south: styleOf(c) === 'han' && c.lat < 30.5, style: styleOf(c), walls: c.blds.walls ?? 0, seed: c.id };
  return { stage: build(w, h, P, { men, life, far: pic }, font), sides };
}
