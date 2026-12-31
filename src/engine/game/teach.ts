// 教学局：新手教程专用的一局。以中平元年（184 年）春的幽州为底，城池归属和四邻关系为讲解另作安排，与史实不同。
// 每一课都从头布置：先补上前面各课办成的事，再备齐这一课要用的人、钱、兵、邻居。同一课不论从哪里进来，起点都一样。
import { addArmy, keepArmies } from '../core/armies';
import { dropMods, stale } from '../core/memo';
import type { Army, BuildTarget, FacId, GameState, Teach } from '../core/types';
import { absDay, char, countiesOf, county, rel } from '../core/util';
import { setOwner } from '../world/land';
import { GUEST } from '../world/ring';
import { sway } from '../world/wary';
import { enqueue } from '../econ/build';
import { rankBuilds } from '../econ/tend';
import { countyOut } from '../econ/yields';
import { fillOffices, setAdvisor, setGovernor } from '../people/posts';
import { DEFS, fire } from '../tales/events';
import { newGame } from './start';

export const LESSON_IDS = ['map', 'time', 'term', 'city', 'people', 'army', 'foe', 'friend', 'aim', 'trade', 'home', 'event', 'late'] as const;
export type LessonId = (typeof LESSON_IDS)[number];
/** 这一课放开哪几样（平时军议不问、任务不走） */
const OPEN: Partial<Record<LessonId, Teach['open']>> = { army: ['council'], aim: ['tree'] };

const ME = 'liubei', SEED = 1840;

// —— 布置 ——
/** 这几处归 f，治所定在头一处；原先不在名单上的让出来 */
function hold(st: GameState, f: FacId, ids: string[], cap = ids[0]) {
  for (const c of countiesOf(st, f)) if (!ids.includes(c.id)) setOwner(st, c, 'none');
  for (const id of ids) {
    const c = county(st, id);
    setOwner(st, c, f);
    c.core = f; c.siege = undefined; c.governor = undefined;
  }
  const F = st.facs[f];
  F.alive = true; F.overlord = undefined; F.capital = cap;
  dropMods(F);
}
/** 一支军队：没有就新立，有就照数补齐，驻在 at */
function troop(st: GameState, f: FacId, gen: string | undefined, at: string, inf: number, cav: number, arc: number, morale = 85): Army {
  let a = st.armies.find((x) => (gen ? x.gen === gen : x.fac === f && x.loc === at && !x.gen));
  if (!a) addArmy(st, (a = { id: 'a' + st.nextId++, fac: f, gen, inf, cav, arc, morale, loc: at, order: { k: 'hold' } }));
  Object.assign(a, { fac: f, inf, cav, arc, morale, loc: at, order: { k: 'hold' }, dest: undefined, leg: undefined, halt: undefined });
  return a;
}
/** 府库至少有这么些 */
function purse(st: GameState, min: Partial<Record<'coin' | 'grain' | 'manpower' | 'prestige' | 'iron' | 'horse' | 'sci' | 'legit', number>>) {
  const F = st.facs[ME];
  for (const [k, v] of Object.entries(min) as [keyof typeof min, number][]) F[k] = Math.max(F[k], v);
}
/** 两家的关系重新写过 */
function tie(st: GameState, a: FacId, b: FacId, opinion: number, war = false) {
  Object.assign(rel(st, a, b), { opinion, war, ally: false, truce: 0, score: 0, since: war ? st.turn : undefined, kin: undefined, hostage: undefined });
}

/** 某人来归 */
function enlist(st: GameState, id: string, loyalty = 75) {
  const ch = char(st, id);
  if (ch) Object.assign(ch, { fac: ME, status: 'active', loyalty, captor: undefined, loc: undefined });
}
/** 一项工程只差最后一点，下次结算就成 */
function almost(st: GameState, cid: string, t: BuildTarget) {
  const c = county(st, cid);
  c.queue = [];
  enqueue(st, c, t);
  const q = c.queue[0];
  if (q) q.done = Math.max(0, q.cost - countyOut(st, c).P / 6);
}

