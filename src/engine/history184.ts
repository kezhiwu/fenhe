// 184–190：黄巾之乱到群雄割据。正史为骨架，但不替谁送城：
// 黄巾平定后按战功封赏一次（一到四处，自选去处），此后的大事只给机会——告急、缺主、人心、内应——城要自己去取。
// 初平元年朝廷解体，各家打下的地方都留在手里，只有朝廷直辖的州郡各自为政。
import { setOwner } from './land';
import { cheng } from './units';
import { scenarioById, type FacSpec } from '../data/scenarios';
import { active, addMod, alive, anfu, claim, type EventDef, hurtPct, largest, tellWorld as say } from './evkit';
import { enlist, eraTechs, junOf, makeFaction, raise, raiseFrom, sitesFor, spawnArmy, transfer, postName } from './factions';
import { kill } from './life';
import { neighbors } from './map';
import { addBuff } from './mods';
import type { County, FacId, GameState } from './types';
import { armiesOf, char, countiesOf, county, log, rand, rel, size, turnOf as T, yearOf } from './util';
import { initName, refreshName } from './names';

const S190 = () => scenarioById('190');
const in184 = (st: GameState) => st.scenario === '184';
/** 事件的“执笔者”：汉室在就是汉室，否则随便一家活着的电脑势力 */
const world = (st: GameState): FacId | null => {
  if (alive(st, 'han') && st.player !== 'han') return 'han';
  return Object.keys(st.facs).find((f) => f !== st.player && st.facs[f].alive) ?? null;
};
const at = (st: GameState, y: number, s: number) => in184(st) && st.turn === T(y, s);
const between = (st: GameState, a: number, b: number) => in184(st) && st.turn >= a && st.turn <= b;
const hanSites = (st: GameState, juns: string[]) => st.counties.filter((c) => juns.includes(c.jun) && (c.owner === 'han' || c.owner === 'none')).map((c) => c.id);
function grant(st: GameState, f: FacId, ids: string[]) {
  for (const id of ids) transfer(st, id, f);
  const F = st.facs[f];
  if (F && county(st, F.capital).owner !== f && ids.length) F.capital = (ids.map((id) => county(st, id)).find((c) => c.kind === 'seat') ?? county(st, ids[0])).id;
}
const vassalsOfHan = (st: GameState) => Object.values(st.facs).filter((F) => F.alive && F.overlord === 'han');
/** 奉诏从征的几家（不算匈奴、乌桓） */
const LOYAL = ['liubei', 'cao', 'sunce', 'dong', 'gongsunzan'];
const captains = (st: GameState) => LOYAL.filter((f) => alive(st, f) && st.facs[f].overlord === 'han');
const mine = (st: GameState) => { const f = captains(st).find((x) => x === st.player); return f ?? null; };
const merit = (st: GameState, f: FacId) => { const F = st.facs[f]; return F.wins + 2 * F.caps + Number(st.flags[`merit_${f}`] ?? 0); };
const addMerit = (st: GameState, f: FacId, n: number) => { st.flags[`merit_${f}`] = Number(st.flags[`merit_${f}`] ?? 0) + n; };
const ruler = (st: GameState, f: FacId) => char(st, st.facs[f]?.ruler);
const legit = (st: GameState, f: FacId, n: number) => { const F = st.facs[f]; F.legit = Math.max(0, Math.min(100, F.legit + n)); };
/** 把主力开到某处旁边的友军地界上 */
function sendTo(st: GameState, f: FacId, target: string) {
  const a = largest(st, f);
  if (!a) return;
  const ok = (id: string) => { const o = county(st, id).owner; return o === f || o === 'han' || st.facs[o]?.overlord === 'han'; };
  const to = [...neighbors(target).filter(ok), ...neighbors(target).flatMap((n) => neighbors(n)).filter(ok)][0];
  if (to) { a.loc = to; a.order = { k: 'hold' }; a.dest = undefined; }
}
function makeWar(st: GameState, a: FacId, b: FacId) {
  if (!alive(st, a) || !alive(st, b) || a === b) return;
  const r = rel(st, a, b);
  r.war = true; r.ally = false; r.since = st.turn; r.score = 0; r.opinion = Math.min(r.opinion, -50);
}
function endWar(st: GameState, a: FacId, b: FacId) {
  const r = rel(st, a, b);
  r.war = false; r.score = 0;
}
const spec = (id: string, over: Partial<FacSpec> = {}): FacSpec => ({ ...S190().facs.find((x) => x.id === id)!, ...over });
const dist = (a: County, b: County) => Math.hypot(a.lon - b.lon, a.lat - b.lat);

