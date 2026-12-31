// 大变局的风声到了玩家案前：先拿主意，两季以后见分晓。选了什么记在 now.me 里，后果由 realm/era.ts 的 go 去办；
// 当场就能办的（钱粮、边备、名分）在这里办。玩家不相干的大变局不来问，只见于天下事。
import { sphereOf } from '../../data/tribes';
import { armiesOf } from '../core/armies';
import type { EraKind, EraNow, FacId, GameState } from '../core/types';
import { cheng } from '../core/units';
import { atWar, char, countiesOf, county, facName, log, rand } from '../core/util';
import { type EventDef, makeWar, moveChar } from '../world/evkit';
import { borders, isTribe, power, rankTitle, seats } from '../world/facts';
import { addBuff } from '../world/mods';
import { vacate } from '../world/staff';
import { extent, netWith, sway, warySet, whyNotJoin } from '../world/wary';
import { promote } from '../people/life';
import { canCrown, cede, drift, edge, myEra, peers, stance, victimOf } from '../realm/era';
import { claimant, type Fief, fiefCost, fiefFor, grant, whyGrant } from '../realm/house';
import { giveBack, homesOf } from '../realm/league';
import { ease } from '../realm/strain';
import { type Card, fame, free, GR, legit, like, loyal, M, notice, rulerOf } from './kit';
import { clamp, poor } from './tribe_tales';

const names = (st: GameState, L: FacId[]) => L.map((f) => facName(st, f)).join('、');
/** 这场大变局眼下要不要来问玩家：自己是当事的一家，或者正挨着 */
const asks = (k: EraKind, near: (st: GameState, n: EraNow, me: FacId) => boolean) => (st: GameState) => {
  const n = myEra(st);
  return n && n.k === k && !n.asked && st.facs[n.a]?.alive && free(st, st.player) && near(st, n, st.player) ? st.player : null;
};
const now = (st: GameState) => { const n = myEra(st)!; n.asked = true; return n; };
const choose = (st: GameState, opt: string) => { const n = myEra(st); if (n) n.me = opt; };
const list = (st: GameState) => peers(st, sphereOf(st.player));
/** 近日形势：第几季见分晓 */
const WHEN = '两季后见分晓';

