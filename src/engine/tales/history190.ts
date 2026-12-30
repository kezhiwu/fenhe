// 190 年以后、官渡以前的结构性事件（184、190 两个开局都有）：讨董论功、韩馥让冀州、东郡告急、兖州无主、青州兵。
// 只给一处落脚和一份人心，州里其余的城要自己去收。
import { armiesOf, moveArmy } from '../core/armies';
import type { FacId, GameState } from '../core/types';
import { cheng } from '../core/units';
import { atWar, char, countiesOf, county, log, rand, rel, size, turnOf as T } from '../core/util';
import { active, alive, anfu, claim, type EventDef, hurtPct, largest, makeWar, ruledBy, tellWorld } from '../world/evkit';
import { neighbors } from '../world/map';
import { addBuff } from '../world/mods';
import { kill } from '../people/life';
import { breakUp, enlist, junOf, postable, postName, transfer } from '../realm/factions';

const early = (st: GameState) => st.scenario === '184' || st.scenario === '190';
const borders = (st: GameState, a: string, b: string) => countiesOf(st, a).some((c) => neighbors(c.id).some((n) => county(st, n).owner === b));
const legit = (st: GameState, f: FacId, n: number) => { const F = st.facs[f]; F.legit = Math.max(0, Math.min(100, F.legit + n)); };
const bestWit = (st: GameState, f: FacId) => st.chars.filter((c) => c.status === 'active' && c.fac === f && st.facs[f].ruler !== c.id).sort((a, b) => b.wit - a.wit)[0];
const batt = (st: GameState, f: FacId) => armiesOf(st, f).reduce((s, a) => s + size(a), 0);

/** 能图冀州的人：袁绍；玩家只要与韩馥接壤、名望够、帐下有谋士，也行 */
function jiSuitor(st: GameState): FacId | null {
  if (!alive(st, 'hanfu') || st.player === 'hanfu' || st.facs.hanfu.ruler !== 'hanfu' || !active(st, 'hanfu', 'hanfu')) return null;
  const P = st.player;
  if (P !== 'yuan' && !st.facs[P].overlord && st.facs[P].prestige >= 40 && borders(st, P, 'hanfu') && !atWar(st, P, 'hanfu') && (bestWit(st, P)?.wit ?? 0) >= 14) return P;
  return alive(st, 'yuan') && st.facs.yuan.ruler === 'yuanshao' && borders(st, 'yuan', 'hanfu') && !atWar(st, 'yuan', 'hanfu') ? 'yuan' : null;
}
/** 兖州缺主时有资格入主的人 */
function yanSuitor(st: GameState): FacId | null {
  if (!alive(st, 'liudai') || st.player === 'liudai') return null;
  const P = st.player, F = st.facs[P];
  if (P !== 'cao' && !F.overlord && F.prestige >= 40 && borders(st, P, 'liudai') && !atWar(st, P, 'liudai') && batt(st, P) >= 6) return P;
  return alive(st, 'cao') && st.facs.cao.ruler === 'caocao' && !atWar(st, 'cao', 'liudai') ? 'cao' : null;
}

