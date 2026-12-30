// 人物事件链续篇（只发给玩家），把 people_chains.ts 里的故事接上头尾：
// 结义：阵前同袍 → 歃血为盟；义弟被围 → 救 / 突围 / 死守（被擒就接“义弟蒙难”）；见死不救 → 兄弟离心。
// 廷议：两位臣下各执一词 → 数季后见分晓，听错了的那次还得面对说对了的人。
// 联姻：救过姻亲 → 姻亲报德。
// 子嗣：历练归来 → 学有所成；争储失意 → 萧墙之祸。
import { TRAITS } from '../../data/people';
import { armiesOf, armyById, moveArmy } from '../core/armies';
import type { Army, Character, FacId, GameState } from '../core/types';
import { ageOf, atWar, char, countiesOf, county, elapsed, enemiesOf, facName, hasTrait, log, rand, rel, scoreOf, size, tale } from '../core/util';
import { alive, type EventDef, hurtPct, makeWar } from '../world/evkit';
import { power } from '../world/facts';
import { neighbors } from '../world/map';
import { addBuff } from '../world/mods';
import { relieve, seize } from '../world/staff';
import { COURT, isBlood, swornOf } from '../people/court';
import { setGovernor } from '../people/posts';
import { cool, elder, loy, mine } from './people_chains';

const VOW = 12; // 庆功宴上结义只要一半名望

// —— 结义 ——
/** 上一仗得胜、忠诚不低的猛将，还没和主公结义 */
function comrade(st: GameState, f: FacId): Character | undefined {
  const R0 = st.facs[f].ruler;
  if (swornOf(st, R0).length >= COURT.swear.max) return undefined;
  const won = new Set((st.report?.battles ?? []).flatMap((b) => (b.att.fac === f && b.d > 0 ? [b.att.general] : b.def.fac === f && b.d <= 0 ? [b.def.general] : [])));
  return mine(st, f)
    .filter((c) => won.has(c.id) && c.sworn !== R0 && !isBlood(st, c, R0) && c.adopted !== R0 && c.loyalty >= 60 && c.lead + c.war >= 28 && Math.abs(c.born - (char(st, R0)?.born ?? c.born)) <= 20 && !st.flags[`ym_${c.id}`])
    .sort((a, b) => b.lead + b.war + b.loyalty / 10 - a.lead - a.war - a.loyalty / 10)[0];
}
/** 结义兄弟所部被优势敌军逼住：他、他的军团、最近最强的敌方 */
function encircled(st: GameState, f: FacId): { c: Character; a: Army; e: FacId } | null {
  for (const c of swornOf(st, st.facs[f].ruler)) {
    const a = st.armies.find((x) => x.gen === c.id && x.fac === f);
    if (!a || size(a) < 1) continue;
    const near = [a.loc, ...neighbors(a.loc)];
    const foes = st.armies.filter((x) => atWar(st, f, x.fac) && near.includes(x.loc));
    const friends = st.armies.filter((x) => x.fac === f && x.loc === a.loc).reduce((n, x) => n + size(x), 0);
    if (foes.reduce((n, x) => n + size(x), 0) < Math.max(3, friends * 1.3)) continue;
    return { c, a, e: foes.sort((x, y) => size(y) - size(x))[0].fac };
  }
  return null;
}
/** 可以退去的本方城池：先找挨着的、不临敌的，没有就回治所 */
function refuge(st: GameState, f: FacId, loc: string): string {
  const safe = neighbors(loc).filter((n) => county(st, n).owner === f && !st.armies.some((x) => atWar(st, f, x.fac) && neighbors(n).includes(x.loc)));
  return safe[0] ?? st.facs[f].capital;
}
/** 心里有疙瘩的结义兄弟：当初没救他，如今回来了；或者不知为何渐渐疏远 */
const estranged = (st: GameState, f: FacId) => swornOf(st, st.facs[f].ruler).find((c) => c.fac === f && !st.flags[`yld_${c.id}`] && (st.flags[`yl_${c.id}`] !== undefined || c.loyalty < 55));

