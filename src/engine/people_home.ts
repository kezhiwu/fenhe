// 家里和帐下的事（只发给玩家）：添丁取名、女儿成人、灯下进言、为兄求官、两家之间、争嗣、妻妾不和、丧偶续弦、别家求婚、破城得眷；
// 帐下：两将争功、醉后失言、旧友来书、有人告密、有人来讨人情、同袍知交、病中探视、文姬归汉。
import { countiesOf } from './util';
import { deedTick } from './deeds';
import { alive, type EventDef } from './evkit';
import { babyNames, bear, bestOf, type Birth, kidsOf, kinWord, myKin, part, serve, single, suitTick, tie, whyServe } from './home';
import { bothFeel, circle, feel, liking, owe, repay, SECRETS, secretOf, TEMPER, temperOf } from './ties';
import type { BattleReport, Character, FacId, GameEvent, GameState } from './types';
import { ageOf, atWar, char, county, elapsed, facName, hasTrait, log, rand, rel, tale } from './util';
import { apart, borders } from './facts';
import { TRIBE } from '../data/tribes';
import { defect } from './posts';
import { isF, mainWife, wivesOf } from './family';

const mine = (st: GameState, f: FacId) => st.chars.filter((c) => c.status === 'active' && c.fac === f && st.facs[f].ruler !== c.id);
const loy = (c: Character | undefined, v: number) => { if (c) c.loyalty = Math.max(0, Math.min(100, c.loyalty + v)); };
const cool = (st: GameState, k: string, n: number) => st.turn - Number(st.flags[k] ?? -99) >= n;
const lordOf = (st: GameState, f: FacId) => char(st, st.facs[f]?.ruler)!;
const at = (c: Character) => '#' + c.id;
const of = (st: GameState, ev: GameEvent, k: string) => char(st, String(ev.data?.[k] ?? ''));
const shizu = (st: GameState, f: FacId, v: number) => { const E = st.facs[f].estates?.shizu; if (E) E.app = Math.max(-100, Math.min(100, E.app + v)); };
/** 主公成年的夫人，正室在前 */
const wives = (st: GameState, f: FacId) => { const R0 = lordOf(st, f); return R0 && !isF(R0) ? wivesOf(st, R0.id).filter((w) => w.fac === f) : []; };
const once = (st: GameState, k: string) => st.flags[k] === undefined;

/** 添丁：交给玩家取名 */
export function birthEvent(st: GameState, b: Birth) {
  const names = babyNames(st, b.father, b.girl, b.mother), m = b.mother, first = !kidsOf(st, b.father.id).length;
  st.pending.push({
    id: 'n' + st.nextId++, def: 'hm_ming', title: b.girl ? '弄瓦之喜' : '弄璋之喜', portrait: m ? at(m) : at(b.father), with: at(b.father),
    data: { fa: b.father.id, mo: m?.id ?? '', g: b.girl ? 1 : 0, ...Object.fromEntries(names.map((n, i) => ['n' + i, n])) },
    body: `${m?.name ?? '夫人'}平安诞下一${b.girl ? '名女婴' : '名男婴'}。${first ? '这是主公的首名子女。' : ''}请${b.father.name}为其取名。`,
    options: names.map((n, i) => ({ id: 'n' + i, label: `取名“${n}”`, effects: i === 0 ? [m ? `${m.name}交情 +10` : '家中有喜', '子女的能力与性情受父母影响'] : ['同上'] })),
  });
}
/** 说媒有了回音，成了就摆喜宴 */
export function weddingEvent(st: GameState, man: Character, woman: Character, big: boolean) {
  const F = st.facs[st.player], k = Math.max(20, Math.min(120, Math.round(F.coin * 0.06)));
  st.pending.push({
    id: 'n' + st.nextId++, def: 'hm_wed', title: woman.rank === 'con' ? '纳室' : '亲迎', portrait: at(woman), with: at(man), data: { m: man.id, w: woman.id, k },
    body: `${man.name}与${woman.name}成婚。${woman.house ? `${woman.house.length > 2 ? woman.house : '娘家'}派出大队车马送亲。` : ''}婚礼的规格有待决定。`,
    options: [
      { id: 'da', label: '大宴宾客三日', effects: [`钱 −${k}`, `名望 +${big ? 8 : 5}`, '部下忠诚 +3', `${woman.name}交情 +12`], disabled: F.coin < k ? '钱不足' : undefined },
      { id: 'jian', label: '从简行礼，余财分赠乡里', effects: ['大义 +3，治所民心 +5', `${woman.name}交情 +${temperOf(woman) === 'ming' || temperOf(woman) === 'tan' ? -5 : 6}`] },
      { id: 'jia', label: '仅邀请两家至亲', effects: ['无须花费', '两家亲属交情 +10'] },
    ],
  });
}

