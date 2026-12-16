// 184–190：黄巾之乱到群雄割据。正史为骨架：张角病死、论功封赏、凉州之乱、张燕降汉、废史立牧、
// 灵帝崩、董卓进京，到初平元年关东起兵时，天下按史实裂为诸侯（玩家自己的地盘不动）。
// 这些事件只在 184 年剧本里出现；别家的地盘人物到 190 年会“归位”，玩家打下的不受影响。
import { ownerIn, scenarioById, type FacSpec } from '../data/scenarios';
import { SITES } from '../data/sites';
import { active, addMod, alive, type EventDef, tell } from './evkit';
import { enlist, eraTechs, makeFaction, raise, raiseFrom, spawnArmy, transfer } from './factions';
import { kill } from './life';
import type { FacId, GameState } from './types';
import { char, countiesOf, county, log, rel, turnOf as T, yearOf } from './util';
import { initName, refreshName } from './names';

const S190 = () => scenarioById('190');
const in184 = (st: GameState) => st.scenario === '184';
/** 事件的“执笔者”：汉室在就是汉室，否则随便一家活着的电脑势力 */
const world = (st: GameState): FacId | null => {
  if (alive(st, 'han') && st.player !== 'han') return 'han';
  return Object.keys(st.facs).find((f) => f !== st.player && st.facs[f].alive) ?? null;
};
const at = (st: GameState, y: number, s: number) => in184(st) && st.turn === T(y, s);
const between = (st: GameState, a: number, b: number) => in184(st) && st.turn >= a && st.turn <= b;
const hanSites = (st: GameState, juns: string[]) => st.counties.filter((c) => juns.includes(c.jun) && (c.owner === 'han' || c.owner === 'none')).map((c) => c.id);
const say = (st: GameState, title: string, body: string, portrait?: string, effects: string[] = []) => tell(st, st.player, title, body, portrait, effects);
function grant(st: GameState, f: FacId, ids: string[]) {
  for (const id of ids) transfer(st, id, f);
  const F = st.facs[f];
  if (F && county(st, F.capital).owner !== f && ids.length) F.capital = (ids.map((id) => county(st, id)).find((c) => c.kind === 'seat') ?? county(st, ids[0])).id;
}
const vassalsOfHan = (st: GameState) => Object.values(st.facs).filter((F) => F.alive && F.overlord === 'han');
function makeWar(st: GameState, a: FacId, b: FacId) {
  if (!alive(st, a) || !alive(st, b) || a === b) return;
  const r = rel(st, a, b);
  r.war = true; r.ally = false; r.since = st.turn; r.score = 0; r.opinion = Math.min(r.opinion, -50);
}
function endWar(st: GameState, a: FacId, b: FacId) {
  const r = rel(st, a, b);
  r.war = false; r.score = 0;
}
const spec = (id: string, over: Partial<FacSpec> = {}): FacSpec => ({ ...S190().facs.find((x) => x.id === id)!, ...over });

