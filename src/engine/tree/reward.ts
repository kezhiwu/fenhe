// 海外各国的任务和事件写成一行行短句（data/abroad/trees、tales），这里把目标和好处的代号翻译成游戏里的规则。
import { SITE_BY_ID } from '../../data/sites';
import { armiesOf, giveArmy } from '../core/armies';
import type { FacId, GameState } from '../core/types';
import { atWar, char, county, log, rel } from '../core/util';
import { nameOf, realmName } from '../world/goals';
import { addBuff, type Mods } from '../world/mods';
import { join } from '../world/staff';
import { debut, kill } from '../people/life';
import { declareWar, makePeace } from '../realm/diplo';
import { transfer } from '../realm/factions';
import { breakFree } from '../realm/liege';
import type { Reward } from './missions';

const siteName = (id: string) => SITE_BY_ID.get(id)?.name ?? id;
const ids = (s: string) => s.split(',').filter(Boolean);
/** 换个人坐这个位子：旧主若还在，退为寻常人物 */
export function crown(st: GameState, f: FacId, id: string) {
  const F = st.facs[f], c = char(st, id), old = char(st, F.ruler);
  if (!c || c.status === 'dead' || F.ruler === id) return;
  if (c.status === 'unborn') debut(st, c);
  if (c.fac !== f && st.facs[c.fac]?.ruler === id) return;
  join(st, c, f, 100);
  F.ruler = id; if (F.heir === id) F.heir = undefined;
  if (old && old.status === 'active') old.loyalty = Math.min(old.loyalty, 50);
  st.flags[`reign_${f}`] = st.turn;
  log(st, `${c.name}成为${F.name}之主`);
}
const modsIn = (s: string): Mods => Object.fromEntries(s.split(',').map((x) => { const [k, v] = x.split('='); return [k, Number(v)]; })) as Mods;
const signed = (n: number) => (n > 0 ? '+' : '−') + Math.abs(n);
/**
 * 好处与代价，空格隔开：c 钱 g 粮 m 兵源 s 学 p 名望 l 大义 h 马 i 铁 o 民心 f 在野之人，后面跟数字，可以是负的；
 * +名目:加成（永久）；~名目:加成@季数；A军名:步,骑,弓；!甲,乙 宣称；@某人 来投；
 * U:某人 即位；V 脱离宗主自立；L 众人忠诚；R 全军士气；W:某国 开战；T:某国 停战罢兵；Q:某国:20 好感；X:某地 脱离治下；Y:某地 归附；D:某国:甲,乙 那一国的这几处倒戈；Z:某国 那一国的大族按兵不动；K:某人 死
 */
