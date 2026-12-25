// 人物事件链（只发给玩家）：前一步的选择决定后一步会不会来、怎么来。
// 结义：义弟蒙难 → 救或不救；义弟请战。歃血、被围、离心在 people_tales.ts。
// 反目：密告 → 安抚 / 监视 / 夺权 / 不信 → 数季后截获密信或举兵出走。
// 托孤：幼主即位 → 权臣辅政 → 还政或专权。
// 联姻：姻亲求援、姻亲添丁。报恩在 people_tales.ts。
// 子嗣：择师 → 历练 → 储位之争。学成、萧墙之祸在 people_tales.ts。
import { setOwner } from './land';
import { alive, makeWar, type EventDef } from './evkit';
import { kill } from './life';
import { addBuff } from './mods';
import type { Character, FacId, GameState } from './types';
import { ageOf, armiesOf, atWar, char, countiesOf, county, elapsed, facName, hasTrait, log, rand, rel, scoreOf, size, tale } from './util';
import { defect, setGeneral } from './posts';
import { borders, power } from './facts';
import { heirCandidates } from './family';

export const mine = (st: GameState, f: FacId) => st.chars.filter((c) => c.status === 'active' && c.fac === f && st.facs[f].ruler !== c.id);
export const loy = (c: Character, v: number) => { c.loyalty = Math.max(0, Math.min(100, c.loyalty + v)); };
const flag = (st: GameState, k: string) => st.flags[k];
export const cool = (st: GameState, k: string, n: number) => st.turn - Number(st.flags[k] ?? -99) >= n;
const hasPost = (st: GameState, id: string) => st.armies.some((a) => a.gen === id) || st.counties.some((c) => c.governor === id);
export const strip = (st: GameState, id: string) => {
  for (const a of st.armies) if (a.gen === id) setGeneral(st, a.id, undefined);
  for (const c of st.counties) if (c.governor === id) c.governor = undefined;
};

// —— 结义 ——
const swornCaptive = (st: GameState, f: FacId) => st.chars.find((c) => c.status === 'captive' && c.sworn === st.facs[f].ruler && c.captor && c.captor !== f && alive(st, c.captor) && !flag(st, `yj_${c.id}_${c.capturedAt}`));
const swornAtFront = (st: GameState, f: FacId) => mine(st, f).find((c) => c.sworn === st.facs[f].ruler && st.armies.some((a) => a.gen === c.id && size(a) >= 3 && countiesOf(st, f).length > 0 && st.counties.some((x) => atWar(st, f, x.owner) && Math.hypot(x.lon - county(st, a.loc).lon, x.lat - county(st, a.loc).lat) < 2)));

/** 结义的这位比主公年长：称义兄，不称义弟 */
export const elder = (st: GameState, f: FacId, c: Character) => c.born < (char(st, st.facs[f].ruler)?.born ?? 0);

// —— 反目 ——
function turncoat(st: GameState, f: FacId) {
  return mine(st, f).filter((c) => !hasTrait(c, '忠义') && c.sworn !== st.facs[f].ruler && c.regent === undefined && hasPost(st, c.id)
    && (c.loyalty < 38 || (c.loyalty < 50 && (hasTrait(c, '野心') || hasTrait(c, '骄傲')))) && !flag(st, `fm_${c.id}`))
    .sort((a, b) => a.loyalty - b.loyalty)[0];
}
/** 想去投的那一家：与本家接壤、最强的邻居 */
const lure = (st: GameState, f: FacId) => Object.keys(st.facs).filter((o) => o !== f && st.facs[o].alive && !st.facs[o].minor && !st.facs[o].court && borders(st, f, o)).sort((a, b) => power(st, b) - power(st, a))[0];

// —— 托孤 ——
const regentOf = (st: GameState, f: FacId) => mine(st, f).find((c) => c.regent && c.regent === st.facs[f].ruler);

/** 新主即位几季了（没有换过主公的，算很久） */
const reign = (st: GameState, f: FacId) => st.turn - Number(st.flags[`reign_${f}`] ?? -99);

