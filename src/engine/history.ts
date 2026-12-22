// 史实与演义事件（官渡之后）：按局势改写。条件看的是“谁在哪、谁还活着、谁和谁打仗”，
// 而不是固定的年份；人物不在、地盘易手，事件就不发生或换一种说法。标“演义”的是《三国演义》的名场面。
import { borders, canDeclare, declareWar, defect, makeAlliance, makePeace, power, setAdvisor, setGeneral } from './diplo';
import type { FacSpec } from '../data/scenarios';
import { active, addMod, alive, anfu, claim, type EventDef, facOf, hurtPct, largest, owns, ruledBy, tell, tellWorld } from './evkit';
import { junOf, raise, transfer } from './factions';
import { heirCandidates, kill, makeVassal, seats, stateName } from './life';
import { crossing, neighbors } from './map';
import type { Army, FacId, GameState } from './types';
import { allied, armiesAt, armiesOf, atWar, char, countiesOf, county, facName, log, rand, rel, size, turnOf, yearOf } from './util';
import { eliminate } from './war';
import { refreshName } from './names';

// —— 小工具 ——
const year = (st: GameState) => yearOf(st.turn);
const season = (st: GameState) => (st.turn - 1) % 4; // 0 春 1 夏 2 秋 3 冬
const armyOf = (st: GameState, gen: string) => st.armies.find((a) => a.gen === gen);
const near = (st: GameState, f: FacId, from: string) => {
  const o = county(st, from);
  return countiesOf(st, f).filter((c) => c.id !== from).sort((a, b) => Math.hypot(a.lon - o.lon, a.lat - o.lat) - Math.hypot(b.lon - o.lon, b.lat - o.lat))[0];
};
/** 把一处地点直接交给另一家（降、借、割让），不打仗 */
export function cede(st: GameState, id: string, to: FacId) {
  const c = county(st, id);
  const old = c.owner;
  if (old === to) return;
  for (const a of armiesAt(st, id).filter((x) => x.fac === old)) {
    const back = near(st, old, id);
    if (back) { a.loc = back.id; a.order = { k: 'hold' }; } else st.armies = st.armies.filter((x) => x !== a);
  }
  c.owner = to; c.siege = undefined; c.queue = []; c.governor = undefined; c.captured = st.turn;
  const fo = st.facs[old];
  if (fo?.alive) {
    const rest = countiesOf(st, old);
    if (!rest.length) eliminate(st, old, to);
    else if (fo.capital === id) fo.capital = (rest.find((x) => x.kind === 'seat') ?? rest[0]).id;
  }
}
function spawn(st: GameState, f: FacId, loc: string, inf: number, cav = 0, arc = 0, gen?: string): Army {
  const a: Army = { id: 'a' + st.nextId++, fac: f, inf, cav, arc, morale: 70, loc, order: { k: 'hold' } };
  st.armies.push(a);
  if (gen) setGeneral(st, a.id, gen);
  return a;
}
/** 一家人在某几个郡（含县城关隘）里的地点 */
const sitesIn = (st: GameState, f: FacId, juns: string[]) => countiesOf(st, f).filter((c) => juns.includes(c.jun));
/** 比自己强得多、又接壤的邻居 */
function threatTo(st: GameState, f: FacId, k = 1.8): FacId | null {
  const pf = power(st, f);
  const ns = Object.keys(st.facs).filter((o) => o !== f && st.facs[o].alive && !st.facs[o].minor && borders(st, f, o) && power(st, o) >= pf * k);
  return ns.sort((a, b) => (b === 'cao' ? 1 : 0) - (a === 'cao' ? 1 : 0) || power(st, b) - power(st, a))[0] ?? null;
}
const loyUp = (st: GameState, id: string, v: number) => { const c = char(st, id); if (c) c.loyalty = Math.max(0, Math.min(100, c.loyalty + v)); };
const enemyNear = (st: GameState, a: Army) => neighbors(a.loc).filter((n) => atWar(st, a.fac, county(st, n).owner));
/** 被擒：status 改为俘虏 */
function capture(st: GameState, id: string, by: FacId) {
  const c = char(st, id);
  if (!c || c.status !== 'active') return;
  for (const a of st.armies) if (a.gen === id) a.gen = undefined;
  for (const x of st.counties) if (x.governor === id) x.governor = undefined;
  c.status = 'captive'; c.captor = by; c.capturedAt = st.turn;
}
/** 强制进位为帝（禅让、劝进） */
function crown(st: GameState, f: FacId, name?: string) {
  const F = st.facs[f];
  F.rank = 3;
  F.title = name ?? F.title ?? stateName(st, f);
  F.name = F.title;
  if (st.flags.emperor && st.flags.emperor !== 'gone') st.flags.emperor = 'gone';
  F.legit = Math.min(100, F.legit + 10);
  log(st, `${char(st, F.ruler)?.name}即皇帝位，国号${F.title}`);
}

const JING_N = ['nanyang', 'xiangyang', 'nanjun'];
const HEBEI = ['weijun', 'zhaoguo', 'julu', 'changshan', 'zhongshan', 'bohai', 'hejian', 'qinghe', 'anping'];
const LIUQI: FacSpec = { id: 'liuqi', name: '刘琦', ruler: 'liuqi', color: '#8E9B6A', capital: 'jiangxia', grain: 180, coin: 90, manpower: 5, iron: 3, horse: 2, prestige: 15, legit: 50, minor: true, note: '刘表长子，据江夏自守' };
/** 握有河北大半的一家 */
function hebei(st: GameState): FacId | null {
  const n = new Map<FacId, number>();
  for (const j of HEBEI) { const o = county(st, j).owner; if (st.facs[o]?.alive && !st.facs[o].rebel && !st.facs[o].court && o !== 'wuhuan') n.set(o, (n.get(o) ?? 0) + 1); }
  return [...n].find(([, v]) => v >= 4)?.[0] ?? null;
}
/** 益州请来的外援：荆州有立足之地、有名望、有兵。玩家合乎条件就先请玩家，否则请刘备 */
function rushuGuest(st: GameState): FacId | null {
  const ok = (f: FacId | null): f is FacId => !!f && f !== 'liuzhang' && alive(st, f) && !st.facs[f].minor && !st.facs[f].overlord && !atWar(st, f, 'liuzhang')
    && countiesOf(st, f).some((c) => c.zhou === '荆州') && st.facs[f].prestige >= 25 && armiesOf(st, f).reduce((n, a) => n + size(a), 0) >= 6;
  if (ok(st.player)) return st.player;
  const lb = facOf(st, 'liubei');
  return ok(lb) && year(st) >= 209 ? lb : null;
}
const rushuBy = (st: GameState): FacId | null => { const f = String(st.flags.rushuBy ?? (st.flags.rushu ? 'liubei' : '')); return alive(st, f) ? f : null; };
const NANZHONG = ['yizhou', 'yongchang', 'yuexi', 'zangke'];