export const ERA_TALES: EventDef[] = [
  {
    id: 'era_zheng', repeat: true,
    who: asks('zheng', () => true),
    when: () => true,
    make: (st, f): Card => {
      const n = now(st), a = n.a, A = st.facs[a], title = rankTitle(a, A.rank + 1), c = M(st, f, 1);
      if (a === f) {
        const no = list(st).filter((o) => o !== f && stance(st, f, o) < 0);
        return {
          title: '群臣劝进', portrait: rulerOf(st, f)?.name, data: { c },
          body: `本国据地最广，群臣联名上表，请进称${title}。使者探得四方之意：${no.length ? `${names(st, no.slice(0, 5))}恐不肯承认` : '各家大多愿意承认'}。${WHEN}。`,
          options: [
            { id: 'shou', label: `受命，进称${title}`, effects: ['位号进一级，不受平日条件所限', '承认的各家：好感 +20，停战八季，小国或请称臣', '不承认的各家：戒心 +22，可能结网共防'] },
            { id: 'bian', label: '先以厚礼遍告四方，再行受命', effects: [`钱 −${c}`, '各家好感 +15，承认者更多', '其余与受命相同'], disabled: poor(st, f, c) },
            { id: 'ci', label: '辞让不受', effects: ['大义 +8，名望 +15', '各家戒心 −12'] },
          ],
        };
      }
      const rk = rankTitle(f, st.facs[f].rank + 1), can = canCrown(st, f) && seats(st, f) >= 12;
      return {
        title: `${facName(st, a)}请承认尊号`, portrait: rulerOf(st, a)?.name, data: { c },
        body: `${facName(st, a)}据地最广，其主${rulerOf(st, a)?.name ?? ''}将进称${title}，使者已至，请本方遣使称贺。承认即奉其为尊，不承认则须防其问罪。${WHEN}。`,
        options: [
          { id: 'ren', label: '遣使称贺', effects: [`${facName(st, a)}好感 +20，停战八季`, '大义 −4，不肯承认的各家好感 −15'] },
          { id: 'ju', label: '拒不承认此号', effects: [`${facName(st, a)}好感 −20`, '大义 +5', '可与其余不肯承认的各家结网'] },
          { id: 'zi', label: `亦进称${rk}，与之抗衡`, effects: ['本方位号进一级，不受平日条件所限', `${facName(st, a)}好感 −35`, '大义 +8，各家对本方戒心 +8'], disabled: can ? undefined : canCrown(st, f) ? '据有十二郡以上方可' : '本方名分已定' },
          { id: 'guan', label: '托辞拖延，不置可否', effects: ['名望 −5', '两方关系不变'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const n = myEra(st), a = n?.a ?? f;
      choose(st, opt === 'bian' ? 'shou' : opt);
      if (opt === 'bian') { st.facs[f].coin -= Number(ev.data?.c); for (const o of list(st)) if (o !== f) like(st, f, o, 15); return; }
      if (opt === 'ren') legit(st, f, -4); else if (opt === 'ju') legit(st, f, 5); else if (opt === 'guan') fame(st, f, -5);
      if (opt !== 'zi' || a === f) return;
      if (canCrown(st, f)) promote(st, f);
      like(st, f, a, -15); legit(st, f, 8);
      for (const o of list(st)) if (o !== f && o !== a) sway(st, f, o, 8);
    },
    ai: (st, f) => (myEra(st)?.a === f ? 'shou' : stance(st, myEra(st)!.a, f) >= 0 ? 'ren' : 'ju'),
  },
  {
    id: 'era_hui', repeat: true,
    who: asks('hui', (st, n, f) => n.a === f || !whyNotJoin(st, f, n.a, 0)),
    when: () => true,
    make: (st, f): Card => {
      const n = now(st), a = n.a;
      if (a === f) {
        const W = warySet(st, f, 20).map((x) => x.o).filter((o) => !whyNotJoin(st, o, f, 20)), c = M(st, f, 1), g = GR(st, f, 0.6), h = W.map((o) => ({ o, L: homesOf(st, f, o).slice(0, 2) })).filter((x) => x.L.length)[0], t = W.filter((o) => borders(st, f, o)).sort((x, y) => power(st, x) - power(st, y))[0];
        return {
          title: '诸侯将会盟', portrait: W[0] && rulerOf(st, W[0])?.name, data: { c, g, o: h?.o ?? '', ids: h?.L.map((x) => x.id).join(',') ?? '', t: t ?? '' },
          body: `近来${names(st, W.slice(0, 5)) || '各家'}使者往来不绝，约期会盟，共讨本国。会期定在半年之后，届时各方将同时发兵。尚有两季可作准备。`,
          options: [
            { id: 'fen', label: '分遣使者，厚结其中数家', effects: [`钱 −${c}`, '戒心最深的三家：戒心 −20，好感 +10'], disabled: poor(st, f, c) },
            { id: 'huan', label: h ? `归还${facName(st, h.o)}故土` : '归还他方故土', effects: h ? [`让出${h.L.map((x) => x.name).join('、')}`, `${facName(st, h.o)}戒心大减，不再赴会`, '大义 +4'] : [], disabled: h ? undefined : '本方未占有各方故土' },
            { id: 'xian', label: t ? `乘其未集，先攻${facName(st, t)}` : '先发制人', effects: t ? [`即刻与${facName(st, t)}开战`, '全军士气 +10，一年半内进攻战力 +12%', '大义 −4'] : [], disabled: t ? undefined : '会盟各家均不接壤' },
            { id: 'shou', label: '整军积粮，据城以待', effects: [`粮 −${g}`, '三年内守备战力 +15%，城中守备 +30%'], disabled: st.facs[f].grain < g ? '粮不足' : undefined },
          ],
        };
      }
      const L = list(st).filter((o) => o !== f && o !== a && !whyNotJoin(st, o, a, 20)), g = GR(st, f, 0.8), e = facName(st, a), c = M(st, a, 0.5);
      return {
        title: '邀赴诸侯之会', portrait: L[0] && rulerOf(st, L[0])?.name, data: { g, c },
        body: `${e}已据天下${cheng(extent(st, a))}。${names(st, L.slice(0, 5)) || '各家'}约定半年之后会盟共讨，使者持书来见，请本方赴会，战后论功分地。`,
        options: [
          { id: 'jia', label: '应约赴会', effects: ['会盟之日加入包围网，与各方一同出兵', `${e}好感 −20`, '会盟各方好感 +10'], disabled: netWith(st, f) ? '本方已在他网之中' : undefined },
          { id: 'liang', label: '不赴会，以粮草相助', effects: [`粮 −${g}`, '会盟各方好感 +12，得以增兵'], disabled: st.facs[f].grain < g ? '粮不足' : undefined },
          { id: 'zhong', label: '两不相助', effects: ['会盟各方好感 −5'] },
          { id: 'bao', label: `将会期告知${e}`, effects: [`${e}好感 +30，赠钱 ${c}`, '会盟各方好感 −30，戒心较浅者不敢赴会', '大义 −3'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const n = myEra(st), a = n?.a ?? '', F = st.facs[f], W = list(st).filter((o) => o !== f && o !== a && !whyNotJoin(st, o, a, 20));
      choose(st, opt);
      if (opt === 'fen') { F.coin -= Number(ev.data?.c); for (const { o } of warySet(st, f, 1).slice(0, 3)) { sway(st, f, o, -20); like(st, f, o, 10); } return; }
      if (opt === 'huan') { const o = String(ev.data?.o); for (const id of String(ev.data?.ids).split(',')) if (id && county(st, id).owner === f) giveBack(st, f, id); st.flags[`aloof_${o}_${f}`] = st.turn + 8; legit(st, f, 2); return; }
      if (opt === 'xian') { const t = String(ev.data?.t); legit(st, f, -4); for (const m of armiesOf(st, f)) m.morale = Math.min(100, m.morale + 10); addBuff(st, F, 'gd_xian', '先发制人', { att: 0.12 }, 6); if (st.facs[t]?.alive) { makeWar(st, f, t); log(st, `${F.name}先行出兵，攻${facName(st, t)}`); } return; }
      if (opt === 'shou') { F.grain -= Number(ev.data?.g); addBuff(st, F, 'gd_bi', '坚壁清野', { def: 0.15, garrison: 0.3 }, 12); return; }
      if (opt === 'jia') { like(st, f, a, -20); for (const o of W) like(st, f, o, 10); return; }
      if (opt === 'liang') { const g = Number(ev.data?.g); F.grain -= g; for (const o of W) { st.facs[o].grain += g / Math.max(1, W.length); st.facs[o].manpower += 3; like(st, f, o, 12); } return; }
      if (opt === 'zhong') { for (const o of W) like(st, f, o, -5); return; }
      F.coin += Number(ev.data?.c); like(st, f, a, 30); legit(st, f, -3);
      for (const o of W) { like(st, f, o, -30); sway(st, a, o, -15); }
    },
    ai: (st, f) => (myEra(st)?.a === f ? 'shou' : 'jia'),
  },
  {
    id: 'era_huan', repeat: true,
    who: asks('huan', (st, n, f) => n.a === f || borders(st, f, n.a)),
    when: () => true,
    make: (st, f): Card => {
      const n = now(st), a = n.a;
      if (a === f) {
        const c = claimant(st, f), R = rulerOf(st, f), p = clamp(0.4 + ((R?.wit ?? 10) + (R?.pol ?? 10) - 20) * 0.03 + (st.facs[f].legit - 50) / 180, 0.2, 0.85), P = fiefFor(st, f, c.id), m = M(st, f, 0.9);
        return {
          title: '宗亲外镇相结', portrait: c.name, data: { c: c.id, p, m, plan: P ? `${P.who}@${P.seat}@${P.sites.join('+')}@${P.kin ? 1 : ''}` : '' },
          body: `${c.name}与外镇将领书信往来日密，朝臣分为两派，邻国使者亦暗中许以援兵。若不早作处置，半年之内国中恐分为二。`,
          options: [
            { id: 'zhao', label: '召其入都，当面对质', effects: [`${cheng(p)}把握：其人谢罪，大义 +6，内忧 −15`, '若失败，两派公开分裂'] },
            { id: 'feng', label: '划地分封，以安其心', effects: P ? [`${P.sites.length}城立为藩属，奉本国为宗主`, `钱 −${fiefCost(st, f)}`, '内忧 −20'] : [], disabled: P ? whyGrant(st, f) ?? undefined : '其地不足以立藩' },
            { id: 'shang', label: '厚赐群臣，逐一安抚', effects: [`钱 −${m}`, '部下忠诚 +8，内忧 −12', '分裂的可能减半'], disabled: poor(st, f, m) },
            { id: 'ren', label: '不予过问', effects: [`${WHEN}，很可能分为两国`] },
          ],
        };
      }
      const e = facName(st, a), b = M(st, f, 0.8), ra = rulerOf(st, a)?.name ?? e;
      return {
        title: `${e}内争将起`, portrait: rulerOf(st, a)?.name, data: { b },
        body: `${e}朝臣分为两派，一派奉${ra}，一派另有所立。两派均遣密使来见，许以边境城邑，请本方届时出兵相助。${WHEN}。`,
        options: [
          { id: 'jiu', label: `许诺扶助${ra}`, effects: ['若其国分裂：得其边境约三城；不接壤，则得对方边郡的宣称', '随即与另一派开战', `${e}好感 +25`] },
          { id: 'xin', label: '许诺扶助另一派', effects: ['若其国分裂：得其边境约三城；不接壤，则得对方边郡的宣称', '随即与旧主开战', '大义 −4'] },
          { id: 'qu', label: '均不许诺，整军待其自乱', effects: [`钱 −${b}`, '若其国分裂：宣称其边境数郡，两年内进攻战力 +10%'], disabled: poor(st, f, b) },
          { id: 'kan', label: '不介入他国之事', effects: ['名望 +3'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const n = myEra(st), a = n?.a ?? '', F = st.facs[f];
      if (a === f) {
        const c = char(st, String(ev.data?.c)), ok = !!c && c.fac === f && c.status === 'active';
        if (opt === 'zhao') {
          if (ok && rand(st) < Number(ev.data?.p)) { vacate(st, c!.id); c!.loyalty = Math.min(100, c!.loyalty + 12); legit(st, f, 6); ease(st, f, -15); notice(st, `${c!.name}入都谢罪`, `${c!.name}单骑入都，交出与外镇往来书信。涉事诸将各自上书请罪，邻国密使连夜离境。`, c!.name); }
          else choose(st, 'fen');
          return;
        }
        if (opt === 'feng') { const [who, seat, s, kin] = String(ev.data?.plan ?? '').split('@'), p: Fief = { who, seat, sites: (s ?? '').split('+'), kin: !!kin }; if (who && grant(st, f, p)) ease(st, f, -20); else choose(st, 'fen'); return; }
        if (opt === 'shang') { F.coin -= Number(ev.data?.m); loyal(st, f, 8); ease(st, f, -12); if (rand(st) < 0.35) choose(st, 'fen'); return; }
        if (rand(st) < 0.75) choose(st, 'fen'); else if (ok && c!.loyalty < 40) moveChar(st, c!.id, 'free');
        return;
      }
      choose(st, opt);
      if (opt === 'jiu') like(st, f, a, 25); else if (opt === 'xin') legit(st, f, -4); else if (opt === 'qu') F.coin -= Number(ev.data?.b); else fame(st, f, 3);
    },
    ai: (st, f) => (myEra(st)?.a === f ? 'shang' : 'jiu'),
  },
  {
    id: 'era_bian', repeat: true,
    who: asks('bian', (st, n, f) => victimOf(st, n.a) === f),
    when: () => true,
    make: (st, f): Card => {
      const n = now(st), t = n.a, T = facName(st, t), L = edge(st, f, t), g = GR(st, f, 0.6), c = M(st, f, 0.9), x = Object.keys(st.facs).filter((o) => o !== t && o !== f && st.facs[o].alive && isTribe(o) && borders(st, o, t) && !atWar(st, o, f)).sort((p, q) => power(st, q) - power(st, p))[0], b = M(st, f, 0.7);
      return {
        title: `${T}合众南下`, portrait: rulerOf(st, t)?.name, data: { g, c, b, x: x ?? '' },
        body: `${T}诸部共推${rulerOf(st, t)?.name ?? '大人'}为首，牧群逐年南移，前锋已近本方边塞。边吏报告，沿边${L.slice(0, 4).map((y) => y.name).join('、')}首当其冲。${WHEN}。`,
        options: [
          { id: 'shou', label: '增筑边塞，据守诸城', effects: [`粮 −${g}`, '边城不失，三年内守备战力 +12%，城中守备 +30%', '届时与其开战'], disabled: st.facs[f].grain < g ? '粮不足' : undefined },
          { id: 'he', label: '岁赐财物，许其互市', effects: [`钱 −${c}`, '停战三年，边城不失', '大义 −5'], disabled: poor(st, f, c) },
          { id: 'qi', label: '内徙边民，弃守塞外', effects: [`让出${L.slice(0, 3).map((y) => y.name).join('、')}`, '停战三年，兵源 +6，其余各城民心 +4', '名望 −10'], disabled: L.length ? undefined : '边境无城可弃' },
          { id: 'jie', label: x ? `约${facName(st, x)}夹击其后` : '约他部夹击其后', effects: x ? [`钱 −${b}`, `${facName(st, x)}与${T}开战，边城不失`] : [], disabled: x ? poor(st, f, b) : '附近没有可约之部' },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const n = myEra(st), t = n?.a ?? '', F = st.facs[f];
      choose(st, opt);
      if (opt === 'shou') { F.grain -= Number(ev.data?.g); addBuff(st, F, 'era_shou', '据塞而守', { def: 0.12, garrison: 0.3 }, 12); return; }
      if (opt === 'he') { F.coin -= Number(ev.data?.c); if (st.facs[t]) st.facs[t].coin += Number(ev.data?.c); like(st, f, t, 25); legit(st, f, -5); return; }
      if (opt === 'qi') { const got = cede(st, f, t, 3); F.manpower += 6; fame(st, f, -10); for (const c of countiesOf(st, f)) c.order = Math.min(100, c.order + 4); if (got.length) log(st, `${F.name}弃守${got.join('、')}，内徙其民`); return; }
      const x = String(ev.data?.x); F.coin -= Number(ev.data?.b);
      if (st.facs[x]?.alive) { st.facs[x].coin += Number(ev.data?.b); st.facs[x].manpower += 8; like(st, f, x, 20); makeWar(st, x, t); }
    },
    ai: () => 'shou',
  },
  {
    id: 'era_fu', repeat: true,
    who: asks('fu', (st, _n, f) => drift(st, list(st)).some((x) => x.to === f)),
    when: () => true,
    make: (st, f): Card => {
      now(st);
      const L = drift(st, list(st)).filter((x) => x.to === f).map((x) => x.o), k = L.reduce((s, o) => s + countiesOf(st, o).length, 0);
      return {
        title: '小国请求归附', portrait: L[0] && rulerOf(st, L[0])?.name, data: { L: L.join(',') },
        body: `${names(st, L)}据地不过数城，介于大国之间，自知难以独立。其使者携图籍来见，请举${k}城归附本国。${WHEN}。`,
        options: [
          { id: 'na', label: '受其图籍，并入本国', effects: [`得约${k}城`, '四邻戒心大增'] },
          { id: 'feng', label: '仍以其主治其地，受其称臣', effects: [`${names(st, L)}成为附庸`, '四邻戒心略增'] },
          { id: 'que', label: '辞而不受，劝其自守', effects: ['大义 +3，名望 +8', `${names(st, L)}好感 +20`, '四邻戒心 −6'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      choose(st, opt);
      if (opt !== 'que') return;
      fame(st, f, 8);
      for (const o of String(ev.data?.L).split(',')) if (st.facs[o]?.alive) like(st, f, o, 20);
      for (const { o } of warySet(st, f)) sway(st, f, o, -6);
    },
    ai: () => 'feng',
  },
];
