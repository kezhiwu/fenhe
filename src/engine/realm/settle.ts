// 新得之地怎么慢慢变成自己的：每季编户往前办几成（tameTick）；编不过来、民心又低的，民变一季季酿着，酿满了就起事（riotTick）。
import { dropArmy, moveArmy } from '../core/armies';
import { memo, stale } from '../core/memo';
import { HOLD, RIOT } from '../core/rules';
import type { Army, County, FacId, GameState, Ledger } from '../core/types';
import { allied, claimed, countiesOf, county, facName, govOf, junSites, landOf, log, scaleArmy, size } from '../core/util';
import { tell, tellWorld } from '../world/evkit';
import { isTribe } from '../world/facts';
import { glutOf, holdOf, tameRate } from '../world/hold';
import { setOwner } from '../world/land';
import { neighbors } from '../world/map';
import { realmy } from '../world/spheres';
import { handBack, tidyHeld } from '../world/spoils';

/** 一串地方怎么称呼：全郡都在的只报郡名，太多的只报头几处 */
export function placeNames(st: GameState, L: County[], most = 4): string {
  const rest = new Set(L), out: string[] = [];
  for (const c of L) {
    if (!rest.has(c)) continue;
    const jun = junSites(st, c.jun), all = jun.length > 1 && jun.every((x) => rest.has(x));
    for (const x of all ? jun : [c]) rest.delete(x);
    out.push(all ? c.junName : c.name);
  }
  return out.length > most ? `${out.slice(0, most).join('、')}等 ${L.length} 处` : out.join('、');
}

// ———————— 编户 ————————
/** 电脑诸侯缓办还是急办：名望见底就缓，摊子铺得太大、手里又宽裕就急 */
function pace(st: GameState, f: FacId): 0 | 1 | 2 {
  const F = st.facs[f];
  return F.prestige < 4 ? 0 : glutOf(st, f).k > 0.8 && F.prestige > 40 && F.coin > 250 ? 2 : 1;
}
/** 每季：各处编户往前办几成；编完的照常纳赋征兵。宣称之地、无主之地编完，就是故土 */
function tameTick(st: GameState, aiAll: boolean) {
  const done: County[] = [];
  for (const F of Object.values(st.facs)) if (F.alive && (F.id !== st.player || aiAll)) F.settle = pace(st, F.id);
  for (const c of st.counties) {
    if (c.owner === 'none' || holdOf(st, c) !== 'new') { if (c.tame !== undefined) c.tame = undefined; continue; }
    c.tame = (c.tame ?? 0) + tameRate(st, c).v;
    if (c.tame < 0.995) continue;
    c.reg = c.owner; c.tame = undefined; c.captured = undefined;
    if (c.core === 'none' || claimed(st, c.owner, c.jun)) c.core = c.owner;
    if (c.owner === st.player) done.push(c);
  }
  if (done.length) log(st, `${placeNames(st, done)}编户完成，赋税与兵源照常征收`);
}

