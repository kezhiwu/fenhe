// 后半局的故事：天下将定未定之时，兵戈渐少，难的变成了守成。宫室、宗室、权臣、边将、户籍、胡汉、史笔……
// 都看条件，不认人名：谁到了那一步，谁就碰上。花费按本季进项算，府库再满也有分量。
import { isFar } from '../data/tribes';
import { tally, tallyOf } from './annals';
import { blocSeats, closeGame, closings, PROCLAIM, proclaim, rivals, totalSeats, whyProclaim } from './closing';
import { alive, claim, endWar, type EventDef, hurtPct, largest, makeWar, moveChar, plagueK, touches } from './evkit';
import { raise } from './factions';
import { genChar, kill, vacate } from './life';
import { neighbors } from './map';
import { addBuff } from './mods';
import { aide, best, clamp, lordOf, poor } from './tribe_tales';
import type { Character, County, FacId, GameState } from './types';
import { cheng } from './units';
import { ageOf, armiesOf, atWar, char, countiesOf, county, enemiesOf, facName, hasTrait, log, rand, rel, size, tale, yearOf } from './util';
import { setGovernor } from './posts';
import { isTribe } from './facts';

const yr = (st: GameState) => yearOf(st.turn);
/** 到了年份，或者已经地广到该操心守成的时候 */
const ripe = (st: GameState, f: FacId, y: number) => yr(st) >= y || countiesOf(st, f).filter((c) => c.kind === 'seat').length >= 45;
const seatN = (st: GameState, f: FacId) => countiesOf(st, f).filter((c) => c.kind === 'seat').length;
/** 正经诸侯：有城、不依附、不客居 */
const lord = (st: GameState, f: FacId, n = 4) => alive(st, f) && !isTribe(f) && !st.facs[f].rebel && !st.facs[f].guest && !st.facs[f].overlord && seatN(st, f) >= n;
/** 按本季进项算的一笔钱（或粮） */
export const M = (st: GameState, f: FacId, k: number) => Math.max(20, Math.round((k * (st.facs[f].income?.coin ?? 60)) / 10) * 10);
export const G = (st: GameState, f: FacId, k: number) => Math.max(20, Math.round((k * (st.facs[f].income?.grain ?? 60)) / 10) * 10);
const legit = (st: GameState, f: FacId, v: number) => { const F = st.facs[f]; F.legit = Math.max(0, Math.min(100, F.legit + v)); };
const fame = (st: GameState, f: FacId, v: number) => { const F = st.facs[f]; F.prestige = Math.max(0, F.prestige + v); };
const order = (cs: County[], v: number) => { for (const c of cs) c.order = Math.max(0, Math.min(100, c.order + v)); };
const all = (st: GameState, f: FacId, v: number) => order(countiesOf(st, f), v);
const cheer = (st: GameState, f: FacId, v: number) => { for (const a of armiesOf(st, f)) a.morale = Math.max(0, Math.min(100, a.morale + v)); };
const loyal = (st: GameState, f: FacId, v: number, ok: (c: Character) => boolean = () => true) => { for (const c of st.chars) if (c.fac === f && c.status === 'active' && c.id !== st.facs[f].ruler && ok(c)) c.loyalty = Math.max(0, Math.min(100, c.loyalty + v)); };
const pay = (st: GameState, f: FacId, coin: number, grain = 0) => { st.facs[f].coin -= coin; st.facs[f].grain -= grain; };
const est = (st: GameState, f: FacId, g: 'shizu' | 'haoqiang' | 'jiangmen' | 'waiqi' | 'daomen', v: number) => { const e = st.facs[f].estates?.[g]; if (e) e.app = Math.max(-100, Math.min(100, e.app + v)); };
const cd = (st: GameState, id: string, n: number) => st.turn - Number(st.flags[`${id}_t`] ?? -999) >= n;
const ruler = (st: GameState, f: FacId) => char(st, st.facs[f].ruler);
const men = (st: GameState, f: FacId) => st.chars.filter((c) => c.fac === f && c.status === 'active' && c.id !== st.facs[f].ruler);

/** 后半局的寻常事：同一件隔开若干季。按季走的局里隔两三季才来一件；日历制由 pace.ts 排日子 */
function late(d: EventDef & { gap?: number }): EventDef {
  return {
    ...d,
    who: (st) => ((st.day !== undefined || st.turn >= Number(st.flags.lt_next ?? 0)) && (!d.repeat || cd(st, d.id, d.gap ?? 28)) ? d.who(st) : null),
    make: (st, f) => { st.flags.lt_next = st.turn + 1 + Math.floor(rand(st) * 3); st.flags[`${d.id}_t`] = st.turn; return d.make(st, f); },
  };
}
const me = (st: GameState) => st.player;

/** 将领据地而叛：他那支军队、连着的几城一起反了。返回新势力 */
export function revolt(st: GameState, f: FacId, id: string, max = 8): FacId | null {
  const ch = char(st, id), F = st.facs[f];
  if (!ch || ch.status !== 'active' || F.ruler === id) return null;
  const arm = st.armies.find((a) => a.gen === id && a.fac === f), gov = st.counties.find((c) => c.governor === id && c.owner === f);
  const capJun = county(st, F.capital)?.jun;
  const far = countiesOf(st, f).filter((c) => c.kind === 'seat' && c.jun !== capJun).sort((a, b) => a.order - b.order);
  const seat = [arm && county(st, arm.loc), gov].find((c) => c && c.owner === f && c.jun !== capJun) ?? far[0];
  if (!seat) return null;
  const n = Math.max(3, Math.min(max, Math.round(countiesOf(st, f).length * 0.1)));
  const got = [seat.id];
  for (let i = 0; i < got.length && got.length < n; i++) for (const x of neighbors(got[i])) {
    const c = county(st, x);
    if (got.length < n && c.owner === f && c.jun !== capJun && !got.includes(x) && !isFarLand(c)) got.push(x);
  }
  const mine = armiesOf(st, f).reduce((s, a) => s + size(a), 0), own = arm ? size(arm) : 0;
  const fid = `x_${id}`;
  if (st.facs[fid]?.alive) return null;
  moveChar(st, id, 'free', seat.id);
  const add = Math.max(4, Math.min(28, mine * 0.14)) - Math.min(own, 10);
  const ok = raise(st, { id: fid, name: `${ch.name}军`, ruler: id, color: '#7A4A62', capital: seat.id, grain: 200, coin: 200, manpower: 10, iron: 20, horse: 10, prestige: 25, legit: 30 } as Parameters<typeof raise>[1], {
    sites: got, from: [f], techs: [...F.techs], wars: [f], armies: add > 1 ? [[fid, arm ? '' : id, seat.id, add * 0.7, add * 0.12, add * 0.18]] : [],
  });
  if (!ok) { moveChar(st, id, f); return null; }
  if (arm) { arm.fac = fid; arm.gen = id; arm.order = { k: 'hold' }; if (county(st, arm.loc).owner !== fid) arm.loc = seat.id; }
  for (const c of countiesOf(st, fid)) c.order = 60;
  return fid;
}
const isFarLand = (c: County) => c.kind === 'tribe';

const flagNext = (st: GameState, k: string) => String(st.flags[k] ?? '').split(';').filter(Boolean)[0];
const flagPop = (st: GameState, k: string) => { const L = String(st.flags[k] ?? '').split(';').filter(Boolean); const x = L.shift()!; st.flags[k] = L.join(';'); return x.split('|'); };

/** 边将：离心而握兵（或守着远郡） */
const restless = (st: GameState, f: FacId) => men(st, f).filter((c) => c.lead >= 12 && c.loyalty < 72 && !hasTrait(c, '忠义') && (st.armies.some((a) => a.gen === c.id && size(a) >= 2) || st.counties.some((x) => x.governor === c.id && x.kind === 'seat'))).sort((a, b) => a.loyalty - b.loyalty)[0];
/** 权臣：谋、政、统俱高而声望逼人 */
const mighty = (st: GameState, f: FacId) => {
  const R = ruler(st, f); if (!R) return undefined;
  const weak = ageOf(st, R) < 30 || R.wit + R.pol + R.lead < 38;
  return men(st, f).filter((c) => c.wit + c.lead + c.pol >= 45 && c.loyalty < (weak ? 96 : 74) && ageOf(st, c) >= 35 && !hasTrait(c, '忠义') && c.father !== R.id).sort((a, b) => b.wit + b.lead + b.pol - a.wit - a.lead - a.pol)[0];
};
const fallen = (st: GameState, f: FacId) => men(st, f).find((c) => Object.values(st.facs).some((o) => !o.alive && o.id !== f && o.ruler === c.id && !isTribe(o.id)));
const oldest = (st: GameState, f: FacId) => men(st, f).filter((c) => ageOf(st, c) >= 63 && c.pol + c.wit >= 24).sort((a, b) => a.born - b.born)[0];

