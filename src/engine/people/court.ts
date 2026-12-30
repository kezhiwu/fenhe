// 人物互动（参考十字军之王的人际交互）：结义、联姻、义子、劝学、放逐、赐死、宴饮、俘虏处置；
// 两家联姻；将相不和。数值都放在 COURT 里，界面和电脑共用。
import type { Character, FacId, GameState } from '../core/types';
import { dropMods } from '../core/memo';
import { ageOf, atWar, char, facName, hasTrait, log, lucky, rand, rel, tale } from '../core/util';
import { tally } from '../world/annals';
import { APART, apart, destined } from '../world/facts';
import { isF, wivesOf } from '../world/family';
import { join, leave } from '../world/staff';
import { giveKin, matchHouses } from './home';
import { kill, succession } from './life';
import { bothFeel, feel, liking, mourn } from './ties';

export const COURT = {
  swear: { prestige: 25, minLoy: 70, max: 3 },
  marry: { coin: 60, minLoy: 40, loy: 10 },
  adopt: { prestige: 15, maxAge: 25, minLoy: 55, loy: 10 },
  study: { coin: 50, maxAge: 35, cd: 8 },
  feast: { coin: 20, per: 4, cd: 8, loy: 8 },
  exile: { legit: 3 },
  execute: { legit: 8, loy: 5 },
  release: { prestige: 3, opinion: 15 },
  behead: { legit: 3, prestige: 2 },
  persuade: { prestige: 10 },
  kin: { coin: 100, need: 30, opinion: 30 },
};

const mineOk = (st: GameState, ch: Character | undefined) => !!ch && ch.status === 'active' && ch.fac === st.player && st.facs[ch.fac]?.ruler !== ch.id;
const rulerOf = (st: GameState, ch: Character) => st.facs[ch.fac]?.ruler;
/** 是不是主公的骨肉兄弟 */
export function isBlood(st: GameState, ch: Character, rulerId: string | undefined): boolean {
  const R0 = char(st, rulerId);
  if (!R0) return false;
  return ch.father === R0.id || R0.father === ch.id || (!!ch.father && ch.father === R0.father);
}
export const swornOf = (st: GameState, rulerId: string) => st.chars.filter((c) => c.status === 'active' && c.sworn === rulerId);

