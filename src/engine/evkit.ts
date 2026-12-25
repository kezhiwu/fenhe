// 事件共用的类型和小工具
import { setOwner } from './land';
import type { Army, FacId, GameEvent, GameState } from './types';
import { absDay, armiesOf, char, countiesOf, county, heard, rel, scaleArmy, size } from './util';
import { neighbors } from './map';
import { mod } from './mods';
import { realmy } from './spheres';

export interface EventDef {
  id: string;
  repeat?: boolean;
  /** 寻常事：没有日子也没有来由，什么时候来都行，由 pace.ts 匀着排 */
  idle?: boolean;
  who: (st: GameState) => FacId | FacId[] | null;
  when: (st: GameState, f: FacId) => boolean;
  make: (st: GameState, f: FacId) => Omit<GameEvent, 'id' | 'def'>;
  apply: (st: GameState, f: FacId, opt: string, ev: GameEvent) => void;
  ai?: (st: GameState, f: FacId) => string;
}

export const alive = (st: GameState, f: FacId | undefined) => !!f && !!st.facs[f]?.alive;
export const active = (st: GameState, id: string, f?: FacId) => { const c = char(st, id); return !!c && c.status === 'active' && (!f || c.fac === f); };
export const owns = (st: GameState, f: FacId, id: string) => county(st, id).owner === f;
/** 灾年、疫病的损失打几折：任务给的修正 */
export const calamK = (st: GameState, f: FacId) => Math.max(0.2, 1 + mod(st, st.facs[f], 'calam'));
export const plagueK = (st: GameState, f: FacId) => Math.max(0.2, 1 + mod(st, st.facs[f], 'plague'));
export const largest = (st: GameState, f: FacId): Army | undefined => armiesOf(st, f).sort((a, b) => size(b) - size(a))[0];
export function hurt(a: Army | undefined, n: number) {
  if (!a) return;
  const s = size(a);
  if (s <= 0) return;
  const k = Math.max(0, 1 - n / s);
  scaleArmy(a, k);
}
/** 按比例折损一支军团 */
export function hurtPct(a: Army | undefined, pct: number) {
  if (!a) return;
  const k = Math.max(0, 1 - pct);
  scaleArmy(a, k);
}
export function addMod(st: GameState, f: FacId, id: string, label: string, turns: number) {
  const F = st.facs[f];
  if (!F) return;
  (F.mods ??= []).push({ id, label, turns });
}
/** 某人物所在的势力（在任、未被俘） */
export const facOf = (st: GameState, id: string): FacId | null => { const c = char(st, id); return c && c.status === 'active' && st.facs[c.fac]?.alive ? c.fac : null; };
/** 某人物是哪家的主公 */
export const ruledBy = (st: GameState, id: string): FacId | null => { const f = facOf(st, id); return f && st.facs[f].ruler === id ? f : null; };
/** 给玩家推一张“确认”的通知卡 */
export function tell(st: GameState, f: FacId, title: string, body: string, portrait?: string, effects: string[] = []) {
  if (f !== st.player) return;
  st.pending.push({ id: 'n' + st.nextId++, def: 'notice', title, body, portrait, options: [{ id: 'ok', label: '确认', effects }] });
}
/** 天下事：与玩家相干的弹卡片，不相干的只记进季报。about 可以直接说明相不相干 */
export function tellWorld(st: GameState, title: string, body: string, portrait?: string, effects: string[] = [], about?: boolean) {
  const P = st.facs[st.player];
  const names = [P?.name, char(st, P?.ruler)?.name].filter((x): x is string => !!x);
  if (realmy(st.player) && !heard(st, title + body)) return; // 远在海外，中原的事传不到
  if (about ?? names.some((n) => title.includes(n) || body.includes(n))) { tell(st, st.player, title, body, portrait, effects); return; }
  if (!heard(st, title + body)) return;
  st.news = [...(st.news ?? []).slice(-40), { t: st.turn, d: st.day === undefined ? undefined : absDay(st), h: title, b: body, p: portrait, e: effects.length ? effects : undefined }];
}