// —— 廷议 ——
interface Debate { a: Character; b: Character; e: FacId }
/** 与大敌相持时，一武一文各执一词；上一回争过的两位不再争 */
function debate(st: GameState, f: FacId): Debate | null {
  const e = enemiesOf(st, f).filter((x) => !st.facs[x].minor).sort((x, y) => power(st, y) - power(st, x))[0];
  if (!e) return null;
  const last = String(st.flags.tz_who ?? '').split(',');
  const pool = mine(st, f).filter((c) => !last.includes(c.id) && ageOf(st, c) >= 18);
  const a = pool.slice().sort((x, y) => y.lead + y.war - x.lead - x.war)[0];
  const b = pool.filter((c) => c !== a).sort((x, y) => y.wit + y.pol - x.wit - x.pol)[0];
  return a && b && a.lead + a.war >= 24 && b.wit + b.pol >= 22 ? { a, b, e } : null;
}
interface Verdict { opt: string; right: Character; ok: boolean; e: string }
/** 六季之后看地盘多了还是少了：听对了，或者没听那位说对的 */
function verdict(st: GameState, f: FacId): Verdict | null {
  const v = st.flags.tz_open;
  if (typeof v !== 'string') return null;
  const [opt, t, a, b, n0, e] = v.split(':');
  if (st.turn - Number(t) < 6) return null;
  const n = countiesOf(st, f).length;
  const ok = opt === 'a' ? n > Number(n0) : n >= Number(n0);
  const right = char(st, ok === (opt === 'a') ? a : b);
  if (!right || right.status !== 'active' || right.fac !== f || (opt === 'a' && n === Number(n0))) return null;
  return { opt, right, ok, e };
}

// —— 联姻 ——
function grateful(st: GameState, f: FacId): { o: FacId; e: FacId } | null {
  const F = st.facs[f];
  for (const o of Object.keys(st.facs)) {
    const t = st.flags[`yq_help_${o}`];
    if (typeof t !== 'number' || st.turn - t < 4 || !alive(st, o) || !rel(st, f, o).kin || atWar(st, f, o)) continue;
    const e = enemiesOf(st, f).find((x) => !st.facs[x].minor && x !== o && !atWar(st, o, x) && !rel(st, o, x).ally && !rel(st, o, x).kin && (scoreOf(st, f, x) < -3 || F.exhaustion >= 25 || F.grain < 200 || power(st, x) > power(st, f)));
    if (e) return { o, e };
  }
  return null;
}

// —— 子嗣 ——
/** 历练过的方向决定学成什么 */
const CRAFT: Record<string, [string, string]> = { army: ['勇猛', '善守'], gov: ['治世', '屯田'], stay: ['奇谋', '仁德'] };
const graduate = (st: GameState, f: FacId) => mine(st, f).find((c) => {
  const t = st.flags[`zslt_${c.id}`];
  return typeof t === 'number' && st.turn - t >= 6 && (CRAFT[String(st.flags[`zsl_${c.id}`])] ?? []).some((x) => !hasTrait(c, x));
});
/** 争储失意的那位：[失意者, 储君] */
function passedOver(st: GameState, f: FacId): [Character, Character] | null {
  const v = st.flags.zs_lose;
  if (typeof v !== 'string') return null;
  const [l, w, t] = v.split(':');
  const x = char(st, l), y = char(st, w);
  if (st.turn - Number(t) < 3 || !x || !y || x.status !== 'active' || y.status !== 'active' || x.fac !== f || y.fac !== f || st.facs[f].ruler === x.id) return null;
  return [x, y];
}
const farSeat = (st: GameState, f: FacId) => {
  const cap = county(st, st.facs[f].capital);
  return countiesOf(st, f).filter((c) => c.kind === 'seat' && c.id !== cap.id).sort((a, b) => Math.hypot(b.lon - cap.lon, b.lat - cap.lat) - Math.hypot(a.lon - cap.lon, a.lat - cap.lat))[0];
};

