// 指着地图上一处（手机长按）说什么：先说是哪里、归谁，再照眼下的图式说那一样的来龙去脉；指着一面旗，说这支兵马。
// 城池、势力面板里已有的说法直接拿来用，不另写一份。图式在 map/modes.ts。
import { armiesAt, armiesOf, armyById } from '../../engine/core/armies';
import { TERRAIN, UNITS } from '../../engine/core/content';
import { GOODS } from '../../engine/core/tradedata';
import { WARY } from '../../engine/core/rules';
import type { Army, County, FacId, GameState } from '../../engine/core/types';
import { hz, men, q, sgn } from '../../engine/core/units';
import { atWar, char, claimed, countiesOf, county, enemiesOf, facName, govOf, junSites, rel, size } from '../../engine/core/util';
import { apart, power, restingOpinion } from '../../engine/world/facts';
import { atGate, garrison, nextStorm, recruitLimit } from '../../engine/world/field';
import { armyVisible, known, roughBatt, visibleSet } from '../../engine/world/fog';
import { holdOf, whyNoLevy } from '../../engine/world/hold';
import { liegeOf, strayOf, subsOf } from '../../engine/world/liege';
import { rivalRealms } from '../../engine/world/rival';
import { depth } from '../../engine/world/ring';
import { heeds, waryOf } from '../../engine/world/wary';
import { demandAt } from '../../engine/econ/supply';
import { priceOf } from '../../engine/econ/trade';
import { tierOf, TIERS } from '../../engine/econ/tier';
import { siteDef } from '../../engine/war/war';
import type { TipData } from '../kit/tip';
import { junTitle, landName, relText, siteKind } from '../kit/words';
import { MODES, TIES, tieOf } from '../map/modes';
import type { MapMode } from '../map/parts';
import { cartTip, goodTip, guardTip, orderTip, pctUp, popTip, type Row, tierTip, yieldTip } from '../panel/citytips';
import { holdTip, riotTip } from '../panel/Hold';
import { strayTip } from '../panel/Liege';
import { dreadTip } from '../panel/Wary';

type Said = Partial<TipData>;
interface Ask { st: GameState; c: County; o: FacId; me: FacId; f: FacId }
/** 面板里的一条提示，标题并作明细的第一行；词条正文不带，地图上只说短的 */
const from = (t: TipData | null): Said => (t ? { rows: [...(t.s ? [[t.h ?? '', t.s, ''] as Row] : []), ...(t.rows ?? [])], b: t.b, why: t.why, ok: t.ok } : {});
const names = (st: GameState, L: FacId[]) => { const t = L.slice(0, 5).map((x) => facName(st, x)).join('、'); return L.length > 5 ? `${t}等${hz(L.length)}家` : t; };
/** 一家眼下和谁怎样 */
function circle(st: GameState, o: FacId, but?: FacId): Row[] {
  const all = Object.values(st.facs).filter((X) => X.alive && X.id !== o && X.id !== but).map((X) => X.id), F = st.facs[o];
  const L: [string, FacId[], Row[2]][] = [['交战', enemiesOf(st, o).filter((x) => x !== but), 'bad'], ['同盟', all.filter((x) => rel(st, o, x).ally), 'good'], ['附庸', subsOf(st, o).filter((x) => x !== but), ''], ['宗主', F?.overlord && F.overlord !== but ? [F.overlord] : [], ''], ['宿敌', rivalRealms(st, o).filter((x) => x !== but), 'bad']];
  return L.filter((x) => x[1].length).map(([t, l, k]) => [t, names(st, l), k]);
}
const calmly = (L: Row[]): Said => (L.length ? { rows: L } : { b: '与各方均无战事、盟约与附庸。' });
/** 对这个郡有没有宣称、是不是故土 */
const rights = ({ st, c, f }: Ask): Row[] => [
  ...(c.core === f && c.owner !== f ? [['故土', facName(st, f), 'good'] as Row] : c.core !== c.owner && c.core !== 'none' ? [['故土', facName(st, c.core), ''] as Row] : []),
  ...(claimed(st, f, c.jun) && c.owner !== f ? [['宣称', st.facs[f].claims.includes(c.jun) ? '永久有效' : `余${hz((st.facs[f].forged?.[c.jun] ?? st.turn) - st.turn)}季`, 'good'] as Row] : []),
];
const bySeat = (st: GameState, c: County, C = govOf(st, c)): Row[] => (C ? [['太守', C.name, ''], ['政事', String(C.pol), C.pol < 10 ? 'bad' : 'good']] : []);

