// 国之大役：地广民众之后才办得起的事。费用按治下人口算，分季支付，办成了是永久的好处；役中民心受累。
import { addBuff, type Mods } from './mods';
import { note } from './annals';
import type { FacId, Faction, GameState } from './types';
import { countiesOf, log, yearOf } from './util';
import { seatCount } from './econ';

export interface WorkDef {
  id: string;
  name: string;
  icon: string;
  coin: number; // 每一口（人口 1）要的钱
  grain: number;
  turns: number;
  mods: Mods;
  note: string;
  /** 动工的条件：不够时说明缘故 */
  need?: (st: GameState, F: Faction) => string | null;
  year?: number;
}
const hasGood = (st: GameState, f: FacId, g: string) => st.counties.some((c) => c.owner === f && c.good === g);

export const WORKS: WorkDef[] = [
  { id: 'caoqu', name: '凿漕渠', icon: 'cart', coin: 9, grain: 5, turns: 10, mods: { grain: 0.08, abroad: -0.3 }, note: '通沟渎，浚淤塞，使诸州之粟顺流可至。' },
  { id: 'tuntian', name: '大兴屯田', icon: 'farm', coin: 7, grain: 8, turns: 8, mods: { grain: 0.06, colonyF: 1, man: 0.08 }, note: '募流亡，给耕牛，分土定居，且田且守。' },
  { id: 'pingdi', name: '立平籴仓', icon: 'granary', coin: 6, grain: 10, turns: 6, mods: { store: 0.6, order: 2 }, note: '丰年籴而藏之，凶年粜而出之，使谷价有常。' },
  { id: 'wuzhu', name: '重铸五铢', icon: 'coin', coin: 10, grain: 1, turns: 6, mods: { coin: 0.1, route: 1 }, note: '自董卓坏五铢，民间多以谷帛为市。重开铸局，使泉布复行。', need: (st, F) => (hasGood(st, F.id, 'copper') ? null : '治下须有产铜之地') },
  { id: 'chidao', name: '修驰道栈阁', icon: 'flag', coin: 8, grain: 5, turns: 8, mods: { build: 0.12, routeC: 0.25, exhaustion: -0.1 }, note: '平治道路，架阁悬崖，邮亭相望，千里之急旬日可达。' },
  { id: 'saiyuan', name: '缮塞垣', icon: 'shield', coin: 8, grain: 6, turns: 8, mods: { garrison: 0.25, def: 0.06, tribe: 0.15 }, note: '补长城之缺，列亭障、谨烽火，使胡马不敢南牧。', need: (st, F) => (st.counties.some((c) => c.owner === F.id && ['并州', '幽州', '凉州'].includes(c.zhou)) ? null : '须据有并、幽、凉三州中的边郡') },
  { id: 'louchuan', name: '大造楼船', icon: 'fishery', coin: 10, grain: 4, turns: 10, mods: { river: 0.2, att: 0.05 }, note: '伐木上流，联舫为舰，木柹蔽江而下。', need: (st, F) => (st.counties.some((c) => c.owner === F.id && c.tiles.some((t) => t.t === 'coast' || t.t === 'river') && ['荆州', '扬州', '益州', '徐州', '交州'].includes(c.zhou)) ? null : '须据有荆、扬、益、徐、交五州中的临水之郡') },
  { id: 'shijing', name: '刊石经', icon: 'academy', coin: 8, grain: 2, turns: 8, mods: { sci: 0.12, charCost: -0.1 }, note: '正定五经，古文、篆、隶三体并刻，立于学宫门外，使后学取正。' },
  { id: 'dayue', name: '大阅讲武', icon: 'swords', coin: 9, grain: 6, turns: 4, mods: { moraleRegen: 4, forceLimit: 0.12, upkeep: -0.05 }, note: '四时讲武于郊，明旗鼓之节，汰老弱，申军令。' },
  { id: 'ducheng', name: '营建都城', icon: 'home', coin: 16, grain: 6, turns: 12, mods: { prestige: 1.5, legit: 0.4, housing: 1 }, note: '立宗庙社稷，作前殿、武库、太仓，使四方来者望阙而拜。', need: (_st, F) => (F.rank >= 2 ? null : '须先进位为王') },
  { id: 'guoshi', name: '修国史', icon: 'report', coin: 4, grain: 1, turns: 12, mods: { prestige: 0.6, legit: 0.3, idea: -0.1 }, note: '开东观，聚遗文，使著作之臣撰次本朝行事。', year: 215 },
  { id: 'yutu', name: '制舆图', icon: 'terrain', coin: 5, grain: 1, turns: 8, mods: { vision: 1, siege: 0.12, tech: -0.08 }, note: '制图之体有六：分率、准望、道里、高下、方邪、迂直。山川原隰，按图可知。', year: 225 },
];
export const WORK = Object.fromEntries(WORKS.map((w) => [w.id, w])) as Record<string, WorkDef>;

