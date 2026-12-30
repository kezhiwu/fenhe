// 客军的故事：无家可归时投谁、主人派来的差事、主人身边的谗言，以及别人来投时收不收。
import { armiesOf } from '../core/armies';
import type { Character, FacId, GameState } from '../core/types';
import { atWar, char, countiesOf, county, enemiesOf, facName, log, rand, rel, size, wandering } from '../core/util';
import { active, alive, claim, type EventDef, hurtPct } from '../world/evkit';
import { neighbors } from '../world/map';
import { outsider } from '../world/spheres';
import { join } from '../world/staff';
import { transfer } from '../realm/factions';
import { addTrust, hostWill, joinHost, lendable, scatter } from '../realm/guest';

const rulerOf = (st: GameState, f: FacId) => char(st, st.facs[f]?.ruler);
const batt = (st: GameState, f: FacId) => armiesOf(st, f).reduce((s, a) => s + size(a), 0);
const host = (st: GameState, f: FacId) => st.facs[f]?.guest?.host;
const best = (st: GameState, f: FacId, k: 'lead' | 'war' | 'wit' | 'pol') => st.chars.filter((c) => c.status === 'active' && c.fac === f).sort((a, b) => b[k] - a[k])[0] as Character | undefined;
const hostsFor = (st: GameState, f: FacId) => Object.keys(st.facs).filter((h) => h !== f && alive(st, h)).map((h) => ({ h, w: hostWill(st, h, f) })).filter((x) => x.w.ok).sort((a, b) => b.w.v - a.w.v).slice(0, 3);
/** 正在向玩家求收留的电脑势力 */
const comer = (st: GameState): FacId | null => Object.keys(st.facs).find((o) => o !== st.player && wandering(st, o) && !st.facs[o].rebel && !st.flags[`kj_lai_${o}`] && hostWill(st, st.player, o).ok) ?? null;

type Chai = 'zei' | 'liang' | 'shou' | 'shi' | 'chan';
/** 这回派什么差事：看主人眼下缺什么 */
function chaiOf(st: GameState, f: FacId): Chai {
  const h = host(st, f)!;
  const g = st.facs[f].guest!;
  const war = enemiesOf(st, h).length > 0;
  const seq: Chai[] = war ? ['shou', 'liang', 'zei', 'chan', 'shi'] : ['zei', 'shi', 'liang', 'chan', 'shi'];
  return seq[g.done % seq.length];
}
const neighborOf = (st: GameState, h: FacId, f: FacId) => {
  const s = new Set(countiesOf(st, h).flatMap((c) => neighbors(c.id)).map((n) => county(st, n).owner));
  return [...s].filter((o) => o !== 'none' && o !== h && o !== f && alive(st, o) && !st.facs[o].rebel && !atWar(st, h, o)).sort((a, b) => rel(st, h, a).opinion - rel(st, h, b).opinion)[0];
};