const TELL: Record<MapMode, (x: Ask) => Said> = {
  owner: ({ st, c, o, me }) => ({ rows: [
    [siteKind(c), junTitle(c), ''],
    ...(c.held ? [['原属', facName(st, c.held.of), 'bad'] as Row] : []),
    ...(o !== me && o !== 'none' ? [['邦交', relText(st, o), ''] as Row] : []),
    ['人口', q('pop', c.pop), ''], ['民心', String(Math.round(c.order)), c.order < 40 ? 'bad' : ''], ['守备', men(garrison(st, c)), ''], ['等第', TIERS[tierOf(c)].name, ''],
  ] }),
  hold: (x) => {
    const { st, c, o, me } = x, r = Math.round(c.riot ?? 0), h = holdOf(st, c), a = from(o === me || h === 'held' ? holdTip(st, c) : null), b = o === me && r >= 1 ? from(riotTip(st, c)) : {};
    const rows = [...(a.rows ?? (o === me ? [['名分', '已治', 'good'] as Row] : [])), ...(b.rows ?? []), ...(h === 'held' ? [] : rights({ ...x, f: me }))];
    return { rows, b: b.b ?? a.b ?? (rows.length ? undefined : '本方对此郡没有宣称。') };
  },
  liege: ({ st, o }) => {
    const up = liegeOf(st, o), subs = subsOf(st, o);
    if (up) { const t = strayTip(st, o); return { rows: [['宗主', facName(st, up), ''], ['离心', String(Math.round(strayOf(st, o))), ''], ...(t.rows ?? [])], why: t.why }; }
    return subs.length ? { rows: subs.map((s): Row => [facName(st, s), `离心 ${Math.round(strayOf(st, s))}`, strayOf(st, s) >= 50 ? 'bad' : '']) } : { b: '既无宗主，亦无附庸。' };
  },
  zhou: ({ st, c, o, me }) => { const L = junSites(st, c.jun); return { h: junTitle(c), s: c.zhou, rows: L.map((x): Row => [x.name, facName(st, x.owner), x.owner === me ? 'good' : '']), ok: L.length > 1 && L.every((x) => x.owner === o) && o !== 'none' ? ['全郡归一'] : undefined }; },
  terrain: ({ c }) => { const T = TERRAIN[c.terrain], d = siteDef(c); return { rows: [['地形', landName(c.terrain), ''], ['守方加成', pctUp(1 + T.def), ''], ...(d > 1 ? [['地势', pctUp(d), 'good'] as Row] : []), ['战场宽度', `每方${men(T.width)}人`, '']] }; },

  diplo: (x) => {
    const { st, o, f } = x;
    if (o === f) return calmly([...circle(st, o), ...rights(x)]);
    const k = tieOf(st, f, o), r = rel(st, f, o);
    return { rows: [...(k < 0 ? [] : [['名分', k === 5 ? `停战，余${hz(r.truce)}季` : TIES[k].t, k === 0 || k === 4 ? 'bad' : k === 5 ? '' : 'good'] as Row]), ['好感', sgn(r.opinion), r.opinion < 0 ? 'bad' : 'good'], ...circle(st, o, f), ...rights(x)] };
  },
  love: ({ st, o, f }) => {
    if (o === f) return calmly(circle(st, o));
    const r = rel(st, f, o), v = Math.round(r.opinion), to = Math.round(restingOpinion(st, f, o, r));
    return { rows: [['好感', sgn(v), v < 0 ? 'bad' : 'good'], ...(to !== v && !r.war ? [['渐趋', sgn(to), ''] as Row] : [])] };
  },
  wary: ({ st, o, f }) => {
    const v = (x: FacId) => Math.round(waryOf(st, f, x));
    if (o === f) { const L = Object.values(st.facs).filter((X) => X.alive && heeds(st, X.id, f) && v(X.id) >= 1).map((X) => X.id).sort((a, b) => v(b) - v(a)).slice(0, 6); return L.length ? { rows: L.map((x): Row => [facName(st, x), String(v(x)), v(x) >= WARY.join ? 'bad' : '']) } : { b: '各方均无戒心。' }; }
    if (!heeds(st, o, f)) return { b: '不计戒心。朝廷、叛军、附庸与塞外部族均属此类。' };
    const t = dreadTip(st, f, o);
    return { rows: [['戒心', String(v(o)), ''], ...(t.rows ?? [])], why: t.why, ok: t.ok };
  },
  might: ({ st, o, f }) => {
    const n = armiesOf(st, o).reduce((s, a) => s + size(a), 0), subs = subsOf(st, o);
    return { rows: [...(o === f ? [] : [['军力对比', `${Math.round((power(st, o) / Math.max(1, power(st, f))) * 100)}%`, ''] as Row]), ['兵力', known(st, st.player, o) ? men(n) : roughBatt(n), ''], ['城池', String(countiesOf(st, o).length), ''], ...(subs.length ? [['附庸', names(st, subs), ''] as Row] : [])] };
  },

  order: ({ st, c }) => from(orderTip(st, c)),
  pop: ({ st, c }) => from(popTip(st, c)),
  dev: ({ c }) => { const t = tierTip(c); return { rows: [['等第', t.h!, '']], b: t.b }; },
  coin: ({ st, c }) => from(yieldTip(st, c, 'C')),
  grain: ({ st, c }) => from(yieldTip(st, c, 'F')),
  gov: ({ st, c, o, me }) => { const L = bySeat(st, c); return L.length ? { rows: L } : o === me ? { why: [county(st, c.jun)?.owner === me ? '太守空缺' : '郡治不在手中，无法任命太守'] } : { why: ['太守空缺'] }; },
  trade: ({ st, c }) => (c.good ? { rows: [['特产', GOODS[c.good].name, ''], ['行情', String(priceOf(st, c.good)), '']], b: goodTip(st, c)!.b } : { b: '此地没有特产。' }),

  fort: ({ st, c }) => {
    const t = from(guardTip(st, c)), def = TERRAIN[c.terrain].def, S = c.siege, n = nextStorm(st, c.id);
    const more: Row[] = [...(def > 0 ? [[landName(c.terrain), pctUp(1 + def), 'good'] as Row] : []), ...(S && S.p > 0 ? [['攻方', facName(st, S.by), ''], ['围城', `${Math.round(S.p * 100)}%`, 'bad'], ['下次攻城', n ? `${hz(n)}日后` : '今日', '']] as Row[] : [])];
    return { ...t, rows: [...(t.rows ?? []), ...more] };
  },
  levy: ({ st, c, o, me }) => {
    if (o !== me) return { b: '非本方之地。' };
    const no = whyNoLevy(st, c) ?? (c.siege && c.siege.p > 0 ? '城被围，不能征兵' : null);
    return no ? { why: [no] } : { rows: [['本季可征', `${men(Math.max(0, recruitLimit(c) - (c.rec ?? 0)))}人`, ''], ['每季上限', `${men(recruitLimit(c))}人`, '']] };
  },
  supply: ({ st, c, me }) => {
    const t = cartTip(st, c), d = demandAt(st, me, c.id);
    if (!t) return { b: '本方粮道不及此地。' };
    const a = from(t);
    return { rows: [...(a.rows ?? []), ...(d > 0 ? [['驻军', `${men(d)}人`, ''] as Row] : [])], why: c.raided && c.raided > st.turn ? ['粮道被劫'] : undefined };
  },
  sight: ({ st, c, o, me }) => {
    const vis = visibleSet(st, me), n = Math.floor(depth(st, me, o)), here = armiesAt(st, c.id).filter((a) => armyVisible(st, me, a, vis));
    return { rows: [...(n ? [['眼线', String(n), 'good'] as Row] : []), ...here.slice(0, 6).map((a): Row => [char(st, a.gen)?.name ?? '无主将', `${men(size(a))}人`, a.fac === me ? 'good' : atWar(st, me, a.fac) ? 'bad' : ''])], ...(!vis.has(c.id) && o !== me ? { why: ['斥候未至，驻军不明'] } : here.length ? {} : { b: '此地无军团驻扎。' }) };
  },
};

