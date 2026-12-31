// 包围网到了玩家头上的几件事：四邻结网防我、共讨将至、和约怎么定；邀我入网、盟主传檄、小国来附。
// 网怎么结、怎么打、怎么收场都在 realm/league.ts，这里只管把话说给玩家听、照所选的去办。
import { strange } from '../../data/tribes';
import { armiesOf } from '../core/armies';
import type { FacId, GameState, Net } from '../core/types';
import { cheng, hz } from '../core/units';
import { atWar, countiesOf, county, facName, log, rand, rel } from '../core/util';
import { alive, type EventDef, makeWar, mergeInto } from '../world/evkit';
import { borders } from '../world/facts';
import { neighbors } from '../world/map';
import { addBuff } from '../world/mods';
import { alarm, extent, netOn, netWith, sway, waryOf } from '../world/wary';
import { transfer } from '../realm/factions';
import { backGain, cessions, enter, fight, fighters, giveBack, homesOf, leave, NET, quit, settle, standing, weak, whyEnter } from '../realm/league';
import { makeVassal } from '../realm/liege';
import { type Card, cd, fame, free, GR, legit, like, M, mark, notice, rulerOf } from './kit';
import { clamp, poor } from './tribe_tales';

const names = (st: GameState, L: FacId[]) => L.map((o) => facName(st, o)).join('、');
const headName = (st: GameState, n: Net) => rulerOf(st, n.head)?.name;
/** 防着玩家的那张网 */
const mine = (st: GameState) => netOn(st, st.player);
/** 占着谁的故土最多、归还几处就能让它退网：挑最便宜的一家 */
function redeem(st: GameState, f: FacId, by: FacId[]) {
  return by.flatMap((o) => { const L = homesOf(st, f, o).slice(0, 3); return L.length ? [{ o, L, left: waryOf(st, f, o) - L.reduce((s, c) => s + backGain(c), 0) }] : []; }).sort((a, b) => a.left - b.left)[0];
}
/** 最肯收钱的一家：戒心最浅、交情最好 */
const loosest = (st: GameState, f: FacId, by: FacId[]) => [...by].sort((a, b) => waryOf(st, f, a) - rel(st, f, a).opinion * 0.3 - (waryOf(st, f, b) - rel(st, f, b).opinion * 0.3))[0];
/** 入网的几家里，打得赢又挨着的，拿它一两处边城 */
function spoils(st: GameState, f: FacId, L: FacId[], most = 3) {
  const out: { id: string; from: FacId }[] = [];
  for (const o of [...L].sort((a, b) => rel(st, f, a).opinion - rel(st, f, b).opinion)) for (const c of countiesOf(st, o)) {
    if (out.length >= most) return out;
    if (c.id !== st.facs[o].capital && countiesOf(st, o).length > 3 && neighbors(c.id).some((x) => county(st, x).owner === f) && out.filter((x) => x.from === o).length < 2) out.push({ id: c.id, from: o });
  }
  return out;
}
/** 眼下可以请玩家入的网 */
const invite = (st: GameState): Net | undefined => st.nets?.find((n) => n.on !== st.player && n.war === undefined && st.turn - (n.ask ?? -99) >= 12 && borders(st, st.player, n.on) && !whyEnter(st, st.player, n));
/** 玩家身在网中，网里已经动手，还没有来问过 */
const called = (st: GameState): Net | undefined => { const n = netWith(st, st.player); return n && n.war !== undefined && !atWar(st, st.player, n.on) && st.flags.net_xi !== `${n.on}|${n.war}` ? n : undefined; };

