// 各国官职：军师、长史之外的几把椅子。坐着的人本事越高，好处越大；位号越高，能设的官越多。
import { OFFICES, type OfficeDef } from '../data/offices';
import { TRIBE } from '../data/tribes';
import { dropMods } from './memo';
import type { Mods, ModKey, ModSrc } from './mods';
import type { Character, FacId, Faction, GameState } from './types';
import { char, isFree, log } from './util';

export const OFFICE = { open: [3, 4, 5, 5], at: 16, give: 5, take: 8, ai: 12 };
/** 任务树给这一家添的官职（tree/index.ts 读到时登记），要由任务解锁才设 */
export const POSTS = new Map<FacId, OfficeDef[]>();
/** 这一国设哪些官；朝廷管得着的部族没有 */
const common = (f: FacId): OfficeDef[] => { const cult = TRIBE[f]?.cult; return cult ? OFFICES[cult] : TRIBE[f] ? [] : OFFICES.han; };
export const officesOf = (f: FacId): OfficeDef[] => (POSTS.has(f) ? [...common(f), ...POSTS.get(f)!] : common(f));
export const officeName = (F: Pick<Faction, 'rank'>, d: OfficeDef) => (typeof d.name === 'string' ? d.name : d.name[Math.min(3, F.rank)]);
export const officeOpen = (F: Faction) => OFFICE.open[Math.min(3, F.rank)];
/** 眼下设了没有：寻常官职看位号，任务树的官职看解锁 */
export const officeSet = (st: GameState, F: Faction, d: OfficeDef) => (d.id.startsWith('t_') ? !!st.flags[`post_${d.id.slice(2)}_${F.id}`] : common(F.id).indexOf(d) < officeOpen(F));
export const officesSet = (st: GameState, F: Faction) => officesOf(F.id).filter((d) => officeSet(st, F, d));
/** 在任的人：死了、走了、被俘了就不算 */
export function holderOf(st: GameState, F: Faction, id: string): Character | undefined {
  const c = char(st, F.offices?.[id]);
  return c && c.fac === F.id && c.status === 'active' ? c : undefined;
}
/** 本事折成几成：十六分是十成 */
export const officeK = (c: Character, d: OfficeDef) => Math.max(0.2, Math.min(1.5, (c[d.by] - 6) / (OFFICE.at - 6)));
export const officeMods = (c: Character, d: OfficeDef): Mods => Object.fromEntries((Object.entries(d.mods) as [ModKey, number][]).map(([k, v]) => [k, v * officeK(c, d)]));
export function officeSources(st: GameState, F: Faction): ModSrc[] {
  if (!F.offices) return [];
  return officesSet(st, F).flatMap((d) => { const c = holderOf(st, F, d.id); return c ? [{ label: `${officeName(F, d)}${c.name}`, kind: 'office' as const, mods: officeMods(c, d) }] : []; });
}
export function officeOf(st: GameState, id: string): OfficeDef | undefined {
  const F = st.facs[char(st, id)?.fac ?? ''];
  return F?.offices && officesOf(F.id).find((d) => F.offices![d.id] === id);
}
/** 改任别的差事时让出来 */
export function leaveOffice(F: Faction | undefined, id: string) {
  if (!F?.offices) return;
  for (const k of Object.keys(F.offices)) if (F.offices[k] === id) { delete F.offices[k]; dropMods(F); }
}
export function setOffice(st: GameState, f: FacId, slot: string, id: string | undefined) {
  const F = st.facs[f], old = holderOf(st, F, slot);
  if (old?.id === id) return;
  const O = (F.offices ??= {});
  if (old) old.loyalty = Math.max(0, old.loyalty - OFFICE.take);
  delete O[slot];
  const c = char(st, id);
  if (c && c.fac === f && c.status === 'active' && c.id !== F.ruler) {
    for (const x of st.armies) if (x.gen === id) x.gen = undefined;
    for (const x of st.counties) if (x.governor === id) x.governor = undefined;
    if (F.advisor === id) F.advisor = undefined;
    if (F.steward === id) F.steward = undefined;
    leaveOffice(F, c.id);
    O[slot] = c.id;
    // 上任欢喜一回；反复调来调去就不灵了
    const k = `of_${c.id}`;
    if (st.turn - Number(st.flags[k] ?? -99) >= 12) { c.loyalty = Math.min(100, c.loyalty + OFFICE.give); st.flags[k] = st.turn; }
  }
  dropMods(F);
}
/** 从赋闲的人里挑合适的补缺；min 是起码的本事 */
export function fillOffices(st: GameState, f: FacId, min = OFFICE.ai, spare = 0): number {
  const F = st.facs[f];
  // 能独当一面的将才留着带兵
  const fit = (c: Character, d: OfficeDef) => c[d.by] - (d.by === 'lead' || d.by === 'war' ? Math.max(0, c.lead - 14) * 2 : 0);
  let n = 0;
  for (const d of officesSet(st, F)) {
    if (holderOf(st, F, d.id)) continue;
    const pool = st.chars.filter((c) => c.fac === f && c.status === 'active' && c.id !== F.ruler && isFree(st, c.id)).sort((a, b) => fit(b, d) - fit(a, d));
    if (pool.length <= spare || pool[0][d.by] < min) continue;
    setOffice(st, f, d.id, pool[0].id); n++;
  }
  return n;
}
/** 人故去或走了，椅子空出来；自家的缺要告诉主公一声 */
export function emptySeat(st: GameState, F: Faction, id: string) {
  if (!F.offices) return;
  for (const d of officesOf(F.id)) {
    if (F.offices[d.id] !== id) continue;
    delete F.offices[d.id]; dropMods(F);
    if (F.id === st.player) log(st, `${officeName(F, d)}${char(st, id)?.name ?? ''}去职，此职空缺`);
  }
}
/** 每季再清一遍，接住别处漏掉的 */
export function officeTick(st: GameState) {
  for (const F of Object.values(st.facs)) {
    if (!F.alive || !F.offices) continue;
    for (const d of officesOf(F.id)) { const id = F.offices[d.id]; if (id && !holderOf(st, F, d.id)) emptySeat(st, F, id); }
  }
}