/** 夫人灯下说的话：谁靠不住、哪里要乱、谁该用 */
function advice(st: GameState, f: FacId): { w: Character; k: 'who' | 'city' | 'use'; x: string; name: string } | null {
  const w = wives(st, f).filter((x) => x.wit + x.pol >= 24).sort((a, b) => b.wit - a.wit)[0];
  if (!w) return null;
  const bad = mine(st, f).filter((c) => c.sex !== 'f' && c.loyalty < 50 && !hasTrait(c, '忠义')).sort((a, b) => a.loyalty - b.loyalty)[0];
  if (bad) return { w, k: 'who', x: bad.id, name: bad.name };
  const c = countiesOf(st, f).filter((x) => x.order < 45).sort((a, b) => a.order - b.order)[0];
  if (c) return { w, k: 'city', x: c.id, name: c.name };
  const g = mine(st, f).filter((x) => !st.armies.some((a) => a.gen === x.id) && !st.counties.some((q) => q.governor === x.id) && bestOf(x) >= 15 && st.facs[f].advisor !== x.id && st.facs[f].steward !== x.id)[0];
  return g ? { w, k: 'use', x: g.id, name: g.name } : null;
}
/** 夫人娘家在朝却没有职事的父兄 */
const idleKin = (st: GameState, f: FacId) => { for (const w of wives(st, f)) { const o = char(st, w.kinOf) ?? char(st, w.father); if (o && o.status === 'active' && o.fac === f && !o.titled) return { w, o }; } return null; };
/** 娘家正与我交战的夫人 */
const torn = (st: GameState, f: FacId) => { for (const w of wives(st, f)) { const o = w.kinFac ?? char(st, w.father)?.fac ?? char(st, w.kinOf)?.fac; if (o && o !== f && alive(st, o) && atWar(st, f, o)) return { w, o }; } return null; };
/** 两位夫人各有儿子，储位未定 */
function rivalSons(st: GameState, f: FacId) {
  const R0 = lordOf(st, f), F = st.facs[f];
  if (F.heir || !R0) return null;
  const sons = kidsOf(st, R0.id).filter((c) => !isF(c) && c.status !== 'dead' && c.mother && ageOf(st, c) >= 6);
  const a = sons[0], b = sons.find((c) => c.mother !== a?.mother);
  return a && b ? { a, b, ma: char(st, a.mother)!, mb: char(st, b.mother)! } : null;
}
const jealous = (st: GameState, f: FacId) => { const L = wives(st, f); for (const a of L) for (const b of L) if (a !== b && liking(st, a, b) <= -15) return { a, b }; return null; };
/** 帐下两员旗鼓相当、又不大对付的将领 */
function pairUp(st: GameState, f: FacId): [Character, Character] | null {
  const L = mine(st, f).filter((c) => c.lead + c.war >= 26).sort((a, b) => b.lead + b.war - a.lead - a.war).slice(0, 8);
  for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const v = liking(st, L[i], L[j]); if (v < 25 && once(st, `zg_${[L[i].id, L[j].id].sort().join('_')}`) && L[i].sworn !== L[j].sworn) return [L[i], L[j]]; }
  return null;
}
/** 别家有我帐下某人的旧交 */
function oldFriend(st: GameState, f: FacId): { a: Character; b: Character } | null {
  for (const a of mine(st, f)) for (const t of a.ties ?? []) {
    const b = char(st, t.to);
    if (b && t.v > 0 && b.status === 'active' && b.fac !== f && b.fac !== 'none' && st.facs[b.fac]?.ruler !== b.id && !hasTrait(b, '忠义') && b.loyalty < 75 && liking(st, a, b) >= 30 && once(st, `jy_${b.id}`)) return { a, b };
  }
  return null;
}
/** 主公领兵在外，治所被围，夫人还在城里 */
function holdout(st: GameState, f: FacId) {
  const c = county(st, st.facs[f].capital), w = wives(st, f)[0];
  return w && c?.owner === f && c.siege && c.siege.p > 0 && c.siege.by !== f && !TRIBE[f]?.cult && st.armies.some((a) => a.gen === st.facs[f].ruler && a.loc !== c.id) ? { w, c, e: c.siege.by } : null;
}
const courter = (st: GameState, f: FacId) => {
  const girl = myKin(st, f).find((c) => isF(c) && c.status === 'home' && single(st, c) && c.id !== lordOf(st, f).id && ageOf(st, c) <= 30);
  if (!girl) return null;
  for (const o of Object.values(st.facs)) {
    if (!o.alive || o.id === f || o.court || o.rebel || atWar(st, f, o.id) || apart(st, f, o.id) || rel(st, f, o.id).kin || rel(st, f, o.id).opinion < 0 || !borders(st, f, o.id)) continue;
    const men = myKin(st, o.id).filter((c) => !isF(c) && ageOf(st, c) >= 18 && Math.abs(ageOf(st, c) - ageOf(st, girl)) <= 16 && !mainWife(st, c.id));
    if (men[0]) return { girl, man: men[men.length - 1], o: o.id };
  }
  return null;
};