export const GUEST_EVENTS: EventDef[] = [
  // —— 无家可归 ——
  {
    id: 'kj_ben', repeat: true,
    who: (st) => st.player,
    when: (st, f) => wandering(st, f) && st.turn >= Number(st.flags.kj_ben_at ?? 0),
    make: (st, f) => {
      const hs = hostsFor(st, f);
      const lost = st.facs[f].adrift !== undefined && st.turn - st.facs[f].adrift! <= 1;
      const r = rulerOf(st, f);
      return {
        title: '失去据点', portrait: r?.name, data: Object.fromEntries(hs.map((x, i) => ['h' + i, x.h])),
        body: `${lost ? '城池尽失，' : ''}本方现有兵马${Math.max(1, Math.round(batt(st, f) * 1000 / 100) * 100)}人，未据有任何城邑。左右建议暂时依附一方诸侯，借城养兵，等待时机。${hs.length ? '下列势力愿意收留：' : '目前尚无势力愿意收留。'}`,
        options: [
          ...hs.map((x, i) => ({ id: 'h' + i, label: `投奔${st.facs[x.h].name}`, effects: [x.w.why, (() => { const c = lendable(st, x.h, f); return c ? `借予${c.name}屯驻` : '随军安置，暂不借城'; })(), `依附该势力，承担其委派的任务`] })),
          { id: 'no', label: '不依附他人，自行夺取城邑', effects: ['行军途中可借道并就地取粮', '攻下或招抚一处无主之城，即可立足', '一年后可重新决定'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      st.flags.kj_ben_at = st.turn + 4;
      if (opt === 'no') { st.facs[f].prestige += 3; return; }
      const h = String(ev.data?.[opt] ?? '');
      if (alive(st, h)) joinHost(st, f, h);
    },
  },
  // —— 无城的主公募兵筹粮 ——
  {
    id: 'kj_xiang', repeat: true,
    who: (st) => (!countiesOf(st, st.player).length && !st.facs[st.player].guest && !st.facs[st.player].court ? st.player : null),
    when: (st, f) => st.turn > st.t0 + 2 && st.turn >= Number(st.flags.kj_xiang_at ?? 0) && batt(st, f) < 8,
    make: (st, f) => ({
      title: '乡里募兵', portrait: rulerOf(st, f)?.name,
      body: `本方尚无城邑，兵力仅${Math.max(1, Math.round(batt(st, f)))}营。乡里青年有意从军，两名贩马商人愿意商谈资助，旧日同窗亦来信问候。`,
      options: [
        { id: 'mu', label: '出资招募乡勇', effects: ['钱 −40，主力加步卒 2 营', '士气 +10'], disabled: st.facs[f].coin < 40 ? '钱不足' : undefined },
        { id: 'shang', label: '请马商资助', effects: ['钱 +90，马 +3，骑兵半营', '欠下人情：名望 −2'] },
        { id: 'you', label: '拜访名士旧友', effects: ['名望 +6，大义 +3，粮 +50', '可能有人前来投效'] },
      ],
    }),
    apply: (st, f, opt) => {
      const F = st.facs[f];
      st.flags.kj_xiang_at = st.turn + 4;
      const a = armiesOf(st, f).sort((x, y) => size(y) - size(x))[0];
      if (opt === 'mu') { F.coin -= 40; if (a) { a.inf += 2; a.morale = Math.min(100, a.morale + 10); } return; }
      if (opt === 'shang') { F.coin += 90; F.horse += 3; F.prestige = Math.max(0, F.prestige - 2); if (a) a.cav += 0.5; return; }
      F.prestige += 6; F.legit = Math.min(100, F.legit + 3); F.grain += 50;
      const c = st.chars.filter((x) => x.status === 'free' && !outsider(f, x) && x.lead + x.war + x.wit + x.pol < 46).sort((x, y) => y.pol + y.wit - x.pol - x.wit)[Math.floor(rand(st) * 6)];
      if (c && rand(st) < 0.45) { join(st, c, f, 72); log(st, `${c.name}前来投效${F.name}`); }
    },
  },
  // —— 主人派来的差事 ——
  {
    id: 'kj_chai', repeat: true,
    who: (st) => (host(st, st.player) ? st.player : null),
    when: (st, f) => { const g = st.facs[f].guest; return !!g && alive(st, g.host) && st.turn >= g.next; },
    make: (st, f) => {
      const h = host(st, f)!, H = st.facs[h], hr = rulerOf(st, h)?.name ?? H.name;
      const k = chaiOf(st, f);
      const data = { k, h };
      const w = best(st, f, 'war')?.name ?? '部将', o = best(st, f, 'pol')?.name ?? '属吏';
      if (k === 'zei') return {
        title: '委派：讨伐山贼', portrait: hr, data,
        body: `${hr}境内有山贼数千，劫掠商旅，焚毁两处乡亭，委派本方出兵讨伐。`,
        options: [
          { id: 'a', label: `派${w}领兵进剿`, effects: ['兵力略有损失', '缴获钱粮各一份，名望 +6', '宾主之谊 +10'] },
          { id: 'b', label: '先取得粮饷再出兵', effects: ['主人拨给粮 60、钱 40', '名望 +4', '宾主之谊 +3'] },
          { id: 'c', label: '招降贼首，编入本部', effects: ['大义 −3，兵员 +2 营', '宾主之谊 −5'] },
          { id: 'd', label: '以兵少为由推辞', effects: ['宾主之谊 −12'] },
        ],
      };
      if (k === 'liang') return {
        title: '委派：筹措军粮', portrait: hr, data,
        body: `${hr}军中缺粮，委派本方就近筹措，约定秋后归还。当地大户以歉收为由推托，实际仍有存粮。`,
        options: [
          { id: 'a', label: `派${o}逐户劝募`, effects: ['主人与本方各得粮一份', '宾主之谊 +8'] },
          { id: 'b', label: '由本方存粮支应', effects: ['粮 −60', '宾主之谊 +16，名望 +3'] },
          { id: 'c', label: '派兵强征', effects: ['本方得粮 90，宾主之谊 +4', '大义 −5，驻地民心 −12'] },
        ],
      };
      if (k === 'shou') return {
        title: '委派：戍守边境', portrait: hr, data,
        body: `${facName(st, enemiesOf(st, h)[0] ?? 'none')}的骑兵连日袭扰，${hr}委派本方移驻最前沿，以客军承担防御。`,
        options: [
          { id: 'a', label: '移驻前沿，立栅固守', effects: ['兵力损失一成', '名望 +8，宾主之谊 +12', '全军士气 +5'] },
          { id: 'b', label: '据城防守，整训士卒', effects: ['全军士气 +15', '宾主之谊 −3'] },
          { id: 'c', label: '建议主人遣使求和', effects: ['四成可能：两方停战（须有谋或政出众的部下）', '若失败，宾主之谊 −8'] },
        ],
      };
      if (k === 'shi') {
        const n = neighborOf(st, h, f);
        const nm = n ? facName(st, n) : '邻郡';
        return {
          title: '委派：出使邻国', portrait: hr, data: { ...data, n: n ?? '' },
          body: `${hr}有意与${nm}修好，委派本方代为出使，礼物已经备妥。`,
          options: [
            { id: 'a', label: '全力促成主人与该国修好', effects: [`主人与${nm}好感 +20`, '宾主之谊 +8，名望 +3'] },
            { id: 'b', label: '借机为本方结交该国', effects: [`本方与${nm}好感 +25`, '宾主之谊 −2'] },
            { id: 'c', label: '推辞', effects: ['宾主之谊 −8'] },
          ],
        };
      }
      const slander = best(st, h, 'pol');
      const sn = slander && slander.id !== H.ruler ? slander.name : '部将';
      return {
        title: '主人起疑', portrait: hr, with: slander && slander.id !== H.ruler ? slander.name : undefined, data: { ...data, s: slander?.id ?? '' },
        body: `本方军中待遇宽厚，附近豪杰陆续前来投效。${sn}向${hr}进言，称客军深得人心，应早作防备。`,
        options: [
          { id: 'a', label: '当面说明，主动裁减兵力', effects: ['兵马 −1 营', '宾主之谊 +12'] },
          { id: 'b', label: '厚赠进言者', effects: ['钱 −60', '宾主之谊 +7'] },
          { id: 'c', label: '暗中结交城中失意官员', effects: ['安置内应：日后夺取主人基业的胜算 +15%', '宾主之谊 −8'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const F = st.facs[f], g = F.guest;
      if (!g || !alive(st, g.host)) return;
      const h = g.host, H = st.facs[h];
      g.done += 1; g.next = st.turn + 4 + Math.floor(rand(st) * 3);
      const big = armiesOf(st, f).sort((a, b) => size(b) - size(a))[0];
      const k = String(ev.data?.k) as Chai;
      if (k === 'zei') {
        if (opt === 'a') { hurtPct(big, 0.08); F.grain += 50; F.coin += 50; F.prestige += 6; addTrust(st, f, 10); log(st, `${F.name}为${H.name}平定山贼`); }
        else if (opt === 'b') { hurtPct(big, 0.05); F.grain += 60; F.coin += 40; H.grain = Math.max(0, H.grain - 60); F.prestige += 4; addTrust(st, f, 3); }
        else if (opt === 'c') { if (big) big.inf += 2; F.legit = Math.max(0, F.legit - 3); addTrust(st, f, -5); }
        else addTrust(st, f, -12);
      } else if (k === 'liang') {
        if (opt === 'a') { const n = 40 + 3 * (best(st, f, 'pol')?.pol ?? 10); H.grain += n; F.grain += Math.round(n * 0.4); addTrust(st, f, 8); }
        else if (opt === 'b') { F.grain = Math.max(0, F.grain - 60); H.grain += 60; F.prestige += 3; addTrust(st, f, 16); }
        else { F.grain += 90; F.legit = Math.max(0, F.legit - 5); const c = county(st, F.capital); if (c.owner === f) c.order = Math.max(0, c.order - 12); addTrust(st, f, 4); }
      } else if (k === 'shou') {
        if (opt === 'a') { hurtPct(big, 0.1); F.prestige += 8; addTrust(st, f, 12); for (const a of armiesOf(st, f)) a.morale = Math.min(100, a.morale + 5); }
        else if (opt === 'b') { for (const a of armiesOf(st, f)) a.morale = Math.min(100, a.morale + 15); addTrust(st, f, -3); }
        else {
          const e = enemiesOf(st, h)[0];
          const wit = Math.max(best(st, f, 'wit')?.wit ?? 0, best(st, f, 'pol')?.pol ?? 0);
          if (e && !st.facs[e].rebel && rand(st) < 0.4 + (wit - 14) * 0.03) {
            for (const [a, b] of [[h, e], [f, e]] as const) { const r = rel(st, a, b); r.war = false; r.score = 0; r.truce = 6; }
            F.prestige += 6; addTrust(st, f, 6); log(st, `${F.name}居中斡旋，${H.name}与${facName(st, e)}停战`);
          } else addTrust(st, f, -8);
        }
      } else if (k === 'shi') {
        const n = String(ev.data?.n ?? '');
        if (opt === 'a') { if (alive(st, n)) rel(st, h, n).opinion = Math.min(100, rel(st, h, n).opinion + 20); F.prestige += 3; addTrust(st, f, 8); }
        else if (opt === 'b') { if (alive(st, n)) rel(st, f, n).opinion = Math.min(100, rel(st, f, n).opinion + 25); addTrust(st, f, -2); }
        else addTrust(st, f, -8);
      } else {
        if (opt === 'a') { if (big) big.inf = Math.max(0.3, big.inf - 1); addTrust(st, f, 12); }
        else if (opt === 'b') { F.coin -= 60; addTrust(st, f, 7); }
        else { st.flags[`kj_in_${f}`] = true; addTrust(st, f, -8); }
      }
    },
  },
  // —— 主人病重，托以州事：名望、谊分都够的客人才等得到 ——
  {
    id: 'kj_tuo', repeat: true,
    who: (st) => (host(st, st.player) ? st.player : null),
    when: (st, f) => {
      const g = st.facs[f].guest!, h = g.host;
      return g.trust >= 65 && g.done >= 4 && !st.flags[`kj_tuo_${h}`] && st.facs[f].prestige >= 45 && active(st, st.facs[h].ruler, h)
        && Number(rulerOf(st, h)?.born ?? 999) + 52 <= 184 + Math.floor((st.turn - 1) / 4) && rand(st) < 0.2;
    },
    make: (st, f) => {
      const h = host(st, f)!, hr = rulerOf(st, h)?.name ?? '';
      return {
        title: '托以州事', portrait: hr, data: { h },
        body: `${hr}病重，表示诸子难以守住基业，希望本方在其身后代理政务。其旧部对此反应不一。`,
        options: [
          { id: 'a', label: '辞谢，愿辅佐其子', effects: ['名望 +15，大义 +10', '宾主之谊 +20，主人增拨兵力两营'] },
          { id: 'b', label: '接受委托，代理附近诸城', effects: ['获得驻地所在郡的全部城邑', '其余城邑由其子继承，部分旧部不服'] },
          { id: 'c', label: '要求立下文书，日后再议', effects: ['获得其治所所在郡的宣称', '宾主之谊 −10'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const h = String(ev.data!.h), F = st.facs[f], H = st.facs[h];
      st.flags[`kj_tuo_${h}`] = true;
      if (opt === 'a') { F.prestige += 15; F.legit = Math.min(100, F.legit + 10); addTrust(st, f, 20); const a = armiesOf(st, f).sort((x, y) => size(y) - size(x))[0]; if (a) a.inf += 2; }
      else if (opt === 'b') {
        const jun = county(st, F.capital).jun;
        for (const c of countiesOf(st, h).filter((x) => x.jun === jun && x.id !== H.capital)) transfer(st, c.id, f);
        rel(st, f, h).opinion -= 15; F.guest = undefined;
        log(st, `${H.name}以${county(st, jun).name}托付${F.name}`);
      } else { claim(st, f, [county(st, H.capital).jun]); addTrust(st, f, -10); }
    },
  },
  // —— 别人来投 ——
  {
    id: 'kj_lai', repeat: true,
    who: (st) => (comer(st) && !st.facs[st.player].overlord ? st.player : null),
    when: () => true,
    make: (st, f) => {
      const o = comer(st)!, O = st.facs[o], r = rulerOf(st, o);
      const c = lendable(st, f, o);
      return {
        title: `${r?.name ?? O.name}来投`, portrait: r?.name, data: { o, c: c?.id ?? '' },
        body: `${r?.name ?? O.name}失去全部城邑，率${Math.max(1, Math.round(batt(st, o) * 10)) * 100}人抵达边境，请求依附。群臣意见不一：或主张收留以示仁义，或认为其人不会久居人下，收留将成后患。`,
        options: [
          { id: 'a', label: c ? `借予${c.name}屯驻` : '收为客军', effects: [c ? `${c.name}暂借予其屯驻，由其协防边境` : '随军安置', '对方成为附庸，随本方作战', '大义 +4'] },
          { id: 'b', label: '随军安置，不授城邑', effects: ['对方成为附庸，但有所不满：好感 −10', '大义 +1'] },
          { id: 'c', label: '资助钱粮，请其另投他方', effects: ['粮 −40，钱 −40', '对方好感 +10'] },
          { id: 'd', label: '乘其势弱，收缴兵器', effects: ['获得其半数兵力', '大义 −12，其势力就此解散'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const o = String(ev.data!.o), F = st.facs[f];
      st.flags[`kj_lai_${o}`] = st.turn;
      if (!alive(st, o)) return;
      if (opt === 'a' || opt === 'b') {
        joinHost(st, o, f, opt === 'a');
        F.legit = Math.min(100, F.legit + (opt === 'a' ? 4 : 1));
        if (opt === 'b') rel(st, f, o).opinion -= 10;
      } else if (opt === 'c') { F.grain = Math.max(0, F.grain - 40); F.coin -= 40; rel(st, f, o).opinion += 10; }
      else {
        const n = batt(st, o) / 2;
        const a = armiesOf(st, f).find((x) => x.loc === F.capital) ?? armiesOf(st, f)[0];
        if (a) a.inf += n;
        F.legit = Math.max(0, F.legit - 12);
        scatter(st, o);
      }
    },
  },
];
