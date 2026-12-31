// 部族的故事：犯边、互市、荒年、争立、质子这些常有的事，以及沙摩柯、山越、拔奇、夫余、氐王、羌豪、西域几条长线。
// 正史为骨，演义为趣；条件到了谁都可能碰上，不认死哪一家。
import { HOME_TRIBE, TRIBE } from '../../data/tribes';
import { armiesOf, armyById } from '../core/armies';
import type { Character, FacId, GameState } from '../core/types';
import { cheng } from '../core/units';
import { allied, atWar, char, countiesOf, county, enemiesOf, facName, log, rand, rel, size, yearOf } from '../core/util';
import { active, alive, claim, endWar, type EventDef, facOf, hurtPct, largest, makeWar, moveChar, tellWorld } from '../world/evkit';
import { auxOf, borders, isTribe, power, TR } from '../world/facts';
import { neighbors } from '../world/map';
import { vacate } from '../world/staff';
import { genChar, kill } from '../people/life';
import { spawnArmy } from '../realm/factions';
import { makeVassal } from '../realm/liege';
import { closeMart, lendable, lendTroops, raided, sendHome, softBorder, whyMart } from '../realm/tribe';

export const chiefOf = (st: GameState, t: FacId) => char(st, st.facs[t]?.ruler)?.name ?? TRIBE[t].chief;
export const lordOf = (st: GameState, f: FacId) => char(st, st.facs[f]?.ruler)?.name ?? st.facs[f].name;
const batt = (st: GameState, f: FacId) => armiesOf(st, f).reduce((s, a) => s + size(a), 0);
export const best = (st: GameState, f: FacId, k: 'lead' | 'war' | 'wit' | 'pol') => st.chars.filter((c) => c.status === 'active' && c.fac === f).sort((a, b) => b[k] - a[k])[0] as Character | undefined;
/** 主公身边的人（不算主公自己） */
export const aide = (st: GameState, f: FacId, k: 'lead' | 'war' | 'wit' | 'pol') => st.chars.filter((c) => c.status === 'active' && c.fac === f && c.id !== st.facs[f]?.ruler).sort((a, b) => b[k] - a[k])[0] as Character | undefined;
export const clamp = (p: number, lo = 0.1, hi = 0.9) => Math.max(lo, Math.min(hi, p));
/** 正经诸侯，与这一族地界相接、没有打仗 */
const by = (st: GameState, f: FacId, t: FacId) => alive(st, f) && alive(st, t) && !isTribe(f) && !st.facs[f].court && !st.facs[f].rebel && borders(st, f, t) && !atWar(st, f, t);
const nearTribes = (st: GameState, f: FacId) => Object.keys(TRIBE).filter((t) => t !== f && by(st, f, t));
export const like = (st: GameState, f: FacId, t: FacId, v: number) => { const r = rel(st, f, t); r.opinion = Math.max(-100, Math.min(100, r.opinion + v)); };
export const poor = (st: GameState, f: FacId, coin: number, grain = 0) => (st.facs[f].coin < coin ? '钱不足' : st.facs[f].grain < grain ? '粮不足' : undefined);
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
  qi: '秋季，胡骑数千越过边塞，劫掠牲畜人口，前锋一度抵达城下。',
  qiang: '羌骑自山口进入，劫掠秋粮，焚毁两处亭障，驱赶牲畜返回。',
  di: '氐人夜间下山，围攻边境坞堡，搬空仓中粟米。',
  man: '蛮兵乘小舟沿溪而下，劫掠官仓后返回山中。',
  yue: '山民出山攻破两处乡亭，夺取耕牛与铁器后撤回。',
  dong: '东夷步骑渡水入寇，边县闭城自守，城外庄稼与人口多有损失。',
  xi: '胡骑切断驿道，劫掠商旅，边城举烽火求援。',
  wo: '倭船数十艘夜间泊岸，劫掠渔村，天明前离去。',
  nan: '徼外兵沿海北上，焚毁边县官署，掳走吏民数百人。',
  zhu: '西方骑兵越过山口，劫掠边城市集后携财物返回。',
  qin: '外国兵马越境围攻边城数日，取得赎金后撤退。',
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
          { id: 'zhui', label: g ? `令${g.name}出塞追击` : '派兵出塞追击', effects: near.length ? [`${cheng(p)}把握：夺回人口财物，名望 +5`, '若失败，损失兵力一成半，边境仍受劫掠'] : [], disabled: near.length ? undefined : '边境无兵可调' },
          { id: 'shou', label: '坚壁清野，不予追击', effects: ['粮、钱略有损失', '边城民心 −4'] },
          { id: 'ci', label: '遣使交涉，赠以缯帛', effects: ['钱 −50', '索回大部分人口，好感 +18'], disabled: poor(st, f, 50) },
          { id: 'shi', label: '准许互市', effects: ['钱 −40，开设互市', '好感 +25，互市期间不再犯边'], disabled: rel(st, f, t).mart !== undefined ? '已有互市' : poor(st, f, 40) },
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
        log(st, `${g?.name ?? '边将'}出塞追击，击败${facName(st, t)}，夺回人口牲畜`);
      } else { for (const a of near) hurtPct(a, 0.15); raided(st, t, c, 0.8); log(st, `出塞追击${facName(st, t)}失利，兵马有所损失`); }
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
        body: `${c.name}已经纳入版图，当地民心尚未归附。若无兵驻守，日后可能再度反叛。治理方式有待决定。`,
        options: [
          { id: 'su', label: '因其旧俗，沿用原有首领', effects: ['此地民心 +35', '同族好感 +10，再度反叛的可能降低'] },
          { id: 'bing', label: '征其精壮为兵', effects: [`得番兵${n}营，兵员 +${n}`, '此地民心 −15，易生变乱'] },
          { id: 'xi', label: '迁其部众入内地，编为民户', effects: ['邻近郡城人口 +1，兵员 +1', '此地人口减半，民心 +15'] },
          ...(Number(st.flags.az_n ?? 0) >= 2 ? [{ id: 'li', label: '定为常例：此后新附部众均沿用旧俗', effects: ['此地民心 +35，同族好感 +10', '此后自动照此处理，不再询问'] }] : []),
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
        body: `大雪持续三旬，${facName(st, t)}牲畜冻死过半。${chiefOf(st, t)}遣人到边塞请求借粮一季。边将认为，若予拒绝，其部开春后可能入塞劫掠。`,
        options: [
          { id: 'zhen', label: '开仓赈济', effects: ['粮 −80', '好感 +28，名望 +4'], disabled: poor(st, f, 0, 80) },
          { id: 'yi', label: iron ? '以粮易铁' : '以粮易马', effects: [iron ? '粮 −60，铁 +8' : '粮 −60，马 +8', '好感 +8'], disabled: poor(st, f, 0, 60) },
          { id: 'na', label: '准许饥民入塞，编为民户', effects: ['边城人口 +1，兵员 +1', '其部兵力减少两成，好感 −8'] },
          { id: 'ju', label: '闭关不纳', effects: ['好感 −20', '开春后很可能入寇'] },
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
        body: `${facName(st, t)}故主去世，${chiefOf(st, t)}即位，族中另有一支拒绝承认，双方隔河对峙，并各自遣使前来，要求承认其地位。`,
        options: [
          { id: 'ce', label: `遣使册立${chiefOf(st, t)}`, effects: ['钱 −50', '好感 +28，大义 +2'], disabled: poor(st, f, 50) },
          { id: 'fu', label: '暗中资助另一支，使其相攻', effects: [`钱 −70，${cheng(p)}把握：其部分裂，兵力减半`, '若败露，好感 −35'], disabled: poor(st, f, 70) },
          { id: 'cheng', label: '乘其内乱出兵', effects: ['对其开战，具备开战理由', '其军士气 −30，本军士气 +8'] },
          { id: 'guan', label: '不予介入', effects: ['名望 +2'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const t = String(ev.data?.t), F = st.facs[f];
      if (!alive(st, t)) return;
      if (opt === 'ce') { F.coin -= 50; F.legit = Math.min(100, F.legit + 2); like(st, f, t, 28); return; }
      if (opt === 'guan') { F.prestige += 2; return; }
      if (opt === 'cheng') { makeWar(st, f, t); for (const a of armiesOf(st, t)) a.morale = Math.max(5, a.morale - 30); for (const a of armiesOf(st, f)) a.morale = Math.min(100, a.morale + 8); log(st, `${F.name}乘${facName(st, t)}内乱出兵`); return; }
      F.coin -= 70;
      if (rand(st) < Number(ev.data?.p)) { for (const a of armiesOf(st, t)) hurtPct(a, 0.5); log(st, `${facName(st, t)}两部相攻，实力大损`); }
      else { like(st, f, t, -35); log(st, `暗中资助${facName(st, t)}别部之事败露`); }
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
        title: '关市命案', portrait: s?.name ?? lordOf(st, f), data: { t },
        body: `关市发生命案。${facName(st, t)}部众以${KIN_GOOD[TRIBE[t].kind]}交换盐铁，发现汉商短缺斤两，并在铁器中掺假，遂拔刀杀死商人。双方各聚集数百人，在市门对峙。`,
        options: [
          { id: 'shang', label: '先惩处奸商，再审理命案', effects: ['钱 −20', '好感 +14，名望 +2'], disabled: poor(st, f, 20) },
          { id: 'hu', label: '追究命案，责令其部赔偿', effects: ['钱 +50', '好感 −20'] },
          { id: 'su', label: s ? `派${s.name}依其旧俗议定赔偿` : '依其旧俗，以牲畜赔偿', effects: ['好感 +6，粮 +20', '大义 −1'] },
          { id: 'bi', label: '闭市三年', effects: ['互市停止，好感 −10'] },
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
        body: `${chiefOf(st, t)}归附后，依惯例遣子入侍。其子年约十五，汉语尚不熟练，随行长者等候主公安排。`,
        options: [
          { id: 'du', label: '留于府中，教其读书', effects: ['好感 +20，大义 +3', '名望 +3'] },
          { id: 'wei', label: '编入宿卫，统领本部骑兵', effects: ['获得番将一员，精骑 1 营', '好感 +8'] },
          { id: 'huan', label: '厚赐衣冠，送其返回', effects: ['钱 −40', '名望 +8，好感 +30'], disabled: poor(st, f, 40) },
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
        body: `自${facName(st, t)}借调的兵马约定期限已满，准备返回，其首领请求主公决定去留。`,
        options: [
          { id: 'song', label: '厚加赏赐，送其返回', effects: ['钱 −40', '好感 +14，日后更易再次借兵'], disabled: poor(st, f, 40) },
          { id: 'liu', label: '增发钱粮，延留一年半', effects: [`钱 −${TR.keep}`, '再留 6 季，好感 −3'], disabled: poor(st, f, TR.keep) },
          { id: 'fang', label: '依约送还', effects: ['番兵归部'] },
          { id: 'tun', label: '拒绝放还，编入本军', effects: ['其兵马归本方所有', '好感 −40，大义 −4'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const a = armyById(st, String(ev.data?.a)), t = String(ev.data?.t), F = st.facs[f];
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
        body: `五溪诸蛮居于沅水上游，由沙摩柯统领，郡兵难以深入其地。${en.name}认为不宜强攻，主张以金帛印绶招抚，并自请前往。`,
        options: [
          { id: 'shi', label: `派${en.name}持印绶入五溪`, effects: [`钱 −80，${cheng(p)}把握：五溪蛮归附本方`, '若失败，好感仍 +15'], disabled: poor(st, f, 80) },
          { id: 'she', label: `由${war.name}随行入山，与沙摩柯比试射术`, effects: [`${cheng(q)}把握：获胜，好感 +45，结为同盟`, '若落败，好感 +10，名望 −3'] },
          { id: 'fa', label: '沿沅水进兵征讨', effects: ['对五溪蛮开战，获得其地宣称', '全军士气 +8'] },
          { id: 'bu', label: '不加干预', effects: ['无事'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const F = st.facs[f], t = 'wuxi';
      if (!alive(st, t) || opt === 'bu') return;
      if (opt === 'fa') { makeWar(st, f, t); claim(st, f, ['wuxi', 'linjun']); for (const a of armiesOf(st, f)) a.morale = Math.min(100, a.morale + 8); log(st, `${F.name}沿沅水进兵，征讨五溪蛮`); return; }
      if (opt === 'she') {
        const w = char(st, String(ev.data?.w))?.name ?? '部将';
        if (rand(st) < Number(ev.data?.q)) { like(st, f, t, 45); const r = rel(st, f, t); r.ally = !F.overlord; r.opinion = Math.max(50, r.opinion); log(st, `${w}与沙摩柯比试射术获胜，五溪蛮与${F.name}结好`); }
        else { like(st, f, t, 10); F.prestige = Math.max(0, F.prestige - 3); log(st, `${w}与沙摩柯比试射术落败`); }
        return;
      }
      F.coin -= 80;
      const en = char(st, String(ev.data?.en))?.name ?? '使者';
      if (rand(st) < Number(ev.data?.p)) {
        submit(st, f, t); like(st, f, t, 20);
        log(st, `${en}入五溪招抚诸蛮，沙摩柯接受${F.name}印绶`);
        if (f !== st.player) tellWorld(st, '五溪蛮归附', `${en}奉命入五溪，赠以金帛，授予印绶，沙摩柯率诸溪小帅归附${F.name}。`, '沙摩柯', [], f === st.player);
      } else { like(st, f, t, 15); log(st, `${en}入五溪招抚，沙摩柯收下金帛，未作承诺`); }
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
        body: `得知本方与${facName(st, e)}交战，沙摩柯率蛮兵数千人出山，请求参战。`,
        options: [
          { id: 'feng', label: '任为先锋，随军出征', effects: [`沙摩柯亲领番兵${n}营来助，留 10 季`, '钱 −50'], disabled: poor(st, f, 50) },
          { id: 'rao', label: '请其独立作战，袭扰敌军侧后', effects: [`五溪蛮对${facName(st, e)}开战`, '其军士气 +20'] },
          { id: 'liang', label: '请其守卫后路，协助运粮', effects: ['粮 +90', '好感 +5'] },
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
      log(st, `沙摩柯率五溪蛮兵协助${F.name}，担任先锋`);
      if (f !== st.player) tellWorld(st, '沙摩柯助战', `${F.name}与${facName(st, e)}交战，五溪蛮王沙摩柯率部出山助战。`, '沙摩柯', [], e === st.player);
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
        title: '连营失火', portrait: '沙摩柯', data: { p },
        body: `连营起火，军中大乱。沙摩柯表示其部熟悉山路，愿意断后，请${L}先行撤离。`,
        options: [
          { id: 'duan', label: '由其断后，大军撤退', effects: ['主力收拢残部两营，士气 +25', '沙摩柯很可能战死，五溪蛮好感 −15'] },
          { id: 'tong', label: '与其一同由山路撤退', effects: ['主力再损失一成', '沙摩柯生还，五溪蛮好感 +30'] },
          { id: 'hui', label: '合兵反击', effects: [`${cheng(p)}把握：击退追兵，名望 +15，全军士气 +20`, '若失败，主力损失一半，沙摩柯战死'] },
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
        if (f !== st.player) tellWorld(st, '沙摩柯战死', `连营起火之夜，五溪蛮王沙摩柯为${F.name}断后，力战身亡。`, '沙摩柯', [], false);
      };
      if (opt === 'duan') { if (big) { big.inf += 2; big.morale = Math.min(100, big.morale + 25); } if (alive(st, 'wuxi')) like(st, f, 'wuxi', -15); if (rand(st) < 0.75) die(); else log(st, '沙摩柯断后，突围生还'); return; }
      if (opt === 'tong') { hurtPct(big, 0.1); if (alive(st, 'wuxi')) like(st, f, 'wuxi', 30); log(st, `沙摩柯引导${F.name}由山路撤出`); return; }
      if (rand(st) < Number(ev.data?.p)) { F.prestige += 15; for (const a of armiesOf(st, f)) a.morale = Math.min(100, a.morale + 20); hurtPct(alive(st, foe) ? largest(st, foe) : undefined, 0.25); log(st, `${F.name}与沙摩柯合兵反击，击退追兵`); }
      else { hurtPct(big, 0.5); die(); }
    },
    ai: () => 'duan',
  },
  {
    id: 'sm_gu',
    who: (st) => (st.flags.sm_for === st.player && !isTribe(st.player) ? st.player : null),
    when: (st) => alive(st, 'wuxi') && st.turn - Number(st.flags.sm_dead ?? st.turn) >= 3,
    make: (st, f) => ({
      title: '五溪来使', portrait: chiefOf(st, 'wuxi'),
      body: `五溪蛮派一名长者携沙摩柯遗弓前来，询问${lordOf(st, f)}如何处置其身后之事。`,
      options: [
        { id: 'ji', label: '亲自主持祭奠，抚恤其家属', effects: ['钱 −60，粮 −40', '五溪蛮好感 +40，名望 +6'], disabled: poor(st, f, 60, 40) },
        { id: 'feng', label: '追赠印绶，令其子统领诸溪', effects: ['五溪蛮归附，好感 +20', '大义 +3'] },
        { id: 'bing', label: '承诺复仇，请五溪再度出兵', effects: ['番兵 2 营来助，留 8 季', '好感 +5'] },
        { id: 'mei', label: '暂时无暇处理', effects: ['五溪蛮好感 −30，大义 −2'] },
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
        title: '山越受印', portrait: chiefOf(st, 'shanyue'), with: w.name, data: { e, w: w.id, p },
        body: `${facName(st, e)}遣人入山，授予${chiefOf(st, 'shanyue')}印绶，煽动山越诸寨起兵。${w.name}认为其众虽多，但组织松散，可于夜间多布旗鼓号角，在数处山谷同时鼓噪，使其自乱。`,
        options: [
          { id: 'ye', label: `派${w.name}夜布旗鼓，潜入山谷`, effects: [`${cheng(p)}把握：山越溃散，得精壮三营，兵员 +4`, '若失败，山越起兵进攻'] },
          { id: 'an', label: '先行授予印绶，加以笼络', effects: ['钱 −90', '山越好感 +35，不再受人煽动'], disabled: poor(st, f, 90) },
          { id: 'shou', label: '分兵驻守山口', effects: ['与山越开战，山越无法出山', '全军士气 +5，边县民心 −5'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const t = 'shanyue', F = st.facs[f];
      if (!alive(st, t)) return;
      if (opt === 'an') { F.coin -= 90; like(st, f, t, 35); return; }
      if (opt === 'shou') { makeWar(st, t, f); for (const a of armiesOf(st, f)) a.morale = Math.min(100, a.morale + 5); for (const c of softBorder(st, t, f)) c.order = Math.max(0, c.order - 5); log(st, `山越起兵，${F.name}分兵驻守山口`); return; }
      const w = char(st, String(ev.data?.w))?.name ?? '军师';
      if (rand(st) < Number(ev.data?.p)) {
        for (const a of armiesOf(st, t)) hurtPct(a, 0.5);
        F.manpower += 4;
        const at = softBorder(st, t, f)[0]?.id ?? F.capital;
        spawnArmy(st, f, at, 3, 0, 0, undefined, 75);
        rel(st, f, t).truce = 6;
        log(st, `${w}夜布旗鼓，击溃山越，精壮编入军队，余者编为民户`);
        if (f !== st.player) tellWorld(st, '夜破山越', `山越接受外来印绶，准备起兵。${w}于夜间多布旗鼓，由数处山谷同时进攻，将其击溃，得精壮数千人。`, w);
      } else { makeWar(st, t, f); for (const a of armiesOf(st, t)) { a.inf += 0.5; a.morale = Math.min(100, a.morale + 10); } log(st, `夜袭山越失败，诸寨起兵`); }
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
        body: `丹阳山地险阻，山民自造兵甲，历次征讨均无成效。${w.name}提议不与交战，命各县固守边界，待其谷物将熟时派兵收割，迫使山民因缺粮出降。`,
        options: [
          { id: 'wei', label: '采纳此策', effects: ['粮 −70', '山越兵力减少四成，获得丹阳兵四营，兵员 +5'], disabled: poor(st, f, 0, 70) },
          { id: 'hua', label: '开放盐铁贸易，传授农耕', effects: ['钱 −80，与山越互市', '好感 +30'], disabled: poor(st, f, 80) },
          { id: 'tao', label: '发兵入山征讨', effects: ['与山越开战，获得其地宣称', '全军士气 +10'] },
          { id: 'ba', label: '拒绝此策', effects: ['大义 +2'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const t = 'shanyue', F = st.facs[f];
      if (opt === 'ba') { F.legit = Math.min(100, F.legit + 2); return; }
      if (!alive(st, t)) return;
      if (opt === 'hua') { F.coin -= 80; const r = rel(st, f, t); if (r.war) endWar(st, f, t, 6); r.opinion = Math.max(0, r.opinion + 30); r.mart = st.turn; log(st, `${F.name}与山越开放盐铁贸易，于山口设市`); return; }
      if (opt === 'tao') { makeWar(st, f, t); claim(st, f, TRIBE[t].sites); for (const a of armiesOf(st, f)) a.morale = Math.min(100, a.morale + 10); log(st, `${F.name}发兵入山，征讨山越`); return; }
      F.grain -= 70; F.manpower += 5;
      for (const a of armiesOf(st, t)) hurtPct(a, 0.4);
      const at = softBorder(st, t, f)[0]?.id ?? F.capital;
      spawnArmy(st, f, at, 4, 0, 0, undefined, 80);
      const w = char(st, String(ev.data?.w))?.name ?? '军师';
      log(st, `${w}围困丹阳山越，山民因缺粮出降`);
      if (f !== st.player) tellWorld(st, '丹阳山越出降', `${w}命各县固守边界，待谷物将熟时派兵收割。山民因缺粮陆续出山，${F.name}得兵数千人。`, w);
    },
  },

  // ———————— 高句丽、夫余 ————————
  {
    id: 'gl_baqi',
    who: (st) => pick(st, (f) => by(st, f, 'gaogouli') && active(st, 'baqi', 'gaogouli') && active(st, 'yanyou', 'gaogouli') && st.facs.gaogouli.ruler === 'yanyou', ['gongsundu']),
    when: (st, f) => yearOf(st.turn) >= 197 && rand(st) < (f === st.player ? 0.4 : 0.15),
    make: (st, f) => ({
      title: '拔奇来奔', portrait: '拔奇', with: '延优',
      body: `高句丽王去世，王后先访长弟拔奇，遭其斥责，转而支持次弟延优，延优遂即王位。拔奇不服，与涓奴加率三万余口前来投奔${lordOf(st, f)}，请求出兵相助。`,
      options: [
        { id: 'fa', label: '接受归附，出兵相助', effects: ['与高句丽开战，拔奇领三营为向导', '获得高句丽诸地宣称'] },
        { id: 'an', label: '安置于沸流水一带，牵制其王', effects: ['拔奇来归，高句丽兵马减三成', '高句丽好感 −20，兵员 +2'] },
        { id: 'huan', label: '将拔奇押送回国，与延优修好', effects: ['高句丽好感 +45，并开互市', '大义 −5'] },
        { id: 'bu', label: '别家兄弟的事，两不相帮', effects: ['名望 +2'] },
      ],
    }),
    apply: (st, f, opt) => {
      const t = 'gaogouli', F = st.facs[f];
      if (!alive(st, t)) return;
      if (opt === 'bu') { F.prestige += 2; return; }
      if (opt === 'huan') { const b = char(st, 'baqi'); if (b && b.status === 'active' && st.facs[t].ruler !== b.id) kill(st, b, '被押送回国，自刎于梁水之上', true); like(st, f, t, 45); rel(st, f, t).mart = st.turn; F.legit = Math.max(0, F.legit - 5); log(st, `${F.name}将拔奇押送回国，与高句丽修好`); return; }
      const at = softBorder(st, t, f)[0]?.id ?? F.capital;
      moveChar(st, 'baqi', f);
      for (const a of armiesOf(st, t)) hurtPct(a, 0.3);
      if (opt === 'an') { F.manpower += 2; like(st, f, t, -20); log(st, `拔奇率涓奴部归附${F.name}，居沸流水上`); return; }
      makeWar(st, f, t); claim(st, f, TRIBE[t].sites);
      spawnArmy(st, f, at, 2, 1, 0, 'baqi', 80);
      log(st, `${F.name}协助拔奇攻打高句丽`);
      if (f !== st.player) tellWorld(st, '兄弟争国', `高句丽王去世，延优即位。其兄拔奇不服，投奔${F.name}，借兵攻打本国。`, '拔奇');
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
        body: `高句丽王位宫屡次侵扰西安平。${g.name}请求出兵征讨，认为丸都山虽险，仍可束马悬车而上。`,
        options: [
          { id: 'deng', label: `派${g.name}直取丸都`, effects: [`${cheng(p)}把握：击破其军，得钱 150、马 10，名望 +15`, '并迫使其称臣；若失败，损失兵力两成并进入战争'] },
          { id: 'fuyu', label: '联合夫余南北夹击', effects: ['本方与夫余同时对高句丽开战', '宣称其地'], disabled: alive(st, 'fuyu') && !atWar(st, f, 'fuyu') ? undefined : '夫余无法参战' },
          { id: 'ze', label: '遣使责问，要求送交质子', effects: ['高句丽好感 −10，名望 +4', '高句丽两年内不再犯边'] },
          { id: 'fang', label: '增筑玄菟城防', effects: ['钱 −60，边城城防加一级'], disabled: poor(st, f, 60) },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const t = 'gaogouli', F = st.facs[f];
      if (!alive(st, t)) return;
      if (opt === 'ze') { like(st, f, t, -10); F.prestige += 4; rel(st, f, t).truce = Math.max(rel(st, f, t).truce, 8); return; }
      if (opt === 'fang') { F.coin -= 60; const c = softBorder(st, t, f)[0]; if (c) c.blds.walls = Math.min(3, (c.blds.walls ?? 0) + 1); return; }
      if (opt === 'fuyu') { makeWar(st, f, t); makeWar(st, 'fuyu', t); claim(st, f, TRIBE[t].sites); log(st, `${F.name}联合夫余夹击高句丽`); return; }
      const g = char(st, String(ev.data?.g))?.name ?? '大将', big = largest(st, f);
      if (rand(st) < Number(ev.data?.p)) {
        for (const a of armiesOf(st, t)) hurtPct(a, 0.6);
        F.coin += 150; F.horse += 10; F.prestige += 15; if (rel(st, f, t).war) endWar(st, f, t, 8);
        submit(st, f, t); log(st, `${g}攻克丸都，刻石纪功而还`);
        if (f !== st.player) tellWorld(st, '丸都之役', `${g}攻克丸都，高句丽王位宫携妻子出逃，其后上表称臣。`, g);
      } else { hurtPct(big, 0.2); makeWar(st, f, t); log(st, `${g}攻打丸都失利，损兵而还`); }
    },
  },
  {
    id: 'fy_hun',
    who: (st) => pick(st, (f) => by(st, f, 'fuyu') && !rel(st, f, 'fuyu').kin && !st.facs.fuyu.overlord, ['gongsundu']),
    when: (st, f) => st.turn > st.t0 + 4 && rel(st, f, 'fuyu').opinion >= 5 && rand(st) < (f === st.player ? 0.2 : 0.1),
    make: (st, f) => ({
      title: '夫余请婚', portrait: chiefOf(st, 'fuyu'), with: '宗女',
      body: `夫余地处高句丽与鲜卑之间，处境艰难。${chiefOf(st, 'fuyu')}遣使携赤玉与貂裘前来，请求与${lordOf(st, f)}联姻，约定相互援助。`,
      options: [
        { id: 'jia', label: '以宗室女许配', effects: ['两家联姻，好感 +30', '钱 −40，马 +8'], disabled: poor(st, f, 40) },
        { id: 'yin', label: '赐予印绶与玉匣，承认其世守之地', effects: ['钱 −60，并开互市', '大义 +3，好感 +18'], disabled: poor(st, f, 60) },
        { id: 'meng', label: '不联姻，仅结为同盟', effects: ['两家结盟，好感 +10'], disabled: st.facs[f].overlord ? '本方为附庸，不能自行结盟' : undefined },
        { id: 'xie', label: '婉拒婚事，收下马匹', effects: ['马 +4，好感 −15'] },
      ],
    }),
    apply: (st, f, opt) => {
      const t = 'fuyu', F = st.facs[f], r = rel(st, f, t);
      if (!alive(st, t)) return;
      if (opt === 'jia') { F.coin -= 40; F.horse += 8; r.kin = true; like(st, f, t, 30); log(st, `${F.name}以宗室女嫁予夫余王`); if (f !== st.player) tellWorld(st, '夫余和亲', `夫余地处高句丽、鲜卑之间，${F.name}以宗室女嫁予其王，结为北方外援。`, chiefOf(st, t)); }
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
      body: `武都氐人据守仇池山，部分通晓汉语。${chiefOf(st, 'di')}率小帅数人前来，称周边诸侯轮番征发粮马，不愿继续受其役使，希望得到安置。`,
      options: [
        { id: 'xi', label: '迁其部落至扶风、天水界内', effects: ['邻近郡城人口 +2，兵员 +3', '氐人兵马减四成，好感 −15'] },
        { id: 'jie', label: '厚待其王，令其守卫散关以外', effects: ['钱 −70', '好感 +35，并开互市'], disabled: poor(st, f, 70) },
        { id: 'bing', label: '选其精壮，编为青氐军', effects: ['番兵 3 营来助，留 10 季', '钱 −60'], disabled: poor(st, f, 60) },
        { id: 'ren', label: '不加干预', effects: ['好感 +10，大义 +2'] },
      ],
    }),
    apply: (st, f, opt) => {
      const t = 'di', F = st.facs[f];
      if (!alive(st, t)) return;
      if (opt === 'ren') { like(st, f, t, 10); F.legit = Math.min(100, F.legit + 2); return; }
      if (opt === 'jie') { F.coin -= 70; like(st, f, t, 35); const r = rel(st, f, t); r.opinion = Math.max(0, r.opinion); r.mart = st.turn; return; }
      if (opt === 'bing') { F.coin -= 60; lendTroops(st, f, t, 3, 10, 85); log(st, `氐人精壮三营编入${F.name}军中，号青氐军`); return; }
      const seat = softBorder(st, t, f).find((c) => c.kind === 'seat') ?? countiesOf(st, f).find((c) => c.kind === 'seat');
      if (seat) seat.pop += 2;
      F.manpower += 3; for (const a of armiesOf(st, t)) hurtPct(a, 0.4); like(st, f, t, -15);
      log(st, `${F.name}迁武都氐数万落入内地`);
      if (f !== st.player) tellWorld(st, '徙武都氐', `为防氐人为敌所用，${F.name}将其五万余落迁至扶风、天水界内。`, chiefOf(st, t));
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
        body: `羌人诸种平日互相攻伐，今年解仇交质，在赐支河曲会盟。边吏报告，羌人历来在联兵之前会盟。${chiefOf(st, 'qiang')}主持此会，并邀请主公出席。`,
        options: [
          { id: 'fu', label: '亲自赴会，参与盟誓', effects: ['好感 +38，名望 +5', '钱 −30'], disabled: poor(st, f, 30) },
          { id: 'jian', label: `派${w.name}离间诸种`, effects: [`${cheng(p)}把握：诸种重新相攻，羌人兵力减少三成半`, '若败露，好感 −30'] },
          { id: 'li', label: '罢免贪虐边吏，安抚诸羌', effects: ['钱 −40，大义 +4', '好感 +22'], disabled: poor(st, f, 40) },
          { id: 'xian', label: '先行袭击会盟之地', effects: ['与西羌开战，其军士气 −25', '大义 −3'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const t = 'qiang', F = st.facs[f];
      if (!alive(st, t)) return;
      if (opt === 'fu') { F.coin -= 30; F.prestige += 5; like(st, f, t, 38); log(st, `${lordOf(st, f)}赴赐支河曲，与诸羌盟誓`); return; }
      if (opt === 'li') { F.coin -= 40; F.legit = Math.min(100, F.legit + 4); like(st, f, t, 22); return; }
      if (opt === 'xian') { makeWar(st, f, t); F.legit = Math.max(0, F.legit - 3); for (const a of armiesOf(st, t)) a.morale = Math.max(5, a.morale - 25); log(st, `${F.name}袭击诸羌会盟之地`); return; }
      if (rand(st) < Number(ev.data?.p)) { for (const a of armiesOf(st, t)) hurtPct(a, 0.35); log(st, '离间奏效，诸羌重新相攻'); }
      else { like(st, f, t, -30); log(st, '离间诸羌之谋败露'); }
    },
  },

  // ———————— 西域 ————————
  {
    id: 'xy_shang',
    who: (st) => pick(st, (f) => !isTribe(f) && XI.some((t) => by(st, f, t)), []),
    when: (st) => st.turn > st.t0 + 4 && rand(st) < 0.18,
    make: (st, f) => ({
      title: '西域商胡', portrait: best(st, f, 'pol')?.name ?? lordOf(st, f),
      body: '西域商队携香罽、葡萄酒与珠宝入关，准备东行。边郡大姓历来将商队阻于城外，强行低价收购，商人多有怨言。',
      options: [
        { id: 'gong', label: '发给过所，平价收购，派兵护送', effects: ['钱 −40', '与接壤的西域诸国开市，好感 +15', '名望 +4'], disabled: poor(st, f, 40) },
        { id: 'shui', label: '设关征税，三十取一', effects: ['钱 +60', '名望 +1'] },
        { id: 'xing', label: '维持旧例，由大姓经营', effects: ['钱 +120', '西域诸国好感 −18，大义 −2'] },
        { id: 'ma', label: '仅收购马匹', effects: ['钱 −60，马 +12', '好感 +4'], disabled: poor(st, f, 60) },
      ],
    }),
    apply: (st, f, opt) => {
      const F = st.facs[f], ts = XI.filter((t) => alive(st, t) && !atWar(st, f, t));
      if (opt === 'shui') { F.coin += 60; F.prestige += 1; return; }
      if (opt === 'xing') { F.coin += 120; F.legit = Math.max(0, F.legit - 2); for (const t of ts) like(st, f, t, -18); return; }
      if (opt === 'ma') { F.coin -= 60; F.horse += 12; for (const t of ts) like(st, f, t, 4); return; }
      F.coin -= 40; F.prestige += 4;
      for (const t of ts) { like(st, f, t, 15); if (borders(st, f, t)) { const r = rel(st, f, t); r.opinion = Math.max(0, r.opinion); r.mart ??= st.turn; } }
      log(st, `${F.name}开通西域商路，胡汉商民均予称许`);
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
        body: `敦煌以西仍有汉代烽燧，但久已废弃。班勇之后，西域长史时置时废，鄯善、车师、焉耆各自为政。本方势力现已抵达玉门。${g ? `${g.name}请求前往，援引班超以三十六人定西域之例。` : '群臣建议恢复西域长史。'}`,
        options: [
          { id: 'tun', label: '设置长史，屯田海头', effects: ['钱 −150，兵员 −2', '好感不为负的西域诸国归附'], disabled: poor(st, f, 150) },
          { id: 'tong', label: '仅互通使节，不驻军', effects: ['钱 −60', '西域诸国好感 +25，接壤者开市'], disabled: poor(st, f, 60) },
          { id: 'fa', label: '先攻取焉耆', effects: ['与焉耆开战，获得其地宣称', '其余诸国好感 +8'], disabled: alive(st, 'yanqi') ? undefined : '焉耆已亡' },
          { id: 'hou', label: '暂缓此事', effects: ['粮 +40'] },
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
      if (f !== st.player) tellWorld(st, '复置西域长史', `${F.name}派${g}出玉门，复置西域长史，鄯善、车师诸国遣使来朝。`, g);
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
