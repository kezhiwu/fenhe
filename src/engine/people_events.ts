// 人物之间的随机事件（只发给玩家）：将相不和、功臣请封、托孤、主公染病、求学、大兴土木、他国求亲
import { RIVALS } from '../data/people';
import { COURT, kinAcceptance } from './court';
import { RULES } from './rules';
import { alive, type EventDef } from './evkit';
import type { Character, FacId, GameState } from './types';
import { ageOf, atWar, char, countiesOf, county, elapsed, facName, hasTrait, log, rand, rel, tale, yearOf } from './util';
import { rivalsOf } from './posts';
import { heirCandidates } from './family';

const mine = (st: GameState, f: FacId) => st.chars.filter((c) => c.status === 'active' && c.fac === f && st.facs[f].ruler !== c.id);
const pairKey = (a: string, b: string) => `buhe_${[a, b].sort().join('_')}`;
const rivalPair = (st: GameState, f: FacId): [Character, Character] | null => {
  for (const c of mine(st, f)) {
    const r = rivalsOf(st, c)[0];
    if (!r || st.facs[f].ruler === r.id) continue;
    const last = Number(st.flags[pairKey(c.id, r.id)] ?? -99);
    if (st.turn - last >= 20) return [c, r];
  }
  return null;
};

// 年少可求学：25 岁以下、谋未满、两年内没学过
const young = (st: GameState, c: Character) => ageOf(st, c) <= 25 && c.wit < 20 && (c.studied === undefined || st.turn - c.studied >= 8);

