// 附庸到了玩家头上的几件事：藩属露出反状；藩主新丧，嗣子请封；他国的附庸来求外援；自己身为附庸，有人来约。
// 离心怎么算在 world/liege.ts，举兵、外援、贡赋怎么办在 realm/liege.ts，这里只管把话说给玩家听、照所选的去办。
import { armiesOf } from '../core/armies';
import { LIEGE, PEACE } from '../core/rules';
import type { FacId, GameState } from '../core/types';
import { cheng } from '../core/units';
import { countiesOf, county, facName, rand, rel } from '../core/util';
import { alive, type EventDef } from '../world/evkit';
import { isTribe, power } from '../world/facts';
import { heirCandidates } from '../world/family';
import { backerOf, bondOf, liegeOf, strayOf, subsOf, taxOf } from '../world/liege';
import { neighbors } from '../world/map';
import { addBuff } from '../world/mods';
import { alarm } from '../world/wary';
import { transfer } from '../realm/factions';
import { back, breakFree, calm, followers, forestall, seek, setTax, tilt, whyBack, whySeek } from '../realm/liege';
import { type Card, cd, fame, free, legit, like, M, mark, notice, rulerOf } from './kit';
import { clamp, poor } from './tribe_tales';

const names = (st: GameState, L: FacId[]) => L.map((o) => facName(st, o)).join('、');
const under = (st: GameState) => subsOf(st, st.player).filter((s) => liegeOf(st, s) === st.player);
/** 露出反状、还没有来报过的一家 */
const brewing = (st: GameState): FacId | undefined => under(st).find((s) => { const b = bondOf(st, s)?.brew; return b !== undefined && st.flags.li_brew !== `${s}|${b}`; });
/** 主公新立、还没有请过封的一家 */
const mourning = (st: GameState): FacId | undefined => under(st).find((s) => { const t = Number(st.flags[`reign_${s}`] ?? -99); return st.turn - t <= 4 && t >= (st.facs[s].vassalSince ?? 0) && st.flags.li_heir !== `${s}|${t}`; });
/** 他国的附庸里，离心已深、本方又帮得上忙的一家 */
const pleading = (st: GameState): FacId | undefined => {
  const me = st.player;
  if (!cd(st, 'li_plea', 14) || !free(st, me)) return undefined;
  return Object.keys(st.facs).filter((s) => { const o = liegeOf(st, s); if (!o || o === me || s === me || isTribe(s)) return false; const why = whyBack(st, me, s); return (!why || why === '钱不足') && strayOf(st, s) >= 45; }).sort((a, b) => power(st, b) - power(st, a))[0];
};
/** 肯来做本方外援的一家 */
const wooing = (st: GameState): FacId | undefined => {
  const me = st.player;
  if (!liegeOf(st, me) || backerOf(st, me) || !cd(st, 'li_offer', 12)) return undefined;
  return Object.keys(st.facs).filter((x) => !whySeek(st, me, x)).sort((a, b) => power(st, b) - power(st, a))[0];
};
/** 藩属与本方相接的一处边城 */
const fringe = (st: GameState, f: FacId, s: FacId) => (countiesOf(st, s).length < 3 ? undefined : countiesOf(st, s).filter((c) => c.id !== st.facs[s].capital && neighbors(c.id).some((x) => county(st, x).owner === f)).sort((a, b) => b.pop - a.pop)[0]);

