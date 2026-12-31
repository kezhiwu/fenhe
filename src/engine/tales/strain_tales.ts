// 内忧到了玩家头上的几件事：群臣议分封、远郡截留赋税、大将渐不可制、有人据地自立。
// 账怎么算在 realm/strain.ts，怎么分家、怎么分封在 realm/house.ts。每件都先给出路，放着不管才会真出事。
import { armiesOf } from '../core/armies';
import type { Character, County, FacId, GameState } from '../core/types';
import { cheng } from '../core/units';
import { char, countiesOf, county, facName, log, rand } from '../core/util';
import { alive, type EventDef, moveChar } from '../world/evkit';
import { addBuff } from '../world/mods';
import { vacate } from '../world/staff';
import { makePeace } from '../realm/diplo';
import { revolt } from '../realm/factions';
import { claimant, type Fief, fiefCost, fiefFor, fiefs, grant, overmighty, sunder, uneasy, whyGrant } from '../realm/house';
import { makeVassal } from '../realm/liege';
import { ease, heldBy, roomOf, STRAIN } from '../realm/strain';
import { type Card, cd, cities, fame, free, legit, loyal, M, mark, notice, rulerOf } from './kit';
import { clamp, poor } from './tribe_tales';

const sick = (st: GameState, f: FacId) => st.facs[f].strain ?? 0;
const far = (a: County, b: County) => Math.hypot((a.lon - b.lon) * Math.cos((a.lat * Math.PI) / 180), a.lat - b.lat);
/** 离都城最远、民心最不稳的一处郡治 */
const outlying = (st: GameState, f: FacId): County | undefined => { const cap = county(st, st.facs[f].capital); return countiesOf(st, f).filter((c) => c.kind === 'seat' && c.jun !== cap?.jun && !c.siege).sort((a, b) => far(b, cap) - b.order / 20 - (far(a, cap) - a.order / 20))[0]; };
/** 握兵在外、最不安分的一位；没有大将，就是权臣或宗亲 */
const restless = (st: GameState, f: FacId): Character => uneasy(st, f) ?? overmighty(st, f) ?? claimant(st, f);
const post = (st: GameState, f: FacId, c: Character) => { const a = st.armies.find((x) => x.gen === c.id && x.fac === f); return a ? county(st, a.loc) : st.counties.find((x) => x.governor === c.id && x.owner === f) ?? outlying(st, f); };
const plan = (p: Fief) => `${p.who}@${p.seat}@${p.sites.join('+')}@${p.kin ? 1 : ''}`;
const unplan = (s: string): Fief => { const [who, seat, sites, kin] = s.split('@'); return { who, seat, sites: sites.split('+'), kin: !!kin }; };
/** 真的分出去了：说一声，两家开战 */
function broke(st: GameState, f: FacId, c: Character, kind: 'zheng' | 'jiang', frac: number, why: string): FacId | null {
  const x = sunder(st, f, c.id, kind, frac);
  if (!x) { moveChar(st, c.id, 'free'); return null; }
  const at = county(st, st.facs[x].capital).name;
  ease(st, f, -25);
  log(st, `${c.name}据${at}自立`);
  if (why) notice(st, `${c.name}据地自立`, `${why}${cities(st, x)}城随之归附，不再接受本国号令。`, c.name, [`失${cities(st, x)}城`, `${facName(st, x)}与本国开战`], '发兵');
  return x;
}

