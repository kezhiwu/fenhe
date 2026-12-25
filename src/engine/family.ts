// 家里人的查问：谁是谁的妻儿、谁能嗣位。只读不写；成亲生子见 home.ts，生死继承见 life.ts。
import type { Character, FacId, GameState } from './types';
import { char, yearOf } from './util';

export function heirCandidates(st: GameState, f: FacId, rulerId: string): Character[] {
  const F = st.facs[f];
  const ok = (c: Character | undefined) => !!c && c.status === 'active' && c.fac === f && c.id !== rulerId;
  const out: Character[] = [];
  const h = char(st, F.heir);
  if (ok(h) || (h && isF(h) && h.status === 'home' && h.fac === f)) out.push(h!);
  const ruler = char(st, rulerId);
  // 嫡出在前，其余按长幼；父系无人，才轮到女儿
  const main = mainWife(st, rulerId)?.id, line = (a: Character, b: Character) => (b.mother && b.mother === main ? 1 : 0) - (a.mother && a.mother === main ? 1 : 0) || a.born - b.born;
  const blood = st.chars.filter((c) => (ok(c) || (c.status === 'home' && c.fac === f)) && (c.father === rulerId || c.mother === rulerId));
  const sons = blood.filter((c) => !isF(c)).sort(line), daughters = blood.filter((c) => isF(c)).sort((a, b) => a.born - b.born);
  // 未成年的儿子（五岁以上）也能嗣位，由重臣辅政
  const year = yearOf(st.turn);
  const kids = st.chars.filter((c) => c.status === 'unborn' && !isF(c) && c.father === rulerId && c.born <= year - 5).sort((a, b) => a.born - b.born);
  const adopted = st.chars.filter((c) => ok(c) && c.adopted === rulerId).sort((a, b) => a.born - b.born);
  const brothers = ruler?.father ? st.chars.filter((c) => ok(c) && c.father === ruler.father).sort((a, b) => a.born - b.born) : [];
  for (const c of [...sons, ...kids, ...adopted, ...brothers, ...daughters]) if (!out.includes(c)) out.push(c);
  return out;
}
export const isF = (c: Character | undefined) => c?.sex === 'f';
export const living = (c: Character | undefined): c is Character => !!c && c.status !== 'dead' && c.status !== 'unborn';
export const wivesOf = (st: GameState, id: string) => st.chars.filter((c) => c.spouse === id && living(c)).sort((a, b) => (a.rank === 'wife' ? 0 : 1) - (b.rank === 'wife' ? 0 : 1) || (a.wedAt ?? 0) - (b.wedAt ?? 0));
export const mainWife = (st: GameState, id: string) => st.chars.find((c) => c.spouse === id && c.rank === 'wife' && living(c));
/** 另一半：女子是夫君，男子是正室（没有正室就取侧室） */
export const mateOf = (st: GameState, c: Character) => (isF(c) ? [char(st, c.spouse)].find(living) : wivesOf(st, c.id)[0]);