export const LIEGE_TALES: EventDef[] = [
  {
    id: 'li_brew', repeat: true,
    who: (st) => (brewing(st) ? st.player : null),
    when: () => true,
    make: (st, f): Card => {
      const s = brewing(st)!, S = st.facs[s], R = rulerOf(st, s), L = followers(st, s), a = M(st, f, 0.7), H = R ? heirCandidates(st, s, R.id)[0] : undefined, p = clamp(0.25 + st.facs[f].legit / 250 + (1 - Math.min(1, power(st, s) / Math.max(1, power(st, f)))) * 0.3 - L.length * 0.08, 0.2, 0.8);
      st.flags.li_brew = `${s}|${bondOf(st, s)!.brew}`;
      return {
        title: '藩属将叛', soon: true, portrait: R?.name, data: { s, a, p, h: H?.id ?? '' },
        body: `${S.name}近来增修城垣，广积粮草，贡使逾期未至。边境守将报称，${R?.name ?? '其主'}已与部众约定日期，准备脱离本方。${L.length ? `${names(st, L)}与其使者往来频繁，或将一同起兵。` : ''}`,
        options: [
          { id: 'ci', label: '厚加赏赐，遣使慰抚', effects: [`钱 −${a}`, `${S.name}离心 −${-LIEGE.tiltMin}，好感 +15`], disabled: poor(st, f, a) },
          { id: 'zhi', label: H ? `令其遣${H.name}入质` : '令其遣子入质', effects: H ? [`${cheng(p)}把握：${H.name}入质六年，离心 −${LIEGE.pawn}`, '若不从命，随即举兵'] : [], disabled: H ? undefined : '其主无子弟可遣' },
          { id: 'xian', label: '先行出兵，攻其无备', effects: [`与${S.name}开战，其余附庸不及响应`, '全军士气 +8，两年内进攻战力 +10%', '大义 −4'] },
          { id: 'jing', label: '加强戒备，静观其变', effects: ['各城民心 +2', `${S.name}可能随时举兵`] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const s = String(ev.data?.s), F = st.facs[f];
      if (!alive(st, s) || st.facs[s].overlord !== f) return;
      if (opt === 'ci') { F.coin -= Number(ev.data?.a); st.facs[s].coin += Number(ev.data?.a) / 2; like(st, f, s, 15); tilt(st, s, LIEGE.tiltMin * 2); calm(st, s); return; }
      if (opt === 'zhi') {
        const h = String(ev.data?.h);
        if (rand(st) < Number(ev.data?.p)) {
          rel(st, f, s).hostage = { by: f, ch: h, until: st.turn + PEACE.hostageTurns }; calm(st, s);
          notice(st, '质子入朝', `${facName(st, s)}遣子弟随使者入朝，并补缴逾期之贡赋。`, rulerOf(st, s)?.name, [`${facName(st, s)}离心 −${LIEGE.pawn}`]);
        } else breakFree(st, s);
        return;
      }
      if (opt === 'xian') { forestall(st, f, s); legit(st, f, -4); for (const a of armiesOf(st, f)) a.morale = Math.min(100, a.morale + 8); addBuff(st, F, 'li_xian', '讨逆', { att: 0.1 }, 8); return; }
      for (const c of countiesOf(st, f)) c.order = Math.min(100, c.order + 2);
    },
    ai: () => 'ci',
  },
  {
    id: 'li_heir', repeat: true,
    who: (st) => (mourning(st) ? st.player : null),
    when: () => true,
    make: (st, f): Card => {
      const s = mourning(st)!, S = st.facs[s], R = rulerOf(st, s), a = M(st, f, 0.35), c = fringe(st, f, s), B = bondOf(st, s);
      st.flags.li_heir = `${s}|${st.flags[`reign_${s}`]}`;
      return {
        title: '藩属请封', portrait: R?.name, data: { s, a, c: c?.id ?? '' },
        body: `${S.name}旧主去世，${R?.name ?? '嗣子'}继领其众，遣使告哀，请本方予以册封，并请依旧例从征纳贡。其国中新旧未协，部属多在观望本方的态度。`,
        options: [
          { id: 'feng', label: '依例册封，遣使吊祭', effects: [`钱 −${a}`, `${S.name}离心 −12，好感 +12`, '大义 +2'], disabled: poor(st, f, a) },
          { id: 'jian', label: '遣官入其国，协理政务', effects: [`${S.name}离心 +10`, B?.merge !== undefined ? '归并进度 +20%' : '归附年限增计两年'] },
          { id: 'shou', label: c ? `收其边城${c.name}，然后册封` : '收其边城，然后册封', effects: c ? [`得${c.name}`, `${S.name}离心 +20，好感 −25`, '大义 −4，四邻戒心略增'] : [], disabled: c ? undefined : '无与本方相接之城可收' },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const s = String(ev.data?.s), S = st.facs[s], B = bondOf(st, s);
      if (!alive(st, s) || S.overlord !== f) return;
      if (opt === 'feng') { st.facs[f].coin -= Number(ev.data?.a); tilt(st, s, -12); like(st, f, s, 12); legit(st, f, 2); return; }
      if (opt === 'jian') { tilt(st, s, 10); if (B?.merge !== undefined) B.merge = Math.min(99, B.merge + 20); else S.vassalSince = (S.vassalSince ?? st.turn) - 8; return; }
      const c = county(st, String(ev.data?.c));
      if (c?.owner !== s) return;
      alarm(st, f, [{ c, from: s }], 'cede');
      transfer(st, c.id, f);
      tilt(st, s, 20); like(st, f, s, -25); legit(st, f, -4);
    },
    ai: () => 'feng',
  },
  {
    id: 'li_plea', repeat: true,
    who: (st) => (pleading(st) ? st.player : null),
    when: (st) => rand(st) < 0.25,
    make: (st, f): Card => {
      const s = pleading(st)!, S = st.facs[s], o = liegeOf(st, s)!, O = st.facs[o], a = LIEGE.back.coin;
      mark(st, 'li_plea');
      return {
        title: '他国藩属求援', portrait: rulerOf(st, s)?.name, data: { s, o },
        body: `${S.name}之使者改换行装，夜入本方治所，呈上其主手书。书中称，${O.name}征发无度，国中久有怨言；若本方肯为后援，来日举兵，愿与本方共拒之。`,
        options: [
          { id: 'xu', label: '许以外援，资以钱粮', effects: [`钱 −${a}，${S.name}好感 +15`, `其举兵自立之日，本方对${O.name}开战`, '约定可能外泄'], disabled: poor(st, f, a) },
          { id: 'ci', label: '婉言辞谢', effects: [`${S.name}好感 −5`] },
          { id: 'gao', label: '以其书告知其宗主', effects: [`${O.name}好感 +20`, `${S.name}好感 −40，离心 +10`, '名望 −3'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const s = String(ev.data?.s), o = String(ev.data?.o);
      if (!alive(st, s) || !alive(st, o)) return;
      if (opt === 'xu') { like(st, f, s, 15); if (!back(st, f, s)) notice(st, '前约未成', `${facName(st, s)}之处境已有变化，约定未能成立。`, rulerOf(st, s)?.name); return; }
      if (opt === 'ci') { like(st, f, s, -5); return; }
      like(st, f, o, 20); like(st, f, s, -40); tilt(st, s, 10); fame(st, f, -3);
    },
    ai: () => 'ci',
  },
  {
    id: 'li_offer', repeat: true,
    who: (st) => (wooing(st) ? st.player : null),
    when: (st) => rand(st) < 0.25,
    make: (st, f): Card => {
      const x = wooing(st)!, X = st.facs[x], o = liegeOf(st, f)!, O = st.facs[o], light = taxOf(st, f) !== 'light' && taxOf(st, f) !== 'shield';
      mark(st, 'li_offer');
      return {
        title: '密使来约', portrait: rulerOf(st, x)?.name, data: { x, o },
        body: `${X.name}密使来见，称其主与${O.name}势难并立，愿资助本方自立。双方约定，本方举兵之日，${X.name}同时出兵，攻${O.name}之境。`,
        options: [
          { id: 'shou', label: '受其资助，订立密约', effects: [`钱 +${LIEGE.back.coin}`, `本方举兵自立之日，${X.name}出兵相助`, '约定可能外泄'] },
          { id: 'ci', label: '暂不表态', effects: [`${X.name}好感 −5`] },
          { id: 'song', label: '执其使者，送交宗主', effects: [`${O.name}好感 +25`, ...(light ? ['本方贡赋改为减免'] : [`钱 +${LIEGE.back.coin}`]), `${X.name}好感 −40`] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const x = String(ev.data?.x), o = String(ev.data?.o), F = st.facs[f];
      if (!alive(st, x) || F.overlord !== o) return;
      if (opt === 'ci') { like(st, f, x, -5); return; }
      if (opt === 'shou') { if (seek(st, f, x)) { F.coin += LIEGE.back.coin; st.facs[x].coin = Math.max(0, st.facs[x].coin - LIEGE.back.coin); } return; }
      like(st, f, o, 25); like(st, f, x, -40);
      const B = bondOf(st, f), was = taxOf(st, f);
      if (was === 'light' || was === 'shield') { F.coin += LIEGE.back.coin; return; }
      if (B) B.taxAt = undefined;
      setTax(st, o, f, 'light');
    },
    ai: () => 'ci',
  },
];
