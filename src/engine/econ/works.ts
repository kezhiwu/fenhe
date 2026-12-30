// 国之大役：地广民众之后才办得起的事。费用按治下人口算，分季支付，办成了是永久的好处；役中民心受累。
// 办成的还能一期一期往下修，好处接着添，花费一期比一期多：后半局的钱粮有个去处。
import type { FacId, Faction, GameState } from '../core/types';
import { hz } from '../core/units';
import { countiesOf, log, yearOf } from '../core/util';
import { note } from '../world/annals';
import { seatCount } from '../world/facts';
import { addBuff, type Mods } from '../world/mods';

interface WorkDef {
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
  { id: 'caoqu', name: '凿漕渠', icon: 'cart', coin: 9, grain: 5, turns: 10, mods: { grain: 0.08, abroad: -0.3 }, note: '疏通沟渠，浚治淤塞，使诸州粮谷可由水路转运。' },
  { id: 'tuntian', name: '大兴屯田', icon: 'farm', coin: 7, grain: 8, turns: 8, mods: { grain: 0.06, colonyF: 1, man: 0.08 }, note: '招募流亡，给予耕牛，分土定居，且田且守。' },
  { id: 'pingdi', name: '立平籴仓', icon: 'granary', coin: 6, grain: 10, turns: 6, mods: { store: 0.6, order: 2 }, note: '丰年籴而藏之，凶年粜而出之，使谷价有常。' },
  { id: 'wuzhu', name: '重铸五铢', icon: 'coin', coin: 10, grain: 1, turns: 6, mods: { coin: 0.1, route: 1 }, note: '董卓坏五铢钱后，民间多以谷帛交易。重开铸局，恢复钱币流通。', need: (st, F) => (hasGood(st, F.id, 'copper') ? null : '治下须有产铜之地') },
  { id: 'chidao', name: '修驰道栈阁', icon: 'flag', coin: 8, grain: 5, turns: 8, mods: { build: 0.12, routeC: 0.25, exhaustion: -0.1 }, note: '平治道路，架阁悬崖，邮亭相望，急报一旬可达千里。' },
  { id: 'saiyuan', name: '缮塞垣', icon: 'shield', coin: 8, grain: 6, turns: 8, mods: { garrison: 0.25, def: 0.06, tribe: 0.15 }, note: '修补长城，列置亭障，严设烽火，以防塞外南侵。', need: (st, F) => (st.counties.some((c) => c.owner === F.id && ['并州', '幽州', '凉州'].includes(c.zhou)) ? null : '须据有并、幽、凉三州中的边郡') },
  { id: 'louchuan', name: '大造楼船', icon: 'fishery', coin: 10, grain: 4, turns: 10, mods: { river: 0.2, att: 0.05 }, note: '于上游伐木，连舫为舰，建立水师。', need: (st, F) => (st.counties.some((c) => c.owner === F.id && c.tiles.some((t) => t.t === 'coast' || t.t === 'river') && ['荆州', '扬州', '益州', '徐州', '交州'].includes(c.zhou)) ? null : '须据有荆、扬、益、徐、交五州中的临水之郡') },
  { id: 'shijing', name: '刊石经', icon: 'academy', coin: 8, grain: 2, turns: 8, mods: { sci: 0.12, charCost: -0.1 }, note: '正定五经，以古文、篆、隶三体刻石，立于学宫门外，供学者校正。' },
  { id: 'dayue', name: '大阅讲武', icon: 'swords', coin: 9, grain: 6, turns: 4, mods: { moraleRegen: 4, forceLimit: 0.12, upkeep: -0.05 }, note: '四时讲武于郊，明旗鼓之节，汰老弱，申军令。' },
  { id: 'ducheng', name: '营建都城', icon: 'home', coin: 16, grain: 6, turns: 12, mods: { prestige: 1.5, legit: 0.4, housing: 1 }, note: '立宗庙社稷，营建前殿、武库与太仓，以成都城规制。', need: (_st, F) => (F.rank >= 2 ? null : '须先进位为王') },
  { id: 'guoshi', name: '修国史', icon: 'report', coin: 4, grain: 1, turns: 12, mods: { prestige: 0.6, legit: 0.3, idea: -0.1 }, note: '开东观，聚遗文，使著作之臣撰次本朝行事。', year: 215 },
  { id: 'yutu', name: '制舆图', icon: 'terrain', coin: 5, grain: 1, turns: 8, mods: { vision: 1, siege: 0.12, tech: -0.08 }, note: '制图之体有六：分率、准望、道里、高下、方邪、迂直。依此绘制天下郡县与山川。', year: 225 },
];
export const WORK = Object.fromEntries(WORKS.map((w) => [w.id, w])) as Record<string, WorkDef>;

