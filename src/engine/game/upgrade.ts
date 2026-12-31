// 旧存档升级：格式的版本号和一步步怎么改过来（STEPS）；后来添画的地方、新立的国家、后加的家室，读档时补进去。
import { ownerIn, scenarioById } from '../../data/scenarios';
import { SITES } from '../../data/sites';
import { TRIBE } from '../../data/tribes';
import { addArmy, keepArmies, moveArmy } from '../core/armies';
import { landMoved } from '../core/memo';
import { initName } from '../core/names';
import { RULES } from '../core/rules';
import { type FacId, type Faction, GameEvent, type GameState, SAVE } from '../core/types';
import { absDay, char, countiesOf, startWar, yearOf } from '../core/util';
import { borders } from '../world/facts';
import { setOwner } from '../world/land';
import { sway } from '../world/wary';
import { initTrade } from '../econ/trade';
import { ensureEstates } from '../people/estates';
import { seedHomes } from '../people/home';
import { genChar } from '../people/life';
import { tidy } from '../people/tidy';
import { seedBonds } from '../people/ties';
import { makeFaction } from '../realm/factions';
import { reviveHouses } from '../realm/grand';
import { paceOf, startDay } from '../tales/pace';
import { knowPosts } from '../tree';
import { buildChars, makeCounty } from './start';

/** 旧档补上后来添画的地方：天下全图里的新地点、三韩西域诸部和远方外国 */
export function widenWorld(st: GameState) {
  reviveHouses(st);
  if (!st.chars.some((c) => c.id === 'bianshi')) { seedHomes(st); seedBonds(st); } // 从前的存档没有家室
  const known = new Set(SITES.map((s) => s.id)), have = new Set(st.counties.map((c) => c.id));
  const add = SITES.filter((s) => !have.has(s.id)), gone = new Set(st.counties.filter((c) => !known.has(c.id)).map((c) => c.id));
  if (!add.length && !gone.size) return;
  const sc = scenarioById(st.scenario), year = yearOf(st.turn), caps = new Set(sc.facs.map((f) => f.capital)), isNew = new Set(add.map((s) => s.id));
  const d0 = (id: string) => ownerIn(sc, SITES.find((s) => s.id === id)!);
  // 海外分得更细以后，旧图上那几处合并的地方撤掉；地盘跟着变了的外国按开局重新立起来，本来就在的（高句丽、西域诸国）只补地方
  const redo = (f: FacId) => !!TRIBE[f] && (!st.facs[f] || (f !== st.player && !!TRIBE[f].far && TRIBE[f].sites.some((s) => isNew.has(s))));
  const loose = (id: string) => { const o = st.counties.find((c) => c.id === id)?.owner; return !!TRIBE[d0(id)]?.sphere && (o === 'none' || (o !== st.player && !!TRIBE[o ?? '']?.sphere)); };
  const fresh = sc.facs.filter((d) => TRIBE[d.id]?.sites.some((s) => isNew.has(s) || loose(s)) && redo(d.id)), ids = new Set(fresh.map((d) => d.id));
  const lost = new Set([...ids, ...Object.keys(st.facs).filter((f) => st.facs[f].alive && f !== st.player && TRIBE[f] && !ids.has(f) && st.counties.some((c) => c.owner === f) && st.counties.every((c) => c.owner !== f || gone.has(c.id)))]);
  keepArmies(st, (a) => !lost.has(a.fac));
  for (const c of st.chars) if (lost.has(c.fac)) { c.fac = 'none'; c.status = c.status === 'dead' ? 'dead' : 'free'; }
  for (const c of st.counties) if (lost.has(c.owner)) { setOwner(st, c, 'none'); c.governor = undefined; }
  for (const f of lost) if (!ids.has(f)) st.facs[f].alive = false;
  st.counties = st.counties.filter((c) => !gone.has(c.id));
  for (const F of Object.values(st.facs)) if (F.alive && gone.has(F.capital)) F.capital = countiesOf(st, F.id)[0]?.id ?? F.capital;
  for (const a of st.armies) if (gone.has(a.loc)) { moveArmy(st, a, st.facs[a.fac].capital); a.dest = undefined; a.leg = undefined; a.order = { k: 'hold' }; }
  for (const c of st.chars) if (c.loc && gone.has(c.loc)) c.loc = undefined;
  for (const s of add) { const o = ownerIn(sc, s); st.counties.push(makeCounty({ ...s, owner: ids.has(o) || st.facs[o]?.alive && TRIBE[o]?.sphere ? o : 'none' }, caps)); }
  for (const c of st.counties) if (ids.has(d0(c.id)) && loose(c.id)) setOwner(st, c, d0(c.id));
  const pos = new Map(SITES.map((s, i) => [s.id, i]));
  st.counties.sort((a, b) => pos.get(a.id)! - pos.get(b.id)!);
  landMoved(st);
  for (const ch of buildChars(sc)) {
    if (!ch.hint || !ids.has(ch.hint)) continue;
    const old = char(st, ch.id);
    if (old) { if (old.status !== 'dead') { old.fac = ch.hint; old.status = 'active'; } continue; }
    if (ch.dies < year) { ch.status = 'dead'; ch.fac = 'none'; } else if ((ch.debut ?? 9999) <= year) { ch.status = 'active'; ch.fac = ch.hint; }
    st.chars.push(ch);
  }
  for (const d of fresh) {
    const F = (st.facs[d.id] = makeFaction(d, TRIBE[d.id].sites.length, [], year));
    if (char(st, F.ruler)?.status !== 'active') F.ruler = st.chars.find((c) => c.fac === d.id && c.status === 'active' && c.sex !== 'f')?.id ?? '';
    if (!F.ruler) { const ch = genChar(st, d.id, { age: 35 }); ch.name = TRIBE[d.id].chief; F.ruler = ch.id; }
    initName(st, F, d.name);
    ensureEstates(st, F);
    for (const [f, g, loc, inf, cav, arc] of sc.armies) if (f === d.id) addArmy(st, { id: 'a' + st.nextId++, fac: f, gen: char(st, g)?.fac === f ? g : undefined, inf, cav, arc, morale: 80, loc, order: { k: 'hold' } });
  }
  for (const [sub, over] of sc.subjects) if (ids.has(sub) && st.facs[over]?.alive) { st.facs[sub].overlord = over; st.facs[sub].vassalSince = st.turn; }
  for (const [a, b] of sc.wars) if (ids.has(a) && ids.has(b)) startWar(st, a, b, { by: a });
  initTrade(st);
}