// ———————— 民变 ————————
const camps = memo((st) => { const m = new Map<string, number>(); for (const a of st.armies) { const c = county(st, a.loc); if (c && allied(st, a.fac, c.owner)) m.set(a.loc, (m.get(a.loc) ?? 0) + size(a)); } return m; });
/** 这座城闹不闹得起来：叛军、朝廷、塞外部族治下的，正被围的，不算 */
const calm = (st: GameState, c: County) => { const F = st.facs[c.owner]; return !F?.alive || !!F.rebel || !!F.court || (isTribe(c.owner) && !realmy(c.owner)) || !!c.siege; };
/** 民变每季添几分，从哪几样来；民心回到四十以上就消退 */
export function riotRate(st: GameState, c: County): { v: number; parts: Ledger[] } {
  const parts: Ledger[] = [];
  if (calm(st, c)) return { v: 0, parts };
  if (c.order >= RIOT.at) return { v: -RIOT.cool, parts: [{ label: '民心已定', v: -RIOT.cool }] };
  const own = holdOf(st, c) === 'own', k = glutOf(st, c.owner).k;
  let v = (RIOT.at - c.order) * RIOT.k * (own ? RIOT.old : RIOT.fresh);
  parts.push({ label: own ? '民心低落' : '新得之地，民心不附', v });
  if (k > HOLD.from) { const x = v * RIOT.over * Math.min(2, k); parts.push({ label: '未治之地过多', v: x }); v += x; }
  const n = Math.min(RIOT.campMax, (camps(st).get(c.id) ?? 0) * RIOT.camp), g = govOf(st, c);
  if (n >= 0.5) { parts.push({ label: '驻军弹压', v: -n }); v -= n; }
  if (g) { const x = g.pol * RIOT.gov; parts.push({ label: `太守${g.name}`, v: -x }); v -= x; }
  return { v: Math.max(-RIOT.cool, v), parts };
}
/** 起事的有几营 */
export const mobOf = (c: County) => RIOT.mob + c.pop * RIOT.mobPop;
/** 起事之后归谁：原主还在、离得不远的，迎还原主；不然就无主 */
export function riotTo(st: GameState, c: County): FacId {
  const of = c.held?.of ?? (c.core !== c.owner ? c.core : 'none');
  if (of === 'none' || !st.facs[of]?.alive || st.facs[of].court) return 'none';
  if (c.held) return of;
  let q = [c.id];
  for (let h = 0, seen = new Set(q); h < RIOT.far; h++) {
    q = q.flatMap((x) => neighbors(x)).filter((x) => !seen.has(x) && seen.add(x));
    if (q.some((x) => county(st, x).owner === of)) return of;
  }
  return 'none';
}
/** 退到最近的自家城里；无处可退的散去 */
function fallBack(st: GameState, a: Army, from: County) {
  const to = countiesOf(st, a.fac).filter((x) => x.id !== from.id).sort((p, q) => Math.hypot(p.lon - from.lon, p.lat - from.lat) - Math.hypot(q.lon - from.lon, q.lat - from.lat))[0];
  if (to) { moveArmy(st, a, to.id); a.order = { k: 'hold' }; a.morale = Math.max(0, a.morale - 15); } else dropArmy(st, a);
}
function rise(st: GameState, c: County) {
  const f = c.owner, F = st.facs[f], mob = mobOf(c), men = st.armies.filter((a) => a.loc === c.id && allied(st, a.fac, f)), n = men.reduce((s, a) => s + size(a), 0);
  c.riot = undefined;
  if (n >= mob || F.capital === c.id || landOf(st, f).length < 2) {
    for (const a of men) scaleArmy(a, Math.max(0.2, 1 - (mob * RIOT.hurt) / Math.max(n, 0.1)));
    c.order = Math.max(c.order, RIOT.at - 5); c.pop = Math.max(1, c.pop - 1);
    log(st, `${c.name}民变，${facName(st, f)}发兵平定`);
    tell(st, f, `${c.name}民变平定`, `${c.name}百姓聚众起事，攻打官寺。驻军闭门拒守，数日之后将其击散，为首者伏诛，胁从者遣还乡里。`, undefined, [`驻军折损约 ${Math.max(1, Math.round(mob * RIOT.hurt))} 营`, `${c.name}人口 −1`, '民心回升']);
    return;
  }
  const to = riotTo(st, c);
  for (const a of men) fallBack(st, a, c);
  if (c.held) handBack(st, c); else { setOwner(st, c, to); c.queue = []; c.governor = undefined; c.captured = undefined; }
  c.order = RIOT.order;
  if (F.alive) F.prestige = Math.max(0, F.prestige - 3);
  const back = to !== 'none', text = back ? `${c.name}百姓驱逐${facName(st, f)}所置官吏，迎还${facName(st, to)}` : `${c.name}百姓驱逐${facName(st, f)}所置官吏，据城自守`;
  log(st, text);
  if (f === st.player) tell(st, f, `${c.name}民变`, `${c.name}驻军不足以弹压，${back ? `城中父老开门迎还${facName(st, to)}` : '起事者据城自守，不奉号令'}。`, undefined, [back ? `${c.name}复归${facName(st, to)}` : `${c.name}成为无主之地`, '名望 −3', '民心低于 40 又缺少驻军的新得之地最易生变']);
  else if (to === st.player) tell(st, to, `${c.name}来归`, `${c.name}百姓不堪${facName(st, f)}治理，起事驱逐其官吏，遣使迎还旧主。`, undefined, [`${c.name}复归本方`]);
  else tellWorld(st, `${c.name}民变`, `${text}。`);
}
function riotTick(st: GameState) {
  const up: County[] = [];
  for (const c of st.counties) {
    const v = c.owner === 'none' ? -99 : riotRate(st, c).v, r = Math.min(100, (c.riot ?? 0) + v);
    if (calm(st, c) && c.siege) continue; // 城外有兵，暂且搁下
    c.riot = r < 1 ? undefined : r;
    if (r >= 100) up.push(c);
  }
  for (const c of up) if ((c.riot ?? 0) >= 100) rise(st, c);
}
/** 每季一回 */
export function settleTick(st: GameState, aiAll: boolean) {
  tidyHeld(st);
  tameTick(st, aiAll);
  stale(st);
  riotTick(st);
}
/** 眼看就要闹起来的几处 */
export const brewing = (st: GameState, f: FacId) => landOf(st, f).filter((c) => (c.riot ?? 0) >= RIOT.warn);
