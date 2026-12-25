// 主公与人往来：明里登门、对酌、同猎、送礼、求教、劝和、讨人情；暗里打听、离间、挖人、拿把柄说话。
// 每件事都要花日子，明的暗的各只能办一件；成不成看双方的性情、本事和交情，先把几成把握一条条摆出来。
import { isFar } from '../data/tribes';
import { debtTo, feel, liking, owe, repay, SECRETS, secretOf, TEMPER, temperOf, bothFeel, tieName } from './ties';
import type { Character, Deed, FacId, GameState } from './types';
import { atWar, char, facName, hasTrait, log, lucky, rand, rel, tale } from './util';
import { apart } from './facts';
import { defect, rivalsOf } from './posts';
import { isF, mateOf } from './family';

export type DeedId = 'visit' | 'drink' | 'hunt' | 'gift' | 'ask' | 'mend' | 'claim' | 'probe' | 'split' | 'lure' | 'force' | 'expose' | 'hush';
export interface DeedDef { id: DeedId; name: string; icon: string; dark?: boolean; days: number; coin?: number; prestige?: number; note: string; good: string; bad?: string }
export const DEEDS: Record<DeedId, DeedDef> = {
  visit: { id: 'visit', name: '登门', icon: 'home', days: 3, coin: 4, note: '登门拜访，增进了解', good: '交情加深，并得知其性情' },
  drink: { id: 'drink', name: '对酌', icon: 'gift', days: 2, coin: 6, note: '设酒对饮，私下交谈', good: '交情加深；对方可能酒后失言，泄露隐情', bad: '言语失和，交情略减' },
  hunt: { id: 'hunt', name: '同猎', icon: 'horse', days: 8, coin: 12, note: '同往郊外射猎', good: '交情大幅加深，对武将尤为有效', bad: '可能坠马受伤' },
  gift: { id: 'gift', name: '送礼', icon: 'coin', days: 2, note: '按对方喜好选赠礼物', good: '合其喜好时效果加倍', bad: '刚直之人可能拒收' },
  ask: { id: 'ask', name: '求教', icon: 'sci', days: 6, coin: 4, note: '以弟子之礼请教其专长', good: '交情加深；主公的相应能力可能提高' },
  mend: { id: 'mend', name: '劝和', icon: 'peace', days: 10, coin: 20, note: '设宴调解两名不和的部下', good: '两人和解，此后共事不受影响', bad: '调解不成，两人对主公不满' },
  claim: { id: 'claim', name: '求还人情', icon: 'order', days: 1, note: '要求对方偿还旧日人情', good: '对方必定应允，人情就此抵消' },
  probe: { id: 'probe', name: '打探', icon: 'eye', dark: true, days: 20, coin: 15, note: '收买其门下宾客，打探隐情', good: '得知其性情；若有过失，可取得把柄', bad: '被其察觉，引起怨恨' },
  split: { id: 'split', name: '离间', icon: 'scheme', dark: true, days: 30, coin: 30, note: '伪造书信，使其君主产生疑忌', good: '君臣失和，其忠诚大幅下降', bad: '事情败露，双方关系恶化' },
  lure: { id: 'lure', name: '招诱', icon: 'person', dark: true, days: 40, coin: 50, note: '许以高位，劝其改投本方', good: '对方加入本方', bad: '事情败露，双方关系恶化' },
  force: { id: 'force', name: '要挟', icon: 'swords', dark: true, days: 1, note: '以所握把柄相胁迫', good: '忠诚大幅提高，但怀恨在心', bad: '' },
  expose: { id: 'expose', name: '揭发', icon: 'legit', dark: true, days: 1, note: '公布其罪证，依法处置', good: '免去其职务，大义不受损；其余部下忠诚提高', bad: '' },
  hush: { id: 'hush', name: '遮掩', icon: 'order', dark: true, days: 1, note: '当面销毁罪证，不予追究', good: '对方欠下一份人情', bad: '' },
};
export interface GiftDef { id: string; name: string; coin: number; horse?: number; like: string[] }
export const PRESENTS: GiftDef[] = [
  { id: 'jin', name: '金帛', coin: 30, like: ['tan'] },
  { id: 'ma', name: '名马', coin: 10, horse: 2, like: ['hao', 'yi'] },
  { id: 'shu', name: '书卷', coin: 15, like: ['jing', 'ming'] },
  { id: 'jian', name: '宝剑', coin: 20, like: ['gang', 'hao'] },
  { id: 'pao', name: '锦袍', coin: 18, like: ['ming', 'ji'] },
];
/** 投不投他的脾气 */
const TASTE: Record<string, Partial<Record<string, number>>> = {
  visit: { jing: 0.2, ming: 0.25, ji: 0.05, hao: 0, tan: -0.05 }, drink: { hao: 0.25, ji: 0.15, yi: 0.1, jing: -0.1, gang: -0.1 }, hunt: { hao: 0.3, yi: 0.1, jing: -0.25, tan: -0.05 },
  ask: { gang: 0.2, jing: 0.2, ming: 0.25, hao: -0.1 }, gift: { tan: 0.25, gang: -0.4, yuan: 0.1, jing: -0.05 },
};
const pct = (v: number) => Math.max(0.03, Math.min(0.97, v));
export interface DeedOdds { p: number; parts: { label: string; v: number }[]; block?: string }
const rulerOf = (st: GameState, f: FacId) => char(st, st.facs[f]?.ruler);
/** 这几天主公在忙什么 */
export const busyWith = (st: GameState, f: FacId, dark: boolean): Deed | undefined => (dark ? st.facs[f]?.deeds?.dark : st.facs[f]?.deeds?.open);