/** 够得上办大役的疆域 */
export const WORK_SEATS = 15;
export const WORK_ORDER = 2, WORK_ORDER_FAST = 7;
export const popOf = (st: GameState, f: FacId) => countiesOf(st, f).reduce((s, c) => s + c.pop, 0);
/** 至多修到第几期；往下每修一期，添头一期的几成好处，花费是上一期的几倍 */
export const WORK_TOP = 4, WORK_MORE = 0.6, WORK_DEARER = 1.25;
/** 修到第几期了，0 是没办过 */
export const workLv = (F: Faction, id: string) => (F.works?.includes(id) ? F.grade?.[id] ?? 1 : 0);
/** 修到第 lv 期一共有多少好处 */
export function workMods(W: WorkDef, lv: number): Mods {
  const k = 1 + WORK_MORE * (Math.max(1, lv) - 1), out: Mods = {};
  for (const [m, v] of Object.entries(W.mods) as [keyof Mods, number][]) out[m] = Number.isInteger(v) ? Math.round(v * k) : Math.round(v * k * 1000) / 1000;
  return out;
}
/** 整件大役的花费：按人口算，办成的越多，后来的越贵 */
export function workCost(st: GameState, f: FacId, W: WorkDef): { coin: number; grain: number } {
  const p = popOf(st, f), F = st.facs[f], k = (1 + 0.12 * (F.works?.length ?? 0)) * WORK_DEARER ** workLv(F, W.id);
  const r = (v: number) => Math.max(10, Math.round(v / 5) * 5);
  return { coin: r(p * W.coin * 1.4 * k), grain: r(p * W.grain * 2 * k) };
}
/** 每季要付的（急办加倍） */
export const workPay = (F: Faction) => (F.work ? { coin: (F.work.coin / F.work.turns) * F.work.pace, grain: (F.work.grain / F.work.turns) * F.work.pace } : null);
/** 这一季付得起吗：付不起就停工，不欠账 */
export function workGoing(F: Faction) { const p = workPay(F); return !!p && F.coin >= p.coin && F.grain >= p.grain; }
export function whyWork(st: GameState, f: FacId, W: WorkDef): string | null {
  const F = st.facs[f];
  if (workLv(F, W.id) >= WORK_TOP) return '已达最高期数';
  if (F.work) return F.work.id === W.id ? '正在兴办' : '同一时间只能兴办一项大役';
  if (F.overlord) return '附庸不得自行兴役';
  if (seatCount(st, f) < WORK_SEATS) return `须据有 ${WORK_SEATS} 郡`;
  if (W.year && yearOf(st.turn) < W.year) return `须至 ${W.year} 年`;
  const n = W.need?.(st, F);
  if (n) return n;
  const c = workCost(st, f, W);
  if (F.coin < c.coin / W.turns) return '府库不足以支付首季工费';
  return null;
}
export function startWork(st: GameState, f: FacId, id: string, pace: 1 | 2 = 1) {
  const W = WORK[id], F = st.facs[f];
  if (!W || whyWork(st, f, W)) return;
  const c = workCost(st, f, W);
  F.work = { id, coin: c.coin, grain: c.grain, turns: W.turns, done: 0, pace };
  const lv = workLv(F, id) + 1;
  log(st, lv > 1 ? `${F.name}续修${W.name}，开始第${hz(lv)}期工程` : `${F.name}兴大役：${W.name}`);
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
  const W = WORK[F.work.id], lv = workLv(F, W.id) + 1;
  F.work = undefined;
  if (lv > 1) (F.grade ??= {})[W.id] = lv; else (F.works ??= []).push(W.id);
  addBuff(st, F, 'work_' + W.id, lv > 1 ? `${W.name}${hz(lv)}期` : W.name, workMods(W, lv));
  F.prestige += 10;
  log(st, lv > 1 ? `${F.name}${W.name}第${hz(lv)}期告成` : `${F.name}${W.name}之役告成`);
  if (f === st.player) {
    if (lv === 1) note(st, 'work', W.name);
    st.pending.push({ id: 'n' + st.nextId++, def: 'notice', title: '大役告成', portrait: undefined, body: lv > 1 ? `${W.name}第${hz(lv)}期历时数年，至此告成。${W.note}` : `${W.name}历时数年，至此告成。${W.note}`, options: [{ id: 'ok', label: '勒石纪功', effects: ['名望 +10', '效果永久有效'] }] });
  }
}
/** 电脑：地广钱多的才办 */
const AI_ORDER = ['tuntian', 'caoqu', 'wuzhu', 'pingdi', 'dayue', 'saiyuan', 'louchuan', 'shijing', 'chidao', 'ducheng', 'yutu', 'guoshi'];
export function aiWorks(st: GameState, f: FacId) {
  const F = st.facs[f];
  if (F.work || seatCount(st, f) < WORK_SEATS + 5) return;
  // 没办过的先办，再一期一期往下修
  for (const id of [...AI_ORDER].sort((a, b) => workLv(F, a) - workLv(F, b))) {
    const W = WORK[id];
    const c = workCost(st, f, W);
    if (F.coin < c.coin * 0.8 || F.grain < c.grain * 0.5) continue;
    if (whyWork(st, f, W)) continue;
    startWork(st, f, id, 1);
    return;
  }
}
/** 国用：官吏、驿传、转运。疆域越大，中间耗的越多 */
export const stateShare = (F: Faction, n: number) => Math.min(0.42, Math.max(0, n - 30) * 0.0035 + (F.rank >= 3 ? 0.05 : 0));