// —— 初平元年：朝廷解体，州郡各自为政 ——
/** 打下的地方都留着；只有朝廷直辖、无人看管的州郡，由当地的牧守各自据有 */
export function partition(st: GameState) {
  const sc = S190();
  const P = st.player;
  const keep = (f: FacId) => f === P || (!!st.facs[f]?.alive && st.facs[f].overlord === P);
  const holder = String(st.flags.emperor ?? 'han');
  const court = holder === 'han'; // 天子还在朝廷手里：朝廷苟存于司隶
  const free = (id: string) => ['han', 'none'].includes(county(st, id).owner);
  for (const F of Object.values(st.facs)) if (F.overlord === 'han') F.overlord = undefined;
  // 旧部先认主：朝廷的人散到各家，已在别家做事的不动
  const born: FacId[] = [];
  for (const d of sc.facs) {
    if (st.facs[d.id]?.alive || d.id === P) continue;
    const R0 = char(st, d.ruler);
    if (!R0 || !['active', 'free'].includes(R0.status)) continue;
    if (R0.status === 'active' && R0.fac !== 'han' && st.facs[R0.fac]?.alive) continue; // 已在别家任职
    let sites = sitesFor(sc, d.id).filter(free);
    if (!sites.length) { // 本该归他的地方已有主：就近另寻一处郡城
      const at0 = county(st, d.capital);
      const near = st.counties.filter((c) => c.kind === 'seat' && free(c.id) && dist(c, at0) < 2.6).sort((a, b) => dist(a, at0) - dist(b, at0))[0];
      if (!near) continue;
      sites = [near.id];
    }
    const old = st.facs[d.id];
    const nf = makeFaction(d, 0, sc.tech?.[d.id] ?? [], yearOf(st.turn));
    if (old) { nf.caps = old.caps; nf.wins = old.wins; }
    st.facs[d.id] = nf;
    R0.fac = d.id; R0.status = 'active'; R0.loyalty = 100; R0.loc = undefined;
    initName(st, nf, d.name);
    for (const id of sites) transfer(st, id, d.id);
    if (county(st, nf.capital).owner !== d.id) nf.capital = (sites.map((id) => county(st, id)).find((c) => c.kind === 'seat') ?? county(st, sites[0])).id;
    born.push(d.id);
  }
  // 早有根基的几家：地盘照旧；一处都没有的，在当年起兵的地方据一座城
  for (const d of sc.facs) {
    const F = st.facs[d.id];
    if (!F?.alive || keep(d.id) || born.includes(d.id)) continue;
    F.court = undefined;
    for (const t of [...eraTechs(yearOf(st.turn)), ...(sc.tech?.[d.id] ?? [])]) if (!F.techs.includes(t)) F.techs.push(t);
    for (const k of ['grain', 'coin', 'manpower', 'iron', 'horse', 'prestige'] as const) F[k] = Math.max(F[k], d[k]);
    if (countiesOf(st, d.id).length < 2) {
      const jun = junOf(st, county(st, d.capital).jun, ['han', 'none']).slice(0, 2);
      const at0 = county(st, d.capital);
      const near = st.counties.filter((c) => c.kind === 'seat' && free(c.id)).sort((a, b) => dist(a, at0) - dist(b, at0))[0];
      grant(st, d.id, jun.length ? jun : near ? [near.id] : []);
    }
  }
  // 董卓挟着天子：司隶、凉州东部没人看管的郡县听他号令（玩家当董卓就得自己去收）
  if (!court && holder === 'dong' && alive(st, 'dong')) {
    const ids = sitesFor(sc, 'dong').filter(free);
    if (keep('dong')) { claim(st, 'dong', [...new Set(ids.map((id) => county(st, id).jun))]); for (const z of ['司隶', '凉州']) anfu(st, 'dong', z, 12); }
    else for (const id of ids) transfer(st, id, 'dong');
  }
  // 人物归位：只动朝廷的人和在野的人
  for (const [id, pl] of Object.entries(sc.place)) {
    if (pl === 'dead') continue;
    const c = char(st, id);
    if (!c || !['active', 'free'].includes(c.status)) continue;
    if (pl.startsWith('free:')) {
      if (c.status === 'active' && c.fac === 'han') { c.fac = 'none'; c.status = 'free'; c.loc = pl.slice(5) || undefined; }
      continue;
    }
    if (alive(st, pl)) enlist(st, id, pl);
  }
  // 朝廷：天子落入人手则名存实亡，否则守着司隶
  if (st.facs.han?.alive) {
    const H = st.facs.han;
    for (const c of countiesOf(st, 'han')) if (!court || c.zhou !== '司隶') { setOwner(st, c, 'none'); c.core = 'none'; c.governor = undefined; c.siege = undefined; }
    if (!court) {
      H.alive = false;
      st.armies = st.armies.filter((a) => a.fac !== 'han');
      for (const ch of st.chars) if (ch.fac === 'han' && ch.status === 'active') { ch.fac = 'none'; ch.status = 'free'; ch.loc = H.capital; }
      for (const k of Object.keys(st.rels)) if (k.split('|').includes('han')) { st.rels[k].war = false; st.rels[k].ally = false; }
    } else st.armies = st.armies.filter((a) => a.fac !== 'han' || county(st, a.loc).owner === 'han');
  }
  // 兵马：新起的各家照当年的兵力；旧有的各家只补足差额
  for (const d of sc.facs) {
    const f = d.id;
    if (!alive(st, f) || keep(f)) continue;
    const rows = sc.armies.filter(([x]) => x === f);
    let have = armiesOf(st, f).reduce((s, a) => s + size(a), 0);
    const want = rows.reduce((s, r) => s + r[3] + r[4] + r[5], 0);
    for (const [, g, loc, inf, cav, arc] of rows) {
      if (have >= want) break;
      const n = inf + cav + arc, k = Math.min(1, (want - have) / n);
      const gen = active(st, g, f) && !st.armies.some((a) => a.gen === g) ? g : undefined;
      spawnArmy(st, f, county(st, loc).owner === f ? loc : st.facs[f].capital, inf * k, cav * k, arc * k, gen, st.facs[f].rebel ? 65 : 75);
      have += n * k;
    }
    if (!armiesOf(st, f).length) spawnArmy(st, f, st.facs[f].capital, 2, d.horse > 8 ? 1 : 0, 0, st.facs[f].ruler);
  }
  // 无城无主的就此散去；都城不在手里的换一处
  for (const F of Object.values(st.facs)) {
    if (!F.alive || keep(F.id)) continue;
    const own = countiesOf(st, F.id);
    if (!own.length) {
      F.alive = false;
      st.armies = st.armies.filter((a) => a.fac !== F.id);
      for (const ch of st.chars) if (ch.fac === F.id && ch.status === 'active') { ch.fac = 'none'; ch.status = 'free'; }
      for (const k of Object.keys(st.rels)) if (k.split('|').includes(F.id)) { st.rels[k].war = false; st.rels[k].ally = false; }
      continue;
    }
    if (county(st, F.capital).owner !== F.id) F.capital = (own.find((c) => c.kind === 'seat') ?? own[0]).id;
    F.startCounties = own.length;
    for (const a of armiesOf(st, F.id)) if (!['none'].includes(county(st, a.loc).owner) && county(st, a.loc).owner !== F.id) { a.loc = F.capital; a.order = { k: 'hold' }; }
    const R0 = char(st, F.ruler);
    if (!R0 || R0.status !== 'active' || R0.fac !== F.id) {
      const best = st.chars.filter((c) => c.status === 'active' && c.fac === F.id).sort((a, b) => b.lead + b.pol - a.lead - a.pol)[0];
      if (best) { F.ruler = best.id; best.loyalty = 100; refreshName(st, F); }
    }
  }
  // 外交：电脑势力之间按 190 年重来；玩家与各家的关系照旧
  for (const k of Object.keys(st.rels)) {
    const [a, b] = k.split('|');
    if (keep(a) || keep(b)) { if (st.rels[k].war && st.facs[a]?.overlord === undefined && !(st.facs[a]?.rebel || st.facs[b]?.rebel)) st.rels[k].war = false; continue; }
    const r = st.rels[k];
    r.war = false; r.ally = false; r.score = 0; r.truce = 0; r.opinion = Math.round(r.opinion / 3);
  }
  for (const [a, b] of sc.wars) {
    if (!alive(st, a) || !alive(st, b)) continue;
    if ((a === 'dong' || b === 'dong') && holder !== 'dong') continue; // 天子不在董卓手里，关东没有讨董的名义
    if (keep(a) || keep(b)) { if (!(P === 'dong' && (a === 'dong' || b === 'dong'))) continue; }
    makeWar(st, a, b);
  }
  for (const [a, b] of sc.allies) if (alive(st, a) && alive(st, b) && !keep(a) && !keep(b)) { const r = rel(st, a, b); r.ally = true; r.opinion = Math.max(r.opinion, 50); }
  for (const [a, b, v] of sc.opinion) if (alive(st, a) && alive(st, b) && !(keep(a) && keep(b))) rel(st, a, b).opinion = v;
  log(st, holder === 'dong' ? '关东州郡起兵讨董卓，天下自此分裂' : '朝廷威令不行，州郡各自为政，天下自此分裂');
}

// —— 论功行赏：三处去处，自己挑 ——
/** 史书上各人得的官在哪个郡 */
const HIST: Record<string, string> = { liubei: 'zhongshan', cao: 'jinan', sunce: 'xiapi', gongsunzan: 'youbeiping', dong: 'hongnong' };
const FRONTIER = ['taiyuan', 'yanmen', 'shangdang', 'yuyang', 'youbeiping', 'liaoxi', 'hanyang', 'anding', 'longxi', 'changsha', 'guangling', 'daijun', 'jiangxia', 'danyang'];
const RICH = ['jiyin', 'chenliu', 'pingyuan', 'langya', 'donghai', 'bohai', 'xiangyang', 'nanjun', 'jiujiang', 'taishan', 'wujun', 'runan', 'yingchuan', 'peiguo', 'qiguo', 'hejian', 'beihai', 'dongjun'];
/** 战功折成几处地方：一到四 */
export const postSize = (m: number) => (m >= 11 ? 4 : m >= 7 ? 3 : m >= 3 ? 2 : 1);
/** 某郡能给的地方：三处以上才给郡城（太守），否则只给县城（县令、县尉） */
export function postSites(st: GameState, jun: string, n: number): string[] {
  const ids = junOf(st, jun, ['han']);
  const seat = ids.filter((id) => county(st, id).kind === 'seat'), rest = ids.filter((id) => county(st, id).kind !== 'seat');
  if (n >= 3 || !rest.length) return [...seat, ...rest].slice(0, n);
  return [...rest, ...seat].slice(0, n);
}
/** 三处去处：史书上的那一处、离你近的一处、边郡或富郡一处 */
export function postsFor(st: GameState, f: FacId): { jun: string; ids: string[]; note: string }[] {
  const n = postSize(merit(st, f));
  const here = county(st, largest(st, f)?.loc ?? st.facs[f].capital);
  const out: { jun: string; ids: string[]; note: string }[] = [];
  const add = (jun: string | undefined, note: string) => {
    if (!jun || out.some((x) => x.jun === jun)) return;
    const ids = postSites(st, jun, n);
    if (ids.length) out.push({ jun, ids, note });
  };
  const byD = (l: string[]) => l.filter((j) => junOf(st, j, ['han']).length).sort((a, b) => dist(county(st, a), here) - dist(county(st, b), here));
  add(HIST[f], '朝廷原定的任所');
  add(byD(RICH)[0], '邻近的富庶之地');
  add(byD(FRONTIER)[0], '边郡，邻近胡马产地，亦易立军功');
  for (const j of byD(RICH).slice(1)) { if (out.length >= 3) break; add(j, '户口殷实'); }
  return out.slice(0, 3);
}