/** 各课共同的起点 */
function base(): GameState {
  const st = newGame({ player: ME, scenario: '184', mode: 'expected', seed: SEED, level: 'easy' });
  Object.assign(st, { pending: [], log: [], news: [], counsels: undefined, report: undefined });
  for (const F of Object.values(st.facs)) { F.scheme = null; F.woo = undefined; }
  // 刘备军据涿郡、上谷、居庸关；代郡无主；公孙瓒军在易京、右北平；黑山军在黑山、中山、安喜；广阳仍归黄巾军
  hold(st, 'zhangyan', ['zhongshan', 'anxi', ...countiesOf(st, 'zhangyan').map((c) => c.id)], 'heishan');
  hold(st, 'gongsunzan', ['youbeiping', 'yijing']);
  hold(st, ME, ['zhuojun', 'shanggu', 'juyong']);
  const dai = county(st, 'daijun');
  setOwner(st, dai, 'none');
  dai.governor = undefined;
  st.facs.wuhuan.overlord = undefined;
  st.facs.zhangyan.rebel = undefined; // 黑山军在这一局里算寻常诸侯，占据之地、和约都照常规讲
  const near = new Set(['zhuojun', 'shanggu', 'juyong', 'daijun', 'zhongshan', 'anxi', 'yijing', 'youbeiping', 'guangyang']);
  keepArmies(st, (a) => !near.has(a.loc) && a.fac !== ME && a.fac !== 'gongsunzan');
  troop(st, 'huangjin', 'chengyuanzhi', 'guangyang', 2, 0, 1, 70);
  troop(st, 'gongsunzan', 'gongsunzan', 'yijing', 2, 3, 0);
  troop(st, 'zhangyan', undefined, 'zhongshan', 2, 0, 1, 70);
  troop(st, ME, 'guanyu', 'zhuojun', 3, 1, 1);
  troop(st, ME, 'zhangfei', 'juyong', 2, 2, 0);
  // 四邻：公孙瓒军友善，乌桓和气，黑山军冷淡，黄巾军交战
  for (const f of Object.keys(st.facs)) if (f !== ME) tie(st, ME, f, Math.max(0, rel(st, ME, f).opinion), f === 'huangjin');
  tie(st, ME, 'gongsunzan', 30);
  tie(st, ME, 'wuhuan', 35);
  tie(st, ME, 'zhangyan', -20);
  // 人事空着，留给玩家安排
  const F = st.facs[ME];
  setAdvisor(st, ME, 'advisor', undefined); setAdvisor(st, ME, 'steward', undefined);
  F.offices = {}; F.research = null;
  for (const id of ['guanyu', 'zhangfei', 'jianyong']) { const ch = char(st, id); if (ch) { ch.fac = ME; ch.status = 'active'; ch.loyalty = 80; } }
  for (const c of countiesOf(st, ME)) { c.order = 70; c.queue = []; }
  purse(st, { coin: 900, grain: 420, manpower: 12, prestige: 120, iron: 40, horse: 20, legit: 60 });
  dropMods(F);
  stale(st);
  return st;
}