/** 与两家有关、尚未通使的，说不出更多 */
const FARAWAY: MapMode[] = ['diplo', 'love', 'wary', 'might'];
export function placeTip(st: GameState, mode: MapMode, eye: FacId, id: string): TipData | null {
  const c = county(st, id);
  if (!c) return null;
  const o = c.owner, x: Ask = { st, c, o, me: st.player, f: eye }, ties = MODES[mode].g === 'ties' || mode === 'liege';
  const say = ties && o === 'none' ? { b: '无主之地。' } : FARAWAY.includes(mode) && o !== eye && apart(st, eye, o) ? { b: '相距过远，尚未通使。' } : TELL[mode](x);
  return { h: ties ? facName(st, o) : c.name, s: ties ? c.name : facName(st, o), ...say };
}
/** 一支兵马：谁带、多少人、什么兵、往哪里去 */
export function armyTip(st: GameState, id: string): TipData | null {
  const a = armyById(st, id);
  if (!a) return null;
  const to = a.order.k === 'hold' ? undefined : county(st, a.order.to), all = armiesAt(st, a.loc).filter((x) => x.fac === a.fac && x.leg?.to === a.leg?.to), lead = (x: Army) => char(st, x.gen)?.name ?? '无主将';
  // 几支军团合成一面旗：各说各的主将和人数
  if (all.length > 1) return { h: `${hz(all.length)}支军团`, s: facName(st, a.fac), rows: [...all.sort((x, y) => size(y) - size(x)).slice(0, 7).map((x): Row => [lead(x), `${men(size(x))}人`, '']), ['合计', `${men(all.reduce((s, x) => s + size(x), 0))}人`, '']] };
  return { h: lead(a), s: facName(st, a.fac), rows: [
    ['兵力', `${men(size(a))}人`, ''], ...(['inf', 'arc', 'cav'] as const).filter((u) => a[u] > 0).map((u): Row => [UNITS[u].name, men(a[u]), '']),
    ['士气', String(Math.round(a.morale)), a.morale < 40 ? 'bad' : ''], ['军令', !to ? '固守' : atGate(a) ? `正攻${to.name}` : `${a.order.k === 'attack' ? '进攻' : '移往'}${to.name}`, ''],
  ] };
}