// —— 对本方人物 ——
export function whySwear(st: GameState, id: string): string | null {
  const ch = char(st, id);
  if (!ch || !mineOk(st, ch)) return '无效';
  const r = rulerOf(st, ch)!;
  const F = st.facs[ch.fac];
  if (ch.sworn === r) return '已经结义';
  if (isBlood(st, ch, r)) return '已为血亲';
  if (ch.loyalty < COURT.swear.minLoy) return `忠诚要到 ${COURT.swear.minLoy}`;
  if (swornOf(st, r).length >= COURT.swear.max) return `结义最多 ${COURT.swear.max} 人`;
  if (F.prestige < COURT.swear.prestige) return '名望不足';
  return null;
}
export function swear(st: GameState, id: string) {
  if (whySwear(st, id)) return;
  const ch = char(st, id)!;
  const F = st.facs[ch.fac];
  F.prestige -= COURT.swear.prestige;
  ch.sworn = F.ruler;
  bothFeel(st, ch, char(st, F.ruler), 20, '焚香结义', true);
  ch.loyalty = Math.min(100, ch.loyalty + 15);
  tale(st, ch, `与${char(st, F.ruler)?.name}焚香结义`);
  log(st, `${char(st, F.ruler)?.name}与${ch.name}焚香结义，誓同生死`);
}
export function whyMarry(st: GameState, id: string): string | null {
  const ch = char(st, id);
  if (!ch || !mineOk(st, ch)) return '无效';
  const r = rulerOf(st, ch)!;
  if (ch.inlaw === r) return '已是姻亲';
  if (isBlood(st, ch, r)) return '同宗不婚';
  if (isF(ch)) return '女子的婚事须在议婚中办理';
  if (wivesOf(st, ch.id).length >= 3) return '已有三位妻室';
  if (ch.loyalty < COURT.marry.minLoy) return `忠诚要到 ${COURT.marry.minLoy}`;
  if (st.facs[ch.fac].coin < COURT.marry.coin) return '钱不足';
  return null;
}
export function marry(st: GameState, id: string) {
  if (whyMarry(st, id)) return;
  const ch = char(st, id)!;
  const F = st.facs[ch.fac];
  F.coin -= COURT.marry.coin;
  ch.inlaw = F.ruler;
  giveKin(st, F.id, ch);
  feel(st, ch, F.ruler, 20, '以宗室女相许', true);
  ch.loyalty = Math.min(100, ch.loyalty + COURT.marry.loy);
  tale(st, ch, `与${char(st, F.ruler)?.name}家联姻`);
  log(st, `${char(st, F.ruler)?.name}以宗女妻${ch.name}，结为姻亲`);
}
export function whyAdopt(st: GameState, id: string): string | null {
  const ch = char(st, id);
  if (!ch || !mineOk(st, ch)) return '无效';
  const r = rulerOf(st, ch)!;
  if (ch.adopted === r) return '已是义子';
  if (isBlood(st, ch, r)) return '已为血亲';
  const fa = char(st, ch.father);
  if (fa && fa.status === 'active') return '生父尚在';
  if (ageOf(st, ch) > COURT.adopt.maxAge) return `年过 ${COURT.adopt.maxAge}`;
  if (ch.loyalty < COURT.adopt.minLoy) return `忠诚要到 ${COURT.adopt.minLoy}`;
  if (st.facs[ch.fac].prestige < COURT.adopt.prestige) return '名望不足';
  return null;
}
export function adopt(st: GameState, id: string) {
  if (whyAdopt(st, id)) return;
  const ch = char(st, id)!;
  const F = st.facs[ch.fac];
  F.prestige -= COURT.adopt.prestige;
  ch.adopted = F.ruler;
  bothFeel(st, ch, char(st, F.ruler), 15, '收为义子', true);
  ch.loyalty = Math.min(100, ch.loyalty + COURT.adopt.loy);
  tale(st, ch, `拜${char(st, F.ruler)?.name}为义父`);
  log(st, `${char(st, F.ruler)?.name}收${ch.name}为义子`);
}
export function whyStudy(st: GameState, id: string): string | null {
  const ch = char(st, id);
  if (!ch || ch.status !== 'active' || ch.fac !== st.player) return '无效';
  if (ageOf(st, ch) > COURT.study.maxAge) return `年过 ${COURT.study.maxAge}，不能再受教`;
  if (ch.studied !== undefined && st.turn - ch.studied < COURT.study.cd) return `${COURT.study.cd - (st.turn - ch.studied)} 季后可再学`;
  if (ch.wit >= 20 && ch.pol >= 20 && ch.lead >= 20) return '能力已达上限';
  if (st.facs[ch.fac].coin < COURT.study.coin) return '钱不足';
  return null;
}
/** 劝学：谋 +1，统或政 +1；谋到 16 有机会学成“奇谋” */
export function study(st: GameState, id: string): string {
  if (whyStudy(st, id)) return '';
  const ch = char(st, id)!;
  st.facs[ch.fac].coin -= COURT.study.coin;
  ch.studied = st.turn;
  const up: string[] = [];
  if (ch.wit < 20) { ch.wit += 1; up.push('谋 +1'); }
  if (rand(st) < 0.5 ? ch.lead < 20 : ch.pol >= 20) { if (ch.lead < 20) { ch.lead += 1; up.push('统 +1'); } }
  else if (ch.pol < 20) { ch.pol += 1; up.push('政 +1'); }
  if (ch.wit >= 16 && !hasTrait(ch, '奇谋') && rand(st) < 0.25) { ch.traits.push('奇谋'); up.push('学成“奇谋”'); }
  dropMods(st.facs[ch.fac]); // 若有官职，那把椅子给的加成跟着涨
  const msg = `${ch.name}折节读书，${up.join('，')}`;
  log(st, msg);
  return msg;
}
export function whyExile(st: GameState, id: string): string | null {
  const ch = char(st, id);
  if (!ch || !mineOk(st, ch)) return '无效';
  return null;
}
export function exile(st: GameState, id: string) {
  if (whyExile(st, id)) return;
  const ch = char(st, id)!;
  const F = st.facs[ch.fac];
  F.legit = Math.max(0, F.legit - COURT.exile.legit);
  for (const c of st.chars) if (c.status === 'active' && c.fac === ch.fac && c.id !== id && c.id !== F.ruler && liking(st, c, ch) >= 40) { c.loyalty = Math.max(0, c.loyalty - 8); feel(st, c, F.ruler, -15, `放逐${ch.name}`); }
  feel(st, ch, F.ruler, -45, '曾遭放逐', true);
  leave(st, ch, F.capital);
  ch.sworn = undefined; ch.adopted = undefined; ch.inlaw = undefined;
  log(st, `${ch.name}被放逐，流落${st.counties.find((c) => c.id === F.capital)?.name ?? '民间'}`);
}
export function whyExecute(st: GameState, id: string): string | null {
  const ch = char(st, id);
  if (!ch || !mineOk(st, ch)) return '无效';
  if (st.facs[ch.fac].legit < COURT.execute.legit) return '大义不足';
  return null;
}
export function execute(st: GameState, id: string) {
  if (whyExecute(st, id)) return;
  const ch = char(st, id)!;
  const f = ch.fac;
  const F = st.facs[f];
  F.legit -= COURT.execute.legit;
  mourn(st, ch, char(st, F.ruler), `赐死${ch.name}`);
  kill(st, ch, '被赐死', false);
  if (f === st.player) tally(st, 'nujian');
  for (const c of st.chars) if (c.status === 'active' && c.fac === f && c.id !== F.ruler) c.loyalty = Math.max(0, c.loyalty - COURT.execute.loy);
}
export function whyFeast(st: GameState, f: FacId): string | null {
  const F = st.facs[f];
  if (F.feast !== undefined && st.turn - F.feast < COURT.feast.cd) return `${COURT.feast.cd - (st.turn - F.feast)} 季后可再次宴饮`;
  if (F.coin < feastCost(st, f)) return '钱不足';
  return null;
}
export const feastCost = (st: GameState, f: FacId) => COURT.feast.coin + COURT.feast.per * st.chars.filter((c) => c.status === 'active' && c.fac === f).length;
export function feast(st: GameState, f: FacId) {
  if (whyFeast(st, f)) return;
  const F = st.facs[f];
  F.coin -= feastCost(st, f);
  F.feast = st.turn;
  for (const c of st.chars) if (c.status === 'active' && c.fac === f && c.id !== F.ruler) c.loyalty = Math.min(100, c.loyalty + COURT.feast.loy);
  if (f === st.player) log(st, `${char(st, F.ruler)?.name}宴饮群臣，忠诚上升`);
}