export const LATE_TALES: EventDef[] = [
  // ———————— 招降与大势 ————————
  {
    id: 'lt_xiang', repeat: true,
    who: (st) => (flagNext(st, 'lt_xiang') ? me(st) : null),
    when: (st, f) => { const [id] = flagNext(st, 'lt_xiang').split('|'); if (char(st, id)?.status === 'active' && char(st, id)?.fac === f) return true; flagPop(st, 'lt_xiang'); return false; },
    make: (st, f) => {
      const [id, t, cap] = flagPop(st, 'lt_xiang'), ch = char(st, id)!, a = M(st, f, 0.2);
      return {
        title: '受降', portrait: ch.name, data: { id, t, cap, a },
        body: `${ch.name}素车白马，衔璧出降，献上图籍与印绶。${facName(st, t)}旧将立于道旁。尚未归附的各方均在观望${ch.name}所受的待遇。`,
        options: [
          { id: 'hou', label: '释其缚，封列侯，赐第京师', effects: [`钱 −${a}`, '名望 +6，大义 +2', '以厚待降人知名，日后招降更易成'], disabled: poor(st, f, a) },
          { id: 'shou', label: '仍令他守故郡，抚其旧民', effects: [`${county(st, cap)?.name ?? '故郡'}民心 +25，其余新附之地 +8`, `${ch.name}忠诚 +10`, '旧主仍在故土，人心未必全附'] },
          { id: 'xi', label: '徙其宗族于远郡', effects: [`${ch.name}去位远徙`, '新附之地民心 −6，大义 −2'] },
          { id: 'sha', label: '既降，仍诛之，以绝后患', effects: [`${ch.name}被杀`, '大义 −12，部下忠诚 −4', '有杀降之名，日后招降更难成'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const ch = char(st, String(ev.data?.id)), cap = county(st, String(ev.data?.cap)), a = Number(ev.data?.a);
      const fresh = countiesOf(st, f).filter((c) => c.captured !== undefined && st.turn - c.captured <= 2);
      if (!ch) return;
      if (opt === 'hou') { pay(st, f, a); fame(st, f, 6); legit(st, f, 2); ch.loyalty = Math.max(ch.loyalty, 75); st.flags[`xiang_hou_${f}`] = 1; tally(st, 'hui'); tale(st, ch, '归降，封列侯'); return; }
      if (opt === 'shou') { order(fresh, 8); if (cap?.owner === f) { cap.order = Math.min(100, cap.order + 25); setGovernor(st, cap.id, ch.id); } ch.loyalty = Math.min(100, ch.loyalty + 10); tally(st, 'hui'); return; }
      if (opt === 'xi') { order(fresh, -6); legit(st, f, -2); vacate(st, ch.id); moveChar(st, ch.id, 'free'); ch.loc = 'hepu'; tale(st, ch, '归降，徙于远郡'); return; }
      kill(st, ch, '既降被诛', false, f); legit(st, f, -12); loyal(st, f, -4); st.flags[`xiang_kill_${f}`] = 1; tally(st, 'jian', 2); tally(st, 'bao');
    },
  },
  {
    id: 'lt_quan', repeat: true,
    who: (st) => (st.flags.lt_quan ? me(st) : null),
    when: (st, f) => { const h = String(st.flags.lt_quan); if (alive(st, h) && !st.facs[f].overlord) return true; st.flags.lt_quan = ''; return false; },
    make: (st, f) => {
      const h = String(st.flags.lt_quan); st.flags.lt_quan = '';
      const a = M(st, f, 1);
      return {
        title: '来使劝降', portrait: lordOf(st, h), data: { h, a },
        body: `${facName(st, h)}遣使劝降，言辞恭敬，称天下大半已归一统，本方仅余数郡，难以久守，并携来封侯诏书草稿，待填姓名。`,
        options: [
          { id: 'zhan', label: '斩使，焚其书于市', effects: ['全军士气 +15，名望 +8', `与${facName(st, h)}开战`] },
          { id: 'huan', label: '厚赠来使，婉辞拖延', effects: [`钱 −${a}`, `与${facName(st, h)}停战 8 季，好感 +10`, '名望 −5'], disabled: poor(st, f, a) },
          { id: 'jiang', label: '开城归降，以全百姓', effects: ['本局结束', '史书将记载此事'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const h = String(ev.data?.h);
      if (opt === 'zhan') { cheer(st, f, 15); fame(st, f, 8); makeWar(st, f, h); return; }
      if (opt === 'huan') { pay(st, f, Number(ev.data?.a)); fame(st, f, -5); endWar(st, f, h, 8); const r = rel(st, f, h); r.opinion = Math.min(100, r.opinion + 10); return; }
      closeGame(st, 'submit');
    },
  },
  {
    id: 'lt_dashi', repeat: true,
    who: (st) => (closings(st)[0].ok && cd(st, 'lt_dashi', 40) ? me(st) : null),
    when: () => true,
    make: (st, f) => {
      st.flags.lt_dashi_t = st.turn;
      const top = rivals(st, f)[0], n = blocSeats(st, f), why = whyProclaim(st, f), a = aide(st, f, 'wit');
      return {
        title: '大势已定', portrait: a?.name ?? lordOf(st, f),
        body: top
          ? `各郡上计簿册已呈送朝廷：天下${totalSeats(st)}郡，本朝据有${n}郡；其余各方以${facName(st, top.f)}最强，仅有${top.n}郡。${a ? `${a.name}认为大势已定，当议收官之策。` : '群臣请示后续方略。'}`
          : `各郡上计簿册已呈送朝廷：天下${totalSeats(st)}郡，本朝据有${n}郡，四海之内已无可相抗衡者。${a ? `${a.name}认为大势已定，当议收官之策。` : '群臣请示后续方略。'}`,
        options: [
          { id: 'shou', label: '就此收官，编修史录', effects: ['本局以“大势已定”结束', '依据历年作为写成史评'] },
          { id: 'xi', label: '传檄天下，招谕未附', effects: [`名望 −${PROCLAIM.prestige}，另耗一季收入`, '小国或举众来降，大国或奉表称臣，部族或遣使内附', '拒不归附者，日后另议'], disabled: why ?? undefined },
          { id: 'zhan', label: '继续用兵，尽取天下', effects: ['十二季内进攻战力 +8%，围城进度 +15%', '大义 −2', '可随时在“决议”中提出收官'] },
        ],
      };
    },
    apply: (st, f, opt) => {
      if (opt === 'shou') { closeGame(st, 'settle'); return; }
      if (opt === 'xi') { const r = proclaim(st, f); proclaimed(st, r); return; }
      addBuff(st, st.facs[f], 'lt_zhan', '必待尽取', { att: 0.08, siege: 0.15 }, 12); legit(st, f, -2);
    },
  },
  // ———————— 宫室与都城 ————————
  late({
    id: 'lt_tongren',
    who: me,
    when: (st, f) => ripe(st, f, 218) && lord(st, f) && st.facs[f].rank >= 2 && county(st, 'jingzhao')?.owner === f && county(st, st.facs[f].capital).jun !== 'jingzhao' && rand(st) < 0.3,
    make: (st, f) => {
      const a = M(st, f, 0.8);
      return {
        title: '金人辞汉', portrait: best(st, f, 'pol')?.name ?? lordOf(st, f), data: { a },
        body: '长安旧宫仍存汉武帝时所铸铜人，手托承露盘，高二十丈。将作大匠奏请将铜人、铜驼、钟架迁至新都，立于宫门之外，以示天命有归。关中父老多不以为然。',
        options: [
          { id: 'xi', label: '全部迁移，立于宫门', effects: [`钱 −${a}`, '名望 +14', '京兆民心 −15，大义 −3'], disabled: poor(st, f, a) },
          { id: 'pan', label: '仅取承露盘', effects: [`钱 −${Math.round(a / 2)}`, '五成把握：名望 +8', '若失败，承露盘折毁于途中，声闻数十里，民心 −3'], disabled: poor(st, f, Math.round(a / 2)) },
          { id: 'liu', label: '留于原处，修缮垣墙', effects: ['京兆民心 +12，大义 +4'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const a = Number(ev.data?.a), j = countiesOf(st, f).filter((c) => c.jun === 'jingzhao');
      if (opt === 'xi') { pay(st, f, a); fame(st, f, 14); order(j, -15); legit(st, f, -3); log(st, '徙长安铜人，重不可致，半途留于霸城'); return; }
      if (opt === 'liu') { order(j, 12); legit(st, f, 4); return; }
      pay(st, f, Math.round(a / 2));
      if (rand(st) < 0.5) { fame(st, f, 8); log(st, '承露盘至都，立于殿前'); } else { all(st, f, -3); log(st, '承露盘折于道中，声闻数十里'); }
    },
  }),
  late({
    id: 'lt_tushan',
    who: me,
    when: (st, f) => ripe(st, f, 220) && lord(st, f) && st.facs[f].rank >= 2 && st.facs[f].coin > M(st, f, 2) && rand(st) < 0.3,
    make: (st, f) => {
      const a = M(st, f, 1.5), w = aide(st, f, 'pol');
      return {
        title: '园中起土山', portrait: w?.name ?? lordOf(st, f), data: { a, w: w?.id ?? '' },
        body: `苑囿西北角正在营建土山，工期紧迫，公卿以下均须负土。${w ? `${w.name}免冠进谏：“尧尚茅茨而万国安其居，禹卑宫室而天下乐其业。”并称农时已失，田地荒废。` : '有老臣免冠进谏，称农时已失，田地荒废。'}`,
        options: [
          { id: 'ba', label: '罢役，与群臣俱归', effects: ['各郡民心 +6，大义 +4', w ? `${w.name}忠诚 +15` : '部下忠诚 +2'] },
          { id: 'da', label: '下诏嘉勉，工程照旧', effects: [`钱 −${a}`, '名望 +12', '各郡民心 −4'], disabled: poor(st, f, a) },
          { id: 'tui', label: '遣散百姓，出资雇工', effects: [`钱 −${Math.round(a * 1.6)}`, '名望 +10，民心不损'], disabled: poor(st, f, Math.round(a * 1.6)) },
          { id: 'zhi', label: '以沽名之罪下狱', effects: [w ? `${w.name}忠诚 −40` : '部下忠诚 −4', '大义 −6，部下忠诚 −3', '山成，名望 +8'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const a = Number(ev.data?.a), w = char(st, String(ev.data?.w));
      if (opt === 'ba') { all(st, f, 6); legit(st, f, 4); if (w) { w.loyalty = Math.min(100, w.loyalty + 15); tale(st, w, '免冠谏止土山之役'); } else loyal(st, f, 2); return; }
      if (opt === 'da') { pay(st, f, a); fame(st, f, 12); all(st, f, -4); return; }
      if (opt === 'tui') { pay(st, f, Math.round(a * 1.6)); fame(st, f, 10); return; }
      if (w) w.loyalty = Math.max(0, w.loyalty - 40);
      legit(st, f, -6); loyal(st, f, -3); fame(st, f, 8); tally(st, 'nujian');
    },
  }),
  late({
    id: 'lt_ximin',
    who: me,
    when: (st, f) => ripe(st, f, 214) && lord(st, f, 18) && seatN(st, f) >= 18 && rand(st) < 0.25,
    make: (st, f) => {
      const w = aide(st, f, 'pol'), g = G(st, f, 0.8), c = county(st, st.facs[f].capital);
      return {
        title: '实京师', portrait: w?.name ?? lordOf(st, f), data: { w: w?.id ?? '', g },
        body: `${c.name}久经兵火，城中宅舍半数空置。有司奏请徙外郡士家十万户以充实京师。时逢蝗灾，${w ? `${w.name}进谏受拒，牵裾力争：“今徙，既失民心，又无以食也。”` : '数名老臣跪谏，称此时徙民既失民心，又无粮食供给。'}`,
        options: [
          { id: 'quan', label: '不纳其言，仍徙十万户', effects: [`粮 −${g}`, `${c.name}人口 +4`, '各郡民心 −6'], disabled: poor(st, f, 0, g) },
          { id: 'ban', label: '采纳部分意见，徙其半数', effects: [`粮 −${Math.round(g / 2)}`, `${c.name}人口 +2`, '各郡民心 −2，大义 +2'], disabled: poor(st, f, 0, Math.round(g / 2)) },
          { id: 'ba', label: '停止徙民，听民自愿', effects: ['各郡民心 +4', w ? `${w.name}忠诚 +10` : '部下忠诚 +2'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const g = Number(ev.data?.g), w = char(st, String(ev.data?.w)), c = county(st, st.facs[f].capital);
      if (opt === 'quan') { pay(st, f, 0, g); c.pop += 4; c.housing += 3; all(st, f, -6); return; }
      if (opt === 'ban') { pay(st, f, 0, Math.round(g / 2)); c.pop += 2; c.housing += 2; all(st, f, -2); legit(st, f, 2); if (w) tale(st, w, '牵裾谏徙民'); return; }
      all(st, f, 4); if (w) { w.loyalty = Math.min(100, w.loyalty + 10); tale(st, w, '牵裾谏徙民'); } else loyal(st, f, 2);
    },
  }),
  // ———————— 民生 ————————
  late({
    id: 'lt_tunhuai',
    who: me,
    when: (st, f) => ripe(st, f, 216) && lord(st, f) && ['runan', 'jiujiang'].every((j) => county(st, j)?.owner === f) && rand(st) < 0.35,
    make: (st, f) => {
      const w = aide(st, f, 'pol'), a = M(st, f, 1.4), g = G(st, f, 0.6);
      return {
        title: '济河论', portrait: w?.name ?? lordOf(st, f), data: { a, g },
        body: `${w ? `${w.name}巡视淮上后呈《济河论》：` : '有司巡视淮上后上奏：'}陈、蔡之间土地肥沃而缺水。若开凿河渠，引水灌溉并通漕运，令淮北屯二万人、淮南屯三万人，十二分休，常有四万人且田且守，六七年间可积谷三千万斛于淮上。`,
        options: [
          { id: 'da', label: '尽从其议，穿渠三百里', effects: [`钱 −${a}，粮 −${g}`, '永久：粮 +8%，境外转运粮耗 −20%'], disabled: poor(st, f, a, g) },
          { id: 'xiao', label: '先开汝南一段试行', effects: [`钱 −${Math.round(a / 3)}`, '永久：粮 +3%'], disabled: poor(st, f, Math.round(a / 3)) },
          { id: 'bu', label: '淮上为用兵之地，不宜久役', effects: ['无事'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const a = Number(ev.data?.a), g = Number(ev.data?.g), F = st.facs[f];
      if (opt === 'da') { pay(st, f, a, g); addBuff(st, F, 'lt_huai', '淮上屯田', { grain: 0.08, abroad: -0.2 }); } else if (opt === 'xiao') { pay(st, f, Math.round(a / 3)); addBuff(st, F, 'lt_huai', '淮上屯田', { grain: 0.03 }); }
    },
  }),
  late({
    id: 'lt_yinhu',
    who: me,
    when: (st, f) => ripe(st, f, 214) && lord(st, f) && rand(st) < 0.25,
    make: (st, f) => {
      const a = M(st, f, 1.2), w = aide(st, f, 'pol');
      return {
        title: '隐户', portrait: w?.name ?? lordOf(st, f), data: { a },
        body: `十年之间，户籍总数未见增长，城外田地却逐年扩大。${w ? `${w.name}查得实情：` : '有司查得实情：'}大姓荫庇佃客成百上千户，不纳租调，不服徭役，县令无从查核。`,
        options: [
          { id: 'cha', label: '度田括户，全面清查', effects: [`钱 +${a}`, '永久：钱 +5%，兵源 +5%', '豪强好感 −30，各郡民心 −3'] },
          { id: 'xian', label: '限制荫客户数，余者归籍', effects: [`钱 +${Math.round(a / 2)}`, '永久：钱 +2%', '豪强好感 −10'] },
          { id: 'ren', label: '不予深究', effects: ['豪强好感 +15', '士族好感 +5'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const a = Number(ev.data?.a), F = st.facs[f];
      if (opt === 'cha') { F.coin += a; addBuff(st, F, 'lt_yinhu', '括户', { coin: 0.05, man: 0.05 }); est(st, f, 'haoqiang', -30); all(st, f, -3); } else if (opt === 'xian') { F.coin += Math.round(a / 2); addBuff(st, F, 'lt_yinhu', '限客', { coin: 0.02 }); est(st, f, 'haoqiang', -10); } else { est(st, f, 'haoqiang', 15); est(st, f, 'shizu', 5); }
    },
  }),
  late({
    id: 'lt_fenglu',
    who: me,
    when: (st, f) => ripe(st, f, 218) && lord(st, f, 20) && rand(st) < 0.25,
    make: (st, f) => ({
      title: '吏俸', portrait: aide(st, f, 'pol')?.name ?? lordOf(st, f),
      body: '军兴以来，百官俸禄屡减，现仅为旧制五分之一。郡县小吏不足以养家，多借过关、量租、递状等事向百姓索取。有人上书，认为吏不廉平的原因在于俸禄过薄。',
      options: [
        { id: 'zeng', label: '增加吏俸，恢复旧制之半', effects: ['二十季内：钱 −6%，民心 +5，人物忠诚 +5'] },
        { id: 'cha', label: '俸禄不变，遣使按察贪墨', effects: ['二十季内：民心 +2', '士族好感 −8，部下忠诚 −2'] },
        { id: 'zan', label: '战事未平，暂缓办理', effects: ['各郡民心 −4', '二十季内：钱 +3%'] },
      ],
    }),
    apply: (st, f, opt) => {
      const F = st.facs[f];
      if (opt === 'zeng') addBuff(st, F, 'lt_feng', '增吏俸', { coin: -0.06, order: 5, loyalty: 5 }, 20);
      else if (opt === 'cha') { addBuff(st, F, 'lt_feng', '按察贪墨', { order: 2 }, 20); est(st, f, 'shizu', -8); loyal(st, f, -2); } else { all(st, f, -4); addBuff(st, F, 'lt_feng', '薄俸', { coin: 0.03 }, 20); }
    },
  }),
  late({
    id: 'lt_dayi', repeat: true, gap: 36,
    who: me,
    when: (st, f) => ripe(st, f, 208) && lord(st, f, 6) && rand(st) < 0.14,
    make: (st, f) => {
      const cs = countiesOf(st, f).filter((c) => c.kind === 'seat'), c = cs[Math.floor(rand(st) * cs.length)], a = M(st, f, 0.8), g = G(st, f, 0.5), k = plagueK(st, f), n1 = Math.round(k * 10) / 10, n2 = Math.round(k * 20) / 10, w = Math.round(k * 10);
      return {
        title: '大疫', portrait: '疫', data: { z: c.zhou, a, g, n1, n2, w },
        body: `${c.zhou}大疫流行，死者众多，有合门而绝者，有举族而亡者。患者多为贫民，军营亦出现疫情。`,
        options: [
          { id: 'yi', label: '发放医药，掩埋死者', effects: [`钱 −${a}`, `${c.zhou}各郡人口 −${n1}，民心 +6`, '大义 +2'], disabled: poor(st, f, a) },
          { id: 'liang', label: '开仓为病者供粥', effects: [`粮 −${g}`, `${c.zhou}各郡人口 −${n1}，民心 +4`], disabled: poor(st, f, 0, g) },
          { id: 'bi', label: '封闭关道，阻止蔓延', effects: [`${c.zhou}各郡人口 −${n2}，民心 −12`, `在彼诸军兵力 −${w}%`] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const z = String(ev.data?.z), cs = countiesOf(st, f).filter((c) => c.zhou === z);
      const die = (n: number) => { for (const c of cs) if (c.kind === 'seat') c.pop = Math.max(1, c.pop - n); };
      const n1 = Number(ev.data?.n1 ?? 1), n2 = Number(ev.data?.n2 ?? 2), w = Number(ev.data?.w ?? 10) / 100;
      if (opt === 'yi') { pay(st, f, Number(ev.data?.a)); die(n1); order(cs, 6); legit(st, f, 2); tally(st, 'relief'); } else if (opt === 'liang') { pay(st, f, 0, Number(ev.data?.g)); die(n1); order(cs, 4); tally(st, 'relief'); } else { die(n2); order(cs, -12); for (const a of armiesOf(st, f)) if (county(st, a.loc).zhou === z) hurtPct(a, w); }
      log(st, `${z}大疫`);
    },
  }),
  late({
    id: 'lt_shuihuan', repeat: true, gap: 32,
    who: me,
    when: (st, f) => ripe(st, f, 208) && lord(st, f, 8) && (st.turn - 1) % 4 >= 1 && countiesOf(st, f).some((c) => c.kind === 'seat' && c.tiles.some((t) => t.t === 'river')) && rand(st) < 0.14,
    make: (st, f) => {
      const cs = countiesOf(st, f).filter((c) => c.kind === 'seat' && c.tiles.some((t) => t.t === 'river')), c = cs[Math.floor(rand(st) * cs.length)], a = M(st, f, 0.7), g = G(st, f, 0.4);
      return {
        title: '河水决溢', portrait: '水', data: { c: c.id, a, g },
        body: `霖雨连月，河水夜间决堤，${c.name}城外尽成泽国，灾民避于屋顶。郡守已派官船救援，并上书请示是否修筑堤防、免除租调。`,
        options: [
          { id: 'di', label: '赈济灾民，大筑堤防', effects: [`钱 −${a}，粮 −${g}`, `${c.name}民心 +15`, '此地河堤既成，人口上限 +2'], disabled: poor(st, f, a, g) },
          { id: 'mian', label: '免今年租调', effects: [`粮 −${g}`, `${c.name}人口 −1，民心 +8`], disabled: poor(st, f, 0, g) },
          { id: 'xi', label: '徙灾民至他郡就食', effects: [`${c.name}人口 −3，民心 −8`, '治所人口 +1'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const c = county(st, String(ev.data?.c)), a = Number(ev.data?.a), g = Number(ev.data?.g);
      if (opt === 'di') { pay(st, f, a, g); order([c], 15); c.housing += 2; tally(st, 'relief'); } else if (opt === 'mian') { pay(st, f, 0, g); c.pop = Math.max(1, c.pop - 1); order([c], 8); tally(st, 'relief'); } else { c.pop = Math.max(1, c.pop - 3); order([c], -8); county(st, st.facs[f].capital).pop += 1; }
    },
  }),
  late({
    id: 'lt_rishi', repeat: true, gap: 40,
    who: me,
    when: (st, f) => yr(st) >= 200 && lord(st, f) && st.facs[f].rank >= 1 && rand(st) < 0.1,
    make: (st, f) => {
      const w = aide(st, f, 'pol');
      return {
        title: '日有食之', portrait: '日', data: { w: w?.id ?? '' },
        body: '正月朔，日食既。百官素服避殿，太史奏称天有所谴，须有人承担其咎。旧制以天地灾异策免三公；亦有人主张阴阳之变自有常数，与人事无关。',
        options: [
          { id: 'zui', label: '下诏罪己，令百官直言得失', effects: ['大义 +6，民心 +3', '名望 −6'] },
          { id: 'ce', label: '依旧制策免大臣', effects: [w ? `${w.name}去职，忠诚 −25` : '部下忠诚 −3', '名望 +5'] },
          { id: 'suan', label: '视为常数，命太史推算其期', effects: [`学 +${60 + 20 * st.facs[f].rank}`, '大义 −3'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      if (opt === 'zui') { legit(st, f, 6); all(st, f, 3); fame(st, f, -6); return; }
      if (opt === 'ce') { const w = char(st, String(ev.data?.w)); fame(st, f, 5); if (w) { vacate(st, w.id); w.loyalty = Math.max(0, w.loyalty - 25); tale(st, w, '因日食策免'); } else loyal(st, f, -3); return; }
      st.facs[f].sci += 60 + 20 * st.facs[f].rank; legit(st, f, -3);
    },
  }),
  late({
    id: 'lt_yanbing',
    who: me,
    when: (st, f) => ripe(st, f, 215) && lord(st, f) && enemiesOf(st, f).some((e) => !isTribe(e)) && (st.facs[f].exhaustion > 12 || tallyOf(st, 'lossMe') > 60) && rand(st) < 0.35,
    make: (st, f) => ({
      title: '白骨蔽野', portrait: lordOf(st, f),
      body: '连年征战，兵源枯竭，募兵者称一里之中难觅三名丁男。营中厌战情绪蔓延，夜间常有人唱挽歌，督军禁而不止。',
      options: [
        { id: 'xiu', label: '息兵三年，与民休息', effects: ['十二季内：民心 +6，人口增长 +25%，进攻战力 −10%', '厌战清零'] },
        { id: 'xu', label: '优恤阵亡者家属，继续用兵', effects: [`钱 −${M(st, f, 1)}`, '厌战减半，全军士气 +10'], disabled: poor(st, f, M(st, f, 1)) },
        { id: 'zhan', label: '集中兵力，速定全局', effects: ['八季内：进攻战力 +10%，征兵花钱 −20%', '厌战 +6，民心 −5'] },
      ],
    }),
    apply: (st, f, opt) => {
      const F = st.facs[f];
      if (opt === 'xiu') { addBuff(st, F, 'lt_xiu', '与民更始', { order: 6, growth: 0.25, att: -0.1 }, 12); F.exhaustion = 0; } else if (opt === 'xu') { pay(st, f, M(st, f, 1)); F.exhaustion /= 2; cheer(st, f, 10); } else { addBuff(st, F, 'lt_xiu', '速定全局', { att: 0.1, recruit: -0.2 }, 8); F.exhaustion += 6; all(st, f, -5); }
    },
  }),
  // ———————— 朝堂 ————————
  late({
    id: 'lt_fuhua',
    who: me,
    when: (st, f) => ripe(st, f, 222) && lord(st, f) && rand(st) < 0.3,
    make: (st, f) => ({
      title: '浮华交会', portrait: aide(st, f, 'wit')?.name ?? lordOf(st, f),
      body: '京师贵游子弟结为朋党，互相标榜，有“四聪”“八达”“三豫”之称，以清谈相尚。其品评流传京师，已影响吏部选官。',
      options: [
        { id: 'chu', label: '罢免官职，予以禁锢', effects: ['士族好感 −15', '各郡民心 +3，部下忠诚 +3'] },
        { id: 'yong', label: '试以吏事，能者留用', effects: ['得一位年轻才俊', '士族好感 +5'] },
        { id: 'ren', label: '不加干预', effects: ['名望 +5，学 +60', '大义 −3'] },
      ],
    }),
    apply: (st, f, opt) => {
      if (opt === 'chu') { est(st, f, 'shizu', -15); all(st, f, 3); loyal(st, f, 3); } else if (opt === 'yong') { const c = genChar(st, f, { age: 23 }); c.wit = 15; c.pol = 14; c.note = '贵游少年，试以吏事而能'; est(st, f, 'shizu', 5); log(st, `${c.name}以才见用`); } else { fame(st, f, 5); st.facs[f].sci += 60; legit(st, f, -3); }
    },
  }),
  late({
    id: 'lt_xiaoshi',
    who: me,
    when: (st, f) => ripe(st, f, 215) && lord(st, f) && men(st, f).length >= 8 && rand(st) < 0.25,
    make: (st, f) => {
      const a = M(st, f, 0.8), v = men(st, f).sort((x, y) => y.pol - x.pol)[1];
      return {
        title: '校事', portrait: v?.name ?? lordOf(st, f), data: { a, v: v?.id ?? '' },
        body: `校事一职专察官府隐事，初设时揭发贪墨数起；其后上察宫庙，下摄众司，细微之事亦加举劾。${v ? `近日控告${v.name}私取官布三万缗，下狱审查半月，方知系小吏冒领。` : '近日控告一名大臣私取官布，下狱审查半月，方知系小吏冒领。'}百官多有怨言。`,
        options: [
          { id: 'zhu', label: '收捕校事，斩之以谢百官', effects: ['部下忠诚 +8，大义 +4'] },
          { id: 'xian', label: '保留其官，削减其权', effects: ['部下忠诚 +3', '二十季内：钱 +2%'] },
          { id: 'zhong', label: '维持现制', effects: [`钱 +${a}`, '二十季内：计策胜算 +10%，民心 −3', '部下忠诚 −8'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const F = st.facs[f];
      if (opt === 'zhu') { loyal(st, f, 8); legit(st, f, 4); } else if (opt === 'xian') { loyal(st, f, 3); addBuff(st, F, 'lt_xiaoshi', '校事', { coin: 0.02 }, 20); } else { F.coin += Number(ev.data?.a); addBuff(st, F, 'lt_xiaoshi', '校事横行', { scheme: 0.1, order: -3 }, 20); loyal(st, f, -8); tally(st, 'bao'); }
    },
  }),
  late({
    id: 'lt_zongshi',
    who: me,
    when: (st, f) => ripe(st, f, 212) && lord(st, f) && st.facs[f].rank >= 2 && rand(st) < 0.35,
    make: (st, f) => {
      const R = ruler(st, f), kin = men(st, f).filter((c) => R && (c.father === R.id || (R.father && c.father === R.father)))[0];
      return {
        title: '宗室之议', portrait: kin?.name ?? lordOf(st, f), data: { k: kin?.id ?? '' },
        body: `群臣议论宗室制度。一说以周封同姓而享国八百年、秦废诸侯而二世亡为据，主张分封；一说以七国之乱为鉴，主张抑制。${kin ? `${kin.name}在列，未发表意见。` : '诸王与公子在列，均未发表意见。'}此议将影响后世的权力格局。`,
        options: [
          { id: 'feng', label: '分封诸王，使拥兵藩卫', effects: ['永久：守防战力 +5%，钱 −4%', '宗室忠诚 +20', '日后权臣难起，诸王却可能相争'] },
          { id: 'jin', label: '仅给封号，设监国防范', effects: ['永久：钱 +3%', '宗室忠诚 −20', '诸王不能为乱，权臣亦难受制约'] },
          { id: 'fu', label: '择贤者入朝辅政', effects: ['宗室忠诚 +10，部下忠诚 −2', '大义 +3'] },
        ],
      };
    },
    apply: (st, f, opt) => {
      const F = st.facs[f], R = ruler(st, f), isKin = (c: Character) => !!R && (c.father === R.id || (!!R.father && c.father === R.father) || c.note === '宗亲');
      st.flags.lt_zong = opt;
      if (opt === 'feng') { addBuff(st, F, 'lt_zong', '诸王藩卫', { def: 0.05, coin: -0.04 }); loyal(st, f, 20, isKin); } else if (opt === 'jin') { addBuff(st, F, 'lt_zong', '监国防王', { coin: 0.03 }); loyal(st, f, -20, isKin); } else { loyal(st, f, 10, isKin); loyal(st, f, -2, (c) => !isKin(c)); legit(st, f, 3); }
    },
  }),
  late({
    id: 'lt_zhuwang',
    who: me,
    when: (st, f) => st.flags.lt_zong === 'feng' && lord(st, f, 15) && cd(st, 'lt_zongshi', 24) && rand(st) < 0.15,
    make: (st, f) => {
      const a = M(st, f, 1);
      return {
        title: '诸王争道', portrait: lordOf(st, f), data: { a },
        body: '两位诸侯王争夺一处盐池，各发国中之兵，对峙十日，均称奉诏守土。朝廷遣使调解未果。',
        options: [
          { id: 'tui', label: '推恩：令诸王分国与众子弟', effects: ['永久：民心 +2', '大义 +2，藩卫之利消去'] },
          { id: 'fa', label: '夺其封户，召还京师', effects: ['大义 −4，部下忠诚 −3', '藩卫之利消去，国入归于朝廷：钱 +3%'] },
          { id: 'ci', label: '分别赏赐，各给盐池一处', effects: [`钱 −${a}`, '双方均不满意，但未再动兵'], disabled: poor(st, f, a) },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const F = st.facs[f];
      if (opt === 'ci') { pay(st, f, Number(ev.data?.a)); return; }
      if (opt === 'tui') { addBuff(st, F, 'lt_zong', '推恩诸侯', { order: 2 }); legit(st, f, 2); } else { addBuff(st, F, 'lt_zong', '收诸王国', { coin: 0.03 }); legit(st, f, -4); loyal(st, f, -3); }
      st.flags.lt_zong = 'tui';
    },
  }),
  late({
    id: 'lt_quanchen', repeat: true, gap: 60,
    who: me,
    when: (st, f) => ripe(st, f, 212) && lord(st, f) && !!mighty(st, f) && rand(st) < (st.flags.lt_zong === 'jin' ? 0.22 : st.flags.lt_zong === 'feng' ? 0.05 : 0.12),
    make: (st, f) => {
      const c = mighty(st, f)!, R = ruler(st, f)!, p = clamp(0.35 + (R.wit + R.pol - 20) * 0.03 + (st.facs[f].legit - 50) / 200 - (c.wit - 14) * 0.03, 0.2, 0.85);
      return {
        title: '权倾朝野', portrait: c.name, data: { c: c.id, p },
        body: `${c.name}专权日甚：奏事公文先送其府，再送宫中；入朝不趋，剑履上殿，门生故吏遍布台阁。有人密奏：“政由彼氏，祭则寡人，主上独不虑乎？”`,
        options: [
          { id: 'jia', label: '加殊礼以安其心', effects: [`${c.name}忠诚 +20`, '大义 −6，名望 −8', '隐患仍在'] },
          { id: 'ming', label: '名为升迁，实夺兵权', effects: [`${c.name}忠诚 −20，解除一切职事`, '部下忠诚 −2'] },
          { id: 'zhu', label: '于殿中设伏，趁朝会收捕', effects: [`${cheng(p)}把握：${c.name}伏诛，大义 −3，朝堂肃然`, '若失败，其人将反'] },
          { id: 'ren', label: '暂作隐忍，以待时机', effects: ['大义 −2', `${c.name}年事渐高`] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const c = char(st, String(ev.data?.c));
      if (!c || c.fac !== f || c.status !== 'active') return;
      if (opt === 'jia') { c.loyalty = Math.min(100, c.loyalty + 20); legit(st, f, -6); fame(st, f, -8); return; }
      if (opt === 'ming') { vacate(st, c.id); c.loyalty = Math.max(0, c.loyalty - 20); loyal(st, f, -2, (x) => x !== c); return; }
      if (opt === 'ren') { legit(st, f, -2); return; }
      if (rand(st) < Number(ev.data?.p)) { kill(st, c, '伏诛', false, f); legit(st, f, -3); loyal(st, f, 4); return; }
      const x = revolt(st, f, c.id, 12);
      legit(st, f, -4); loyal(st, f, -6);
      log(st, x ? `${c.name}夜走出都，举兵以清君侧为名` : `${c.name}脱身而走`);
      if (!x && c.status === 'active' && c.fac === f) moveChar(st, c.id, 'free');
    },
  }),
  late({
    id: 'lt_bianjiang', repeat: true, gap: 32,
    who: (st) => { const p = st.player; if (lord(st, p, 30) && restless(st, p)) return p; const h = Object.keys(st.facs).filter((f) => f !== p && lord(st, f, 45) && !!restless(st, f)); return h[0] ?? null; },
    when: (st, f) => yr(st) >= 205 && rand(st) < (f === st.player ? 0.16 : 0.05),
    make: (st, f) => {
      const c = restless(st, f)!, arm = st.armies.find((a) => a.gen === c.id), at = arm ? county(st, arm.loc) : st.counties.find((x) => x.governor === c.id)!, a = M(st, f, 0.8), p = clamp(0.75 - c.loyalty / 120, 0.15, 0.75);
      return {
        title: '边将拥兵', portrait: c.name, data: { c: c.id, a, p },
        body: `${c.name}镇守${at.name}多年，恩信著于军中，近来修城积谷，并将家眷自京师迁出。告发其谋反的密报与其本人辩白的文书同日送达。`,
        options: [
          { id: 'zheng', label: '征召入朝，任为司空', effects: [`${cheng(1 - p)}把握：他奉诏而来，忠诚 +5`, '若失败，其人举兵，诸城随之叛离'] },
          { id: 'ci', label: '加官厚赐，遣其子还镇', effects: [`钱 −${a}`, `${c.name}忠诚 +18`], disabled: poor(st, f, a) },
          { id: 'jian', label: '遣监军分其兵', effects: [`${c.name}所部减三成，归于京师`, `${c.name}忠诚 −12`] },
          { id: 'xi', label: '遣轻骑兼程，突入其营', effects: ['六成把握：夺其兵权，不战而定，名望 +6', '若失败，其人必反，且已有防备'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const c = char(st, String(ev.data?.c));
      if (!c || c.fac !== f || c.status !== 'active') return;
      const go = () => { const x = revolt(st, f, c.id); if (x) { log(st, `${c.name}据${county(st, st.facs[x].capital).name}而叛`); if (f === st.player) st.pending.push({ id: 'n' + st.nextId++, def: 'notice', title: '连城而叛', portrait: c.name, body: `${c.name}杀监军，焚诏书，传檄旁郡，${countiesOf(st, x).length}城响应。檄文以“清君侧”为名，实已自立。`, options: [{ id: 'ok', label: '发兵讨之', effects: [`与${facName(st, x)}交战`] }] }); } };
      if (opt === 'zheng') { if (rand(st) < Number(ev.data?.p)) go(); else { vacate(st, c.id); c.loyalty = Math.min(100, c.loyalty + 5); log(st, `${c.name}奉诏入朝`); } return; }
      if (opt === 'ci') { pay(st, f, Number(ev.data?.a)); c.loyalty = Math.min(100, c.loyalty + 18); return; }
      if (opt === 'jian') { const a = st.armies.find((x) => x.gen === c.id); if (a) { st.facs[f].manpower += size(a) * 0.3; hurtPct(a, 0.3); } c.loyalty = Math.max(0, c.loyalty - 12); return; }
      if (rand(st) < 0.6) { vacate(st, c.id); fame(st, f, 6); c.loyalty = Math.max(0, c.loyalty - 10); log(st, `轻骑突入，夺${c.name}兵权`); } else go();
    },
    ai: (st) => (rand(st) < 0.6 ? 'zheng' : 'ci'),
  }),
  late({
    id: 'lt_zhongzheng',
    who: me,
    when: (st, f) => ripe(st, f, 227) && lord(st, f) && rand(st) < 0.25,
    make: (st, f) => ({
      title: '上品无寒门', portrait: aide(st, f, 'wit')?.name ?? lordOf(st, f),
      body: '各郡中正品第人物，初据乡里清议，后据父祖官位，如今仅看门第。有寒门书生徒步千里投递文章，众人称善，仍被列为下品。',
      options: [
        { id: 'ba', label: '罢中正，州郡各举孝廉秀才', effects: ['士族好感 −25', '得两位寒门之士', '永久：征辟花费 −10%'] },
        { id: 'he', label: '中正须具行状，妄举者同坐', effects: ['士族好感 −8', '得一位寒门之士'] },
        { id: 'reng', label: '沿用旧制', effects: ['士族好感 +15', '永久：学 +3%'] },
      ],
    }),
    apply: (st, f, opt) => {
      const F = st.facs[f];
      const han = () => { const c = genChar(st, f, { age: 26 }); c.pol = 14; c.wit = 14; c.loyalty = 80; c.note = '寒门书生，徒步投卷'; log(st, `${c.name}以寒门得用`); };
      if (opt === 'ba') { est(st, f, 'shizu', -25); han(); han(); addBuff(st, F, 'lt_zhong', '乡举里选', { charCost: -0.1 }); } else if (opt === 'he') { est(st, f, 'shizu', -8); han(); } else { est(st, f, 'shizu', 15); addBuff(st, F, 'lt_zhong', '门第家学', { sci: 0.03 }); }
    },
  }),
  late({
    id: 'lt_qihai', repeat: true, gap: 24,
    who: me,
    when: (st, f) => yr(st) >= 200 && lord(st, f, 6) && !!oldest(st, f) && rand(st) < 0.14,
    make: (st, f) => {
      const c = oldest(st, f)!, n = ageOf(st, c);
      return {
        title: '乞骸骨', portrait: c.name, data: { c: c.id },
        body: `${c.name}今年${n}岁，上表请求致仕：“臣齿发俱落，拜起须人，恐一旦填沟壑，负国厚恩。”其人历仕多年，朝中旧臣已所余无几。`,
        options: [
          { id: 'zhang', label: '不许，赐几杖，朝会不拜', effects: [`${c.name}忠诚 +15，仍在朝中`, '部下忠诚 +2'] },
          { id: 'gui', label: '准其致仕，百官设宴送行', effects: [`${c.name}荣归故里`, '大义 +3，部下忠诚 +3'] },
          { id: 'wen', label: '临别，询问继任人选', effects: [`${c.name}荣归故里`, '举荐一人，才能相当'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const c = char(st, String(ev.data?.c));
      if (!c || c.fac !== f || c.status !== 'active') return;
      if (opt === 'zhang') { c.loyalty = Math.min(100, c.loyalty + 15); loyal(st, f, 2, (x) => x !== c); return; }
      tale(st, c, '致仕还乡');
      const top = Math.max(c.pol, c.wit);
      retire(st, c);
      if (opt === 'gui') { legit(st, f, 3); loyal(st, f, 3); return; }
      const g = genChar(st, f, { age: 30 }); g.pol = Math.min(18, Math.max(12, c.pol)); g.wit = Math.min(18, Math.max(12, c.wit)); g.loyalty = 78; g.note = `${c.name}临去所荐`; if (top > 16) g.lead = Math.max(g.lead, 11);
      log(st, `${c.name}荐${g.name}自代`);
    },
  }),
  late({
    id: 'lt_peixiang',
    who: me,
    when: (st, f) => ripe(st, f, 224) && lord(st, f) && st.facs[f].rank >= 2 && rand(st) < 0.3,
    make: (st, f) => {
      const a = M(st, f, 0.6);
      return {
        title: '功臣配飨', portrait: lordOf(st, f), data: { a },
        body: '太常奏请确定功臣配飨太庙的名次，名单包括先登陷阵、运筹帷幄与转漕军粮者。其中近半已经阵亡，葬地不详。',
        options: [
          { id: 'miao', label: '图其形于庙，四时配飨', effects: [`钱 −${a}`, '大义 +4，名望 +6，部下忠诚 +6'], disabled: poor(st, f, a) },
          { id: 'sun', label: '录用其子孙，各授一官', effects: ['得两位功臣之后', '将门好感 +10'] },
          { id: 'gu', label: '遣使四方，收葬遗骸', effects: [`钱 −${Math.round(a / 2)}`, '各郡民心 +4，全军士气 +8'], disabled: poor(st, f, Math.round(a / 2)) },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const a = Number(ev.data?.a);
      if (opt === 'miao') { pay(st, f, a); legit(st, f, 4); fame(st, f, 6); loyal(st, f, 6); } else if (opt === 'sun') { for (let i = 0; i < 2; i++) { const c = genChar(st, f, { age: 21 }); c.lead = 13; c.war = 13; c.loyalty = 85; c.note = '死事功臣之后'; } est(st, f, 'jiangmen', 10); } else { pay(st, f, Math.round(a / 2)); all(st, f, 4); cheer(st, f, 8); }
    },
  }),
  late({
    id: 'lt_shiguan',
    who: me,
    when: (st, f) => ripe(st, f, 214) && lord(st, f) && (tallyOf(st, 'bao') >= 6 || tallyOf(st, 'jian') >= 1 || tallyOf(st, 'nujian') >= 1) && rand(st) < 0.4,
    make: (st, f) => ({
      title: '史笔', portrait: lordOf(st, f),
      body: '史官的草稿如实记载早年数件不光彩之事，时日俱全，未加褒贬。史官拒绝修改，称改后之史将无人采信。',
      options: [
        { id: 'zhi', label: '不改一字，原稿发还', effects: ['大义 +6', '后世得见其真'] },
        { id: 'hui', label: '以避讳为由，略作修改', effects: ['名望 +8，大义 −4', '后世未必信'] },
        { id: 'sha', label: '焚毁草稿，另择史官', effects: ['名望 +3，大义 −10，部下忠诚 −5', '起居注另有副本存世'] },
      ],
    }),
    apply: (st, f, opt) => {
      st.flags.lt_shi = opt;
      if (opt === 'zhi') legit(st, f, 6); else if (opt === 'hui') { fame(st, f, 8); legit(st, f, -4); } else { fame(st, f, 3); legit(st, f, -10); loyal(st, f, -5); }
    },
  }),
  late({
    id: 'lt_youlie',
    who: me,
    when: (st, f) => { const R = ruler(st, f); return yr(st) >= 200 && lord(st, f, 6) && !!R && ageOf(st, R) < 32 && tallyOf(st, 'rulers') >= 1 && rand(st) < 0.3; },
    make: (st, f) => {
      const R = ruler(st, f)!, w = aide(st, f, 'pol');
      return {
        title: '夜猎', portrait: R.name, data: { w: w?.id ?? '' },
        body: `${R.name}年少嗣位，喜好弓马，昨夜率数十骑出北门射虎，天明方归。${w ? `${w.name}拦马进谏，认为先君百战而得此土，君主不宜以身涉险。` : '有老臣拦马进谏，认为先君百战而得此土，君主不宜以身涉险。'}`,
        options: [
          { id: 'cong', label: '采纳其言，焚毁猎具', effects: ['大义 +4，部下忠诚 +4', `${R.name}政 +1`] },
          { id: 'jun', label: '停止游猎，改行讲武', effects: ['全军士气 +10', `${R.name}统 +1`] },
          { id: 'bu', label: '绕道而过', effects: [`${R.name}武 +1`, '部下忠诚 −5'] },
        ],
      };
    },
    apply: (st, f, opt) => {
      const R = ruler(st, f); if (!R) return;
      if (opt === 'cong') { legit(st, f, 4); loyal(st, f, 4); R.pol += 1; } else if (opt === 'jun') { cheer(st, f, 10); R.lead += 1; } else { R.war += 1; loyal(st, f, -5); }
    },
  }),
  // ———————— 新附与边塞 ————————
  late({
    id: 'lt_yimin',
    who: me,
    when: (st, f) => yr(st) >= 200 && lord(st, f, 20) && countiesOf(st, f).filter((c) => c.core !== f).length >= 25 && rand(st) < 0.25,
    make: (st, f) => {
      const L = countiesOf(st, f).filter((c) => c.core !== f && c.kind === 'seat').sort((a, b) => a.order - b.order), c = L[0] ?? countiesOf(st, f)[0], a = M(st, f, 0.6);
      return {
        title: '遗民', portrait: best(st, f, 'pol')?.name ?? lordOf(st, f), data: { z: c.zhou, a },
        body: `${c.zhou}父老每逢年节仍私祭旧主，沿用旧时年号，${c.name}尤甚。郡吏多次查禁无效。`,
        options: [
          { id: 'ci', label: '准其立祠，春秋由官府供给祭品', effects: [`钱 −${a}`, `${c.zhou}各郡民心 +12，视同故地`, '大义 +3'], disabled: poor(st, f, a) },
          { id: 'yong', label: '起用旧吏，参与治理', effects: [`${c.zhou}各郡民心 +8`, '得一位当地旧吏'] },
          { id: 'xi', label: '迁大姓三千家至京师', effects: [`${c.zhou}各郡民心 −10，治所人口 +2`, '十二季后私祭绝迹'] },
          { id: 'jin', label: '禁止私祭，犯者连坐', effects: [`${c.zhou}各郡民心 −15`, `钱 +${a}`] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const z = String(ev.data?.z), a = Number(ev.data?.a), cs = countiesOf(st, f).filter((c) => c.zhou === z);
      if (opt === 'ci') { pay(st, f, a); order(cs, 12); for (const c of cs) c.core = f; legit(st, f, 3); } else if (opt === 'yong') { order(cs, 8); const c = genChar(st, f, { age: 40 }); c.pol = 14; c.note = `${z}旧吏`; } else if (opt === 'xi') { order(cs, -10); county(st, st.facs[f].capital).pop += 2; } else { order(cs, -15); st.facs[f].coin += a; tally(st, 'bao'); }
    },
  }),
  late({
    id: 'lt_xirong',
    who: me,
    when: (st, f) => ripe(st, f, 221) && lord(st, f, 18) && !!inland(st, f) && rand(st) < 0.25,
    make: (st, f) => {
      const t = inland(st, f)!, w = aide(st, f, 'wit');
      return {
        title: '徙戎之议', portrait: w?.name ?? lordOf(st, f), data: { t },
        body: `${facName(st, t)}内附日久，与编户杂居，一位单于之下部众已逾万落。${w ? `${w.name}上言：` : '有大臣上言：'}此众聚居腹心之地，一旦有变难以控制，宜渐次迁出塞外。`,
        options: [
          { id: 'fen', label: '分其国为数部，各置帅，设司马监之', effects: [`${facName(st, t)}好感 −10`, '永久：骑兵战力 +5%'] },
          { id: 'xi', label: '迁往塞外，给粮一年', effects: [`粮 −${G(st, f, 0.6)}`, '边郡民心 +8', '四成会反'], disabled: poor(st, f, 0, G(st, f, 0.6)) },
          { id: 'bian', label: '编入户籍，与汉民同等', effects: [`${facName(st, t)}好感 +20`, '兵员 +8，士族好感 −10'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const t = String(ev.data?.t), r = rel(st, f, t), F = st.facs[f];
      if (opt === 'fen') { r.opinion = Math.max(-100, r.opinion - 10); addBuff(st, F, 'lt_rong', '分部置帅', { cav: 0.05 }); return; }
      if (opt === 'bian') { r.opinion = Math.min(100, r.opinion + 20); F.manpower += 8; est(st, f, 'shizu', -10); return; }
      pay(st, f, 0, G(st, f, 0.6)); order(countiesOf(st, f).filter((c) => ['并州', '凉州', '幽州'].includes(c.zhou)), 8);
      if (rand(st) < 0.4) { r.opinion = -60; makeWar(st, t, f); log(st, `${facName(st, t)}不肯徙，举众而反`); }
    },
  }),
  late({
    id: 'lt_yanglu',
    who: me,
    when: (st, f) => ripe(st, f, 219) && !!foeAcross(st, f) && !!largest(st, f) && rand(st) < 0.3,
    make: (st, f) => {
      const e = foeAcross(st, f)!, a = st.armies.filter((x) => x.fac === f && x.gen).sort((x, y) => size(y) - size(x))[0], g = char(st, a?.gen) ?? best(st, f, 'lead'), h = best(st, e, 'lead');
      return {
        title: '酒与药', portrait: g?.name ?? lordOf(st, f), with: h?.name, data: { e, g: g?.id ?? '' },
        body: g && h
          ? `${g.name}与${h.name}在边境对峙，双方约束士卒，互还猎物，以绢抵偿误割的谷物。近日${h.name}患病，${g.name}赠药，对方服用不疑。边境已数年无战事。`
          : '两国边将在边境对峙，双方约束士卒，互还猎物，以绢抵偿误割的谷物。边境已数年无战事。',
        options: [
          { id: 'cong', label: '准其所为，维持边境安定', effects: [`与${facName(st, e)}好感 +20`, '边郡民心 +8'] },
          { id: 'xi', label: '乘其不备，择日进攻', effects: ['八季内：进攻战力 +12%', `与${facName(st, e)}好感 −40，大义 −8`] },
          { id: 'jie', label: '下书切责，禁止私交敌国', effects: [g ? `${g.name}忠诚 −15` : '部下忠诚 −2', '大义 +1'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const e = String(ev.data?.e), r = rel(st, f, e), g = char(st, String(ev.data?.g));
      const edge = countiesOf(st, f).filter((c) => neighbors(c.id).some((n) => county(st, n).owner === e));
      if (opt === 'cong') { r.opinion = Math.min(100, r.opinion + 20); order(edge, 8); if (g) tale(st, g, '与敌将对境相敬'); } else if (opt === 'xi') { addBuff(st, st.facs[f], 'lt_xi', '乘其不备', { att: 0.12 }, 8); r.opinion = Math.max(-100, r.opinion - 40); legit(st, f, -8); } else { if (g) g.loyalty = Math.max(0, g.loyalty - 15); else loyal(st, f, -2); legit(st, f, 1); }
    },
  }),
  late({
    id: 'lt_anle',
    who: me,
    when: (st, f) => yr(st) >= 200 && lord(st, f, 6) && !!fallen(st, f) && rand(st) < 0.25,
    make: (st, f) => {
      const c = fallen(st, f)!, o = Object.values(st.facs).find((x) => !x.alive && x.ruler === c.id)!;
      return {
        title: '归降之君', portrait: c.name, data: { c: c.id },
        body: `宴席上演奏${o.name}旧地乐曲，随从旧臣多有感怀，${c.name}神色如常。问及是否思念故国，答称安居于此，不再思念。`,
        options: [
          { id: 'xiao', label: '待之如常，继续宴饮', effects: [`${c.name}忠诚 +15`, '名望 +4'] },
          { id: 'yi', label: '暗中留意其言行', effects: [`${c.name}忠诚 −20，并受监视`, '计策胜算 +5%（12 季）'] },
          { id: 'tan', label: '命乐工改奏他曲', effects: ['大义 +3', '新附之地民心 +4'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const c = char(st, String(ev.data?.c));
      if (opt === 'xiao') { if (c) c.loyalty = Math.min(100, c.loyalty + 15); fame(st, f, 4); } else if (opt === 'yi') { if (c) c.loyalty = Math.max(0, c.loyalty - 20); addBuff(st, st.facs[f], 'lt_yi', '察言观色', { scheme: 0.05 }, 12); } else { legit(st, f, 3); order(countiesOf(st, f).filter((x) => x.core !== f), 4); }
    },
  }),
  late({
    id: 'lt_faguo',
    who: me,
    when: (st, f) => ripe(st, f, 217) && lord(st, f, 25) && !!target(st, f) && rand(st) < 0.3,
    make: (st, f) => {
      const e = target(st, f)!, g = best(st, f, 'lead'), w = aide(st, f, 'pol'), a = M(st, f, 1.2);
      return {
        title: '伐国之议', portrait: g?.name ?? lordOf(st, f), with: w?.id !== g?.id ? w?.name : undefined, data: { e, a },
        body: g && w && g !== w
          ? `廷议伐${facName(st, e)}。${g.name}主张：“彼主暗臣佞，可一举而定；若更立贤主，虽有百万之众，长江未可窥也。”${w.name}认为兵疲于外，民困于内，所得不足以偿其费。`
          : `廷议伐${facName(st, e)}。主战者认为彼主暗臣佞，可一举而定；主和者认为兵疲于外，民困于内，所得不足以偿其费。`,
        options: [
          { id: 'fa', label: '决策伐之，大治军实', effects: [`钱 −${a}`, `宣称${facName(st, e)}全境，宣战不耗大义`, '十季内：进攻战力 +10%，围城进度 +10%'], disabled: poor(st, f, a) },
          { id: 'xiu', label: '修明内政，以待时机', effects: ['十季内：民心 +4，大义每季 +0.5', '名望 −4'] },
          { id: 'jian', label: '以财离间，暂缓出兵', effects: [`钱 −${Math.round(a / 2)}`, `${facName(st, e)}主将忠诚 −30`], disabled: poor(st, f, Math.round(a / 2)) },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const e = String(ev.data?.e), a = Number(ev.data?.a), F = st.facs[f];
      if (opt === 'fa') { pay(st, f, a); claim(st, f, [...new Set(countiesOf(st, e).map((c) => c.jun))]); addBuff(st, F, 'lt_fa', '伐国', { att: 0.1, siege: 0.1 }, 10); } else if (opt === 'xiu') { addBuff(st, F, 'lt_fa', '修德', { order: 4, legit: 0.5 }, 10); fame(st, f, -4); } else { pay(st, f, Math.round(a / 2)); for (const c of st.chars.filter((x) => x.fac === e && x.status === 'active' && x.id !== st.facs[e].ruler).sort((x, y) => y.lead - x.lead).slice(0, 3)) c.loyalty = Math.max(0, c.loyalty - 30); }
    },
  }),
  // ———————— 文章与奇巧 ————————
  late({
    id: 'lt_majun',
    who: me,
    when: (st, f) => ripe(st, f, 226) && lord(st, f) && rand(st) < 0.3,
    make: (st, f) => {
      const a = M(st, f, 0.4);
      return {
        title: '巧思', portrait: '匠', data: { a },
        body: '扶风博士马钧不善言辞而长于机巧。朝中名士认为古书所载指南车不实，马钧答以“虚争空言，不如试之易效也”，数月后造成其车。现可交付其他工程。',
        options: [
          { id: 'fanche', label: '令造翻车，引水灌溉', effects: [`钱 −${a}`, '永久：粮 +4%，人口增长 +5%'], disabled: poor(st, f, a) },
          { id: 'nu', label: '令改进连弩与发石车', effects: [`钱 −${a}`, '永久：弓兵战力 +5%，围城进度 +8%'], disabled: poor(st, f, a) },
          { id: 'xi', label: '令造水转百戏，献于殿上', effects: [`钱 −${a}`, '名望 +15，学 +80', '老臣多不赞同'], disabled: poor(st, f, a) },
          { id: 'bu', label: '视为奇技，赐帛遣归', effects: ['无事'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const F = st.facs[f];
      if (opt === 'bu') return;
      pay(st, f, Number(ev.data?.a));
      if (opt === 'fanche') addBuff(st, F, 'lt_ma', '翻车灌园', { grain: 0.04, growth: 0.05 }); else if (opt === 'nu') addBuff(st, F, 'lt_ma', '轮转发石', { arc: 0.05, siege: 0.08 }); else { fame(st, f, 15); F.sci += 80; }
    },
  }),
  late({
    id: 'lt_xiangrui',
    who: me,
    when: (st, f) => ripe(st, f, 219) && lord(st, f) && rand(st) < 0.2,
    make: (st, f) => {
      const c = countiesOf(st, f).filter((x) => x.kind === 'seat')[Math.floor(rand(st) * Math.max(1, seatN(st, f)))] ?? county(st, st.facs[f].capital), a = M(st, f, 0.3);
      return {
        title: '龙见井中', portrait: lordOf(st, f), data: { a },
        body: `${c.name}上报，黄龙见于井中，多人目击。群臣拜贺，请改元、大赦。君主认为“上不在天，下不在田，而数屈于井，非嘉兆也”。`,
        options: [
          { id: 'he', label: '改元大赦', effects: [`钱 −${a}`, '名望 +10，各郡民心 +3', '史家或不采信'], disabled: poor(st, f, a) },
          { id: 'shi', label: '作《潜龙诗》以自儆', effects: ['大义 +3，学 +40', '部分朝臣领会其意'] },
          { id: 'fa', label: '不予采信，处罚妄言者', effects: ['大义 +2，名望 −4', '日后少有人进献祥瑞'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      if (opt === 'he') { pay(st, f, Number(ev.data?.a)); fame(st, f, 10); all(st, f, 3); } else if (opt === 'shi') { legit(st, f, 3); st.facs[f].sci += 40; } else { legit(st, f, 2); fame(st, f, -4); }
    },
  }),
  late({
    id: 'lt_zhulin',
    who: me,
    when: (st, f) => ripe(st, f, 238) && lord(st, f) && rand(st) < 0.35,
    make: (st, f) => ({
      title: '竹林', portrait: '竹',
      body: '数名名士隐居山阳竹林，以饮酒、弹琴、锻铁自适，不拘礼法。朝廷三次征辟均未成：一人大醉六十日，使者不得进言；一人致书绝交，历陈不堪为官的理由，其书传抄甚广。',
      options: [
        { id: 'ting', label: '听其自便，不予强求', effects: ['大义 +3，学 +100'] },
        { id: 'pi', label: '亲往竹林，赠酒致意', effects: ['五成把握：得一位名士', '若失败，仍传为佳话，名望 +5'] },
        { id: 'sha', label: '以非毁礼法之罪收捕', effects: ['太学生三千人请以为师，未获准许', '大义 −10，士族好感 −20，部下忠诚 +4', '《广陵散》由此失传'] },
      ],
    }),
    apply: (st, f, opt) => {
      if (opt === 'ting') { legit(st, f, 3); st.facs[f].sci += 100; } else if (opt === 'pi') { if (rand(st) < 0.5) { const c = genChar(st, f, { age: 34 }); c.wit = 17; c.pol = 13; c.lead = 6; c.note = '竹林名士，善啸'; log(st, `${c.name}应召而至，长揖不拜`); } else fame(st, f, 5); } else { legit(st, f, -10); est(st, f, 'shizu', -20); loyal(st, f, 4); tally(st, 'nujian'); tally(st, 'bao'); }
    },
  }),
];

/** 老臣归田：不再出仕 */
function retire(st: GameState, c: Character) { vacate(st, c.id); c.status = 'dead'; c.fac = 'none'; c.retired = true; }
/** 内附的胡部（附庸，或杂居在我边郡旁） */
const inland = (st: GameState, f: FacId) => Object.values(st.facs).find((o) => o.alive && isTribe(o.id) && !isFar(o.id) && o.overlord === f)?.id;
/** 隔境相望、眼下没打仗的强邻 */
const foeAcross = (st: GameState, f: FacId) => rivals(st, f).find((x) => x.n >= 8 && !atWar(st, f, x.f) && touches(st, f, x.f))?.f;
/** 还没打起来的最强对手 */
const target = (st: GameState, f: FacId) => rivals(st, f).find((x) => x.n >= 4 && touches(st, f, x.f) && !rel(st, f, x.f).ally)?.f;
/** 传檄之后，回报各家的动静 */
export function proclaimed(st: GameState, r: { came: string[]; stay: string[] }) {
  const came = r.came.slice(0, 10).join('、'), stay = r.stay.slice(0, 6).join('、');
  st.pending.push({
    id: 'n' + st.nextId++, def: 'notice', title: '四方来报', portrait: lordOf(st, st.player),
    body: came ? `檄文所至，奉表归附者：${came}。` : '檄文发出后，尚无一方回应。',
    options: [{ id: 'ok', label: '确认', effects: stay ? [`仍未归附者：${stay}`] : ['天下各方均已归附'] }],
  });
}