export const PEOPLE_EVENTS: EventDef[] = [
  {
    id: 'buhe', repeat: true,
    who: (st) => st.player,
    when: (st, f) => elapsed(st) > 2 && st.turn - Number(st.flags.buhe_last ?? -99) >= 8 && rand(st) < 0.06 && !!rivalPair(st, f),
    make: (st, f) => {
      const [a, b] = rivalPair(st, f)!;
      return {
        title: '部将不和', portrait: a.name, with: b.name, data: { a: a.id, b: b.id },
        body: `${a.name}与${b.name}素来不和，近日在堂上发生争执，双方部属各有附和。`,
        options: [
          { id: 'mediate', label: '居中调解', effects: ['钱 −50', `两人和解：忠诚各 +5，不再因此不满`] },
          { id: 'a', label: `支持${a.name}`, effects: [`${a.name}忠诚 +10`, `${b.name}忠诚 −20`] },
          { id: 'b', label: `支持${b.name}`, effects: [`${b.name}忠诚 +10`, `${a.name}忠诚 −20`] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const a = char(st, String(ev.data!.a))!, b = char(st, String(ev.data!.b))!;
      st.flags[pairKey(a.id, b.id)] = st.turn; st.flags.buhe_last = st.turn;
      if (opt === 'mediate') {
        st.facs[f].coin -= 50; a.loyalty = Math.min(100, a.loyalty + 5); b.loyalty = Math.min(100, b.loyalty + 5);
        st.flags[`reconciled_${[a.id, b.id].sort().join('_')}`] = true;
        log(st, `${a.name}与${b.name}和解`);
      } else {
        const [w, l] = opt === 'a' ? [a, b] : [b, a];
        w.loyalty = Math.min(100, w.loyalty + 10); l.loyalty = Math.max(0, l.loyalty - 20);
      }
    },
  },
  {
    id: 'qingfeng', repeat: true,
    who: (st) => st.player,
    when: (st, f) => elapsed(st) > 3 && st.turn - Number(st.flags.qingfeng_last ?? -99) >= 6 && rand(st) < 0.06 && mine(st, f).some((c) => !c.titled && c.lead + c.war >= 26 && st.armies.some((a) => a.gen === c.id)),
    make: (st, f) => {
      const c = mine(st, f).filter((x) => !x.titled && x.lead + x.war >= 26 && st.armies.some((a) => a.gen === x.id)).sort((x, y) => y.lead + y.war - x.lead - x.war)[0];
      const k = Math.max(1, Math.round(RULES.titlePrestige / 2));
      return {
        title: '功臣请封', portrait: c.name, data: { c: c.id, k },
        body: `${c.name}屡立战功，部下诸将联名上表，请求授予更高官爵。`,
        options: [
          { id: 'yes', label: '拜为将军', effects: [`名望 −${k}（平时为两倍）`, `${c.name}升任：忠诚 +15，长期 +15`] },
          { id: 'no', label: '暂缓晋升', effects: [`${c.name}忠诚 −${hasTrait(c, '骄傲') ? 20 : 12}`] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const c = char(st, String(ev.data!.c))!;
      st.flags.qingfeng_last = st.turn;
      if (opt === 'yes') { tale(st, c, '因战功拜为将军'); st.facs[f].prestige -= Number(ev.data!.k); c.titled = true; c.loyalty = Math.min(100, c.loyalty + 15); }
      else c.loyalty = Math.max(0, c.loyalty - (hasTrait(c, '骄傲') ? 20 : 12));
    },
  },
  {
    id: 'tuogu', repeat: true,
    who: (st) => st.player,
    when: (st, f) => {
      const R0 = char(st, st.facs[f].ruler);
      if (!R0 || (ageOf(st, R0) < 52 && (ageOf(st, R0) < 38 || R0.dies - yearOf(st.turn) > 3)) || rand(st) > 0.15) return false;
      const h = heirCandidates(st, f, R0.id)[0];
      return !!h && ageOf(st, h) < 30 && !st.chars.some((c) => c.status === 'active' && c.regent === h.id);
    },
    make: (st, f) => {
      const R0 = char(st, st.facs[f].ruler)!;
      const h = heirCandidates(st, f, R0.id)[0];
      const cands = mine(st, f).filter((c) => c.id !== h.id && c.loyalty >= 55 && ageOf(st, c) < 65).sort((a, b) => b.wit + b.pol + b.loyalty / 10 - a.wit - a.pol - a.loyalty / 10).slice(0, 2);
      return {
        title: '托孤', portrait: R0.name, data: { h: h.id, c0: cands[0]?.id ?? '', c1: cands[1]?.id ?? '' },
        body: ageOf(st, R0) >= 52 ? `${R0.name}年事已高，储君${h.name}年方${ageOf(st, h)}岁。群臣建议及早指定重臣，托付后事。` : `${R0.name}近来多病，储君${h.name}年方${ageOf(st, h)}岁。群臣建议及早指定重臣，托付后事。`,
        options: [
          ...cands.map((c, i) => ({ id: 'c' + i, label: `托付于${c.name}`, effects: [`${c.name}受命辅政：辅佐${h.name}期间忠诚长期 +30`, '主公去世、储君继位时，其人不会叛离'] })),
          { id: 'none', label: '无须指定', effects: ['无事'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      if (opt === 'none') return;
      const c = char(st, String(ev.data![opt]));
      if (!c) return;
      c.regent = String(ev.data!.h); c.loyalty = Math.min(100, c.loyalty + 10);
      const h = char(st, c.regent);
      tale(st, c, `受命辅佐${h?.name ?? '储君'}`);
      log(st, `${c.name}受命辅政`);
    },
  },
  {
    id: 'bing', repeat: true,
    who: (st) => st.player,
    when: (st, f) => { const R0 = char(st, st.facs[f].ruler); return !!R0 && ageOf(st, R0) >= 50 && rand(st) < 0.035; },
    make: (st, f) => {
      const R0 = char(st, st.facs[f].ruler)!;
      return {
        title: '主公患病', portrait: R0.name,
        body: `${R0.name}感染风寒，卧病不起，左右建议延请名医。`,
        options: [
          { id: 'doc', label: '重金延医', effects: ['钱 −80', '七成可能痊愈；三成可能留下病根（寿数 −2 年）'] },
          { id: 'rest', label: '自行休养', effects: ['寿数 −2 年'] },
        ],
      };
    },
    apply: (st, f, opt) => {
      const R0 = char(st, st.facs[f].ruler)!;
      if (opt === 'doc') { st.facs[f].coin -= 80; if (rand(st) < 0.7) { log(st, `${R0.name}痊愈`); return; } }
      R0.dies -= 2;
      log(st, `${R0.name}留下病根`);
    },
  },
  {
    id: 'qiuxue', repeat: true,
    who: (st) => st.player,
    when: (st, f) => rand(st) < 0.04 && mine(st, f).some((c) => young(st, c)),
    make: (st, f) => {
      const c = mine(st, f).filter((x) => young(st, x)).sort((a, b) => b.wit - a.wit)[0];
      return {
        title: '青年求学', portrait: c.name, data: { c: c.id },
        body: `${c.name}年少好学，请求前往名士门下学习数月。`,
        options: [
          { id: 'yes', label: '资助学费', effects: ['钱 −30', `${c.name}谋 +1、政 +1，忠诚 +5`] },
          { id: 'no', label: '军务繁忙，不予批准', effects: ['无事'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      if (opt !== 'yes') return;
      const c = char(st, String(ev.data!.c))!;
      st.facs[f].coin -= 30; c.wit = Math.min(20, c.wit + 1); c.pol = Math.min(20, c.pol + 1); c.loyalty = Math.min(100, c.loyalty + 5);
      c.studied = st.turn;
    },
  },
  {
    // 钱多了要有地方花：宫室、太学、城防
    id: 'gongshi', repeat: true,
    who: (st) => st.player,
    when: (st, f) => st.facs[f].coin >= 900 + 300 * st.facs[f].rank && st.turn - Number(st.flags.gongshi_last ?? -99) >= 8 && rand(st) < 0.15,
    make: (st, f) => {
      const F = st.facs[f];
      const a = Math.round(F.coin * 0.35), b = Math.round(F.coin * 0.3), c = Math.round(F.coin * 0.3);
      return {
        title: '府库充盈', portrait: '府库', data: { a, b, c },
        body: `府库现有钱 ${Math.round(F.coin)}。群臣提出三种用途：营建宫室以彰显威仪，兴办太学以培养人才，修缮城防以备战事。`,
        options: [
          { id: 'a', label: '营建宫室', effects: [`钱 −${a}`, `名望 +${Math.min(30, Math.round(a / 20))}，大义 +3`] },
          { id: 'b', label: '兴办太学', effects: [`钱 −${b}`, `学 +${Math.round(b / 2)}`, '三名年轻人物谋 +1'] },
          { id: 'c', label: '修缮城防', effects: [`钱 −${c}`, '治所与三处前线郡城城墙 +1（县城最多 2 级）'] },
          { id: 'no', label: '暂不动用，留作军费', effects: ['无事'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const F = st.facs[f];
      const v = Number(ev.data![opt] ?? 0);
      st.flags.gongshi_last = st.turn;
      if (opt === 'a') { F.coin -= v; F.prestige += Math.min(30, Math.round(v / 20)); F.legit = Math.min(100, F.legit + 3); }
      else if (opt === 'b') {
        F.coin -= v; F.sci += Math.round(v / 2);
        for (const c of mine(st, f).sort((x, y) => x.born - y.born).reverse().slice(0, 3)) c.wit = Math.min(20, c.wit + 1);
      } else if (opt === 'c') {
        F.coin -= v;
        const front = countiesOf(st, f).filter((c) => c.kind === 'seat' && st.counties.some((n) => n.owner !== f && n.owner !== 'none' && atWar(st, f, n.owner) && Math.hypot(n.lon - c.lon, n.lat - c.lat) < 2.2)).slice(0, 3);
        for (const c of [county(st, F.capital), ...front]) c.blds.walls = Math.min(c.kind === 'xian' ? 2 : 4, (c.blds.walls ?? 0) + 1);
      }
    },
  },
  {
    id: 'qiuqin', repeat: true,
    who: (st) => st.player,
    when: (st, f) => elapsed(st) > 5 && rand(st) < 0.04 && Object.keys(st.facs).some((o) => o !== f && alive(st, o) && !st.facs[o].minor && !rel(st, o, f).kin && kinAcceptance(st, o, f).ok),
    make: (st, f) => {
      const o = Object.keys(st.facs).find((x) => x !== f && alive(st, x) && !st.facs[x].minor && !rel(st, x, f).kin && kinAcceptance(st, x, f).ok)!;
      return {
        title: `${facName(st, o)}遣使求亲`, portrait: st.facs[o].name, data: { o },
        body: `${facName(st, o)}遣使携礼前来，提议两家联姻。`,
        options: [
          { id: 'yes', label: '应允', effects: ['两家联姻：好感 +30', '此后对其宣战须背弃姻亲（大义 −10）'] },
          { id: 'no', label: '婉拒', effects: ['好感 −10'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const o = String(ev.data!.o);
      const r = rel(st, o, f);
      if (opt === 'yes') { r.kin = true; r.opinion = Math.min(100, r.opinion + COURT.kin.opinion); log(st, `与${facName(st, o)}联姻`); }
      else r.opinion -= 10;
    },
  },
];

export { RIVALS, yearOf };
