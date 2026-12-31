// 海外的大变故：一九二年除夕与一九三年的五帝之年。写成代码，是因为要把一个帝国拆成三块。
import { NATIONS, ROMAN_PARTS } from '../../data/abroad/nations';
import { armiesOf, giveArmy } from '../core/armies';
import type { FacId, GameState } from '../core/types';
import { char, countiesOf, county, log, rel, yearOf } from '../core/util';
import { alive, type EventDef, moveChar, tellWorld } from '../world/evkit';
import { addBuff } from '../world/mods';
import { kill } from '../people/life';
import { raise, spawnArmy } from '../realm/factions';
import { type SplitAs, sunder } from '../realm/house';
import { crown } from '../tree/reward';

type Part = keyof typeof ROMAN_PARTS;
const WHO: Record<Part, { fac: FacId; ch: string; capital: string }> = {
  sev: { fac: 'rm_sev', ch: 'severus', capital: 'daqin' }, nig: { fac: 'rm_nig', ch: 'niger', capital: 'angu' }, alb: { fac: 'rm_alb', ch: 'albinus', capital: 'daqin_n' },
};
/** 某将带着他那几省自立：当地的军团、总督都跟着他 */
function breakAway(st: GameState, from: FacId, part: Part): boolean {
  const w = WHO[part], d = NATIONS.find((x) => x.id === w.fac)!, F = st.facs[from], n0 = countiesOf(st, from).length;
  const sites = ROMAN_PARTS[part].filter((id) => county(st, id)?.owner === from), c = char(st, w.ch);
  if (sites.length < 3 || !c || c.status === 'dead' || c.status === 'captive') return false;
  const has = new Set(sites), k = sites.length / Math.max(1, n0);
  const officers = countiesOf(st, from).filter((x) => has.has(x.id) && x.governor && x.governor !== F.ruler && x.governor !== c.id).map((x) => x.governor!);
  const legions = armiesOf(st, from).filter((a) => has.has(a.loc) && a.gen !== F.ruler);
  for (const a of legions) if (a.gen && a.gen !== c.id) officers.push(a.gen);
  moveChar(st, c.id, 'free', w.capital);
  for (const a of legions) if (a.gen && a.gen !== c.id && char(st, a.gen)) a.gen = undefined;
  const ok = raise(st, {
    id: w.fac, name: d.name, ruler: c.id, color: d.color, capital: has.has(w.capital) ? w.capital : sites[0], grain: 120 + F.grain * k * 0.8, coin: 120 + F.coin * k * 0.8,
    manpower: 4 + F.manpower * k, iron: 4 + F.iron * k, horse: 3 + F.horse * k, prestige: 25, legit: 40, rank: 2,
  } as Parameters<typeof raise>[1], { sites, from: [from], officers, techs: [...F.techs], armies: legions.length ? [] : [[w.fac, w.ch, sites[0], 5, 1, 1]] });
  if (!ok) { moveChar(st, c.id, from); return false; }
  F.grain *= 1 - k * 0.8; F.coin *= F.coin > 0 ? 1 - k * 0.8 : 1; F.manpower *= 1 - k; F.iron *= 1 - k; F.horse *= 1 - k;
  for (const a of legions) { giveArmy(st, a, w.fac); a.order = { k: 'hold' }; a.dest = undefined; }
  const best = armiesOf(st, w.fac).sort((a, b) => b.inf + b.cav + b.arc - a.inf - a.cav - a.arc)[0];
  if (best && !best.gen) best.gen = c.id;
  for (const x of countiesOf(st, w.fac)) x.order = Math.max(x.order, 60);
  return true;
}
/** 三家的关系：主角先跟一家打，跟另一家暂时相安 */
function lineUp(st: GameState, me: Part) {
  const foe: Part = me === 'nig' ? 'sev' : 'nig', other = (['sev', 'nig', 'alb'] as Part[]).find((x) => x !== me && x !== foe)!, A = WHO[foe].fac, B = WHO[other].fac;
  // 多瑙河上的军团最能打，史上也是他们赢了；别人要赢，得真有本事
  const S = st.facs[WHO.sev.fac === A || WHO.sev.fac === B ? WHO.sev.fac : 'daqin'];
  if (S?.alive) addBuff(st, S, 'ab_danube', '多瑙军团', { att: 0.1, moraleRegen: 2 }, 24);
  const war = (a: FacId, b: FacId) => { if (alive(st, a) && alive(st, b)) { const r = rel(st, a, b); r.war = true; r.truce = 0; r.since = st.turn; r.score = 0; r.opinion = -60; } };
  war('daqin', A);
  if (alive(st, B)) { const r = rel(st, 'daqin', B); r.truce = 10; r.opinion = -10; if (alive(st, A)) rel(st, A, B).truce = 8; }
}
// —— 二六〇年：皇帝被波斯人捉走，西边和东边各自找了一个能保护自己的人 ——
const GAUL: SplitAs = { id: 'h_gallia', name: '高卢帝国', native: 'Imperium Galliarum', capital: 'treveri', sites: ROMAN_PARTS.alb, color: '#4F6E8C' };
const PALMYRA: SplitAs = { id: 'h_palmyra', name: '帕尔米拉', native: 'Tadmor', capital: 'qielan', sites: [], color: '#B07A3C' };
const ROMANS = (st: GameState, id: string) => { const c = char(st, id); return c && c.status === 'active' && c.fac === 'daqin' && st.facs.daqin.ruler !== id ? c : undefined; };
const eastLord = (st: GameState) => ROMANS(st, 'odaenathus') ?? ROMANS(st, 'zenobia');
const syria = (st: GameState) => countiesOf(st, 'daqin').filter((c) => c.zhou === '叙利亚').map((c) => c.id);
/** 帕尔米拉分出去：名义上还替罗马守边，所以分而不战 */
function eastGoes(st: GameState): boolean {
  const lord = eastLord(st), id = lord && sunder(st, 'daqin', lord.id, 'jiang', 0.2, { ...PALMYRA, sites: syria(st) });
  if (!id) return false;
  if (ROMANS(st, 'zenobia')) moveChar(st, 'zenobia', id);
  const r = rel(st, 'daqin', id);
  r.war = false; r.truce = 16; r.score = 0; r.opinion = 10;
  if (alive(st, 'bosi')) rel(st, 'bosi', id).opinion = -50;
  return true;
}
const westGoes = (st: GameState) => !!(ROMANS(st, 'postumus') && sunder(st, 'daqin', 'postumus', 'zheng', 0.25, GAUL));