/** 旧档升到下一版要做的事。改了棋局的结构、添了地方，就在末尾添一步；core/types.ts 的 SAVE 跟着加一。已有的几步不要再动 */
const STEPS: [to: number, fix: (st: GameState) => void][] = [
  [7, (st) => {
    widenWorld(st); // 第十版以前海外分得粗
    if (typeof st.tutorial === 'number') delete st.tutorial; // 第十四版以前的教程只记一个步数，那是一局正式的棋
    if (st.day === undefined) startDay(st); // 刚开局还没走过一天的旧档
    else if (!st.pace) { paceOf(st); for (const e of st.pending as (GameEvent & { on?: number })[]) e.at ??= absDay(st) - st.day + (e.on ?? 0); } // 第十一版以前，事件只记本季第几天
  }],
  [8, (st) => {
    // 第十五版以前，扩张太快只记一个“威胁”；现在分家记戒心：挨着的各家照旧数分一份
    for (const F of Object.values(st.facs) as (Faction & { threat?: number })[]) {
      const t = F.threat ?? 0;
      delete F.threat;
      if (F.alive && t > 5) for (const o of Object.keys(st.facs)) if (borders(st, F.id, o)) sway(st, F.id, o, Math.min(45, t * 0.7));
    }
  }],
  [9, (st) => {
    // 第十七版以前，城一攻下就归了攻下的一家。早先得来的算作编过户的，两年内新得的按年月折算编户办到几成；战争分只留战功
    for (const c of st.counties) {
      if (c.owner === 'none' || c.core === c.owner) continue;
      const t = c.captured === undefined ? 8 : st.turn - c.captured;
      if (t >= 8) c.reg = c.owner; else c.tame = t / 8;
    }
    for (const r of Object.values(st.rels)) r.score = Math.max(-RULES.warScoreCap, Math.min(RULES.warScoreCap, r.score));
  }],
];
/** 最旧读到哪一版：日历制一开始就是 6 */
const OLDEST = 6;
/** 读进来的存档升到现在的版本；太旧、比这一版还新、不成样子的，返回 null */
export function revive(st: GameState | null): GameState | null {
  if (!st || !(st.version >= OLDEST && st.version <= SAVE)) return null;
  for (const [to, fix] of STEPS) if (st.version < to) { fix(st); st.version = to; }
  for (const f of Object.keys(st.facs)) knowPosts(f); // 任务授过的官职先认下来，不然刚读回来的一阵子加成少算
  tidy(st); // 对不上号的主将、太守、官职接好
  return st;
}
