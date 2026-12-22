// 部族的故事：犯边、互市、荒年、争立、质子这些常有的事，以及沙摩柯、山越、拔奇、夫余、氐王、羌豪、西域几条长线。
// 正史为骨，演义为趣；条件到了谁都可能碰上，不认死哪一家。
import { HOME_TRIBE, TRIBE } from '../data/tribes';
import { borders, power } from './diplo';
import { active, alive, claim, type EventDef, endWar, facOf, hurtPct, largest, makeWar, moveChar, tellWorld } from './evkit';
import { spawnArmy } from './factions';
import { genChar, kill, makeVassal, vacate } from './life';
import { neighbors } from './map';
import { auxOf, closeMart, isTribe, lendable, lendTroops, raided, sendHome, softBorder, TR, whyMart } from './tribe';
import type { Character, FacId, GameState } from './types';
import { cheng } from './units';
import { allied, armiesOf, atWar, char, countiesOf, county, enemiesOf, facName, log, rand, rel, size, yearOf } from './util';

export const chiefOf = (st: GameState, t: FacId) => char(st, st.facs[t]?.ruler)?.name ?? TRIBE[t].chief;
export const lordOf = (st: GameState, f: FacId) => char(st, st.facs[f]?.ruler)?.name ?? st.facs[f].name;
export const batt = (st: GameState, f: FacId) => armiesOf(st, f).reduce((s, a) => s + size(a), 0);
export const best = (st: GameState, f: FacId, k: 'lead' | 'war' | 'wit' | 'pol') => st.chars.filter((c) => c.status === 'active' && c.fac === f).sort((a, b) => b[k] - a[k])[0] as Character | undefined;
/** 主公身边的人（不算主公自己） */
export const aide = (st: GameState, f: FacId, k: 'lead' | 'war' | 'wit' | 'pol') => st.chars.filter((c) => c.status === 'active' && c.fac === f && c.id !== st.facs[f]?.ruler).sort((a, b) => b[k] - a[k])[0] as Character | undefined;
export const clamp = (p: number, lo = 0.1, hi = 0.9) => Math.max(lo, Math.min(hi, p));
/** 正经诸侯，与这一族地界相接、没有打仗 */
const by = (st: GameState, f: FacId, t: FacId) => alive(st, f) && alive(st, t) && !isTribe(f) && !st.facs[f].court && !st.facs[f].rebel && borders(st, f, t) && !atWar(st, f, t);
const nearTribes = (st: GameState, f: FacId) => Object.keys(TRIBE).filter((t) => t !== f && by(st, f, t));
export const like = (st: GameState, f: FacId, t: FacId, v: number) => { const r = rel(st, f, t); r.opinion = Math.max(-100, Math.min(100, r.opinion + v)); };
export const poor = (st: GameState, f: FacId, coin: number, grain = 0) => (st.facs[f].coin < coin ? '钱不够' : st.facs[f].grain < grain ? '粮不够' : undefined);
/** 寻常小事之间隔开几季，不让人烦 */
const calm = (st: GameState) => st.turn >= Number(st.flags.tr_next ?? 0) && st.turn > st.t0 + 2;
const rest = (st: GameState, n = 4) => { st.flags.tr_next = st.turn + n; };
/** 玩家碰得上就归玩家；否则按史书给某一家电脑（条件更严） */
export const pick = (st: GameState, ok: (f: FacId) => boolean, hist: FacId[]): FacId | null => {
  if (alive(st, st.player) && ok(st.player)) return st.player;
  return hist.find((f) => f !== st.player && alive(st, f) && ok(f)) ?? null;
};
/** 部族归附（事件里说成的，不看寻常门槛） */
const submit = (st: GameState, f: FacId, t: FacId) => { if (alive(st, t) && !st.facs[f].overlord && st.facs[t].overlord !== f) { st.facs[t].overlord = undefined; makeVassal(st, f, t); } };
const KIN_GOOD: Record<string, string> = { man: '丹砂、賨布', yue: '铜铁、竹木', di: '羊马、布匹', qiang: '牛马、皮毛', qi: '马匹、皮毛', dong: '貂皮、名马', xi: '香罽、良马', wo: '班布、真珠', nan: '象牙、沉香', zhu: '明珠、胡椒', qin: '琉璃、珊瑚' };
const RAID_SCENE: Record<string, string> = {
  qi: '秋高马肥，烽火连举三台。胡骑数千越塞而入，掠了牛羊人口，马蹄印一直伸到城下。',
  qiang: '羌骑从山口里涌出来，抢了秋粮，烧了两处亭障，驱着牛羊正往回走。',
  di: '氐人趁夜下山，围了边上的坞堡，把仓里的粟米搬了个干净。',
  man: '蛮兵披发跣足，乘小舟沿溪而下，劫了官仓，敲着铜鼓退回山里。',
  yue: '山民从密林里杀出，攻破两处乡亭，夺了耕牛和铁器，转眼又没入山中。',
  dong: '东夷步骑渡水来寇，边县闭门自守，城外的庄稼和人口被卷去不少。',
  xi: '胡骑断了驿道，劫了一队商旅，边城的烽燧举火求援。',
  wo: '倭船数十艘夜泊海口，上岸掠了渔村，天明已扬帆远去。',
  nan: '徼外兵乘船沿海北上，烧了边县的官寺，掳去吏民数百。',
  zhu: '西来的骑兵越过山口，掠了边城的市集，驮着财货回去了。',
  qin: '异国的兵马越界而来，围了边城数日，取了赎金才退。',
};
const chase = (st: GameState, f: FacId, t: FacId, at: string) => {
  const near = armiesOf(st, f).filter((a) => a.loc === at || neighbors(at).includes(a.loc));
  const mine = near.reduce((s, a) => s + size(a) * (0.5 + a.morale / 200), 0), g = near.map((a) => char(st, a.gen)).filter((x): x is Character => !!x).sort((a, b) => b.lead - a.lead)[0];
  return { near, g, p: near.length ? clamp(0.3 + mine / Math.max(2, batt(st, t)) * 0.25 + ((g?.lead ?? 7) - 10) * 0.03) : 0 };
};