export const PEOPLE_TALES: EventDef[] = [
  // ———————— 结义 ————————
  {
    id: 'yi_meng', repeat: true,
    who: (st) => st.player,
    when: (st, f) => elapsed(st) > 2 && cool(st, 'yi_meng_last', 12) && !!comrade(st, f) && rand(st) < 0.3,
    make: (st, f) => {
      const c = comrade(st, f)!;
      const R0 = char(st, st.facs[f].ruler)!;
      return {
        title: '结为义兄弟', portrait: c.name, with: R0.name, data: { c: c.id },
        body: `庆功宴上，${c.name}请求与主公结为义兄弟。此举可使两人关系终身牢固，亦会使其他部下产生亲疏之感。`,
        options: [
          { id: 'swear', label: '焚香立誓，结为兄弟', effects: [`名望 −${VOW}（平时为两倍）`, `${c.name}忠诚 +15，长期 +40，不受离间`], disabled: st.facs[f].prestige < VOW ? '名望不足' : undefined },
          { id: 'robe', label: '赠以战袍，以示恩遇', effects: ['钱 −30', `${c.name}忠诚 +10`] },
          { id: 'lord', label: '以君臣有别为由婉拒', effects: [`${c.name}忠诚 −5`, '大义 +1'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      st.flags.yi_meng_last = st.turn;
      const c = char(st, String(ev.data!.c));
      if (!c) return;
      st.flags[`ym_${c.id}`] = opt;
      const F = st.facs[f];
      const R0 = char(st, F.ruler);
      if (opt === 'swear') {
        F.prestige -= VOW; c.sworn = F.ruler; loy(c, 15);
        tale(st, c, `庆功宴上与${R0?.name}结为兄弟`);
        log(st, `${R0?.name}与${c.name}结为兄弟`);
      } else if (opt === 'robe') { F.coin -= 30; loy(c, 10); tale(st, c, `${R0?.name}赠以战袍`); }
      else { loy(c, -5); F.legit = Math.min(100, F.legit + 1); }
    },
    ai: () => 'robe',
  },
  {
    id: 'yi_wei', repeat: true,
    who: (st) => st.player,
    when: (st, f) => elapsed(st) > 3 && cool(st, 'yi_wei_last', 12) && !!encircled(st, f) && rand(st) < 0.35,
    make: (st, f) => {
      const { c, a, e } = encircled(st, f)!;
      const n = county(st, a.loc).name;
      const to = refuge(st, f, a.loc);
      return {
        title: elder(st, f, c) ? '义兄被围' : '义弟被围', portrait: c.name, data: { c: c.id, a: a.id, e, to },
        body: elder(st, f, c) ? `${c.name}被${facName(st, e)}围困于${n}，派人突围送信，表示将坚守到底，请本方不必分兵救援。`
          : `${c.name}被${facName(st, e)}围困于${n}，已派人突围求援，并表示将坚守待命。`,
        options: [
          { id: 'save', label: '调集诸军驰援', effects: ['钱 −60', `${c.name}所部士气 +25，邻近诸军士气 +10`, '防守 +10%（3 季）', `${c.name}忠诚 +10`] },
          { id: 'break', label: '下令突围', effects: [`${c.name}所部损失三成，退往${county(st, to).name}`] },
          { id: 'hold', label: '命其坚守待敌退兵', effects: [`七成可能：守住城池，${c.name}所部防守 +20%（3 季）`, `三成可能：城破，被${facName(st, e)}俘获`] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      st.flags.yi_wei_last = st.turn;
      const c = char(st, String(ev.data!.c));
      const a = armyById(st, String(ev.data!.a));
      const e = String(ev.data!.e);
      const F = st.facs[f];
      if (!c || !a) return;
      const n = county(st, a.loc).name;
      if (opt === 'save') {
        F.coin -= 60;
        const near = neighbors(a.loc).flatMap((x) => [x, ...neighbors(x)]);
        for (const x of armiesOf(st, f)) if (x !== a && near.includes(x.loc)) x.morale = Math.min(100, x.morale + 10);
        a.morale = Math.min(100, a.morale + 25);
        addBuff(st, F, 'yi_wei', `驰援${c.name}`, { def: 0.1 }, 3);
        loy(c, 10);
        tale(st, c, `被围于${n}，获主公发兵救援`);
        log(st, `${F.name}发兵驰援${n}，解除对${c.name}的围困`);
      } else if (opt === 'break') {
        hurtPct(a, 0.3);
        moveArmy(st, a, String(ev.data!.to)); a.order = { k: 'hold' };
        tale(st, c, `自${n}突围`);
        log(st, `${c.name}自${n}突围，退往${county(st, a.loc).name}`);
      } else if (rand(st) < 0.7 || !alive(st, e)) {
        addBuff(st, F, 'yi_wei', `${c.name}死守${n}`, { def: 0.2 }, 3);
        tale(st, c, `坚守${n}，敌军未能攻克`);
        log(st, `${c.name}坚守${n}，${facName(st, e)}未能攻克`);
      } else {
        a.morale = Math.max(0, a.morale - 30);
        seize(st, c, e);
        log(st, `${c.name}兵败，被${facName(st, e)}俘获`);
      }
    },
    ai: () => 'save',
  },
  {
    id: 'yi_li', repeat: true,
    who: (st) => st.player,
    when: (st, f) => cool(st, 'yi_li_last', 8) && !!estranged(st, f) && rand(st) < 0.3,
    make: (st, f) => {
      const c = estranged(st, f)!;
      const R0 = char(st, st.facs[f].ruler)!;
      const left = st.flags[`yl_${c.id}`] !== undefined;
      return {
        title: '义兄弟失和', portrait: c.name, with: R0.name, data: { c: c.id },
        body: left
          ? `${c.name}自敌营归来，对被俘期间未获救援一事不满，此后只行君臣之礼，不再提及结义之事。`
          : `${c.name}近来称病不朝，亦不赴宴饮，对主公疏远昔日盟誓有所不满。`,
        options: [
          { id: 'beg', label: '亲自登门致歉', effects: ['名望 −10', `${c.name}忠诚 +30`] },
          { id: 'wine', label: '设宴款待，不提旧事', effects: ['钱 −40', `六成可能：${c.name}忠诚 +20；四成可能：不欢而散，忠诚 −5`] },
          { id: 'cut', label: '解除结义关系', effects: [`与${c.name}不再为结义兄弟，忠诚 −15`, '大义 −3'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      st.flags.yi_li_last = st.turn;
      const c = char(st, String(ev.data!.c));
      if (!c) return;
      st.flags[`yld_${c.id}`] = st.turn;
      const F = st.facs[f];
      const R0 = char(st, F.ruler);
      if (opt === 'beg') { F.prestige = Math.max(0, F.prestige - 10); loy(c, 30); tale(st, c, `${R0?.name}登门致歉，重归于好`); log(st, `${R0?.name}登门致歉，与${c.name}重归于好`); }
      else if (opt === 'wine') { F.coin -= 40; if (rand(st) < 0.6) { loy(c, 20); tale(st, c, '与主公宴饮，重归于好'); } else { loy(c, -5); log(st, `${c.name}离席而去`); } }
      else { c.sworn = undefined; loy(c, -15); F.legit = Math.max(0, F.legit - 3); tale(st, c, `与${R0?.name}解除结义`); log(st, `${R0?.name}与${c.name}解除结义`); }
    },
    ai: () => 'beg',
  },

  // ———————— 廷议 ————————
  {
    id: 'tz_zheng', repeat: true,
    who: (st) => st.player,
    when: (st, f) => elapsed(st) > 4 && cool(st, 'tz_last', 16) && !st.flags.tz_open && !!debate(st, f) && rand(st) < 0.12,
    make: (st, f) => {
      const { a, b, e } = debate(st, f)!;
      const E = facName(st, e);
      return {
        title: '战略之争', portrait: a.name, with: b.name, data: { a: a.id, b: b.id, e },
        body: `朝议对${E}用兵方略，${a.name}主张乘敌未集迅速进攻，${b.name}则认为敌军势盛而本方粮草不足，应固守待其疲敝。两人各持己见。`,
        options: [
          { id: 'a', label: `采纳${a.name}的速战方略`, effects: ['进攻 +10%（6 季）', `${a.name}忠诚 +6，${b.name}忠诚 −4`, '数季后见结果'] },
          { id: 'b', label: `采纳${b.name}的持重方略`, effects: ['防守 +10%（6 季），厌战 −8', `${b.name}忠诚 +6，${a.name}忠诚 −4`, '数季后见结果'] },
          { id: 'c', label: '暂不决定', effects: ['名望 −3', '两人忠诚各 −2'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const F = st.facs[f];
      const a = char(st, String(ev.data!.a)), b = char(st, String(ev.data!.b));
      st.flags.tz_last = st.turn;
      st.flags.tz_who = `${ev.data!.a},${ev.data!.b}`;
      if (!a || !b) return;
      if (opt === 'c') { F.prestige = Math.max(0, F.prestige - 3); loy(a, -2); loy(b, -2); return; }
      const [yes, no] = opt === 'a' ? [a, b] : [b, a];
      loy(yes, 6); loy(no, -4);
      if (opt === 'a') addBuff(st, F, 'tz', `采纳${a.name}的方略`, { att: 0.1 }, 6);
      else { addBuff(st, F, 'tz', `采纳${b.name}的方略`, { def: 0.1 }, 6); F.exhaustion = Math.max(0, F.exhaustion - 8); }
      st.flags.tz_open = `${opt}:${st.turn}:${a.id}:${b.id}:${countiesOf(st, f).length}:${ev.data!.e}`;
    },
    ai: () => 'a',
  },
  {
    id: 'tz_yan', repeat: true,
    who: (st) => st.player,
    when: (st, f) => {
      const v = verdict(st, f);
      if (v) return true;
      // 没分出高下，或当事人已不在：到期作罢
      const [, t] = String(st.flags.tz_open ?? '').split(':');
      if (t && st.turn - Number(t) >= 8) st.flags.tz_open = undefined;
      return false;
    },
    make: (st, f) => {
      const v = verdict(st, f)!;
      const x = v.right;
      const E = facName(st, v.e);
      if (v.ok) return {
        title: '献策得验', portrait: x.name, data: { c: x.id, ok: 1 },
        body: v.opt === 'a' ? `此前朝议采纳${x.name}的速战方略，数季以来连克城邑，成效显著，其人在军中的声望随之提高。`
          : `此前朝议采纳${x.name}的持重方略，数季以来防线稳固，${E}未能取得进展，其人在军中的声望随之提高。`,
        options: [
          { id: 'gift', label: '论功行赏', effects: ['钱 −50', `${x.name}忠诚 +12`] },
          { id: 'word', label: '当众称许其功', effects: [`${x.name}忠诚 +5`, '名望 +3'] },
        ],
      };
      return {
        title: '未纳谏言', portrait: x.name, data: { c: x.id, ok: 0 },
        body: `此前朝议时，${x.name}曾反对所定方略，未获采纳，如今战事失利，城邑沦陷。${x.name}入见，呈上当日奏疏。`,
        options: [
          { id: 'sorry', label: '当众承认失误', effects: ['名望 −5', `${x.name}忠诚 +15，部下诸将忠诚 +2`] },
          { id: 'mute', label: '不作回应', effects: [`${x.name}忠诚 −5`] },
          { id: 'anger', label: '以忤上之罪下狱', effects: [`${x.name}卸去所有职务，忠诚 −40`, '部下诸将忠诚 −4，大义 −3'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      st.flags.tz_open = undefined;
      const F = st.facs[f];
      const c = char(st, String(ev.data!.c));
      if (!c) return;
      if (opt === 'gift') { F.coin -= 50; loy(c, 12); tale(st, c, '献策得验，获主公厚赏'); }
      else if (opt === 'word') { loy(c, 5); F.prestige += 3; tale(st, c, '献策得验，获主公当众称许'); }
      else if (opt === 'sorry') { F.prestige = Math.max(0, F.prestige - 5); for (const x of mine(st, f)) loy(x, x === c ? 15 : 2); tale(st, c, '谏言未被采纳而终得应验，主公当众致歉'); log(st, `${char(st, F.ruler)?.name}向${c.name}致歉`); }
      else if (opt === 'mute') loy(c, -5);
      else {
        relieve(st, c.id);
        if (F.advisor === c.id) F.advisor = undefined;
        if (F.steward === c.id) F.steward = undefined;
        for (const x of mine(st, f)) loy(x, x === c ? -40 : -4);
        F.legit = Math.max(0, F.legit - 3);
        tale(st, c, '因直谏触怒主公，下狱');
        log(st, `${c.name}因直谏下狱，士人不满`);
      }
    },
    ai: () => 'sorry',
  },

  // ———————— 联姻 ————————
  {
    id: 'yq_bao', repeat: true,
    who: (st) => st.player,
    when: (st, f) => cool(st, 'yq_last', 3) && !!grateful(st, f) && rand(st) < 0.3,
    make: (st, f) => {
      const { o, e } = grateful(st, f)!;
      const g = Math.round(Math.max(60, Math.min(300, st.facs[o].grain * 0.35)));
      return {
        title: '姻亲来助', portrait: st.facs[o].name, data: { o, e, g },
        body: `${facName(st, o)}遣使前来，感念昔日危急时所获救援，得知本方与${facName(st, e)}交战，愿提供协助。`,
        options: [
          { id: 'troops', label: '请其共同出兵', effects: [`${facName(st, o)}与${facName(st, e)}开战`, `${facName(st, o)}好感 −5`] },
          { id: 'grain', label: '请其资助军粮', effects: [`粮 +${g}`] },
          { id: 'thanks', label: '婉谢其意', effects: [`${facName(st, o)}好感 +20`, '名望 +5'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const o = String(ev.data!.o), e = String(ev.data!.e);
      st.flags.yq_last = st.turn;
      st.flags[`yq_help_${o}`] = undefined;
      if (!alive(st, o)) return;
      const F = st.facs[f], r = rel(st, f, o);
      if (opt === 'troops') { if (alive(st, e)) makeWar(st, o, e); r.opinion -= 5; log(st, `${facName(st, o)}为报旧恩出兵，协助${F.name}攻打${facName(st, e)}`); }
      else if (opt === 'grain') { F.grain += Number(ev.data!.g); st.facs[o].grain -= Number(ev.data!.g); log(st, `${facName(st, o)}运粮资助${F.name}`); }
      else { r.opinion = Math.min(100, r.opinion + 20); F.prestige += 5; }
    },
    ai: () => 'grain',
  },

  // ———————— 子嗣 ————————
  {
    id: 'zs_cheng', repeat: true,
    who: (st) => st.player,
    when: (st, f) => !!graduate(st, f) && rand(st) < 0.3,
    make: (st, f) => {
      const h = graduate(st, f)!;
      const how = String(st.flags[`zsl_${h.id}`]);
      const ts = CRAFT[how].filter((t) => !hasTrait(h, t));
      return {
        title: '学业有成', portrait: h.name, data: { h: h.id },
        body: how === 'army' ? `${h.name}随军历练数季，与士卒同食同宿，颇得老将称许。现返回复命，可选定今后专精的方向。`
          : how === 'gov' ? `${h.name}出任地方数季，政务处理及时，离任时百姓相送。现返回复命，可选定今后专精的方向。`
          : `${h.name}随侍主公数季，熟悉军政事务。可选定今后专精的方向。`,
        options: [
          ...ts.map((t) => ({ id: t, label: `专精“${t}”`, effects: [`${h.name}得特质“${t}”：${TRAITS[t].note}`] })),
          { id: 'read', label: '继续读书三年', effects: [`${h.name}谋 +1、政 +1，忠诚 +10`] },
        ],
      };
    },
    apply: (st, _f, opt, ev) => {
      const h = char(st, String(ev.data!.h));
      if (!h) return;
      st.flags[`zslt_${h.id}`] = undefined;
      if (opt === 'read') { h.wit = Math.min(20, h.wit + 1); h.pol = Math.min(20, h.pol + 1); loy(h, 10); tale(st, h, '学成归来，继续读书三年'); return; }
      if (!hasTrait(h, opt)) h.traits = [...h.traits, opt];
      tale(st, h, `学有所成，以“${opt}”见称`);
      log(st, `${h.name}学有所成，以“${opt}”见称`);
    },
    ai: () => 'read',
  },
  {
    id: 'zs_qiang', repeat: true,
    who: (st) => st.player,
    when: (st, f) => !!passedOver(st, f) && rand(st) < 0.3,
    make: (st, f) => {
      const [x, y] = passedOver(st, f)!;
      const c = farSeat(st, f);
      return {
        title: '储位争端激化', portrait: x.name, with: y.name, data: { x: x.id, y: y.id, c: c?.id ?? '' },
        body: `${x.name}争储失利后，门客频繁聚集于其府邸，劝其早作打算。${y.name}亦暗中增置甲士。老臣入宫进谏，请主公尽早处置。`,
        options: [
          { id: 'house', label: `收回${x.name}的兵权，遣散门客`, effects: [`${x.name}卸去兵权与郡守之职，忠诚 −10`, '争端就此平息'] },
          ...(c ? [{ id: 'far', label: `派${x.name}出镇${c.name}`, effects: [`${x.name}出任${c.name}太守，忠诚 +10`, `${c.name}民心 +5`] }] : []),
          { id: 'talk', label: '召两人入宫，设法调解', effects: ['名望 −5', '七成可能：两人忠诚各 +20；三成可能：调解失败，忠诚各 −10'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      st.flags.zs_lose = undefined;
      const x = char(st, String(ev.data!.x)), y = char(st, String(ev.data!.y));
      const F = st.facs[f];
      if (!x || !y) return;
      if (opt === 'house') { relieve(st, x.id); loy(x, -10); tale(st, x, '兵权被收回，门客遣散'); }
      else if (opt === 'far') {
        const c = county(st, String(ev.data!.c));
        if (c && c.owner === f) { setGovernor(st, c.id, x.id); c.order = Math.min(100, c.order + 5); tale(st, x, `出镇${c.name}，远离储位之争`); }
        loy(x, 10);
      } else {
        F.prestige = Math.max(0, F.prestige - 5);
        const good = rand(st) < 0.7;
        loy(x, good ? 20 : -10); loy(y, good ? 20 : -10);
        if (good) { tale(st, x, `与${y.name}和解`); tale(st, y, `与${x.name}和解`); }
        log(st, good ? `${x.name}与${y.name}和解` : `${x.name}与${y.name}调解失败`);
      }
    },
    ai: () => 'far',
  },
];