const winter = (st: GameState) => (st.turn - 1) % 4 === 3;

export const BIG: EventDef[] = [
  {
    id: 'ab_daqin_anye',
    who: (st) => (alive(st, 'daqin') && st.facs.daqin.ruler === 'commodus' && yearOf(st.turn) >= 192 && winter(st) ? 'daqin' : null),
    when: (st) => char(st, 'commodus')?.status === 'active' && char(st, 'pertinax')?.status === 'active',
    make: () => ({
      title: '除夕之谋', portrait: '康茂德',
      body: '康茂德拟于元旦身着角斗士服就任执政官，因玛尔基娅极力劝阻而发怒，将玛尔基娅与近卫长官拉埃图斯等人列入处决名单。据赫罗狄安记载，名单被宫中幼童取出，落入玛尔基娅之手。',
      options: [
        { id: 'a', label: '先行下毒，再命纳尔奇苏斯将其扼死', effects: ['康茂德死，佩蒂纳克斯即位', '大义 +6，名望 −10', '近卫军未得赏金，心怀不满'] },
        { id: 'b', label: '康茂德先行取回名单', effects: ['玛尔基娅、拉埃图斯死', '康茂德仍在位', '大义 −20，众人忠诚 −12，各地民心 −6'] },
        { id: 'c', label: '玛尔基娅焚毁名单，不作声张', effects: ['康茂德仍在位', '大义 −10，众人忠诚 −4'] },
      ],
    }),
    apply: (st, f, opt) => {
      const F = st.facs[f], all = (v: number) => { for (const c of st.chars) if (c.fac === f && c.status === 'active' && c.id !== F.ruler) c.loyalty = Math.max(0, c.loyalty + v); };
      st.flags.abt_ab_daqin_anye = opt;
      if (opt === 'a') {
        crown(st, f, 'pertinax'); kill(st, char(st, 'commodus')!, '在浴室中被勒死', true);
        F.legit = Math.min(100, F.legit + 6); F.prestige = Math.max(0, F.prestige - 10);
        if (f !== st.player) tellWorld(st, '罗马更换元首', '罗马皇帝于除夕夜遭近臣杀害，元老院当夜宣布其为国家公敌，另立六十六岁的老将为帝。', undefined, [], undefined);
        return;
      }
      if (opt === 'b') { for (const id of ['marcia', 'laetus']) { const c = char(st, id); if (c && c.status === 'active') kill(st, c, '死于宫中', true); } F.legit = Math.max(0, F.legit - 20); all(-12); for (const c of countiesOf(st, f)) c.order = Math.max(0, c.order - 6); return; }
      F.legit = Math.max(0, F.legit - 10); all(-4);
    },
    ai: () => 'a',
  },
  {
    id: 'ab_daqin_wudi',
    who: (st) => (st.flags.abt_ab_daqin_anye === 'a' && alive(st, 'daqin') && yearOf(st.turn) >= 193 ? 'daqin' : null),
    when: (st) => st.facs.daqin.ruler === 'pertinax',
    make: (st, f) => ({
      title: '一年五帝', portrait: '塞维鲁',
      body: '三月二十八日，约三百名近卫军冲入帕拉丁山皇宫，杀死佩蒂纳克斯，随后在营中拍卖帝位。尤利安努斯以每人二万五千塞斯特斯的出价取得帝位，在位仅六十六天。\n消息传至边境，三地军团分别拥立各自的统帅称帝，须从中择定一方。',
      options: [
        { id: 'a', label: '塞维鲁：多瑙军团，距罗马最近', effects: ['据意大利、多瑙、希腊、阿非利加', '与尼格尔开战，与阿尔比努斯暂时相安'] },
        { id: 'b', label: '尼格尔：叙利亚军团，据有富庶的东方', effects: ['据小亚细亚、叙利亚、埃及，迁都安条克', '与塞维鲁开战，与阿尔比努斯暂时相安'] },
        { id: 'c', label: '阿尔比努斯：不列颠军团，受元老院拥护', effects: ['据高卢、西班牙、不列颠，迁都卢格杜努姆', '与尼格尔开战，与塞维鲁暂时相安'] },
        { id: 'd', label: '及时发放赏金，近卫军散去', effects: ['钱 −500', '佩蒂纳克斯得以保全，帝国未分裂', '大义 −5，众人忠诚 −6'], disabled: st.facs[f].coin < 500 ? '钱不足' : undefined },
      ],
    }),
    apply: (st, f, opt) => {
      const F = st.facs[f];
      st.flags.abt_ab_daqin_wudi = opt;
      if (opt === 'd') { F.coin -= 500; F.legit = Math.max(0, F.legit - 5); for (const c of st.chars) if (c.fac === f && c.status === 'active' && c.id !== F.ruler) c.loyalty = Math.max(0, c.loyalty - 6); return; }
      const me: Part = opt === 'b' ? 'nig' : opt === 'c' ? 'alb' : 'sev', w = WHO[me];
      // 选中的那位若已不在，仍由佩蒂纳克斯的旧部撑着
      if (char(st, w.ch)?.status === 'active' && char(st, w.ch)!.fac === f) { crown(st, f, w.ch); const p = char(st, 'pertinax'); if (p && p.status === 'active') kill(st, p, '死于近卫军之手', true); }
      const j = char(st, 'julianus'); if (j && j.status === 'active') kill(st, j, '在位六十六天，死于宫中', true);
      const out = (['sev', 'nig', 'alb'] as Part[]).filter((x) => x !== me && breakAway(st, f, x));
      if (me !== 'sev') { const cap = countiesOf(st, f).find((c) => c.id === w.capital) ?? countiesOf(st, f)[0]; if (cap) F.capital = cap.id; }
      F.legit = Math.min(F.legit, 45);
      lineUp(st, me);
      log(st, `${F.name}诸将争位，${out.map((x) => st.facs[WHO[x].fac].name).join('、')}各据一方`);
      if (f !== st.player) tellWorld(st, '罗马三分', '罗马近卫军杀死皇帝，将帝位售予出价最高者。边境三支军团各自拥立统帅称帝，罗马爆发内战。', undefined, [], undefined);
    },
    ai: () => 'a',
  },
  {
    id: 'ab_daqin_sanfen',
    who: (st) => (alive(st, 'daqin') && yearOf(st.turn) >= 259 && yearOf(st.turn) <= 274 ? 'daqin' : null),
    when: (st) => !!ROMANS(st, 'postumus') && !!eastLord(st) && countiesOf(st, 'daqin').length >= 24 && syria(st).length >= 3 && countiesOf(st, 'daqin').filter((c) => ROMAN_PARTS.alb.includes(c.id)).length >= 4 && st.turn % 3 === 0,
    make: (st) => ({
      title: '帝国三分', portrait: eastLord(st)?.name,
      body: '莱茵军团截获一批被掠的财物，波斯图穆斯将其分给士兵。朝廷下令上缴，军团遂拥立波斯图穆斯为帝，高卢、西班牙与不列颠相继响应。同时，帕尔米拉城主率军追击波斯人，渡过幼发拉底河，东方诸城纷纷归附。\n帝国名义上仍为一体，实际已分为三方。',
      options: [
        { id: 'a', label: '准许各方自治，专守意大利', effects: ['高卢、西班牙、不列颠自立为高卢帝国，与本国开战', '叙利亚归帕尔米拉，暂时相安', '众人忠诚 +4'] },
        { id: 'b', label: '封帕尔米拉城主为“全东方的整顿者”', effects: ['东方仍归统辖，获得一支铁甲骑兵', '高卢帝国自立，与本国开战', '钱 −300'], disabled: st.facs.daqin.coin < 300 ? '钱不足' : undefined },
        { id: 'c', label: '财物归士兵所有，撤回诏令', effects: ['高卢未叛，大义 −8', '叙利亚归帕尔米拉，暂时相安'] },
        { id: 'd', label: '对两方均厚赐财物与名号', effects: ['钱 −900，大义 −5', '帝国未分裂'], disabled: st.facs.daqin.coin < 900 ? '钱不足' : undefined },
      ],
    }),
    apply: (st, f, opt) => {
      const F = st.facs[f], love = (v: number) => { for (const c of st.chars) if (c.fac === f && c.status === 'active' && c.id !== F.ruler) c.loyalty = Math.max(0, Math.min(100, c.loyalty + v)); };
      st.flags.abt_ab_daqin_sanfen = opt;
      if (opt === 'd') { F.coin -= 900; F.legit = Math.max(0, F.legit - 5); return; }
      const west = opt !== 'c' && westGoes(st), east = opt !== 'b' && eastGoes(st);
      if (opt === 'a') love(4);
      if (opt === 'b') { F.coin -= 300; const c = eastLord(st); if (c) c.loyalty = 90; spawnArmy(st, f, county(st, 'qielan')?.owner === f ? 'qielan' : F.capital, 1, 6, 2, c?.id, 85); }
      if (opt === 'c') F.legit = Math.max(0, F.legit - 8);
      log(st, `${F.name}四分五裂：${[west && '高卢帝国', east && '帕尔米拉'].filter(Boolean).join('、') || '诸省人心浮动'}各立门户`);
      if (f !== st.player) tellWorld(st, '罗马再度分裂', '罗马皇帝为波斯王所俘后，高卢将领另立帝国，东方的帕尔米拉自行率军守边。罗马名义上仍为一体，实际已分为三方。', undefined, [], undefined);
    },
    ai: () => 'a',
  },
];