/** 宣称某几郡：日后据此宣战不耗大义，打下即是故土 */
export function claim(st: GameState, f: FacId, juns: string[]) {
  const F = st.facs[f];
  if (!F) return;
  for (const j of juns) if (!F.claims.includes(j)) F.claims.push(j);
}
/** 某州人心所向：若干季内在该州招抚更易成 */
export function anfu(st: GameState, f: FacId, zhou: string, turns = 8) { st.flags[`anfu_${f}_${zhou}`] = st.turn + turns; }
export const anfuOn = (st: GameState, f: FacId, zhou: string) => Number(st.flags[`anfu_${f}_${zhou}`] ?? 0) > st.turn;

/** 两家开战（事件用：不耗大义、不走宣战流程） */
export function makeWar(st: GameState, a: FacId, b: FacId) {
  if (!alive(st, a) || !alive(st, b) || a === b) return;
  const r = rel(st, a, b);
  if (r.war) return;
  r.war = true; r.ally = false; r.truce = 0; r.since = st.turn; r.score = 0; r.opinion = Math.min(r.opinion, -40);
  if (st.facs[a].overlord === b) st.facs[a].overlord = undefined;
  if (st.facs[b].overlord === a) st.facs[b].overlord = undefined;
}
/** 两家罢兵，停战若干季 */
export function endWar(st: GameState, a: FacId, b: FacId, truce = 8) {
  if (!alive(st, a) || !alive(st, b) || a === b) return;
  const r = rel(st, a, b);
  r.war = false; r.score = 0; r.truce = Math.max(r.truce ?? 0, truce);
}
/** 一家整个并入另一家（事件用，不写“无嗣”那套说辞） */
export function mergeInto(st: GameState, from: FacId, to: FacId) {
  const F = st.facs[from], T0 = st.facs[to];
  if (!F?.alive || !T0?.alive || from === to) return;
  for (const c of countiesOf(st, from)) { setOwner(st, c, to); c.queue = []; c.siege = undefined; c.captured = st.turn; c.governor = undefined; }
  for (const a of st.armies) if (a.fac === from) { a.fac = to; a.order = { k: 'hold' }; }
  for (const ch of st.chars) if (ch.fac === from && ch.status === 'active') { ch.fac = to; ch.loyalty = Math.min(ch.loyalty, 70); }
  for (const ch of st.chars) if (ch.status === 'captive' && ch.captor === from) ch.captor = to;
  T0.grain += Math.max(0, F.grain); T0.coin += Math.max(0, F.coin);
  F.alive = false; F.overlord = undefined;
  for (const k of Object.keys(st.rels)) if (k.split('|').includes(from)) { st.rels[k].war = false; st.rels[k].ally = false; }
  for (const o of Object.values(st.facs)) if (o.overlord === from) o.overlord = to;
  if (st.flags.emperor === from) st.flags.emperor = to;
}
/** 某州（按州名）里归某家的地点 */
export const inZhou = (st: GameState, f: FacId, zhou: string) => st.counties.filter((c) => c.owner === f && c.zhou === zhou);
/** 两家是否接壤 */
export const touches = (st: GameState, a: FacId, b: FacId) => countiesOf(st, a).some((c) => neighbors(c.id).some((n) => county(st, n).owner === b));
/** 把一个人物从原处挪走（解除官职），改为在野或投某家 */
export function moveChar(st: GameState, id: string, to: FacId | 'free', loc?: string) {
  const c = char(st, id);
  if (!c || c.status === 'dead') return;
  for (const a of st.armies) if (a.gen === id) a.gen = undefined;
  for (const x of st.counties) if (x.governor === id) x.governor = undefined;
  for (const F of Object.values(st.facs)) { if (F.advisor === id) F.advisor = undefined; if (F.steward === id) F.steward = undefined; if (F.heir === id) F.heir = undefined; }
  c.captor = undefined;
  if (to === 'free') { c.fac = 'none'; c.status = 'free'; c.loc = loc; }
  else { c.fac = to; c.status = 'active'; c.loc = undefined; c.loyalty = Math.max(c.loyalty, 60); }
}