export const NET_TALES: EventDef[] = [
  {
    id: 'net_jie', repeat: true,
    who: (st) => { const n = mine(st); return n && !n.told && n.war === undefined ? st.player : null; },
    when: () => true,
    make: (st, f): Card => {
      const n = mine(st)!, a = M(st, f, 0.8), b = M(st, f, 0.6), x = redeem(st, f, n.by), w = loosest(st, f, n.by), p = clamp(0.75 + (rel(st, f, w).opinion - waryOf(st, f, w) + 50) / 200, 0.35, 0.9);
      n.told = true;
      return {
        title: '四邻结网', portrait: headName(st, n), data: { a, b, w, p, o: x?.o ?? '', ids: x?.L.map((c) => c.id).join(',') ?? '' },
        body: `${names(st, n.by)}会盟于边境，约定其中一方受到攻击，其余各方一同应战，并推${facName(st, n.head)}为盟主。盟书称，本方疆界连年外移，四邻均不自安。`,
        options: [
          { id: 'shi', label: '遣使分赴各方解释', effects: [`钱 −${a}，名望 −8`, '各方戒心 −12'], disabled: poor(st, f, a) },
          { id: 'huan', label: x ? `归还${facName(st, x.o)}故土` : '归还他方故土', effects: x ? [`让出${x.L.map((c) => c.name).join('、')}`, `${facName(st, x.o)}退出包围网，好感 +25`, '大义 +4'] : [], disabled: x ? undefined : '本方未占有各方故土' },
          { id: 'mi', label: `以厚礼结交${facName(st, w)}`, effects: [`钱 −${b}`, `${cheng(p)}把握：${facName(st, w)}退出包围网，两年内不再参与`], disabled: poor(st, f, b) },
          { id: 'bei', label: '增修城防，静观其变', effects: ['两年内守备战力 +10%，城中守备 +20%', '各城民心 −2'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const n = mine(st), F = st.facs[f];
      if (opt === 'shi') { F.coin -= Number(ev.data?.a); fame(st, f, -8); for (const o of n?.by ?? []) sway(st, f, o, -12); return; }
      if (opt === 'huan') {
        const o = String(ev.data?.o);
        for (const id of String(ev.data?.ids).split(',')) if (id && county(st, id).owner === f) giveBack(st, f, id);
        if (alive(st, o)) { like(st, f, o, 10); if (n?.by.includes(o)) quit(st, n, o, NET.aloof); }
        legit(st, f, 2);
        return;
      }
      if (opt === 'mi') {
        const w = String(ev.data?.w);
        F.coin -= Number(ev.data?.b);
        if (!alive(st, w)) return;
        st.facs[w].coin += Number(ev.data?.b);
        if (rand(st) < Number(ev.data?.p)) { like(st, f, w, 20); sway(st, f, w, -15); if (n?.by.includes(w)) quit(st, n, w, NET.aloof); notice(st, `${facName(st, w)}退出盟约`, `${facName(st, w)}以国中多事为由，向盟主送还盟书，边境驻军随后撤回。`, rulerOf(st, w)?.name); }
        else { like(st, f, w, 5); notice(st, '受礼而不退盟', `${facName(st, w)}收下礼物，答称盟约既定，不便单独退出。`, rulerOf(st, w)?.name); }
        return;
      }
      addBuff(st, F, 'net_bei', '增修城防', { def: 0.1, garrison: 0.2 }, 8);
      for (const c of countiesOf(st, f)) c.order = Math.max(0, c.order - 2);
    },
    ai: () => 'bei',
  },
  {
    id: 'net_warn', repeat: true,
    who: (st) => (mine(st)?.warn !== undefined ? st.player : null),
    when: (st) => cd(st, 'net_warn', 6),
    make: (st, f): Card => {
      const n = mine(st)!, g = GR(st, f, 0.6), a = M(st, f, 1), L = cessions(st, { ...n, war: st.turn, had: countiesOf(st, f).length, by: n.by }, n.by), h = facName(st, n.head), p = clamp(0.55 + (rel(st, f, n.head).opinion - waryOf(st, f, n.head) + 60) / 220, 0.2, 0.8);
      mark(st, 'net_warn');
      return {
        title: '各方传檄共讨', soon: true, portrait: headName(st, n), data: { g, a, p, h: n.head, ids: L.map((x) => `${x.c.id}:${x.to}`).join(',') },
        body: `${h}传檄四方，列举本方历年所取之地，约${names(st, n.by.filter((x) => x !== n.head))}于下季同时出兵。边境各城报告，对方正在增筑营垒，囤积粮草。`,
        options: [
          { id: 'shou', label: '坚壁清野，据城固守', effects: [`粮 −${g}`, '两年半内守备战力 +15%，城中守备 +30%'], disabled: st.facs[f].grain < g ? '粮不足' : undefined },
          { id: 'xian', label: '乘其未集，先行出兵', effects: [`即刻与${names(st, n.by)}开战`, '对方援兵须至下季方能集结', '全军士气 +10，一年半内进攻战力 +10%', '大义 −4'] },
          { id: 'ge', label: '让出边城，请求罢兵', effects: L.length ? [`让出${L.map((x) => x.c.name).join('、')}`, '各方戒心 −25，罢兵不出', '名望 −15'] : [], disabled: L.length ? undefined : '边境无可让之城' },
          { id: 'li', label: `离间盟主${h}`, effects: [`钱 −${a}`, `${cheng(p)}把握：${h}退出盟约，各方改推盟主，出兵延后一年`], disabled: poor(st, f, a) },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const n = mine(st), F = st.facs[f];
      if (opt === 'shou') { F.grain -= Number(ev.data?.g); addBuff(st, F, 'gd_bi', '坚壁清野', { def: 0.15, garrison: 0.3 }, 10); return; }
      if (!n) return;
      if (opt === 'xian') {
        legit(st, f, -4);
        for (const m of armiesOf(st, f)) m.morale = Math.min(100, m.morale + 10);
        addBuff(st, F, 'gd_xian', '先发制人', { att: 0.1 }, 6);
        n.war = st.turn; n.had = countiesOf(st, f).length; n.warn = undefined; n.call = true;
        for (const o of n.by) makeWar(st, f, o);
        log(st, `${F.name}先行出兵，迎击${names(st, n.by)}`);
        return;
      }
      if (opt === 'ge') {
        for (const x of String(ev.data?.ids).split(',')) {
          const [id, to] = x.split(':'), c = id ? county(st, id) : undefined;
          if (!c || c.owner !== f || !alive(st, to)) continue;
          const core = c.core;
          transfer(st, id, to); if (core !== to) c.core = core;
        }
        fame(st, f, -15);
        for (const o of n.by) { sway(st, f, o, -25); like(st, f, o, 10); }
        n.warn = undefined; n.t = st.turn;
        return;
      }
      F.coin -= Number(ev.data?.a);
      const h = String(ev.data?.h);
      if (rand(st) < Number(ev.data?.p) && n.by.includes(h)) { quit(st, n, h, NET.aloof); n.warn = undefined; n.t = st.turn + 2; notice(st, '盟主易人', `${facName(st, h)}与其余各方因出兵先后、分地多寡相争，率部还境。各方另推${n.by.length ? facName(st, n.head) : '他人'}主盟，出兵之期延后。`, rulerOf(st, h)?.name); }
      else notice(st, '离间未成', `${facName(st, h)}将来使所携书信公示各方，出兵之期不改。`, rulerOf(st, h)?.name);
    },
    ai: () => 'shou',
  },
  {
    id: 'net_he', repeat: true,
    who: (st) => (mine(st)?.end ? st.player : null),
    when: (st) => cd(st, 'net_he', 3),
    make: (st, f): Card => {
      const n = mine(st)!, end = n.end!, L = fighters(st, n), who = names(st, L) || facName(st, n.head), x = standing(st, n), F = st.facs[f];
      mark(st, 'net_he');
      const cut = Math.round((n.had ?? 0) - countiesOf(st, f).length), lost = cut > 0 ? `开战以来，本方失去${cut}城。` : cut < 0 ? `开战以来，本方反取${-cut}城。` : '';
      if (end === 'win') {
        const C = cessions(st, n), a = M(st, f, 2);
        return {
          title: '各方要求割地', soon: true, portrait: headName(st, n), data: { end, a, ids: '' },
          body: C.length ? `${lost}${who}遣使议和，要求本方让出${C.map((y) => y.c.name).join('、')}，此后各守其境。` : `${lost}${who}遣使议和，要求本方承认现有疆界，此后各守其境。`,
          options: [
            { id: 'ge', label: C.length ? '依约割地' : '承认现状', effects: [...(C.length ? [`让出${C.map((y) => y.c.name).join('、')}`] : []), '各方罢兵，戒心减去六成', '名望 −20，大义 −5'] },
            { id: 'pei', label: '以钱帛代割地', effects: [`钱 −${a}`, '各方罢兵，戒心减去六成', '名望 −20，大义 −5'], disabled: poor(st, f, a) },
            { id: 'zhan', label: '拒绝和议', effects: ['战事继续，一年后再议', '厌战 +6，全军士气 +8'] },
          ],
        };
      }
      if (end === 'lose') {
        const S = spoils(st, f, L), a = Math.round(L.reduce((s, o) => s + Math.min(st.facs[o].coin * 0.5, (st.facs[o].income?.coin ?? 40) * 1.5), 0) / 10) * 10;
        return {
          title: '各方请求罢兵', soon: true, portrait: headName(st, n), data: { end, a, ids: S.map((y) => `${y.id}:${y.from}`).join(',') },
          body: `${lost}${who}久攻不克，粮草将尽，遣使请求罢兵。盟约各方互相指责，已无意再战。`,
          options: [
            { id: 'bai', label: '罢兵修好，不索一物', effects: ['名望 +25，大义 +10', '各方戒心减去七成，好感 +20'] },
            { id: 'suo', label: '索取钱帛', effects: [`钱 +${a}`, '名望 +25，大义 +6', '各方戒心减去一半'], disabled: a < 20 ? '对方府库已空' : undefined },
            { id: 'di', label: '索取边城', effects: S.length ? [`得${S.map((y) => county(st, y.id).name).join('、')}`, '名望 +25，大义 +2', '各方戒心仅减去三成'] : [], disabled: S.length ? undefined : '边境无可取之城' },
          ],
        };
      }
      return {
        title: '双方相持日久', soon: true, portrait: headName(st, n), data: { end, a: 0, ids: '' },
        body: `${lost}交战已历${hz(x.long)}季，双方均无力再进。${facName(st, n.head)}遣使提议各自罢兵，以现有疆界为准。`,
        options: [
          { id: 'he', label: '同意罢兵', effects: ['各方罢兵，戒心减去六成'] },
          { id: 'zhan', label: '拒绝和议', effects: ['战事继续，一年后再议', '厌战 +6，全军士气 +8'], disabled: F.exhaustion > 80 ? '军中厌战已深' : undefined },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const n = mine(st), F = st.facs[f];
      if (!n?.end) return;
      const end = n.end, L = fighters(st, n);
      if (opt === 'zhan') {
        n.end = undefined; n.due = st.turn + 4;
        F.exhaustion = Math.min(100, F.exhaustion + 6);
        for (const m of armiesOf(st, f)) m.morale = Math.min(100, m.morale + 8);
        return;
      }
      if (end === 'lose' && opt === 'suo') { const a = Number(ev.data?.a), all = L.reduce((s, o) => s + Math.max(1, st.facs[o].income?.coin ?? 40), 0); for (const o of L) st.facs[o].coin -= a * (Math.max(1, st.facs[o].income?.coin ?? 40) / all); F.coin += a; }
      settle(st, n, end, opt === 'pei' ? { cede: false, coin: Number(ev.data?.a) } : { coin: 0 });
      if (end !== 'lose') return;
      if (opt === 'bai') { legit(st, f, 4); for (const o of n.by) { sway(st, f, o, -waryOf(st, f, o) * 0.4); like(st, f, o, 20); } }
      if (opt === 'di') {
        const got = String(ev.data?.ids).split(',').map((x) => x.split(':')).filter(([id, o]) => id && county(st, id).owner === o && alive(st, o));
        alarm(st, f, got.map(([id, from]) => ({ c: county(st, id), from })), 'cede');
        for (const [id] of got) transfer(st, id, f);
        legit(st, f, -4);
        for (const o of n.by) sway(st, f, o, 8);
      }
    },
    ai: (st) => (mine(st)?.end === 'win' ? 'ge' : mine(st)?.end === 'lose' ? 'bai' : 'he'),
  },
  {
    id: 'net_yao', repeat: true,
    who: (st) => (free(st, st.player) && !netWith(st, st.player) && invite(st) ? st.player : null),
    when: (st) => cd(st, 'net_yao', 6) && rand(st) < 0.6,
    make: (st, f): Card => {
      const n = invite(st)!, e = facName(st, n.on), a = M(st, f, 0.8);
      n.ask = st.turn; mark(st, 'net_yao');
      return {
        title: '邀入包围网', portrait: headName(st, n), data: { on: n.on, a },
        body: `${facName(st, n.head)}遣使求见，称${e}连年兼并，已据天下${cheng(extent(st, n.on))}。${names(st, n.by)}已相约共防，请本方一同加入。`,
        options: [
          { id: 'ru', label: '加入盟约', effects: ['加入包围网：各方受到攻击，须一同应战；本方受到攻击，各方亦来援', '守备战力 +18%，钱粮收入 +10%，随盟约存续', `${e}好感 −25`] },
          { id: 'zi', label: '不入盟，暗中输送钱粮', effects: [`钱 −${a}`, '网中各方好感 +12，得以增兵'], disabled: poor(st, f, a) },
          { id: 'xie', label: '婉言谢绝', effects: ['网中各方好感 −5'] },
          { id: 'bao', label: `将此事告知${e}`, effects: [`${e}好感 +25，赠钱 ${a}`, '网中各方好感 −25', '大义 −2'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const on = String(ev.data?.on), n = netOn(st, on), a = Number(ev.data?.a), F = st.facs[f];
      if (!n || !alive(st, on)) return;
      if (opt === 'ru') { if (whyEnter(st, f, n)) return; enter(st, n, f); like(st, f, on, -25); return; }
      if (opt === 'zi') { F.coin -= a; for (const o of n.by) { st.facs[o].coin += a / n.by.length; st.facs[o].manpower += 3; like(st, f, o, 12); } return; }
      if (opt === 'xie') { for (const o of n.by) like(st, f, o, -5); return; }
      F.coin += a; like(st, f, on, 25); legit(st, f, -2);
      for (const o of n.by) like(st, f, o, -25);
    },
    ai: () => 'ru',
  },
  {
    id: 'net_xi', repeat: true,
    who: (st) => (called(st) ? st.player : null),
    when: () => true,
    make: (st, f): Card => {
      const n = called(st)!, e = facName(st, n.on), g = GR(st, f, 1);
      st.flags.net_xi = `${n.on}|${n.war}`;
      return {
        title: '盟主传檄出兵', soon: true, portrait: headName(st, n), data: { on: n.on, g },
        body: `${facName(st, n.head)}传檄共讨${e}，${names(st, fighters(st, n)) || '各方'}已先后出兵。使者持盟书入见，请本方依约发兵，同攻其境。`,
        options: [
          { id: 'chu', label: '依约出兵', effects: [`与${e}开战`, '共讨期间进攻、守备战力 +12%，攻城 +25%', '战后各方论功分地'] },
          { id: 'liang', label: '输送粮草，不出兵', effects: [`粮 −${g}`, '网中各方好感 +5', '名望 −3'], disabled: st.facs[f].grain < g ? '粮不足' : undefined },
          { id: 'guan', label: '按兵不动', effects: ['网中各方好感 −15', '名望 −8，大义 −3'] },
          { id: 'tui', label: '退出盟约', effects: ['名望 −10，网中各方好感 −15', '两年内不再受邀'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const n = netWith(st, f);
      if (!n || n.on !== ev.data?.on) return;
      if (opt === 'chu') { fight(st, n, f); return; }
      if (opt === 'liang') { const g = Number(ev.data?.g), L = n.by.filter((o) => o !== f); st.facs[f].grain -= g; fame(st, f, -3); for (const o of L) { st.facs[o].grain += g / L.length; like(st, f, o, 5); } return; }
      if (opt === 'guan') { fame(st, f, -8); legit(st, f, -3); for (const o of n.by) if (o !== f) like(st, f, o, -15); return; }
      leave(st, f);
    },
    ai: () => 'chu',
  },
  {
    id: 'net_fu', repeat: true,
    who: (st) => { const n = netWith(st, st.player); return n?.head === st.player && n.by.some((x) => weak(st, x, st.player)) ? st.player : null; },
    when: (st) => cd(st, 'net_fu', 10) && rand(st) < 0.3,
    make: (st, f): Card => {
      const n = netWith(st, f)!, x = n.by.find((o) => weak(st, o, f))!, X = st.facs[x], k = countiesOf(st, x).length;
      mark(st, 'net_fu');
      return {
        title: '小国请附', portrait: rulerOf(st, x)?.name, data: { x },
        body: `${X.name}据地仅${k}城，四面皆为强邻，自知难以独立。其使者携图籍来见，愿奉本方为宗主，以求庇护。`,
        options: [
          { id: 'na', label: '受其称臣', effects: [`${X.name}成为本方附庸`, '四邻戒心略增'] },
          { id: 'bing', label: '并其地，授其主以官职', effects: [`得${k}城，其部众归于本方`, '大义 −6，四邻戒心大增'], disabled: strange(f, x) ? '相距过远，无法治理' : undefined },
          { id: 'ci', label: '赠以钱粮，令其自守', effects: [`${X.name}好感 +30`, '名望 +6，大义 +3'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const x = String(ev.data?.x), n = netWith(st, f);
      if (!alive(st, x) || st.facs[x].overlord) return;
      if (opt === 'ci') { like(st, f, x, 30); fame(st, f, 6); legit(st, f, 3); return; }
      if (n?.by.includes(x)) quit(st, n, x);
      if (opt === 'na') makeVassal(st, f, x); else { legit(st, f, -6); mergeInto(st, x, f); }
    },
    ai: () => 'na',
  },
];