// —— 子嗣 ——
function heirKid(st: GameState, f: FacId) {
  const R0 = char(st, st.facs[f].ruler);
  if (!R0) return undefined;
  const h = heirCandidates(st, f, R0.id).find((c) => c.father === R0.id || c.adopted === R0.id);
  return h && (h.status === 'active' || h.status === 'unborn') ? h : undefined;
}
const sonsOf = (st: GameState, f: FacId) => {
  const r = st.facs[f].ruler;
  return mine(st, f).filter((c) => c.father === r && ageOf(st, c) >= 16).sort((a, b) => a.born - b.born);
};
const sum = (c: Character) => c.lead + c.war + c.wit + c.pol;

export const PEOPLE_CHAINS: EventDef[] = [
  // ———————— 结义 ————————
  {
    id: 'yi_jiu', repeat: true,
    who: (st) => st.player,
    when: (st, f) => !!swornCaptive(st, f),
    make: (st, f) => {
      const c = swornCaptive(st, f)!;
      const o = c.captor!;
      const fee = 120 + sum(c) * 2;
      return {
        title: elder(st, f, c) ? '义兄被俘' : '义弟被俘', portrait: c.name, data: { c: c.id, o, fee, at: c.capturedAt ?? st.turn },
        body: `${c.name}兵败，被${facName(st, o)}俘获。其与主公为结义兄弟，部下诸将关注主公的处置。`,
        options: [
          { id: 'ransom', label: '遣使赎回', effects: [`钱 −${fee}`, `七成可能：${facName(st, o)}释放，${c.name}忠诚 +15`], disabled: st.facs[f].coin < fee ? '钱不足' : undefined },
          { id: 'war', label: '起兵营救', effects: [...(atWar(st, f, o) ? [] : [`与${facName(st, o)}开战`]), '进攻 +10%（6 季）', '结义诸将忠诚 +5'] },
          { id: 'leave', label: '以大局为重，暂不行动', effects: ['其余结义兄弟忠诚 −15', '大义 −5', `${c.name}日后归来时将心存不满`] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const c = char(st, String(ev.data!.c));
      const o = String(ev.data!.o);
      st.flags[`yj_${ev.data!.c}_${ev.data!.at}`] = st.turn;
      if (!c) return;
      const F = st.facs[f];
      const sworn = mine(st, f).filter((x) => x.sworn === F.ruler);
      if (opt === 'ransom') {
        F.coin -= Number(ev.data!.fee);
        if (c.status === 'captive' && rand(st) < 0.7) {
          c.status = 'active'; c.fac = f; c.captor = undefined; loy(c, 15);
          tale(st, c, `兵败被俘，${char(st, F.ruler)?.name}以重金赎回`);
          log(st, `${F.name}以重金赎回${c.name}`);
        } else log(st, `${facName(st, o)}拒绝释放${c.name}`);
      } else if (opt === 'war') {
        if (!atWar(st, f, o)) makeWar(st, f, o);
        addBuff(st, F, 'yi_jiu', '营救义兄弟', { att: 0.1 }, 6);
        for (const x of sworn) loy(x, 5);
        tale(st, c, `被俘，${char(st, F.ruler)?.name}起兵营救`);
        log(st, `${F.name}为营救${c.name}，与${facName(st, o)}开战`);
      } else {
        for (const x of sworn) loy(x, -15);
        loy(c, -30);
        st.flags[`yl_${c.id}`] = st.turn; // 他日归来，兄弟之间难免有话要说
        tale(st, c, `被${facName(st, o)}俘获，${char(st, F.ruler)?.name}未予营救`);
        F.legit = Math.max(0, F.legit - 5);
      }
    },
    ai: () => 'war',
  },
  {
    id: 'yi_qing', repeat: true,
    who: (st) => st.player,
    when: (st, f) => elapsed(st) > 4 && cool(st, 'yi_qing_last', 10) && rand(st) < 0.08 && !!swornAtFront(st, f),
    make: (st, f) => {
      const c = swornAtFront(st, f)!;
      return {
        title: elder(st, f, c) ? '义兄请战' : '义弟请战', portrait: c.name, data: { c: c.id },
        body: elder(st, f, c) ? `${c.name}请求率本部兵马担任先锋。` : `${c.name}请求率本部兵马担任先锋，以报知遇。`,
        options: [
          { id: 'yes', label: '准其所请，设酒饯行', effects: [`${c.name}所部士气 +20`, '进攻 +10%（4 季）', `${c.name}忠诚 +5；一成可能负伤（寿数 −2 年）`] },
          { id: 'no', label: '时机未到，不予批准', effects: [`${c.name}忠诚 −5`] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      st.flags.yi_qing_last = st.turn;
      const c = char(st, String(ev.data!.c));
      if (!c) return;
      if (opt !== 'yes') { loy(c, -5); return; }
      const a = st.armies.find((x) => x.gen === c.id);
      if (a) a.morale = Math.min(100, a.morale + 20);
      tale(st, c, '请任先锋，主公设酒饯行');
      addBuff(st, st.facs[f], 'yi_qing', `${c.name}出任先锋`, { att: 0.1 }, 4);
      loy(c, 5);
      if (rand(st) < 0.1) { c.dies -= 2; log(st, `${c.name}作战时身负重伤`); }
    },
    ai: () => 'yes',
  },

  // ———————— 反目 ————————
  {
    id: 'fm_mi', repeat: true,
    who: (st) => st.player,
    when: (st, f) => elapsed(st) > 4 && cool(st, 'fm_last', 6) && rand(st) < 0.18 && !!turncoat(st, f) && !!lure(st, f),
    make: (st, f) => {
      const c = turncoat(st, f)!;
      const o = lure(st, f)!;
      return {
        title: '密告', portrait: c.name, data: { c: c.id, o },
        body: `有人密告，${c.name}近来与${facName(st, o)}通信，可能有异心。${c.name}掌握${st.armies.some((a) => a.gen === c.id) ? '兵马' : '一郡'}，一旦反叛，危害甚大。`,
        options: [
          { id: 'reward', label: '厚加赏赐，以示信任', effects: ['钱 −80', `${c.name}忠诚 +20，不再追查`] },
          { id: 'watch', label: '暂不声张，暗中监视', effects: ['数季后可能截获密信，取得确证'] },
          { id: 'strip', label: '解除兵权，调回中枢', effects: [`${c.name}解除兵权与郡守之职`, `${c.name}忠诚 −10`] },
          { id: 'trust', label: '不予采信', effects: [`${c.name}忠诚 +5`, '如确有异心，日后将会反叛'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      st.flags.fm_last = st.turn;
      const c = char(st, String(ev.data!.c));
      if (!c) return;
      const k = `fm_${c.id}`;
      if (opt === 'reward') { st.facs[f].coin -= 80; loy(c, 20); st.flags[k] = 'calm'; }
      else if (opt === 'strip') { strip(st, c.id); loy(c, -10); st.flags[k] = 'strip'; }
      else { if (opt === 'trust') loy(c, 5); st.flags[k] = `${opt}:${st.turn}:${ev.data!.o}`; }
    },
    ai: () => 'reward',
  },
  {
    id: 'fm_fan', repeat: true,
    who: (st) => st.player,
    when: (st, f) => { FAN = fanTarget(st, f); return !!FAN; },
    make: (st) => {
      const { c, how, o } = FAN!;
      const f = st.player;
      if (how === 'watch') return {
        title: '截获密信', portrait: c.name, data: { c: c.id, o, how },
        body: `巡逻部队截获一名信使，搜出${c.name}致${facName(st, o)}的密信，内容为献城内应的约定，证据确凿。`,
        options: [
          { id: 'kill', label: '立即逮捕处决', effects: [`${c.name}被处决`, '大义 −3', '部下诸将忠诚 −3'] },
          { id: 'burn', label: '当众焚毁信件，不予追究', effects: [`${c.name}忠诚 +30`, '名望 +5，部下诸将忠诚 +3'] },
        ],
      };
      return {
        title: '部下反叛', portrait: c.name, data: { c: c.id, o, how },
        body: `${c.name}反叛，${st.armies.some((a) => a.gen === c.id) ? '带走本部兵马' : '弃职而去'}，连夜投奔${facName(st, o)}。此前有人密告，主公未予采信。`,
        options: [
          { id: 'chase', label: '发兵讨伐', effects: [...(atWar(st, f, o) ? [] : [`与${facName(st, o)}开战`]), '进攻 +10%（4 季）'] },
          { id: 'let', label: '不予追究', effects: ['名望 −5'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const c = char(st, String(ev.data!.c));
      const o = String(ev.data!.o);
      if (!c) return;
      st.flags[`fm_${c.id}`] = 'done';
      const F = st.facs[f];
      if (ev.data!.how === 'watch') {
        if (opt === 'kill') { kill(st, c, '因谋反被处决'); F.legit = Math.max(0, F.legit - 3); for (const x of mine(st, f)) loy(x, -3); }
        else { loy(c, 30); tale(st, c, '密信败露，主公当众焚毁信件，不予追究'); F.prestige += 5; for (const x of mine(st, f)) loy(x, 3); log(st, `${F.name}当众焚毁${c.name}的密信`); }
        return;
      }
      if (c.status === 'active' && c.fac === f && alive(st, o)) {
        const gov = st.counties.find((x) => x.governor === c.id && x.owner === f && x.id !== F.capital && st.counties.some((n) => n.owner === o && Math.hypot(n.lon - x.lon, n.lat - x.lat) < 2.2));
        defect(st, c.id, o);
        if (gov) { setOwner(st, gov, o); gov.queue = []; gov.siege = undefined; gov.captured = st.turn; gov.governor = c.id; log(st, `${gov.name}随${c.name}一同倒戈`); }
      }
      if (opt === 'chase') { if (!atWar(st, f, o)) makeWar(st, f, o); addBuff(st, F, 'fm_fan', '讨叛', { att: 0.1 }, 4); }
      else F.prestige = Math.max(0, F.prestige - 5);
    },
    ai: () => 'chase',
  },

  // ———————— 托孤之后 ————————
  {
    id: 'tg_quan', repeat: true,
    who: (st) => st.player,
    when: (st, f) => {
      const g = regentOf(st, f);
      const R0 = char(st, st.facs[f].ruler);
      if (!g || !R0 || flag(st, `tgq_${g.id}`)) return false;
      // 少主，或者新主即位未满三年
      return (ageOf(st, R0) < 24 || (reign(st, f) < 12 && ageOf(st, R0) < 35)) && rand(st) < 0.35;
    },
    make: (st, f) => {
      const g = regentOf(st, f)!;
      const R0 = char(st, st.facs[f].ruler)!;
      return {
        title: '辅政大臣掌权', portrait: g.name, with: R0.name, data: { g: g.id },
        body: `${R0.name}年方${ageOf(st, R0)}岁，军国大事均由受命辅政的${g.name}裁决。朝中有人批评政令皆出于${g.name}，亦有人认为非${g.name}不能安定局势。`,
        options: [
          { id: 'trust', label: '继续委以国政', effects: [`${g.name}忠诚 +10`, '各郡民心 +3（8 季）', '大义 −2'] },
          { id: 'split', label: '收回部分权力，亲自理政', effects: [`${g.name}忠诚 −15`, `${R0.name}政 +1、谋 +1`] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const g = char(st, String(ev.data!.g));
      if (!g) return;
      st.flags[`tgq_${g.id}`] = opt;
      const F = st.facs[f];
      const R0 = char(st, F.ruler)!;
      tale(st, g, opt === 'trust' ? `${R0.name}委以国政` : `${R0.name}收回部分权力，亲自理政`);
      if (opt === 'trust') { loy(g, 10); addBuff(st, F, 'tg_quan', `${g.name}辅政`, { order: 3 }, 8); F.legit = Math.max(0, F.legit - 2); }
      else { loy(g, -15); R0.pol = Math.min(20, R0.pol + 1); R0.wit = Math.min(20, R0.wit + 1); }
    },
    ai: () => 'trust',
  },
  {
    id: 'tg_huan', repeat: true,
    who: (st) => st.player,
    when: (st, f) => {
      const g = regentOf(st, f);
      const R0 = char(st, st.facs[f].ruler);
      return !!g && !!R0 && ageOf(st, R0) >= 22 && !flag(st, `tgh_${g.id}`) && (!!flag(st, `tgq_${g.id}`) || reign(st, f) >= 12) && reign(st, f) >= 6;
    },
    make: (st, f) => {
      const g = regentOf(st, f)!;
      const R0 = char(st, st.facs[f].ruler)!;
      const good = g.loyalty >= 60 || hasTrait(g, '忠义');
      return good ? {
        title: '归还政权', portrait: g.name, data: { g: g.id, good: 1 },
        body: `${R0.name}已满${ageOf(st, R0)}岁。${g.name}上表，请求归还政权，退居闲职。`,
        options: [
          { id: 'accept', label: '准其所请，亲政', effects: ['大义 +5，名望 +10', `${g.name}忠诚 +10，不再辅政`] },
          { id: 'keep', label: '挽留，请其继续辅政', effects: [`${g.name}忠诚 +5，继续辅政`] },
        ],
      } : {
        title: '辅政大臣不归政', portrait: g.name, data: { g: g.id, good: 0 },
        body: `${R0.name}已满${ageOf(st, R0)}岁，${g.name}仍未归还政权，其党羽遍布朝中，奏章须先送其府邸审阅。`,
        options: [
          { id: 'seize', label: '密召亲信，收回政权', effects: [`六成可能：收回政权，${g.name}解除全部职务，忠诚 −30`, `四成可能：事情败露，${g.name}出走，各郡民心 −10`] },
          { id: 'yield', label: '暂且容忍', effects: ['名望 −10，大义 −5', `${g.name}继续掌权`] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const g = char(st, String(ev.data!.g));
      if (!g) return;
      st.flags[`tgh_${g.id}`] = opt;
      const F = st.facs[f];
      if (ev.data!.good) {
        if (opt === 'accept') { F.legit = Math.min(100, F.legit + 5); F.prestige += 10; loy(g, 10); g.regent = undefined; tale(st, g, `上表归还政权予${char(st, F.ruler)?.name}`); log(st, `${g.name}归还政权予${char(st, F.ruler)?.name}`); }
        else loy(g, 5);
        return;
      }
      if (opt === 'yield') { F.prestige = Math.max(0, F.prestige - 10); F.legit = Math.max(0, F.legit - 5); return; }
      g.regent = undefined;
      if (rand(st) < 0.6) { strip(st, g.id); if (F.advisor === g.id) F.advisor = undefined; if (F.steward === g.id) F.steward = undefined; loy(g, -30); log(st, `${char(st, F.ruler)?.name}收回政权，${g.name}免职`); }
      else {
        strip(st, g.id);
        if (F.advisor === g.id) F.advisor = undefined; if (F.steward === g.id) F.steward = undefined;
        g.status = 'free'; g.fac = 'none'; g.loc = F.capital;
        for (const c of countiesOf(st, f)) c.order = Math.max(0, c.order - 10);
        log(st, `夺权计划败露，${g.name}出走`);
      }
    },
    ai: () => 'accept',
  },

  // ———————— 联姻之后 ————————
  {
    id: 'yq_yuan', repeat: true,
    who: (st) => st.player,
    when: (st, f) => cool(st, 'yq_last', 8) && rand(st) < 0.1 && !!kinInNeed(st, f),
    make: (st, f) => {
      const { o, e } = kinInNeed(st, f)!;
      return {
        title: '姻亲求援', portrait: st.facs[o].name, data: { o, e },
        body: `${facName(st, o)}遭${facName(st, e)}围攻，派使者前来，以两家姻亲之谊请求出兵救援。`,
        options: [
          { id: 'help', label: '出兵救援', effects: [...(atWar(st, f, e) ? [] : [`与${facName(st, e)}开战`]), `${facName(st, o)}好感 +30`, '名望 +5'] },
          { id: 'grain', label: '仅提供粮草', effects: ['粮 −150', `${facName(st, o)}好感 +10`], disabled: st.facs[f].grain < 150 ? '粮不足' : undefined },
          { id: 'no', label: '不予援助', effects: ['姻亲关系破裂：好感 −40', '大义 −3'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      st.flags.yq_last = st.turn;
      const o = String(ev.data!.o), e = String(ev.data!.e);
      if (!alive(st, o)) return;
      const r = rel(st, f, o);
      const F = st.facs[f];
      if (opt !== 'no') st.flags[`yq_help_${o}`] = st.turn; // 日后报恩
      if (opt === 'help') { if (alive(st, e) && !atWar(st, f, e)) makeWar(st, f, e); r.opinion = Math.min(100, r.opinion + 30); F.prestige += 5; log(st, `${F.name}发兵救援姻亲${facName(st, o)}`); }
      else if (opt === 'grain') { F.grain -= 150; st.facs[o].grain += 150; r.opinion = Math.min(100, r.opinion + 10); }
      else { r.kin = false; r.opinion -= 40; F.legit = Math.max(0, F.legit - 3); log(st, `${F.name}未援助${facName(st, o)}，两家姻亲关系破裂`); }
    },
    ai: () => 'help',
  },
  {
    id: 'yq_zi', repeat: true,
    who: (st) => st.player,
    when: (st, f) => cool(st, 'yq_zi_last', 16) && rand(st) < 0.03 && !!kinOf(st, f),
    make: (st, f) => {
      const o = kinOf(st, f)!;
      return {
        title: '姻亲得子', portrait: st.facs[o].name, data: { o },
        body: `${facName(st, o)}遣使告知，两家联姻所生之子已经出生，${facName(st, o)}请主公赐名。`,
        options: [
          { id: 'gift', label: '赐名，并赠厚礼', effects: ['钱 −50', `${facName(st, o)}好感 +20`] },
          { id: 'ok', label: '致信祝贺', effects: [`${facName(st, o)}好感 +5`] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      st.flags.yq_zi_last = st.turn;
      const o = String(ev.data!.o);
      if (!alive(st, o)) return;
      const r = rel(st, f, o);
      if (opt === 'gift') { st.facs[f].coin -= 50; r.opinion = Math.min(100, r.opinion + 20); } else r.opinion = Math.min(100, r.opinion + 5);
    },
    ai: () => 'ok',
  },

  // ———————— 子嗣培养 ————————
  {
    id: 'zs_shi', repeat: true,
    who: (st) => st.player,
    when: (st, f) => { const h = heirKid(st, f); return !!h && ageOf(st, h) >= 8 && ageOf(st, h) <= 17 && !flag(st, `zs_${h.id}`) && rand(st) < 0.15 && tutors(st, f).length > 0; },
    make: (st, f) => {
      const h = heirKid(st, f)!;
      const [w, l] = tutors(st, f);
      const R0 = char(st, st.facs[f].ruler)!;
      return {
        title: '择师', portrait: R0.name, data: { h: h.id, w: w?.id ?? '', l: l?.id ?? '' },
        body: `${h.name}现年${ageOf(st, h)}岁，聪敏好学。${R0.name}拟为其选择老师，教授经史与兵法。`,
        options: [
          ...(w ? [{ id: 'w', label: `拜${w.name}为师，学习经史`, effects: [`${h.name}谋 +2、政 +1`, `${w.name}忠诚 +10`] }] : []),
          ...(l && l.id !== w?.id ? [{ id: 'l', label: `拜${l.name}为师，学习弓马`, effects: [`${h.name}统 +2、武 +1`, `${l.name}忠诚 +10`] }] : []),
          { id: 'self', label: '亲自教导', effects: [`${h.name}统 +1、谋 +1`, '日后忠诚更高'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const h = char(st, String(ev.data!.h));
      if (!h) return;
      st.flags[`zs_${h.id}`] = opt;
      const t = char(st, String(ev.data![opt] ?? ''));
      if (opt === 'w') { h.wit = Math.min(20, h.wit + 2); h.pol = Math.min(20, h.pol + 1); if (t) loy(t, 10); }
      else if (opt === 'l') { h.lead = Math.min(20, h.lead + 2); h.war = Math.min(20, h.war + 1); if (t) loy(t, 10); }
      else { h.lead = Math.min(20, h.lead + 1); h.wit = Math.min(20, h.wit + 1); h.loyMod = (h.loyMod ?? 0) + 5; }
      tale(st, h, opt === 'self' ? '自幼由父亲亲自教导' : `拜${t?.name ?? '名师'}为师`);
      if (t) { h.tutor = t.id; tale(st, t, `受命教导${h.name}`); }
      log(st, opt === 'self' ? `${h.name}由父亲亲自教导` : `${h.name}拜${t?.name ?? '名师'}为师`);
    },
    ai: () => 'self',
  },
  {
    id: 'zs_lian', repeat: true,
    who: (st) => st.player,
    when: (st, f) => { const h = heirKid(st, f); return !!h && h.status === 'active' && ageOf(st, h) >= 16 && ageOf(st, h) <= 26 && !flag(st, `zsl_${h.id}`) && rand(st) < 0.12; },
    make: (st, f) => {
      const h = heirKid(st, f)!;
      const a = armiesOf(st, f).filter((x) => !x.gen || x.gen !== st.facs[f].ruler).sort((x, y) => size(x) - size(y))[0];
      const c = countiesOf(st, f).filter((x) => x.kind === 'seat' && x.id !== st.facs[f].capital).sort((x, y) => (x.governor ? 1 : 0) - (y.governor ? 1 : 0) || x.order - y.order)[0];
      return {
        title: '外出历练', portrait: h.name, data: { h: h.id, a: a?.id ?? '', c: c?.id ?? '' },
        body: `${h.name}已经成年，请求外出历练。`,
        options: [
          ...(a ? [{ id: 'army', label: '领军出征', effects: [`${h.name}出任一支军团的主将`, `${h.name}统 +2，武 +1；一成可能负伤`] }] : []),
          ...(c ? [{ id: 'gov', label: `出任${c.name}太守`, effects: [`${h.name}政 +2`, `${c.name}民心 +5`] }] : []),
          { id: 'stay', label: '留在主公身边', effects: [`${h.name}谋 +1，忠诚 +10`] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const h = char(st, String(ev.data!.h));
      if (!h || h.status !== 'active') return;
      st.flags[`zsl_${h.id}`] = opt;
      st.flags[`zslt_${h.id}`] = st.turn;
      tale(st, h, opt === 'army' ? '初次领军出征' : opt === 'gov' ? '初次出任太守' : '留在父亲身边');
      if (opt === 'army') {
        const a = st.armies.find((x) => x.id === String(ev.data!.a) && x.fac === f);
        if (a) setGeneral(st, a.id, h.id);
        h.lead = Math.min(20, h.lead + 2); h.war = Math.min(20, h.war + 1);
        if (rand(st) < 0.1) { h.dies -= 2; log(st, `${h.name}出征负伤`); }
      } else if (opt === 'gov') {
        const c = county(st, String(ev.data!.c));
        if (c && c.owner === f) { strip(st, h.id); c.governor = h.id; c.order = Math.min(100, c.order + 5); }
        h.pol = Math.min(20, h.pol + 2);
      } else { h.wit = Math.min(20, h.wit + 1); loy(h, 10); }
    },
    ai: () => 'stay',
  },
  {
    id: 'zs_zheng', repeat: true,
    who: (st) => st.player,
    when: (st, f) => {
      const s = sonsOf(st, f);
      if (s.length < 2 || !cool(st, 'zs_zheng_last', 20) || rand(st) > 0.12) return false;
      const h = heirKid(st, f) ?? s[0];
      return s.some((x) => x.id !== h.id && sum(x) >= sum(h) - 5);
    },
    make: (st, f) => {
      const s = sonsOf(st, f);
      const h = heirKid(st, f) ?? s[0];
      const y = s.filter((x) => x.id !== h.id).sort((a, b) => sum(b) - sum(a))[0];
      return {
        title: '储位之争', portrait: y.name, with: h.name, data: { h: h.id, y: y.id },
        body: `${h.name}名分在先，${y.name}亦有才名，两人的门客在朝中相互争斗。群臣或主张立嫡以长，或主张择贤而立。`,
        options: [
          { id: 'elder', label: `立长：${h.name}为储君`, effects: [`${y.name}忠诚 −20`, '大义 +3'] },
          { id: 'able', label: `立贤：改立${y.name}为储君`, effects: [`${h.name}忠诚 −25`, '大义 −5'] },
          { id: 'fief', label: '分别授予封邑', effects: ['钱 −100', `两人忠诚各 +5，储位暂不变动`] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      st.flags.zs_zheng_last = st.turn;
      const F = st.facs[f];
      const h = char(st, String(ev.data!.h)), y = char(st, String(ev.data!.y));
      if (!h || !y) return;
      if (opt === 'elder') { F.heir = h.id; loy(y, -20); F.legit = Math.min(100, F.legit + 3); }
      else if (opt === 'able') { F.heir = y.id; loy(h, -25); F.legit = Math.max(0, F.legit - 5); log(st, `${F.name}改立${y.name}为储君`); }
      else { F.coin -= 100; loy(h, 5); loy(y, 5); }
      if (opt !== 'fief') {
        const [win, lose] = opt === 'elder' ? [h, y] : [y, h];
        st.flags.zs_lose = `${lose.id}:${win.id}:${st.turn}`; // 失意的一方，几季后还有下文
        tale(st, win, '立为储君');
        tale(st, lose, `争储失利，${win.name}得立`);
      }
    },
    ai: () => 'elder',
  },
];

/** fm_fan 的 when 里抽中的那一位（when 有随机，make 不能再抽一次） */
let FAN: { c: Character; how: string; o: FacId } | null = null;
function fanTarget(st: GameState, f: FacId): { c: Character; how: string; o: FacId } | null {
  for (const c of mine(st, f)) {
    const v = flag(st, `fm_${c.id}`);
    if (typeof v !== 'string' || !/^(watch|trust):/.test(v)) continue;
    const [how, t0, o] = v.split(':');
    if (st.turn - Number(t0) < 3 || !alive(st, o)) continue;
    if (c.loyalty >= 55) { st.flags[`fm_${c.id}`] = 'calm'; continue; }
    if (how === 'watch' && rand(st) < 0.25) return { c, how, o };
    if (how === 'trust' && hasPost(st, c.id) && rand(st) < 0.25) return { c, how, o };
  }
  return null;
}
function kinInNeed(st: GameState, f: FacId): { o: FacId; e: FacId } | null {
  for (const o of Object.keys(st.facs)) {
    if (o === f || !alive(st, o) || !rel(st, f, o).kin || atWar(st, f, o)) continue;
    const e = Object.keys(st.facs).find((x) => x !== f && alive(st, x) && atWar(st, o, x) && !rel(st, f, x).ally && !rel(st, f, x).kin && !st.facs[x].court && (scoreOf(st, o, x) < -5 || power(st, x) > power(st, o) * 1.3));
    if (e) return { o, e };
  }
  return null;
}
const kinOf = (st: GameState, f: FacId) => Object.keys(st.facs).find((o) => o !== f && alive(st, o) && rel(st, f, o).kin);
function tutors(st: GameState, f: FacId): Character[] {
  const h = heirKid(st, f);
  const pool = mine(st, f).filter((c) => c.id !== h?.id && c.loyalty >= 40);
  const w = pool.slice().sort((a, b) => b.wit + b.pol - a.wit - a.pol)[0];
  const l = pool.slice().sort((a, b) => b.lead + b.war - a.lead - a.war)[0];
  return [w, l].filter(Boolean) as Character[];
}