/** 学过的课留下的成果，后面的课接着用 */
const DONE: Partial<Record<LessonId, (st: GameState) => void>> = {
  // 城池：涿郡开了市镇、任了太守、托付营建；上谷民心与人口已补；居庸关有市坊
  city: (st) => {
    const z = county(st, 'zhuojun'), s = county(st, 'shanggu'), j = county(st, 'juyong');
    z.tiles[6].imp = 'town'; z.tiles[6].lvl = 1; z.tend = 'grain';
    setGovernor(st, 'zhuojun', 'jianyong');
    s.pop += 1; j.blds.market = 1;
    for (const c of [z, s, j]) { const best = rankBuilds(st, c, c.tend)[0]; if (best) enqueue(st, c, best.t); }
  },
  // 人物：程昱为军师，邓茂归降，关羽受封，官署补齐
  people: (st) => {
    for (const id of ['chengyu', 'dengmao']) enlist(st, id);
    setAdvisor(st, ME, 'advisor', 'chengyu');
    const g = char(st, 'guanyu')!; g.titled = true; g.loyalty = 95;
    fillOffices(st, ME, 1);
  },
  // 军队：广阳已归本方，守军溃散；三城有军营，两军补足
  army: (st) => {
    for (const id of ['zhuojun', 'shanggu', 'juyong']) county(st, id).blds.barracks = 1;
    keepArmies(st, (a) => a.loc !== 'guangyang');
    const g = county(st, 'guangyang');
    setOwner(st, g, ME); g.reg = ME; // 编户已毕
    g.order = 55; g.governor = undefined; g.siege = undefined;
    troop(st, ME, 'guanyu', 'zhuojun', 6, 1, 3);
    troop(st, ME, 'zhangfei', 'guangyang', 2, 4, 0);
  },
  // 宣战：中山、安喜依和约归本方，编户已毕，与黑山军停战
  foe: (st) => {
    for (const [id, order] of [['zhongshan', 45], ['anxi', 50]] as [string, number][]) {
      const c = county(st, id);
      setOwner(st, c, ME); c.core = c.reg = ME;
      c.order = order; c.governor = undefined; c.siege = undefined;
    }
    keepArmies(st, (a) => a.loc !== 'zhongshan' && a.loc !== 'anxi');
    troop(st, ME, 'guanyu', 'zhongshan', 6, 1, 3);
    tie(st, ME, 'zhangyan', -40);
    rel(st, ME, 'zhangyan').truce = 8;
  },
  // 外交：与公孙瓒军结盟，与乌桓互市，代郡归附
  friend: (st) => {
    tie(st, ME, 'gongsunzan', 55);
    rel(st, ME, 'gongsunzan').ally = true;
    rel(st, ME, 'wuhuan').mart = st.turn;
    const d = county(st, 'daijun');
    setOwner(st, d, ME); d.core = d.reg = ME;
    d.order = 45; d.governor = undefined;
  },
  // 任务：桃园结义已成；方略得两项，正研究第三项；理念入一槽
  aim: (st) => {
    const F = st.facs[ME];
    F.techs = ['daitian', 'lianbing']; F.research = 'chaju';
    F.groups = ['nongzhan']; F.ideas = { nongzhan: 1 };
    dropMods(F);
  },
};
/** 这一课另外要备的 */
const PREP: Partial<Record<LessonId, (st: GameState) => void>> = {
  // 上谷民心低，宜赈济；居庸关的市坊下月就成
  city: (st) => {
    county(st, 'shanggu').order = 40;
    almost(st, 'juyong', { kind: 'bld', b: 'market' });
  },
  // 俘虏一人，在野名士数人
  people: (st) => {
    const d = char(st, 'dengmao')!;
    d.status = 'captive'; d.captor = ME; d.loyalty = 30; d.known = true;
    char(st, 'guanyu')!.loyalty = 70;
  },
  // 三处都有军营，一季可征九千人；广阳城防残破，守军不多
  army: (st) => {
    for (const id of ['zhuojun', 'shanggu', 'juyong']) county(st, id).blds.barracks = 2;
    county(st, 'guangyang').blds.walls = 0;
    troop(st, 'huangjin', 'chengyuanzhi', 'guangyang', 2, 0, 1, 45);
    purse(st, { coin: 900, grain: 500, manpower: 16, iron: 60, horse: 40 });
  },
  // 门客在黑山军经营已久，眼线够造作一桩名目；中山城防残破，野战之军已撤走；黑山军久战疲敝，府库尚有余钱；公孙瓒军的戒心已过五十
  foe: (st) => {
    st.facs[ME].claims = [];
    st.facs[ME].ring = { zhangyan: { n: 45, by: GUEST, at: st.turn - 6 } };
    sway(st, ME, 'gongsunzan', 54); sway(st, ME, 'han', 22);
    county(st, 'zhongshan').blds.walls = 0;
    keepArmies(st, (a) => a.loc !== 'zhongshan');
    Object.assign(st.facs.zhangyan, { coin: 260, exhaustion: 24 });
    purse(st, { coin: 900, grain: 600, manpower: 16 });
  },
  // 公孙瓒军的好感差一次赠礼就够结盟；蔡邕赋闲，可以出使
  friend: (st) => {
    tie(st, ME, 'gongsunzan', 10);
    enlist(st, 'caiyong');
    purse(st, { coin: 900, grain: 600, manpower: 16, prestige: 160 });
  },
  // 已得两项方略，理念可开一槽
  aim: (st) => {
    st.facs[ME].techs = ['daitian', 'lianbing'];
    dropMods(st.facs[ME]);
    purse(st, { coin: 900, grain: 600, manpower: 16, sci: 160 });
  },
  // 宗亲外戚好感为负，宜加恩赏
  trade: (st) => {
    const E = st.facs[ME].estates?.waiqi;
    if (E) E.app = -20;
    purse(st, { coin: 900, grain: 600, manpower: 16 });
  },
  // 关羽尚未成婚
  home: (st) => purse(st, { coin: 900, grain: 600, manpower: 16 }),
  // 三日之后名士求见；军师有一策待裁定
  event: (st) => {
    const d = DEFS.find((x) => x.id === 'scholar');
    if (d) for (const ev of fire(st, d, [ME])) st.pending.push({ ...ev, at: absDay(st) + 3 });
    st.counsels = [{ by: 'chengyu', k: 'farm', t: '', cost: 80, turn: st.turn }];
    purse(st, { coin: 900, grain: 600, manpower: 16 });
  },
  // 假定本方已尽有幽、冀、并三州的朝廷郡县，黑山军已称臣，用来说明大役、爵位、内忧、附庸与收官
  late: (st) => {
    for (const c of st.counties) {
      if (!['幽州', '冀州', '并州'].includes(c.zhou) || (c.owner !== 'han' && c.owner !== 'none')) continue;
      setOwner(st, c, ME); c.reg = ME;
      c.order = 65; c.governor = undefined; c.siege = undefined;
    }
    keepArmies(st, (a) => a.fac === ME || county(st, a.loc).owner !== ME);
    tie(st, ME, 'han', 20); tie(st, ME, 'zhangyan', 45);
    Object.assign(st.facs.zhangyan, { overlord: ME, vassalSince: st.turn - 14 });
    st.facs[ME].strain = 46;
    purse(st, { coin: 4000, grain: 4000, manpower: 40, prestige: 320, legit: 85 });
  },
};

export function teachGame(id: LessonId): GameState {
  const st = base();
  for (const x of LESSON_IDS) { if (x === id) break; DONE[x]?.(st); }
  PREP[id]?.(st);
  st.tutorial = { id, i: -1, top: -1, open: OPEN[id] };
  stale(st);
  return st;
}
