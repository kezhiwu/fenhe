// 人物事件链续篇（只发给玩家），把 people_chains.ts 里的故事接上头尾：
// 结义：阵前同袍 → 歃血为盟；义弟被围 → 救 / 突围 / 死守（被擒就接“义弟蒙难”）；见死不救 → 兄弟离心。
// 廷议：两位臣下各执一词 → 数季后见分晓，听错了的那次还得面对说对了的人。
// 联姻：救过姻亲 → 姻亲报德。
// 子嗣：历练归来 → 学有所成；争储失意 → 萧墙之祸。
import { TRAITS } from '../data/people';
import { COURT, isBlood, swornOf } from './court';
import { power, setGovernor } from './diplo';
import { alive, hurtPct, makeWar, type EventDef } from './evkit';
import { neighbors } from './map';
import { addBuff } from './mods';
import { cool, elder, loy, mine, strip } from './people_chains';
import type { Army, Character, FacId, GameState } from './types';
import { ageOf, armiesOf, atWar, char, countiesOf, county, elapsed, enemiesOf, facName, hasTrait, log, rand, rel, scoreOf, size, tale } from './util';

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
        title: '歃血为盟', portrait: c.name, with: R0.name, data: { c: c.id },
        body: `得胜归来，营中置酒庆功。酒过三巡，${c.name}离席下拜：“自随主公以来，出则同袍，入则同食。某虽不才，愿与主公约为兄弟，不求同生，但求同死！”满帐将士皆举杯相望。`,
        options: [
          { id: 'swear', label: '焚香歃血，结为兄弟', effects: [`名望 −${VOW}（平时要加倍）`, `${c.name}忠诚 +15，长期 +40，不受离间`], disabled: st.facs[f].prestige < VOW ? '名望不够' : undefined },
          { id: 'robe', label: '解下战袍，亲手披上', effects: ['钱 −30', `${c.name}忠诚 +10`] },
          { id: 'lord', label: '君臣有分，心领其意', effects: [`${c.name}忠诚 −5`, '大义 +1'] },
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
        tale(st, c, `庆功宴上与${R0?.name}歃血为盟`);
        log(st, `${R0?.name}与${c.name}歃血为盟，约为兄弟`);
      } else if (opt === 'robe') { F.coin -= 30; loy(c, 10); tale(st, c, `${R0?.name}解战袍相赠`); }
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
        body: elder(st, f, c) ? `${c.name}困守${n}，${facName(st, e)}四面合围，日夜攻打。一骑浴血突出重围，递上他的血书：“老夫在此，城在此。贤弟只管放手去做，勿以愚兄为念。”`
          : `${c.name}困守${n}，${facName(st, e)}四面合围，日夜攻打。一骑浴血突出重围，递上他的血书：“弟在此，城在此。兄长勿以弟为念。”`,
        options: [
          { id: 'save', label: '点起诸军，星夜驰援', effects: ['钱 −60', `${c.name}所部士气 +25，邻近诸军士气 +10`, '防守 +10%（3 季）', `${c.name}忠诚 +10`] },
          { id: 'break', label: '传令突围，留得青山在', effects: [`${c.name}所部折损三成，退往${county(st, to).name}`] },
          { id: 'hold', label: '令其死守，待敌自退', effects: [`七成：坚守不失，${c.name}所部防守 +20%（3 季）`, `三成：力竭被擒，沦为${facName(st, e)}阶下之囚`] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      st.flags.yi_wei_last = st.turn;
      const c = char(st, String(ev.data!.c));
      const a = st.armies.find((x) => x.id === String(ev.data!.a));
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
        tale(st, c, `被围于${n}，主公星夜驰援`);
        log(st, `${F.name}发兵驰援${n}，解${c.name}之围`);
      } else if (opt === 'break') {
        hurtPct(a, 0.3);
        a.loc = String(ev.data!.to); a.order = { k: 'hold' };
        tale(st, c, `自${n}溃围而出`);
        log(st, `${c.name}自${n}溃围而出，退往${county(st, a.loc).name}`);
      } else if (rand(st) < 0.7 || !alive(st, e)) {
        addBuff(st, F, 'yi_wei', `${c.name}死守${n}`, { def: 0.2 }, 3);
        tale(st, c, `死守${n}，敌不能克`);
        log(st, `${c.name}死守${n}，${facName(st, e)}不能克`);
      } else {
        strip(st, c.id);
        a.morale = Math.max(0, a.morale - 30);
        c.status = 'captive'; c.captor = e; c.capturedAt = st.turn;
        log(st, `${c.name}力竭，为${facName(st, e)}所擒`);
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
        title: '兄弟离心', portrait: c.name, with: R0.name, data: { c: c.id },
        body: left
          ? `${c.name}自敌营归来，入帐只行君臣之礼，绝口不提当年结义之事。左右私语：当日身陷敌手，日夜南望，却不见一兵一卒来救。`
          : `${c.name}近来托病不朝，宴饮亦不赴。有人听他醉后长叹：“当年焚香之言，如今还有几人记得？”`,
        options: [
          { id: 'beg', label: '负荆登门，执手谢过', effects: ['名望 −10', `${c.name}忠诚 +30`] },
          { id: 'wine', label: '置酒叙旧，绝口不提前事', effects: ['钱 −40', `六成：${c.name}忠诚 +20；四成：他拂袖而去，忠诚 −5`] },
          { id: 'cut', label: '既已离心，割袍断义', effects: [`与${c.name}不再是结义兄弟，忠诚 −15`, '大义 −3'] },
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
      if (opt === 'beg') { F.prestige = Math.max(0, F.prestige - 10); loy(c, 30); tale(st, c, `${R0?.name}负荆谢过，兄弟如初`); log(st, `${R0?.name}负荆谢过，与${c.name}兄弟如初`); }
      else if (opt === 'wine') { F.coin -= 40; if (rand(st) < 0.6) { loy(c, 20); tale(st, c, '与主公置酒叙旧，尽释前嫌'); } else { loy(c, -5); log(st, `${c.name}拂袖而去`); } }
      else { c.sworn = undefined; loy(c, -15); F.legit = Math.max(0, F.legit - 3); tale(st, c, `与${R0?.name}割袍断义`); log(st, `${R0?.name}与${c.name}割袍断义`); }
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
        title: '廷前争策', portrait: a.name, with: b.name, data: { a: a.id, b: b.id, e },
        body: `议及${E}，${a.name}按剑而出：“兵贵神速，敌未集而击之，一战可定！”${b.name}摇头道：“彼众方锐，我粮未足。不如深沟高垒，待其自弊。”两人相持不下，满堂都看着主公。`,
        options: [
          { id: 'a', label: `从${a.name}之议，速战`, effects: ['进攻 +10%（6 季）', `${a.name}忠诚 +6，${b.name}忠诚 −4`, '数季后见分晓'] },
          { id: 'b', label: `从${b.name}之议，持重`, effects: ['防守 +10%（6 季），厌战 −8', `${b.name}忠诚 +6，${a.name}忠诚 −4`, '数季后见分晓'] },
          { id: 'c', label: '各有其理，容后再议', effects: ['名望 −3', '两人忠诚各 −2'] },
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
      if (opt === 'a') addBuff(st, F, 'tz', `从${a.name}之议`, { att: 0.1 }, 6);
      else { addBuff(st, F, 'tz', `从${b.name}之议`, { def: 0.1 }, 6); F.exhaustion = Math.max(0, F.exhaustion - 8); }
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
        title: '其言果验', portrait: x.name, data: { c: x.id, ok: 1 },
        body: v.opt === 'a' ? `当初廷前争策，主公从了${x.name}速战之议。数季以来连拔城邑，军威大振，果如其言。诸将再看他时，目光已自不同。`
          : `当初廷前争策，主公从了${x.name}持重之议。数季以来深沟高垒，${E}无隙可乘，果如其言。诸将再看他时，目光已自不同。`,
        options: [
          { id: 'gift', label: '论功行赏，厚赐金帛', effects: ['钱 −50', `${x.name}忠诚 +12`] },
          { id: 'word', label: '执手称谢：“微君，几误大事”', effects: [`${x.name}忠诚 +5`, '名望 +3'] },
        ],
      };
      return {
        title: '悔不听言', portrait: x.name, data: { c: x.id, ok: 0 },
        body: `当初廷前争策，${x.name}力陈其弊，主公不从，如今果然失地丧师。${x.name}入见，不发一言，只把当日的奏疏放在案上。`,
        options: [
          { id: 'sorry', label: '下阶谢过，自责不明', effects: ['名望 −5', `${x.name}忠诚 +15，部下诸将忠诚 +2`] },
          { id: 'mute', label: '默然不语', effects: [`${x.name}忠诚 −5`] },
          { id: 'anger', label: '恼羞成怒，下狱治罪', effects: [`${x.name}卸去所有职务，忠诚 −40`, '部下诸将忠诚 −4，大义 −3'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      st.flags.tz_open = undefined;
      const F = st.facs[f];
      const c = char(st, String(ev.data!.c));
      if (!c) return;
      if (opt === 'gift') { F.coin -= 50; loy(c, 12); tale(st, c, '献策应验，主公厚赐金帛'); }
      else if (opt === 'word') { loy(c, 5); F.prestige += 3; tale(st, c, '献策应验，主公执手称谢'); }
      else if (opt === 'sorry') { F.prestige = Math.max(0, F.prestige - 5); for (const x of mine(st, f)) loy(x, x === c ? 15 : 2); tale(st, c, '忠言不用而终验，主公下阶谢过'); log(st, `${char(st, F.ruler)?.name}向${c.name}谢过`); }
      else if (opt === 'mute') loy(c, -5);
      else {
        strip(st, c.id);
        if (F.advisor === c.id) F.advisor = undefined;
        if (F.steward === c.id) F.steward = undefined;
        for (const x of mine(st, f)) loy(x, x === c ? -40 : -4);
        F.legit = Math.max(0, F.legit - 3);
        tale(st, c, '忠言触怒主公，下狱治罪');
        log(st, `${c.name}以直言下狱，士人寒心`);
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
        title: '姻亲报德', portrait: st.facs[o].name, data: { o, e, g },
        body: `${facName(st, o)}遣使而来：“昔日我家危急，蒙公相救，举族感念，未尝一日敢忘。今闻公与${facName(st, e)}相持，正是我家报德之时，但有所命，无不听从。”`,
        options: [
          { id: 'troops', label: '请出兵共击之', effects: [`${facName(st, o)}与${facName(st, e)}开战`, `${facName(st, o)}好感 −5`] },
          { id: 'grain', label: '请资军粮', effects: [`粮 +${g}`] },
          { id: 'thanks', label: '心领盛情，不忍相累', effects: [`${facName(st, o)}好感 +20`, '名望 +5'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const o = String(ev.data!.o), e = String(ev.data!.e);
      st.flags.yq_last = st.turn;
      st.flags[`yq_help_${o}`] = undefined;
      if (!alive(st, o)) return;
      const F = st.facs[f], r = rel(st, f, o);
      if (opt === 'troops') { if (alive(st, e)) makeWar(st, o, e); r.opinion -= 5; log(st, `${facName(st, o)}感念旧恩，出兵助${F.name}击${facName(st, e)}`); }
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
        title: '学有所成', portrait: h.name, data: { h: h.id },
        body: how === 'army' ? `${h.name}随军数季，与士卒同食同宿，老将们都说此子有大将之风。如今归来拜见，主公打算教他专精哪一门？`
          : how === 'gov' ? `${h.name}临民数季，案无留牍，去任之日百姓道旁相送。如今归来拜见，主公打算教他专精哪一门？`
          : `${h.name}侍立左右数季，军国大事耳濡目染，应对渐有章法。主公打算教他专精哪一门？`,
        options: [
          ...ts.map((t) => ({ id: t, label: `令其专精“${t}”`, effects: [`${h.name}得特质“${t}”：${TRAITS[t].note}`] })),
          { id: 'read', label: '勉之勿骄，再读三年书', effects: [`${h.name}谋 +1、政 +1，忠诚 +10`] },
        ],
      };
    },
    apply: (st, _f, opt, ev) => {
      const h = char(st, String(ev.data!.h));
      if (!h) return;
      st.flags[`zslt_${h.id}`] = undefined;
      if (opt === 'read') { h.wit = Math.min(20, h.wit + 1); h.pol = Math.min(20, h.pol + 1); loy(h, 10); tale(st, h, '学成归来，闭门再读三年书'); return; }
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
        title: '萧墙之祸', portrait: x.name, with: y.name, data: { x: x.id, y: y.id, c: c?.id ?? '' },
        body: `${x.name}争储失意，门客夜夜聚于其府，劝他早为之所。${y.name}亦暗中增置甲士。同气连枝，竟成水火，老臣入宫泣谏：“前车之覆，后车之鉴，愿主公早断！”`,
        options: [
          { id: 'house', label: `收${x.name}兵权，散其门客`, effects: [`${x.name}卸去兵权与郡守之职，忠诚 −10`, '此事就此了结'] },
          ...(c ? [{ id: 'far', label: `命${x.name}出镇${c.name}`, effects: [`${x.name}出任${c.name}太守，忠诚 +10`, `${c.name}民心 +5`] }] : []),
          { id: 'talk', label: '召两人同食共寝，以骨肉之情动之', effects: ['名望 −5', '七成：两人忠诚各 +20；三成：不欢而散，忠诚各 −10'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      st.flags.zs_lose = undefined;
      const x = char(st, String(ev.data!.x)), y = char(st, String(ev.data!.y));
      const F = st.facs[f];
      if (!x || !y) return;
      if (opt === 'house') { strip(st, x.id); loy(x, -10); tale(st, x, '兵权被收，门客星散'); }
      else if (opt === 'far') {
        const c = county(st, String(ev.data!.c));
        if (c && c.owner === f) { setGovernor(st, c.id, x.id); c.order = Math.min(100, c.order + 5); tale(st, x, `出镇${c.name}，远离储位之争`); }
        loy(x, 10);
      } else {
        F.prestige = Math.max(0, F.prestige - 5);
        const good = rand(st) < 0.7;
        loy(x, good ? 20 : -10); loy(y, good ? 20 : -10);
        if (good) { tale(st, x, `与${y.name}尽释前嫌`); tale(st, y, `与${x.name}尽释前嫌`); }
        log(st, good ? `${x.name}与${y.name}兄弟和好` : `${x.name}与${y.name}不欢而散`);
      }
    },
    ai: () => 'far',
  },
];