/** 对这个人能做哪几件 */
export function deedsFor(st: GameState, f: FacId, to: Character): DeedId[] {
  const R0 = rulerOf(st, f);
  if (!R0 || to.id === R0.id || to.status === 'dead' || to.status === 'unborn') return [];
  const mine = to.fac === f && (to.status === 'active' || to.status === 'home'), out: DeedId[] = [];
  if (to.status === 'captive') return to.captor === f ? ['drink', 'gift'] : [];
  if (mine) {
    out.push('visit');
    if (!isF(to) || to.spouse === R0.id) out.push('drink');
    if (to.status === 'active' || to.war >= 9) out.push('hunt');
    out.push('gift');
    if (bestSkill(to)[1] >= 13) out.push('ask');
    if (to.status === 'active' && foesOf(st, to).length) out.push('mend');
  } else if (to.status === 'free') out.push('visit', 'gift', ...(bestSkill(to)[1] >= 14 ? ['ask' as DeedId] : []));
  else if (to.status === 'active') out.push('gift');
  if (debtTo(to, R0.id)) out.push('claim');
  if (to.status === 'active' && !isF(to)) {
    if (to.grip?.by === f) out.push('force', 'expose', 'hush'); else if (!to.clean) out.push('probe');
    if (!mine && st.facs[to.fac]?.ruler !== to.id) out.push('split', 'lure');
  }
  return out;
}
const SK = [['lead', '统'], ['war', '武'], ['wit', '谋'], ['pol', '政']] as const;
export const bestSkill = (c: Character): ['lead' | 'war' | 'wit' | 'pol', number, string] => { const k = SK.reduce((a, b) => (c[b[0]] > c[a[0]] ? b : a)); return [k[0], c[k[0]], k[1]]; };
/** 跟他说不到一块的同僚 */
export const foesOf = (st: GameState, c: Character) => rivalsOf(st, c);

