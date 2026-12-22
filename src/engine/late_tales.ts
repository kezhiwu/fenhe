// 后半局的故事：天下将定未定之时，兵戈渐少，难的变成了守成。宫室、宗室、权臣、边将、户籍、胡汉、史笔……
// 都看条件，不认人名：谁到了那一步，谁就碰上。花费按本季进项算，府库再满也有分量。
import { isFar } from '../data/tribes';
import { tally, tallyOf } from './annals';
import { blocSeats, closeGame, closings, PROCLAIM, proclaim, rivals, totalSeats, whyProclaim } from './closing';
import { setGovernor } from './diplo';
import { alive, claim, endWar, type EventDef, hurtPct, largest, makeWar, moveChar, touches } from './evkit';
import { raise } from './factions';
import { genChar, kill, vacate } from './life';
import { neighbors } from './map';
import { addBuff } from './mods';
import { isTribe } from './tribe';
import { aide, best, clamp, lordOf, poor } from './tribe_tales';
import type { Character, County, FacId, GameState } from './types';
import { cheng } from './units';
import { ageOf, armiesOf, atWar, char, countiesOf, county, enemiesOf, facName, hasTrait, log, rand, rel, size, tale, yearOf } from './util';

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

/** 后半局的寻常事：隔两三季才来一件，同一件隔开若干季 */
function late(d: EventDef & { gap?: number }): EventDef {
  return {
    ...d,
    who: (st) => (st.turn >= Number(st.flags.lt_next ?? 0) && (!d.repeat || cd(st, d.id, d.gap ?? 28)) ? d.who(st) : null),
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
        body: `${ch.name}素车白马，衔璧而降，图籍、印绶都捧在盘中。${facName(st, t)}的旧将立在道旁，有人掩面，有人只看着你的马蹄。受降不难，难的是受降之后：天下还没降的人，都在等着看${ch.name}的下场。`,
        options: [
          { id: 'hou', label: '释其缚，封列侯，赐第京师', effects: [`钱 −${a}`, '名望 +6，大义 +2', '厚待降人之名传开，日后招降更易'], disabled: poor(st, f, a) },
          { id: 'shou', label: '仍令他守故郡，抚其旧民', effects: [`${county(st, cap)?.name ?? '故郡'}民心 +25，其余新附之地 +8`, `${ch.name}忠诚 +10`, '旧主仍在故土，人心未必全向着你'] },
          { id: 'xi', label: '徙其宗族于远郡', effects: [`${ch.name}去位远徙`, '新附之地民心 −6，大义 −2'] },
          { id: 'sha', label: '既降，仍诛之，以绝后患', effects: [`${ch.name}被杀`, '大义 −12，部下忠诚 −4', '杀降之名在外，此后少有人肯降'] },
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
        body: `${facName(st, h)}的使者到了，辞气甚恭，说的却是同一句话：天下已去其半，将军据区区数郡，欲以何待？又捧出封侯的诏草，墨迹未干，只空着名字。堂上一时无人说话。`,
        options: [
          { id: 'zhan', label: '斩使，焚其书于市', effects: ['全军士气 +15，名望 +8', `与${facName(st, h)}开战`] },
          { id: 'huan', label: '厚赠其使，婉辞以缓之', effects: [`钱 −${a}`, `与${facName(st, h)}停战 8 季，好感 +10`, '名望 −5'], disabled: poor(st, f, a) },
          { id: 'jiang', label: '开城归命，以全百姓', effects: ['本局到此为止', '史官自会记下这一笔'] },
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
          ? `计吏把各郡上计的簿册摆满了一案：天下${totalSeats(st)}郡，有${n}郡的名字写在我朝册上；剩下的，最强的${facName(st, top.f)}也不过${top.n}郡。${a ? `${a.name}合上簿册，说：“从前是争天下，如今只剩怎么收天下了。”` : '众人都不说话，只等你一句。'}`
          : `计吏把各郡上计的簿册摆满了一案：天下${totalSeats(st)}郡，有${n}郡的名字写在我朝册上，四海之内再没有能与我抗衡的人。${a ? `${a.name}合上簿册，说：“从前是争天下，如今只剩怎么收天下了。”` : '众人都不说话，只等你一句。'}`,
        options: [
          { id: 'shou', label: '就此收官，付与史笔', effects: ['本局以“大势已定”结束', '按你一路的作为写成史评'] },
          { id: 'xi', label: '传檄天下，招谕未附', effects: [`名望 −${PROCLAIM.prestige}，另费一季的进项`, '小国或举众来降，大国或奉表称臣，部族或遣使内附', '不肯来的，日后再说'], disabled: why ?? undefined },
          { id: 'zhan', label: '尺地一民，必待尽取', effects: ['十二季内进攻战力 +8%，围城进度 +15%', '大义 −2', '收官之事，“决议”里随时可议'] },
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
        body: '长安旧宫的荒草里，还立着武帝时的铜人，手托承露盘，高二十丈。将作大匠请把铜人、铜驼、钟簴一并徙来，立在新都宫门之外，使四方知道汉家气数已尽归于此。关中父老听说了，三三两两跑去看，有人说铜人眼里有水光。',
        options: [
          { id: 'xi', label: '尽徙之，立于宫门', effects: [`钱 −${a}`, '名望 +14', '京兆民心 −15，大义 −3'], disabled: poor(st, f, a) },
          { id: 'pan', label: '只取承露盘', effects: [`钱 −${Math.round(a / 2)}`, '五成把握：名望 +8', '不成，盘折于道，声闻数十里，民心 −3'], disabled: poor(st, f, Math.round(a / 2)) },
          { id: 'liu', label: '留在原处，修其垣墙', effects: ['京兆民心 +12，大义 +4'] },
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
        body: `苑囿的西北角要起一座土山。工期催得紧，公卿以下都下场负土，朝服上沾满了泥。${w ? `${w.name}放下畚箕，当众免冠：“尧尚茅茨而万国安其居，禹卑宫室而天下乐其业。如今农时已失，百姓的田谁来种？”` : '有老臣放下畚箕，免冠顿首，说农时已失，百姓的田谁来种。'}四下里都停了手，看着你。`,
        options: [
          { id: 'ba', label: '罢役，与群臣俱归', effects: ['各郡民心 +6，大义 +4', w ? `${w.name}忠诚 +15` : '部下忠诚 +2'] },
          { id: 'da', label: '手诏优答，工程照旧', effects: [`钱 −${a}`, '名望 +12', '各郡民心 −4'], disabled: poor(st, f, a) },
          { id: 'tui', label: '遣散百姓，出钱雇工', effects: [`钱 −${Math.round(a * 1.6)}`, '名望 +10，民心不损'], disabled: poor(st, f, Math.round(a * 1.6)) },
          { id: 'zhi', label: '沽名卖直，下狱', effects: [w ? `${w.name}忠诚 −40` : '部下忠诚 −4', '大义 −6，部下忠诚 −3', '山成，名望 +8'] },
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
        body: `${c.name}久经兵火，城中一半还是空宅。有司请徙外郡士家十万户来充实京师。这一年恰有蝗灾，${w ? `${w.name}趋前谏阻，你起身入内，他竟跟上来牵住你的衣裾，说：“今徙，既失民心，又无以食也。”` : '几位老臣跪在阶下不肯走，说如今徙民，既失民心，又没有粮食养他们。'}`,
        options: [
          { id: 'quan', label: '奋衣而入，仍徙十万户', effects: [`粮 −${g}`, `${c.name}人口 +4`, '各郡民心 −6'], disabled: poor(st, f, 0, g) },
          { id: 'ban', label: '良久乃出，徙其半', effects: [`粮 −${Math.round(g / 2)}`, `${c.name}人口 +2`, '各郡民心 −2，大义 +2'], disabled: poor(st, f, 0, Math.round(g / 2)) },
          { id: 'ba', label: '罢之，听民自占', effects: ['各郡民心 +4', w ? `${w.name}忠诚 +10` : '部下忠诚 +2'] },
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
        body: `${w ? `${w.name}自淮上行视回来，献上一篇《济河论》：` : '有司行视淮上回来，献上一篇文章：'}陈、蔡之间，土下田良，只是水少，不足以尽地利。若开河渠，引水浇溉，又通漕运，令淮北屯二万人、淮南屯三万人，十二分休，常有四万人且田且守，六七年间，可积三千万斛于淮上。`,
        options: [
          { id: 'da', label: '尽从其议，穿渠三百里', effects: [`钱 −${a}，粮 −${g}`, '永久：粮 +8%，境外转运粮耗 −20%'], disabled: poor(st, f, a, g) },
          { id: 'xiao', label: '先开汝南一段试之', effects: [`钱 −${Math.round(a / 3)}`, '永久：粮 +3%'], disabled: poor(st, f, Math.round(a / 3)) },
          { id: 'bu', label: '淮上用兵之地，不宜久役', effects: ['无事'] },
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
        body: `上计的户口簿，十年没有多出一户，城外的田却越开越远。${w ? `${w.name}私下访得实情：` : '有司私下访得实情：'}大姓一家之下，荫着几百上千户佃客，不纳租调，不服徭役，县令去查，连庄门都进不去。`,
        options: [
          { id: 'cha', label: '度田括户，一查到底', effects: [`钱 +${a}`, '永久：钱 +5%，兵源 +5%', '豪强好感 −30，各郡民心 −3'] },
          { id: 'xian', label: '限其荫客之数，余者归籍', effects: [`钱 +${Math.round(a / 2)}`, '永久：钱 +2%', '豪强好感 −10'] },
          { id: 'ren', label: '水至清则无鱼', effects: ['豪强好感 +15', '士族好感 +5'] },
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
      body: '军兴以来，百官的俸禄减了又减，如今只有旧时五分之一。郡县小吏养不活妻子，便从百姓身上找补：过关要钱，量租要钱，连递一张状子也要钱。有人上书说，吏不廉平，治道便衰；不是吏性贪，是官家先薄了他们。',
      options: [
        { id: 'zeng', label: '增吏俸，复旧制之半', effects: ['二十季内：钱 −6%，民心 +5，人物忠诚 +5'] },
        { id: 'cha', label: '俸不增，遣使按察贪墨', effects: ['二十季内：民心 +2', '士族好感 −8，部下忠诚 −2'] },
        { id: 'zan', label: '天下未平，且忍一忍', effects: ['各郡民心 −4', '二十季内：钱 +3%'] },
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
      const cs = countiesOf(st, f).filter((c) => c.kind === 'seat'), c = cs[Math.floor(rand(st) * cs.length)], a = M(st, f, 0.8), g = G(st, f, 0.5);
      return {
        title: '大疫', portrait: '疫', data: { z: c.zhou, a, g },
        body: `${c.zhou}大疫。家家有僵尸之痛，室室有号泣之哀，有的合门而绝，有的举族而亡。染病的多是被褐茹藿、住在荆室蓬户里的人；殿处鼎食之家，倒是少见。军营里也有人倒下了。`,
        options: [
          { id: 'yi', label: '发医药，掩骼埋胔', effects: [`钱 −${a}`, `${c.zhou}各郡人口 −1，民心 +6`, '大义 +2'], disabled: poor(st, f, a) },
          { id: 'liang', label: '开仓给病者糜粥', effects: [`粮 −${g}`, `${c.zhou}各郡人口 −1，民心 +4`], disabled: poor(st, f, 0, g) },
          { id: 'bi', label: '闭关断道，勿使蔓延', effects: [`${c.zhou}各郡人口 −2，民心 −12`, '在彼诸军兵力 −10%'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const z = String(ev.data?.z), cs = countiesOf(st, f).filter((c) => c.zhou === z);
      const die = (n: number) => { for (const c of cs) if (c.kind === 'seat') c.pop = Math.max(1, c.pop - n); };
      if (opt === 'yi') { pay(st, f, Number(ev.data?.a)); die(1); order(cs, 6); legit(st, f, 2); tally(st, 'relief'); } else if (opt === 'liang') { pay(st, f, 0, Number(ev.data?.g)); die(1); order(cs, 4); tally(st, 'relief'); } else { die(2); order(cs, -12); for (const a of armiesOf(st, f)) if (county(st, a.loc).zhou === z) hurtPct(a, 0.1); }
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
        body: `霖雨连月，河水夜决。${c.name}城外一片汪洋，屋脊上坐满了人，牛羊顺水漂过城门。郡守一面开了官船去救，一面飞书请命：堤要不要修，租要不要免，都等朝廷一句话。`,
        options: [
          { id: 'di', label: '赈其民，大筑堤防', effects: [`钱 −${a}，粮 −${g}`, `${c.name}民心 +15`, '此地河堤既成，人口上限 +2'], disabled: poor(st, f, a, g) },
          { id: 'mian', label: '免今年租调', effects: [`粮 −${g}`, `${c.name}人口 −1，民心 +8`], disabled: poor(st, f, 0, g) },
          { id: 'xi', label: '徙灾民就食他郡', effects: [`${c.name}人口 −3，民心 −8`, '治所人口 +1'] },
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
        body: '正月朔，日有食之，既。鼓吏在社前击鼓，百官素服避殿。太史奏说，天有所谴，宜有人当其咎。照旧制，天地之眚，策免三公；也有人说，阴阳之变自有常数，与人事何干。',
        options: [
          { id: 'zui', label: '下诏罪己，令百官极言得失', effects: ['大义 +6，民心 +3', '名望 −6'] },
          { id: 'ce', label: '依旧制，策免大臣以塞责', effects: [w ? `${w.name}去职，忠诚 −25` : '部下忠诚 −3', '名望 +5'] },
          { id: 'suan', label: '天行有常，命太史推算其期', effects: [`学 +${60 + 20 * st.facs[f].rank}`, '大义 −3'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      if (opt === 'zui') { legit(st, f, 6); all(st, f, 3); fame(st, f, -6); return; }
      if (opt === 'ce') { const w = char(st, String(ev.data?.w)); fame(st, f, 5); if (w) { vacate(st, w.id); w.loyalty = Math.max(0, w.loyalty - 25); tale(st, w, '以日食策免'); } else loyal(st, f, -3); return; }
      st.facs[f].sci += 60 + 20 * st.facs[f].rank; legit(st, f, -3);
    },
  }),
  late({
    id: 'lt_yanbing',
    who: me,
    when: (st, f) => ripe(st, f, 215) && lord(st, f) && enemiesOf(st, f).some((e) => !isTribe(e)) && (st.facs[f].exhaustion > 12 || tallyOf(st, 'lossMe') > 60) && rand(st) < 0.35,
    make: (st, f) => ({
      title: '白骨蔽野', portrait: lordOf(st, f),
      body: '仗打了半辈子。募兵的人回来说，一个里里点不出三个丁男，应门的不是老妪就是孩童。夜里营中有人唱挽歌，一人起头，满营相和，督军去禁，自己也站着听完了。',
      options: [
        { id: 'xiu', label: '息兵三年，与民更始', effects: ['十二季内：民心 +6，人口增长 +25%，进攻战力 −10%', '厌战清零'] },
        { id: 'xu', label: '优恤死事之家，兵不可罢', effects: [`钱 −${M(st, f, 1)}`, '厌战减半，全军士气 +10'], disabled: poor(st, f, M(st, f, 1)) },
        { id: 'zhan', label: '一鼓作气，毕其功于一役', effects: ['八季内：进攻战力 +10%，征兵花钱 −20%', '厌战 +6，民心 −5'] },
      ],
    }),
    apply: (st, f, opt) => {
      const F = st.facs[f];
      if (opt === 'xiu') { addBuff(st, F, 'lt_xiu', '与民更始', { order: 6, growth: 0.25, att: -0.1 }, 12); F.exhaustion = 0; } else if (opt === 'xu') { pay(st, f, M(st, f, 1)); F.exhaustion /= 2; cheer(st, f, 10); } else { addBuff(st, F, 'lt_xiu', '毕其功于一役', { att: 0.1, recruit: -0.2 }, 8); F.exhaustion += 6; all(st, f, -5); }
    },
  }),
  // ———————— 朝堂 ————————
  late({
    id: 'lt_fuhua',
    who: me,
    when: (st, f) => ripe(st, f, 222) && lord(st, f) && rand(st) < 0.3,
    make: (st, f) => ({
      title: '浮华交会', portrait: aide(st, f, 'wit')?.name ?? lordOf(st, f),
      body: '京师有一班贵游子弟，互相题目，四人号“四聪”，八人号“八达”，还有几个父亲做大官的，自知不如，也列了个“三豫”。他们白日谈玄，夜里连骑，一句品评出口，第二天就传遍洛下，吏部选人倒要看他们的脸色。',
      options: [
        { id: 'chu', label: '罢其官，禁锢之', effects: ['士族好感 −15', '各郡民心 +3，部下忠诚 +3'] },
        { id: 'yong', label: '试之以事，能者留用', effects: ['得一位年轻才俊', '士族好感 +5'] },
        { id: 'ren', label: '少年意气，由他去', effects: ['名望 +5，学 +60', '大义 −3'] },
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
        body: `你设了校事，专察官府隐事。起初揭出几桩贪墨，很是得用；日子一久，他们上察宫庙，下摄众司，纤介之事都要举闻。${v ? `前日又告${v.name}私取官布三万缗，下狱拷问，查了半月，原来是一个小吏冒领。` : '前日又告一位大臣私取官布，下狱拷问，查了半月，原来是一个小吏冒领。'}满朝侧目，见了校事便绕道走。`,
        options: [
          { id: 'zhu', label: '收校事，斩之以谢百官', effects: ['部下忠诚 +8，大义 +4'] },
          { id: 'xian', label: '留其官，削其权', effects: ['部下忠诚 +3', '二十季内：钱 +2%'] },
          { id: 'zhong', label: '疑人者，正要疑人', effects: [`钱 +${a}`, '二十季内：计策胜算 +10%，民心 −3', '部下忠诚 −8'] },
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
        body: `群臣议宗室。一说：周封同姓，享国八百；秦废诸侯，二世而亡，孤立无藩屏之故也。一说：七国之乱，不过六十年前高祖亲手所封，枝大于本，不折必披。${kin ? `${kin.name}站在班中，一言不发。` : '诸王公子站在班中，一言不发。'}这一议关系的不是今年，是你身后。`,
        options: [
          { id: 'feng', label: '分封诸王，使拥兵藩卫', effects: ['永久：守防战力 +5%，钱 −4%', '宗室忠诚 +20', '日后权臣难起，诸王却可能相争'] },
          { id: 'jin', label: '空名封国，设监国防之', effects: ['永久：钱 +3%', '宗室忠诚 −20', '诸王不能为乱，他日权臣也无人可制'] },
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
        body: '两位诸侯王为了一处盐池，各发国中之兵，对峙了十日。使者去劝，两边都说自己是奉诏守土。当年分封，原为藩屏；如今屏风自己打了起来。',
        options: [
          { id: 'tui', label: '推恩：令诸王分国与众子弟', effects: ['永久：民心 +2', '大义 +2，藩卫之利消去'] },
          { id: 'fa', label: '夺其封户，召还京师', effects: ['大义 −4，部下忠诚 −3', '藩卫之利消去，国入归于朝廷：钱 +3%'] },
          { id: 'ci', label: '两厢厚赐，各给一池', effects: [`钱 −${a}`, '无人满意，也无人动手'], disabled: poor(st, f, a) },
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
        body: `奏事的公文，如今先送${c.name}府上，再送宫中。他入朝不趋，剑履上殿，门生故吏布满台阁；你问一句，左右先看他的脸色。有人在你案上压了张字条：“政由彼氏，祭则寡人，主上独不虑乎？”`,
        options: [
          { id: 'jia', label: '加殊礼以安其心', effects: [`${c.name}忠诚 +20`, '大义 −6，名望 −8', '隐患仍在'] },
          { id: 'ming', label: '明升暗降，夺其兵权', effects: [`${c.name}忠诚 −20，卸去一切职事`, '部下忠诚 −2'] },
          { id: 'zhu', label: '伏甲殿中，因其朝会收之', effects: [`${cheng(p)}把握：${c.name}伏诛，大义 −3，朝堂肃然`, '不成，他就要反了'] },
          { id: 'ren', label: '隐忍，待其自毙', effects: ['大义 −2', `${c.name}年岁渐高，未必等得及`] },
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
        body: `${c.name}镇${at.name}多年，恩信著于军中，士卒只知有将军，不知有朝廷。近来他修城积谷，凿池聚粮，又把妻子从京师接了去。密报与辩白的文书同一日送到案上。天下久合，分的头往往就从这样一座城里起。`,
        options: [
          { id: 'zheng', label: '征入朝为司空', effects: [`${cheng(1 - p)}把握：他奉诏而来，忠诚 +5`, '否则他便举兵，连城而叛'] },
          { id: 'ci', label: '加官厚赐，遣其子还镇', effects: [`钱 −${a}`, `${c.name}忠诚 +18`], disabled: poor(st, f, a) },
          { id: 'jian', label: '遣监军分其兵', effects: [`${c.name}所部减三成，归于京师`, `${c.name}忠诚 −12`] },
          { id: 'xi', label: '轻骑兼道，猝至其门', effects: ['六成把握：夺其印，不血刃而定，名望 +6', '不成，他必反，且早有防备'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const c = char(st, String(ev.data?.c));
      if (!c || c.fac !== f || c.status !== 'active') return;
      const go = () => { const x = revolt(st, f, c.id); if (x) { log(st, `${c.name}据${county(st, st.facs[x].capital).name}而叛`); if (f === st.player) st.pending.push({ id: 'n' + st.nextId++, def: 'notice', title: '连城而叛', portrait: c.name, body: `${c.name}杀了监军，焚了诏书，传檄旁郡，${countiesOf(st, x).length}城应之。檄文上写的还是“清君侧”，旗上却已换了字。`, options: [{ id: 'ok', label: '发兵讨之', effects: [`与${facName(st, x)}交战`] }] }); } };
      if (opt === 'zheng') { if (rand(st) < Number(ev.data?.p)) go(); else { vacate(st, c.id); c.loyalty = Math.min(100, c.loyalty + 5); log(st, `${c.name}奉诏入朝`); } return; }
      if (opt === 'ci') { pay(st, f, Number(ev.data?.a)); c.loyalty = Math.min(100, c.loyalty + 18); return; }
      if (opt === 'jian') { const a = st.armies.find((x) => x.gen === c.id); if (a) { st.facs[f].manpower += size(a) * 0.3; hurtPct(a, 0.3); } c.loyalty = Math.max(0, c.loyalty - 12); return; }
      if (rand(st) < 0.6) { vacate(st, c.id); fame(st, f, 6); c.loyalty = Math.max(0, c.loyalty - 10); log(st, `轻骑猝至，夺${c.name}兵权`); } else go();
    },
    ai: (st) => (rand(st) < 0.6 ? 'zheng' : 'ci'),
  }),
  late({
    id: 'lt_zhongzheng',
    who: me,
    when: (st, f) => ripe(st, f, 227) && lord(st, f) && rand(st) < 0.25,
    make: (st, f) => ({
      title: '上品无寒门', portrait: aide(st, f, 'wit')?.name ?? lordOf(st, f),
      body: '各郡中正品第人物，起初看乡里清议，后来看父祖官位，如今只看姓氏。一个寒门书生徒步千里来投卷，文章满座称善，发还时上面只有两个字：下品。',
      options: [
        { id: 'ba', label: '罢中正，州郡各举孝廉秀才', effects: ['士族好感 −25', '得两位寒门之士', '永久：征辟花费 −10%'] },
        { id: 'he', label: '中正须具行状，妄举者同坐', effects: ['士族好感 −8', '得一位寒门之士'] },
        { id: 'reng', label: '门第亦是家学，仍旧', effects: ['士族好感 +15', '永久：学 +3%'] },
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
        body: `${c.name}今年${n}岁，上表求去：“臣齿发俱落，拜起须人，恐一旦填沟壑，负国厚恩。”表文写得工整，末一行字却抖得厉害。他跟着你走过的路，朝中已没有几个人还记得。`,
        options: [
          { id: 'zhang', label: '不许，赐几杖，朝会不拜', effects: [`${c.name}忠诚 +15，仍在朝中`, '部下忠诚 +2'] },
          { id: 'gui', label: '许之，百官祖道东门外', effects: [`${c.name}荣归故里`, '大义 +3，部下忠诚 +3'] },
          { id: 'wen', label: '临别，问以后来之人', effects: [`${c.name}荣归故里`, '他举荐一人，才具不在他之下'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const c = char(st, String(ev.data?.c));
      if (!c || c.fac !== f || c.status !== 'active') return;
      if (opt === 'zhang') { c.loyalty = Math.min(100, c.loyalty + 15); loyal(st, f, 2, (x) => x !== c); return; }
      tale(st, c, '乞骸骨，归老于乡');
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
        body: '太常请定功臣配飨太庙之次。名单写了又改：先登陷阵的，运筹帷幄的，转漕千里没让前军饿过一天肚子的。念到一半，殿上的老将哭出声来，说名单里有一半的人，坟还不知道在哪里。',
        options: [
          { id: 'miao', label: '图其形于庙，四时配飨', effects: [`钱 −${a}`, '大义 +4，名望 +6，部下忠诚 +6'], disabled: poor(st, f, a) },
          { id: 'sun', label: '录其子孙，各授一官', effects: ['得两位将门之后', '将门好感 +10'] },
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
      body: '你偶然翻到史官的草稿。旧日那些不愿再提的事，一件一件写在上面，日月俱全，没有一个字褒贬，读来却比骂还难受。史官伏在地上，手还按着笔：“臣若改了，天下后世便只有主上一人信它。”',
      options: [
        { id: 'zhi', label: '一字不易，还给他', effects: ['大义 +6', '后世得见其真'] },
        { id: 'hui', label: '为尊者讳，改几个字', effects: ['名望 +8，大义 −4', '后世未必信'] },
        { id: 'sha', label: '焚其稿，更择史官', effects: ['名望 +3，大义 −10，部下忠诚 −5', '可是起居注不止一份'] },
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
        body: `${R.name}年少嗣位，好弓马。昨夜带了几十骑出北门射虎，天明才回，马鞍上都是血。${w ? `${w.name}跪在道中，拦住马头：“先君百战而得此土，主上以千金之躯，与禽兽争一夕之胜乎？”` : '有老臣跪在道中，拦住马头，说先君百战而得此土，不是为了让你与虎争胜。'}`,
        options: [
          { id: 'cong', label: '下马谢之，焚其猎具', effects: ['大义 +4，部下忠诚 +4', `${R.name}政 +1`] },
          { id: 'jun', label: '猎可以废，武不可废：以猎为讲武', effects: ['全军士气 +10', `${R.name}统 +1`] },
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
        body: `${c.zhou}的父老逢年过节，仍在里巷深处为旧主设祭，烧纸时用旧时的年号。郡吏要去拿人，进了巷子，家家闭户，只有灰还是热的。${c.name}尤甚。`,
        options: [
          { id: 'ci', label: '许其立祠，春秋官给牲醴', effects: [`钱 −${a}`, `${c.zhou}各郡民心 +12，视同故地`, '大义 +3'], disabled: poor(st, f, a) },
          { id: 'yong', label: '辟其旧吏，以故人治故土', effects: [`${c.zhou}各郡民心 +8`, '得一位本地旧吏'] },
          { id: 'xi', label: '徙其大姓三千家于京师', effects: [`${c.zhou}各郡民心 −10，治所人口 +2`, '十二季后无人再祭'] },
          { id: 'jin', label: '禁淫祀，犯者连坐', effects: [`${c.zhou}各郡民心 −15`, `钱 +${a}`] },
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
        body: `${facName(st, t)}内附日久，与编户杂居，一个单于之下，部众已逾万落。${w ? `${w.name}上言：` : '有人上言：'}“戎狄强则侵暴，弱则内附，此其常也。今使其聚居腹心，单于在内，万里顺轨；一旦有变，谁能制之？宜渐出之，使居塞外。”`,
        options: [
          { id: 'fen', label: '分其国为数部，各置帅，设司马监之', effects: [`${facName(st, t)}好感 −10`, '永久：骑兵战力 +5%'] },
          { id: 'xi', label: '徙之塞外，给粮一年', effects: [`粮 −${G(st, f, 0.6)}`, '边郡民心 +8', '四成会反'], disabled: poor(st, f, 0, G(st, f, 0.6)) },
          { id: 'bian', label: '编户齐民，与华人一体', effects: [`${facName(st, t)}好感 +20`, '兵员 +8，士族好感 −10'] },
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
          ? `${g.name}与${h.name}对境而守。他猎得的兽，先被这边所伤的，都送还过来；这边割了那边的谷，便量了绢去偿。前日${h.name}病了，${g.name}送药过去，他接过来就喝，左右劝他小心，他说：“岂有酖人之人？”两边的百姓，已有几年没见过烽火了。`
          : '两国边将对境而守，猎得的兽先被对面所伤的，都送还过去；割了对面的谷，便量了绢去偿。两边的百姓，已有几年没见过烽火了。',
        options: [
          { id: 'cong', label: '由他们去，边境得安便好', effects: [`与${facName(st, e)}好感 +20`, '边郡民心 +8'] },
          { id: 'xi', label: '趁其不备，约日进袭', effects: ['八季内：进攻战力 +12%', `与${facName(st, e)}好感 −40，大义 −8`] },
          { id: 'jie', label: '切责之：为将者岂可私交敌国', effects: [g ? `${g.name}忠诚 −15` : '部下忠诚 −2', '大义 +1'] },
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
        title: '颇思故国否', portrait: c.name, data: { c: c.id },
        body: `宴上奏起${o.name}旧地的乐曲，旁人都为之感怆，${c.name}却喜笑自若。你问他：“颇思故国否？”满座的目光都落在他脸上。他停了一停，举起杯来：“此间乐，不思也。”`,
        options: [
          { id: 'xiao', label: '大笑，与他满饮此杯', effects: [`${c.name}忠诚 +15`, '名望 +4'] },
          { id: 'yi', label: '他方才停的那一停，记下来', effects: [`${c.name}忠诚 −20，从此有人跟着`, '计策胜算 +5%（12 季）'] },
          { id: 'tan', label: '叹息良久，命乐工换一支', effects: ['大义 +3', '新附之地民心 +4'] },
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
          ? `廷议伐${facName(st, e)}。${g.name}说：“彼主暗臣佞，可一举而定；若更立贤主，虽有百万之众，长江未可窥也。”${w.name}说：“兵疲于外，民困于内，得其地不足以偿其费。”两人各执一词，从朝食争到日昃。`
          : `廷议伐${facName(st, e)}。主战的说彼主暗臣佞，可一举而定；主和的说兵疲于外，民困于内，得其地不足以偿其费。从朝食争到日昃。`,
        options: [
          { id: 'fa', label: '决策伐之，大治军实', effects: [`钱 −${a}`, `宣称${facName(st, e)}全境，宣战不耗大义`, '十季内：进攻战力 +10%，围城进度 +10%'], disabled: poor(st, f, a) },
          { id: 'xiu', label: '修德以待其衅', effects: ['十季内：民心 +4，大义每季 +0.5', '名望 −4'] },
          { id: 'jian', label: '不必用兵，先用金', effects: [`钱 −${Math.round(a / 2)}`, `${facName(st, e)}主将忠诚 −30`], disabled: poor(st, f, Math.round(a / 2)) },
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
        body: '扶风有个博士，口吃，不善言辞，却巧思绝世。朝中名士笑他：古书上的指南车不过是虚文。他说：“虚争空言，不如试之易效也。”闭门几个月，车果然做成了，任你转多少弯，木人的手总指着南边。如今他等着下一件差事。',
        options: [
          { id: 'fanche', label: '令作翻车，引水灌园圃', effects: [`钱 −${a}`, '永久：粮 +4%，人口增长 +5%'], disabled: poor(st, f, a) },
          { id: 'nu', label: '令改连弩、轮转发石', effects: [`钱 −${a}`, '永久：弓兵战力 +5%，围城进度 +8%'], disabled: poor(st, f, a) },
          { id: 'xi', label: '令作水转百戏，献于殿上', effects: [`钱 −${a}`, '名望 +15，学 +80', '老臣们摇头'], disabled: poor(st, f, a) },
          { id: 'bu', label: '奇技而已，赏帛遣归', effects: ['无事'] },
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
        body: `${c.name}上言：黄龙见于井中，父老皆见。群臣拜贺，请改元、大赦、作颂。你夜里睡不着，想起一句话来：龙者，君德也，上不在天，下不在田，而数屈于井，非嘉兆也。`,
        options: [
          { id: 'he', label: '改元大赦，与民同乐', effects: [`钱 −${a}`, '名望 +10，各郡民心 +3', '史家未必当真'], disabled: poor(st, f, a) },
          { id: 'shi', label: '作《潜龙诗》以自儆', effects: ['大义 +3，学 +40', '有人读出了弦外之音'] },
          { id: 'fa', label: '井中安得有龙：罚妄言者', effects: ['大义 +2，名望 −4', '此后少有人献瑞'] },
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
      body: '山阳竹林里住着几个人，喝酒，弹琴，打铁，见了礼法之士便翻白眼。朝廷三次征辟，一个大醉六十日，使者没说上一句话；另一个干脆写信给荐他的朋友，说自己头面常一月十五日不洗，做不得官，从此绝交。那封信抄本满天下，人人都看出他骂的是谁。',
      options: [
        { id: 'ting', label: '听其放达，不必强致', effects: ['大义 +3，学 +100'] },
        { id: 'pi', label: '亲往竹林，解带赠酒', effects: ['五成把握：得一位名士', '不成，落得一段佳话，名望 +5'] },
        { id: 'sha', label: '言论放荡，非毁典谟，收之', effects: ['太学生三千人请以为师，不许', '大义 −10，士族好感 −20，部下忠诚 +4', '《广陵散》于今绝矣'] },
      ],
    }),
    apply: (st, f, opt) => {
      if (opt === 'ting') { legit(st, f, 3); st.facs[f].sci += 100; } else if (opt === 'pi') { if (rand(st) < 0.5) { const c = genChar(st, f, { age: 34 }); c.wit = 17; c.pol = 13; c.lead = 6; c.note = '竹林中人，能啸'; log(st, `${c.name}自竹林来，长揖不拜`); } else fame(st, f, 5); } else { legit(st, f, -10); est(st, f, 'shizu', -20); loyal(st, f, 4); tally(st, 'nujian'); tally(st, 'bao'); }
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
    body: came ? `檄文所至，奉表归附者：${came}。` : '檄文散出去，像石子投进深水，许久没有一声回响。',
    options: [{ id: 'ok', label: '知道了', effects: stay ? [`仍不肯来的：${stay}`] : ['天下已无不附之人'] }],
  });
}