export const HISTORY184: EventDef[] = [
  // —— 中平元年秋：张角病死 ——
  {
    id: 'hj_zhangjiao',
    who: (st) => (alive(st, 'huangjin') ? 'huangjin' : null),
    when: (st) => at(st, 184, 2) && st.facs.huangjin.ruler === 'zhangjiao' && active(st, 'zhangjiao', 'huangjin'),
    make: () => ({
      title: '大贤良师病逝', portrait: '张角',
      body: '张角病死于广宗，数万信众跪诵《太平经》致哀。汉军围城未解，张梁、张宝请示：是否公布死讯，以及由何人统领余众。',
      options: [
        { id: 'ok', label: '发丧誓师：黄天当立，死战不降', effects: ['由张梁或张宝继位', '全军士气 +5', '汉军得知主将已死，一年内攻势 +10%'] },
        { id: 'hide', label: '秘不发丧，照常升帐', effects: ['由张梁或张宝继位', '军心暂稳；死讯日后泄露时，名望 −5'] },
        { id: 'san', label: '化整为零，散入乡里传道', effects: ['由张梁或张宝继位', '兵员 +8 营', '全军士气 −15'] },
      ],
    }),
    apply: (st, f, opt) => {
      const F = st.facs.huangjin;
      F.heir = active(st, 'zhangliang', 'huangjin') ? 'zhangliang' : active(st, 'zhangbao', 'huangjin') ? 'zhangbao' : undefined;
      kill(st, char(st, 'zhangjiao')!, '病逝');
      const mo = f !== st.player ? -10 : opt === 'ok' ? 5 : opt === 'san' ? -15 : 0;
      for (const a of armiesOf(st, 'huangjin')) a.morale = Math.max(10, Math.min(100, a.morale + mo));
      if (f === st.player) {
        if (opt === 'ok' && alive(st, 'han')) addMod(st, 'han', 'att+', '乘丧进讨', 4);
        if (opt === 'hide') F.prestige = Math.max(0, F.prestige - 5);
        if (opt === 'san') F.manpower += 8;
      } else say(st, '张角病死', '黄巾首领张角病死于广宗。皇甫嵩开棺戮尸，将首级送往洛阳。黄巾余众由张梁、张宝统领，声势大减。', '张角');
    },
  },
  // —— 中平元年秋：奉诏从征，往哪一路 ——
  {
    id: 'hj_congzheng',
    who: (st) => { const l = captains(st); return l.length ? l : null; },
    when: (st) => at(st, 184, 2) && alive(st, 'huangjin') && alive(st, 'han'),
    make: (st, f) => ({
      title: '两路告急', portrait: ruler(st, f)?.name,
      body: '入秋以来，朝廷两路征兵。河北方面，张角病死，张梁、张宝仍据广宗、下曲阳，皇甫嵩拟趁势合围；南阳方面，黄巾据守宛城，朱儁围攻两月未克，朝中已有非议。各地流民亦众，可就近收编。',
      options: [
        { id: 'north', label: '北上广宗，助皇甫嵩', effects: ['主力开赴广宗城外', '记功一次（计入日后论功）', '名望 +4，兵马略有折损'] },
        { id: 'south', label: '南下宛城，助朱儁', effects: ['主力开赴宛城城外', '记功一次（计入日后论功）', '名望 +4，兵马略有折损'] },
        { id: 'folk', label: '就地收拢流民，编练成军', effects: ['主力加兵 2 营', '大义 +4', '不记战功'] },
      ],
    }),
    apply: (st, f, opt) => {
      const F = st.facs[f], a = largest(st, f);
      if (opt === 'folk') { if (a) a.inf += 2; legit(st, f, 4); return; }
      if (f === st.player) sendTo(st, f, opt === 'north' ? 'guangzong' : 'nanyang');
      hurtPct(a, 0.05); F.prestige += 4; addMerit(st, f, 2);
      log(st, `${F.name}奉诏从征，${opt === 'north' ? '北上广宗' : '南下宛城'}`);
    },
    ai: (_st, f) => (f === 'sunce' ? 'south' : 'north'),
  },
  // —— 中平元年冬：广宗、下曲阳、宛城之战，黄巾主力覆灭 ——
  {
    id: 'hj_huangtian',
    who: (st) => (alive(st, 'huangjin') && st.player !== 'huangjin' ? 'huangjin' : null),
    when: (st) => at(st, 184, 3) && alive(st, 'han'),
    make: () => ({ title: '黄巾主力覆灭', body: '', options: [{ id: 'ok', label: '确认', effects: [] }] }),
    apply: (st) => {
      const lost = countiesOf(st, 'huangjin').map((c) => c.id);
      for (const [id, how] of [['zhangliang', '战死于广宗'], ['zhangbao', '战死于下曲阳'], ['zhaohong', '战死于宛城'], ['hanzhong', '降后被杀'], ['sunzhong', '战死于宛城'], ['bocai', '败死于阳翟'], ['pengtuo', '战死于西华'], ['buji', '被擒于仓亭'], ['zhangmancheng', '战死于宛城']] as const) {
        const c = char(st, id);
        if (c && c.status === 'active' && c.fac === 'huangjin') kill(st, c, how, true);
      }
      // 正围着城的汉臣就近受降；其余归朝廷
      const got: string[] = [];
      for (const id of lost) {
        const by = county(st, id).siege?.by;
        if (by && by !== 'han' && st.facs[by]?.alive && st.facs[by].overlord === 'han') { transfer(st, id, by); st.facs[by].caps += 1; if (by === st.player) got.push(county(st, id).name); } else transfer(st, id, 'han');
      }
      st.armies = st.armies.filter((a) => a.fac !== 'huangjin');
      if (st.facs.huangjin.alive) {
        st.facs.huangjin.alive = false;
        for (const ch of st.chars) if (ch.fac === 'huangjin' && ch.status === 'active') { ch.fac = 'none'; ch.status = 'free'; }
        for (const k of Object.keys(st.rels)) if (k.split('|').includes('huangjin')) { st.rels[k].war = false; st.rels[k].ally = false; }
      }
      log(st, '皇甫嵩破张梁于广宗、斩张宝于下曲阳，朱儁克宛城，黄巾主力覆灭');
      say(st, '黄巾主力覆灭', `十月，皇甫嵩乘夜出兵，于广宗大破张梁，斩首三万，投河而死者五万；十一月，于下曲阳斩张宝。朱儁亦攻克宛城。余党散入山谷，日后仍有复起。${got.length ? `本军所围的${got.join('、')}开城请降，归本军镇守。` : ''}`, '皇甫嵩', got.length ? [`得${got.join('、')}`] : [], got.length > 0);
    },
  },
  {
    id: 'hj_huangtian_p',
    who: (st) => (st.player === 'huangjin' && alive(st, 'huangjin') ? 'huangjin' : null),
    when: (st) => at(st, 184, 3) && alive(st, 'han'),
    make: (st) => ({
      title: '官军大至', portrait: '皇甫嵩',
      body: '朝廷调集大军来攻，皇甫嵩、朱儁、卢植诸将合兵，昼夜攻城，广宗、下曲阳首当其冲。营中对去留意见不一：死战、西入太行、遣使请降，各有主张者。',
      options: [
        { id: 'fight', label: '黄天当立，死战到底', effects: ['各军团士气 +10', '汉军一年内攻势 +10%'] },
        { id: 'hill', label: '弃平原，入太行，与张燕合兵', disabled: alive(st, 'zhangyan') ? undefined : '张燕势力已不存在', effects: ['与张燕同盟，得他两营兵', '利守不利攻：两年内进攻 −10%，军粮消耗 −20%', '名望 −5'] },
        { id: 'plead', label: '遣使请降，以求保全', effects: ['成为汉室附庸，与朝廷罢兵', '大义 +15，名望 −15', '张氏旧部不满：众将忠诚 −10'] },
      ],
    }),
    apply: (st, f, opt) => {
      const F = st.facs[f];
      if (opt === 'fight') {
        addMod(st, 'han', 'att+', '讨贼', 4);
        for (const a of armiesOf(st, f)) a.morale = Math.min(100, a.morale + 10);
      } else if (opt === 'hill') {
        const r = rel(st, f, 'zhangyan'); r.ally = true; r.war = false; r.opinion = Math.max(r.opinion, 60);
        const a = largest(st, f); if (a) a.inf += 2;
        addBuff(st, F, 'x_taihang', '太行据险', { att: -0.1, def: 0.15, abroad: -0.2 }, 8);
        F.prestige = Math.max(0, F.prestige - 5);
      } else {
        F.rebel = false; F.overlord = 'han'; F.vassalSince = st.turn;
        for (const o of ['han', ...vassalsOfHan(st).map((x) => x.id)]) if (o !== f) endWar(st, f, o);
        legit(st, f, 15); F.prestige = Math.max(0, F.prestige - 15);
        for (const c of st.chars) if (c.fac === f && c.status === 'active' && c.id !== F.ruler) c.loyalty = Math.max(0, c.loyalty - 10);
        log(st, '黄巾请降，朝廷赦之，各守所在');
      }
    },
  },
  // —— 中平元年冬：凉州之乱 ——
  {
    id: 'hj_liangzhou',
    who: world,
    when: (st) => at(st, 184, 3) && !alive(st, 'hansui'),
    make: () => ({ title: '凉州之乱', body: '', options: [{ id: 'ok', label: '确认', effects: [] }] }),
    apply: (st) => {
      const ok = raise(st, spec('hansui', { name: '凉州叛军', ruler: 'beigongboyu', rebel: true, capital: 'jincheng' }), {
        sites: [...hanSites(st, ['jincheng']), 'huangzhong'], from: ['han', 'none'], officers: ['bianzhang', 'hansui'],
        armies: [['hansui', 'beigongboyu', 'jincheng', 2, 3, 0], ['hansui', 'bianzhang', 'jincheng', 2, 1, 0], ['hansui', 'hansui', 'huangzhong', 1, 2, 0]],
        wars: ['han', ...vassalsOfHan(st).map((F) => F.id)],
      });
      if (ok) say(st, '凉州之乱', '湟中归附的胡人北宫伯玉与先零羌起兵，劫持凉州名士边章、韩遂为首领，杀护羌校尉与金城太守，攻掠三辅。朝廷再添一路叛军。', '韩遂', [], st.player === 'dong');
    },
  },
  // —— 中平二年春：论功行赏。整个剧本只封这一次 ——
  {
    id: 'hj_lungong',
    who: (st) => { const l = captains(st); return l.length ? l : null; },
    when: (st) => at(st, 185, 0) && alive(st, 'han'),
    make: (st, f) => {
      const F = st.facs[f], m = merit(st, f), ps = postsFor(st, f), n = postSize(m);
      return {
        title: '论功行赏', portrait: '皇甫嵩', data: Object.fromEntries(ps.map((p, i) => ['p' + i, p.ids.join(',')])),
        body: `黄巾主力已破，朝廷论功行赏：皇甫嵩为左车骑将军，朱儁为右车骑将军。本军胜仗${F.wins}场，攻取${F.caps}处，${m >= 11 ? '功在诸将之上' : m >= 7 ? '功次甚高' : m >= 3 ? '略有斩获' : '仅录微劳'}，可授${['', '一处', '两处', '三处', '四处'][n]}地方，任所可自行择定。此为朝廷最后一次大规模授官，日后扩地须凭自力。`,
        options: [
          ...ps.map((p, i) => ({ id: 'p' + i, label: `领命出任${postName(st, p.ids)}`, effects: [`得${p.ids.map((id) => county(st, id).name).join('、')}`, p.note] })),
          { id: 'no', label: '辞官不受，愿以白身报国', effects: ['名望 +20，大义 +8', '四方豪杰来投：主力加兵 3 营，钱 +100', '仍无寸土'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const F = st.facs[f], m = merit(st, f);
      F.prestige += Math.min(15, 3 + m); legit(st, f, 3); F.coin += 30 + m * 8;
      const ids = String(ev.data?.[opt] ?? '').split(',').filter((id) => id && county(st, id).owner === 'han');
      if (ids.length) {
        grant(st, f, ids);
        st.flags[`post_${f}`] = ids.join(',');
        for (const id of ids) county(st, id).order = Math.max(county(st, id).order, 55);
        log(st, `朝廷论功，${ruler(st, f)?.name ?? F.name}出任${postName(st, ids)}`);
      } else {
        F.prestige += 20; legit(st, f, 5); F.coin += 100;
        const a = largest(st, f); if (a) a.inf += 3;
        log(st, `${ruler(st, f)?.name ?? F.name}辞官不受`);
      }
    },
  },
  // —— 中平二年：鞭督邮（演义改为张飞所为，正史是刘备亲手） ——
  {
    id: 'hj_duyou',
    who: (st) => (alive(st, 'liubei') ? 'liubei' : null),
    when: (st) => between(st, T(185, 1), T(186, 3)) && st.facs.liubei.ruler === 'liubei' && st.facs.liubei.overlord === 'han' && String(st.flags.post_liubei ?? '').split(',').some((id) => id && county(st, id).owner === 'liubei'),
    make: (st) => ({
      title: '鞭督邮', portrait: '张飞',
      body: '朝廷下诏，凡因军功授官的地方长吏一律裁汰。督邮抵达本县，称病不见，意在索贿。' + (active(st, 'zhangfei', 'liubei') ? '张飞大怒，将督邮缚于县前马桩，折柳条鞭打。' : '') + '（据《三国志》，鞭杖督邮者为刘备本人；《三国演义》改作张飞。）',
      options: [
        { id: 'whip', label: '解印绶系督邮之颈，弃官而去', effects: ['论功所得地方归还朝廷', '名望 +15，大义 +5', '义勇随行：主力加兵 2 营；张飞忠诚 +10'] },
        { id: 'bear', label: '隐忍不发，以财货打点', effects: ['保住任所', '钱 −40，大义 −5', '张飞忠诚 −5'] },
        { id: 'argue', label: '上书自陈军功，请求查验', effects: ['五成可能：保住任所，名望 +8', '五成可能：陈请被驳，任所照旧收回'] },
      ],
    }),
    apply: (st, f, opt) => {
      const F = st.facs[f];
      const zf = char(st, 'zhangfei');
      const post = String(st.flags[`post_${f}`] ?? '').split(',').filter((id) => id && county(st, id).owner === f);
      const back = () => { for (const id of post) transfer(st, id, alive(st, 'han') ? 'han' : 'none'); st.flags[`post_${f}`] = ''; };
      if (opt === 'whip') {
        back();
        F.prestige += 15; legit(st, f, 5);
        const a = largest(st, f); if (a) a.inf += 2;
        if (zf?.fac === f) zf.loyalty = Math.min(100, zf.loyalty + 10);
        log(st, '刘备鞭督邮，弃官亡命');
      } else if (opt === 'bear') {
        F.coin -= 40; legit(st, f, -5);
        if (zf?.fac === f) zf.loyalty = Math.max(0, zf.loyalty - 5);
      } else if (rand(st) < 0.5) { F.prestige += 8; log(st, '刘备自陈军功，朝廷准其留任'); }
      else { back(); F.prestige += 3; log(st, '刘备自陈军功，不准，去官'); }
    },
    ai: () => 'whip',
  },
  // —— 中平二年：张燕降汉 ——
  {
    id: 'hj_zhangyan',
    who: (st) => (alive(st, 'zhangyan') && st.player !== 'zhangyan' ? 'zhangyan' : null),
    when: (st) => at(st, 185, 1) && alive(st, 'han') && rel(st, 'zhangyan', 'han').war,
    make: () => ({ title: '张燕降汉', body: '', options: [{ id: 'ok', label: '归附', effects: [] }] }),
    apply: (st) => {
      const F = st.facs.zhangyan;
      F.rebel = false; F.overlord = 'han'; F.vassalSince = st.turn;
      for (const o of ['han', ...vassalsOfHan(st).map((x) => x.id)]) if (o !== 'zhangyan') endWar(st, 'zhangyan', o);
      for (const k of Object.keys(st.rels)) if (k.split('|').includes('zhangyan')) st.rels[k].ally = false;
      rel(st, 'zhangyan', 'han').opinion = 20;
      log(st, '张燕遣使乞降，拜平难中郎将，领河北诸山谷事');
      say(st, '张燕降汉', '黑山张燕号称部众百万，朝廷无力征讨。张燕遣使请降，受拜平难中郎将，并获准向朝廷举荐人才。', '张燕');
    },
  },
  // —— 中平二年秋：征凉州 ——
  {
    id: 'hj_zhengliang',
    who: (st) => mine(st),
    when: (st) => at(st, 185, 2) && alive(st, 'han') && alive(st, 'hansui'),
    make: (st, f) => ({
      title: '西征凉州', portrait: '张温',
      body: '边章、韩遂率数万骑进犯三辅，逼近园陵。朝廷拜张温为车骑将军，发诸郡兵十余万西征，本军亦在征调之列。陇西路远，羌胡骑兵行动迅速，朝中对此战极为关注。',
      options: [
        { id: 'go', label: '领兵从征，与诸将同进美阳', effects: ['名望 +10', '得马 6，兵力折损一成', ...(alive(st, 'dong') && f !== 'dong' ? ['与董卓同军共事：好感 +10'] : [])] },
        { id: 'plan', label: '献策：断其粮道，避免决战', effects: ['有善谋之士者名望 +12，否则 +3', '兵马无损'] },
        { id: 'stay', label: '称本地未安，不赴征调', effects: ['大义 −4', '所据诸城民心 +6'] },
      ],
    }),
    apply: (st, f, opt) => {
      const F = st.facs[f];
      if (opt === 'go') { F.prestige += 10; F.horse += 6; hurtPct(largest(st, f), 0.1); if (alive(st, 'dong') && f !== 'dong') rel(st, f, 'dong').opinion += 10; log(st, `${F.name}从张温西征凉州`); }
      else if (opt === 'plan') { const w = Math.max(...st.chars.filter((c) => c.fac === f && c.status === 'active').map((c) => c.wit)); F.prestige += w >= 15 ? 12 : 3; }
      else { legit(st, f, -4); for (const c of countiesOf(st, f)) c.order = Math.min(100, c.order + 6); }
    },
  },
  // —— 中平四年：士燮为交趾太守 ——
  {
    id: 'hj_shixie',
    who: world,
    when: (st) => at(st, 187, 0) && alive(st, 'han') && !alive(st, 'shixie'),
    make: () => ({ title: '士燮守交趾', body: '', options: [{ id: 'ok', label: '确认', effects: [] }] }),
    apply: (st) => { raiseFrom(st, S190(), 'shixie', { overlord: 'han', sites: hanSites(st, ['jiaozhi']) }); },
  },
  // —— 中平四年：韩遂杀边章、北宫伯玉；马腾、王国起兵 ——
  {
    id: 'hj_liangzhou2',
    who: world,
    when: (st) => at(st, 187, 1),
    make: () => ({ title: '凉州再乱', body: '', options: [{ id: 'ok', label: '确认', effects: [] }] }),
    apply: (st) => {
      const H = st.facs.hansui;
      if (H?.alive && active(st, 'hansui', 'hansui') && H.ruler !== 'hansui') {
        for (const id of ['bianzhang', 'beigongboyu']) { const c = char(st, id); if (c && c.status === 'active' && c.fac === 'hansui') { if (H.ruler === id) H.heir = 'hansui'; kill(st, c, '为韩遂所杀', true); } }
        H.ruler = 'hansui'; H.fixed = undefined; refreshName(st, H); char(st, 'hansui')!.loyalty = 100;
      }
      const ok = alive(st, 'han') && raise(st, spec('mateng', { rebel: true }), {
        sites: hanSites(st, ['hanyang']), officers: ['wangguo', 'pangde'],
        armies: [['mateng', 'mateng', 'hanyang', 2, 3, 0], ['mateng', 'wangguo', 'hanyang', 2, 1, 0]],
        wars: ['han', ...vassalsOfHan(st).map((F) => F.id)], allies: alive(st, 'hansui') ? ['hansui'] : [],
      });
      say(st, '凉州再乱', `韩遂杀边章、北宫伯玉，兼并其众。${ok ? '凉州刺史耿鄙率兵讨伐，兵败身死；其军司马马腾亦反，与韩遂共推汉阳人王国为首，劫掠三辅。' : ''}`, '马腾', [], st.player === 'dong');
    },
  },
  // —— 中平四年：张纯、张举引乌桓反 ——
  {
    id: 'hj_zhangchun',
    who: (st) => (alive(st, 'wuhuan') && st.player !== 'wuhuan' ? 'wuhuan' : null),
    when: (st) => at(st, 187, 2) && alive(st, 'han'),
    make: () => ({ title: '张纯之乱', body: '', options: [{ id: 'ok', label: '确认', effects: [] }] }),
    apply: (st) => {
      const W = st.facs.wuhuan;
      W.overlord = undefined;
      makeWar(st, 'wuhuan', 'han');
      for (const F of vassalsOfHan(st)) makeWar(st, 'wuhuan', F.id);
      log(st, '张纯、张举引乌桓丘力居反，张举自称天子');
      say(st, '张纯之乱', '前中山相张纯与前泰山太守张举联合乌桓首领丘力居起兵，劫掠青、徐、幽、冀四州，张举自称天子。朝廷命骑都尉公孙瓒领兵征讨。', '丘力居');
    },
  },
  // —— 中平五年：石门之战（公孙瓒） ——
  {
    id: 'hj_shimen',
    who: (st) => (alive(st, 'gongsunzan') && alive(st, 'wuhuan') ? 'gongsunzan' : null),
    when: (st) => at(st, 188, 0) && rel(st, 'gongsunzan', 'wuhuan').war && st.facs.gongsunzan.ruler === 'gongsunzan',
    make: () => ({
      title: '石门之战', portrait: '公孙瓒',
      body: '公孙瓒于属国石门大破张纯，夺回被掠百姓，敌军弃妻子越塞北走。白马义从请求继续追击。塞外大雪将至，粮车尚在三百里外。',
      options: [
        { id: 'chase', label: '出塞穷追', effects: ['乌桓各军折损三成，名望 +12', '六成可能：反被围于管子城，主力折损三成'] },
        { id: 'stop', label: '收兵，安置百姓', effects: ['名望 +6', '兵员 +4 营，所据诸城民心 +5'] },
        { id: 'talk', label: '放还俘虏，与丘力居通好', effects: ['与乌桓罢兵，好感 +35', '得马 8', '朝中有所非议：大义 −4'] },
      ],
    }),
    apply: (st, f, opt) => {
      const F = st.facs[f];
      if (opt === 'chase') {
        for (const a of armiesOf(st, 'wuhuan')) hurtPct(a, 0.3);
        F.prestige += 12;
        if (rand(st) < 0.6) { hurtPct(largest(st, f), 0.3); log(st, '公孙瓒深入塞外，被围于管子城，粮尽而还'); } else log(st, '公孙瓒追破乌桓于塞外');
      } else if (opt === 'stop') { F.prestige += 6; F.manpower += 4; for (const c of countiesOf(st, f)) c.order = Math.min(100, c.order + 5); }
      else { endWar(st, f, 'wuhuan'); const r = rel(st, f, 'wuhuan'); r.truce = 8; r.opinion = Math.min(100, r.opinion + 60); F.horse += 8; legit(st, f, -4); }
    },
    ai: () => 'chase',
  },
  // —— 中平四年冬：长沙区星作乱。谁平定，谁便是长沙太守 ——
  {
    id: 'hj_changsha',
    who: (st) => {
      const m = mine(st);
      if (m && m !== 'dong' && countiesOf(st, m).length <= 4) return m;
      return alive(st, 'sunce') && st.facs.sunce.overlord === 'han' && st.player !== 'sunce' ? 'sunce' : m === 'sunce' ? m : null;
    },
    when: (st) => at(st, 187, 3) && hanSites(st, ['changsha']).length > 0,
    make: (st, f) => ({
      title: '长沙告急', portrait: ruler(st, f)?.name,
      body: '长沙人区星自称将军，聚众万余攻陷城邑，周朝、郭石于零陵、桂阳响应。荆南路远兵少，朝中无人请行。诏书许诺：平定长沙者，授长沙太守。',
      options: [
        { id: 'go', label: '请命南下，亲自讨贼', effects: ['主力开赴长沙城外；长沙诸城已脱离朝廷，须自行攻取', '宣称长沙，两年内进攻 +10%、围城 +25%', '名望 +5'] },
        { id: 'praise', label: f === 'sunce' ? '举荐别人' : '举荐孙坚', effects: ['名望 +4，大义 +2', ...(f !== 'sunce' && alive(st, 'sunce') ? ['孙坚领兵南下，好感 +25'] : [])] },
        { id: 'mercy', label: '上书请免荆南赋税，以安民心', effects: ['大义 +6', '钱 −30（打点中官）'] },
      ],
    }),
    apply: (st, f, opt) => {
      const F = st.facs[f];
      const south = (x: FacId) => {
        for (const id of hanSites(st, ['changsha'])) transfer(st, id, 'none');
        const a = largest(st, x);
        const to = neighbors('changsha').find((n) => ['han', x].includes(county(st, n).owner)) ?? neighbors('yiyang').find((n) => ['han', x].includes(county(st, n).owner));
        if (a && to) { a.loc = to; a.order = { k: 'hold' }; a.dest = undefined; }
        claim(st, x, ['changsha']);
        addBuff(st, st.facs[x], 'x_changsha', '奉诏讨区星', { att: 0.1, siege: 0.25 }, 8);
        st.facs[x].prestige += 5;
        log(st, `长沙区星作乱，${st.facs[x].name}奉诏南下讨贼`);
      };
      if (opt === 'go') { south(f); return; }
      if (opt === 'praise') { F.prestige += 4; legit(st, f, 2); if (f !== 'sunce') rel(st, f, 'sunce').opinion += 25; }
      else { legit(st, f, 6); F.coin -= 30; }
      if (f !== 'sunce' && alive(st, 'sunce') && st.facs.sunce.overlord === 'han') south('sunce');
    },
    ai: () => 'go',
  },
  {
    id: 'hj_taoqian',
    who: world,
    when: (st) => at(st, 187, 3) && alive(st, 'han') && !alive(st, 'taoqian'),
    make: () => ({ title: '陶谦刺徐州', body: '', options: [{ id: 'ok', label: '确认', effects: [] }] }),
    apply: (st) => {
      if (raiseFrom(st, S190(), 'taoqian', { overlord: 'han' })) say(st, '陶谦刺徐州', '徐州黄巾复起，朝廷以陶谦为徐州刺史。陶谦到任后击破黄巾，任用臧霸、孙观为将，徐州暂告安定。', '陶谦');
    },
  },
  // —— 中平五年：白波、废史立牧、羌渠被杀、青州黄巾、宋建 ——
  {
    id: 'hj_baibo',
    who: world,
    when: (st) => at(st, 188, 0) && !alive(st, 'baibo'),
    make: () => ({ title: '白波起事', body: '', options: [{ id: 'ok', label: '确认', effects: [] }] }),
    apply: (st) => {
      const from = ['han', 'none', ...(st.player === 'dong' ? [] : ['dong'])];
      const ok = raiseFrom(st, S190(), 'baibo', { from, wars: ['han', ...vassalsOfHan(st).map((F) => F.id)] });
      if (ok) say(st, '白波贼起', '黄巾余党郭太等人在西河白波谷起事，号称白波军，部众十余万，劫掠太原、河东。', '郭太', [], st.player === 'dong');
    },
  },
  {
    id: 'hj_mu',
    who: world,
    when: (st) => at(st, 188, 1) && alive(st, 'han'),
    make: () => ({ title: '废史立牧', body: '', options: [{ id: 'ok', label: '确认', effects: [] }] }),
    apply: (st) => {
      const got: string[] = [];
      if (!alive(st, 'liuzhang') && raiseFrom(st, S190(), 'liuzhang', { overlord: 'han' })) got.push('刘焉为益州牧');
      if (!alive(st, 'liuyu') && raiseFrom(st, S190(), 'liuyu', { overlord: 'han' })) got.push('刘虞为幽州牧');
      if (got.length) say(st, '废史立牧', `太常刘焉认为，四方叛乱频起，原因在于刺史权轻，建议改设州牧，由有声望的重臣出任。朝廷采纳其议：${got.join('，')}。州牧总揽一州军政，群雄割据之势由此开端。`, '刘焉');
    },
  },
  {
    id: 'hj_qiumu',
    who: (st) => mine(st),
    when: (st, f) => at(st, 188, 1) && alive(st, 'han') && st.facs[f].prestige >= 30,
    make: (st, f) => {
      const c = countiesOf(st, f)[0] ?? county(st, largest(st, f)?.loc ?? st.facs[f].capital);
      return {
        title: '废史立牧', portrait: '刘焉', data: { z: c.zhou },
        body: `太常刘焉上书，认为四方叛乱频起在于刺史权轻，应改设州牧。朝廷采纳，刘焉、刘虞各领一州，${c.zhou}人选未定。州牧之任可凭财力与名望争取，但仅为名分，州中诸城是否归附仍取决于实力。`,
        options: [
          { id: 'bid', label: `使钱求领${c.zhou}`, effects: ['钱 −150，大义 −3', `宣称${c.zhou}最富的三个郡`, `三年内在${c.zhou}招抚更易成`] },
          { id: 'praise', label: '力陈州牧权重难制，请罢此议', effects: ['大义 +8，名望 +5', '朝廷未予采纳，但士林称许'] },
          { id: 'none', label: '不争名位，专务经营', effects: ['所据诸城民心 +5', '钱 +40'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const F = st.facs[f];
      if (opt === 'bid') {
        const z = String(ev.data!.z);
        F.coin -= 150; legit(st, f, -3);
        claim(st, f, st.counties.filter((c) => c.zhou === z && c.kind === 'seat' && c.owner !== f).sort((a, b) => b.pop - a.pop).slice(0, 3).map((c) => c.id));
        anfu(st, f, z, 12);
        log(st, `${F.name}求领${z}`);
      } else if (opt === 'praise') { legit(st, f, 8); F.prestige += 5; }
      else { F.coin += 40; for (const c of countiesOf(st, f)) c.order = Math.min(100, c.order + 5); }
    },
  },
  {
    id: 'hj_qiangqu',
    who: (st) => (alive(st, 'xiongnu') && st.player !== 'xiongnu' ? 'xiongnu' : null),
    when: (st) => at(st, 188, 1) && active(st, 'qiangqu', 'xiongnu') && active(st, 'yufuluo', 'xiongnu'),
    make: () => ({ title: '羌渠被杀', body: '', options: [{ id: 'ok', label: '确认', effects: [] }] }),
    apply: (st) => {
      const X = st.facs.xiongnu;
      X.heir = 'yufuluo';
      kill(st, char(st, 'qiangqu')!, '为国人所杀');
      X.overlord = undefined;
      say(st, '羌渠被杀', '朝廷屡次征发南匈奴兵助战，匈奴部众忧虑征发无已，杀单于羌渠。其子於夫罗滞留汉地，自立为单于，与白波各部共同劫掠。', '於夫罗');
    },
  },
  // —— 中平五年秋：西园八校尉 ——
  {
    id: 'hj_xiyuan',
    who: (st) => mine(st),
    when: (st, f) => at(st, 188, 2) && alive(st, 'han') && st.facs[f].prestige >= 20,
    make: (st, f) => ({
      title: '西园八校尉', portrait: ruler(st, f)?.name,
      body: `灵帝设西园八校尉，以宦官蹇硕为上军校尉，统领诸将。袁绍为中军校尉，${f === 'cao' ? '曹操为典军校尉' : '尚有一席空缺，朝中有人举荐本方'}，同列者另有鲍鸿、淳于琼等。入列者可接近天子，但亦将被视为依附宦官。`,
      options: [
        { id: 'take', label: '受命入列，结交诸校尉', effects: ['名望 +8', '日后与袁绍、鲍信好感 +15'] },
        { id: 'buy', label: '交结蹇硕，多领一部禁军', effects: ['钱 −80，大义 −5', '主力加兵 2 营、骑 1 营'] },
        { id: 'home', label: '辞以边事，归镇练兵', effects: ['大义 +2', '全军士气 +15'] },
      ],
    }),
    apply: (st, f, opt) => {
      const F = st.facs[f], a = largest(st, f);
      if (opt === 'take') { F.prestige += 8; for (const o of ['yuan', 'baoxin']) rel(st, f, o).opinion += 45; }
      else if (opt === 'buy') { F.coin -= 80; legit(st, f, -5); if (a) { a.inf += 2; a.cav += 1; } }
      else { legit(st, f, 2); for (const x of armiesOf(st, f)) x.morale = Math.min(100, x.morale + 15); }
    },
  },
  {
    id: 'hj_qingzhou',
    who: world,
    when: (st) => at(st, 188, 2),
    make: () => ({ title: '青州黄巾', body: '', options: [{ id: 'ok', label: '确认', effects: [] }] }),
    apply: (st) => {
      const sites = [...hanSites(st, ['lean']), ...['yangan'].filter((id) => ['han', 'none'].includes(county(st, id).owner))];
      if (alive(st, 'huangjin')) {
        if (st.player !== 'huangjin') for (const id of sites) transfer(st, id, 'huangjin');
        else { claim(st, 'huangjin', ['lean', 'jinan']); anfu(st, 'huangjin', '青州', 12); st.facs.huangjin.manpower += 6; }
      } else {
        raiseFrom(st, S190(), 'huangjin', { sites, wars: ['han', ...vassalsOfHan(st).map((F) => F.id)] });
      }
      if (sites.length) say(st, '黄巾复起', '青州、徐州黄巾余众再度起事，攻破郡县，部众数十万。', '管亥', st.player === 'huangjin' && alive(st, 'huangjin') ? ['宣称乐安、济南', '三年内在青州招抚更易成', '兵员 +6 营'] : [], st.player === 'huangjin');
    },
  },
  {
    id: 'hj_songjian',
    who: world,
    when: (st) => at(st, 188, 3) && !alive(st, 'songjian'),
    make: () => ({ title: '河首平汉王', body: '', options: [{ id: 'ok', label: '确认', effects: [] }] }),
    apply: (st) => {
      const from = ['han', 'none', ...(st.player === 'hansui' ? [] : ['hansui'])];
      if (raiseFrom(st, S190(), 'songjian', { from, wars: alive(st, 'han') ? ['han'] : [] })) log(st, '宋建在枹罕自号河首平汉王，改元，置百官');
    },
  },
  // —— 中平六年：刘虞招抚乌桓，张纯被杀 ——
  {
    id: 'hj_zhangchun_end',
    who: (st) => (alive(st, 'wuhuan') && st.player !== 'wuhuan' ? 'wuhuan' : null),
    when: (st) => at(st, 189, 0) && alive(st, 'han') && rel(st, 'wuhuan', 'han').war,
    make: () => ({ title: '张纯授首', body: '', options: [{ id: 'ok', label: '确认', effects: [] }] }),
    apply: (st) => {
      for (const o of ['han', ...vassalsOfHan(st).map((F) => F.id)]) if (o !== st.player && o !== 'wuhuan') { endWar(st, 'wuhuan', o); rel(st, 'wuhuan', o).truce = 8; }
      st.facs.wuhuan.overlord = 'han';
      log(st, '刘虞遣使招谕乌桓，丘力居归降；张纯为门客王政所杀，传首刘虞');
    },
  },
  // —— 中平六年夏：灵帝崩 ——
  {
    id: 'hj_lingdi',
    who: world,
    when: (st) => at(st, 189, 1) && alive(st, 'han') && st.facs.han.ruler === 'lingdi',
    make: () => ({ title: '灵帝崩', body: '', options: [{ id: 'ok', label: '确认', effects: [] }] }),
    apply: (st) => {
      const H = st.facs.han;
      if (active(st, 'shaodi', 'han')) H.heir = 'shaodi';
      kill(st, char(st, 'lingdi')!, '崩于南宫', true);
      H.legit = Math.max(0, H.legit - 15);
      say(st, '灵帝崩', '中平六年四月，灵帝崩于南宫嘉德殿。皇子刘辩即位，何太后临朝，大将军何进与太傅袁隗辅政。何进与袁绍谋诛宦官，太后不许；何进召并州牧董卓、东郡太守桥瑁等引兵向京城，以胁太后。', '何进');
    },
  },
  {
    id: 'hj_hejin',
    who: (st) => mine(st),
    when: (st) => at(st, 189, 1) && alive(st, 'han') && active(st, 'hejin'),
    make: (st, f) => ({
      title: '大将军密信', portrait: '何进',
      body: `灵帝驾崩，少帝年幼。大将军何进欲诛宦官，何太后不许，遂密召各地将领率兵入京，以向太后施压。密信已送达本镇，使者等候答复。${f === 'dong' ? '董卓上书称：“今臣辄鸣钟鼓如洛阳，请收让等，以清奸秽。”' : '陈琳、曹操均持异议，认为诛除宦官仅需一名狱吏，不必召外将。'}`,
      options: [
        { id: 'go', label: '即日点兵，开赴洛阳', effects: ['主力进至洛阳附近', '入秋若洛阳有变，可就近介入'] },
        ...(f === 'dong' ? [] : [{ id: 'advise', label: '回信力劝：仅诛首恶，勿召外兵', effects: ['大义 +4', '谋略越高，劝阻成功的可能越大；若成功，董卓不入京'] }]),
        { id: 'watch', label: '按兵不动，整顿本地', effects: ['粮 +60，全军士气 +8', ...(f === 'dong' ? ['不介入洛阳之变'] : [])] },
      ],
    }),
    apply: (st, f, opt) => {
      const F = st.facs[f];
      st.flags.hejin = opt;
      if (opt === 'go') sendTo(st, f, 'henan');
      else if (opt === 'advise') {
        legit(st, f, 4);
        const w = Math.max(...st.chars.filter((c) => c.fac === f && c.status === 'active').map((c) => c.wit));
        if (rand(st) < 0.2 + Math.max(0, w - 10) * 0.045) { st.flags.dongStay = true; F.prestige += 8; log(st, `何进听从${ruler(st, f)?.name ?? F.name}之言，未召外兵`); }
        else log(st, `${ruler(st, f)?.name ?? F.name}上书劝何进勿召外兵，未获采纳`);
      } else { F.grain += 60; for (const a of armiesOf(st, f)) a.morale = Math.min(100, a.morale + 8); }
    },
  },
  // —— 中平六年秋：洛阳之变（玩家领兵在场） ——
  {
    id: 'hj_luoyang',
    who: (st) => { const m = mine(st); return m && m !== 'dong' && st.flags.hejin === 'go' ? m : null; },
    when: (st, f) => at(st, 189, 2) && alive(st, 'han') && !!largest(st, f) && neighbors('henan').concat('henan').some((n) => armiesOf(st, f).some((a) => a.loc === n || neighbors(n).includes(a.loc))),
    make: (st, f) => {
      const n = armiesOf(st, f).reduce((s, a) => s + size(a), 0);
      const p = Math.round(Math.max(0.15, Math.min(0.75, 0.25 + n * 0.03 + (ruler(st, f)?.lead ?? 10) * 0.012)) * 10);
      return {
        title: '洛阳火起', portrait: ruler(st, f)?.name, data: { p },
        body: `何进独自入宫，为宦官所杀。袁绍、袁术纵火攻南宫，诛杀宦官两千余人；张让挟少帝与陈留王出北门，奔往黄河。本军驻于城外。${alive(st, 'dong') && !st.flags.dongStay ? '董卓的凉州兵亦自西面赶往北邙。' : ''}`,
        options: [
          { id: 'save', label: '星夜赶赴北邙，迎回天子', effects: [`${cheng(p / 10)}把握抢先抵达：奉天子入洛阳，得洛阳一城`, '若成功，与董卓结怨；若失败，折兵两成'] },
          { id: 'guard', label: '入城弹压，收编北军散卒', effects: ['主力加兵 3 营、骑 1 营', '名望 +6'] },
          { id: 'treasure', label: '封存府库，保全图籍，率军退出', effects: ['钱 +200，学 +60', '大义 −3'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const F = st.facs[f], a = largest(st, f);
      if (opt === 'save') {
        if (rand(st) < Number(ev.data!.p) / 10) {
          for (const [id, how] of [['hejin', '为宦官所杀'], ['zhangrang', '投河而死'], ['zhaozhong', '为袁绍所杀']] as const) { const c = char(st, id); if (c && c.status !== 'dead' && c.fac !== f) kill(st, c, how, true); }
          if (county(st, 'henan').owner === 'han') { transfer(st, 'henan', f); if (countiesOf(st, f).length === 1) F.capital = 'henan'; }
          if (a) a.loc = 'henan';
          st.flags.emperor = f; st.flags.emperorAt = 'henan'; st.flags.dongStay = true;
          F.overlord = undefined; F.prestige += 20; legit(st, f, 10);
          if (alive(st, 'dong')) { rel(st, f, 'dong').opinion = -60; }
          log(st, `${ruler(st, f)?.name ?? F.name}迎天子于北邙，奉还洛阳`);
        } else { hurtPct(a, 0.2); F.prestige += 4; log(st, `${F.name}赶至北邙，天子已被董卓迎走`); }
      } else if (opt === 'guard') { if (a) { a.inf += 3; a.cav += 1; } F.prestige += 6; }
      else { F.coin += 200; F.sci += 60; legit(st, f, -3); }
    },
  },
  // —— 中平六年秋：何进被杀，董卓进京 ——
  {
    id: 'hj_dongzhuo',
    who: (st) => (alive(st, 'dong') && alive(st, 'han') ? 'dong' : null),
    when: (st) => at(st, 189, 2) && !st.flags.dongStay && st.flags.emperor === 'han' && (st.player !== 'dong' || st.flags.hejin === 'go'),
    make: () => ({
      title: '董卓进京', portrait: '董卓',
      body: '何进入宫，为宦官张让等所杀。袁绍、袁术领兵入宫，诛宦官两千余人；张让劫少帝出逃，投河而死。董卓于北邙迎回天子，进入洛阳，兼并何进兄弟部众，又诱使吕布杀执金吾丁原，收编其军，京城兵权尽归董卓。',
      options: [
        { id: 'feili', label: '废少帝，立陈留王，自任相国', effects: ['得洛阳一带与天子', '吕布、张辽、高顺来投', '名望 +15，大义 −15；关东州郡必将起兵'] },
        { id: 'fuzheng', label: '奉少帝辅政，徐图后计', effects: ['得洛阳一带与天子', '吕布、张辽、高顺来投', '名望 +5，大义 +5'] },
        { id: 'hedong', label: '奉天子还镇河东，避开险地', effects: ['天子移驾河东，洛阳交由公卿留守', '吕布、张辽、高顺来投', '名望 +8，兵马加骑 2 营'] },
      ],
    }),
    apply: (st, f, opt) => {
      const D = st.facs.dong;
      for (const [id, how] of [['hejin', '为宦官所杀'], ['zhangrang', '投河而死'], ['zhaozhong', '为袁绍所杀'], ['dingyuan', '为吕布所杀']] as const) {
        const c = char(st, id);
        if (c && c.status !== 'dead' && c.fac !== st.player) kill(st, c, how, true);
      }
      for (const id of ['lvbu', 'zhangliao', 'gaoshun']) enlist(st, id, 'dong', true);
      D.overlord = undefined;
      st.flags.emperor = 'dong';
      if (opt === 'hedong' && county(st, 'hedong').owner === 'dong') {
        st.flags.emperorAt = 'hedong'; D.prestige += 8;
        const a = largest(st, 'dong'); if (a) a.cav += 2;
        log(st, '董卓奉天子还镇河东');
      } else {
        grant(st, 'dong', hanSites(st, ['henan']));
        D.capital = 'henan'; st.flags.emperorAt = 'henan';
        const a = largest(st, 'dong'); if (a && f === st.player) { a.loc = 'henan'; a.order = { k: 'hold' }; a.dest = undefined; }
        if (opt === 'feili') { D.prestige += 15; legit(st, 'dong', -15); log(st, '董卓废少帝为弘农王，立陈留王刘协，是为献帝'); }
        else { D.prestige += 5; legit(st, 'dong', 5); }
      }
      for (const o of Object.keys(st.facs)) if (o !== 'dong' && st.facs[o].alive && !st.facs[o].rebel) rel(st, 'dong', o).opinion -= opt === 'feili' ? 20 : 10;
      if (f !== st.player) say(st, '董卓进京', '何进为宦官所杀，袁绍尽诛宦官。董卓引凉州兵入洛阳，诱吕布杀丁原而并其众，废少帝，立陈留王，自任相国，剑履上殿，入朝不趋。袁绍、曹操先后出逃。', '董卓', [], true);
    },
    ai: () => 'feili',
  },
  // 董卓没有进京：宦官与外戚同归于尽，朝廷苟延
  {
    id: 'hj_luanzheng',
    who: world,
    when: (st) => at(st, 189, 2) && st.flags.emperor === 'han' && alive(st, 'han') && !st.fired.includes('hj_dongzhuo'),
    make: () => ({ title: '宫中之变', body: '', options: [{ id: 'ok', label: '确认', effects: [] }] }),
    apply: (st) => {
      if (!st.flags.dongStay) for (const [id, how] of [['hejin', '为宦官所杀'], ['zhangrang', '投河而死'], ['zhaozhong', '为袁绍所杀']] as const) {
        const c = char(st, id);
        if (c && c.status !== 'dead' && c.fac !== st.player) kill(st, c, how, true);
      }
      st.facs.han.legit = Math.max(0, st.facs.han.legit - 20);
      if (st.flags.dongStay) say(st, '何进诛宦官', '何进未召外兵，仅令狱吏收捕张让、赵忠等首恶。宦官伏诛，外戚专权，但京师缺乏强兵，州郡渐不听命于朝廷。', '何进', [], true);
      else say(st, '宫中之变', '何进为宦官所杀，袁绍尽诛宦官。京师无强兵可依，朝廷威令不出洛阳，州牧郡守各自拥兵。', '袁绍', [], true);
    },
  },
  // —— 中平六年冬：三辅还在皇甫嵩手里（玩家当董卓） ——
  {
    id: 'hj_sanfu',
    who: (st) => (st.player === 'dong' && st.flags.emperor === 'dong' ? 'dong' : null),
    when: (st) => at(st, 189, 3) && hanSites(st, ['jingzhao', 'fufeng', 'pingyi']).length > 0,
    make: () => ({
      title: '三辅未附', portrait: '皇甫嵩',
      body: '皇甫嵩率三万兵驻扎三辅，与董卓素有旧怨，其长史梁衍劝其奉诏讨逆，与袁绍东西夹击。当前天子在董卓手中，可下诏征召皇甫嵩入朝。',
      options: [
        { id: 'zheng', label: '以诏书征其入朝', effects: ['七成可能：皇甫嵩奉诏入朝，京兆归属本方', '宣称三辅，三年内在司隶招抚更易成'] },
        { id: 'bing', label: '发兵入关，先取长安', effects: ['宣称三辅，两年内围城 +25%', '主力加兵 2 营，大义 −4'] },
        { id: 'he', label: '折节下交，请其共守关中', effects: ['皇甫嵩来归，大义 +5', '宣称三辅'] },
      ],
    }),
    apply: (st, f, opt) => {
      const F = st.facs[f];
      claim(st, f, ['jingzhao', 'fufeng', 'pingyi']);
      if (opt === 'zheng') {
        anfu(st, f, '司隶', 12);
        if (rand(st) < 0.7) { for (const id of hanSites(st, ['jingzhao'])) transfer(st, id, f); enlist(st, 'huangfusong', f, true); log(st, '皇甫嵩奉诏入朝，京兆归董卓'); }
        else log(st, '皇甫嵩称病不奉诏');
      } else if (opt === 'bing') { addBuff(st, F, 'x_ruguan', '兵向关中', { siege: 0.25 }, 8); const a = largest(st, f); if (a) a.inf += 2; legit(st, f, -4); }
      else { enlist(st, 'huangfusong', f, true); const c = char(st, 'huangfusong'); if (c && c.status === 'active' && c.fac !== f) { c.fac = f; c.loyalty = 65; } legit(st, f, 5); }
    },
  },
  // —— 初平元年春：天下分裂 ——
  {
    id: 'hj_liebu',
    who: world,
    when: (st) => at(st, 190, 0),
    make: () => ({ title: '天下分裂', body: '', options: [{ id: 'ok', label: '确认', effects: [] }] }),
    apply: (st) => {
      const sd = char(st, 'shaodi');
      if (sd && sd.status !== 'dead' && sd.fac !== st.player && st.flags.emperor === 'dong') kill(st, sd, '为李儒所鸩', true);
      partition(st);
    },
  },
  {
    id: 'hj_qibing',
    who: (st) => (alive(st, st.player) && st.fired.includes('hj_liebu') ? st.player : null),
    when: (st) => at(st, 190, 0),
    make: (st, f) => {
      const n = countiesOf(st, f).length, e = String(st.flags.emperor ?? '');
      return {
        title: '天下分裂', portrait: ruler(st, f)?.name,
        body: `${e === 'dong' && f !== 'dong' ? '初平元年正月，关东州郡起兵讨董卓，推渤海太守袁绍为盟主。韩馥、孔伷、刘岱、王匡、张邈、桥瑁、袁遗、鲍信、袁术各拥数万之众。董卓挟天子，有意西迁长安。' : e === f ? '天子在董卓手中，但诏令不出洛阳。关东州郡各拥兵马，名为汉臣，实则观望。' : '初平元年，朝廷威令不行，州牧郡守各据一方。'}州郡各自为政，${n ? `此前攻取的${n}处城邑仍归本方` : '本方尚无城邑'}。朝廷已无力统辖的城邑，可由先至者占据。各方均在确定初步方略。`,
        options: [
          { id: 'bing', label: '散家财，募义兵', effects: ['主力加兵 4 营', '钱 −60'] },
          { id: 'xi', label: '传檄州郡，表明立场', effects: ['名望 +12，大义 +6', '关东各家好感 +8'] },
          { id: 'min', label: '闭境安民，巩固根本', effects: ['所据诸城民心 +12', '粮 +120，钱 +60'] },
        ],
      };
    },
    apply: (st, f, opt) => {
      const F = st.facs[f];
      if (opt === 'bing') { const a = largest(st, f); if (a) a.inf += 4; else spawnArmy(st, f, F.capital, 4, 0, 0, F.ruler); F.coin -= 60; }
      else if (opt === 'xi') { F.prestige += 12; legit(st, f, 6); for (const o of Object.keys(st.facs)) if (o !== f && alive(st, o) && o !== 'dong') rel(st, f, o).opinion += 8; }
      else { F.grain += 120; F.coin += 60; for (const c of countiesOf(st, f)) c.order = Math.min(100, c.order + 12); }
    },
  },
  {
    id: 'hj_mengzhu',
    who: (st) => (st.player !== 'dong' && alive(st, 'dong') && alive(st, st.player) && st.fired.includes('hj_liebu') ? st.player : null),
    when: (st) => in184(st) && st.turn === T(190, 0) && st.flags.emperor === 'dong' && !rel(st, st.player, 'dong').war,
    make: () => ({
      title: '关东会盟', portrait: '袁绍',
      body: '东郡太守桥瑁假托三公名义传檄州郡，历数董卓罪状。关东诸侯会盟于酸枣，推袁绍为盟主，并遣使邀请本方共同讨董。董卓亦派使者前来，赠以印绶与黄金。',
      options: [
        { id: 'join', label: '歃血为盟，共讨董卓', effects: ['与董卓开战', '名望 +10，大义 +5', '与关东诸侯好感 +20', '讨董有功者，日后论功受赏'] },
        { id: 'stay', label: '按兵不动，静观其变', effects: ['大义 −5', '粮 +60'] },
        { id: 'dong', label: '暗受董卓印绶，两不开罪', effects: ['钱 +150，与董卓好感 +40', '大义 −8；三成可能事泄，关东诸侯好感 −20'] },
      ],
    }),
    apply: (st, f, opt) => {
      const F = st.facs[f];
      const east = Object.keys(st.facs).filter((o) => o !== f && st.facs[o].alive && rel(st, o, 'dong').war);
      if (opt === 'join') {
        makeWar(st, f, 'dong');
        F.prestige += 10; legit(st, f, 5);
        for (const o of east) rel(st, f, o).opinion += 20;
        log(st, `${F.name}会盟酸枣`);
      } else if (opt === 'stay') { legit(st, f, -5); F.grain += 60; }
      else {
        F.coin += 150; legit(st, f, -8); rel(st, f, 'dong').opinion += 40;
        if (rand(st) < 0.3) { for (const o of east) rel(st, f, o).opinion -= 20; log(st, `${F.name}私受董卓印绶，事泄，关东诸侯不满`); }
      }
    },
  },
];