export function deedCost(id: DeedId, g?: string): { coin: number; horse: number } {
  if (id === 'gift') { const p = PRESENTS.find((x) => x.id === g) ?? PRESENTS[0]; return { coin: p.coin, horse: p.horse ?? 0 }; }
  return { coin: DEEDS[id].coin ?? 0, horse: 0 };
}
/** 几成把握，一条条摆出来 */
export function deedOdds(st: GameState, f: FacId, id: DeedId, to: Character, g?: string): DeedOdds {
  const F = st.facs[f], R0 = rulerOf(st, f)!, d = DEEDS[id], k = deedCost(id, g), parts: DeedOdds['parts'] = [];
  const add = (label: string, v: number) => { if (Math.abs(v) >= 0.005) parts.push({ label, v }); };
  const end = (): DeedOdds => ({ p: pct(parts.reduce((s, x) => s + x.v, 0)), parts });
  const no = (block: string): DeedOdds => ({ p: 0, parts, block });
  const busy = busyWith(st, f, !!d.dark);
  if (busy && d.days > 1) return no(d.dark ? `正在暗中进行“${DEEDS[busy.k as DeedId]?.name}”` : `主公正在进行“${DEEDS[busy.k as DeedId]?.name}”`);
  if (F.coin < k.coin) return no('钱不足');
  if (F.horse < k.horse) return no('马不足');
  const other = to.fac !== f && to.fac !== 'none' ? to.fac : undefined;
  if (other && apart(st, f, other)) return no('相距过远，尚未通使');
  const t = temperOf(to), knows = to.known || to.fac === f, like = liking(st, to, R0);
  const again = Number(st.flags[`dd_${id}_${to.id}`] ?? -99);
  if (['visit', 'drink', 'hunt', 'ask', 'gift'].includes(id) && st.turn - again < 1) return no('本季已进行过，下一季方可再次进行');
  if (['probe', 'split', 'lure', 'mend'].includes(id) && st.turn - again < 4) return no(`近期已尝试，${4 - (st.turn - again)} 季后可再次进行`);
  switch (id) {
    case 'visit': case 'drink': case 'hunt': case 'ask': {
      add('以礼相待', id === 'visit' ? 0.7 : 0.6);
      if (knows) add(`性情${TEMPER[t].name}`, TASTE[id]?.[t] ?? 0); else add('性情未知', 0);
      if (id === 'hunt') add(to.war >= 13 ? '武将出身' : '不擅弓马', to.war >= 13 ? 0.12 : -0.1);
      if (id === 'ask') add('主公的谋略', (R0.wit - 10) * 0.015);
      add(like >= 0 ? '以往的交情' : '以往的嫌隙', like / 300);
      break;
    }
    case 'gift': {
      const p = PRESENTS.find((x) => x.id === g) ?? PRESENTS[0];
      if (other && atWar(st, f, other)) return no('两方交战，无法送礼');
      add('以礼相赠', 0.65);
      if (knows) { add(`性情${TEMPER[t].name}`, TASTE.gift[t] ?? 0); if (p.like.includes(t)) add(`喜爱${p.name}`, 0.25); }
      break;
    }
    case 'mend': {
      const foe = foesOf(st, to)[0];
      if (!foe) return no('并无不和的同僚');
      add('主公亲自设宴', 0.45); add('主公的声望', (F.prestige > 100 ? 0.12 : F.prestige / 900) + (hasTrait(R0, '仁德') ? 0.12 : 0));
      add('两人的旧怨', Math.max(-0.35, (liking(st, to, foe) + 35) / 200)); add('两人对主公的态度', (like + liking(st, foe, R0)) / 500);
      if (t === 'yuan' || t === 'yi') add(`性情${TEMPER[t].name}`, 0.1); if (t === 'ji') add('性情多忌', -0.15);
      break;
    }
    case 'claim': add('旧日人情', 1); break;
    case 'probe': case 'split': case 'lure': {
      const spy = char(st, F.advisor) ?? R0;
      if (id !== 'probe' && other && st.facs[other]?.overlord === f) return no('对方为本方附庸');
      if (id === 'lure' && hasTrait(to, '忠义')) return no('具有“忠义”特质，不会改投');
      if (id !== 'probe' && to.sworn && to.sworn === st.facs[to.fac]?.ruler) return no('与其君主为结义兄弟');
      add('派人办理', id === 'probe' ? 0.55 : id === 'split' ? 0.35 : 0.12);
      add(`${spy.name}的谋略`, (spy.wit - 11) * 0.025); if (hasTrait(spy, '奇谋')) add('奇谋', 0.08);
      add('对方的谋略', -(to.wit - 10) * 0.02);
      if (id !== 'probe') {
        add(`对方忠诚（${Math.round(to.loyalty)}）`, (60 - to.loyalty) * (id === 'lure' ? 0.011 : 0.006));
        if (id === 'lure') {
          add('对主公的态度', like / 180);
          const fr = st.chars.filter((c) => c.status === 'active' && c.fac === f && c.id !== R0.id && liking(st, to, c) >= 40)[0]; if (fr) add(`${fr.name}在本方任职`, 0.12);
          add(st.facs[f].prestige >= (st.facs[to.fac]?.prestige ?? 0) ? '本方名望较高' : '本方名望较低', Math.max(-0.1, Math.min(0.1, (F.prestige - (st.facs[to.fac]?.prestige ?? 0)) / 800)));
          if (knows) { if (t === 'tan' || t === 'ming') add(`性情${TEMPER[t].name}`, 0.1); if (t === 'yi') add('性情重义', -0.25); }
          if (to.grip?.by === f) add('本方握有其把柄', 0.35); if (debtTo(to, R0.id)) add('对方欠下人情', 0.25);
        }
      }
      break;
    }
    default: add('握有把柄', 1);
  }
  if (other && isFar(other)) add('路途遥远', -0.15);
  return end();
}
/** 动身。钱当场付，日子到了才见分晓 */
export function startDeed(st: GameState, f: FacId, id: DeedId, toId: string, now: number, g?: string): string | null {
  const to = char(st, toId), F = st.facs[f];
  if (!to || !F) return '无效';
  const o = deedOdds(st, f, id, to, g);
  if (o.block) return o.block;
  const k = deedCost(id, g), d = DEEDS[id];
  F.coin -= k.coin; F.horse -= k.horse;
  const D: Deed = { k: id, to: toId, g, d0: now, due: now + d.days, p: o.p };
  if (d.days <= 1) { st.flags[`dd_${id}_${toId}`] = st.turn; resolve(st, f, D); return null; }
  F.deeds = { ...F.deeds, [d.dark ? 'dark' : 'open']: D };
  st.flags[`dd_${id}_${toId}`] = st.turn;
  return null;
}
export interface DeedEnd { d: Deed; to: Character; ok: boolean; text: string; note?: string; big?: boolean }
/** 到日子了：见分晓 */
export function deedTick(st: GameState, f: FacId, now: number): DeedEnd[] {
  const D = st.facs[f]?.deeds;
  if (!D) return [];
  const out: DeedEnd[] = [];
  for (const k of ['open', 'dark'] as const) {
    const d = D[k];
    if (!d || d.due > now) continue;
    D[k] = undefined;
    const e = resolve(st, f, d);
    if (e) out.push(e);
  }
  if (!D.open && !D.dark) st.facs[f].deeds = undefined;
  return out;
}
const loy = (c: Character, v: number) => { c.loyalty = Math.max(0, Math.min(100, c.loyalty + v)); };
function resolve(st: GameState, f: FacId, d: Deed): DeedEnd | null {
  const to = char(st, d.to), F = st.facs[f], R0 = rulerOf(st, f);
  if (!to || !R0 || to.status === 'dead') return null;
  const id = d.k as DeedId, ok = lucky(st, d.p), n = to.name, me = f === st.player, t = temperOf(to), mine = to.fac === f && to.status !== 'captive';
  const other = to.fac !== f && to.fac !== 'none' ? to.fac : undefined;
  const end = (text: string, note?: string, big = false): DeedEnd => { if (me) log(st, text); return { d, to, ok, text, note, big }; };
  const warm = (v: number, why: string) => { feel(st, to, R0, v, why); feel(st, R0, to, v * 0.6, why); if (mine && to.status === 'active') loy(to, Math.round(v * 0.5)); };
  switch (id) {
    case 'visit': {
      to.known = true;
      if (!ok) { feel(st, to, R0, 2, '登门未遇'); return end(`${R0.name}登门拜访${n}，未能相遇`, '交情略增'); }
      warm(t === 'ming' ? 14 : 10, '主公登门拜访');
      if (to.status === 'free') tale(st, to, `${R0.name}亲自登门拜访`);
      return end(`${R0.name}登门拜访${n}，${t === 'jing' ? '两人寡言而相得' : t === 'hao' ? '两人畅谈至夜' : '相谈甚欢'}`, `交情加深，得知其性情${TEMPER[t].name}`);
    }
    case 'drink': {
      to.known = true;
      if (!ok) { feel(st, to, R0, -5, '酒后言语失和'); return end(`${R0.name}与${n}对饮，言语失和`, '交情略减'); }
      warm(t === 'hao' ? 12 : 8, '对饮甚欢');
      const s = !to.clean && !to.grip && !isF(to) && rand(st) < 0.3 ? secretOf(to) : null;
      if (s) { to.grip = { by: f, k: s, t: st.turn }; return end(`${n}酒后失言，泄露隐情：${SECRETS[s].name}`, '取得把柄', true); }
      return end(`${R0.name}与${n}对饮至夜，交谈融洽`, '交情加深');
    }
    case 'hunt': {
      if (!ok || (!st.tutorial && rand(st) < 0.06)) {
        const hurt = rand(st) < 0.5 ? to : R0;
        if (hurt === to) { feel(st, to, R0, -6, '射猎时受伤'); to.dies = Math.max(to.born + 20, to.dies - 1); return end(`${n}射猎时坠马受伤`, '交情略减，寿命可能缩短'); }
        feel(st, to, R0, 18, '射猎时相救', true); owe(st, R0, to, '射猎时的救命之恩'); tale(st, to, `射猎时救护坠马的${R0.name}`);
        return end(`${R0.name}射猎时坠马，${n}及时救护，使其脱险`, '主公欠下一份人情', true);
      }
      warm(t === 'hao' ? 16 : to.war >= 13 ? 12 : 8, '同往射猎');
      return end(`${R0.name}与${n}出猎三日，收获颇丰`, '交情大幅加深');
    }
    case 'gift': {
      const p = PRESENTS.find((x) => x.id === d.g) ?? PRESENTS[0], hit = p.like.includes(t);
      if (!ok) { to.known = true; feel(st, to, R0, t === 'gang' ? -10 : -2, t === 'gang' ? '以财物相轻' : '礼物不合心意'); return end(t === 'gang' ? `${n}退回${p.name}，表示不受私赠` : `${n}收下${p.name}，反应冷淡`, t === 'gang' ? '其人刚直，厌恶馈赠' : undefined); }
      to.known = to.known || hit;
      warm(hit ? 18 : 9, `获赠${p.name}`);
      if (other && st.facs[other]?.ruler === to.id) rel(st, f, other).opinion = Math.min(100, rel(st, f, other).opinion + (hit ? 10 : 5));
      return end(`${R0.name}以${p.name}赠${n}${hit ? '，甚合其意' : ''}`, hit ? '合其喜好，交情大幅加深' : '交情加深');
    }
    case 'ask': {
      if (!ok) { feel(st, to, R0, 3, '虚心请教'); return end(`${R0.name}向${n}请教，未有所得`); }
      warm(t === 'ming' || t === 'gang' ? 14 : 9, '以礼求教');
      const [k, v, z] = bestSkill(to);
      if (R0[k] < v && R0[k] < 20 && rand(st) < 0.18 + (v - R0[k]) * 0.03) { R0[k] += 1; return end(`${R0.name}向${n}请教数日，颇有所得`, `主公${z} +1`, true); }
      return end(`${R0.name}以弟子之礼向${n}请教${z === '政' ? '治民' : z === '谋' ? '兵机' : z === '武' ? '弓马' : '行阵'}`, '交情加深');
    }
    case 'mend': {
      const foe = foesOf(st, to)[0];
      if (!foe) return null;
      if (!ok) { feel(st, to, R0, -5, '勉强调解'); feel(st, foe, R0, -5, '勉强调解'); return end(`${R0.name}为${n}与${foe.name}调解，未能成功`, '两人均有不满'); }
      st.flags[`reconciled_${[to.id, foe.id].sort().join('_')}`] = true;
      bothFeel(st, to, foe, 40, '经主公调解而和好', true); feel(st, to, R0, 8, '调解旧怨'); feel(st, foe, R0, 8, '调解旧怨');
      tale(st, to, `经主公调解，与${foe.name}和好`); tale(st, foe, `经主公调解，与${n}和好`);
      return end(`${n}与${foe.name}在席间和解`, '此后共事不受影响', true);
    }
    case 'claim': {
      const b = debtTo(to, R0.id);
      if (!b) return null;
      repay(to, R0.id);
      if (mine) { loy(to, 25); feel(st, to, R0, 10, '偿还旧日人情'); return end(`${n}应允所请，以报旧日人情（${b.why}）`, '忠诚 +25'); }
      if (to.status === 'free') { to.fac = f; to.status = 'active'; to.loyalty = 75; to.loc = undefined; return end(`${n}为报旧恩前来投奔`, '加入本方，无须花费', true); }
      if (other) {
        const r = rel(st, f, other);
        if (st.facs[other].ruler === to.id) { r.opinion = Math.min(100, r.opinion + 35); if (r.war && r.score !== undefined && rand(st) < 0.5) { r.war = false; r.score = 0; r.truce = 6; return end(`${n}为报旧恩撤兵`, '两方停战六季', true); } return end(`${n}为报旧恩遣使修好`, '好感 +35'); }
        const g = Math.round(st.facs[other].coin * 0.08); st.facs[other].coin -= g; F.coin += g;
        return end(`${n}为报旧恩，暗中资助钱款`, '获得钱款');
      }
      return null;
    }
    case 'probe': {
      if (!ok) { if (rand(st) < 0.55) { feel(st, to, R0, -14, '遣人打探隐私'); if (mine) loy(to, -8); return end(`打探${n}的人员行迹败露`, '对方已经知情，心生怨恨'); } return end(`${n}门下守口严密，未有所获`); }
      to.known = true;
      const s = secretOf(to);
      if (s) { to.grip = { by: f, k: s, t: st.turn }; return end(`查实${n}${SECRETS[s].name}：${SECRETS[s].note}`, '取得把柄', true); }
      to.clean = true;
      return end(`查访${n}数旬，未发现过失`, `性情${TEMPER[t].name}，无把柄`);
    }
    case 'split': {
      const lord = other ? char(st, st.facs[other]?.ruler) : undefined;
      if (!lord || !other) return null;
      if (!ok) { if (rand(st) < 0.6) { rel(st, f, other).opinion -= 15; return end(`离间${n}的计划败露，书信为${lord.name}所得`, `与${facName(st, other)}好感 −15`); } return end(`${lord.name}阅信后未予理会`); }
      bothFeel(st, to, lord, -28, '因流言而相互猜疑'); loy(to, -24);
      return end(`${lord.name}怀疑${n}不忠，${n}因此不安`, `${n}忠诚 −24`, true);
    }
    case 'lure': {
      const lord = other ? char(st, st.facs[other]?.ruler) : undefined;
      if (!lord || !other) return null;
      if (!ok) { if (rand(st) < 0.6) { rel(st, f, other).opinion -= 18; feel(st, to, lord, 8, '拒绝外人招诱'); return end(`${n}将来使押送${lord.name}处`, `与${facName(st, other)}好感 −18`); } return end(`${n}谢绝邀请，事情未曾泄露`); }
      defect(st, to.id, f); to.loyalty = 62; feel(st, to, R0, 15, '以高位相召'); feel(st, lord, R0, -20, `招诱部下${n}`);
      rel(st, f, other).opinion -= 12; if (debtTo(to, R0.id)) repay(to, R0.id);
      tale(st, to, `弃${lord.name}而归${R0.name}`);
      return end(`${n}离开${lord.name}前来投奔`, '加入本方', true);
    }
    case 'force': {
      loy(to, 35); feel(st, to, R0, -25, '以把柄相胁迫', true); to.grip = undefined; to.clean = true; to.loyMod += 12;
      if (!mine && other) { const sp = Math.round(st.facs[other].coin * 0.06); st.facs[other].coin -= sp; F.coin += sp; loy(to, -45); return end(`${n}秘密交出钱款，请求不予公开`, '获得钱款；其对现任君主的忠诚下降'); }
      return end(`${n}表示服从`, '忠诚 +35，长期 +12；怀恨在心');
    }
    case 'expose': {
      const s = to.grip?.k ?? 'tanmo'; to.grip = undefined; to.clean = true;
      if (!mine && other) { loy(to, -35); bothFeel(st, to, char(st, st.facs[other].ruler), -35, `${SECRETS[s].name}事发`); return end(`${n}${SECRETS[s].name}之事在${facName(st, other)}公开`, `${n}忠诚 −35`); }
      for (const a of st.armies) if (a.gen === to.id) a.gen = undefined;
      for (const c of st.counties) if (c.governor === to.id) c.governor = undefined;
      if (F.advisor === to.id) F.advisor = undefined; if (F.steward === to.id) F.steward = undefined;
      to.titled = false; loy(to, -30); feel(st, to, R0, -40, '当众受辱', true);
      F.legit = Math.min(100, F.legit + 3); for (const c of st.chars) if (c.status === 'active' && c.fac === f && c.id !== R0.id && c.id !== to.id) { loy(c, 2); }
      tale(st, to, `${SECRETS[s].name}事发，被免职`);
      return end(`${n}因${SECRETS[s].name}被当堂免职`, '大义 +3，其余部下忠诚 +2');
    }
    case 'hush': {
      to.grip = undefined; to.clean = true; feel(st, to, R0, 35, '销毁罪证，不予追究', true); owe(st, to, R0, '昔日不予追究之恩'); if (mine) loy(to, 15);
      tale(st, to, `${R0.name}销毁其罪证，不予追究`);
      return end(`${R0.name}当面销毁罪证，${n}拜谢而去`, `交情 +35${mine ? '，忠诚 +15' : ''}；对方欠下一份人情`);
    }
  }
  return null;
}
/** 两人如今是什么交情，一句话 */
export const bond = (st: GameState, a: Character, b: Character) => tieName(liking(st, a, b));
/** 陪伴家人用：配偶是谁 */
export const mate = mateOf;