// —— 俘虏 ——
/** 劝降成功率：大义越高越容易；忠义之士、旧主的结义兄弟和骨肉很难劝降 */
export function persuadeChance(st: GameState, f: FacId, id: string): number {
  const ch = char(st, id)!;
  const F = st.facs[f];
  let p = 0.5 + (F.legit - 50) / 100;
  if (hasTrait(ch, '忠义')) p -= 0.3;
  const old = st.facs[ch.fac];
  if (old?.alive && (ch.sworn === old.ruler || isBlood(st, ch, old.ruler) || old.ruler === ch.id)) p -= 0.5;
  if (!old?.alive) p += 0.2;
  if (hasTrait(char(st, F.ruler), '仁德')) p += 0.1;
  const R0 = char(st, F.ruler);
  if (R0) p += liking(st, ch, R0) / 250; // 他怎么看你
  if (st.chars.some((c) => c.status === 'active' && c.fac === f && c.id !== F.ruler && liking(st, ch, c) >= 40)) p += 0.12; // 有知交在你帐下
  return Math.max(0.02, Math.min(0.95, p));
}
/** 俘虏归降。降的若是一家之主，原来那家另立新主（不然两家会是同一个主公） */
function defect(st: GameState, ch: Character, to: FacId) {
  const old = st.facs[ch.fac];
  const wasRuler = !!old?.alive && old.ruler === ch.id;
  join(st, ch, to, 45);
  ch.sworn = undefined; ch.adopted = undefined; ch.inlaw = undefined;
  log(st, `${ch.name}归降${facName(st, to)}`);
  if (wasRuler) succession(st, old.id, ch.id, '降敌');
}
export function persuade(st: GameState, f: FacId, id: string): boolean {
  const ch = char(st, id);
  const F = st.facs[f];
  if (!ch || ch.status !== 'captive' || ch.captor !== f || F.prestige < COURT.persuade.prestige) return false;
  F.prestige -= COURT.persuade.prestige;
  if (lucky(st, persuadeChance(st, f, id))) {
    defect(st, ch, f);
    return true;
  }
  if (f === st.player) log(st, `${ch.name}不肯投降`);
  return false;
}
export function release(st: GameState, f: FacId, id: string) {
  const ch = char(st, id);
  if (!ch || ch.status !== 'captive' || ch.captor !== f) return;
  const old = st.facs[ch.fac];
  ch.captor = undefined;
  feel(st, ch, st.facs[f].ruler, 35, '不杀之恩', true);
  st.facs[f].prestige += COURT.release.prestige;
  if (f === st.player) tally(st, 'ren');
  if (old?.alive) { ch.status = 'active'; rel(st, f, old.id).opinion += COURT.release.opinion; }
  else { ch.status = 'free'; ch.fac = 'none'; }
  log(st, `${facName(st, f)}释放了${ch.name}`);
}
export function behead(st: GameState, f: FacId, id: string) {
  const ch = char(st, id);
  if (!ch || ch.status !== 'captive' || ch.captor !== f) return;
  const F = st.facs[f];
  F.legit = Math.max(0, F.legit - COURT.behead.legit);
  F.prestige += COURT.behead.prestige;
  kill(st, ch, '被斩', false, f);
  if (f === st.player) tally(st, 'jian');
}