// —— 初平元年：天下按史实裂为诸侯 ——
export function partition(st: GameState) {
  const sc = S190();
  const P = st.player;
  const keep = (f: FacId) => f === P || (!!st.facs[f]?.alive && st.facs[f].overlord === P);
  const dongOk = alive(st, 'dong');
  // 宗藩关系解除（玩家自己的附庸除外）
  for (const F of Object.values(st.facs)) if (F.overlord && F.overlord !== P) { F.overlord = undefined; }
  // 电脑势力的兵马重新编成
  st.armies = st.armies.filter((a) => keep(a.fac));
  // 各家按 190 年的格局立起来
  for (const d of sc.facs) {
    if (keep(d.id)) continue;
    const F = st.facs[d.id];
    if (F?.alive) {
      Object.assign(F, { grain: d.grain, coin: d.coin, manpower: d.manpower, iron: d.iron, horse: d.horse, minor: d.minor, rebel: d.rebel, court: undefined, capital: d.capital });
      F.prestige = Math.max(F.prestige, d.prestige);
      for (const t of [...eraTechs(yearOf(st.turn)), ...(sc.tech?.[d.id] ?? [])]) if (!F.techs.includes(t)) F.techs.push(t);
      const R0 = char(st, d.ruler);
      if (R0 && R0.status === 'active' && (R0.fac === d.id || R0.fac === 'han' || R0.fac === 'none')) { R0.fac = d.id; F.ruler = d.ruler; R0.loyalty = 100; }
      if (F.ruler === d.ruler) initName(st, F, d.name);
      continue;
    }
    const R0 = char(st, d.ruler);
    if (!R0 || R0.status === 'dead' || R0.status === 'captive' || R0.status === 'unborn') continue;
    if (R0.status === 'active' && R0.fac !== 'han' && R0.fac !== 'none' && st.facs[R0.fac]?.alive) continue; // 已在别家任职
    const nf = makeFaction(d, 0, sc.tech?.[d.id] ?? [], yearOf(st.turn));
    if (F) { nf.caps = F.caps; nf.wins = F.wins; }
    st.facs[d.id] = nf;
    R0.fac = d.id; R0.status = 'active'; R0.loyalty = 100; R0.loc = undefined;
    initName(st, nf, d.name);
  }
  // 地盘
  for (const s of SITES) {
    const c = county(st, s.id);
    if (keep(c.owner)) continue;
    let o = ownerIn(sc, s);
    if (o === 'dong' && !dongOk) o = alive(st, 'han') ? 'han' : 'none';
    if (o !== 'none' && !st.facs[o]?.alive) o = 'none';
    if (keep(o) && o !== P) o = 'none';
    if (c.owner !== o) { c.owner = o; c.core = o; c.siege = undefined; c.queue = []; c.governor = undefined; c.captured = st.turn; }
  }
  // 人物归位
  for (const [id, pl] of Object.entries(sc.place)) {
    if (pl === 'dead') continue;
    const c = char(st, id);
    if (!c || c.status === 'dead' || c.status === 'captive') continue;
    if (pl.startsWith('free:')) {
      if (c.status === 'active' && !keep(c.fac) && st.facs[c.fac]?.ruler !== id) { c.fac = 'none'; c.status = 'free'; c.loc = pl.slice(5) || undefined; }
      continue;
    }
    if (keep(pl) && c.status === 'active') continue;
    enlist(st, id, pl, true);
  }
  // 汉室：董卓在则名存实亡；董卓不在，朝廷守着司隶
  if (dongOk && st.facs.han?.alive) {
    const H = st.facs.han;
    H.alive = false;
    for (const ch of st.chars) if (ch.fac === 'han' && ch.status === 'active') { ch.fac = 'none'; ch.status = 'free'; }
    for (const k of Object.keys(st.rels)) if (k.split('|').includes('han')) { st.rels[k].war = false; st.rels[k].ally = false; }
    for (const c of st.counties) if (c.owner === 'han') { c.owner = 'none'; c.core = 'none'; }
    st.flags.emperor = 'dong';
    st.flags.emperorAt = 'jingzhao';
  }
  // 没有地盘的电脑势力就此散去；都城不在手里的换一处
  for (const F of Object.values(st.facs)) {
    if (!F.alive || keep(F.id)) continue;
    const mine = countiesOf(st, F.id);
    if (!mine.length) {
      F.alive = false;
      for (const ch of st.chars) if (ch.fac === F.id && ch.status === 'active') { ch.fac = 'none'; ch.status = 'free'; }
      for (const k of Object.keys(st.rels)) if (k.split('|').includes(F.id)) { st.rels[k].war = false; st.rels[k].ally = false; }
      continue;
    }
    if (county(st, F.capital).owner !== F.id) F.capital = (mine.find((c) => c.kind === 'seat') ?? mine[0]).id;
    F.startCounties = mine.length;
    const R0 = char(st, F.ruler);
    if (!R0 || R0.status !== 'active' || R0.fac !== F.id) {
      const best = st.chars.filter((c) => c.status === 'active' && c.fac === F.id).sort((a, b) => b.lead + b.pol - a.lead - a.pol)[0];
      if (best) { F.ruler = best.id; best.loyalty = 100; refreshName(st, F); }
    }
  }
  // 兵马
  for (const [f, g, loc, inf, cav, arc] of sc.armies) {
    if (!st.facs[f]?.alive || keep(f)) continue;
    spawnArmy(st, f, county(st, loc).owner === f ? loc : st.facs[f].capital, inf, cav, arc, g, st.facs[f].rebel ? 65 : 75);
  }
  for (const F of Object.values(st.facs)) {
    if (!F.alive || keep(F.id) || st.armies.some((a) => a.fac === F.id)) continue;
    spawnArmy(st, F.id, F.capital, 2, F.horse > 8 ? 1 : 0, 0, F.ruler);
  }
  // 外交：电脑势力之间按 190 年重来；玩家与各家的关系照旧
  for (const k of Object.keys(st.rels)) {
    const [a, b] = k.split('|');
    if (keep(a) || keep(b)) continue;
    const r = st.rels[k];
    r.war = false; r.ally = false; r.score = 0; r.truce = 0; r.opinion = Math.round(r.opinion / 3);
  }
  for (const [a, b] of sc.wars) {
    if (!alive(st, a) || !alive(st, b)) continue;
    if (keep(a) || keep(b)) { if (!(P === 'dong' && (a === 'dong' || b === 'dong'))) continue; }
    makeWar(st, a, b);
  }
  for (const [a, b] of sc.allies) if (alive(st, a) && alive(st, b) && !keep(a) && !keep(b)) { const r = rel(st, a, b); r.ally = true; r.opinion = Math.max(r.opinion, 50); }
  for (const [a, b, v] of sc.opinion) if (alive(st, a) && alive(st, b) && !(keep(a) && keep(b))) rel(st, a, b).opinion = v;
  log(st, '关东州郡起兵讨董卓，天下自此分裂');
}