export const HISTORY190: EventDef[] = [
  // —— 初平二年：讨董论功（190 开局的唯一一次封赏；184 开局在平黄巾后已封过） ——
  {
    id: 'h_taodong',
    who: (st) => {
      if (st.scenario !== '190') return null;
      const l = Object.keys(st.facs).filter((f) => alive(st, f) && f !== 'dong' && !st.facs[f].rebel && !st.facs[f].overlord && (f === st.player || ['cao', 'liubei', 'sunce'].includes(f))
        && st.facs[f].wins + st.facs[f].caps > 0 && countiesOf(st, f).length <= 6);
      return l.length ? l : null;
    },
    when: (st) => st.turn === T(191, 0) && !!postable(st, st.player).length,
    make: (st, f) => {
      const F = st.facs[f], m = F.wins + 2 * F.caps, n = m >= 9 ? 4 : m >= 5 ? 3 : m >= 2 ? 2 : 1;
      const ps = postable(st, f).slice(0, 3).map((j) => ({ j, ids: junOf(st, j, ['none']).slice(0, n) }));
      return {
        title: '讨董论功', portrait: '袁绍', data: Object.fromEntries(ps.map((p, i) => ['p' + i, p.ids.join(',')])),
        body: `酸枣会盟一年，出战者寥寥，盟主袁绍升帐论功。本军胜仗${F.wins}场，攻取${F.caps}处，诸侯均无异议。数郡长官空缺，袁绍愿表奏一处，任由选择。此为联军解散前最后一次授官。`,
        options: [
          ...ps.map((p, i) => ({ id: 'p' + i, label: `请表奏为${postName(st, p.ids)}`, effects: [`得${p.ids.map((id) => county(st, id).name).join('、')}`, '名望 +5'] })),
          { id: 'no', label: '辞谢，请诸侯再度进兵', effects: ['名望 +18，大义 +10', '主力加兵 2 营，全军士气 +10'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const F = st.facs[f];
      const ids = String(ev.data?.[opt] ?? '').split(',').filter((id) => id && county(st, id).owner === 'none');
      if (!ids.length) { F.prestige += 18; legit(st, f, 10); const a = largest(st, f); if (a) a.inf += 2; for (const x of armiesOf(st, f)) x.morale = Math.min(100, x.morale + 10); return; }
      for (const id of ids) { transfer(st, id, f); county(st, id).order = 50; }
      if (county(st, F.capital).owner !== f) F.capital = ids[0];
      F.prestige += 5;
      log(st, `讨董论功，${F.name}得${ids.map((id) => county(st, id).name).join('、')}`);
    },
  },
  // —— 初平二年：图冀州 ——
  {
    id: 'h_jizhou',
    who: jiSuitor,
    when: (st) => early(st) && st.turn >= T(191, 1) && st.turn <= T(192, 3),
    make: (st, f) => {
      const w = f === 'yuan' && active(st, 'fengji', 'yuan') ? char(st, 'fengji')! : bestWit(st, f);
      const p = Math.round(Math.max(0.35, Math.min(0.85, 0.4 + ((w?.wit ?? 12) - 12) * 0.035 + (st.facs[f].prestige - 40) * 0.003)) * 10);
      return {
        title: '图冀州', portrait: w?.name, data: { p },
        body: `${w?.name ?? '谋士'}屏退左右进言：韩馥据有冀州，兵力虽众而性怯；若密约公孙瓒南下，再遣辩士陈说利害，邺城可不战而得。冀州九郡各有守将，得邺城不等于得冀州。`,
        options: [
          { id: 'take', label: '约公孙瓒南下，遣说客入邺', effects: [`${cheng(p / 10)}把握：韩馥让出邺城，沮授、田丰等人随城来归`, '冀州其余各城自守：宣称其地，三年内招抚更易成', '若失败，韩馥有所戒备，好感 −30'] },
          { id: 'war', label: '弃用此计，公开出兵', effects: ['与韩馥开战', '两年内围城 +20%，全军士气 +10', '大义 −5'] },
          { id: 'ally', label: '与韩馥结盟，合力讨董', effects: ['与韩馥同盟，好感 +40', '大义 +8，粮 +120'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const F = st.facs[f];
      const JI = ['weijun', 'julu', 'changshan', 'zhongshan', 'hejian', 'anping', 'qinghe', 'zhaoguo'];
      if (opt === 'ally') { const r = rel(st, f, 'hanfu'); r.ally = true; r.opinion = Math.max(r.opinion + 40, 50); legit(st, f, 8); F.grain += 120; log(st, `${F.name}与韩馥结盟`); return; }
      if (opt === 'war') { makeWar(st, f, 'hanfu'); addBuff(st, F, 'x_jizhou', '兵向冀州', { siege: 0.2 }, 8); for (const a of armiesOf(st, f)) a.morale = Math.min(100, a.morale + 10); legit(st, f, -5); claim(st, f, JI.slice(0, 3)); return; }
      if (f === st.player && rand(st) >= Number(ev.data?.p ?? 6) / 10) { rel(st, f, 'hanfu').opinion -= 30; log(st, `${F.name}遣使游说韩馥，未获允从`); return; }
      const hf = char(st, 'hanfu');
      const keep = ['zhaoguo'].filter((id) => county(st, id).owner === 'hanfu');
      const n = batt(st, 'hanfu');
      breakUp(st, 'hanfu', f, { sites: [...junOf(st, 'weijun', ['hanfu']), ...(f === 'yuan' && f !== st.player ? keep : [])], follow: ['jushou', 'tianfeng', 'shenpei', 'zhanghe', 'gaolan', 'xinping', 'xinpi', 'quyi'], troops: Math.min(0.6, 8 / Math.max(1, n)), order: 48 });
      if (hf && hf.status === 'active') { hf.fac = 'none'; hf.status = 'free'; }
      claim(st, f, JI); anfu(st, f, '冀州', 12);
      if (f !== 'yuan' && alive(st, 'yuan')) rel(st, f, 'yuan').opinion -= 40;
      F.prestige += 8;
      log(st, `韩馥让邺城与${F.name}，冀州诸郡观望未附`);
      if (f !== st.player) tellWorld(st, '韩馥让冀州', '袁绍用逢纪之计，迫使韩馥让出邺城，自领冀州牧，耿武、闵纯拔刀阻拦未果。冀州其余各郡闭门观望，尚未归附。', '袁绍', [], borders(st, st.player, f));
    },
    ai: () => 'take',
  },
  // —— 初平二年：东郡告急 ——
  {
    id: 'h_dongjun',
    who: (st) => (alive(st, 'cao') && st.facs.cao.ruler === 'caocao' ? 'cao' : null),
    when: (st) => early(st) && st.turn >= T(191, 2) && st.turn <= T(192, 0) && alive(st, 'qiaomao') && st.player !== 'qiaomao' && !atWar(st, 'cao', 'qiaomao'),
    make: () => ({
      title: '东郡告急', portrait: '曹操',
      body: '刘岱杀桥瑁，以王肱代领东郡。黑山于毒、白绕等率十余万众乘机进犯，王肱无力抵御，濮阳告急。东郡父老遣使求援，袁绍亦承诺：能退敌者，上表举为东郡太守。',
      options: [
        { id: 'ok', label: '领兵入东郡，在濮阳迎击白绕', effects: ['主力折损一成，击退黑山', '濮阳开城归附；东郡其余县城观望未附（宣称其地）', '名望 +5'] },
        { id: 'yao', label: '以精兵袭击黑山后方，迫其撤围', effects: ['主力折损两成，与张燕结怨', '名望 +14，获黑山辎重：粮 +100、马 4', '宣称东郡'] },
        { id: 'no', label: '不予介入，屯田养兵', effects: ['粮 +100', '桥瑁旧部自守东郡'] },
      ],
    }),
    apply: (st, f, opt) => {
      const F = st.facs[f];
      const q = char(st, 'qiaomao');
      const seat = opt === 'ok' ? ['dongjun'] : [];
      breakUp(st, 'qiaomao', opt === 'ok' ? f : 'none', { sites: seat, troops: 0.3, order: 50 });
      if (q && q.status !== 'dead') kill(st, q, '为刘岱所杀', true);
      if (opt === 'no') { F.grain += 100; }
      else {
        hurtPct(largest(st, f), opt === 'ok' ? 0.1 : 0.2);
        F.prestige += opt === 'ok' ? 5 : 14; claim(st, f, ['dongjun']);
        if (opt === 'yao') { F.grain += 100; F.horse += 4; if (alive(st, 'zhangyan')) rel(st, f, 'zhangyan').opinion -= 40; }
        else { const a = largest(st, f); if (a && county(st, 'dongjun').owner === f) { moveArmy(st, a, 'dongjun'); a.order = { k: 'hold' }; a.dest = undefined; } }
      }
      if (f !== st.player) tellWorld(st, '曹操领东郡', '刘岱杀东郡太守桥瑁，黑山军随即进犯东郡。曹操领兵在濮阳击破白绕，袁绍上表举其为东郡太守。', '曹操', [], borders(st, st.player, f));
    },
  },
  // —— 初平三年：刘岱死于黄巾，兖州无主 ——
  {
    id: 'h_yanzhou',
    who: yanSuitor,
    when: (st) => early(st) && st.turn >= T(192, 1) && st.turn <= T(193, 3),
    make: (st, f) => ({
      title: '兖州无主', portrait: '陈宫',
      body: `青州黄巾号称百万，涌入兖州。刺史刘岱不听鲍信劝阻，仓促出战，兵败身死。陈宫求见，愿说服州中官员迎立新任州牧；各郡守将是否听命，取决于能否击退黄巾。${f === 'cao' ? '济北相鲍信亦遣使前来，愿合力作战。' : ''}`,
      options: [
        { id: 'take', label: '受迎领州，先入刺史治所', effects: ['刘岱治所归属本方，陈宫来归', '兖州各城自守：宣称其地，三年内招抚更易成', ...(alive(st, 'huangjin') && st.player !== 'huangjin' ? ['与青州黄巾开战'] : [])] },
        { id: 'fight', label: '暂不领州，先破黄巾', effects: ['主力折损一成，名望 +12，大义 +5', '陈宫来投；宣称兖州', ...(alive(st, 'huangjin') && st.player !== 'huangjin' ? ['与青州黄巾开战'] : [])] },
        { id: 'no', label: '不予介入', effects: ['大义 +8', '兖州诸郡各自为政'] },
      ],
    }),
    apply: (st, f, opt) => {
      const F = st.facs[f];
      const YAN = ['jiyin', 'taishan', 'shanyang', 'dongjun', 'chenliu', 'jibei'];
      const cap = st.facs.liudai.capital;
      const ld = char(st, 'liudai');
      breakUp(st, 'liudai', opt === 'take' ? f : 'none', { sites: opt === 'take' ? [cap] : [], troops: 0.4, order: 48 });
      if (ld && ld.status !== 'dead') kill(st, ld, '为黄巾所杀', true);
      if (opt === 'no') { legit(st, f, 8); return; }
      enlist(st, 'chengong', f);
      claim(st, f, YAN.filter((j) => !['zhangmiao'].includes(county(st, j).owner)));
      if (opt === 'take') anfu(st, f, '兖州', 12); else { hurtPct(largest(st, f), 0.1); F.prestige += 12; legit(st, f, 5); }
      if (alive(st, 'huangjin') && st.player !== 'huangjin' && st.facs.huangjin.minor) makeWar(st, f, 'huangjin');
      if (f === 'cao' && alive(st, 'baoxin') && st.player !== 'baoxin') { const r = rel(st, f, 'baoxin'); r.ally = true; r.opinion = Math.max(r.opinion, 60); if (alive(st, 'huangjin') && st.facs.huangjin.minor && st.player !== 'huangjin') makeWar(st, 'baoxin', 'huangjin'); }
      log(st, opt === 'take' ? `陈宫迎${F.name}入主兖州` : `刘岱败死，${F.name}进讨黄巾`);
      if (f !== st.player) tellWorld(st, '曹操入主兖州', '刘岱死于青州黄巾之手，陈宫、鲍信迎曹操领兖州牧。州中诸郡或附或拒，曹操一面征讨黄巾，一面安抚州郡。', '曹操', [], borders(st, st.player, f));
    },
    ai: () => 'take',
  },
  // —— 初平三年冬：青州兵 ——
  {
    id: 'h_qingzhoubing',
    who: (st) => {
      if (!alive(st, 'huangjin') || st.player === 'huangjin' || !st.facs.huangjin.minor) return null;
      const l = Object.keys(st.facs).filter((f) => alive(st, f) && atWar(st, f, 'huangjin') && !st.facs[f].rebel && (f === st.player || f === 'cao') && borders(st, f, 'huangjin'));
      return l.includes(st.player) ? st.player : l[0] ?? (alive(st, 'cao') && atWar(st, 'cao', 'huangjin') && st.player !== 'cao' ? 'cao' : null);
    },
    when: (st, f) => early(st) && st.turn >= T(192, 3) && st.turn <= T(196, 0) && (f !== st.player || countiesOf(st, 'huangjin').length <= 3 || batt(st, 'huangjin') < 3),
    make: (st) => ({
      title: '青州兵', portrait: char(st, st.facs.huangjin.ruler)?.name ?? '管亥',
      body: '入冬以来，青州黄巾处境窘迫，男女百余万口随军，其中能战者三十万。黄巾致书营中，提及曹操昔年在济南毁坏神坛、与中黄太乙之道相合。其众有意归降，但恐遭坑杀。',
      options: [
        { id: 'jing', label: '择其精锐，编为青州兵', effects: ['主力加步卒 6 营，此后六年军饷 +8%', '黄巾散去，其地无主', '兵员 +4 营'] },
        { id: 'tun', label: '全数受降，授田安置', effects: ['所据诸城人口各 +1，粮 −120', '大义 +10，名望 +8', '黄巾散去，其地无主'] },
        { id: 'san', label: '给粮遣散', effects: ['粮 −60，大义 +5', '主力加兵 1 营', '黄巾散去，其地无主'] },
      ],
    }),
    apply: (st, f, opt) => {
      const F = st.facs[f];
      breakUp(st, 'huangjin', 'none');
      // 济北相鲍信助曹操击黄巾，战死阵中；于禁等旧部归了曹操，济北城另择其主
      if (f === 'cao' && ruledBy(st, 'baoxin') === 'baoxin' && st.player !== 'baoxin') {
        breakUp(st, 'baoxin', f, { sites: [st.facs.baoxin.capital], follow: ['yujin'], troops: 0.5 });
        kill(st, char(st, 'baoxin')!, '救曹操力战而死', true);
        log(st, '济北相鲍信战死，旧部归曹操');
      }
      if (opt === 'jing') { const a = largest(st, f); if (a) a.inf += 6; F.manpower += 4; addBuff(st, F, 'x_qzb', '青州兵', { inf: 0.05, upkeep: 0.08 }, 24); }
      else if (opt === 'tun') { F.grain = Math.max(0, F.grain - 120); legit(st, f, 10); F.prestige += 8; for (const c of countiesOf(st, f)) c.pop += 1; }
      else { F.grain = Math.max(0, F.grain - 60); legit(st, f, 5); const a = largest(st, f); if (a) a.inf += 1; }
      log(st, `青州黄巾降于${F.name}`);
      if (f !== st.player) tellWorld(st, '青州兵', '曹操追击黄巾至济北，收降卒三十余万，选其精锐编为“青州兵”。', '曹操');
    },
    ai: () => 'jing',
  },
];