export const TRIBE_TALES: EventDef[] = [
  // ———————— 常有的事 ————————
  {
    id: 'tr_raid', repeat: true,
    who: (st) => (st.flags.raidBy ? st.player : null),
    when: (st, f) => {
      const t = String(st.flags.raidBy), at = String(st.flags.raidAt);
      if (alive(st, t) && !atWar(st, f, t) && county(st, at)?.owner === f) return true;
      st.flags.raidBy = ''; return false;
    },
    make: (st, f) => {
      const t = String(st.flags.raidBy), at = String(st.flags.raidAt), T = st.facs[t], c = county(st, at);
      st.flags.raidBy = '';
      const { p, near, g } = chase(st, f, t, at);
      return {
        title: '边城告警', portrait: chiefOf(st, t), data: { t, at },
        body: `${T.name}来犯${c.name}。${RAID_SCENE[TRIBE[t].kind]}`,
        options: [
          { id: 'zhui', label: g ? `令${g.name}出塞追击` : '点兵出塞追击', effects: near.length ? [`${cheng(p)}把握：夺回所掠，斩其前锋，名望 +5`, '追不上便损兵一成半，边民仍受其害'] : [], disabled: near.length ? undefined : '边上没有可调的兵' },
          { id: 'shou', label: '闭门清野，由他去抢', effects: ['粮、钱略有损失', '边城民心 −4'] },
          { id: 'ci', label: '遣使诘问，赐以缯帛', effects: ['钱 −50', '夺回大半人口，好感 +18'], disabled: poor(st, f, 50) },
          { id: 'shi', label: '许他开市，以货易货', effects: ['钱 −40，与其互市', '好感 +25，互市之时不再犯边'], disabled: rel(st, f, t).mart !== undefined ? '已有互市' : poor(st, f, 40) },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const t = String(ev.data?.t), c = county(st, String(ev.data?.at));
      if (!alive(st, t)) return;
      const F = st.facs[f], r = rel(st, f, t);
      st.flags[`fan_${t}_${f}`] = st.turn;
      if (opt === 'ci') { F.coin -= 50; like(st, f, t, 18); return; }
      if (opt === 'shi') { F.coin -= 40; r.mart = st.turn; r.opinion = Math.max(0, r.opinion + 25); log(st, `${F.name}与${facName(st, t)}开关互市`); return; }
      if (opt === 'shou') { raided(st, t, c, 0.6); return; }
      const { near, p, g } = chase(st, f, t, c.id);
      if (rand(st) < p) {
        F.prestige += 5; like(st, f, t, -8);
        for (const a of armiesOf(st, t)) hurtPct(a, 0.2);
        for (const a of near) a.morale = Math.min(100, a.morale + 8);
        log(st, `${g?.name ?? '边将'}出塞追击，大破${facName(st, t)}，夺回人口牛羊`);
      } else { for (const a of near) hurtPct(a, 0.15); raided(st, t, c, 0.8); log(st, `出塞追击${facName(st, t)}不及，反折了些兵马`); }
    },
  },
  {
    id: 'tr_settle', repeat: true,
    who: (st) => (isTribe(st.player) ? null : st.player),
    when: (st, f) => {
      const L = countiesOf(st, f).filter((c) => c.kind === 'tribe' && HOME_TRIBE[c.id] && c.captured !== undefined && st.turn - c.captured <= 2 && !st.flags[`az_${c.id}`]);
      if (!st.flags.az_li) return L.length > 0;
      // 已立成例：因其故俗，不再件件来问
      for (const c of L) { const t = HOME_TRIBE[c.id]; st.flags[`az_${c.id}`] = st.turn; c.order = Math.min(100, c.order + 35); if (alive(st, t)) like(st, f, t, 10); }
      return false;
    },
    make: (st, f) => {
      const c = countiesOf(st, f).find((x) => x.kind === 'tribe' && HOME_TRIBE[x.id] && x.captured !== undefined && st.turn - x.captured <= 2 && !st.flags[`az_${x.id}`])!;
      st.flags[`az_${c.id}`] = st.turn;
      const t = HOME_TRIBE[c.id], n = Math.max(1, Math.round(c.pop));
      return {
        title: '安置部众', portrait: lordOf(st, f), data: { c: c.id, t },
        body: `${c.name}已入版图。寨里的老人捧着酒来见你，青壮却站在远处，手里还攥着刀。这些人往后怎么管，要你一句话。人心未附而无兵驻守的地方，迟早会再反。`,
        options: [
          { id: 'su', label: '因其故俗，仍用旧豪', effects: ['此地民心 +35', '同族好感 +10，不易复叛'] },
          { id: 'bing', label: '括其精壮为兵', effects: [`得番兵${n}营，兵员 +${n}`, '此地民心 −15，恐生怨望'] },
          { id: 'xi', label: '迁其部落入内地为民', effects: ['邻近郡城人口 +1，兵员 +1', '此地人口减半，民心 +15'] },
          ...(Number(st.flags.az_n ?? 0) >= 2 ? [{ id: 'li', label: '立为成例：此后新附部众，皆因其故俗', effects: ['此地民心 +35，同族好感 +10', '以后照此办理，不再来问'] }] : []),
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const c = county(st, String(ev.data?.c)), t = String(ev.data?.t), F = st.facs[f];
      if (!c || c.owner !== f) return;
      const n = Math.max(1, Math.round(c.pop));
      st.flags.az_n = Number(st.flags.az_n ?? 0) + 1;
      if (opt === 'li') st.flags.az_li = 1;
      if (opt === 'su' || opt === 'li') { c.order = Math.min(100, c.order + 35); if (alive(st, t)) like(st, f, t, 10); return; }
      if (opt === 'bing') {
        const k = TRIBE[t]?.kind;
        spawnArmy(st, f, c.id, k === 'qi' ? 0 : n * 0.7, k === 'qi' ? n : k === 'qiang' || k === 'xi' ? n * 0.3 : 0, k === 'man' || k === 'yue' ? n * 0.3 : 0, undefined, 70);
        F.manpower += n; c.order = Math.max(0, c.order - 15);
        return;
      }
      const seat = countiesOf(st, f).filter((x) => x.kind === 'seat').sort((a, b) => Math.hypot(a.lon - c.lon, a.lat - c.lat) - Math.hypot(b.lon - c.lon, b.lat - c.lat))[0];
      if (seat) seat.pop += 1;
      F.manpower += 1; c.pop = Math.max(0.5, c.pop * 0.5); c.order = Math.min(100, c.order + 15);
    },
  },
  {
    id: 'tr_beg', repeat: true,
    who: (st) => (isTribe(st.player) ? null : st.player),
    when: (st, f) => calm(st) && (st.turn - 1) % 4 === 3 && nearTribes(st, f).some((t) => rel(st, f, t).opinion > -40) && rand(st) < 0.3,
    make: (st, f) => {
      rest(st);
      const ts = nearTribes(st, f).filter((t) => rel(st, f, t).opinion > -40), t = ts[st.turn % ts.length];
      const k = TRIBE[t].kind, iron = k === 'yue' || k === 'man';
      return {
        title: '荒年乞粮', portrait: chiefOf(st, t), data: { t },
        body: `大雪压了三旬，${facName(st, t)}的牲口死了一半。${chiefOf(st, t)}遣人到塞下，说部中老小已在煮皮绳吃，求借一季的粮。边将在旁边说：不给，他们开春就会自己来拿。`,
        options: [
          { id: 'zhen', label: '开仓赈之', effects: ['粮 −80', '好感 +28，名望 +4'], disabled: poor(st, f, 0, 80) },
          { id: 'yi', label: iron ? '以粮易铁' : '以粮易马', effects: [iron ? '粮 −60，铁 +8' : '粮 −60，马 +8', '好感 +8'], disabled: poor(st, f, 0, 60) },
          { id: 'na', label: '许饥民入塞为编户', effects: ['边城人口 +1，兵员 +1', '其部兵马减两成，好感 −8'] },
          { id: 'ju', label: '闭关不纳', effects: ['好感 −20', '开春多半要来犯边'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const t = String(ev.data?.t), F = st.facs[f], k = TRIBE[t]?.kind;
      if (!alive(st, t)) return;
      if (opt === 'zhen') { F.grain -= 80; F.prestige += 4; like(st, f, t, 28); st.facs[t].grain += 80; return; }
      if (opt === 'yi') { F.grain -= 60; if (k === 'yue' || k === 'man') F.iron += 8; else F.horse += 8; like(st, f, t, 8); st.facs[t].grain += 60; return; }
      if (opt === 'na') { const c = softBorder(st, t, f)[0]; if (c) c.pop += 1; F.manpower += 1; for (const a of armiesOf(st, t)) hurtPct(a, 0.2); like(st, f, t, -8); return; }
      like(st, f, t, -20);
    },
  },
  {
    id: 'tr_feud', repeat: true,
    who: (st) => (isTribe(st.player) ? null : st.player),
    when: (st, f) => calm(st) && nearTribes(st, f).some((t) => st.turn - Number(st.flags[`reign_${t}`] ?? -9) <= 2 && !st.flags[`zl_${st.flags[`reign_${t}`]}_${t}`]),
    make: (st, f) => {
      rest(st);
      const t = nearTribes(st, f).find((x) => st.turn - Number(st.flags[`reign_${x}`] ?? -9) <= 2 && !st.flags[`zl_${st.flags[`reign_${x}`]}_${x}`])!;
      st.flags[`zl_${st.flags[`reign_${t}`]}_${t}`] = 1;
      const w = best(st, f, 'wit'), p = clamp(0.35 + ((w?.wit ?? 10) - 10) * 0.04 + power(st, f) / Math.max(1, power(st, t)) * 0.05, 0.15, 0.8);
      return {
        title: '部中争立', portrait: chiefOf(st, t), data: { t, p },
        body: `${facName(st, t)}旧主才死，${chiefOf(st, t)}即位，族中却有人不服，各拥部落，隔着河扎营对骂。两边的使者前后脚到了你这里，都说自己才是正统。`,
        options: [
          { id: 'ce', label: `遣使册立${chiefOf(st, t)}`, effects: ['钱 −50', '好感 +28，大义 +2'], disabled: poor(st, f, 50) },
          { id: 'fu', label: '暗助另一支，令其相攻', effects: [`钱 −70，${cheng(p)}把握：其部分裂，兵马折半`, '事泄则好感 −35'], disabled: poor(st, f, 70) },
          { id: 'cheng', label: '乘其内乱，兴兵问罪', effects: ['对其开战，师出有名', '其军士气 −30，我军士气 +8'] },
          { id: 'guan', label: '两不相帮，坐观其变', effects: ['名望 +2'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const t = String(ev.data?.t), F = st.facs[f];
      if (!alive(st, t)) return;
      if (opt === 'ce') { F.coin -= 50; F.legit = Math.min(100, F.legit + 2); like(st, f, t, 28); return; }
      if (opt === 'guan') { F.prestige += 2; return; }
      if (opt === 'cheng') { makeWar(st, f, t); for (const a of armiesOf(st, t)) a.morale = Math.max(5, a.morale - 30); for (const a of armiesOf(st, f)) a.morale = Math.min(100, a.morale + 8); log(st, `${F.name}乘${facName(st, t)}内乱，兴兵问罪`); return; }
      F.coin -= 70;
      if (rand(st) < Number(ev.data?.p)) { for (const a of armiesOf(st, t)) hurtPct(a, 0.5); log(st, `${facName(st, t)}两部相攻，元气大伤`); }
      else { like(st, f, t, -35); log(st, `暗助${facName(st, t)}别部之事败露`); }
    },
  },
  {
    id: 'tr_shi', repeat: true,
    who: (st) => (isTribe(st.player) ? null : st.player),
    when: (st, f) => calm(st) && nearTribes(st, f).some((t) => rel(st, f, t).mart !== undefined && st.turn - rel(st, f, t).mart! >= 3) && rand(st) < 0.12,
    make: (st, f) => {
      rest(st, 5);
      const ts = nearTribes(st, f).filter((t) => rel(st, f, t).mart !== undefined && st.turn - rel(st, f, t).mart! >= 3), t = ts[st.turn % ts.length];
      const s = best(st, f, 'pol');
      return {
        title: '市上争讼', portrait: s?.name ?? lordOf(st, f), data: { t },
        body: `关市上闹出了人命。${facName(st, t)}的人拿${KIN_GOOD[TRIBE[t].kind]}来换盐铁，汉商用小斗量粟，又在铁釜里糊泥充重。那人当场拔刀，砍倒了商人，两边各聚起几百人，隔着市门对峙。`,
        options: [
          { id: 'shang', label: '先办奸商，再论杀人', effects: ['钱 −20', '好感 +14，名望 +2'], disabled: poor(st, f, 20) },
          { id: 'hu', label: '杀人偿命，责其部赔偿', effects: ['钱 +50', '好感 −20'] },
          { id: 'su', label: s ? `令${s.name}依其旧俗，以牛羊抵命` : '依其旧俗，以牛羊抵命', effects: ['好感 +6，粮 +20', '大义 −1'] },
          { id: 'bi', label: '闭市三年，各自安静', effects: ['互市停罢，好感 −10'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const t = String(ev.data?.t), F = st.facs[f];
      if (!alive(st, t)) return;
      if (opt === 'shang') { F.coin -= 20; F.prestige += 2; like(st, f, t, 14); }
      else if (opt === 'hu') { F.coin += 50; like(st, f, t, -20); }
      else if (opt === 'su') { F.grain += 20; F.legit = Math.max(0, F.legit - 1); like(st, f, t, 6); }
      else closeMart(st, f, t);
    },
  },
  {
    id: 'tr_hostage', repeat: true,
    who: (st) => (isTribe(st.player) ? null : st.player),
    when: (st, f) => calm(st) && Object.keys(TRIBE).some((t) => alive(st, t) && st.facs[t].overlord === f && st.turn - (st.facs[t].vassalSince ?? 0) >= 2 && !st.flags[`rz_${t}`]),
    make: (st, f) => {
      rest(st);
      const t = Object.keys(TRIBE).find((x) => alive(st, x) && st.facs[x].overlord === f && st.turn - (st.facs[x].vassalSince ?? 0) >= 2 && !st.flags[`rz_${x}`])!;
      st.flags[`rz_${t}`] = st.turn;
      return {
        title: '遣子入侍', portrait: chiefOf(st, t), data: { t },
        body: `${chiefOf(st, t)}既已归附，依旧例送儿子来侍奉左右。少年十五六岁，不大会说汉话，进门先看你帐上挂的弓。随行的老臣伏在地上，等你示下。`,
        options: [
          { id: 'du', label: '留在身边，教他读书', effects: ['好感 +20，大义 +3', '名望 +3'] },
          { id: 'wei', label: '编入宿卫，使领本部骑从', effects: ['得一员番将，精骑 1 营', '好感 +8'] },
          { id: 'huan', label: '厚赐衣冠，遣他回去', effects: ['钱 −40', '名望 +8，好感 +30'], disabled: poor(st, f, 40) },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const t = String(ev.data?.t), F = st.facs[f];
      if (!alive(st, t)) return;
      if (opt === 'du') { like(st, f, t, 20); F.legit = Math.min(100, F.legit + 3); F.prestige += 3; return; }
      if (opt === 'huan') { F.coin -= 40; F.prestige += 8; like(st, f, t, 30); return; }
      const ch = genChar(st, f, { age: 17 });
      ch.name = `${TRIBE[t].name}侍子`; ch.note = `${chiefOf(st, t)}之子，入侍为质`; ch.war = 12; ch.lead = 10; ch.wit = 8; ch.pol = 6; ch.loyalty = 75; ch.traits = ['骑将'];
      const at = countiesOf(st, f).find((c) => c.id === F.capital) ?? countiesOf(st, f)[0];
      if (at) spawnArmy(st, f, at.id, 0, 1, 0, undefined, 85);
      like(st, f, t, 8);
    },
  },
  {
    id: 'tr_aux', repeat: true,
    who: (st) => (auxOf(st, st.player).some((a) => a.aux!.until <= st.turn) ? st.player : null),
    when: () => true,
    make: (st, f) => {
      const a = auxOf(st, f).find((x) => x.aux!.until <= st.turn)!, t = a.aux!.of, g = char(st, a.gen);
      return {
        title: '番兵期满', portrait: g && g.fac === t ? g.name : chiefOf(st, t), data: { a: a.id, t },
        body: `${facName(st, t)}借来的兵，约定的日子到了。他们把帐篷卷好，马也喂饱了，只等你一句话。带队的头人说：“家里的地该种了。”`,
        options: [
          { id: 'song', label: '置酒厚赏，送他们回去', effects: ['钱 −40', '好感 +14，日后好再借'], disabled: poor(st, f, 40) },
          { id: 'liu', label: '加给钱粮，再留一年半', effects: [`钱 −${TR.keep}`, '再留 6 季，好感 −3'], disabled: poor(st, f, TR.keep) },
          { id: 'fang', label: '依约放还，两不相欠', effects: ['番兵归部'] },
          { id: 'tun', label: '收了他们的马，编入本部', effects: ['番兵从此归你', '好感 −40，大义 −4'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const a = st.armies.find((x) => x.id === ev.data?.a), t = String(ev.data?.t), F = st.facs[f];
      if (!a?.aux) return;
      if (opt === 'song') { F.coin -= 40; sendHome(st, a, 14); return; }
      if (opt === 'fang') { sendHome(st, a); return; }
      if (opt === 'liu') { F.coin -= TR.keep; a.aux.until = st.turn + 6; if (alive(st, t)) like(st, f, t, -3); return; }
      if (char(st, a.gen)?.fac === t) a.gen = undefined;
      a.aux = undefined; F.legit = Math.max(0, F.legit - 4);
      if (alive(st, t)) like(st, f, t, -40);
      log(st, `${F.name}扣留${facName(st, t)}兵马，编入本部`);
    },
  },

  // ———————— 沙摩柯 ————————
  {
    id: 'sm_zhao',
    who: (st) => pick(st, (f) => by(st, f, 'wuxi') && active(st, 'shamoke', 'wuxi') && !st.facs.wuxi.overlord && !st.facs[f].overlord && !!aide(st, f, 'pol') && (active(st, 'maliang', f) || (f === st.player && st.turn > st.t0 + 3)), ['liubei', 'liuzhang', 'liubiao', 'sunce']),
    when: (st, f) => active(st, 'maliang', f) || rand(st) < 0.2,
    make: (st, f) => {
      const ml = active(st, 'maliang', f), en = ml ? char(st, 'maliang')! : aide(st, f, 'pol')!;
      const war = aide(st, f, 'war')!;
      const p = clamp((ml ? 0.75 : 0.45) + (st.facs[f].prestige - 40) / 400 + rel(st, f, 'wuxi').opinion / 300, 0.2, 0.92);
      const q = clamp(0.35 + (war.war - 12) * 0.08, 0.2, 0.9);
      return {
        title: '五溪蛮王', portrait: '沙摩柯', with: en.name, data: { en: en.id, w: war.id, p, q },
        body: `沅水上游有五条溪，溪边的寨子听沙摩柯一个人的话。此人生得赤面碧眼，使一根铁蒺藜骨朵，腰里挂两张弓，寻常郡兵不敢进山。${en.name}来见你，说：“此人可以恩信招来，不可以刀兵强压。给我金帛印绶，我愿走一趟。”`,
        options: [
          { id: 'shi', label: `遣${en.name}持印绶入五溪`, effects: [`钱 −80，${cheng(p)}把握：五溪蛮归附，奉你号令`, '不成也得其好感 +15'], disabled: poor(st, f, 80) },
          { id: 'she', label: `带${war.name}亲入溪洞，与他较射`, effects: [`${cheng(q)}把握：赢得他敬服，好感 +45，结为盟好`, '输了便罚酒三碗，好感 +10，名望 −3'] },
          { id: 'fa', label: '溯沅水而上，发兵讨之', effects: ['对五溪蛮开战，宣称其地', '全军士气 +8'] },
          { id: 'bu', label: '山里的事，由他们去', effects: ['无事'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const F = st.facs[f], t = 'wuxi';
      if (!alive(st, t) || opt === 'bu') return;
      if (opt === 'fa') { makeWar(st, f, t); claim(st, f, ['wuxi', 'linjun']); for (const a of armiesOf(st, f)) a.morale = Math.min(100, a.morale + 8); log(st, `${F.name}溯沅水而上，征讨五溪蛮`); return; }
      if (opt === 'she') {
        const w = char(st, String(ev.data?.w))?.name ?? '部将';
        if (rand(st) < Number(ev.data?.q)) { like(st, f, t, 45); const r = rel(st, f, t); r.ally = !F.overlord; r.opinion = Math.max(50, r.opinion); log(st, `${w}与沙摩柯较射，三箭皆中，五溪蛮与${F.name}结好`); }
        else { like(st, f, t, 10); F.prestige = Math.max(0, F.prestige - 3); log(st, `${w}与沙摩柯较射不胜，罚酒三碗而还`); }
        return;
      }
      F.coin -= 80;
      const en = char(st, String(ev.data?.en))?.name ?? '使者';
      if (rand(st) < Number(ev.data?.p)) {
        submit(st, f, t); like(st, f, t, 20);
        log(st, `${en}入五溪招纳诸蛮，沙摩柯受${F.name}印绶`);
        if (f !== st.player) tellWorld(st, '五溪蛮归附', `${en}奉命入五溪，散金帛，授印绶，沙摩柯率诸溪小帅归附${F.name}。`, '沙摩柯', [], f === st.player);
      } else { like(st, f, t, 15); log(st, `${en}入五溪，沙摩柯收了金帛，只说再看看`); }
    },
    ai: (st, f) => (st.facs[f].coin >= 100 ? 'shi' : 'bu'),
  },
  {
    id: 'sm_zhu',
    who: (st) => pick(st, (f) => active(st, 'shamoke', 'wuxi') && !isTribe(f) && !atWar(st, f, 'wuxi') && (st.facs.wuxi.overlord === f || rel(st, f, 'wuxi').ally || (rel(st, f, 'wuxi').opinion >= 45 && !st.facs.wuxi.overlord)) && !!zhuFoe(st, f) && countiesOf(st, f).length > 0, ['liubei', 'liuzhang', 'liubiao']),
    when: () => true,
    make: (st, f) => {
      const e = zhuFoe(st, f)!, n = Math.max(2, lendable(st, 'wuxi'));
      return {
        title: '蛮王请战', portrait: '沙摩柯', data: { e, n },
        body: `你与${facName(st, e)}开战的消息传进了五溪。沙摩柯带着几千蛮兵下山，铁蒺藜骨朵往地上一顿，砸出一个坑来：“听说你要打仗，怎么不叫我？”蛮兵赤着脚，腰里挂着弯弓，沿江站了三里地。`,
        options: [
          { id: 'feng', label: '拜为先锋，随大军同行', effects: [`沙摩柯亲领番兵${n}营来助，留 10 季`, '钱 −50'], disabled: poor(st, f, 50) },
          { id: 'rao', label: '请他自走一路，扰敌侧后', effects: [`五溪蛮对${facName(st, e)}开战`, '其军士气 +20'] },
          { id: 'liang', label: '请他守住后路，接济粮草', effects: ['粮 +90', '好感 +5'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const e = String(ev.data?.e), t = 'wuxi', F = st.facs[f];
      if (!alive(st, t)) return;
      if (opt === 'liang') { F.grain += 90; like(st, f, t, 5); return; }
      if (opt === 'rao') { if (alive(st, e)) makeWar(st, t, e); if (st.facs[t].overlord === undefined) rel(st, f, t).opinion += 5; for (const a of armiesOf(st, t)) a.morale = Math.min(100, a.morale + 20); log(st, `沙摩柯率五溪蛮兵袭扰${facName(st, e)}`); return; }
      F.coin -= 50;
      const a = lendTroops(st, f, t, Number(ev.data?.n), 10, 90);
      if (!a) return;
      for (const x of st.armies) if (x.gen === 'shamoke') x.gen = undefined;
      vacate(st, 'shamoke'); a.gen = 'shamoke';
      log(st, `沙摩柯率五溪蛮兵助${F.name}，请为先锋`);
      if (f !== st.player) tellWorld(st, '沙摩柯助战', `${F.name}与${facName(st, e)}交兵，五溪蛮王沙摩柯亲率部众出山助战。`, '沙摩柯', [], e === st.player);
    },
    ai: (st, f) => (st.facs[f].coin >= 80 ? 'feng' : 'rao'),
  },
  {
    id: 'sm_duan',
    who: (st) => { const f = String(st.flags.yl_burn ?? ''); return alive(st, f) && st.turn - Number(st.flags.yl_at ?? -9) <= 1 && active(st, 'shamoke') && withWuxi(st, f) ? f : null; },
    when: () => true,
    make: (st, f) => {
      const L = lordOf(st, f), p = 0.45;
      return {
        title: '火光里的蛮王', portrait: '沙摩柯', data: { p },
        body: `连营烧成了一条火龙，人马自相践踏。沙摩柯的头发也燎了半边，提着骨朵从烟里撞出来，拦在路口：“${L}先走！我的人认得山路，追兵过来，我替你挡一阵。”`,
        options: [
          { id: 'duan', label: '令他断后，大军速退', effects: ['主力收拢残兵，得回两营，士气 +25', '沙摩柯多半战死，五溪蛮好感 −15'] },
          { id: 'tong', label: '拉住他，一同走山路', effects: ['主力再折一成', '沙摩柯生还，五溪蛮好感 +30'] },
          { id: 'hui', label: '合兵一处，回身再战', effects: [`${cheng(p)}把握：杀退追兵，名望 +15，全军士气 +20`, '败则主力折半，沙摩柯死于乱军'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      st.flags.yl_burn = '';
      const big = largest(st, f), F = st.facs[f], s = char(st, 'shamoke');
      if (!s || s.status !== 'active') return;
      const foe = String(st.flags.yl_by ?? '');
      const die = () => {
        kill(st, s, '断后战死', false, alive(st, foe) ? foe : undefined); st.flags.sm_dead = st.turn; st.flags.sm_for = f;
        if (f !== st.player) tellWorld(st, '沙摩柯战死', `火起之夜，五溪蛮王沙摩柯为${F.name}断后，力战而死。`, '沙摩柯', [], false);
      };
      if (opt === 'duan') { if (big) { big.inf += 2; big.morale = Math.min(100, big.morale + 25); } if (alive(st, 'wuxi')) like(st, f, 'wuxi', -15); if (rand(st) < 0.75) die(); else log(st, '沙摩柯断后，血战得脱'); return; }
      if (opt === 'tong') { hurtPct(big, 0.1); if (alive(st, 'wuxi')) like(st, f, 'wuxi', 30); log(st, `沙摩柯引${F.name}从山路得脱`); return; }
      if (rand(st) < Number(ev.data?.p)) { F.prestige += 15; for (const a of armiesOf(st, f)) a.morale = Math.min(100, a.morale + 20); hurtPct(alive(st, foe) ? largest(st, foe) : undefined, 0.25); log(st, `${F.name}与沙摩柯合兵回战，杀退追兵`); }
      else { hurtPct(big, 0.5); die(); }
    },
    ai: () => 'duan',
  },
  {
    id: 'sm_gu',
    who: (st) => (st.flags.sm_for === st.player && !isTribe(st.player) ? st.player : null),
    when: (st) => alive(st, 'wuxi') && st.turn - Number(st.flags.sm_dead ?? st.turn) >= 3,
    make: (st, f) => ({
      title: '五溪来人', portrait: chiefOf(st, 'wuxi'),
      body: `五溪来了个老人，背着沙摩柯那张断了弦的弓，走了二十天。他不哭也不闹，只问：“我们大王替${lordOf(st, f)}死了，山里的人想知道，这事还有没有人记得？”`,
      options: [
        { id: 'ji', label: '亲自设祭，厚恤其家', effects: ['钱 −60，粮 −40', '五溪蛮好感 +40，名望 +6'], disabled: poor(st, f, 60, 40) },
        { id: 'feng', label: '追赠印绶，令其子统领诸溪', effects: ['五溪蛮归附，好感 +20', '大义 +3'] },
        { id: 'bing', label: '许为报仇，请五溪再出兵', effects: ['番兵 2 营来助，留 8 季', '好感 +5'] },
        { id: 'mei', label: '兵败之余，无暇顾及', effects: ['五溪蛮好感 −30，大义 −2'] },
      ],
    }),
    apply: (st, f, opt) => {
      const F = st.facs[f], t = 'wuxi';
      if (!alive(st, t)) return;
      if (opt === 'ji') { F.coin -= 60; F.grain -= 40; F.prestige += 6; like(st, f, t, 40); }
      else if (opt === 'feng') { submit(st, f, t); like(st, f, t, 20); F.legit = Math.min(100, F.legit + 3); }
      else if (opt === 'bing') { lendTroops(st, f, t, 2, 8, 90); like(st, f, t, 5); }
      else { like(st, f, t, -30); F.legit = Math.max(0, F.legit - 2); }
    },
  },

  // ———————— 山越 ————————
  {
    id: 'sy_yin',
    who: (st) => pick(st, (f) => by(st, f, 'shanyue') && !!yinFoe(st, f) && !!aide(st, f, 'wit') && st.facs.shanyue.overlord !== f, ['sunce']),
    when: (st, f) => yearOf(st.turn) >= 196 && rand(st) < (f === st.player ? 0.25 : 0.12),
    make: (st, f) => {
      const e = yinFoe(st, f)!, w = aide(st, f, 'wit')!, p = clamp(0.4 + (w.wit - 11) * 0.06, 0.25, 0.9);
      return {
        title: '山中的印绶', portrait: chiefOf(st, 'shanyue'), with: w.name, data: { e, w: w.id, p },
        body: `${facName(st, e)}遣人入山，把印绶挂在了${chiefOf(st, 'shanyue')}的脖子上，叫他扇动诸寨，在你背后起事。山里已经在磨刀了。${w.name}说：“贼众虽多，不过乌合。夜里多布旗鼓号角，从几处山谷同时鼓噪，他们自己就会乱。”`,
        options: [
          { id: 'ye', label: `令${w.name}夜布旗鼓，潜入山谷`, effects: [`${cheng(p)}把握：山越溃散，得精壮三营，兵员 +4`, '不成便打成硬仗，山越起兵来攻'] },
          { id: 'an', label: '抢先一步，也送他印绶', effects: ['钱 −90', '山越好感 +35，不受外人扇动'], disabled: poor(st, f, 90) },
          { id: 'shou', label: '分兵守住山口，严加戒备', effects: ['与山越开战，其势不能出山', '全军士气 +5，边县民心 −5'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const t = 'shanyue', F = st.facs[f];
      if (!alive(st, t)) return;
      if (opt === 'an') { F.coin -= 90; like(st, f, t, 35); return; }
      if (opt === 'shou') { makeWar(st, t, f); for (const a of armiesOf(st, f)) a.morale = Math.min(100, a.morale + 5); for (const c of softBorder(st, t, f)) c.order = Math.max(0, c.order - 5); log(st, `山越起兵，${F.name}分守山口`); return; }
      const w = char(st, String(ev.data?.w))?.name ?? '军师';
      if (rand(st) < Number(ev.data?.p)) {
        for (const a of armiesOf(st, t)) hurtPct(a, 0.5);
        F.manpower += 4;
        const at = softBorder(st, t, f)[0]?.id ?? F.capital;
        spawnArmy(st, f, at, 3, 0, 0, undefined, 75);
        rel(st, f, t).truce = 6;
        log(st, `${w}夜布旗鼓，山越溃散，强者为兵，羸者补户`);
        if (f !== st.player) tellWorld(st, '夜破山越', `山越受人印绶，将为内应。${w}益施牙幢，分布鼓角，夜入山谷，一鼓而破，得精卒数千人。`, w);
      } else { makeWar(st, t, f); for (const a of armiesOf(st, t)) { a.inf += 0.5; a.morale = Math.min(100, a.morale + 10); } log(st, `夜袭山越不成，诸寨并起`); }
    },
  },
  {
    id: 'sy_kun',
    who: (st) => pick(st, (f) => alive(st, 'shanyue') && !isTribe(f) && !st.facs[f].court && borders(st, f, 'shanyue') && st.facs.shanyue.overlord !== f && (aide(st, f, 'wit')?.wit ?? 0) >= 14, ['sunce']),
    when: (st, f) => (st.turn - 1) % 4 === 1 && st.turn > st.t0 + 6 && rand(st) < (f === st.player ? 0.3 : 0.08),
    make: (st, f) => {
      const w = aide(st, f, 'wit')!;
      return {
        title: '丹阳山民', portrait: w.name, data: { w: w.id },
        body: `丹阳地势险阻，山民自铸甲兵，登山赴险如鱼走渊，历来讨伐都空手而回。${w.name}却献上一条不动刀的计策：各县严守边界，不与交锋；等他们的谷子将熟，便纵兵割尽，一粒不留。山里没了吃的，自然要出来。`,
        options: [
          { id: 'wei', label: '依计而行，困而不战', effects: ['粮 −70', '山越兵马减四成，得丹阳兵四营，兵员 +5'], disabled: poor(st, f, 0, 70) },
          { id: 'hua', label: '通盐铁，教耕种，徐徐化之', effects: ['钱 −80，与山越互市', '好感 +30'], disabled: poor(st, f, 80) },
          { id: 'tao', label: '等不得，发大兵入山', effects: ['与山越开战，宣称其地', '全军士气 +10'] },
          { id: 'ba', label: '此计太狠，不用', effects: ['大义 +2'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const t = 'shanyue', F = st.facs[f];
      if (opt === 'ba') { F.legit = Math.min(100, F.legit + 2); return; }
      if (!alive(st, t)) return;
      if (opt === 'hua') { F.coin -= 80; const r = rel(st, f, t); if (r.war) endWar(st, f, t, 6); r.opinion = Math.max(0, r.opinion + 30); r.mart = st.turn; log(st, `${F.name}与山越通盐铁，开市于山口`); return; }
      if (opt === 'tao') { makeWar(st, f, t); claim(st, f, TRIBE[t].sites); for (const a of armiesOf(st, f)) a.morale = Math.min(100, a.morale + 10); log(st, `${F.name}发兵入山，穷讨山越`); return; }
      F.grain -= 70; F.manpower += 5;
      for (const a of armiesOf(st, t)) hurtPct(a, 0.4);
      const at = softBorder(st, t, f)[0]?.id ?? F.capital;
      spawnArmy(st, f, at, 4, 0, 0, undefined, 80);
      const w = char(st, String(ev.data?.w))?.name ?? '军师';
      log(st, `${w}困山越于丹阳，山民饥穷，相携出降`);
      if (f !== st.player) tellWorld(st, '困山越于丹阳', `${w}令诸县各保疆界，候其谷熟，纵兵芟刈。山民饥穷，相携而出，${F.name}得甲士数千。`, w);
    },
  },

  // ———————— 高句丽、夫余 ————————
  {
    id: 'gl_baqi',
    who: (st) => pick(st, (f) => by(st, f, 'gaogouli') && active(st, 'baqi', 'gaogouli') && active(st, 'yanyou', 'gaogouli') && st.facs.gaogouli.ruler === 'yanyou', ['gongsundu']),
    when: (st, f) => yearOf(st.turn) >= 197 && rand(st) < (f === st.player ? 0.4 : 0.15),
    make: (st, f) => ({
      title: '拔奇来奔', portrait: '拔奇', with: '延优',
      body: `高句丽王死了，王后夜里出宫，先敲了长弟拔奇的门，拔奇斥她无礼；她转身去了延优家。天明时，延优已是国王。拔奇怨为兄而不得立，带着涓奴加各部三万余口来投，跪在${lordOf(st, f)}面前，求一支兵马打回去。`,
      options: [
        { id: 'fa', label: '受其降，助他伐国', effects: ['与高句丽开战，拔奇领三营为向导', '宣称高句丽诸地'] },
        { id: 'an', label: '安置在沸流水上，牵制其王', effects: ['拔奇来归，高句丽兵马减三成', '高句丽好感 −20，兵员 +2'] },
        { id: 'huan', label: '执送拔奇，与延优结好', effects: ['高句丽好感 +45，并开互市', '大义 −5'] },
        { id: 'bu', label: '别家兄弟的事，两不相帮', effects: ['名望 +2'] },
      ],
    }),
    apply: (st, f, opt) => {
      const t = 'gaogouli', F = st.facs[f];
      if (!alive(st, t)) return;
      if (opt === 'bu') { F.prestige += 2; return; }
      if (opt === 'huan') { const b = char(st, 'baqi'); if (b && b.status === 'active' && st.facs[t].ruler !== b.id) kill(st, b, '被执送还国，自刎于梁水之上', true); like(st, f, t, 45); rel(st, f, t).mart = st.turn; F.legit = Math.max(0, F.legit - 5); log(st, `${F.name}执送拔奇，与高句丽结好`); return; }
      const at = softBorder(st, t, f)[0]?.id ?? F.capital;
      moveChar(st, 'baqi', f);
      for (const a of armiesOf(st, t)) hurtPct(a, 0.3);
      if (opt === 'an') { F.manpower += 2; like(st, f, t, -20); log(st, `拔奇率涓奴部归附${F.name}，居沸流水上`); return; }
      makeWar(st, f, t); claim(st, f, TRIBE[t].sites);
      spawnArmy(st, f, at, 2, 1, 0, 'baqi', 80);
      log(st, `${F.name}助拔奇伐高句丽`);
      if (f !== st.player) tellWorld(st, '兄弟争国', `高句丽王死，延优得立。其兄拔奇怨而奔${F.name}，借兵伐其国。`, '拔奇');
    },
    ai: (st, f) => (enemiesOf(st, f).length ? 'an' : 'fa'),
  },
  {
    id: 'gl_wandu',
    who: (st) => pick(st, (f) => alive(st, 'gaogouli') && !isTribe(f) && borders(st, f, 'gaogouli') && st.facs.gaogouli.overlord !== f && active(st, 'weigong', 'gaogouli'), ['cao', 'gongsundu', 'yuan']),
    when: (st, f) => yearOf(st.turn) >= 232 && batt(st, f) >= 8 && !!aide(st, f, 'lead') && rand(st) < 0.2,
    make: (st, f) => {
      const g = aide(st, f, 'lead')!, p = clamp(0.4 + (g.lead - 12) * 0.05 + (power(st, f) / Math.max(1, power(st, 'gaogouli')) - 2) * 0.04, 0.2, 0.85);
      return {
        title: '束马悬车', portrait: '位宫', with: g.name, data: { g: g.id, p },
        body: `高句丽王位宫，生下来就睁着眼看人，长大了果然凶悍，屡次寇掠西安平。${g.name}请命征讨：“他仗着丸都山险，以为我们上不去。束马悬车，未必不能登。”`,
        options: [
          { id: 'deng', label: `令${g.name}束马悬车，直登丸都`, effects: [`${cheng(p)}把握：大破其军，得钱 150、马 10，名望 +15`, '并迫其称臣；不成则折兵两成，两家开战'] },
          { id: 'fuyu', label: '约夫余南北夹击', effects: ['夫余对高句丽开战，你也开战', '宣称其地'], disabled: alive(st, 'fuyu') && !atWar(st, f, 'fuyu') ? undefined : '夫余不能相助' },
          { id: 'ze', label: '遣使诘责，索其质子', effects: ['高句丽好感 −10，名望 +4', '其王暂且收敛，两年不犯边'] },
          { id: 'fang', label: '增筑玄菟城垒，来则御之', effects: ['钱 −60，边城城防加一级'], disabled: poor(st, f, 60) },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const t = 'gaogouli', F = st.facs[f];
      if (!alive(st, t)) return;
      if (opt === 'ze') { like(st, f, t, -10); F.prestige += 4; rel(st, f, t).truce = Math.max(rel(st, f, t).truce, 8); return; }
      if (opt === 'fang') { F.coin -= 60; const c = softBorder(st, t, f)[0]; if (c) c.blds.walls = Math.min(3, (c.blds.walls ?? 0) + 1); return; }
      if (opt === 'fuyu') { makeWar(st, f, t); makeWar(st, 'fuyu', t); claim(st, f, TRIBE[t].sites); log(st, `${F.name}约夫余夹击高句丽`); return; }
      const g = char(st, String(ev.data?.g))?.name ?? '大将', big = largest(st, f);
      if (rand(st) < Number(ev.data?.p)) {
        for (const a of armiesOf(st, t)) hurtPct(a, 0.6);
        F.coin += 150; F.horse += 10; F.prestige += 15; if (rel(st, f, t).war) endWar(st, f, t, 8);
        submit(st, f, t); log(st, `${g}束马悬车，登丸都山，刻石纪功而还`);
        if (f !== st.player) tellWorld(st, '丸都之役', `${g}束马悬车，登丸都山，屠其所都，位宫单将妻子逃窜，后奉表称臣。`, g);
      } else { hurtPct(big, 0.2); makeWar(st, f, t); log(st, `${g}攻丸都不克，折兵而还`); }
    },
  },
  {
    id: 'fy_hun',
    who: (st) => pick(st, (f) => by(st, f, 'fuyu') && !rel(st, f, 'fuyu').kin && !st.facs.fuyu.overlord, ['gongsundu']),
    when: (st, f) => st.turn > st.t0 + 4 && rel(st, f, 'fuyu').opinion >= 5 && rand(st) < (f === st.player ? 0.2 : 0.1),
    make: (st, f) => ({
      title: '夫余请婚', portrait: chiefOf(st, 'fuyu'), with: '宗女',
      body: `夫余夹在高句丽与鲜卑之间，两头都不好惹。${chiefOf(st, 'fuyu')}遣使带来赤玉和貂裘，说愿与${lordOf(st, f)}结为婚姻，从此一家有难，两家同当。使者的马队里有一匹青骢，拴在门口，满营的骑兵都来看。`,
      options: [
        { id: 'jia', label: '以宗室女妻之', effects: ['两家联姻，好感 +30', '钱 −40，马 +8'], disabled: poor(st, f, 40) },
        { id: 'yin', label: '赐印绶玉匣，许其世守北边', effects: ['钱 −60，并开互市', '大义 +3，好感 +18'], disabled: poor(st, f, 60) },
        { id: 'meng', label: '婚姻可以不谈，先结盟好', effects: ['两家结盟，好感 +10'], disabled: st.facs[f].overlord ? '依附于人，不能自行结盟' : undefined },
        { id: 'xie', label: '婉言谢绝，留下马匹', effects: ['马 +4，好感 −15'] },
      ],
    }),
    apply: (st, f, opt) => {
      const t = 'fuyu', F = st.facs[f], r = rel(st, f, t);
      if (!alive(st, t)) return;
      if (opt === 'jia') { F.coin -= 40; F.horse += 8; r.kin = true; like(st, f, t, 30); log(st, `${F.name}以宗女妻夫余王`); if (f !== st.player) tellWorld(st, '夫余和亲', `夫余介于高句丽、鲜卑之间，${F.name}以宗女妻其王，以为北援。`, chiefOf(st, t)); }
      else if (opt === 'yin') { F.coin -= 60; F.legit = Math.min(100, F.legit + 3); like(st, f, t, 18); r.mart = st.turn; }
      else if (opt === 'meng') { r.ally = true; like(st, f, t, 10); r.opinion = Math.max(45, r.opinion); log(st, `${F.name}与夫余结盟`); }
      else { F.horse += 4; like(st, f, t, -15); }
    },
  },

  // ———————— 氐、羌 ————————
  {
    id: 'dz_xi',
    who: (st) => pick(st, (f) => by(st, f, 'di') && st.facs.di.overlord !== f, ['cao', 'mateng', 'zhanglu']),
    when: (st, f) => st.turn > st.t0 + 5 && (f === st.player ? rand(st) < 0.18 : f === 'cao' && rand(st) < 0.15),
    make: (st, f) => ({
      title: '氐王叩关', portrait: chiefOf(st, 'di'),
      body: `武都的氐人住在百顷高的仇池山上，种麻织布，会说汉话，回了寨子又说自己的话。${chiefOf(st, 'di')}带着几个小帅来叩关，说山下几家诸侯轮番来征粮征马，他们不想再替人挡箭，想听听你怎么打算。`,
      options: [
        { id: 'xi', label: '徙其部落于扶风、天水界内', effects: ['邻近郡城人口 +2，兵员 +3', '氐人兵马减四成，好感 −15'] },
        { id: 'jie', label: '厚结其王，令守散关之外', effects: ['钱 −70', '好感 +35，并开互市'], disabled: poor(st, f, 70) },
        { id: 'bing', label: '选其精壮，编为青氐军', effects: ['番兵 3 营来助，留 10 季', '钱 −60'], disabled: poor(st, f, 60) },
        { id: 'ren', label: '去留由他，秋毫不犯', effects: ['好感 +10，大义 +2'] },
      ],
    }),
    apply: (st, f, opt) => {
      const t = 'di', F = st.facs[f];
      if (!alive(st, t)) return;
      if (opt === 'ren') { like(st, f, t, 10); F.legit = Math.min(100, F.legit + 2); return; }
      if (opt === 'jie') { F.coin -= 70; like(st, f, t, 35); const r = rel(st, f, t); r.opinion = Math.max(0, r.opinion); r.mart = st.turn; return; }
      if (opt === 'bing') { F.coin -= 60; lendTroops(st, f, t, 3, 10, 85); log(st, `氐人精壮三营入${F.name}军中，号青氐军`); return; }
      const seat = softBorder(st, t, f).find((c) => c.kind === 'seat') ?? countiesOf(st, f).find((c) => c.kind === 'seat');
      if (seat) seat.pop += 2;
      F.manpower += 3; for (const a of armiesOf(st, t)) hurtPct(a, 0.4); like(st, f, t, -15);
      log(st, `${F.name}徙武都氐数万落入内地`);
      if (f !== st.player) tellWorld(st, '徙武都氐', `${F.name}恐氐人为敌所用，徙其五万余落出居扶风、天水界。`, chiefOf(st, t));
    },
  },
  {
    id: 'qz_meng',
    who: (st) => pick(st, (f) => by(st, f, 'qiang') && st.facs.qiang.overlord !== f && !!aide(st, f, 'wit'), []),
    when: (st) => st.turn > st.t0 + 4 && rand(st) < 0.15,
    make: (st, f) => {
      const w = aide(st, f, 'wit')!, p = clamp(0.4 + (w.wit - 11) * 0.06, 0.2, 0.88);
      return {
        title: '赐支河曲之会', portrait: chiefOf(st, 'qiang'), with: w.name, data: { w: w.id, p },
        body: `羌人各种平日里互相仇杀，今年却忽然解仇交质，在赐支河曲杀牛会盟。老边吏一听就变了脸色：羌人一和好，就是要打仗了。${chiefOf(st, 'qiang')}的帐篷立在最高处，几十种的酋豪都到了，也给你送来了一张请柬。`,
        options: [
          { id: 'fu', label: '亲赴会盟，椎牛歃血', effects: ['好感 +38，名望 +5', '钱 −30'], disabled: poor(st, f, 30) },
          { id: 'jian', label: `令${w.name}离间其种`, effects: [`${cheng(p)}把握：诸种复相攻，羌人兵马减三成半`, '事泄则好感 −30'] },
          { id: 'li', label: '罢黜贪虐边吏，以谢诸羌', effects: ['钱 −40，大义 +4', '好感 +22'], disabled: poor(st, f, 40) },
          { id: 'xian', label: '先发制人，袭其会所', effects: ['与西羌开战，其军士气 −25', '大义 −3'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const t = 'qiang', F = st.facs[f];
      if (!alive(st, t)) return;
      if (opt === 'fu') { F.coin -= 30; F.prestige += 5; like(st, f, t, 38); log(st, `${lordOf(st, f)}赴赐支河曲，与诸羌椎牛歃血`); return; }
      if (opt === 'li') { F.coin -= 40; F.legit = Math.min(100, F.legit + 4); like(st, f, t, 22); return; }
      if (opt === 'xian') { makeWar(st, f, t); F.legit = Math.max(0, F.legit - 3); for (const a of armiesOf(st, t)) a.morale = Math.max(5, a.morale - 25); log(st, `${F.name}袭诸羌会所`); return; }
      if (rand(st) < Number(ev.data?.p)) { for (const a of armiesOf(st, t)) hurtPct(a, 0.35); log(st, '诸羌中计，复相仇杀'); }
      else { like(st, f, t, -30); log(st, '离间诸羌之谋泄露'); }
    },
  },

  // ———————— 西域 ————————
  {
    id: 'xy_shang',
    who: (st) => pick(st, (f) => !isTribe(f) && XI.some((t) => by(st, f, t)), []),
    when: (st) => st.turn > st.t0 + 4 && rand(st) < 0.18,
    make: (st, f) => ({
      title: '西域商胡', portrait: best(st, f, 'pol')?.name ?? lordOf(st, f),
      body: '一队西域商胡牵着骆驼进了关，带着香罽、葡萄酒和夜里会发光的珠子，想往东边去。边郡的大姓历来把他们拦在城外，压价强买，商胡一路哭着回去。如今他们又来了，在城门口等着看你的脸色。',
      options: [
        { id: 'gong', label: '发给过所，平价收买，派兵护送', effects: ['钱 −40', '与接壤的西域诸国开市，好感 +15', '名望 +4'], disabled: poor(st, f, 40) },
        { id: 'shui', label: '设关征税，三十取一', effects: ['钱 +60', '名望 +1'] },
        { id: 'xing', label: '一切照旧，由大姓去做', effects: ['钱 +120', '西域诸国好感 −18，大义 −2'] },
        { id: 'ma', label: '只要他们的马', effects: ['钱 −60，马 +12', '好感 +4'], disabled: poor(st, f, 60) },
      ],
    }),
    apply: (st, f, opt) => {
      const F = st.facs[f], ts = XI.filter((t) => alive(st, t) && !atWar(st, f, t));
      if (opt === 'shui') { F.coin += 60; F.prestige += 1; return; }
      if (opt === 'xing') { F.coin += 120; F.legit = Math.max(0, F.legit - 2); for (const t of ts) like(st, f, t, -18); return; }
      if (opt === 'ma') { F.coin -= 60; F.horse += 12; for (const t of ts) like(st, f, t, 4); return; }
      F.coin -= 40; F.prestige += 4;
      for (const t of ts) { like(st, f, t, 15); if (borders(st, f, t)) { const r = rel(st, f, t); r.opinion = Math.max(0, r.opinion); r.mart ??= st.turn; } }
      log(st, `${F.name}通西域商路，胡汉翕然称其德惠`);
    },
  },
  {
    id: 'xy_zhang',
    who: (st) => pick(st, (f) => !isTribe(f) && !st.facs[f].overlord && !st.facs[f].court && countiesOf(st, f).some((c) => c.id === 'dunhuang') && XI.filter((t) => alive(st, t) && !st.facs[t].overlord && !atWar(st, f, t)).length >= 2, ['cao', 'mateng', 'hansui']),
    when: (st, f) => st.facs[f].prestige >= 60 && st.turn > st.t0 + 8 && rand(st) < 0.2,
    make: (st, f) => {
      const g = st.chars.filter((c) => c.status === 'active' && c.fac === f && c.id !== st.facs[f].ruler).sort((a, b) => b.lead + b.pol - a.lead - a.pol)[0];
      return {
        title: '复置西域长史', portrait: g?.name ?? lordOf(st, f), data: { g: g?.id ?? '' },
        body: `敦煌以西，汉家的烽燧还立着，只是久已无人点火。自班勇之后，西域长史时置时废，鄯善、车师、焉耆各自为王。如今你的旗帜已到了玉门。${g ? `${g.name}请行：“昔日班定远三十六人定西域，何况今日？”` : '左右都说，班超的旧业，正等人去做。'}`,
        options: [
          { id: 'tun', label: '置长史，屯田海头', effects: ['钱 −150，兵员 −2', '好感非负的西域诸国尽皆归附'], disabled: poor(st, f, 150) },
          { id: 'tong', label: '只通使节，不驻一兵', effects: ['钱 −60', '西域诸国好感 +25，接壤者开市'], disabled: poor(st, f, 60) },
          { id: 'fa', label: '先取焉耆，以威诸国', effects: ['与焉耆开战，宣称其地', '其余诸国好感 +8'], disabled: alive(st, 'yanqi') ? undefined : '焉耆已亡' },
          { id: 'hou', label: '中原未定，且待来日', effects: ['粮 +40'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const F = st.facs[f], ts = XI.filter((t) => alive(st, t) && !atWar(st, f, t));
      const g = char(st, String(ev.data?.g))?.name ?? '长史';
      if (opt === 'hou') { F.grain += 40; return; }
      if (opt === 'tong') { F.coin -= 60; for (const t of ts) { like(st, f, t, 25); if (!whyMart(st, f, t)) rel(st, f, t).mart ??= st.turn; } return; }
      if (opt === 'fa') { makeWar(st, f, 'yanqi'); claim(st, f, ['yanqi']); for (const t of ts) if (t !== 'yanqi') like(st, f, t, 8); return; }
      F.coin -= 150; F.manpower = Math.max(0, F.manpower - 2); F.prestige += 10;
      for (const t of ts) if (!st.facs[t].overlord && rel(st, f, t).opinion >= 0) submit(st, f, t);
      log(st, `${F.name}以${g}为西域长史，屯田海头`);
      if (f !== st.player) tellWorld(st, '复置西域长史', `${F.name}遣${g}出玉门，复置西域长史，鄯善、车师诸国遣使奉献。`, g);
    },
    ai: (st, f) => (st.facs[f].coin >= 250 ? 'tun' : 'hou'),
  },
];
const XI = ['shanshan', 'cheshi', 'yanqi'];
/** 五溪蛮在不在这一家营里：借来的兵、归附、结盟 */
function withWuxi(st: GameState, f: FacId) { return auxOf(st, f, 'wuxi').length > 0 || (alive(st, 'wuxi') && (st.facs.wuxi.overlord === f || allied(st, f, 'wuxi'))) || facOf(st, 'shamoke') === f; }
/** 沙摩柯肯帮着打的仇家：与本家交战、地界离荆南不远的非部族势力 */
function zhuFoe(st: GameState, f: FacId): FacId | null {
  const near = new Set(['荆州', '扬州', '交州', '益州']);
  return enemiesOf(st, f).filter((e) => !isTribe(e) && borders(st, f, e) && countiesOf(st, e).some((c) => near.has(c.zhou))).sort((a, b) => power(st, b) - power(st, a))[0] ?? null;
}
/** 会往山越脖子上挂印绶的人：与本家交战，或交恶的强邻 */
function yinFoe(st: GameState, f: FacId): FacId | null {
  return Object.keys(st.facs).filter((e) => e !== f && alive(st, e) && !isTribe(e) && !st.facs[e].minor && !allied(st, f, e) && (atWar(st, f, e) || rel(st, f, e).opinion < -10) && power(st, e) > power(st, f) * 0.6).sort((a, b) => power(st, b) - power(st, a))[0] ?? null;
}