export const HISTORY: EventDef[] = [
  // —— 建安六年：刘备依刘表 ——
  {
    id: 'yi_liubiao',
    who: (st) => (st.player === 'liubiao' ? 'liubiao' : 'liubei'),
    when: (st) => alive(st, 'liubei') && alive(st, 'liubiao') && st.turn >= turnOf(201, 0) && st.facs.liubei.ruler === 'liubei' && seats(st, 'liubei') <= 1
      && !atWar(st, 'liubei', 'liubiao') && owns(st, 'liubiao', 'xinye') && rel(st, 'liubei', 'liubiao').opinion > -30,
    make: (st, f) => f === 'liubiao' ? {
      title: '刘备来投', portrait: '刘备',
      body: '刘备兵败汝南，派孙乾来荆州求援。刘表素闻其名，亲自出城相迎，待为上宾。蔡瑁、蒯越私下进言：刘备是一代枭雄，不可久留。',
      options: [
        { id: 'take', label: '以新野借之，使北拒曹操', effects: ['新野归刘备，与刘备结盟', '刘备替你守北门', '蔡瑁忠诚 −10'] },
        { id: 'gift', label: '赠以钱粮，请往别处', effects: ['粮 −60，刘备好感 +10'] },
        { id: 'refuse', label: '婉言谢绝', effects: ['刘备好感 −30'] },
      ],
    } : {
      title: '南依刘表', portrait: '刘表',
      body: '汝南难守，曹操亲征在即。刘表遣使相迎，愿把新野一县借给你屯兵，在北面抵挡曹操。',
      options: [
        { id: 'take', label: '南投刘表，屯驻新野', effects: ['得新野县城，与刘表结盟', '各军移驻新野，粮 +80，新募 1.5 营', '刘表帐下蔡瑁等人心生忌惮'] },
        { id: 'xu', label: '只求钱粮，不肯寄人篱下', effects: ['粮 +60，名望 +3'] },
        { id: 'refuse', label: '留在原地，独力支撑', effects: ['全军士气 +8', '刘表好感 −30'] },
      ],
    },
    apply: (st, f, opt) => {
      if (opt === 'gift' || opt === 'xu') { st.facs.liubiao.grain = Math.max(0, st.facs.liubiao.grain - 60); st.facs.liubei.grain += 60; rel(st, 'liubei', 'liubiao').opinion += 10; if (opt === 'xu') st.facs.liubei.prestige += 3; return; }
      if (opt !== 'take') { rel(st, 'liubei', 'liubiao').opinion -= 30; if (f === 'liubei') for (const a of armiesOf(st, 'liubei')) a.morale = Math.min(100, a.morale + 8); return; }
      cede(st, 'xinye', 'liubei');
      makeAlliance(st, 'liubei', 'liubiao');
      const L = st.facs.liubei;
      for (const a of armiesOf(st, 'liubei')) if (county(st, a.loc).owner !== 'liubei') { a.loc = 'xinye'; a.order = { k: 'hold' }; }
      if (!countiesOf(st, 'liubei').some((c) => c.kind === 'seat')) L.capital = 'xinye';
      L.grain += 80;
      const a0 = armiesOf(st, 'liubei').find((a) => a.loc === 'xinye') ?? spawn(st, 'liubei', 'xinye', 0);
      a0.inf += 1.5;
      loyUp(st, 'caimao', -10);
      log(st, '刘备南依刘表，屯驻新野');
    },
    ai: () => 'take',
  },
  // —— 徐庶走马荐诸葛 ——
  {
    id: 'xushu',
    who: (st) => facOf(st, 'xushu'),
    when: (st, f) => f !== 'cao' && alive(st, 'cao') && year(st) >= 205 && char(st, 'zhugeliang')?.status === 'free' && char(st, 'caocao')?.status === 'active',
    make: () => ({
      title: '徐庶辞行', portrait: '徐庶',
      body: '曹操得了徐庶的母亲，写信召他。徐庶指着心口说：“本想与将军共图王霸之业，凭的就是这方寸之心。如今老母被擒，方寸已乱，留下也无益，就此告别。”临行，举荐南阳诸葛亮。',
      options: [
        { id: 'let', label: '洒泪相送', effects: ['徐庶北去', '他荐了卧龙：三顾茅庐的花费减半'] },
        { id: 'keep', label: '强留徐庶', effects: ['徐庶留下，忠诚 −35', '大义 −3'] },
      ],
    }),
    apply: (st, f, opt) => {
      if (opt === 'let') { defect(st, 'xushu', 'cao'); st.flags.jianzhuge = f; }
      else { loyUp(st, 'xushu', -35); st.facs[f].legit -= 3; }
    },
    ai: () => 'let',
  },
  // —— 建安十二年：北征乌桓 ——
  {
    id: 'bailang',
    who: (st) => hebei(st),
    when: (st, f) => year(st) >= 198 && alive(st, 'wuhuan') && !st.facs.wuhuan.overlord && !allied(st, f, 'wuhuan') && (borders(st, f, 'wuhuan') || countiesOf(st, f).some((c) => c.zhou === '幽州')),
    make: (st, f) => ({
      title: '北征乌桓', portrait: '蹋顿',
      body: `${st.fired.includes('yuanshao_death') && f !== 'yuan' ? '袁氏余党北逃乌桓，' : ''}蹋顿屡犯边境，幽、冀百姓被掳去十余万户。${active(st, 'guojia', f) ? '郭嘉说：“胡人仗着路远，必不设防。趁其无备，突然袭击，可一举破之。兵贵神速。”' : '诸将多以为远征劳师，不如固守。'}`,
      options: [
        { id: 'raid', label: '出卢龙塞，奔袭柳城', effects: ['粮 −150', '胜算七成：斩蹋顿，得其王庭，马 +20；余部归附，为你附庸', '失利则主力折损 2 营、士气 −20', active(st, 'guojia', f) ? '郭嘉随军，水土不服，可能病逝' : ''].filter(Boolean) },
        { id: 'he', label: '开互市，约为婚姻', effects: ['钱 −120，马 +10', '与乌桓罢兵，好感 +40'] },
        { id: 'wait', label: '北地苦寒，暂且罢兵', effects: ['乌桓仍为边患：幽、冀诸郡民心 −5'] },
      ],
    }),
    apply: (st, f, opt) => {
      const F = st.facs[f];
      if (opt === 'wait') { for (const c of countiesOf(st, f)) if (c.zhou === '幽州' || c.zhou === '冀州') c.order = Math.max(0, c.order - 5); return; }
      if (opt === 'he') { F.coin -= 120; F.horse += 10; if (atWar(st, f, 'wuhuan')) makePeace(st, f, 'wuhuan'); rel(st, f, 'wuhuan').opinion += 40; log(st, `${F.name}与乌桓和亲互市`); return; }
      F.grain -= 150;
      const p = 0.65 + (active(st, 'zhangliao', f) ? 0.05 : 0) + (active(st, 'guojia', f) ? 0.05 : 0);
      if (rand(st) < p) {
        const court = st.facs.wuhuan.capital;
        if (owns(st, 'wuhuan', court)) cede(st, court, f);
        const t = char(st, 'tadun'); if (t && t.status !== 'dead') kill(st, t, active(st, 'zhangliao', f) ? '于白狼山被张辽所斩' : '战死于白狼山', false, f);
        if (alive(st, 'wuhuan')) makeVassal(st, f, 'wuhuan');
        F.horse += 20; F.prestige += 10;
        log(st, `${char(st, F.ruler)?.name}登白狼山，大破乌桓，斩蹋顿`);
      } else { const a = largest(st, f); if (a) { a.inf = Math.max(0, a.inf - 2); a.morale = Math.max(0, a.morale - 20); } log(st, '北征乌桓不利'); }
      const g = char(st, 'guojia'); if (g && g.status === 'active' && g.fac === f && rand(st) < 0.6) kill(st, g, '从征乌桓，水土不服，病逝');
    },
    ai: (st, f) => (st.facs[f].grain > 250 ? 'raid' : 'wait'),
  },
  // —— 华佗 ——
  {
    id: 'huatuo',
    who: () => 'cao',
    when: (st) => ruledBy(st, 'caocao') === 'cao' && year(st) >= 207,
    make: () => ({
      title: '华佗', portrait: '华佗',
      body: '曹操患头风，每次发作，心烦目眩。华佗为他针灸，针到病除。华佗离家久了想回去，借口妻子有病，一去不返。曹操屡次写信催促，又令郡县遣送，华佗自恃医术，仍不肯动身。',
      options: [
        { id: 'kill', label: '收付狱中，考竟', effects: ['华佗死于狱中', '曹操寿数照旧'] },
        { id: 'keep', label: '厚礼留之，专视头风', effects: ['钱 −60', '曹操可多活两三年'] },
      ],
    }),
    apply: (st, f, opt) => { if (opt === 'keep') { st.facs.cao.coin -= 60; const c = char(st, 'caocao'); if (c) c.dies += 3; } else log(st, '华佗死于狱中'); },
    ai: (st) => (rand(st) < 0.4 ? 'keep' : 'kill'),
  },
  // —— 建安十三年：刘表病逝、刘琮降 ——
  {
    id: 'liubiao_death',
    who: () => 'liubiao',
    when: (st) => ruledBy(st, 'liubiao') === 'liubiao' && year(st) >= 208,
    make: (st) => {
      const T = threatTo(st, 'liubiao');
      return {
        title: '刘表病逝', portrait: '刘表', data: { T: T ?? '' },
        body: `刘表病重，背上生疮而死。蔡瑁、张允要立次子刘琮，长子刘琦被派去做江夏太守。${T ? `此时${facName(st, T)}兵临襄阳，蒯越、傅巽等劝刘琮举州投降。` : ''}`,
        options: [
          { id: 'cong', label: '立次子刘琮', effects: ['刘琮继位，蔡瑁、蒯越一派拥戴', '刘琦不服：五成可能据江夏自立'] },
          { id: 'qi', label: '立长子刘琦', effects: ['刘琦继位，名正言顺：大义 +5', '蔡瑁、蒯越忠诚 −25'] },
          ...(T ? [{ id: 'yield', label: '刘琮举州归降', effects: [`襄阳和水军归${facName(st, T)}，蔡瑁、蒯越等随降`, '江陵和荆南诸郡各自观望，成无主之地', '刘琦不降，你以他为主，据江夏再起'] }] : []),
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const F = st.facs.liubiao;
      const T = String(ev.data?.T ?? '') || null;
      const lb = char(st, 'liubiao')!;
      const qi = char(st, 'liuqi'), cong = char(st, 'liucong');
      const ok = (c: typeof qi) => !!c && c.status === 'active' && c.fac === 'liubiao';
      const surrender = opt === 'yield' && !!T && alive(st, T);
      if ((opt === 'qi' || surrender) && ok(qi)) F.heir = 'liuqi';
      else if (ok(cong)) F.heir = 'liucong';
      kill(st, lb, '病逝', surrender);
      if (opt === 'qi') { loyUp(st, 'caimao', -25); loyUp(st, 'kuaiyue', -25); F.legit += 5; return; }
      if (surrender && T) {
        // 襄阳一郡随刘琮降；江陵与荆南各自观望；刘琦据江夏，另立门户
        const jx = junOf(st, 'jiangxia', ['liubiao']);
        const home = jx.length ? jx : countiesOf(st, 'liubiao').filter((c) => c.jun !== 'xiangyang').slice(0, 2).map((c) => c.id);
        const fleet = armiesOf(st, 'liubiao').filter((a) => ['xiangyang', 'nanjun', 'nanyang'].includes(county(st, a.loc).jun)).reduce((n, a) => n + size(a), 0);
        for (const c of countiesOf(st, 'liubiao')) if (c.jun !== 'xiangyang' && !home.includes(c.id)) { transfer(st, c.id, 'none'); c.core = 'none'; }
        for (const a of armiesOf(st, 'liubiao')) if (county(st, a.loc).owner !== 'liubiao' || county(st, a.loc).jun === 'xiangyang') st.armies = st.armies.filter((x) => x !== a);
        for (const id of ['caimao', 'zhangyun', 'kuaiyue', 'kuailiang', 'liucong', 'wenpin', 'hansong', 'wangcan', 'fuxun', 'caishi']) { const c = char(st, id); if (c && c.status === 'active' && c.fac === 'liubiao') { c.fac = T; c.loyalty = 55; for (const x of st.counties) if (x.governor === id) x.governor = undefined; } }
        for (const c of countiesOf(st, 'liubiao')) if (c.jun === 'xiangyang') cede(st, c.id, T);
        const at = county(st, 'xiangyang').owner === T ? 'xiangyang' : st.facs[T].capital;
        spawn(st, T, at, Math.min(8, Math.max(2, fleet * 0.5)), 0, 1, active(st, 'caimao', T) ? 'caimao' : undefined);
        st.flags.jingSurrender = T;
        claim(st, T, ['nanjun', 'jiangling', 'wuling', 'changsha', 'guiyang', 'lingling'].filter((j) => st.counties.some((c) => c.jun === j)));
        log(st, `刘琮以襄阳降${facName(st, T)}，荆州诸郡各自观望`);
        tell(st, T, '刘琮举州来降', '刘表新丧，刘琮听蔡瑁、蒯越之议，献出襄阳和水军。可是江陵、长沙、武陵、零陵、桂阳各有守将，嘴上说降，城门却都关着；长子刘琦退保江夏，不肯奉命。', '刘琮', ['得襄阳一郡和荆州水军', '江陵、荆南诸郡无主：你已宣称其地，须自己去取']);
        if (F.alive) {
          F.capital = countiesOf(st, 'liubiao').find((c) => c.kind === 'seat')?.id ?? countiesOf(st, 'liubiao')[0]?.id ?? F.capital;
          if (!armiesOf(st, 'liubiao').length) spawn(st, 'liubiao', F.capital, 4, 0, 1, F.ruler);
          rel(st, 'liubiao', T).opinion = -50;
          if (alive(st, 'liubei') && !atWar(st, 'liubei', 'liubiao')) makeAlliance(st, 'liubei', 'liubiao');
        }
        for (const o of ['liubei', 'sunce']) if (alive(st, o) && o !== T) anfu(st, o, '荆州', 12);
        if (![T, 'liubiao'].includes(st.player)) tellWorld(st, '荆州分崩', `刘表病死，刘琮以襄阳降${facName(st, T)}，刘琦据江夏不从。江陵的军资堆积如山，荆南四郡没了主人，谁先到，便是谁的。`, '刘琮', [], ['liubei', 'sunce'].includes(st.player) || countiesOf(st, st.player).some((c) => c.zhou === '荆州'));
        return;
      }
      // 立刘琮：刘琦可能据江夏自立
      if (ok(qi) && rand(st) < 0.5) {
        const jx = junOf(st, 'jiangxia', ['liubiao']);
        if (jx.length && raise(st, { ...LIUQI, capital: jx[0] }, { sites: jx, from: ['liubiao'], armies: [['liuqi', 'liuqi', jx[0], 4, 0, 1]], allies: alive(st, 'liubei') ? ['liubei'] : [] })) log(st, '刘琦据江夏自立');
      }
    },
    ai: (st) => {
      const T = threatTo(st, 'liubiao');
      return T && rand(st) < 0.65 ? 'yield' : rand(st) < 0.7 ? 'cong' : 'qi';
    },
  },
  // —— 长坂坡 ——
  {
    id: 'changban',
    who: () => 'liubei',
    when: (st) => !!st.flags.jingSurrender && alive(st, String(st.flags.jingSurrender)) && st.flags.jingSurrender !== 'liubei' && ruledBy(st, 'liubei') === 'liubei' && sitesIn(st, 'liubei', JING_N).length > 0 && countiesOf(st, 'liubei').length <= 6,
    make: (st) => ({
      title: '长坂坡', portrait: '赵云',
      body: `刘琮投降，${facName(st, String(st.flags.jingSurrender))}以精骑五千急追，一日一夜奔袭三百余里，追到当阳长坂。随刘备南逃的荆州百姓十余万，辎重数千车，一天只能走十几里。`,
      options: [
        { id: 'people', label: '不忍弃民，携民南渡', effects: ['大义 +10，名望 +10', '主力折损四成', active(st, 'zhaoyun', 'liubei') ? '赵云单骑救主：忠诚 +15' : '', active(st, 'zhangfei', 'liubei') ? '张飞据水断桥，追兵不敢近' : '', '弃荆北诸县，退往江夏；此后三年在荆州招抚更易成'].filter(Boolean) },
        { id: 'flee', label: '弃民轻骑，抢占江陵', effects: [county(st, 'nanjun').owner === 'none' ? '六成把握：先一步入据江陵，得军资粮 +200、铁 +10' : '江陵已有主，只能退往江夏', '大义 −8', '弃荆北诸县'] },
        { id: 'stand', label: '据守不退，与敌死战（幻想）', effects: ['不弃一城，全军士气 +15，守城 +20%（4 季）', '追兵即刻开战'] },
      ],
    }),
    apply: (st, f, opt) => {
      const T = String(st.flags.jingSurrender);
      const L = st.facs.liubei;
      if (opt === 'stand') {
        if (!atWar(st, 'liubei', T)) { const r = rel(st, 'liubei', T); r.war = true; r.ally = false; r.since = st.turn; r.score = 0; }
        for (const a of armiesOf(st, 'liubei')) a.morale = Math.min(100, a.morale + 15);
        addMod(st, 'liubei', 'def+', '背水死守', 4);
        log(st, '刘备不退，据城死守');
        return;
      }
      const north = sitesIn(st, 'liubei', JING_N).map((c) => c.id);
      if (opt === 'flee' && county(st, 'nanjun').owner === 'none' && rand(st) < 0.6) { transfer(st, 'nanjun', 'liubei'); L.grain += 200; L.iron += 10; north.splice(0, north.length, ...north.filter((id) => id !== 'nanjun')); }
      const rest = countiesOf(st, 'liubei').filter((c) => !north.includes(c.id));
      // 无处可去：到盟友刘琦的江夏借一处落脚
      if (!rest.length) {
        const host = ['liubiao', 'liuqi'].find((h) => alive(st, h) && !atWar(st, 'liubei', h));
        const refuge = st.counties.find((c) => c.jun === 'jiangxia' && c.kind !== 'seat' && (c.owner === host || c.owner === 'none')) ?? st.counties.find((c) => c.jun === 'jiangxia' && (c.owner === host || c.owner === 'none'));
        if (refuge) cede(st, refuge.id, 'liubei');
      }
      const left = countiesOf(st, 'liubei').filter((c) => !north.includes(c.id));
      for (const id of north) if (left.length) cede(st, id, T);
      const home = left[0]?.id;
      if (home) { for (const a of armiesOf(st, 'liubei')) if (north.includes(a.loc) || county(st, a.loc).owner === T) { a.loc = home; a.order = { k: 'hold' }; } if (north.includes(L.capital)) L.capital = home; }
      if (opt === 'people') {
        hurtPct(largest(st, 'liubei'), 0.4);
        L.legit = Math.min(100, L.legit + 10); L.prestige += 10;
        loyUp(st, 'zhaoyun', 15); anfu(st, 'liubei', '荆州', 12);
      } else L.legit = Math.max(0, L.legit - 8);
      log(st, owns(st, 'liubei', 'nanjun') && opt === 'flee' ? '刘备轻骑疾走，先据江陵' : '刘备败于长坂，南走江夏');
    },
    ai: (st) => (rand(st) < 0.5 ? 'people' : 'flee'),
  },
  // —— 孙刘联盟 ——
  {
    id: 'sunliu',
    who: (st) => (st.player === 'liubei' ? 'liubei' : 'sunce'),
    when: (st) => {
      if (!alive(st, 'sunce') || !alive(st, 'liubei') || allied(st, 'sunce', 'liubei') || atWar(st, 'sunce', 'liubei') || year(st) < 207 || year(st) > 222) return false;
      return !!northPower(st);
    },
    make: (st, f) => f === 'sunce' ? {
      title: '孙刘联盟', portrait: '鲁肃', data: { T: northPower(st)! },
      body: `${facName(st, northPower(st)!)}${northPower(st) === 'cao' ? '致书孙权：“如今我练水军八十万，正要与将军在吴地一同打猎。”' : '大军南下，兵临江汉。'}张昭等人劝孙权投降。${active(st, 'lusu', 'sunce') ? '鲁肃' : '诸将'}${active(st, 'zhouyu', 'sunce') ? '、周瑜' : ''}力主抗战，${active(st, 'zhugeliang', 'liubei') ? '诸葛亮' : '刘备的使者'}也过江来游说。`,
      options: [
        { id: 'ally', label: '联刘抗北', effects: ['与刘备结盟', atWar(st, 'sunce', northPower(st)!) ? '继续交战' : `与${facName(st, northPower(st)!)}开战`] },
        { id: 'yield', label: '遣使迎降', effects: [`与${facName(st, northPower(st)!)}好感 +40，交战则议和`, '名望 −15，大义 −10', '刘备好感 −30'] },
      ],
    } : {
      title: '舌战群儒', portrait: '诸葛亮', data: { T: northPower(st)! },
      body: '北军南下，荆州已失。诸葛亮请命：“事情紧急，请让我去向孙将军求救。”于是与鲁肃同往柴桑。（演义：舌战群儒，智激周瑜）',
      options: [
        { id: 'ally', label: `遣${active(st, 'zhugeliang', 'liubei') ? '诸葛亮' : '孙乾'}过江`, effects: [`约${active(st, 'zhugeliang', 'liubei') ? '九' : '七'}成孙权应允，结为同盟`] },
        { id: 'yield', label: '不必求人', effects: ['无事'] },
      ],
    },
    apply: (st, f, opt, ev) => {
      const T = String(ev.data?.T ?? 'cao');
      if (f === 'liubei') {
        if (opt !== 'ally') return;
        if (rand(st) > (active(st, 'zhugeliang', 'liubei') ? 0.9 : 0.7)) { log(st, '孙权犹豫不决，未许结盟'); return; }
      }
      if (opt === 'ally') {
        makeAlliance(st, 'sunce', 'liubei');
        if (alive(st, T) && !atWar(st, 'sunce', T) && !canDeclare(st, 'sunce', T)) declareWar(st, 'sunce', T);
        log(st, `孙刘结盟，共拒${facName(st, T)}`);
      } else {
        const S = st.facs.sunce;
        if (atWar(st, 'sunce', T)) makePeace(st, 'sunce', T);
        rel(st, 'sunce', T).opinion += 40;
        S.prestige = Math.max(0, S.prestige - 15); S.legit = Math.max(0, S.legit - 10);
        rel(st, 'sunce', 'liubei').opinion -= 30;
      }
    },
    ai: (st) => (rand(st) < (active(st, 'lusu', 'sunce') || active(st, 'zhouyu', 'sunce') ? 0.85 : 0.5) ? 'ally' : 'yield'),
  },
  // —— 赤壁 ——
  {
    id: 'chibi',
    who: (st) => { const a = chibiArmy(st); return !a ? null : st.player === 'sunce' ? 'sunce' : a.fac; },
    when: (st) => alive(st, 'sunce') && year(st) >= 207 && year(st) <= 225 && !!chibiArmy(st),
    make: (st, f) => {
      const a = chibiArmy(st)!;
      const old = active(st, 'huanggai', 'sunce') || active(st, 'zhouyu', 'sunce');
      return f === 'sunce' ? {
        title: '赤壁', portrait: '黄盖', data: { a: a.id },
        body: `${facName(st, a.fac)}${Math.round(size(a))}营屯在${county(st, a.loc).name}，战船首尾相连。${active(st, 'huanggai', 'sunce') ? '黄盖说：“敌众我寡，难以久持。但看曹军战船首尾相连，可以火攻破之。”' : '诸将请用火攻。'}`,
        options: [
          { id: 'fire', label: active(st, 'huanggai', 'sunce') ? '用黄盖诈降，火攻' : '火攻', effects: [`约${active(st, 'zhouyu', 'sunce') ? '八' : '六'}成成功：敌军这支军团折损六成、士气尽丧`, '失败则黄盖战死'] },
          { id: 'hold', label: '坚守江东', effects: ['无事'] },
        ],
      } : {
        title: '赤壁', portrait: '庞统', data: { a: a.id },
        body: `大军顺江东下，与孙刘联军遇于赤壁。北方士卒不习水战，多生疾疫。有人献计，以铁环连锁战船，使人马如履平地。${active(st, 'guojia') ? '' : '（郭嘉已不在了。）'}`,
        options: [
          { id: 'chain', label: '连锁战船', effects: ['渡江作战 +20%（8 季）', old ? '东吴有善水战的老将，极可能遭火攻：这支军团折损六成' : '东吴似乎无人能用火攻'] },
          { id: 'spread', label: '分营驻扎，徐图进取', effects: ['疾疫：这支军团折损 15%'] },
          { id: 'back', label: '引军北还', effects: ['军团退回后方', '名望 −5'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const a = st.armies.find((x) => x.id === String(ev.data?.a)) ?? chibiArmy(st);
      const T = a?.fac ?? 'cao';
      const burn = () => {
        if (!a) return;
        hurtPct(a, 0.6); a.morale = 10;
        const back = countiesOf(st, T).filter((c) => !enemyNear(st, { ...a, loc: c.id }).length).sort((x, y) => Math.hypot(x.lon - county(st, a.loc).lon, x.lat - county(st, a.loc).lat) - Math.hypot(y.lon - county(st, a.loc).lon, y.lat - county(st, a.loc).lat))[0];
        if (back) { a.loc = back.id; a.order = { k: 'hold' }; }
        st.facs[T].prestige = Math.max(0, st.facs[T].prestige - 20);
        st.facs.sunce.prestige += 20;
        addMod(st, T, 'morale-', '赤壁新败', 6);
        st.flags.chibi = 'fire';
        log(st, `赤壁一把大火，${facName(st, T)}大败北还`);
        tell(st, T, '赤壁大败', '当时东南风正急，黄盖领十艘战船，装满干柴枯草，浇上油脂，假称来降。离北军二里多时，各船同时点火，火猛风急，船如离弦之箭，冲进北军船阵，把战船烧个精光，大火一直烧到岸上营寨。', '黄盖', ['这支军团折损六成，退回后方', '名望 −20']);
      };
      if (f === 'sunce') {
        if (opt !== 'fire') return;
        const p = 0.6 + (active(st, 'zhouyu', 'sunce') ? 0.2 : 0) - (active(st, 'huanggai', 'sunce') ? 0 : 0.15);
        if (rand(st) < p) burn();
        else { const h = char(st, 'huanggai'); if (h && h.status === 'active') kill(st, h, '诈降事泄，战死', false, T); log(st, '火攻不成'); }
        return;
      }
      if (!a) return;
      if (opt === 'chain') {
        addMod(st, T, 'river+', '连环战船', 8);
        const p = (active(st, 'huanggai', 'sunce') ? 0.45 : 0) + (active(st, 'zhouyu', 'sunce') ? 0.3 : 0) + (active(st, 'zhugeliang') && allied(st, 'sunce', facOf(st, 'zhugeliang') ?? 'none') ? 0.1 : 0);
        if (rand(st) < p) burn(); else st.flags.chibi = 'chain';
      } else if (opt === 'spread') { hurtPct(a, 0.15); st.flags.chibi = 'spread'; }
      else { const b = near(st, T, a.loc); if (b) a.loc = b.id; a.order = { k: 'hold' }; st.facs[T].prestige -= 5; }
    },
    ai: (st, f) => (f === 'sunce' ? 'fire' : rand(st) < 0.55 ? 'chain' : rand(st) < 0.7 ? 'spread' : 'back'),
  },
  // —— 华容道（演义）——
  {
    id: 'huarong',
    who: () => 'liubei',
    when: (st) => st.flags.chibi === 'fire' && active(st, 'guanyu', 'liubei') && ruledBy(st, 'caocao') === 'cao',
    make: () => ({
      title: '华容道', portrait: '关羽',
      body: '（演义）曹操败走华容道，人困马乏，正遇关羽带五百刀手拦在路上。曹操亲自欠身相求：“将军还记得过五关、斩六将的时候吗？”关羽是个义重如山的人……',
      options: [
        { id: 'take', label: '擒杀曹操', effects: ['胜算四成：擒杀曹操（曹氏由储君接位，与你结下血仇）', '关羽忠诚 −10'] },
        { id: 'free', label: '念旧恩，义释曹操', effects: ['与曹氏好感 +30', '关羽忠诚 +10，名望 +5'] },
      ],
    }),
    apply: (st, f, opt) => {
      if (opt === 'free') { rel(st, 'liubei', 'cao').opinion += 30; loyUp(st, 'guanyu', 10); st.facs.liubei.prestige += 5; return; }
      loyUp(st, 'guanyu', -10);
      const c = char(st, 'caocao');
      if (c && rand(st) < 0.4) kill(st, c, '于华容道被关羽所杀', false, 'liubei');
      else log(st, '曹操自华容道逃脱');
    },
    ai: (st) => (rand(st) < 0.8 ? 'free' : 'take'),
  },
  // —— 借荆州 ——
  {
    id: 'jiejing',
    who: (st) => (st.player === 'liubei' ? 'liubei' : 'sunce'),
    when: (st) => year(st) >= 209 && year(st) <= 225 && alive(st, 'sunce') && alive(st, 'liubei') && allied(st, 'sunce', 'liubei') && owns(st, 'sunce', 'nanjun') && seats(st, 'liubei') <= 4,
    make: (st, f) => {
      const p = active(st, 'lusu', 'sunce') ? 75 : 35;
      return f === 'sunce' ? {
        title: '借荆州', portrait: '鲁肃',
        body: `刘备到京口见孙权，求领荆州。${active(st, 'zhouyu', 'sunce') ? '周瑜上书，请把刘备留在吴地，多建宫室、多送美女珍玩，消磨他的志气。' : ''}${active(st, 'lusu', 'sunce') ? '鲁肃劝孙权借地给他，共同抵御曹操。' : ''}`,
        options: [
          { id: 'lend', label: '借南郡与刘备', effects: ['南郡（江陵）、公安归刘备', '刘备好感 +30，名望 −5', '日后可以索还'] },
          ...(owns(st, 'sunce', 'gongan') ? [{ id: 'half', label: '只借公安，江陵自守', effects: ['公安归刘备', '刘备好感 +10'] }] : []),
          { id: 'keep', label: '不借', effects: ['刘备好感 −25'] },
        ],
      } : {
        title: '借荆州', portrait: '孙权',
        body: '赤壁之后，荆州诸郡多被东吴占去，刘备地少，难以安置军民，想去京口见孙权，求借南郡。',
        options: [
          { id: 'lend', label: '亲往京口求借', effects: [`约${p / 10}成孙权应允：南郡、公安归你`, '日后孙权会来索还'] },
          { id: 'half', label: '遣鲁肃的旧交代为说合', effects: ['钱 −60', '只求公安一县，多半能成'] },
          { id: 'keep', label: '寄人篱下，不如自取荆南', effects: ['名望 +5，宣称荆南诸郡'] },
        ],
      };
    },
    apply: (st, f, opt) => {
      if (opt === 'half') {
        if (f === 'liubei') { st.facs.liubei.coin -= 60; if (rand(st) > 0.85) { log(st, '孙权不肯借公安'); return; } }
        if (owns(st, 'sunce', 'gongan')) cede(st, 'gongan', 'liubei');
        rel(st, 'sunce', 'liubei').opinion += 10; st.flags.lent = st.turn;
        log(st, '孙权借公安与刘备'); return;
      }
      if (opt === 'keep' && f === 'liubei') { st.facs.liubei.prestige += 5; claim(st, 'liubei', ['wuling', 'changsha', 'guiyang', 'lingling']); return; }
      if (opt !== 'lend') { if (f === 'sunce') rel(st, 'sunce', 'liubei').opinion -= 25; return; }
      if (f === 'liubei' && rand(st) > (active(st, 'lusu', 'sunce') ? 0.75 : 0.35)) { log(st, '孙权不肯借荆州'); return; }
      for (const id of ['nanjun', 'gongan', 'dangyang']) if (owns(st, 'sunce', id)) cede(st, id, 'liubei');
      rel(st, 'sunce', 'liubei').opinion += 30;
      st.facs.sunce.prestige = Math.max(0, st.facs.sunce.prestige - 5);
      if (!countiesOf(st, 'liubei').some((c) => c.kind === 'seat' && c.id === st.facs.liubei.capital)) st.facs.liubei.capital = 'nanjun';
      st.flags.lent = st.turn;
      log(st, '孙权借南郡与刘备');
    },
    ai: (st, f) => (f === 'liubei' ? 'lend' : rand(st) < (active(st, 'lusu', 'sunce') ? 0.75 : 0.35) ? 'lend' : 'keep'),
  },
  // —— 孙刘联姻 ——
  {
    id: 'sun_marry',
    who: (st) => (st.player === 'liubei' ? 'liubei' : 'sunce'),
    when: (st) => year(st) >= 209 && year(st) <= 222 && alive(st, 'sunce') && alive(st, 'liubei') && allied(st, 'sunce', 'liubei') && !rel(st, 'sunce', 'liubei').kin && ruledBy(st, 'liubei') === 'liubei',
    make: (st, f) => f === 'sunce' ? {
      title: '孙刘联姻', portrait: '孙夫人',
      body: '孙权有些畏惧刘备，把妹妹嫁给他以巩固盟好。（演义：周瑜设美人计，想把刘备骗到东吴扣下，不料吴国太看中了刘备，弄假成真。）',
      options: [
        { id: 'yes', label: '以妹妻刘备', effects: ['两家联姻：好感 +30', '日后宣战须背弃姻亲（大义 −10）'] },
        { id: 'no', label: '不必', effects: ['无事'] },
      ],
    } : {
      title: '东吴招亲', portrait: '孙夫人',
      body: '孙权遣使，愿把妹妹嫁给刘备，以固盟好。诸将怀疑其中有诈。（演义：赵云带着诸葛亮的三个锦囊随行）',
      options: [
        { id: 'yes', label: '过江成亲', effects: ['两家联姻：好感 +30', active(st, 'zhaoyun', 'liubei') ? '赵云护驾，平安归来' : '一成可能被扣留数季（主公不在，名望 −10）'] },
        { id: 'no', label: '婉拒', effects: ['孙权好感 −10'] },
      ],
    },
    apply: (st, f, opt) => {
      const r = rel(st, 'sunce', 'liubei');
      if (opt !== 'yes') { if (f === 'liubei') r.opinion -= 10; return; }
      r.kin = true; r.opinion = Math.min(100, r.opinion + 30);
      if (f === 'liubei' && !active(st, 'zhaoyun', 'liubei') && rand(st) < 0.1) st.facs.liubei.prestige -= 10;
      log(st, '孙刘联姻');
    },
    ai: (st) => (rand(st) < 0.7 ? 'yes' : 'no'),
  },
  // —— 吴下阿蒙 ——
  {
    id: 'amen',
    who: () => 'sunce',
    when: (st) => year(st) >= 208 && active(st, 'lvmeng', 'sunce') && ruledBy(st, 'sunquan') === 'sunce',
    make: () => ({
      title: '吴下阿蒙', portrait: '吕蒙',
      body: '孙权对吕蒙说：“你如今当权管事，不可不学！”吕蒙推说军务繁忙。孙权说：“我难道要你去钻研经书做博士吗？只是让你多读些书，了解往事罢了。”吕蒙这才开始读书。',
      options: [
        { id: 'study', label: '劝吕蒙读书', effects: ['钱 −30', '吕蒙谋 +3、政 +2：士别三日，即更刮目相待'] },
        { id: 'no', label: '武人不必读书', effects: ['无事'] },
      ],
    }),
    apply: (st, f, opt) => { if (opt !== 'study') return; const c = char(st, 'lvmeng')!; st.facs.sunce.coin -= 30; c.wit = Math.min(20, c.wit + 3); c.pol = Math.min(20, c.pol + 2); log(st, '吕蒙发奋读书，鲁肃叹道：“你已不再是当年的吴下阿蒙了！”'); },
    ai: () => 'study',
  },
  // —— 潼关：割须弃袍 ——
  {
    id: 'tongguan',
    who: () => 'cao',
    when: (st) => {
      if (!alive(st, 'cao') || year(st) < 205) return false;
      const ma = facOf(st, 'machao');
      if (!ma || !atWar(st, 'cao', ma)) return false;
      return armiesOf(st, 'cao').some((a) => size(a) >= 6 && (a.loc === 'tongguan' || neighbors('tongguan').includes(a.loc) || ['hongnong', 'jingzhao', 'pingyi'].includes(county(st, a.loc).jun)));
    },
    make: (st) => ({
      title: '潼关', portrait: '马超',
      body: '马超、韩遂等十路兵马合兵十万，据守潼关。曹操从潼关北渡黄河，马超率步骑万余人来攻，箭如雨下。（演义：曹操割须弃袍，许褚赤膊斗马超。）',
      options: [
        { id: 'lijian', label: '用贾诩离间马、韩', disabled: active(st, 'jiaxu', 'cao') ? undefined : '需要贾诩', effects: ['马超、韩遂反目：两家开战', '马超所部士气 −30'] },
        { id: 'fight', label: '正面决战', effects: ['进攻 +10%（4 季）', '一成可能曹操负伤：名望 −5'] },
      ],
    }),
    apply: (st, f, opt) => {
      const ma = facOf(st, 'machao')!;
      if (opt === 'lijian') {
        const hs = facOf(st, 'hansui');
        if (hs && hs !== ma) { const r = rel(st, ma, hs); r.ally = false; r.war = true; r.since = st.turn; r.opinion = -60; }
        else { const hy = char(st, 'hansui'); if (hy && hy.status === 'active' && hy.fac === ma && st.facs[ma].ruler !== 'hansui') hy.loyalty = 5; }
        for (const a of armiesOf(st, ma)) a.morale = Math.max(0, a.morale - 30);
        log(st, '贾诩献计离间马超、韩遂，关中诸将相疑');
      } else { addMod(st, 'cao', 'att+', '潼关决战', 4); if (rand(st) < 0.1) st.facs.cao.prestige -= 5; }
    },
    ai: (st) => (active(st, 'jiaxu', 'cao') ? 'lijian' : 'fight'),
  },
  // —— 张松献图、刘备入蜀 ——
  {
    id: 'rushu',
    who: (st) => { const g = rushuGuest(st); return !g ? null : st.player === g ? g : 'liuzhang'; },
    when: (st) => year(st) >= 205 && alive(st, 'liuzhang') && owns(st, 'liuzhang', 'jianmeng') && (active(st, 'zhangsong', 'liuzhang') || active(st, 'fazheng', 'liuzhang')),
    make: (st, f) => {
      const g = rushuGuest(st)!, gn = facName(st, g), gr = char(st, st.facs[g].ruler)?.name ?? '';
      const lb = st.facs[g].ruler === 'liubei';
      return f === 'liuzhang' ? {
        title: lb ? '迎刘备入蜀' : '张松荐外援', portrait: '张松', data: { g },
        body: `${alive(st, 'zhanglu') ? '张鲁想夺取益州' : '北方强敌窥伺'}，益州上下不安。张松、法正劝你迎${gr}入川作外援；黄权进谏：“若把他当部将对待，他必不满；若以宾客之礼相待，一国容不下两个主人。”从事王累倒吊在州门上死谏。`,
        options: [
          { id: 'go', label: `迎${gr}入蜀`, effects: [`${gn}屯葭萌，替你北拒张鲁`, `与${gn}结盟`, '张松、法正可能暗中投向他'] },
          { id: 'jie', label: '只借兵粮，不许入关', effects: ['钱 −120，加兵 3 营', '黄权忠诚 +5，张松忠诚 −20'] },
          { id: 'no', label: '闭关自守，斥退张松', effects: ['黄权忠诚 +10', '张松、法正忠诚 −30'] },
        ],
      } : {
        title: '张松献图', portrait: '张松', data: { g },
        body: `益州别驾张松来到荆州，席间故意不提来意，临别才展开一幅西川地图：山川险要、府库钱粮，一一注明。“${st.facs.liuzhang.ruler === 'liuzhang' ? '刘季玉虽有益州，暗弱无能' : '益州之主年老昏聩'}，智能之士，思得明君。”法正也在旁相劝。`,
        options: [
          { id: 'go', label: '应邀入蜀', effects: ['得葭萌一处落脚；新募 4 营随行', '与益州结盟（日后可背盟取蜀）', '张松、法正为内应'] },
          { id: 'map', label: '收下地图，厚赠张松', effects: ['钱 −80', '宣称蜀郡、广汉、巴郡，入蜀进攻 +10%（12 季）', '张松忠诚 −30，日后可以策反'] },
          { id: 'no', label: lb ? '同宗之国，不忍取之' : '无故取人之国，非义也', effects: ['大义 +5，名望 +5'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const g = String(ev.data?.g ?? 'liubei'), G = st.facs[g];
      if (f === 'liuzhang' && opt === 'jie') { st.facs.liuzhang.coin -= 120; spawn(st, 'liuzhang', st.facs.liuzhang.capital, 3); loyUp(st, 'huangquan', 5); loyUp(st, 'zhangsong', -20); return; }
      if (f === g && opt === 'map') { G.coin -= 80; claim(st, g, ['shujun', 'guanghan', 'bajun']); addMod(st, g, 'att+', '西川地图', 12); loyUp(st, 'zhangsong', -30); return; }
      if (opt !== 'go') { if (f === 'liuzhang') { loyUp(st, 'huangquan', 10); loyUp(st, 'zhangsong', -30); loyUp(st, 'fazheng', -30); } else { G.legit += 5; G.prestige += 5; } return; }
      cede(st, 'jianmeng', g);
      spawn(st, g, 'jianmeng', 3, 0, 1, active(st, 'pangtong', g) && G.ruler !== 'pangtong' ? 'pangtong' : undefined);
      makeAlliance(st, g, 'liuzhang');
      if (alive(st, 'zhanglu') && !atWar(st, g, 'zhanglu')) { const r = rel(st, g, 'zhanglu'); r.war = true; r.since = st.turn; }
      loyUp(st, 'zhangsong', -30); loyUp(st, 'fazheng', -30);
      st.flags.rushu = st.turn; st.flags.rushuBy = g;
      log(st, `${char(st, G.ruler)?.name}应益州之邀，率军入蜀，屯葭萌`);
    },
    ai: (st, f) => (f !== 'liuzhang' ? 'go' : rand(st) < 0.65 ? 'go' : 'no'),
  },
  {
    id: 'fan_liuzhang',
    who: (st) => rushuBy(st),
    when: (st, f) => st.turn >= Number(st.flags.rushu) + 4 && alive(st, 'liuzhang') && allied(st, f, 'liuzhang') && countiesOf(st, f).some((c) => c.zhou === '益州'),
    make: (st, f) => ({
      title: '葭萌反目', portrait: '刘璋',
      body: `你屯驻葭萌，广施恩德，收买人心。${active(st, 'zhangsong', 'liuzhang') ? '张松的哥哥张肃怕受牵连，告发了他，张松被杀。' : ''}益州下令各关守将，不许再与你往来。`,
      options: [
        { id: 'take', label: '背盟取蜀', effects: ['与益州断盟开战，大义 −5', '法正、孟达等可能来投'] },
        { id: 'keep', label: st.facs[f].ruler === 'liubei' ? '守盟，不取同宗之地' : '守盟，替他守好北门', effects: ['大义 +5，益州好感 +20'] },
        { id: 'back', label: '还他葭萌，引兵东归', effects: ['交还葭萌，粮 +150、钱 +100（饯行之礼）', '大义 +10，名望 +8'] },
      ],
    }),
    apply: (st, f, opt) => {
      const F = st.facs[f];
      if (opt === 'back') {
        if (owns(st, f, 'jianmeng') && countiesOf(st, f).length > 1) { cede(st, 'jianmeng', 'liuzhang'); for (const a of armiesOf(st, f)) if (county(st, a.loc).owner === 'liuzhang') a.loc = F.capital; }
        F.grain += 150; F.coin += 100; F.legit = Math.min(100, F.legit + 10); F.prestige += 8; return;
      }
      if (opt !== 'take') { F.legit += 5; rel(st, f, 'liuzhang').opinion += 20; return; }
      const r = rel(st, f, 'liuzhang');
      r.ally = false; r.kin = false; r.war = true; r.since = st.turn; r.score = 0; r.opinion = -50;
      F.legit = Math.max(0, F.legit - 5);
      log(st, `${F.name}与益州反目，进兵成都`);
    },
    ai: (st) => (rand(st) < 0.75 ? 'take' : 'keep'),
  },
  {
    id: 'luofeng',
    who: (st) => rushuBy(st),
    when: (st, f) => alive(st, 'liuzhang') && atWar(st, f, 'liuzhang'),
    make: (st, f) => ({
      title: '取益州', portrait: active(st, 'pangtong', f) ? '庞统' : '法正',
      body: `你与刘璋兵戎相见。${active(st, 'fazheng', 'liuzhang') || active(st, 'zhangsong', 'liuzhang') ? '张松事泄被杀，法正、孟达等人作内应。' : ''}${active(st, 'pangtong', f) ? '庞统献上中下三策：上策是暗选精兵，昼夜兼程，直袭成都；中策是诱杀关头守将，并其兵，再向成都；下策是退还白帝，徐图后举。（演义：庞统改走小路，在落凤坡中伏。）' : ''}`,
      options: [
        { id: 'fast', label: '上策：径袭成都', effects: ['进攻 +10%（6 季）', active(st, 'pangtong', f) ? '庞统有五成可能中流矢身亡' : ''].filter(Boolean) },
        { id: 'mid', label: '中策：诱杀守将，并其兵', effects: ['葭萌驻军 +3 营', '大义 −4'] },
        { id: 'slow', label: '下策：稳扎稳打，安抚沿途', effects: ['三年内在益州招抚更易成', '大义 +3'] },
      ],
    }),
    apply: (st, f, opt) => {
      const F = st.facs[f];
      for (const id of ['fazheng', 'mengda']) if (active(st, id, 'liuzhang') && rand(st) < 0.7) defect(st, id, f);
      const zs = char(st, 'zhangsong'); if (zs && zs.status === 'active' && zs.fac === 'liuzhang') kill(st, zs, '通敌事泄被杀');
      if (opt === 'fast') {
        addMod(st, f, 'att+', '径袭成都', 6);
        const p = char(st, 'pangtong'); if (p && p.status === 'active' && p.fac === f && F.ruler !== p.id && rand(st) < 0.5) kill(st, p, '于雒城中流矢身亡', false, 'liuzhang');
      } else if (opt === 'mid') {
        const a = armiesOf(st, f).find((x) => county(st, x.loc).zhou === '益州') ?? largest(st, f); if (a) a.inf += 3;
        F.legit = Math.max(0, F.legit - 4);
      } else { anfu(st, f, '益州', 12); F.legit = Math.min(100, F.legit + 3); }
    },
    ai: () => 'fast',
  },
  // —— 马超来投 ——
  {
    id: 'machao_lai',
    who: () => 'liubei',
    when: (st) => year(st) >= 211 && alive(st, 'liubei') && (char(st, 'machao')?.status === 'free' || (active(st, 'machao', 'zhanglu') && st.facs.zhanglu?.ruler !== 'machao'))
      && (countiesOf(st, 'liubei').some((c) => c.zhou === '益州') || borders(st, 'liubei', 'zhanglu')),
    make: () => ({
      title: '马超来投', portrait: '马超',
      body: '马超兵败后投靠张鲁，觉得张鲁不足以共谋大事，心中郁闷。听说刘备围攻成都，便暗中写信请降。',
      options: [{ id: 'take', label: '纳之', effects: ['马超来投（勇猛、骑将）', '名望 −5'] }, { id: 'no', label: '拒之', effects: ['无事'] }],
    }),
    apply: (st, f, opt) => {
      if (opt !== 'take') return;
      const m = char(st, 'machao')!;
      if (m.status === 'active') defect(st, 'machao', 'liubei'); else { m.fac = 'liubei'; m.status = 'active'; m.loyalty = 65; }
      const d = char(st, 'madai'); if (d && d.status === 'free') { d.fac = 'liubei'; d.status = 'active'; d.loyalty = 65; }
      st.facs.liubei.prestige -= 5;
      log(st, '马超来投刘备');
    },
    ai: () => 'take',
  },
  // —— 荀彧 ——
  {
    id: 'xunyu',
    who: () => 'cao',
    when: (st) => year(st) >= 210 && st.facs.cao?.rank >= 1 && active(st, 'xunyu', 'cao') && ruledBy(st, 'caocao') === 'cao',
    make: () => ({
      title: '荀彧之死', portrait: '荀彧',
      body: '董昭等人以为曹操应进爵国公、加九锡，以表彰功勋，私下征求荀彧的意见。荀彧以为曹操当初起义兵是为匡扶汉室，应当守住忠贞谦退的本分，君子爱人以德，不宜如此。曹操因此心中不快。',
      options: [
        { id: 'box', label: '馈之空器', effects: ['荀彧忧卒', '名望 +5，部下忠诚 −3，大义 −5'] },
        { id: 'respect', label: '以礼相待', effects: ['荀彧忠诚 +10', '名望 −10'] },
      ],
    }),
    apply: (st, f, opt) => {
      const F = st.facs.cao;
      if (opt === 'box') {
        kill(st, char(st, 'xunyu')!, '饮药而卒');
        F.prestige += 5; F.legit = Math.max(0, F.legit - 5);
        for (const c of st.chars) if (c.status === 'active' && c.fac === 'cao') c.loyalty = Math.max(0, c.loyalty - 3);
      } else { loyUp(st, 'xunyu', 10); F.prestige = Math.max(0, F.prestige - 10); }
    },
    ai: (st) => (rand(st) < 0.6 ? 'box' : 'respect'),
  },
  // —— 铜雀台 ——
  {
    id: 'tongque',
    who: () => 'cao',
    when: (st) => year(st) >= 210 && ruledBy(st, 'caocao') === 'cao' && owns(st, 'cao', 'weijun') && st.facs.cao.coin >= 300,
    make: (st) => ({
      title: '铜雀台', portrait: '铜雀',
      body: `曹操在邺城西北建铜雀台，高十丈，殿屋百余间。${active(st, 'caozhi', 'cao') ? '台成之日，曹操带诸子登台，命各作一赋，曹植提笔立成，文采斐然。' : ''}`,
      options: [
        { id: 'build', label: '起铜雀台', effects: ['钱 −250', '名望 +20', active(st, 'caozhi', 'cao') ? '曹植忠诚 +5' : ''].filter(Boolean) },
        { id: 'no', label: '不兴土木', effects: ['各郡民心 +3'] },
      ],
    }),
    apply: (st, f, opt) => {
      const F = st.facs.cao;
      if (opt === 'build') { F.coin -= 250; F.prestige += 20; loyUp(st, 'caozhi', 5); } else for (const c of countiesOf(st, 'cao')) c.order = Math.min(100, c.order + 3);
    },
    ai: () => 'build',
  },
  // —— 合肥：张辽威震逍遥津 ——
  {
    id: 'xiaoyaojin',
    who: (st) => (st.player === county(st, 'hefei').owner ? st.player : 'sunce'),
    when: (st) => {
      const o = county(st, 'hefei').owner;
      if (!alive(st, 'sunce') || o === 'sunce' || !atWar(st, 'sunce', o) || !active(st, 'zhangliao', o) || year(st) < 208 || year(st) > 230) return false;
      return !!wuAtHefei(st);
    },
    make: (st, f) => {
      const o = county(st, 'hefei').owner;
      const body = `${char(st, st.facs.sunce.ruler)?.name ?? '吴军'}亲率大军围合肥。张辽夜募敢从之士，得八百人，椎牛飨将士。平旦，被甲持戟，先登陷阵，杀数十人，斩二将，大呼自名，冲垒入，至权麾下。`;
      return f === 'sunce' ? {
        title: '逍遥津', portrait: '张辽', body,
        options: [
          { id: 'siege', label: '继续围城', effects: ['七成可能大败：这支军团折损三成、士气 −40', '三成可能张辽不敢出，围城如常'] },
          { id: 'retreat', label: '撤围而还', effects: ['名望 −5', '撤至逍遥津仍有三成遇袭'] },
        ],
      } : {
        title: '逍遥津', portrait: '张辽', body,
        options: [
          { id: 'siege', label: '令张辽出击', effects: ['胜算七成：大破吴军，吴军折损三成、士气 −40', `名望 +15`] },
          { id: 'retreat', label: `坚守${county(st, 'hefei').name}`, effects: ['无事'] },
        ],
        data: { o },
      };
    },
    apply: (st, f, opt) => {
      const o = county(st, 'hefei').owner;
      const a = wuAtHefei(st);
      if (!a) return;
      const p = f === 'sunce' ? (opt === 'siege' ? 0.7 : 0.3) : opt === 'siege' ? 0.7 : 0;
      if (rand(st) < p) {
        hurtPct(a, 0.3); a.morale = Math.max(0, a.morale - 40);
        st.facs[o].prestige += 15; loyUp(st, 'zhangliao', 10);
        st.facs.sunce.prestige = Math.max(0, st.facs.sunce.prestige - 10);
        log(st, '张辽威震逍遥津，吴军大败');
      } else if (f === 'sunce' && opt === 'retreat') { st.facs.sunce.prestige -= 5; const b = near(st, 'sunce', a.loc); if (b) { a.loc = b.id; a.order = { k: 'hold' }; } }
    },
    ai: (st, f) => (f === 'sunce' ? (rand(st) < 0.6 ? 'siege' : 'retreat') : 'siege'),
  },
  // —— 立嗣：曹丕与曹植 ——
  {
    id: 'cao_heir',
    who: () => 'cao',
    when: (st) => year(st) >= 213 && ruledBy(st, 'caocao') === 'cao' && active(st, 'caopi', 'cao') && active(st, 'caozhi', 'cao') && !st.facs.cao.heir,
    make: () => ({
      title: '立嗣之争', portrait: '曹植',
      body: '曹植才思敏捷，丁仪、杨修为他出谋划策；曹丕则用心经营，克制本性、修饰言行，宫中左右都替他说好话。曹操问贾诩立谁为嗣，贾诩沉默不答。曹操问：“和你说话，为何不答？”贾诩说：“刚才在想事，所以没答。我在想袁绍、刘表父子。”',
      options: [
        { id: 'pi', label: '立曹丕为世子', effects: ['曹丕为储，大义 +3', '曹植忠诚 −10'] },
        { id: 'zhi', label: '立曹植为世子', effects: ['曹植为储，名望 +10', '曹丕忠诚 −25，大义 −10'] },
      ],
    }),
    apply: (st, f, opt) => {
      const F = st.facs.cao;
      if (opt === 'pi') { F.heir = 'caopi'; F.legit += 3; loyUp(st, 'caozhi', -10); }
      else { F.heir = 'caozhi'; F.prestige += 10; F.legit -= 10; loyUp(st, 'caopi', -25); }
    },
    ai: (st) => (rand(st) < 0.8 ? 'pi' : 'zhi'),
  },
  // —— 七步诗（演义）——
  {
    id: 'qibu',
    who: () => 'cao',
    when: (st) => ruledBy(st, 'caopi') === 'cao' && active(st, 'caozhi', 'cao'),
    make: () => ({
      title: '七步诗', portrait: '曹植',
      body: '（演义）曹丕命曹植七步之内作诗一首，作不出就要治罪。曹植应声吟道：“煮豆燃豆萁，豆在釜中泣。本是同根生，相煎何太急！”曹丕面有愧色。',
      options: [
        { id: 'away', label: '徙封外藩，不使预政', effects: ['曹植不再任官职，忠诚 −15', '大义 −3'] },
        { id: 'amity', label: '兄弟和睦', effects: ['曹植忠诚 +20，大义 +3'] },
      ],
    }),
    apply: (st, f, opt) => {
      const c = char(st, 'caozhi')!;
      if (opt === 'away') { for (const a of st.armies) if (a.gen === c.id) a.gen = undefined; for (const x of st.counties) if (x.governor === c.id) x.governor = undefined; c.loyalty = Math.max(0, c.loyalty - 15); st.facs.cao.legit -= 3; }
      else { c.loyalty = Math.min(100, c.loyalty + 20); st.facs.cao.legit += 3; }
    },
    ai: () => 'away',
  },
  // —— 定军山 ——（黄忠阵斩敌将：夏侯渊在场就是原版，否则阵前任一敌将）
  {
    id: 'dingjun',
    who: (st) => facOf(st, 'huangzhong'),
    when: (st, f) => { const b = dingjunFoe(st, f); return !!b && (b.gen === 'xiahouyuan' || (year(st) >= 207 && rand(st) < 0.25)); },
    make: (st, f) => {
      const b = dingjunFoe(st, f)!;
      const g = char(st, b.gen)!;
      const xhy = g.id === 'xiahouyuan';
      return {
        title: '定军山', portrait: '黄忠', data: { b: b.id, g: g.id },
        body: xhy
          ? '夏侯渊与刘备军在山下对峙。法正说：“可以出击了。”黄忠居高临下，擂鼓呐喊杀下山去，鼓声震天，欢呼声响彻山谷。'
          : `${g.name}引兵屯于${county(st, b.loc).name}，与黄忠隔山对峙。部将请战：“可以出击了。”黄忠居高临下，擂鼓呐喊杀下山去，鼓声震天，欢呼声响彻山谷。`,
        options: [
          { id: 'go', label: '令黄忠出击', effects: [xhy ? '胜算七成：阵斩夏侯渊，其军折损两成半、士气 −30' : `胜算七成：阵斩${g.name}，其军折损两成半、士气 −30`, '名望 +15'] },
          { id: 'no', label: '按兵不动', effects: ['无事'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      if (opt !== 'go' || rand(st) > 0.7) return;
      const g = char(st, String(ev.data?.g ?? 'xiahouyuan'));
      if (!g || g.status !== 'active') return;
      const b = st.armies.find((x) => x.id === String(ev.data?.b)) ?? armyOf(st, g.id);
      if (b) { hurtPct(b, 0.25); b.morale = Math.max(0, b.morale - 30); }
      if (g.id === 'xiahouyuan') { kill(st, g, '于定军山被黄忠所斩', false, f); log(st, '黄忠于定军山斩夏侯渊'); }
      else { kill(st, g, '阵前为黄忠所斩', false, f); log(st, `黄忠居高临下，阵斩${g.name}`); }
      st.facs[f].prestige += 15; loyUp(st, 'huangzhong', 10);
    },
    ai: () => 'go',
  },
  // —— 水淹七军 ——
  {
    id: 'shuiyan',
    who: (st) => facOf(st, 'guanyu'),
    when: (st, f) => season(st) === 2 && year(st) >= 208 && year(st) <= 230 && !!floodTarget(st, f),
    make: (st, f) => {
      const t = floodTarget(st, f)!;
      return {
        title: '水淹七军', portrait: '关羽', data: { t },
        body: `秋天，大雨连绵，汉水暴涨，平地水深数丈。${county(st, t).name}的守军扎营在低洼处，关羽乘大船前来攻打。`,
        options: [
          { id: 'flood', label: '乘水势急攻', effects: [`${county(st, t).name}守军折损六成，主将被擒（庞德那样的忠勇之将宁死不降）`, '名望 +20：威震华夏'] },
          { id: 'no', label: '不为', effects: ['无事'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      if (opt !== 'flood') return;
      const t = String(ev.data!.t);
      for (const a of armiesAt(st, t).filter((x) => atWar(st, f, x.fac))) {
        hurtPct(a, 0.6); a.morale = Math.max(0, a.morale - 30);
        const g = char(st, a.gen);
        if (g) { if (g.traits.includes('忠义') || g.id === 'pangde') kill(st, g, '不屈被杀', false, f); else capture(st, g.id, f); }
      }
      st.facs[f].prestige += 20;
      st.flags.shuiyan = st.turn;
      log(st, `关羽水淹七军，威震华夏`);
    },
    ai: () => 'flood',
  },
  // —— 白衣渡江、走麦城 ——
  {
    id: 'baiyi',
    who: (st) => { const g = facOf(st, 'guanyu'); return g && st.player === g ? g : 'sunce'; },
    when: (st) => {
      const g = facOf(st, 'guanyu');
      if (!g || g === 'sunce' || !alive(st, 'sunce') || atWar(st, 'sunce', g) || year(st) < 212 || !owns(st, g, 'nanjun')) return false;
      if (!active(st, 'lvmeng', 'sunce') || !borders(st, 'sunce', g) || rel(st, 'sunce', g).opinion >= 70) return false;
      const a = armyOf(st, 'guanyu');
      const away = !!a && county(st, a.loc).jun !== 'nanjun';
      return (away && !!st.flags.shuiyan) || (away && rand(st) < 0.08);
    },
    make: (st, f) => f === 'sunce' ? {
      title: '白衣渡江', portrait: '吕蒙',
      body: '关羽北攻樊城，江陵空虚。吕蒙称病回建业，由陆逊接替，陆逊以谦卑的言辞、厚重的礼物使关羽骄傲轻敌。吕蒙把精兵藏在船舱里，让摇橹的人穿白衣、扮成商人，昼夜兼程，把关羽沿江设置的哨所全部拿下。',
      options: [
        { id: 'strike', label: '白衣渡江，袭取荆州', effects: ['南郡、公安等地归你，与关羽之主开战', '糜芳、士仁若在，多半开城迎降', '关羽腹背受敌，可能败走麦城'] },
        { id: 'keep', label: '维持盟好', effects: ['好感 +10'] },
      ],
    } : {
      title: '江东异动', portrait: '陆逊',
      body: '细作来报：东吴吕蒙称病回建业，由年轻的陆逊接替。陆逊写信给关羽，言辞极为谦卑。关羽大为放心，不再提防，把江陵的兵马抽去一部分赶赴樊城。',
      options: [
        { id: 'guard', label: '分兵回守江陵', effects: ['关羽所部抽 3 营回守南郡', '东吴多半不敢动手'] },
        { id: 'keep', label: '陆逊孺子，何足虑哉', effects: ['东吴有六成可能袭取江陵'] },
      ],
    },
    apply: (st, f, opt) => {
      const g = facOf(st, 'guanyu')!;
      if (f !== 'sunce') {
        if (opt === 'guard') { const a = armyOf(st, 'guanyu'); if (a && owns(st, g, 'nanjun')) { const n = Math.min(3, a.inf); a.inf -= n; spawn(st, g, 'nanjun', n); } if (rand(st) > 0.2) return; }
        else if (rand(st) > 0.6) return;
      } else if (opt !== 'strike') { rel(st, 'sunce', g).opinion += 10; return; }
      baiyi(st, g);
    },
    ai: (st) => (rand(st) < (st.flags.shuiyan ? 0.8 : 0.5) ? 'strike' : 'keep'),
  },
  // —— 张飞遇害 ——
  {
    id: 'zhangfei_death',
    who: (st) => facOf(st, 'zhangfei'),
    when: (st, f) => !!st.facs[f]?.revenge && year(st) >= 214 && st.facs[f].ruler !== 'zhangfei' && rand(st) < 0.25,
    make: (st, f) => ({
      title: '张飞', portrait: '张飞',
      body: `张飞得知关羽死讯，日夜痛哭，泪湿衣襟。张飞敬重君子却不体恤下人，常鞭打士卒，又把他们留在身边。${char(st, st.facs[f].ruler)?.name ?? '主公'}常告诫他：“你刑罚太重，又天天鞭打士卒，还让他们留在身边，这是取祸之道啊。”`,
      options: [
        { id: 'warn', label: '严令张飞宽待士卒', effects: ['张飞仍有两成可能遭帐下所害'] },
        { id: 'ignore', label: '急于复仇，不以为意', effects: ['张飞有六成可能被帐下张达、范强所害', '进攻 +10%（4 季）'] },
      ],
    }),
    apply: (st, f, opt) => {
      const p = opt === 'warn' ? 0.2 : 0.6;
      if (opt === 'ignore') addMod(st, f, 'att+', '为关羽报仇', 4);
      if (rand(st) < p) kill(st, char(st, 'zhangfei')!, '为帐下张达、范强所害', false, st.facs[f].revenge);
    },
    ai: () => 'ignore',
  },
  // —— 夷陵：火烧连营 ——（陆逊所在一家，迎击深入己境的大军；原版是吴蜀）
  {
    id: 'yiling',
    who: (st) => { const p = yilingPair(st); return p ? (st.player === p.b ? p.b : p.a) : null; },
    when: (st) => {
      if (season(st) !== 1) return false;
      const p = yilingPair(st);
      if (!p) return false;
      return (p.a === 'sunce' && p.b === 'liubei') || (year(st) >= 212 && rand(st) < 0.2);
    },
    make: (st, f) => {
      const p = yilingPair(st)!;
      const at = county(st, p.army.loc).name;
      const orig = p.a === 'sunce' && p.b === 'liubei';
      const host = orig ? '蜀军' : facName(st, p.b);
      const wu = orig ? '吴军' : facName(st, p.a);
      return f === p.a ? {
        title: '火烧连营', portrait: '陆逊', data: { a: p.army.id, A: p.a, B: p.b },
        body: `${host}连营七百里，屯在${at}一带，扎栅连营。时值盛夏，敌军移营到树林中避暑。陆逊说：“我已想出破敌之法。”于是令士卒各拿一把茅草，以火攻之。`,
        options: [
          { id: 'fire', label: '火烧连营', effects: ['胜算七成：大破敌军，这支军团折损七成，主将可能被擒', '名望 +20'] },
          { id: 'wait', label: '坚守不出', effects: ['无事'] },
        ],
      } : {
        title: '夷陵', portrait: '陆逊', data: { a: p.army.id, A: p.a, B: p.b },
        body: `大军屯在${at}，${wu}坚守不出，已相持七八个月。时值盛夏，将士苦热，诸将请求移营到林中，依山傍水。`,
        options: [
          { id: 'fire', label: '依山傍林结营', effects: ['陆逊在敌营，七成可能遭火攻：这支军团折损七成'] },
          { id: 'wait', label: '移营平地，严加戒备', effects: ['这支军团士气 −15'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const a = st.armies.find((x) => x.id === String(ev.data?.a));
      const A = String(ev.data?.A ?? 'sunce'), B = String(ev.data?.B ?? 'liubei');
      if (!a || !alive(st, A) || !alive(st, B)) return;
      if (f === B && opt === 'wait') { a.morale = Math.max(0, a.morale - 15); return; }
      if (f === A && opt !== 'fire') return;
      if (rand(st) > 0.7) { log(st, '陆逊火攻未成'); return; }
      hurtPct(a, 0.7); a.morale = 5;
      st.flags.yl_burn = B; st.flags.yl_by = A; st.flags.yl_at = st.turn; // 沙摩柯在不在营里，见 tribe_tales.ts
      const g = char(st, a.gen);
      if (g && st.facs[B].ruler !== g.id && rand(st) < 0.3) capture(st, g.id, A);
      const back = near(st, B, a.loc); if (back) { a.loc = back.id; a.order = { k: 'hold' }; }
      st.facs[B].prestige = Math.max(0, st.facs[B].prestige - 20);
      st.facs[A].prestige += 20; loyUp(st, 'luxun', 10);
      if (B === facOf(st, 'liubei')) st.flags.yiling = st.turn;
      log(st, `陆逊火烧连营七百里，${facName(st, B)}大败`);
      tell(st, B, '夷陵之败', `${facName(st, A)}用火攻连破四十余营，我军土崩瓦解，死者上万。残部弃了辎重，连夜退走。`, '陆逊', ['这支军团折损七成', '名望 −20']);
    },
    ai: () => 'fire',
  },
  // —— 白帝托孤 ——
  {
    id: 'baidi',
    who: (st) => ruledBy(st, 'liubei'),
    when: (st) => year(st) >= 223 || (!!st.flags.yiling && year(st) >= 222),
    make: (st, f) => {
      const zg = active(st, 'zhugeliang', f), ly = active(st, 'liyan', f);
      const heir = heirCandidates(st, f, 'liubei')[0];
      const best = st.chars.filter((c) => c.status === 'active' && c.fac === f && c.id !== 'liubei' && c.id !== heir?.id).sort((a, b) => b.wit + b.pol - a.wit - a.pol)[0];
      return {
        title: '白帝托孤', portrait: '刘备', data: { best: best?.id ?? '' },
        body: zg
          ? `刘备病重，在永安召丞相诸葛亮托付后事：“你的才能十倍于曹丕，必能安定国家，成就大事。我儿若可辅佐，就辅佐他；若他不成器，你可自取。”诸葛亮流泪道：“臣必竭尽全力，忠贞到底，死而后已！”${heir ? `又嘱咐${heir.name}：“你与丞相共事，要待他如父亲一般。”` : ''}`
          : `刘备病重于永安宫，召群臣托付后事：“勿以恶小而为之，勿以善小而不为。唯有贤德，才能服人。”`,
        options: zg ? [
          { id: 'zg', label: '托孤于诸葛亮', effects: ['刘备驾崩，储君继位', '诸葛亮受托孤：忠诚长期 +30，任长史', '大义 +5'] },
          ...(ly ? [{ id: 'two', label: '托孤于诸葛亮、李严', effects: ['刘备驾崩，储君继位', '诸葛亮、李严同受托孤：忠诚长期各 +30', '大义 +3'] }] : []),
        ] : [{ id: 'best', label: best ? `托孤于${best.name}` : '驾崩', effects: ['刘备驾崩，储君继位', best ? `${best.name}受托孤：忠诚长期 +30` : '无人可托'] }],
      };
    },
    apply: (st, f, opt, ev) => {
      const F = st.facs[f];
      const heir = heirCandidates(st, f, 'liubei')[0];
      const regents = opt === 'zg' ? ['zhugeliang'] : opt === 'two' ? ['zhugeliang', 'liyan'] : [String(ev.data?.best ?? '')].filter(Boolean);
      if (heir) for (const id of regents) { const c = char(st, id); if (c) { c.regent = heir.id; c.loyalty = 100; } }
      if (heir) F.heir = heir.id;
      kill(st, char(st, 'liubei')!, '病逝于白帝城');
      if (regents.includes('zhugeliang') && active(st, 'zhugeliang', f)) setAdvisor(st, f, 'steward', 'zhugeliang');
      F.legit = Math.min(100, F.legit + (opt === 'zg' ? 5 : 3));
    },
    ai: () => 'zg',
  },
  // —— 汉帝禅让 ——
  {
    id: 'shanrang',
    who: (st) => { const e = st.flags.emperor; return e && e !== 'gone' && st.facs[e]?.alive ? e : null; },
    when: (st, f) => year(st) >= 216 && (st.facs[f].rank === 2 || (st.facs[f].rank === 1 && year(st) >= 222)),
    make: (st, f) => ({
      title: '汉帝禅让', portrait: '汉献帝',
      body: `汉帝见众望都归于${st.facs[f].title ?? facName(st, f)}，于是召集公卿百官，祭告宗庙，派使者捧着玉玺绶带前来禅位。诏书说：“天命已在你身上，望你秉持中道。汉家的天禄就此终结。”`,
      options: [
        { id: 'yes', label: '受禅即皇帝位', effects: ['进位为帝，汉亡', '大义 +10'] },
        { id: 'no', label: '三让而不受', effects: ['大义 +5，名望 +10'] },
      ],
    }),
    apply: (st, f, opt) => { if (opt === 'yes') crown(st, f); else { st.facs[f].legit += 5; st.facs[f].prestige += 10; } },
    ai: (st) => (rand(st) < 0.8 ? 'yes' : 'no'),
  },
  // —— 续汉统 ——
  {
    id: 'xuhan',
    who: () => 'liubei',
    when: (st) => year(st) >= 218 && alive(st, 'liubei') && (st.facs.liubei.rank >= 1 || seats(st, 'liubei') >= 10) && st.facs.liubei.rank < 3 && (st.flags.emperor === 'gone' || Object.values(st.facs).some((o) => o.alive && o.rank === 3)),
    make: () => ({
      title: '群臣劝进', portrait: '诸葛亮',
      body: '传闻汉帝遇害，刘备为他发丧，追谥为孝愍皇帝。群臣上书：“曹丕篡位弑君，灭亡汉室……大王应即帝位，承续高祖、光武的基业，天下幸甚。”',
      options: [
        { id: 'yes', label: '即皇帝位，以续汉统', effects: ['进位为帝，国号汉', '大义 +10'] },
        { id: 'no', label: '服丧，不即帝位', effects: ['大义 +5'] },
      ],
    }),
    apply: (st, f, opt) => { if (opt === 'yes') crown(st, 'liubei', '汉'); else st.facs.liubei.legit += 5; },
    ai: () => 'yes',
  },
  // —— 七擒孟获 ——
  {
    id: 'qiqin',
    who: (st) => facOf(st, 'zhugeliang'),
    when: (st, f) => year(st) >= 220 && (owns(st, f, 'shujun') || NANZHONG.some((j) => owns(st, f, j)))
      && ['ailao', 'gouding', 'zuodu'].some((t) => { const o = county(st, t).owner; return o !== f && (o === 'none' || st.facs[o]?.minor); }),
    make: () => ({
      title: '七擒孟获', portrait: '孟获',
      body: '南中诸郡纷纷叛乱，孟获素来为夷人、汉人所敬服。马谡说：“南中仗着地险路远，很久不服了。用兵之道，攻心为上，攻城为下；心服为上，兵服为下。”（演义：七擒七纵）',
      options: [
        { id: 'heart', label: '攻心为上，七擒七纵', effects: ['粮 −200，钱 −80', '哀牢、句町、筰都诸部归附', '南中诸郡民心 +25，孟获来投'] },
        { id: 'force', label: '以兵威之', effects: ['南中诸郡民心 −10', '名望 +5'] },
      ],
    }),
    apply: (st, f, opt) => {
      const F = st.facs[f];
      if (opt === 'heart') {
        F.grain -= 200; F.coin -= 80;
        for (const t of ['ailao', 'gouding', 'zuodu']) { const o = county(st, t).owner; if (o === 'none' || (st.facs[o]?.minor && o !== st.player)) cede(st, t, f); }
        for (const c of countiesOf(st, f)) if (NANZHONG.includes(c.jun) || c.kind === 'tribe') c.order = Math.min(100, c.order + 25);
        const m = char(st, 'menghuo');
        if (m && (m.status === 'free' || (m.status === 'active' && st.facs[m.fac]?.ruler !== m.id))) { m.fac = f; m.status = 'active'; m.loyalty = 85; }
        log(st, '七擒孟获，南中平定');
      } else { for (const c of countiesOf(st, f)) if (NANZHONG.includes(c.jun)) c.order = Math.max(0, c.order - 10); F.prestige += 5; }
    },
    ai: (st, f) => (st.facs[f].grain >= 250 ? 'heart' : 'force'),
  },
  // —— 出师表 ——
  {
    id: 'chushi',
    who: (st) => facOf(st, 'zhugeliang'),
    when: (st, f) => year(st) >= 225 && st.facs[f].ruler !== 'zhugeliang' && st.facs[f].ruler !== 'liubei' && alive(st, 'cao') && f !== 'cao' && borders(st, f, 'cao'),
    make: () => ({
      title: '出师表', portrait: '诸葛亮',
      body: '诸葛亮上表出师：“臣本布衣，躬耕于南阳，在乱世中只求保全性命，不求在诸侯间扬名。先帝不嫌臣出身卑微，屈尊三顾臣于草庐之中……如今南方已定，兵甲已足，当率三军北定中原，兴复汉室，还于旧都。”',
      options: [
        { id: 'go', label: '准其北伐', effects: ['诸葛亮领最大的军团', '与魏开战（若未开战），进攻 +10%（12 季）', '粮 −150'] },
        { id: 'rest', label: '休养生息', effects: ['各郡民心 +5', '诸葛亮忠诚 −5'] },
      ],
    }),
    apply: (st, f, opt) => {
      const F = st.facs[f];
      if (opt !== 'go') { for (const c of countiesOf(st, f)) c.order = Math.min(100, c.order + 5); loyUp(st, 'zhugeliang', -5); return; }
      F.grain -= 150;
      const a = largest(st, f); if (a) setGeneral(st, a.id, 'zhugeliang');
      if (!atWar(st, f, 'cao') && !canDeclare(st, f, 'cao')) declareWar(st, f, 'cao');
      addMod(st, f, 'att+', '北伐', 12);
      st.flags.beifa = f;
      log(st, '诸葛亮上出师表，北伐中原');
    },
    ai: () => 'go',
  },
  // —— 街亭 ——（北伐时，或诸葛亮领大军与强邻交兵时）
  {
    id: 'jieting',
    who: (st) => (st.flags.beifa ? String(st.flags.beifa) : year(st) >= 212 ? facOf(st, 'zhugeliang') : null),
    when: (st, f) => {
      if (!active(st, 'zhugeliang', f) || !masuFor(st, f)) return false;
      if (st.flags.beifa === f && atWar(st, f, 'cao')) return rand(st) < 0.4;
      return year(st) >= 215 && !!strongFoe(st, f) && rand(st) < 0.2;
    },
    make: () => ({
      title: '街亭', portrait: '马谡',
      body: '诸葛亮出祁山，南安、天水、安定三郡叛魏归蜀。需派一员大将督领前锋，守住街亭。当时魏延、吴懿等老将都在，众人都说应让他们当先锋，诸葛亮却力排众议，提拔了马谡。',
      options: [
        { id: 'masu', label: '用马谡', effects: ['五成：马谡违亮节度，舍水上山，大败：主力折损三成', '五成：守住街亭，名望 +10'] },
        { id: 'old', label: '用宿将', effects: ['稳守，无事'] },
      ],
    }),
    apply: (st, f, opt) => {
      const m = masuFor(st, f);
      if (m && m.fac !== f) { m.fac = f; m.status = 'active'; m.loyalty = Math.max(m.loyalty, 70); }
      if (opt !== 'masu') return;
      if (rand(st) < 0.5) { hurtPct(largest(st, f), 0.3); st.flags.jieting = 'lost'; st.flags.jietingBy = f; log(st, '马谡失街亭'); }
      else { st.facs[f].prestige += 10; loyUp(st, 'masu', 10); }
    },
    ai: (st) => (rand(st) < 0.7 ? 'masu' : 'old'),
  },
  {
    id: 'kongcheng',
    who: (st) => (st.flags.jietingBy ? String(st.flags.jietingBy) : st.flags.beifa ? String(st.flags.beifa) : year(st) >= 208 ? facOf(st, 'zhugeliang') : null),
    when: (st, f) => active(st, 'zhugeliang', f) && ((st.flags.jieting === 'lost' && (st.flags.jietingBy ?? st.flags.beifa) === f) || (!!kongchengRisk(st, f) && rand(st) < 0.3)),
    make: (st, f) => {
      const k = st.flags.jieting === 'lost' ? null : kongchengRisk(st, f);
      return {
      title: '空城计', portrait: '诸葛亮',
      body: k
        ? `（演义）${facName(st, k.foe)}引大军望${county(st, k.loc).name}蜂拥而来。孔明身边别无大将，只有一班文官，城中兵马不过数千。`
        : `（演义）街亭既失，${active(st, 'simayi') ? '司马懿' : '魏军'}引大军望西城蜂拥而来。孔明身边别无大将，只有一班文官，所引五千兵已分一半先运粮草去了。`,
      options: [
        { id: 'bluff', label: '大开城门，抚琴城楼', effects: ['胜算八成：敌军疑有伏兵而退，邻近敌军士气 −30，名望 +15', '若被识破：诸葛亮所在军团折损一半'] },
        { id: 'flee', label: '弃城退兵', effects: ['诸葛亮所在军团士气 −15'] },
      ],
      };
    },
    apply: (st, f, opt) => {
      const a = armyOf(st, 'zhugeliang') ?? largest(st, f);
      if (opt === 'flee') { if (a) a.morale = Math.max(0, a.morale - 15); return; }
      if (rand(st) < 0.8) {
        for (const x of st.armies) if (atWar(st, f, x.fac) && countiesOf(st, f).some((c) => c.id === x.loc || neighbors(c.id).includes(x.loc))) x.morale = Math.max(0, x.morale - 30);
        st.facs[f].prestige += 15;
        log(st, '诸葛亮空城退敌');
      } else hurtPct(a, 0.5);
    },
    ai: () => 'bluff',
  },
  {
    id: 'zhan_masu',
    who: (st) => (st.flags.jietingBy ? String(st.flags.jietingBy) : st.flags.beifa ? String(st.flags.beifa) : null),
    when: (st, f) => st.flags.jieting === 'lost' && active(st, 'masu', f),
    make: () => ({
      title: '挥泪斩马谡', portrait: '马谡',
      body: '诸葛亮回到汉中，斩马谡以谢众将。蒋琬说：“天下未定就杀掉足智多谋的人，岂不可惜！”诸葛亮流泪道：“孙武之所以能制胜天下，在于执法严明……若连法都废了，还拿什么讨贼！”',
      options: [
        { id: 'zhan', label: '挥泪斩之', effects: ['马谡伏法', '大义 +5，诸将忠诚 +3'] },
        { id: 'spare', label: '念其才，赦之', effects: ['马谡忠诚 +15', '诸将忠诚 −5'] },
      ],
    }),
    apply: (st, f, opt) => {
      if (opt === 'zhan') { kill(st, char(st, 'masu')!, '因失街亭伏法'); st.facs[f].legit += 5; for (const c of st.chars) if (c.status === 'active' && c.fac === f) c.loyalty = Math.min(100, c.loyalty + 3); }
      else { loyUp(st, 'masu', 15); for (const c of st.chars) if (c.status === 'active' && c.fac === f && c.id !== 'masu') c.loyalty = Math.max(0, c.loyalty - 5); }
    },
    ai: () => 'zhan',
  },
  // —— 星落五丈原 ——
  {
    id: 'wuzhang',
    who: (st) => facOf(st, 'zhugeliang'),
    when: (st) => { const z = char(st, 'zhugeliang')!; return year(st) >= z.dies; },
    make: (st, f) => ({
      title: '星落五丈原', portrait: '诸葛亮',
      body: `诸葛亮屡次挑战，${active(st, 'simayi') ? '司马懿' : '敌军'}坚守不出。这年八月，诸葛亮病重，死于军中，终年${year(st) - 181}岁。${active(st, 'simayi') && facOf(st, 'simayi') !== f ? '（演义：蜀军调转旗帜、擂响战鼓，似要回击，司马懿急忙退兵，不敢追赶。百姓传言：“死诸葛吓走活仲达。”）' : ''}`,
      options: [
        { id: 'secret', label: '秘不发丧，整军而还', effects: ['诸葛亮病逝', '各军安然撤回，邻近敌军士气 −15'] },
        { id: 'mourn', label: '举军发丧', effects: ['诸葛亮病逝', '大义 +5，本方军团士气 −10'] },
      ],
    }),
    apply: (st, f, opt) => {
      kill(st, char(st, 'zhugeliang')!, '病逝于五丈原');
      if (opt === 'secret') { for (const x of st.armies) if (atWar(st, f, x.fac) && countiesOf(st, f).some((c) => neighbors(c.id).includes(x.loc))) x.morale = Math.max(0, x.morale - 15); }
      else { st.facs[f].legit += 5; for (const a of armiesOf(st, f)) a.morale = Math.max(0, a.morale - 10); }
    },
    ai: () => 'secret',
  },
  {
    id: 'weiyan',
    who: (st) => facOf(st, 'weiyan'),
    when: (st, f) => st.fired.includes('wuzhang') && active(st, 'yangyi', f) && st.facs[f].ruler !== 'weiyan' && st.facs[f].ruler !== 'yangyi',
    make: () => ({
      title: '魏延之乱', portrait: '魏延',
      body: '诸葛亮死后，长史杨仪整军撤回。魏延不服，抢先领兵南归，烧毁栈道，与杨仪互相上表指责对方谋反，一天之内告急文书接连送到。（演义：“谁敢杀我？”马岱应声斩之。）',
      options: [
        { id: 'yi', label: '信杨仪：令马岱斩魏延', effects: ['魏延被杀', '杨仪忠诚 +10'] },
        { id: 'yan', label: '信魏延：黜杨仪为民', effects: ['杨仪被放逐', '魏延忠诚 +15'] },
      ],
    }),
    apply: (st, f, opt) => {
      if (opt === 'yi') { kill(st, char(st, 'weiyan')!, '被马岱所斩'); loyUp(st, 'yangyi', 10); }
      else { const y = char(st, 'yangyi')!; for (const a of st.armies) if (a.gen === y.id) a.gen = undefined; y.fac = 'none'; y.status = 'free'; loyUp(st, 'weiyan', 15); }
    },
    ai: () => 'yi',
  },
  // —— 高平陵之变 ——
  {
    id: 'gaopingling',
    who: (st) => facOf(st, 'simayi'),
    when: (st, f) => year(st) >= 247 && active(st, 'caoshuang', f) && !['simayi', 'caoshuang'].includes(st.facs[f].ruler),
    make: () => ({
      title: '高平陵之变', portrait: '司马懿',
      body: '大将军曹爽专权，太傅司马懿称病不出。曹爽兄弟陪天子去拜谒高平陵，司马懿趁机关闭城门，领兵占据武库，上奏罢免曹爽兄弟。大司农桓范逃到曹爽营中，劝他护着天子去许昌，召集四方兵马。曹爽犹豫不决，说：“就算罢官，我也不失做个富家翁。”',
      options: [
        { id: 'yield', label: '曹爽交出兵权', effects: ['曹爽被诛，司马懿专政', '大义 −10', '司马氏日后可能代你而立'] },
        { id: 'fight', label: '用桓范之计，奉天子讨司马', effects: ['五成：讨平司马懿', '五成：仍归失败，曹爽被诛，大义 −20，司马氏专政'] },
      ],
    }),
    apply: (st, f, opt) => {
      const F = st.facs[f];
      const ok = opt === 'fight' && rand(st) < 0.5;
      if (ok) {
        kill(st, char(st, 'simayi')!, '兵败被诛');
        for (const id of ['simashi', 'simazhao']) { const c = char(st, id); if (c && c.status === 'active' && c.fac === f) c.loyalty = 10; }
        F.legit = Math.min(100, F.legit + 5);
        log(st, '桓范之计得行，司马懿兵败被诛');
        return;
      }
      kill(st, char(st, 'caoshuang')!, '被夷三族');
      F.legit = Math.max(0, F.legit - (opt === 'fight' ? 20 : 10));
      const s = char(st, 'simayi')!; s.regent = F.ruler; s.loyalty = 100;
      st.flags.sima = f;
      log(st, '高平陵之变，司马懿诛曹爽，专擅朝政');
    },
    ai: (st) => (rand(st) < 0.8 ? 'yield' : 'fight'),
  },
  // —— 司马代魏 ——
  {
    id: 'jin',
    who: (st) => (st.flags.sima ? String(st.flags.sima) : null),
    when: (st, f) => year(st) >= 260 && !!simaHeir(st, f) && !st.facs[f].ruler.startsWith('sima'),
    make: (st, f) => {
      const s = simaHeir(st, f)!;
      return {
        title: '禅位于晋', portrait: s.name,
        body: `${s.name}功盖天下，群臣劝${char(st, st.facs[f].ruler)?.name ?? '主上'}禅位。当年尧把天下让给舜，舜又让给禹，天命从来不会永远留在一家。`,
        options: [
          { id: 'cede', label: '禅位于晋', effects: [`${s.name}成为新主公，国号改为晋`, '大义 +5'] },
          { id: 'resist', label: '诛除司马氏', effects: ['五成：司马氏伏诛，大义 +10', '五成：反为所弑，司马氏照样即位'] },
        ],
      };
    },
    apply: (st, f, opt) => {
      const F = st.facs[f];
      const s = simaHeir(st, f)!;
      if (opt === 'resist' && rand(st) < 0.5) {
        for (const c of st.chars) if (c.status === 'active' && c.fac === f && c.id.startsWith('sima')) kill(st, c, '伏诛');
        F.legit = Math.min(100, F.legit + 10);
        st.flags.sima = undefined;
        log(st, '魏主诛除司马氏');
        return;
      }
      const old = char(st, F.ruler);
      if (old) { old.note = '禅位旧主'; old.loyalty = 50; }
      F.ruler = s.id; F.heir = undefined; s.regent = undefined; s.loyalty = 100;
      F.title = '晋'; F.name = '晋';
      F.legit = Math.min(100, F.legit + 5);
      log(st, `${old?.name ?? '旧主'}禅位，${s.name}即位，国号晋`);
    },
    ai: () => 'cede',
  },
  // —— 二宫之争 ——
  {
    id: 'ergong',
    who: (st) => ruledBy(st, 'sunquan'),
    when: (st, f) => year(st) >= 242 && active(st, 'sunhe', f),
    make: () => ({
      title: '二宫之争', portrait: '孙和',
      body: '太子孙和与鲁王孙霸争宠，满朝文武分成两派。陆逊上书力陈嫡庶之分，孙权却屡次派人去责备他。',
      options: [
        { id: 'fei', label: '废太子，赐死鲁王', effects: ['大义 −10，部下忠诚 −8', '陆逊有五成可能愤恚而卒'] },
        { id: 'keep', label: '坚立太子孙和', effects: ['孙和为储，大义 +3', '附鲁王的三位大臣忠诚 −15'] },
      ],
    }),
    apply: (st, f, opt) => {
      const F = st.facs[f];
      if (opt === 'fei') {
        F.legit = Math.max(0, F.legit - 10);
        for (const c of st.chars) if (c.status === 'active' && c.fac === f && c.id !== F.ruler) c.loyalty = Math.max(0, c.loyalty - 8);
        const lx = char(st, 'luxun'); if (lx && lx.status === 'active' && lx.fac === f && rand(st) < 0.5) kill(st, lx, '愤恚而卒');
        if (F.heir === 'sunhe') F.heir = undefined;
      } else {
        F.heir = 'sunhe'; F.legit += 3;
        const pool = st.chars.filter((c) => c.status === 'active' && c.fac === f && c.id !== F.ruler && c.id !== 'sunhe');
        for (let i = 0; i < 3 && pool.length; i++) { const c = pool.splice(Math.floor(rand(st) * pool.length), 1)[0]; c.loyalty = Math.max(0, c.loyalty - 15); }
      }
    },
    ai: (st) => (rand(st) < 0.6 ? 'fei' : 'keep'),
  },
  // —— 偷渡阴平 ——
  {
    id: 'yinping',
    who: (st) => facOf(st, 'dengai'),
    when: (st, f) => {
      const G = county(st, 'shujun').owner;
      if (year(st) < 250 || G === f || !atWar(st, f, G)) return false;
      return countiesOf(st, f).some((c) => ['yinping', 'wudu', 'hanzhong'].includes(c.jun) || c.id === 'jiange');
    },
    make: () => ({
      title: '偷渡阴平', portrait: '邓艾',
      body: '邓艾从阴平小道穿越七百余里无人之地，凿山开路，架设栈桥。山高谷深，极为艰险，粮草又将耗尽，屡陷绝境。邓艾用毛毡裹住身子，从山崖上滚下。将士们攀着树木、贴着山崖，一个接一个前进。',
      options: [
        { id: 'go', label: '偷渡阴平', effects: ['六成：奇兵夺取涪县，直逼成都，守方士气 −20', '四成：困于山谷，奇兵折损大半'] },
        { id: 'no', label: '与诸军合攻剑阁', effects: ['无事'] },
      ],
    }),
    apply: (st, f, opt) => {
      if (opt !== 'go') return;
      const G = county(st, 'shujun').owner;
      const tgt = ['fu', 'guanghan'].find((id) => county(st, id).owner === G) ?? null;
      if (tgt && rand(st) < 0.6) {
        cede(st, tgt, f);
        spawn(st, f, tgt, 5, 0, 1, 'dengai');
        for (const a of armiesOf(st, G)) a.morale = Math.max(0, a.morale - 20);
        log(st, `邓艾偷渡阴平，奇袭${county(st, tgt).name}`);
      } else { st.facs[f].manpower = Math.max(0, st.facs[f].manpower - 3); log(st, '邓艾奇兵困于阴平山谷'); }
    },
    ai: () => 'go',
  },
  // —— 王濬楼船 ——
  {
    id: 'louchuan',
    who: (st) => facOf(st, 'wangjun'),
    when: (st, f) => year(st) >= 268 && Object.keys(st.facs).some((g) => g !== f && atWar(st, f, g) && countiesOf(st, g).some((c) => c.zhou === '扬州')),
    make: () => ({
      title: '王濬楼船', portrait: '王濬',
      body: '王濬造大船，船船相连，方圆一百二十步，每艘可载两千余人。船上用木头筑起城墙，建起望楼，四面开门，上面可以骑马往来。船队之盛，自古未有。（“王濬楼船下益州，金陵王气黯然收。”）',
      options: [
        { id: 'go', label: '楼船顺流东下', effects: ['渡江作战 +20%（12 季）', '敌国江东诸郡民心 −20'] },
        { id: 'no', label: '缓图之', effects: ['无事'] },
      ],
    }),
    apply: (st, f, opt) => {
      if (opt !== 'go') return;
      addMod(st, f, 'river+', '楼船', 12);
      for (const c of st.counties) if (c.zhou === '扬州' && atWar(st, f, c.owner)) c.order = Math.max(0, c.order - 20);
    },
    ai: () => 'go',
  },
];

/** 在长江北岸、对着东吴（或其盟友）摆开的大军 */
function chibiArmy(st: GameState): Army | undefined {
  if (!alive(st, 'sunce')) return undefined;
  return st.armies.filter((a) => a.fac !== 'sunce' && a.fac !== 'liubei' && atWar(st, a.fac, 'sunce') && !st.facs[a.fac]?.minor && size(a) >= 8
    && ['nanjun', 'jiangxia', 'xiangyang', 'changsha', 'wuling', 'lujiang', 'jiujiang'].includes(county(st, a.loc).jun)
    && neighbors(a.loc).some((n) => { const o = county(st, n).owner; return (o === 'sunce' || allied(st, 'sunce', o)) && atWar(st, a.fac, o) && crossing(a.loc, n) === '江'; }))
    .sort((x, y) => size(y) - size(x))[0];
}
/** 据有荆北、兵力压过孙刘两家的北方强权 */
function northPower(st: GameState): FacId | null {
  const cands = Object.keys(st.facs).filter((o) => o !== 'sunce' && o !== 'liubei' && st.facs[o].alive && !st.facs[o].minor
    && (owns(st, o, 'xiangyang') || owns(st, o, 'nanjun') || st.flags.jingSurrender === o) && (borders(st, o, 'sunce') || borders(st, o, 'liubei'))
    && power(st, o) > power(st, 'sunce') + power(st, 'liubei') * 0.8);
  return cands.sort((a, b) => power(st, b) - power(st, a))[0] ?? null;
}
function wuAtHefei(st: GameState): Army | undefined {
  return armiesOf(st, 'sunce').filter((a) => size(a) >= 6 && (a.loc === 'hefei' || neighbors('hefei').includes(a.loc))).sort((x, y) => size(y) - size(x))[0];
}
/** 黄忠两步之内、正在交兵的敌将军团（夏侯渊优先；不算一家之主） */
function dingjunFoe(st: GameState, f: FacId): Army | undefined {
  const a = armyOf(st, 'huangzhong');
  if (!a || a.fac !== f || size(a) < 4) return undefined;
  const ring = new Set([a.loc, ...neighbors(a.loc)]);
  for (const n of [...ring]) for (const m of neighbors(n)) ring.add(m);
  return st.armies.filter((b) => !!b.gen && ring.has(b.loc) && atWar(st, f, b.fac) && st.facs[b.fac]?.ruler !== b.gen && active(st, b.gen!))
    .sort((x, y) => (y.gen === 'xiahouyuan' ? 1 : 0) - (x.gen === 'xiahouyuan' ? 1 : 0) || size(y) - size(x))[0];
}
/** 陆逊所在一家（甲）与深入甲境或贴着甲境的敌方大军（乙）；刘备军优先 */
function yilingPair(st: GameState): { a: FacId; b: FacId; army: Army } | null {
  const A = facOf(st, 'luxun');
  if (!A || st.facs[A].minor) return null;
  const lb = facOf(st, 'liubei');
  const army = st.armies.filter((x) => atWar(st, A, x.fac) && !st.facs[x.fac]?.minor && size(x) >= 8
    && (county(st, x.loc).owner === A || neighbors(x.loc).some((n) => county(st, n).owner === A)))
    .sort((x, y) => (y.fac === lb ? 1 : 0) - (x.fac === lb ? 1 : 0) || size(y) - size(x))[0];
  return army ? { a: A, b: army.fac, army } : null;
}
/** 能给诸葛亮当先锋的马谡：同在一家，或尚在野 */
function masuFor(st: GameState, f: FacId) {
  const m = char(st, 'masu');
  if (!m || st.facs[f]?.ruler === 'masu') return null;
  return (m.status === 'active' && m.fac === f) || m.status === 'free' ? m : null;
}
/** 正与本家交战、又接壤的强邻（国力不低于本家六成） */
function strongFoe(st: GameState, f: FacId): FacId | null {
  const pf = power(st, f);
  return Object.keys(st.facs).find((o) => o !== f && st.facs[o].alive && !st.facs[o].minor && atWar(st, f, o) && borders(st, f, o) && power(st, o) >= pf * 0.6) ?? null;
}
/** 诸葛亮所在城池（领兵或任太守）旁边，敌军兵力是守军两倍以上 */
function kongchengRisk(st: GameState, f: FacId): { loc: string; foe: FacId } | null {
  const a = armyOf(st, 'zhugeliang');
  const loc = a && a.fac === f ? a.loc : st.counties.find((c) => c.owner === f && c.governor === 'zhugeliang')?.id;
  if (!loc || county(st, loc).owner !== f) return null;
  const mine = armiesAt(st, loc).filter((x) => x.fac === f).reduce((n, x) => n + size(x), 0);
  const foes = st.armies.filter((x) => atWar(st, f, x.fac) && !st.facs[x.fac]?.minor && (x.loc === loc || neighbors(loc).includes(x.loc)));
  const total = foes.reduce((n, x) => n + size(x), 0);
  if (!foes.length || total < Math.max(8, mine * 2)) return null;
  return { loc, foe: foes.sort((x, y) => size(y) - size(x))[0].fac };
}
/** 关羽所在军团旁边、在汉水一线的敌方据点（有敌军驻守） */
function floodTarget(st: GameState, f: FacId): string | null {
  const a = armyOf(st, 'guanyu');
  if (!a || a.fac !== f || size(a) < 5) return null;
  const t = neighbors(a.loc).find((n) => { const c = county(st, n); return ['xiangyang', 'nanyang', 'nanjun'].includes(c.jun) && atWar(st, f, c.owner) && armiesAt(st, n).some((x) => atWar(st, f, x.fac) && size(x) >= 3); });
  return t ?? null;
}
function simaHeir(st: GameState, f: FacId) {
  for (const id of ['simayan', 'simazhao', 'simashi']) { const c = char(st, id); if (c && c.status === 'active' && c.fac === f) return c; }
  return null;
}
/** 白衣渡江：南郡一带归东吴，关羽败走麦城 */
function baiyi(st: GameState, g: FacId) {
  const S = 'sunce';
  const r = rel(st, S, g);
  r.ally = false; r.kin = false; r.war = true; r.since = st.turn; r.score = 0; r.opinion = -60;
  st.facs[S].legit = Math.max(0, st.facs[S].legit - 5);
  for (const id of ['mifang']) if (active(st, id, g)) defect(st, id, S);
  for (const c of countiesOf(st, g).filter((x) => x.jun === 'nanjun' || x.id === 'gongan')) cede(st, c.id, S);
  log(st, '吕蒙白衣渡江，袭取江陵');
  const a = armyOf(st, 'guanyu');
  if (a) { hurtPct(a, 0.5); a.morale = Math.max(0, a.morale - 40); }
  const gy = char(st, 'guanyu');
  if (gy && gy.status === 'active' && st.facs[g].ruler !== 'guanyu' && rand(st) < 0.6) {
    if (a) st.armies = st.armies.filter((x) => x !== a);
    kill(st, gy, '败走麦城，被擒遇害', false, S);
    const gp = char(st, 'guanping'); if (gp && gp.status === 'active' && gp.fac === g) kill(st, gp, '与父同死', true, S);
    st.flags.maicheng = st.turn;
  }
  tell(st, g, '大意失荆州', `东吴吕蒙白衣渡江，袭取江陵${st.flags.maicheng === st.turn ? '。关羽腹背受敌，败走麦城，被吴将擒获，宁死不降，遇害身亡' : '，关羽所部军心离散'}。`, '吕蒙', ['南郡一带归东吴', '与东吴开战']);
}