export const STRAIN_TALES: EventDef[] = [
  {
    id: 'st_feng', repeat: true,
    who: (st) => st.player,
    when: (st, f) => cd(st, 'st_feng', 18) && free(st, f) && !whyGrant(st, f) && (heldBy(st, f) > roomOf(st, f) + 0.05 || sick(st, f) >= 32) && fiefs(st, f, 1).length > 0,
    make: (st, f): Card => {
      mark(st, 'st_feng');
      const L = fiefs(st, f, 3), cost = fiefCost(st, f), pct = cheng(heldBy(st, f));
      return {
        title: '群臣议分封', portrait: char(st, L[0].who)?.name, data: Object.fromEntries(L.map((p, i) => [`p${i}`, plan(p)])) as Record<string, string>,
        body: `本国直辖之地已及天下${pct}，边远各城文书往返动辄数月，政令常不能及时施行。朝臣建议划出远方数城，分封宗亲或大将镇守，奉本国为宗主，以减轻直辖之累。`,
        options: [
          ...L.map((p, i) => ({ id: `p${i}`, label: `封${char(st, p.who)?.name}于${county(st, p.seat).name}`, effects: [`${p.sites.length}城立为藩属，战时随本国出兵`, `钱 −${cost}，大义 +${p.kin ? 3 : 1}`, '直辖减少，内忧随之消退'] })),
          { id: 'bu', label: '仍由本国直辖', effects: ['名望 +3', '内忧不减'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      if (opt === 'bu') { fame(st, f, 3); return; }
      const s = ev.data?.[opt], x = s ? grant(st, f, unplan(String(s))) : null;
      if (x) ease(st, f, -8);
    },
    ai: () => 'p0',
  },
  {
    id: 'st_yuan', repeat: true,
    who: (st) => st.player,
    when: (st, f) => cd(st, 'st_yuan', 9) && free(st, f) && sick(st, f) >= 42 && !!outlying(st, f) && rand(st) < 0.35,
    make: (st, f): Card => {
      mark(st, 'st_yuan');
      const c = outlying(st, f)!, a = M(st, f, 0.5), g = c.governor ? char(st, c.governor) : undefined, p = clamp(0.3 + c.order / 300 + armiesOf(st, f).filter((x) => x.loc === c.id).length * 0.12 - sick(st, f) / 500, 0.25, 0.8);
      return {
        title: '远郡截留赋税', portrait: g?.name, data: { c: c.id, a, p },
        body: `${c.name}上书称道远民贫，请免本年赋税。据查，当地府库充实，应缴钱粮已截留两季，邻近各城亦有仿效之意。`,
        options: [
          { id: 'mian', label: '准其所请，减赋一年', effects: [`钱 −${a}`, '当地及邻近各城民心 +10', '内忧 −10'], disabled: poor(st, f, a) },
          { id: 'cha', label: '遣兵清查府库', effects: [`${cheng(p)}把握：钱 +${Math.round(a * 0.06) * 10}，内忧 −12，当地民心 −8`, '若失败，当地起兵抗命'] },
          { id: 'huan', label: g ? `召${g.name}还朝，另委守臣` : '另委守臣前往接管', effects: ['内忧 −6', ...(g ? [`${g.name}忠诚 −10，解除职事`] : ['当地民心 −4'])] },
          { id: 'ren', label: '暂不追究', effects: ['名望 −4', '内忧 +8'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const c = county(st, String(ev.data?.c)), F = st.facs[f], a = Number(ev.data?.a);
      if (opt === 'mian') { F.coin -= a; for (const x of countiesOf(st, f)) if (x.jun === c.jun || far(x, c) < 1.6) x.order = Math.min(100, x.order + 10); ease(st, f, -10); return; }
      if (opt === 'cha') {
        if (rand(st) < Number(ev.data?.p)) { F.coin += Math.round(a * 0.06) * 10; c.order = Math.max(0, c.order - 8); ease(st, f, -12); return; }
        const who = (c.governor ? char(st, c.governor) : undefined) ?? restless(st, f), x = revolt(st, f, who.id, 5);
        ease(st, f, x ? -6 : 5);
        if (x) { log(st, `${who.name}据${county(st, st.facs[x].capital).name}抗命`); notice(st, `${county(st, st.facs[x].capital).name}起兵抗命`, `使者所带兵马尚未入城，${who.name}已闭城拒守，并传书邻近各城，称清查府库意在夺其守土。${cities(st, x)}城随之归附。`, who.name, [`失${cities(st, x)}城`, `${facName(st, x)}与本国开战`], '发兵'); }
        return;
      }
      if (opt === 'huan') { const g = c.governor ? char(st, c.governor) : undefined; if (g) { vacate(st, g.id); g.loyalty = Math.max(0, g.loyalty - 10); } else c.order = Math.max(0, c.order - 4); ease(st, f, -6); return; }
      fame(st, f, -4); ease(st, f, 8);
    },
    ai: () => 'mian',
  },
  {
    id: 'st_zhi', repeat: true,
    who: (st) => st.player,
    when: (st, f) => cd(st, 'st_zhi', 10) && free(st, f) && sick(st, f) >= 60 && cities(st, f) >= 12 && rand(st) < 0.4,
    make: (st, f): Card => {
      mark(st, 'st_zhi');
      const c = restless(st, f), at = post(st, f, c), a = M(st, f, 0.8), R = rulerOf(st, f), p = clamp(0.25 + c.loyalty / 220 + ((R?.wit ?? 10) - 12) * 0.025 - (sick(st, f) - 60) / 300, 0.2, 0.8), F0 = fiefFor(st, f, c.id), n = Math.max(3, Math.round(cities(st, f) * 0.22));
      return {
        title: '大将渐不可制', portrait: c.name, data: { c: c.id, a, p, plan: F0 ? plan(F0) : '' },
        body: `${c.name}镇守${at?.name ?? '边地'}，近来自募部曲，自署属吏，凡事先行后报。朝臣认为，若任其发展，该方约${n}城恐不复为本国所有。`,
        options: [
          { id: 'zhao', label: '召其还朝，收回兵权', effects: [`${cheng(p)}把握：其人交出兵权，内忧 −16`, `若失败，其人据约${n}城自立`] },
          { id: 'shang', label: '厚加赏赐，委以重任', effects: [`钱 −${a}`, `${c.name}忠诚 +20`, '内忧 −8'], disabled: poor(st, f, a) },
          { id: 'feng', label: '封以其地，立为藩属', effects: F0 ? [`${F0.sites.length}城立为藩属，奉本国为宗主`, `钱 −${fiefCost(st, f)}`, '内忧 −18'] : [], disabled: F0 ? whyGrant(st, f) ?? undefined : '其地不足以立藩' },
          { id: 'tao', label: '先行发兵讨伐', effects: [`国中分裂，失约${n}城，随即开战`, '全军士气 +12，两年内进攻战力 +10%', '内忧 −25'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const c = char(st, String(ev.data?.c)), F = st.facs[f];
      if (!c || c.fac !== f || c.status !== 'active') return;
      if (opt === 'zhao') {
        if (rand(st) < Number(ev.data?.p)) { vacate(st, c.id); c.loyalty = Math.min(100, c.loyalty + 5); ease(st, f, -16); notice(st, `${c.name}还朝`, `${c.name}交还印信，随使者返回都城。所部兵马由本国另行委派将领统辖。`, c.name); }
        else broke(st, f, c, 'jiang', 0.22, `${c.name}拒不还朝，扣留使者，举兵自立。`);
        return;
      }
      if (opt === 'shang') { F.coin -= Number(ev.data?.a); c.loyalty = Math.min(100, c.loyalty + 20); ease(st, f, -8); return; }
      if (opt === 'feng') { const s = String(ev.data?.plan ?? ''); if (s && grant(st, f, unplan(s))) ease(st, f, -18); return; }
      broke(st, f, c, 'jiang', 0.18, '');
      for (const a of armiesOf(st, f)) a.morale = Math.min(100, a.morale + 12);
      addBuff(st, F, 'gd_tao', '讨逆', { att: 0.1 }, 8);
    },
    ai: () => 'zhao',
  },
  {
    // 内忧到了极处还放着不管：真的分出去了，才来问怎么办
    id: 'st_li', repeat: true,
    who: (st) => st.player,
    when: (st, f) => cd(st, 'st_li', 16) && cd(st, 'st_zhi', 3) && free(st, f) && sick(st, f) >= STRAIN.dire + 5 && cities(st, f) >= 14 && rand(st) < 0.3,
    make: (st, f): Card => {
      mark(st, 'st_li');
      const c = restless(st, f), at = post(st, f, c), x = broke(st, f, c, 'jiang', 0.26, '');
      const k = x ? cities(st, x) : 0, seat = x ? county(st, st.facs[x].capital).name : at?.name ?? '边地', p = clamp(0.3 + st.facs[f].legit / 250, 0.25, 0.65);
      return {
        title: '边镇据地自立', portrait: c.name, data: { x: x ?? '', p },
        body: x ? `${c.name}在${seat}聚众誓师，${k}城随之归附，断绝往来文书，自行征收赋税。其通告称，本国疆域过广，号令不行，各方只能自保。` : `${c.name}在${seat}谋划起兵，部众先行离散，其人弃职出逃。`,
        options: x ? [
          { id: 'da', label: '发兵讨伐', effects: [`失去${k}城，双方开战`, '全军士气 +8'] },
          { id: 'fu', label: '遣使招抚，许以藩属', effects: [`${cheng(p)}把握：罢兵，奉本国为宗主`, '若失败，战事照旧，名望 −5'] },
          { id: 'ren', label: '承认其自立', effects: ['双方罢兵，停战八季', '大义 −8，部下忠诚 −3'] },
        ] : [{ id: 'ok', label: '收其部众', effects: ['名望 +3，内忧 −10'] }],
      };
    },
    apply: (st, f, opt, ev) => {
      const x = String(ev.data?.x ?? '');
      if (opt === 'ok') { fame(st, f, 3); ease(st, f, -10); return; }
      if (opt === 'da') { for (const a of armiesOf(st, f)) a.morale = Math.min(100, a.morale + 8); return; }
      if (!alive(st, x)) return;
      if (opt === 'ren') { makePeace(st, f, x); legit(st, f, -8); loyal(st, f, -3); return; }
      if (rand(st) < Number(ev.data?.p)) { makePeace(st, f, x); makeVassal(st, f, x); notice(st, `${facName(st, x)}受抚`, `${rulerOf(st, x)?.name ?? '其主'}接受封号，恢复入贡，仍领其地。`, rulerOf(st, x)?.name, [`${facName(st, x)}成为本国附庸`]); }
      else { fame(st, f, -5); notice(st, '招抚未成', `${rulerOf(st, x)?.name ?? '其主'}款待使者，但拒绝接受封号，边境守军未撤。`, rulerOf(st, x)?.name); }
    },
    ai: () => 'da',
  },
];
