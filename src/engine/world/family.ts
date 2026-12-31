// 家里人的查问：谁是谁的妻儿、谁能嗣位。只读不写；成亲生子见 home.ts，生死继承见 life.ts。
import { CLAN_ALIAS, surnameOf } from '../core/estdata';
import type { Character, FacId, GameState } from '../core/types';
import { char, yearOf } from '../core/util';

export function heirCandidates(st: GameState, f: FacId, rulerId: string): Character[] {
  const F = st.facs[f];
  const ok = (c: Character | undefined) => !!c && c.status === 'active' && c.fac === f && c.id !== rulerId;
  const out: Character[] = [];
  const h = char(st, F.heir);
  if (ok(h) || (h && isF(h) && h.status === 'home' && h.fac === f)) out.push(h!);
  const ruler = char(st, rulerId);
  // 名册过一遍，把有份的挑出来：亲生的、未成年的（五岁以上也能嗣位，由重臣辅政）、过继的、兄弟
  const year = yearOf(st.turn), dad = ruler?.father, blood: Character[] = [], kids: Character[] = [], adopted: Character[] = [], brothers: Character[] = [];
  for (const c of st.chars) {
    const mine = c.father === rulerId || c.mother === rulerId, bro = !!dad && c.father === dad;
    if (!mine && !bro && c.adopted !== rulerId) continue;
    const on = ok(c);
    if (mine && (on || (c.status === 'home' && c.fac === f))) blood.push(c);
    if (c.status === 'unborn' && !isF(c) && c.father === rulerId && c.born <= year - 5) kids.push(c);
    if (on && c.adopted === rulerId) adopted.push(c);
    if (on && bro) brothers.push(c);
  }
  // 嫡出在前，其余按长幼；父系无人，才轮到女儿
  const old = (a: Character, b: Character) => a.born - b.born, main = blood.length > 1 ? mainWife(st, rulerId)?.id : undefined;
  const line = (a: Character, b: Character) => (b.mother && b.mother === main ? 1 : 0) - (a.mother && a.mother === main ? 1 : 0) || old(a, b);
  const sons = blood.filter((c) => !isF(c)).sort(line), daughters = blood.filter((c) => isF(c)).sort(old);
  kids.sort(old); adopted.sort(old); brothers.sort(old);
  for (const c of [...sons, ...kids, ...adopted, ...brothers, ...daughters]) if (!out.includes(c)) out.push(c);
  return out;
}
/** 是不是这位主公的宗亲：父子兄弟、翁婿、义子，或同出一族 */
export function isKin(st: GameState, ch: Character, rulerId: string): boolean {
  const R0 = char(st, rulerId);
  if (!R0 || R0.id === ch.id) return false;
  if (ch.father === R0.id || R0.father === ch.id || (!!ch.father && ch.father === R0.father)) return true;
  if (ch.inlaw === R0.id || ch.adopted === R0.id) return true;
  const a = surnameOf(ch.name), b = surnameOf(R0.name);
  return a === b || !!CLAN_ALIAS[b]?.includes(a);
}
export const isF = (c: Character | undefined) => c?.sex === 'f';
export const living = (c: Character | undefined): c is Character => !!c && c.status !== 'dead' && c.status !== 'unborn';
export const wivesOf = (st: GameState, id: string) => st.chars.filter((c) => c.spouse === id && living(c)).sort((a, b) => (a.rank === 'wife' ? 0 : 1) - (b.rank === 'wife' ? 0 : 1) || (a.wedAt ?? 0) - (b.wedAt ?? 0));
export const mainWife = (st: GameState, id: string) => st.chars.find((c) => c.spouse === id && c.rank === 'wife' && living(c));
/** 另一半：女子是夫君，男子是正室（没有正室就取侧室） */
export const mateOf = (st: GameState, c: Character) => (isF(c) ? [char(st, c.spouse)].find(living) : wivesOf(st, c.id)[0]);