// —— 两家联姻 ——
export function kinAcceptance(st: GameState, ai: FacId, other: FacId): { ok: boolean; why: string } {
  const r = rel(st, ai, other);
  if (r.war) return { ok: false, why: '正在交战' };
  if (apart(st, ai, other)) return { ok: false, why: APART };
  if (r.kin) return { ok: false, why: '已是姻亲' };
  const A = st.facs[ai], B = st.facs[other];
  const common = Object.keys(st.facs).some((e) => atWar(st, ai, e) && atWar(st, other, e));
  const v = r.opinion + (r.ally ? 20 : 0) + (common ? 10 : 0) + (B.prestige - A.prestige) * 0.15 + (B.rank - A.rank) * 8;
  return { ok: v >= COURT.kin.need, why: v >= COURT.kin.need ? '愿意联姻' : `意愿 ${Math.round(v)}，需 ${COURT.kin.need}` };
}
export function marryHouses(st: GameState, a: FacId, b: FacId) {
  const A = st.facs[a];
  if (A.coin < COURT.kin.coin || !kinAcceptance(st, b, a).ok) return;
  A.coin -= COURT.kin.coin;
  const r = rel(st, a, b);
  r.kin = true;
  r.opinion = Math.min(100, r.opinion + COURT.kin.opinion);
  const m = matchHouses(st, a, b);
  log(st, m ? `${facName(st, m[0].fac)}${m[0].name}娶${m[1].name}，两家结为姻亲` : `${facName(st, a)}与${facName(st, b)}联姻，结为姻亲`);
}

// —— 将相不和 ——

// —— 每季：电脑处置俘虏；血仇的对象没了就作罢 ——
export function courtTick(st: GameState) {
  for (const ch of st.chars) {
    if (ch.status !== 'captive' || !ch.captor) continue;
    const by = ch.captor;
    if (!st.facs[by]?.alive) { ch.captor = undefined; ch.status = st.facs[ch.fac]?.alive ? 'active' : 'free'; if (ch.status === 'free') ch.fac = 'none'; continue; }
    ch.capturedAt ??= st.turn;
    const held = st.turn - ch.capturedAt;
    if (by === st.player) {
      // 关久了可能逃回去
      if (held > 12 && rand(st) < 0.08 && st.facs[ch.fac]?.alive) { ch.status = 'active'; ch.captor = undefined; log(st, `${ch.name}趁守卫松懈，逃归${facName(st, ch.fac)}`); }
      continue;
    }
    if (held < 1) continue;
    const isRuler = !!st.facs[ch.fac]?.alive && st.facs[ch.fac].ruler === ch.id; // 一家之主不向电脑投降
    if (!isRuler && rand(st) < persuadeChance(st, by, ch.id) * 0.35) { defect(st, ch, by); continue; }
    if (held >= 3) {
      const old = st.facs[ch.fac];
      const enemy = old?.alive && atWar(st, by, old.id);
      if (enemy && rand(st) < 0.25 && !destined(st, ch.id)) kill(st, ch, '被斩', false, by);
      else if (rand(st) < 0.3) { ch.captor = undefined; if (old?.alive) ch.status = 'active'; else { ch.status = 'free'; ch.fac = 'none'; } }
    }
  }
  for (const F of Object.values(st.facs)) if (F.revenge && !st.facs[F.revenge]?.alive) F.revenge = undefined;
}