/** 够得上办大役的疆域 */
export const WORK_SEATS = 15;
export const WORK_ORDER = 2, WORK_ORDER_FAST = 7;
export const popOf = (st: GameState, f: FacId) => countiesOf(st, f).reduce((s, c) => s + c.pop, 0);
/** 整件大役的花费：按人口算，办成的越多，后来的越贵 */
export function workCost(st: GameState, f: FacId, W: WorkDef): { coin: number; grain: number } {
  const p = popOf(st, f), k = 1 + 0.12 * (st.facs[f].works?.length ?? 0);
  const r = (v: number) => Math.max(10, Math.round(v / 5) * 5);
  return { coin: r(p * W.coin * 1.4 * k), grain: r(p * W.grain * 2 * k) };
}
/** 每季要付的（急办加倍） */
export const workPay = (F: Faction) => (F.work ? { coin: (F.work.coin / F.work.turns) * F.work.pace, grain: (F.work.grain / F.work.turns) * F.work.pace } : null);
/** 这一季付得起吗：付不起就停工，不欠账 */
export function workGoing(F: Faction) { const p = workPay(F); return !!p && F.coin >= p.coin && F.grain >= p.grain; }
export function whyWork(st: GameState, f: FacId, W: WorkDef): string | null {
  const F = st.facs[f];
  if (F.works?.includes(W.id)) return '已经办成';
  if (F.work) return F.work.id === W.id ? '正在兴办' : '一次只能兴一件大役';
  if (F.overlord) return '依附于人，不能自作主张';
  if (seatCount(st, f) < WORK_SEATS) return `疆域要到 ${WORK_SEATS} 郡`;
  if (W.year && yearOf(st.turn) < W.year) return `要到 ${W.year} 年以后`;
  const n = W.need?.(st, F);
  if (n) return n;
  const c = workCost(st, f, W);
  if (F.coin < c.coin / W.turns) return '府库支不起头一季的工钱';
  return null;
}
export function startWork(st: GameState, f: FacId, id: string, pace: 1 | 2 = 1) {
  const W = WORK[id], F = st.facs[f];
  if (!W || whyWork(st, f, W)) return;
  const c = workCost(st, f, W);
  F.work = { id, coin: c.coin, grain: c.grain, turns: W.turns, done: 0, pace };
  log(st, `${F.name}兴大役：${W.name}`);
}
/** 罢役：已花的钱粮不退，民力得以休息 */
export function stopWork(st: GameState, f: FacId) {
  const F = st.facs[f];
  if (!F.work) return;
  log(st, `${F.name}罢${WORK[F.work.id].name}之役`);
  F.work = undefined;
}
/** 每季推进（在结算钱粮之后调用，paid 表示这一季付了钱） */
export function workTick(st: GameState, f: FacId, paid: boolean) {
  const F = st.facs[f];
  if (!F.work) return;
  if (!paid) { if (f === st.player) log(st, `钱粮不继，${WORK[F.work.id].name}停工`); return; }
  F.work.done += F.work.pace;
  if (F.work.done < F.work.turns) return;
  const W = WORK[F.work.id];
  F.work = undefined;
  (F.works ??= []).push(W.id);
  addBuff(st, F, 'work_' + W.id, W.name, W.mods);
  F.prestige += 10;
  log(st, `${F.name}${W.name}之役告成`);
  if (f === st.player) {
    note(st, 'work', W.name);
    st.pending.push({ id: 'n' + st.nextId++, def: 'notice', title: '大役告成', portrait: undefined, body: `${W.name}之役历时数年，至此告成。${W.note}`, options: [{ id: 'ok', label: '勒石纪功', effects: ['名望 +10', '好处永久生效'] }] });
  }
}
/** 电脑：地广钱多的才办 */
const AI_ORDER = ['tuntian', 'caoqu', 'wuzhu', 'pingdi', 'dayue', 'saiyuan', 'louchuan', 'shijing', 'chidao', 'ducheng', 'yutu', 'guoshi'];
export function aiWorks(st: GameState, f: FacId) {
  const F = st.facs[f];
  if (F.work || seatCount(st, f) < WORK_SEATS + 5) return;
  for (const id of AI_ORDER) {
    const W = WORK[id];
    if (F.works?.includes(id)) continue;
    const c = workCost(st, f, W);
    if (F.coin < c.coin * 0.8 || F.grain < c.grain * 0.5) continue;
    if (whyWork(st, f, W)) continue;
    startWork(st, f, id, 1);
    return;
  }
}
/** 国用：官吏、驿传、转运。疆域越大，中间耗的越多 */
export const stateShare = (st: GameState, F: Faction, n: number) => Math.min(0.42, Math.max(0, n - 30) * 0.0035 + (F.rank >= 3 ? 0.05 : 0));