export const HISTORY184: EventDef[] = [
  // —— 中平元年秋：张角病死 ——
  {
    id: 'hj_zhangjiao',
    who: (st) => (alive(st, 'huangjin') ? 'huangjin' : null),
    when: (st) => at(st, 184, 2) && st.facs.huangjin.ruler === 'zhangjiao' && active(st, 'zhangjiao', 'huangjin'),
    make: () => ({
      title: '大贤良师病逝', portrait: '张角',
      body: '张角在广宗病死。皇甫嵩随后开棺戮尸，传首京师。张梁、张宝收拾余众，仍号“黄天”，但人心已散了一半。',
      options: [{ id: 'ok', label: '黄天当立，誓死不降', effects: ['张角去世，由张梁或张宝继位', '黄巾全军士气 −10'] }],
    }),
    apply: (st) => {
      const F = st.facs.huangjin;
      F.heir = active(st, 'zhangliang', 'huangjin') ? 'zhangliang' : active(st, 'zhangbao', 'huangjin') ? 'zhangbao' : undefined;
      kill(st, char(st, 'zhangjiao')!, '病逝');
      for (const a of st.armies) if (a.fac === 'huangjin') a.morale = Math.max(10, a.morale - 10);
      if (st.player !== 'huangjin') say(st, '张角病死', '黄巾首领张角病死于广宗，皇甫嵩开棺斩尸，把首级送往洛阳。黄巾余众由张梁、张宝统领，声势大减。', '张角');
    },
  },
  // —— 中平元年冬：广宗、下曲阳、宛城之战，黄巾主力覆灭 ——
  {
    id: 'hj_huangtian',
    who: (st) => (alive(st, 'huangjin') && st.player !== 'huangjin' ? 'huangjin' : null),
    when: (st) => at(st, 184, 3) && alive(st, 'han'),
    make: () => ({ title: '黄巾主力覆灭', body: '', options: [{ id: 'ok', label: '知道了', effects: [] }] }),
    apply: (st) => {
      const lost = countiesOf(st, 'huangjin').map((c) => c.id);
      for (const [id, how] of [['zhangliang', '战死于广宗'], ['zhangbao', '战死于下曲阳'], ['zhaohong', '战死于宛城'], ['hanzhong', '降后被杀'], ['sunzhong', '战死于宛城'], ['bocai', '败死于阳翟'], ['pengtuo', '战死于西华'], ['buji', '被擒于仓亭'], ['zhangmancheng', '战死于宛城']] as const) {
        const c = char(st, id);
        if (c && c.status === 'active' && c.fac === 'huangjin') kill(st, c, how, true);
      }
      // 正在围攻的汉臣就近受降；其余归朝廷
      let toVassal = 0;
      for (const id of lost) {
        const by = county(st, id).siege?.by;
        if (by && by !== 'han' && st.facs[by]?.alive && st.facs[by].overlord === 'han') { transfer(st, id, by); toVassal++; } else transfer(st, id, 'han');
      }
      st.armies = st.armies.filter((a) => a.fac !== 'huangjin');
      if (st.facs.huangjin.alive) {
        st.facs.huangjin.alive = false;
        for (const ch of st.chars) if (ch.fac === 'huangjin' && ch.status === 'active') { ch.fac = 'none'; ch.status = 'free'; }
        for (const k of Object.keys(st.rels)) if (k.split('|').includes('huangjin')) { st.rels[k].war = false; st.rels[k].ally = false; }
      }
      log(st, '皇甫嵩破张梁于广宗、斩张宝于下曲阳，朱儁克宛城，黄巾主力覆灭');
      say(st, '黄巾主力覆灭', `十月，皇甫嵩趁夜出兵，在广宗大破张梁，斩首三万，投河而死者五万。十一月又在下曲阳斩杀张宝。朱儁也攻克了宛城。${lost.length ? `黄巾余下的 ${lost.length} 处城池${toVassal ? `，正被围攻的 ${toVassal} 处就近向围城的将领投降，其余` : ''}尽归朝廷。` : ''}余党散入山谷，日后还会复起。`, '皇甫嵩');
    },
  },
  {
    id: 'hj_huangtian_p',
    who: (st) => (st.player === 'huangjin' && alive(st, 'huangjin') ? 'huangjin' : null),
    when: (st) => at(st, 184, 3) && alive(st, 'han'),
    make: () => ({
      title: '官军大至', portrait: '皇甫嵩',
      body: '朝廷倾天下之兵来讨：皇甫嵩、朱儁、卢植诸将合兵，昼夜攻城。广宗、下曲阳首当其冲。',
      options: [{ id: 'ok', label: '黄天当立，死战到底', effects: ['汉军一年内攻势 +10%', '你的军团士气 +10'] }],
    }),
    apply: (st) => {
      addMod(st, 'han', 'att+', '讨贼', 4);
      for (const a of st.armies) if (a.fac === 'huangjin') a.morale = Math.min(100, a.morale + 10);
    },
  },
  // —— 中平元年冬：凉州之乱 ——
  {
    id: 'hj_liangzhou',
    who: world,
    when: (st) => at(st, 184, 3) && !alive(st, 'hansui'),
    make: () => ({ title: '凉州之乱', body: '', options: [{ id: 'ok', label: '知道了', effects: [] }] }),
    apply: (st) => {
      const ok = raise(st, spec('hansui', { name: '凉州叛军', ruler: 'beigongboyu', rebel: true, capital: 'jincheng' }), {
        sites: [...hanSites(st, ['jincheng']), 'huangzhong'], from: ['han', 'none'], officers: ['bianzhang', 'hansui'],
        armies: [['hansui', 'beigongboyu', 'jincheng', 2, 3, 0], ['hansui', 'bianzhang', 'jincheng', 2, 1, 0], ['hansui', 'hansui', 'huangzhong', 1, 2, 0]],
        wars: ['han', ...vassalsOfHan(st).map((F) => F.id)],
      });
      if (ok) say(st, '凉州之乱', '湟中归附的胡人北宫伯玉与先零羌造反，劫持凉州名士边章、韩遂为首领，杀护羌校尉、金城太守，攻掠长安一带。朝廷又多了一路叛军。', '韩遂');
    },
  },
  // —— 中平二年春：论功行赏 ——
  {
    id: 'hj_lungong',
    who: world,
    when: (st) => at(st, 185, 0) && alive(st, 'han'),
    make: () => ({ title: '论功行赏', body: '', options: [{ id: 'ok', label: '知道了', effects: [] }] }),
    apply: (st) => {
      const lines: string[] = [];
      for (const F of vassalsOfHan(st)) {
        const merit = F.wins + 2 * F.caps;
        const pr = Math.min(15, 3 + merit * 2);
        F.prestige += pr; F.legit = Math.min(100, F.legit + 3); F.coin += 30 + merit * 10;
        let what = '';
        if (F.id === 'liubei' && county(st, 'anxi').owner === 'han') { grant(st, 'liubei', ['anxi']); what = '除安喜尉'; }
        else if (F.id === 'cao') { const s = hanSites(st, ['jinan']); if (s.length) { grant(st, 'cao', s); what = '迁济南相'; } }
        else if (F.id === 'sunce') what = '拜别部司马';
        else if (F.id === 'gongsunzan') what = '迁涿令';
        if (F.id === st.player) lines.push(`你的战功：胜仗 ${F.wins}、攻下 ${F.caps} 处，名望 +${pr}${what ? `，${what}` : ''}。`);
        else if (what) lines.push(`${char(st, F.ruler)?.name ?? F.name}${what}。`);
      }
      say(st, '论功行赏', `黄巾主力已破，朝廷论功：皇甫嵩为左车骑将军、领冀州牧，朱儁为右车骑将军。${lines.join('')}`, '皇甫嵩');
    },
  },
  // —— 中平二年：鞭督邮（演义改为张飞所为，正史是刘备亲手） ——
  {
    id: 'hj_duyou',
    who: (st) => (alive(st, 'liubei') ? 'liubei' : null),
    when: (st) => between(st, T(185, 1), T(186, 3)) && county(st, 'anxi').owner === 'liubei' && st.facs.liubei.ruler === 'liubei',
    make: (st) => ({
      title: '鞭督邮', portrait: '张飞',
      body: '朝廷下诏：凡因军功当上地方官的，一律裁汰。督邮来到安喜，称病不见，意在索贿。' + (active(st, 'zhangfei', 'liubei') ? '张飞大怒，把督邮绑在县前马桩上，折柳条鞭打。' : '') + '（《三国志》记作刘备亲自鞭杖二百，《演义》改成张飞。）',
      options: [
        { id: 'whip', label: '解下印绶，挂在督邮颈上，弃官而去', effects: ['安喜归还朝廷', '名望 +10，大义 +5', '张飞忠诚 +10'] },
        { id: 'bear', label: '忍下这口气，花钱打点', effects: ['保住安喜', '钱 −30，大义 −5', '张飞忠诚 −5'] },
      ],
    }),
    apply: (st, f, opt) => {
      const F = st.facs[f];
      const zf = char(st, 'zhangfei');
      if (opt === 'whip') {
        transfer(st, 'anxi', alive(st, 'han') ? 'han' : 'none');
        F.prestige += 10; F.legit = Math.min(100, F.legit + 5);
        if (zf?.fac === f) zf.loyalty = Math.min(100, zf.loyalty + 10);
        log(st, '刘备鞭督邮，弃官亡命');
      } else {
        F.coin -= 30; F.legit -= 5;
        if (zf?.fac === f) zf.loyalty = Math.max(0, zf.loyalty - 5);
      }
    },
    ai: () => 'whip',
  },
  // —— 中平二年：张燕降汉 ——
  {
    id: 'hj_zhangyan',
    who: (st) => (alive(st, 'zhangyan') && st.player !== 'zhangyan' ? 'zhangyan' : null),
    when: (st) => at(st, 185, 1) && alive(st, 'han') && rel(st, 'zhangyan', 'han').war,
    make: () => ({ title: '张燕降汉', body: '', options: [{ id: 'ok', label: '归附', effects: [] }] }),
    apply: (st) => {
      const F = st.facs.zhangyan;
      F.rebel = false; F.overlord = 'han'; F.vassalSince = st.turn;
      for (const o of ['han', ...vassalsOfHan(st).map((x) => x.id)]) endWar(st, 'zhangyan', o);
      for (const k of Object.keys(st.rels)) if (k.split('|').includes('zhangyan')) st.rels[k].ally = false;
      rel(st, 'zhangyan', 'han').opinion = 20;
      log(st, '张燕遣使乞降，拜平难中郎将，领河北诸山谷事');
      say(st, '张燕降汉', '黑山张燕号称部众百万，朝廷无力征讨。张燕遣使请降，被拜为平难中郎将，还能向朝廷举荐人才。', '张燕');
    },
  },
  // —— 中平四年：士燮为交趾太守 ——
  {
    id: 'hj_shixie',
    who: world,
    when: (st) => at(st, 187, 0) && alive(st, 'han') && !alive(st, 'shixie'),
    make: () => ({ title: '士燮守交趾', body: '', options: [{ id: 'ok', label: '知道了', effects: [] }] }),
    apply: (st) => { raiseFrom(st, S190(), 'shixie', { overlord: 'han', sites: hanSites(st, ['jiaozhi']) }); },
  },
  // —— 中平四年：韩遂杀边章、北宫伯玉；马腾、王国起兵 ——
  {
    id: 'hj_liangzhou2',
    who: world,
    when: (st) => at(st, 187, 1),
    make: () => ({ title: '凉州再乱', body: '', options: [{ id: 'ok', label: '知道了', effects: [] }] }),
    apply: (st) => {
      const H = st.facs.hansui;
      if (H?.alive && active(st, 'hansui', 'hansui') && H.ruler !== 'hansui') {
        for (const id of ['bianzhang', 'beigongboyu']) { const c = char(st, id); if (c && c.status === 'active' && c.fac === 'hansui') { if (H.ruler === id) H.heir = 'hansui'; kill(st, c, '为韩遂所杀', true); } }
        H.ruler = 'hansui'; H.fixed = undefined; refreshName(st, H); char(st, 'hansui')!.loyalty = 100;
      }
      const ok = alive(st, 'han') && raise(st, spec('mateng', { rebel: true }), {
        sites: hanSites(st, ['hanyang']), officers: ['wangguo', 'pangde'],
        armies: [['mateng', 'mateng', 'hanyang', 2, 3, 0], ['mateng', 'wangguo', 'hanyang', 2, 1, 0]],
        wars: ['han', ...vassalsOfHan(st).map((F) => F.id)], allies: alive(st, 'hansui') ? ['hansui'] : [],
      });
      say(st, '凉州再乱', `韩遂杀了边章、北宫伯玉，吞并其众。${ok ? '凉州刺史耿鄙前去讨伐，兵败身死；他手下的司马马腾也反了，与韩遂共推汉阳人王国为首，劫掠长安一带。' : ''}`, '马腾');
    },
  },
  // —— 中平四年：张纯、张举引乌桓反 ——
  {
    id: 'hj_zhangchun',
    who: (st) => (alive(st, 'wuhuan') && st.player !== 'wuhuan' ? 'wuhuan' : null),
    when: (st) => at(st, 187, 2) && alive(st, 'han'),
    make: () => ({ title: '张纯之乱', body: '', options: [{ id: 'ok', label: '知道了', effects: [] }] }),
    apply: (st) => {
      const W = st.facs.wuhuan;
      W.overlord = undefined;
      makeWar(st, 'wuhuan', 'han');
      for (const F of vassalsOfHan(st)) makeWar(st, 'wuhuan', F.id);
      log(st, '张纯、张举引乌桓丘力居反，张举自称天子');
      say(st, '张纯之乱', '前中山相张纯与泰山太守张举，勾结乌桓首领丘力居造反，劫掠青、徐、幽、冀四州。张举竟自称天子。公孙瓒以骑都尉身份领兵征讨。', '丘力居');
    },
  },
  // —— 中平四年冬：孙坚为长沙太守；陶谦为徐州刺史 ——
  {
    id: 'hj_changsha',
    who: (st) => (alive(st, 'sunce') && st.facs.sunce.overlord === 'han' ? 'sunce' : null),
    when: (st) => at(st, 187, 3) && hanSites(st, ['changsha']).length > 0,
    make: (st) => ({
      title: '长沙太守', portrait: '孙坚',
      body: '长沙贼人区星自称将军，聚众万余，围攻城邑。朝廷任孙坚为长沙太守。孙坚到任后亲率将士，一个月内便击破区星。',
      options: [{ id: 'ok', label: '赴任长沙', effects: [`得长沙郡 ${hanSites(st, ['changsha']).length} 处地方`, '名望 +5'] }],
    }),
    apply: (st, f) => { grant(st, f, hanSites(st, ['changsha'])); st.facs[f].prestige += 5; st.facs[f].capital = 'changsha'; },
  },
  {
    id: 'hj_taoqian',
    who: world,
    when: (st) => at(st, 187, 3) && alive(st, 'han') && !alive(st, 'taoqian'),
    make: () => ({ title: '陶谦刺徐州', body: '', options: [{ id: 'ok', label: '知道了', effects: [] }] }),
    apply: (st) => {
      if (raiseFrom(st, S190(), 'taoqian', { overlord: 'han' })) say(st, '陶谦刺徐州', '徐州黄巾复起，朝廷以陶谦为徐州刺史。陶谦到任，击破黄巾，以臧霸、孙观为将，徐州暂安。', '陶谦');
    },
  },
  // —— 中平五年：白波、废史立牧、羌渠被杀、青州黄巾、宋建 ——
  {
    id: 'hj_baibo',
    who: world,
    when: (st) => at(st, 188, 0) && !alive(st, 'baibo'),
    make: () => ({ title: '白波起事', body: '', options: [{ id: 'ok', label: '知道了', effects: [] }] }),
    apply: (st) => {
      const from = ['han', 'none', ...(st.player === 'dong' ? [] : ['dong'])];
      const ok = raiseFrom(st, S190(), 'baibo', { from, wars: ['han', ...vassalsOfHan(st).map((F) => F.id)] });
      if (ok) say(st, '白波贼起', '黄巾余党郭太等人在西河白波谷起事，号称白波军，部众十余万，劫掠太原、河东。', '郭太');
    },
  },
  {
    id: 'hj_mu',
    who: world,
    when: (st) => at(st, 188, 1) && alive(st, 'han'),
    make: () => ({ title: '废史立牧', body: '', options: [{ id: 'ok', label: '知道了', effects: [] }] }),
    apply: (st) => {
      const got: string[] = [];
      if (!alive(st, 'liuzhang') && raiseFrom(st, S190(), 'liuzhang', { overlord: 'han' })) got.push('刘焉为益州牧');
      if (!alive(st, 'liuyu') && raiseFrom(st, S190(), 'liuyu', { overlord: 'han' })) got.push('刘虞为幽州牧');
      if (got.length) say(st, '废史立牧', `太常刘焉建议：四方盗贼蜂起，是因为刺史权轻，应改设州牧，选有声望的重臣担任。朝廷采纳：${got.join('，')}。州牧手握一州军政，日后群雄割据，便由此开始。`, '刘焉');
    },
  },
  {
    id: 'hj_qiangqu',
    who: (st) => (alive(st, 'xiongnu') && st.player !== 'xiongnu' ? 'xiongnu' : null),
    when: (st) => at(st, 188, 1) && active(st, 'qiangqu', 'xiongnu') && active(st, 'yufuluo', 'xiongnu'),
    make: () => ({ title: '羌渠被杀', body: '', options: [{ id: 'ok', label: '知道了', effects: [] }] }),
    apply: (st) => {
      const X = st.facs.xiongnu;
      X.heir = 'yufuluo';
      kill(st, char(st, 'qiangqu')!, '为国人所杀');
      X.overlord = undefined;
      say(st, '羌渠被杀', '朝廷屡次征发南匈奴兵帮助平叛，匈奴人怕出兵没完没了，杀了单于羌渠。其子於夫罗留在汉地，自立为单于，与白波各部往来劫掠。', '於夫罗');
    },
  },
  {
    id: 'hj_xiyuan',
    who: (st) => (alive(st, 'cao') && st.player === 'cao' ? 'cao' : null),
    when: (st) => at(st, 188, 2) && st.facs.cao.overlord === 'han',
    make: () => ({
      title: '西园八校尉', portrait: '曹操',
      body: '灵帝设西园八校尉，以宦官蹇硕为上军校尉，统领诸将。袁绍为中军校尉，你为典军校尉，同列的还有鲍鸿、淳于琼等。',
      options: [{ id: 'ok', label: '受命', effects: ['名望 +8', '与袁绍、鲍信相识'] }],
    }),
    apply: (st, f) => { st.facs[f].prestige += 8; },
  },
  {
    id: 'hj_qingzhou',
    who: world,
    when: (st) => at(st, 188, 2),
    make: () => ({ title: '青州黄巾', body: '', options: [{ id: 'ok', label: '知道了', effects: [] }] }),
    apply: (st) => {
      const sites = [...hanSites(st, ['lean']), ...['yangan'].filter((id) => ['han', 'none'].includes(county(st, id).owner))];
      if (alive(st, 'huangjin')) {
        if (st.player !== 'huangjin') for (const id of sites) transfer(st, id, 'huangjin');
      } else {
        raiseFrom(st, S190(), 'huangjin', { sites, wars: ['han', ...vassalsOfHan(st).map((F) => F.id)] });
      }
      if (sites.length) say(st, '黄巾复起', '青州、徐州黄巾余众再度起事，攻破郡县，部众数十万。', '管亥');
    },
  },
  {
    id: 'hj_songjian',
    who: world,
    when: (st) => at(st, 188, 3) && !alive(st, 'songjian'),
    make: () => ({ title: '河首平汉王', body: '', options: [{ id: 'ok', label: '知道了', effects: [] }] }),
    apply: (st) => {
      const from = ['han', 'none', ...(st.player === 'hansui' ? [] : ['hansui'])];
      if (raiseFrom(st, S190(), 'songjian', { from, wars: alive(st, 'han') ? ['han'] : [] })) log(st, '宋建在枹罕自号河首平汉王，改元，置百官');
    },
  },
  // —— 中平六年：刘虞招抚乌桓，张纯被杀 ——
  {
    id: 'hj_zhangchun_end',
    who: (st) => (alive(st, 'wuhuan') && st.player !== 'wuhuan' ? 'wuhuan' : null),
    when: (st) => at(st, 189, 0) && alive(st, 'han') && rel(st, 'wuhuan', 'han').war,
    make: () => ({ title: '张纯授首', body: '', options: [{ id: 'ok', label: '知道了', effects: [] }] }),
    apply: (st) => {
      for (const o of ['han', ...vassalsOfHan(st).map((F) => F.id)]) if (o !== st.player) { endWar(st, 'wuhuan', o); rel(st, 'wuhuan', o).truce = 8; }
      st.facs.wuhuan.overlord = 'han';
      log(st, '刘虞遣使招谕乌桓，丘力居归降；张纯为门客王政所杀，传首刘虞');
    },
  },
  // —— 中平六年夏：灵帝崩 ——
  {
    id: 'hj_lingdi',
    who: world,
    when: (st) => at(st, 189, 1) && alive(st, 'han') && st.facs.han.ruler === 'lingdi',
    make: () => ({ title: '灵帝崩', body: '', options: [{ id: 'ok', label: '知道了', effects: [] }] }),
    apply: (st) => {
      const H = st.facs.han;
      if (active(st, 'shaodi', 'han')) H.heir = 'shaodi';
      kill(st, char(st, 'lingdi')!, '崩于南宫', true);
      H.legit = Math.max(0, H.legit - 15);
      say(st, '灵帝崩', '中平六年四月，灵帝崩于南宫嘉德殿。皇子刘辩即位，何太后临朝，大将军何进与太傅袁隗辅政。何进与袁绍谋诛宦官，太后不许；何进召并州牧董卓、东郡太守桥瑁等引兵向京城，以胁太后。', '何进');
    },
  },
  // —— 中平六年秋：何进被杀，董卓进京 ——
  {
    id: 'hj_dongzhuo',
    who: (st) => (alive(st, 'dong') && alive(st, 'han') ? 'dong' : null),
    when: (st) => at(st, 189, 2),
    make: () => ({
      title: '董卓进京', portrait: '董卓',
      body: '何进入宫，被张让等宦官杀害。袁绍、袁术领兵冲入宫中，诛杀宦官两千余人；张让劫持少帝出逃，投河而死。董卓引兵到北邙迎回天子，进入洛阳，吞并何进兄弟的部众，又诱使吕布杀了执金吾丁原，收编其军。京城兵权，尽在你手。',
      options: [
        { id: 'feili', label: '废少帝，立陈留王，自为相国', effects: ['得司隶诸郡与天子', '吕布、张辽、高顺来投', '名望 +15，大义 −15'] },
        { id: 'fuzheng', label: '奉少帝辅政，徐图大事', effects: ['得司隶诸郡与天子', '吕布、张辽、高顺来投', '名望 +5，大义 +5'] },
      ],
    }),
    apply: (st, f, opt) => {
      const D = st.facs.dong;
      for (const [id, how] of [['hejin', '为宦官所杀'], ['zhangrang', '投河而死'], ['zhaozhong', '为袁绍所杀'], ['dingyuan', '为吕布所杀']] as const) {
        const c = char(st, id);
        if (c && c.status !== 'dead' && c.fac !== st.player) kill(st, c, how, true);
      }
      for (const id of ['lvbu', 'zhangliao', 'gaoshun']) enlist(st, id, 'dong', true);
      const sl = hanSites(st, ['henan', 'hongnong', 'jingzhao', 'pingyi', 'fufeng']);
      grant(st, 'dong', sl);
      D.overlord = undefined; D.capital = 'henan';
      st.flags.emperor = 'dong'; st.flags.emperorAt = 'henan';
      if (opt === 'feili') { D.prestige += 15; D.legit = Math.max(0, D.legit - 15); log(st, '董卓废少帝为弘农王，立陈留王刘协，是为献帝'); }
      else { D.prestige += 5; D.legit = Math.min(100, D.legit + 5); }
      for (const o of Object.keys(st.facs)) if (o !== 'dong' && st.facs[o].alive && !st.facs[o].rebel) rel(st, 'dong', o).opinion -= 20;
      if (f !== st.player) say(st, '董卓进京', '何进为宦官所杀，袁绍尽诛宦官。董卓引凉州兵入洛阳，诱吕布杀丁原、并其众，废少帝、立陈留王，自任相国，佩剑着履上殿，入朝不必趋行。袁绍、曹操先后出逃，天下侧目。', '董卓');
    },
    ai: () => 'feili',
  },
  // 董卓不在了：宦官与外戚同归于尽，朝廷苟延
  {
    id: 'hj_luanzheng',
    who: world,
    when: (st) => at(st, 189, 2) && !alive(st, 'dong') && alive(st, 'han'),
    make: () => ({ title: '宫中之变', body: '', options: [{ id: 'ok', label: '知道了', effects: [] }] }),
    apply: (st) => {
      for (const [id, how] of [['hejin', '为宦官所杀'], ['zhangrang', '投河而死'], ['zhaozhong', '为袁绍所杀']] as const) {
        const c = char(st, id);
        if (c && c.status !== 'dead' && c.fac !== st.player) kill(st, c, how, true);
      }
      st.facs.han.legit = Math.max(0, st.facs.han.legit - 20);
      say(st, '宫中之变', '何进为宦官所杀，袁绍尽诛宦官。京师无强兵可依，朝廷威令不出洛阳，州牧郡守各自拥兵。', '袁绍');
    },
  },
  // —— 初平元年春：关东起兵，天下分裂 ——
  {
    id: 'hj_liebu',
    who: world,
    when: (st) => at(st, 190, 0),
    make: () => ({ title: '天下分裂', body: '', options: [{ id: 'ok', label: '知道了', effects: [] }] }),
    apply: (st) => {
      const sd = char(st, 'shaodi');
      if (sd && sd.status !== 'dead' && sd.fac !== st.player && alive(st, 'dong')) kill(st, sd, '为李儒所鸩', true);
      partition(st);
      const P = st.player;
      say(st, '天下分裂', alive(st, 'dong')
        ? '初平元年正月，关东州郡起兵讨董卓，推渤海太守袁绍为盟主。韩馥、孔伷、刘岱、王匡、张邈、桥瑁、袁遗、鲍信、袁术各拥数万之众。董卓挟天子西迁长安，焚洛阳宫室。从此州郡各自为政：你已不再是谁的臣属，地盘、人物、兵马都由自己打算。'
        : '初平元年，朝廷威令不行，州牧郡守各据一方。从此州郡各自为政：你已不再是谁的臣属，地盘、人物、兵马都由自己打算。',
      '袁绍', [`各家地盘按初平元年史实排定；你的 ${countiesOf(st, P).length} 处地方不变`]);
    },
  },
  {
    id: 'hj_mengzhu',
    who: (st) => (st.player !== 'dong' && alive(st, 'dong') && alive(st, st.player) && st.fired.includes('hj_liebu') ? st.player : null),
    when: (st) => in184(st) && st.turn === T(190, 0) && !rel(st, st.player, 'dong').war,
    make: () => ({
      title: '关东会盟', portrait: '袁绍',
      body: '东郡太守桥瑁假托三公的名义，传檄各州郡，历数董卓罪状。诸侯会盟于酸枣，设坛歃血，推袁绍为盟主。盟主派人来邀你共讨国贼。',
      options: [
        { id: 'join', label: '歃血为盟，共讨国贼', effects: ['与董卓开战', '名望 +10，大义 +5', '与关东诸侯好感 +20'] },
        { id: 'stay', label: '按兵不动，坐观成败', effects: ['大义 −5'] },
      ],
    }),
    apply: (st, f, opt) => {
      const F = st.facs[f];
      if (opt === 'join') {
        makeWar(st, f, 'dong');
        F.prestige += 10; F.legit = Math.min(100, F.legit + 5);
        for (const o of Object.keys(st.facs)) if (o !== f && st.facs[o].alive && rel(st, o, 'dong').war) rel(st, f, o).opinion += 20;
        log(st, `${F.name}会盟酸枣`);
      } else F.legit -= 5;
    },
  },
];