export function rewardOf(src: string): Reward {
  const r: Reward = {}, fns: ((st: GameState, f: FacId) => void)[] = [], lines: (() => string)[] = [];
  for (const tok of src.split(' ').filter(Boolean)) {
    const k = tok[0], rest = tok.slice(1), n = Number(rest);
    if (k === '+' || k === '~') {
      const [label, x] = rest.split(':'), [mods, turns] = x.split('@');
      if (k === '+') r.perm = { label, mods: modsIn(mods) }; else r.buff = { label, mods: modsIn(mods), turns: Number(turns) };
    } else if (k === 'A') { const [name, x] = rest.split(':'), [inf, cav, arc] = x.split(',').map(Number); r.army = { name, inf, cav, arc, morale: 80 }; }
    else if (k === '!') r.claims = [...new Set(ids(rest).map((x) => SITE_BY_ID.get(x)?.jun ?? x))];
    else if (k === '@') r.chars = ids(rest);
    else if (k === 'L') { lines.push(() => `众人忠诚 ${signed(n)}`); fns.push((st, f) => { for (const c of st.chars) if (c.status === 'active' && c.fac === f && c.id !== st.facs[f].ruler) c.loyalty = Math.max(0, Math.min(100, c.loyalty + n)); }); }
    else if (k === 'R') { lines.push(() => `全军士气 ${signed(n)}`); fns.push((st, f) => { for (const a of armiesOf(st, f)) a.morale = Math.max(5, Math.min(100, a.morale + n)); }); }
    else if (tok[1] === ':') {
      const [a, v] = rest.slice(1).split(':');
      if (k === 'W') { lines.push(() => `与${realmName(a)}开战`); fns.push((st, f) => { if (st.facs[a]?.alive && !atWar(st, f, a)) declareWar(st, f, a); }); }
      else if (k === 'T') { lines.push(() => `与${realmName(a)}停战`); fns.push((st, f) => { if (!st.facs[a]?.alive) return; if (atWar(st, f, a)) makePeace(st, f, a, { keep: () => true }); rel(st, f, a).truce = Math.max(rel(st, f, a).truce, 12); }); }
      else if (k === 'Q') { lines.push(() => `${realmName(a)}好感 ${signed(Number(v))}`); fns.push((st, f) => { if (st.facs[a]?.alive) { const x = rel(st, f, a); x.opinion = Math.max(-100, Math.min(100, x.opinion + Number(v))); } }); }
      else if (k === 'X') { lines.push(() => `${siteName(a)}脱离治下`); fns.push((st, f) => { const c = county(st, a); if (c.owner === f && c.id !== st.facs[f].capital) { transfer(st, a, 'none'); c.core = 'none'; } }); }
      else if (k === 'Y') { lines.push(() => `${siteName(a)}来归`); fns.push((st, f) => { if (county(st, a).owner === 'none') transfer(st, a, f); }); }
      else if (k === 'Z') {
        lines.push(() => `${realmName(a)}的大族拒不出兵：兵源减半，士气大跌，十六季内征兵困难`);
        fns.push((st) => { const F = st.facs[a]; if (!F?.alive) return; F.manpower *= 0.5; F.legit = Math.max(0, F.legit - 15); for (const m of armiesOf(st, a)) m.morale = Math.max(20, m.morale - 25); addBuff(st, F, 'ab_split', '大族观望', { man: -0.6, att: -0.1, moraleRegen: -3 }, 16); });
      } else if (k === 'D') {
        const who = v.split(',');
        lines.push(() => `${who.map(siteName).join('、')}倒戈来归`);
        fns.push((st, f) => { for (const x of who) { const o = county(st, x).owner; if (o === f || (o !== a && st.facs[o]?.overlord !== a) || st.facs[o]?.capital === x) continue; for (const m of armiesOf(st, o)) if (m.loc === x) { giveArmy(st, m, f); m.gen = undefined; m.dest = undefined; m.order = { k: 'hold' }; } transfer(st, x, f); } });
      } else if (k === 'K') { lines.push(() => `${nameOf(a)}死`); fns.push((st) => { const c = char(st, a); if (c?.status === 'unborn') c.status = 'dead'; else if (c && c.status !== 'dead') kill(st, c, '死于变乱', false); }); }
      else if (k === 'U') { lines.push(() => `${nameOf(a)}为主`); fns.push((st, f) => crown(st, f, a)); }
      else throw new Error('不认得的好处：' + tok);
    } else if (tok === 'V') { lines.push(() => '不再奉他国为宗主'); fns.push((st, f) => { if (st.facs[f].overlord) breakFree(st, f); }); }
    else {
      const key = ({ c: 'coin', g: 'grain', m: 'man', s: 'sci', p: 'prestige', l: 'legit', h: 'horse', i: 'iron', o: 'order', f: 'free' } as const)[k];
      if (!key || Number.isNaN(n)) throw new Error('不认得的好处：' + tok);
      r[key] = n;
    }
  }
  if (fns.length) { r.fn = (st, f) => fns.forEach((x) => x(st, f)); Object.defineProperty(r, 'text', { get: () => lines.map((l) => l()).join('，'), enumerable: true }); }
  return r;
}