export const PEOPLE_HOME: EventDef[] = [
  {
    id: 'hm_ming', repeat: true, who: () => null, when: () => false, make: () => ({ title: '', body: '', options: [] }),
    apply: (st, f, opt, ev) => {
      const fa = of(st, ev, 'fa'), mo = of(st, ev, 'mo');
      if (!fa) return;
      const c = bear(st, fa, mo, String(ev.data?.[opt] ?? ev.data?.n0), Number(ev.data?.g) === 1);
      if (mo) { feel(st, mo, fa, 10, '生儿育女'); feel(st, fa, mo, 10, '生儿育女'); }
      log(st, `${fa.name}得${isF(c) ? '女' : '子'}，取名${c.name}`);
    },
  },
  {
    id: 'hm_wed', repeat: true, who: () => null, when: () => false, make: () => ({ title: '', body: '', options: [] }),
    apply: (st, f, opt, ev) => {
      const F = st.facs[f], m = of(st, ev, 'm'), w = of(st, ev, 'w');
      if (opt === 'da') { F.coin -= Number(ev.data!.k); F.prestige += 5; for (const c of mine(st, f)) loy(c, 3); feel(st, w, m, 12, '婚礼隆重'); }
      else if (opt === 'jian') { F.legit = Math.min(100, F.legit + 3); const c = county(st, F.capital); if (c) c.order = Math.min(100, c.order + 5); if (w) feel(st, w, m, ['ming', 'tan'].includes(temperOf(w)) ? -5 : 6, '婚礼从简'); }
      else { const pa = char(st, w?.kinOf) ?? char(st, w?.father); bothFeel(st, pa, m, 10, '婚宴相识'); }
    },
  },
  {
    // 女儿成人：留在家里、读书、习武、说亲，各有各的路
    id: 'hm_ji', repeat: true,
    who: (st) => st.player,
    when: (st, f) => !!lordOf(st, f) && myKin(st, f).some((c) => isF(c) && c.status === 'home' && ageOf(st, c) >= 18 && ageOf(st, c) <= 20 && single(st, c) && once(st, `ji_${c.id}`) && c.father === st.facs[f].ruler),
    make: (st, f) => {
      const c = myKin(st, f).find((x) => isF(x) && x.status === 'home' && ageOf(st, x) >= 18 && ageOf(st, x) <= 20 && single(st, x) && once(st, `ji_${x.id}`) && x.father === st.facs[f].ruler)!;
      const k = bestOf(c);
      return {
        title: '女儿成年', portrait: at(c), with: at(lordOf(st, f)), data: { c: c.id },
        body: `${c.name}已经成年，性情${TEMPER[temperOf(c)].name}，${c.war >= 12 ? '善于骑射' : c.wit >= 14 ? '善于言谈，见识出众' : c.pol >= 14 ? '善于理财，掌管府中用度' : '待人温厚，颇得众心'}。主公须为其安排前程。`,
        options: [
          { id: 'wen', label: '延请名师，教以经史与政务', effects: [`${c.name}谋 +2、政 +2`, '钱 −20'] },
          { id: 'wu', label: '准其从军历练', effects: [`${c.name}统 +2，武 +2，此后可领兵并出任郡守`, '大义 −3，士族好感 −5'], disabled: k < 9 ? '其人无意出仕' : undefined },
          { id: 'jia', label: '为其议婚', effects: ['可在“家室”页为其选择夫家', `${c.name}交情 +5`] },
          { id: 'liu', label: '暂留家中', effects: [`${c.name}交情 +12`] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const c = of(st, ev, 'c'), R0 = lordOf(st, f);
      if (!c) return;
      st.flags[`ji_${c.id}`] = opt;
      const up = (k: 'lead' | 'war' | 'wit' | 'pol') => { c[k] = Math.min(20, c[k] + 2); };
      if (opt === 'wen') { up('wit'); up('pol'); st.facs[f].coin -= 20; feel(st, c, R0, 8, '获准读书'); }
      else if (opt === 'wu') { up('lead'); up('war'); if (!whyServe(st, c.id)) serve(st, c.id); else c.status = 'active'; }
      else feel(st, c, R0, opt === 'liu' ? 12 : 5, opt === 'liu' ? '留居家中' : '婚事受主公关照');
    },
  },
  {
    id: 'hm_jin', repeat: true,
    who: (st) => st.player,
    when: (st, f) => elapsed(st) > 2 && cool(st, 'hm_jin', 9) && rand(st) < 0.1 && !!advice(st, f),
    make: (st, f) => {
      const a = advice(st, f)!, x = a.k === 'city' ? null : char(st, a.x);
      const say = a.k === 'who' ? `${a.name}在宴席上言行有异，应加留意。` : a.k === 'city' ? `身边侍女为${a.name}人，据其家信，当地米价一月之内三度上涨，治安恶化。` : `${a.name}才干出众而长期闲置，应予任用。`;
      return {
        title: '夫人进言', portrait: at(a.w), with: x ? at(x) : undefined, data: { w: a.w.id, k: a.k, x: a.x },
        body: `${a.w.name}向主公进言：${say}`,
        options: [
          { id: 'yes', label: '采纳建言', effects: a.k === 'who' ? [`厚待${a.name}：钱 −25，忠诚 +15`, `${a.w.name}交情 +12`] : a.k === 'city' ? [`开仓平粜：粮 −30，${a.name}民心 +18`, `${a.w.name}交情 +12`] : [`召见${a.name}：忠诚 +12`, `${a.w.name}交情 +12`] },
          { id: 'xiao', label: '不予采纳', effects: [`${a.w.name}交情 −5`] },
          { id: 'no', label: '斥其干预政事', effects: [`${a.w.name}交情 ${temperOf(a.w) === 'gang' || temperOf(a.w) === 'ming' ? '−18' : '−10'}`, '士族好感 +4'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      st.flags.hm_jin = st.turn;
      const w = of(st, ev, 'w'), R0 = lordOf(st, f), F = st.facs[f], k = ev.data!.k, x = String(ev.data!.x);
      if (opt === 'yes') {
        feel(st, w, R0, 12, '建言获采纳');
        if (k === 'who') { F.coin -= 25; loy(char(st, x), 15); } else if (k === 'city') { F.grain -= 30; const c = county(st, x); if (c) c.order = Math.min(100, c.order + 18); } else loy(char(st, x), 12);
      } else if (opt === 'xiao') feel(st, w, R0, -5, '建言未获采纳');
      else { feel(st, w, R0, w && ['gang', 'ming'].includes(temperOf(w)) ? -18 : -10, '当面斥责'); shizu(st, f, 4); }
    },
  },
  {
    id: 'hm_xiong', repeat: true,
    who: (st) => st.player,
    when: (st, f) => cool(st, 'hm_xiong', 16) && rand(st) < 0.07 && !!idleKin(st, f),
    make: (st, f) => {
      const { w, o } = idleKin(st, f)!, rank = o.father === w.id ? '' : char(st, w.father)?.id === o.id ? '父亲' : '兄长';
      return {
        title: '为家人求官', portrait: at(w), with: at(o), data: { w: w.id, o: o.id },
        body: `${w.name}请求主公提拔其${rank || '亲属'}${o.name}，称其任职多年，至今未获晋升。`,
        options: [
          { id: 'yes', label: '授予将军号', effects: [`${o.name}升任：忠诚 +15，长期 +15`, `${w.name}交情 +10`, '名望 −8；部分老将不满'] },
          { id: 'qian', label: '赐予金帛，暂不授官', effects: ['钱 −30', `${o.name}忠诚 +6`] },
          { id: 'no', label: '授官以功绩为准，不予批准', effects: ['大义 +3，将门好感 +6', `${w.name}交情 −12，${o.name}忠诚 −8`] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      st.flags.hm_xiong = st.turn;
      const w = of(st, ev, 'w'), o = of(st, ev, 'o'), R0 = lordOf(st, f), F = st.facs[f];
      if (!w || !o) return;
      if (opt === 'yes') {
        o.titled = true; loy(o, 15); F.prestige = Math.max(0, F.prestige - 8); feel(st, w, R0, 10, '家人获得提拔');
        for (const c of mine(st, f).filter((x) => x.id !== o.id && !x.titled && x.lead + x.war >= 28).slice(0, 2)) { loy(c, -6); feel(st, c, o, -14, '因姻亲晋升'); }
      } else if (opt === 'qian') { F.coin -= 30; loy(o, 6); }
      else { F.legit = Math.min(100, F.legit + 3); const E = F.estates?.jiangmen; if (E) E.app += 6; feel(st, w, R0, -12, '家人未获任用'); loy(o, -8); }
    },
  },
  {
    id: 'hm_qin', repeat: true,
    who: (st) => st.player,
    when: (st, f) => { const t = torn(st, f); return !!t && cool(st, `hm_qin_${t.w.id}`, 16) && rand(st) < 0.5; },
    make: (st, f) => {
      const { w, o } = torn(st, f)!;
      return {
        title: '姻亲交战', portrait: at(w), data: { w: w.id, o },
        body: `本方与${facName(st, o)}交战，${w.name}的娘家在敌方一侧。其请求主公说明日后对其家人的处置。`,
        options: [
          { id: 'he', label: '停战一年', effects: [`与${facName(st, o)}停战 4 季`, '名望 −10，将门好感 −6', `${w.name}交情 +30`] },
          { id: 'bao', label: '承诺保全其家人', effects: [`${w.name}交情 +12`, '日后违背承诺，交情将大幅下降'] },
          { id: 'gui', label: '送其返回娘家', effects: [`${w.name}返回娘家，婚姻解除`, `与${facName(st, o)}好感 +15`] },
          { id: 'leng', label: '拒绝答复', effects: [`${w.name}交情 −25`] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const w = of(st, ev, 'w'), o = String(ev.data!.o), R0 = lordOf(st, f), F = st.facs[f], r = rel(st, f, o);
      if (!w) return;
      st.flags[`hm_qin_${w.id}`] = st.turn;
      if (opt === 'he') { r.war = false; r.score = 0; r.truce = Math.max(r.truce, 4); for (const a of st.armies) if ((a.fac === f && a.order.k === 'attack' && county(st, a.order.to).owner === o) || (a.fac === o && a.order.k === 'attack' && county(st, a.order.to).owner === f)) a.order = { k: 'hold' }; F.prestige = Math.max(0, F.prestige - 10); const E = F.estates?.jiangmen; if (E) E.app -= 6; feel(st, w, R0, 30, '主公为其停战', true); log(st, `${R0.name}因${w.name}之故，与${facName(st, o)}停战`); }
      else if (opt === 'bao') feel(st, w, R0, 12, '承诺保全家人');
      else if (opt === 'gui') { part(st, w, '因两家交战送归娘家'); r.opinion = Math.min(100, r.opinion + 15); log(st, `${w.name}返回娘家`); }
      else feel(st, w, R0, -25, '不顾其家人安危', true);
    },
  },
  {
    id: 'hm_si', repeat: true,
    who: (st) => st.player,
    when: (st, f) => { const r = rivalSons(st, f); return !!r && cool(st, 'hm_si', 20) && rand(st) < 0.12; },
    make: (st, f) => {
      const { a, b, ma, mb } = rivalSons(st, f)!, di = ma.rank === 'wife' ? a : mb.rank === 'wife' ? b : a, shu = di === a ? b : a;
      return {
        title: '嫡庶之争', portrait: at(char(st, di.mother)!), with: at(char(st, shu.mother)!), data: { d: di.id, s: shu.id },
        body: `${char(st, di.mother)!.name}请求立${di.name}为嗣，${char(st, shu.mother)!.name}则为${shu.name}提出同样请求。储位未定，部下已开始各附一方。`,
        options: [
          { id: 'd', label: `立${di.name}，以定名分`, effects: [`${di.name}为储`, '士族好感 +6，大义 +2', `${char(st, shu.mother)!.name}交情 −20`] },
          { id: 's', label: `立${shu.name}，以才为准`, effects: [`${shu.name}为储`, '将门好感 +5，士族好感 −8', `${char(st, di.mother)!.name}交情 −30`] },
          { id: 'hold', label: '子嗣尚幼，暂缓决定', effects: ['两位夫人交情各 −8', '部下继续观望'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      st.flags.hm_si = st.turn;
      const d = of(st, ev, 'd'), s = of(st, ev, 's'), F = st.facs[f], R0 = lordOf(st, f);
      if (!d || !s) return;
      const md = char(st, d.mother), ms = char(st, s.mother);
      if (opt === 'hold') { feel(st, md, R0, -8, '储位久悬未决'); feel(st, ms, R0, -8, '储位久悬未决'); return; }
      const [w, l, mw, ml] = opt === 'd' ? [d, s, md, ms] : [s, d, ms, md];
      F.heir = w.id; feel(st, mw, R0, 20, '其子立为嗣', true); feel(st, ml, R0, opt === 'd' ? -20 : -30, '其子未获立', true); feel(st, l, w, -15, '嗣位被夺', true); bothFeel(st, mw, ml, -15, '争夺嗣位');
      if (opt === 'd') { shizu(st, f, 6); F.legit = Math.min(100, F.legit + 2); } else { shizu(st, f, -8); const E = F.estates?.jiangmen; if (E) E.app += 5; }
      log(st, `${R0.name}立${w.name}为嗣`);
    },
  },
  {
    id: 'hm_du', repeat: true,
    who: (st) => st.player,
    when: (st, f) => cool(st, 'hm_du', 14) && rand(st) < 0.07 && !!jealous(st, f),
    make: (st, f) => {
      const { a, b } = jealous(st, f)!;
      return {
        title: '夫人失和', portrait: at(a), with: at(b), data: { a: a.id, b: b.id },
        body: `${a.name}与${b.name}为一匹蜀锦的归属发生争执，管家请主公裁断。`,
        options: [
          { id: 'a', label: `判给${a.name}`, effects: [`${a.name}交情 +10，${b.name}交情 −12`] },
          { id: 'b', label: `判给${b.name}`, effects: [`${b.name}交情 +10，${a.name}交情 −12`] },
          { id: 'half', label: '改作军旗，两人均不给予', effects: ['全军士气 +3', '两人交情各 −4，彼此关系略有缓和'] },
          { id: 'ban', label: '分别安置，各自管理用度', effects: ['钱 −30', '两人不再因琐事争执'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      st.flags.hm_du = st.turn;
      const a = of(st, ev, 'a'), b = of(st, ev, 'b'), R0 = lordOf(st, f);
      if (opt === 'a' || opt === 'b') { const [w, l] = opt === 'a' ? [a, b] : [b, a]; feel(st, w, R0, 10, '受主公偏爱'); feel(st, l, R0, -12, '主公有所偏袒'); bothFeel(st, a, b, -6, '蜀锦之争'); }
      else if (opt === 'half') { for (const x of st.armies) if (x.fac === f) x.morale = Math.min(100, x.morale + 3); feel(st, a, R0, -4, '以锦制旗'); feel(st, b, R0, -4, '以锦制旗'); bothFeel(st, a, b, 10, '共同不满主公'); }
      else { st.facs[f].coin -= 30; bothFeel(st, a, b, 16, '各居别院'); }
    },
  },
  {
    // 别家来求婚
    id: 'hm_qiu', repeat: true,
    who: (st) => st.player,
    when: (st, f) => cool(st, 'hm_qiu', 10) && rand(st) < 0.1 && !!courter(st, f),
    make: (st, f) => {
      const { girl, man, o } = courter(st, f)!, F = st.facs[o], own = F.ruler === man.id;
      return {
        title: '他国求婚', portrait: at(man), with: at(girl), data: { g: girl.id, m: man.id, o },
        body: `${facName(st, o)}遣使携礼前来，${own ? `${man.name}亲自` : `为${char(st, F.ruler)?.name}之${man.father === F.ruler ? '子' : '弟'}${man.name}`}求娶${kinWord(st, f, girl)}${girl.name}。${girl.name}本人尚未表态。`,
        options: [
          { id: 'yes', label: '应允婚事', effects: [`与${facName(st, o)}结为姻亲，好感 +30`, `${girl.name}嫁往${facName(st, o)}`, '收聘礼：钱 +60'] },
          { id: 'ask', label: '征询其本人意愿', effects: [`若${girl.name}本人同意，效果同上一项`, `她交情 +10`] },
          { id: 'no', label: '婉辞', effects: [`与${facName(st, o)}好感 −8`, `${girl.name}交情 +5`] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      st.flags.hm_qiu = st.turn;
      const g = of(st, ev, 'g'), m = of(st, ev, 'm'), o = String(ev.data!.o), R0 = lordOf(st, f), r = rel(st, f, o);
      if (!g || !m) return;
      let go = opt === 'yes';
      if (opt === 'ask') { feel(st, g, R0, 10, '征询过本人意愿', true); const t = temperOf(g); go = rand(st) < (t === 'gang' || t === 'hao' ? 0.35 : t === 'ming' ? 0.8 : 0.6) + (bestOf(m) - 13) * 0.04; log(st, go ? `${g.name}表示同意` : `${g.name}不愿远嫁`); if (!go) r.opinion -= 6; }
      if (opt === 'no') { r.opinion -= 8; feel(st, g, R0, 5, '婚事未成，留居家中'); }
      if (!go) return;
      tie(st, m, g, mainWife(st, m.id) ? 'con' : 'wife');
      r.kin = true; r.opinion = Math.min(100, r.opinion + 30); st.facs[f].coin += 60;
      if (opt === 'yes') feel(st, g, R0, temperOf(g) === 'gang' ? -10 : 2, '被许配远方');
      log(st, `${g.name}嫁予${facName(st, o)}${m.name}，两家结为姻亲`);
    },
  },
  {
    id: 'hm_sang', repeat: true,
    who: (st) => st.player,
    when: (st, f) => { const R0 = lordOf(st, f); return !!R0 && st.chars.some((c) => c.spouse === R0.id && c.status === 'dead' && once(st, `sang_${c.id}`) && Number(st.flags[`died_${c.id}`] ?? -1) >= st.turn - 2); },
    make: (st, f) => {
      const R0 = lordOf(st, f), c = st.chars.find((x) => x.spouse === R0.id && x.status === 'dead' && once(st, `sang_${x.id}`) && Number(st.flags[`died_${x.id}`] ?? -1) >= st.turn - 2)!;
      const kids = kidsOf(st, R0.id).filter((x) => x.mother === c.id && x.status !== 'dead');
      return {
        title: '悼亡', portrait: at(c), data: { c: c.id },
        body: `${c.name}病逝。${kids.length ? `临终前请求照顾年幼的${kids[0].name}。` : '生前与主公相处和睦。'}葬礼规格由${R0.name}决定。`,
        options: [
          { id: 'hou', label: '以礼厚葬，停止宴乐三月', effects: ['钱 −40', '大义 +5，名望 +4', ...(kids.length ? ['其子女交情 +15'] : [])] },
          { id: 'jian', label: '遵其遗愿，从简安葬', effects: ['士族好感 +5'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const c = of(st, ev, 'c'), F = st.facs[f], R0 = lordOf(st, f);
      if (!c) return;
      st.flags[`sang_${c.id}`] = st.turn;
      if (opt === 'hou') { F.coin -= 40; F.legit = Math.min(100, F.legit + 5); F.prestige += 4; for (const k of kidsOf(st, R0.id)) if (k.mother === c.id) feel(st, k, R0, 15, '厚葬其母', true); } else shizu(st, f, 5);
      tale(st, R0, `丧${c.name}`);
    },
  },
  {
    // 夫人登城：赵昂之妻、孙翊之妻都有这样的事
    id: 'hm_cheng', repeat: true,
    who: (st) => st.player,
    when: (st, f) => cool(st, 'hm_cheng', 12) && !!holdout(st, f),
    make: (st, f) => {
      const { w, c, e } = holdout(st, f)!;
      return {
        title: '夫人登城', portrait: at(w), data: { w: w.id, c: c.id },
        body: `主公领兵在外，${facName(st, e)}围攻${c.name}。${w.name}披甲登城，亲自为守军运送箭矢，拒绝出城避难。`,
        options: [
          { id: 'tuo', label: '委托夫人主持守城', effects: [`${c.name}城防加强：围城进度减少三成`, `${w.name}交情 +15，名望 +4`] },
          { id: 'san', label: '动用府库犒赏守军', effects: ['钱 −50', `${c.name}围城进度减半，民心 +12`], disabled: st.facs[f].coin < 50 ? '钱不足' : undefined },
          { id: 'bi', label: '派精锐护送夫人出城', effects: [`${w.name}交情 +6`, `${c.name}民心 −12`] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      st.flags.hm_cheng = st.turn;
      const w = of(st, ev, 'w'), c = county(st, String(ev.data?.c)), F = st.facs[f], R0 = lordOf(st, f);
      if (!c) return;
      const ease = (v: number) => { if (c.siege) c.siege.p = Math.max(0.02, c.siege.p - v); };
      if (opt === 'tuo') { ease(0.3); F.prestige += 4; feel(st, w, R0, 15, '受托主持守城', true); if (w) tale(st, w, `${c.name}被围，披甲登城`); }
      else if (opt === 'san') { F.coin -= 50; ease(0.5); c.order = Math.min(100, c.order + 12); }
      else { feel(st, w, R0, 6, '被护送出城'); c.order = Math.max(0, c.order - 12); }
    },
  },
  {
    // 破城得眷：灭了一家，那家的女眷如何安置
    id: 'hm_juan', repeat: true,
    who: (st) => st.player,
    when: (st, f) => !!fallen(st, f),
    make: (st, f) => {
      const w = fallen(st, f)!, man = char(st, String(w.wedTo ?? '')) ?? char(st, String(st.flags[`late_${w.id}`] ?? ''));
      return {
        title: '城破之后', portrait: at(w), data: { w: w.id },
        body: `城中秩序恢复后，士兵在内府发现${w.name}${w.house ? `，出自${w.house}` : ''}，${man ? `其为${man.name}的家眷，` : ''}请主公决定如何安置。`,
        options: [
          { id: 'song', label: '以礼送归本家', effects: ['大义 +5，士族好感 +6', '名望 +4'] },
          { id: 'yang', label: '拨给宅第衣食，安置于城中', effects: [`${w.name}留居治下，此后可议婚`, `${w.name}交情 +15`] },
          { id: 'jiang', label: '许配予有功将领', effects: ['战功最高的未婚将领忠诚 +20', `${w.name}交情 −15，士族好感 −6`], disabled: groomFor(st, f, w) ? undefined : '部下没有合适人选' },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const w = of(st, ev, 'w'), F = st.facs[f], R0 = lordOf(st, f);
      if (!w) return;
      st.flags[`juan_${w.id}`] = st.turn;
      w.kinFac = undefined;
      if (opt === 'song') { F.legit = Math.min(100, F.legit + 5); F.prestige += 4; shizu(st, f, 6); w.fac = 'none'; w.loc = w.hint ?? F.capital; feel(st, w, R0, 20, '城破后以礼相待', true); }
      else if (opt === 'yang') { w.fac = f; w.kinOf = undefined; feel(st, w, R0, 15, '城破后妥善安置'); }
      else { const g = groomFor(st, f, w); if (g) { tie(st, g, w, 'wife'); loy(g, 20); feel(st, g, R0, 18, '与名门结亲', true); } feel(st, w, R0, -15, '被许配为赏'); shizu(st, f, -6); }
    },
  },
  {
    // 文姬归汉
    id: 'hm_wenji',
    who: (st) => { const c = char(st, 'caiyan'); return c && c.fac === 'xiongnu' && c.status === 'home' && alive(st, st.player) && !st.facs[st.player].court ? st.player : null; },
    when: (st, f) => elapsed(st) > 4 && !atWar(st, f, 'xiongnu') && (borders(st, f, 'xiongnu') || rel(st, f, 'xiongnu').opinion >= 10 || st.facs.xiongnu?.overlord === f) && st.facs[f].coin >= 60 && rand(st) < 0.08,
    make: (st, f) => ({
      title: '文姬归汉', portrait: at(char(st, 'caiyan')!), data: {},
      body: `蔡邕之女蔡琰在战乱中流落南匈奴，居留十二年，已生二子。${lordOf(st, f).name}念蔡邕无嗣，有意将其赎回。南匈奴同意以金璧交换，但要求留下其子。`,
      options: [
        { id: 'shu', label: '遣使以金璧赎回', effects: ['钱 −60', '蔡琰归来，留居治下，此后可议婚', '名望 +12，士族好感 +12，学 +40'] },
        { id: 'zi', label: '连同二子一并赎回', effects: ['钱 −160', '同上，蔡琰交情 +40', '南匈奴好感 −10'], disabled: st.facs[f].coin < 160 ? '钱不足' : undefined },
        { id: 'no', label: '不予赎回，维持现状', effects: ['士族好感 −6'] },
      ],
    }),
    apply: (st, f, opt) => {
      const c = char(st, 'caiyan')!, F = st.facs[f], R0 = lordOf(st, f);
      if (opt === 'no') { shizu(st, f, -6); return; }
      F.coin -= opt === 'zi' ? 160 : 60; F.prestige += 12; F.sci += 40; shizu(st, f, 12);
      c.spouse = undefined; c.rank = undefined; c.fac = f; c.note = '自南匈奴归汉，能默写亡父藏书四百余篇';
      feel(st, c, R0, opt === 'zi' ? 60 : 30, opt === 'zi' ? '母子一同赎回' : '被赎回归汉', true);
      if (opt === 'zi') rel(st, f, 'xiongnu').opinion -= 10;
      tale(st, c, '自南匈奴归汉'); log(st, `${R0.name}以金璧自南匈奴赎回蔡琰`);
    },
  },
  // ———————— 帐下 ————————
  {
    id: 'rq_gong', repeat: true,
    who: (st) => st.player,
    when: (st, f) => cool(st, 'rq_gong', 8) && (st.report?.battles ?? []).some((b) => (b.att.fac === f && b.d > 0) || (b.def.fac === f && b.d < 0)) && rand(st) < 0.16 && !!pairUp(st, f),
    make: (st, f) => {
      const [a, b] = pairUp(st, f)!;
      return {
        title: '两将争功', portrait: at(a), with: at(b), data: { a: a.id, b: b.id },
        body: `日前破敌，${a.name}与${b.name}均称本部率先登城，双方各有部属作证，首功归属未定。`,
        options: [
          { id: 'a', label: `记${a.name}首功`, effects: [`${a.name}忠诚 +12`, `${b.name}忠诚 −12，对${a.name}怀有怨恨`] },
          { id: 'b', label: `记${b.name}首功`, effects: [`${b.name}忠诚 +12`, `${a.name}忠诚 −12，对${b.name}怀有怨恨`] },
          { id: 'both', label: '两人同记首功', effects: ['钱 −50', '两人忠诚各 +4'] },
          { id: 'men', label: '首功归于先登阵亡的士卒，抚恤其家属', effects: ['钱 −30', '全军士气 +6，大义 +2', '两人放弃争执，关系缓和'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      st.flags.rq_gong = st.turn;
      const a = of(st, ev, 'a'), b = of(st, ev, 'b'), F = st.facs[f], R0 = lordOf(st, f);
      if (!a || !b) return;
      st.flags[`zg_${[a.id, b.id].sort().join('_')}`] = st.turn;
      if (opt === 'a' || opt === 'b') { const [w, l] = opt === 'a' ? [a, b] : [b, a]; loy(w, 12); loy(l, -12); feel(st, l, w, -30, '争夺军功', true); feel(st, w, R0, 10, '记为首功'); feel(st, l, R0, -10, '赏罚不公'); }
      else if (opt === 'both') { F.coin -= 50; loy(a, 4); loy(b, 4); }
      else { F.coin -= 30; F.legit = Math.min(100, F.legit + 2); for (const x of st.armies) if (x.fac === f) x.morale = Math.min(100, x.morale + 6); bothFeel(st, a, b, 20, '共同放弃争功'); }
    },
  },
  {
    id: 'rq_jiu', repeat: true,
    who: (st) => st.player,
    when: (st, f) => { const F = st.facs[f]; return F.feast !== undefined && st.turn - F.feast <= 1 && cool(st, 'rq_jiu', 10) && rand(st) < 0.35 && mine(st, f).filter((c) => ['hao', 'ming', 'tan'].includes(temperOf(c)) && c.war >= 12).length > 0 && mine(st, f).some((c) => c.pol + c.wit >= 28); },
    make: (st, f) => {
      const L = mine(st, f), a = L.filter((c) => ['hao', 'ming', 'tan'].includes(temperOf(c)) && c.war >= 12)[Math.floor(rand(st) * 3) % L.filter((c) => ['hao', 'ming', 'tan'].includes(temperOf(c)) && c.war >= 12).length];
      const b = L.filter((c) => c.pol + c.wit >= 28 && c.id !== a.id)[0] ?? L.find((c) => c.id !== a.id)!;
      return {
        title: '席上失言', portrait: at(a), with: at(b), data: { a: a.id, b: b.id },
        body: `宴席间，${a.name}酒后指责${b.name}等文官坐享武将攻城之功。${b.name}当即告退。`,
        options: [
          { id: 'fa', label: `令${a.name}闭门思过，并向${b.name}登门致歉`, effects: [`${b.name}忠诚 +12，交情 +12`, `${a.name}忠诚 −8`, '士族好感 +5'] },
          { id: 'he', label: '居中调解，命两人共饮', effects: ['五成可能：两人和解', '五成可能：双方怀怨'] },
          { id: 'zui', label: '视为酒后失言，不予追究', effects: [`${b.name}忠诚 −10，记恨${a.name}`, `${a.name}忠诚 +4`] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      st.flags.rq_jiu = st.turn;
      const a = of(st, ev, 'a'), b = of(st, ev, 'b'), R0 = lordOf(st, f);
      if (!a || !b) return;
      if (opt === 'fa') { loy(b, 12); feel(st, b, R0, 12, '登门致歉'); loy(a, -8); shizu(st, f, 5); }
      else if (opt === 'he') { if (rand(st) < 0.5) { bothFeel(st, a, b, 30, '宴席和解', true); log(st, `${a.name}与${b.name}在席间和解`); } else { bothFeel(st, a, b, -18, '席上之辱'); loy(b, -5); } }
      else { loy(b, -10); loy(a, 4); feel(st, b, a, -28, '当众受辱', true); feel(st, b, R0, -8, '纵容武将'); }
    },
  },
  {
    id: 'rq_shu', repeat: true,
    who: (st) => st.player,
    when: (st, f) => cool(st, 'rq_shu', 8) && rand(st) < 0.12 && !!oldFriend(st, f),
    make: (st, f) => {
      const { a, b } = oldFriend(st, f)!;
      return {
        title: '故人来书', portrait: at(a), with: at(b), data: { a: a.id, b: b.id },
        body: `${a.name}呈交一封未拆的书信。来信者为其故交${b.name}，现在${facName(st, b.fac)}任职。信中未涉军事，但流露出对现状的不满。`,
        options: [
          { id: 'zhao', label: `由${a.name}回信，劝其来投`, effects: [`${Math.round(Math.max(0.1, Math.min(0.75, 0.35 + (60 - b.loyalty) / 100)) * 100)}% 机会：${b.name}来投`, `若失败，与${facName(st, b.fac)}好感 −8`] },
          { id: 'hui', label: '归还原信，由其自行回复', effects: [`${a.name}忠诚 +10，交情 +12`] },
          { id: 'cha', label: `扣留信件，暗中调查${a.name}`, effects: [`${a.name}忠诚 −12`, '可能查获把柄'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      st.flags.rq_shu = st.turn;
      const a = of(st, ev, 'a'), b = of(st, ev, 'b'), R0 = lordOf(st, f);
      if (!a || !b) return;
      st.flags[`jy_${b.id}`] = st.turn;
      if (opt === 'zhao') {
        const from = b.fac;
        if (b.status === 'active' && rand(st) < Math.max(0.1, Math.min(0.75, 0.35 + (60 - b.loyalty) / 100))) { defect(st, b.id, f); b.loyalty = 65; bothFeel(st, a, b, 15, '因故交来信而投奔'); tale(st, b, `应${a.name}之邀前来投奔`); log(st, `${b.name}应${a.name}之邀，离开${facName(st, from)}前来投奔`); }
        else if (alive(st, from)) { rel(st, f, from).opinion -= 8; log(st, `${b.name}回信婉拒`); }
      } else if (opt === 'hui') { loy(a, 10); feel(st, a, R0, 12, '获主公信任', true); }
      else { loy(a, -12); feel(st, a, R0, -15, '被疑私通外敌'); const s = secretOf(a); if (s) { a.grip = { by: f, k: s, t: st.turn }; log(st, `查实${a.name}${SECRETS[s].name}`); } else a.clean = true; }
    },
  },
  {
    id: 'rq_gao', repeat: true,
    who: (st) => st.player,
    when: (st, f) => elapsed(st) > 3 && cool(st, 'rq_gao', 12) && rand(st) < 0.07 && mine(st, f).some((c) => secretOf(c) && !c.grip && !c.clean),
    make: (st, f) => {
      const c = mine(st, f).filter((x) => secretOf(x) && !x.grip && !x.clean).sort((a, b) => bestOf(b) - bestOf(a))[0], s = secretOf(c)!;
      return {
        title: '夜半叩门', portrait: at(c), data: { c: c.id },
        body: `${c.name}门下一名被逐的宾客深夜求见，愿出售其旧主的罪证，文书首行写有“${SECRETS[s].name}”。`,
        options: [
          { id: 'mai', label: '买下罪证', effects: ['钱 −25', `取得${c.name}的把柄，可在人物页使用`] },
          { id: 'shao', label: '当场焚毁，逐走来人', effects: [`若${c.name}得知此事，交情 +25`, '大义 +2'] },
          { id: 'wen', label: `将文书交给${c.name}`, effects: [`对方欠下一份人情，忠诚 +10`, '对方亦可能因此不安'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      st.flags.rq_gao = st.turn;
      const c = of(st, ev, 'c'), R0 = lordOf(st, f), F = st.facs[f];
      if (!c) return;
      if (opt === 'mai') { F.coin -= 25; c.grip = { by: f, k: secretOf(c) ?? 'tanmo', t: st.turn }; return; }
      c.clean = true;
      if (opt === 'shao') { F.legit = Math.min(100, F.legit + 2); feel(st, c, R0, 25, '焚毁文书，不予追究', true); return; }
      owe(st, c, R0, '交还罪证'); loy(c, 10); if (rand(st) < 0.35) feel(st, c, R0, -15, '主公知其隐情'); else feel(st, c, R0, 15, '交还罪证');
    },
  },
  {
    // 有人来讨人情：欠下的总要还
    id: 'rq_huan', repeat: true,
    who: (st) => st.player,
    when: (st, f) => { const R0 = lordOf(st, f); return cool(st, 'rq_huan', 6) && !!R0?.owes?.some((d) => { const c = char(st, d.to); return c && c.status === 'active' && c.fac === f && st.turn - d.t >= 3; }) && rand(st) < 0.14; },
    make: (st, f) => {
      const R0 = lordOf(st, f), d = R0.owes!.find((x) => { const c = char(st, x.to); return c && c.status === 'active' && c.fac === f && st.turn - x.t >= 3; })!, c = char(st, d.to)!;
      const want = !c.titled ? 'feng' : 'qian';
      return {
        title: '偿还人情', portrait: at(c), data: { c: c.id, want },
        body: `${c.name}求见，提及主公昔日所欠人情（${d.why}），因${want === 'feng' ? '老母年高，希望其子获授官职' : '家乡遭受水灾，宗族百余口缺粮'}，请求相助。`,
        options: [
          { id: 'yes', label: want === 'feng' ? '授予将军号' : '开库资助', effects: [want === 'feng' ? `名望 −10，${c.name}加官` : '钱 −60', `${c.name}忠诚 +15，人情就此抵消`] },
          { id: 'half', label: '暂缓答复', effects: [`${c.name}忠诚 −5`, '人情仍未偿还'] },
          { id: 'no', label: '以公私有别为由拒绝', effects: [`${c.name}交情 −30`, '大义 +2；性情重义的部下不满'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      st.flags.rq_huan = st.turn;
      const c = of(st, ev, 'c'), R0 = lordOf(st, f), F = st.facs[f];
      if (!c) return;
      if (opt === 'yes') { if (ev.data!.want === 'feng') { F.prestige = Math.max(0, F.prestige - 10); c.titled = true; } else F.coin -= 60; loy(c, 15); feel(st, c, R0, 15, '有恩必报', true); repay(R0, c.id); }
      else if (opt === 'half') loy(c, -5);
      else { feel(st, c, R0, -30, '忘恩负义', true); loy(c, -15); repay(R0, c.id); F.legit = Math.min(100, F.legit + 2); for (const x of mine(st, f)) if (temperOf(x) === 'yi' && x.id !== c.id) feel(st, x, R0, -8, '得知其事'); }
    },
  },
  {
    id: 'rq_bing', repeat: true,
    who: (st) => st.player,
    when: (st, f) => cool(st, 'rq_bing', 10) && rand(st) < 0.07 && mine(st, f).some((c) => ageOf(st, c) >= 40 && bestOf(c) >= 14),
    make: (st, f) => {
      const L = mine(st, f).filter((c) => ageOf(st, c) >= 40 && bestOf(c) >= 14), c = L[Math.floor(rand(st) * L.length)];
      return {
        title: '抱病视事', portrait: at(c), data: { c: c.id },
        body: `${c.name}患病半月，仍每日理事，昨夜昏倒于案前，其家人方才上报。`,
        options: [
          { id: 'qin', label: '亲往探视', effects: [`${c.name}交情 +25，忠诚 +12`, '性情重义的部下忠诚 +3'] },
          { id: 'yi', label: '遍寻名医', effects: ['钱 −40', `${c.name}寿命可能延长两年，忠诚 +8`] },
          { id: 'xie', label: '准其休养', effects: [`${c.name}忠诚 −4`] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      st.flags.rq_bing = st.turn;
      const c = of(st, ev, 'c'), R0 = lordOf(st, f);
      if (!c) return;
      if (opt === 'qin') { feel(st, c, R0, 25, '主公亲往探病', true); loy(c, 12); for (const x of mine(st, f)) if (temperOf(x) === 'yi') loy(x, 3); tale(st, c, `患病期间，${R0.name}亲往探视`); }
      else if (opt === 'yi') { st.facs[f].coin -= 40; c.dies += 2; loy(c, 8); feel(st, c, R0, 10, '主公延医诊治'); }
      else loy(c, -4);
    },
  },
  {
    // 知交同请：合得来的两个人想在一处做事
    id: 'rq_zhi', repeat: true,
    who: (st) => st.player,
    when: (st, f) => cool(st, 'rq_zhi', 10) && rand(st) < 0.08 && mine(st, f).some((c) => circle(st, c, 1).good.some((x) => x.v >= 40 && x.c.status === 'active' && x.c.fac === f && x.c.id !== st.facs[f].ruler && once(st, `zj_${[c.id, x.c.id].sort().join('_')}`))),
    make: (st, f) => {
      const a = mine(st, f).find((c) => circle(st, c, 1).good.some((x) => x.v >= 40 && x.c.status === 'active' && x.c.fac === f && x.c.id !== st.facs[f].ruler && once(st, `zj_${[c.id, x.c.id].sort().join('_')}`)))!;
      const b = circle(st, a, 1).good.find((x) => x.v >= 40)!.c;
      return {
        title: '知己', portrait: at(a), with: at(b), data: { a: a.id, b: b.id },
        body: `${a.name}与${b.name}近来交往密切，日间共事，夜间论兵。群臣或予称许，或担心两人结党。`,
        options: [
          { id: 'mei', label: '予以嘉许，赐酒', effects: ['两人忠诚各 +8，彼此交情 +15'] },
          { id: 'san', label: '分置两地，以防结党', effects: ['两人忠诚各 −8', '宗亲外戚好感 +4'] },
          { id: 'ru', label: '主公一同参与', effects: ['两人与主公交情各 +15'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      st.flags.rq_zhi = st.turn;
      const a = of(st, ev, 'a'), b = of(st, ev, 'b'), R0 = lordOf(st, f);
      if (!a || !b) return;
      st.flags[`zj_${[a.id, b.id].sort().join('_')}`] = st.turn;
      if (opt === 'mei') { loy(a, 8); loy(b, 8); bothFeel(st, a, b, 15, '主公赐酒'); }
      else if (opt === 'san') { loy(a, -8); loy(b, -8); feel(st, a, R0, -8, '被分置两地'); feel(st, b, R0, -8, '被分置两地'); const E = st.facs[f].estates?.waiqi; if (E) E.app += 4; }
      else { feel(st, a, R0, 15, '同席夜谈'); feel(st, b, R0, 15, '同席夜谈'); }
    },
  },
];
/** 刚灭掉的一家里，无主可依的女眷 */
function fallen(st: GameState, f: FacId): Character | undefined {
  return st.chars.find((c) => c.sex === 'f' && c.status === 'home' && !c.spouse && ageOf(st, c) >= 18 && ageOf(st, c) <= 45 && Number(st.flags[`fell_${c.id}`] ?? -9) >= st.turn - 3 && st.flags[`fellby_${c.id}`] === f && once(st, `juan_${c.id}`));
}
const groomFor = (st: GameState, f: FacId, w: Character) => mine(st, f).filter((c) => !isF(c) && single(st, c) && ageOf(st, c) >= 20 && Math.abs(ageOf(st, c) - ageOf(st, w)) <= 15).sort((a, b) => b.lead + b.war - a.lead - a.war)[0];

// ———————— 过日子：媒人回话、来往有了结果 ————————
export interface HomeNote { text: string; note?: string; ok: boolean; big: boolean }
/** 每天看一眼：说媒的有没有回话，正办着的事有没有结果。大事另出一张卡 */
export function households(st: GameState, now: number): HomeNote[] {
  const f = st.player, out: HomeNote[] = [];
  for (const e of suitTick(st, f, now)) {
    if (!e.ok || !e.c) { out.push({ text: e.text, ok: false, big: true }); continue; }
    const x = char(st, e.c.ch.id)!, [man, woman] = isF(e.who) ? [x, e.who] : [e.who, x];
    out.push({ text: e.text, ok: true, big: false });
    if (myKin(st, f).some((c) => c.id === e.who.id)) weddingEvent(st, man, woman, e.s.rank === 'wife');
  }
  for (const e of deedTick(st, f, now)) out.push({ text: e.text, note: e.note, ok: e.ok, big: !!e.big });
  return out;
}

// ———————— 帐下日常：谁和谁走近了，谁和谁翻了脸 ————————
const GOOD = ['一同巡营', '病中送药', '代为请功', '雪夜共食', '席间代为解围', '彻夜共拟军书', '互赠佩刀'];
const BAD = ['争夺良马', '酒后失和', '背后议论为对方所知', '调粮延误', '争论席次', '意见不合', '借书不还'];
/** 每季：同僚之间的小事。玩家家里两三对，别家偶尔一对 */
export function campLife(st: GameState, battles: BattleReport[] = []) {
  // 并肩打过胜仗的
  for (const b of battles) {
    const S = b.d > 0 ? b.att : b.def, gens = [...new Set(S.armies.map((id) => st.armies.find((a) => a.id === id)?.gen))].map((id) => char(st, id)).filter((c): c is Character => !!c && c.fac === S.fac);
    for (let i = 0; i < gens.length && i < 4; i++) for (let j = i + 1; j < gens.length && j < 4; j++) bothFeel(st, gens[i], gens[j], 6, '并肩破敌');
  }
  for (const F of Object.values(st.facs)) {
    if (!F.alive || (F.id !== st.player && rand(st) > 0.25)) continue;
    const L = mine(st, F.id);
    if (L.length < 2) continue;
    const n = F.id === st.player ? Math.min(3, Math.ceil(L.length / 6)) : 1;
    for (let i = 0; i < n; i++) {
      const a = L[Math.floor(rand(st) * L.length)], b = L[Math.floor(rand(st) * L.length)];
      if (a === b) continue;
      const v = liking(st, a, b), p = Math.max(0.15, Math.min(0.85, 0.5 + v / 120)), good = rand(st) < p, w = (good ? GOOD : BAD)[Math.floor(rand(st) * 7)];
      const was = v;
      bothFeel(st, a, b, good ? 8 + rand(st) * 8 : -8 - rand(st) * 8, w);
      if (F.id !== st.player) continue;
      const now = liking(st, a, b);
      if (was < 40 && now >= 40) { tale(st, a, `与${b.name}引为知交`); tale(st, b, `与${a.name}引为知交`); log(st, `${a.name}与${b.name}引为知交`); }
      if (was > -40 && now <= -40) { tale(st, a, `与${b.name}结怨`); tale(st, b, `与${a.name}结怨`); log(st, `${a.name}与${b.name}结怨，不再往来`); }
    }
  }
}
