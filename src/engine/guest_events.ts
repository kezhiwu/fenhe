// 客军的故事：无家可归时投谁、主人派来的差事、主人身边的谗言，以及别人来投时收不收。
import { neighbors } from './map';
import { active, alive, claim, type EventDef, hurtPct } from './evkit';
import { transfer } from './factions';
import { addTrust, hostWill, joinHost, lendable, scatter } from './guest';
import type { Character, FacId, GameState } from './types';
import { armiesOf, atWar, char, countiesOf, county, enemiesOf, facName, log, rand, rel, size, wandering } from './util';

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
        title: '无家可归', portrait: r?.name, data: Object.fromEntries(hs.map((x, i) => ['h' + i, x.h])),
        body: `${lost ? '城池尽失，' : ''}你带着${Math.max(1, Math.round(batt(st, f) * 1000 / 100) * 100)}人马，天下之大，竟没有一座城肯写你的名字。左右劝道：与其漂泊，不如先寄身一家诸侯，借一座小城养兵，再看时势。${hs.length ? '眼下肯收留你的，有这几家：' : '只是派出去的使者，没有一家给准话。'}`,
        options: [
          ...hs.map((x, i) => ({ id: 'h' + i, label: `投奔${st.facs[x.h].name}`, effects: [x.w.why, (() => { const c = lendable(st, x.h, f); return c ? `借你${c.name}屯驻` : '随军安置，暂不借城'; })(), `从此依附于他，替他办差`] })),
          { id: 'no', label: '不依人，自去寻一座城', effects: ['沿途可借道就食', '攻下或招抚一处无主之城，便可立足', '一年后再问'] },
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
      body: `你手里还没有一座城，兵也只有${Math.max(1, Math.round(batt(st, f)))}营。乡里的后生听说你立过军功，蹲在营门外不肯走；两个贩马的商人路过，愿意听听你的打算；旧日同窗也来了信，问你过得怎样。`,
      options: [
        { id: 'mu', label: '散尽家财，招募乡勇', effects: ['钱 −40，主力加步卒 2 营', '士气 +10'], disabled: st.facs[f].coin < 40 ? '钱不够' : undefined },
        { id: 'shang', label: '请贩马的商人资助', effects: ['钱 +90，马 +3，骑兵半营', '欠下人情：名望 −2'] },
        { id: 'you', label: '拜访名士旧友，广结人望', effects: ['名望 +6，大义 +3，粮 +50', '也许有人愿意随你'] },
      ],
    }),
    apply: (st, f, opt) => {
      const F = st.facs[f];
      st.flags.kj_xiang_at = st.turn + 4;
      const a = armiesOf(st, f).sort((x, y) => size(y) - size(x))[0];
      if (opt === 'mu') { F.coin -= 40; if (a) { a.inf += 2; a.morale = Math.min(100, a.morale + 10); } return; }
      if (opt === 'shang') { F.coin += 90; F.horse += 3; F.prestige = Math.max(0, F.prestige - 2); if (a) a.cav += 0.5; return; }
      F.prestige += 6; F.legit = Math.min(100, F.legit + 3); F.grain += 50;
      const c = st.chars.filter((x) => x.status === 'free' && x.lead + x.war + x.wit + x.pol < 46).sort((x, y) => y.pol + y.wit - x.pol - x.wit)[Math.floor(rand(st) * 6)];
      if (c && rand(st) < 0.45) { c.status = 'active'; c.fac = f; c.loyalty = 72; c.loc = undefined; log(st, `${c.name}慕名来投${F.name}`); }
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
        title: '讨贼的差事', portrait: hr, data,
        body: `境内有山贼聚众数千，劫掠商旅，烧了两处乡亭。${hr}想起你来：“客军闲着也是闲着，何不替我走一趟？”`,
        options: [
          { id: 'a', label: `令${w}领兵进剿`, effects: ['兵马略有折损', '得贼赃：钱粮各一份，名望 +6', '宾主之谊 +10'] },
          { id: 'b', label: '先讨粮饷再出兵', effects: ['主人拨粮 60、钱 40', '名望 +4', '宾主之谊 +3'] },
          { id: 'c', label: '招降贼首，收为己用', effects: ['大义 −3，兵员 +2 营', '宾主之谊 −5'] },
          { id: 'd', label: '称兵少，不去', effects: ['宾主之谊 −12'] },
        ],
      };
      if (k === 'liang') return {
        title: '催粮的差事', portrait: hr, data,
        body: `${hr}军中乏粮，托你就近筹措一批，秋后还你。乡里大户推说收成不好，仓里却满着。`,
        options: [
          { id: 'a', label: `令${o}挨家劝募`, effects: ['主人与你各得粮一份', '宾主之谊 +8'] },
          { id: 'b', label: '开自家的仓，送去', effects: ['粮 −60', '宾主之谊 +16，名望 +3'] },
          { id: 'c', label: '派兵强征', effects: ['粮 +90 归你，宾主之谊 +4', '大义 −5，驻地民心 −12'] },
        ],
      };
      if (k === 'shou') return {
        title: '守边的差事', portrait: hr, data,
        body: `${facName(st, enemiesOf(st, h)[0] ?? 'none')}的游骑连日出没，${hr}请你移营到最前面去：“有将军在，我睡得着。”话说得好听，谁都明白这是拿客军挡刀。`,
        options: [
          { id: 'a', label: '移营当前，立木为信', effects: ['兵马折损一成', '名望 +8，宾主之谊 +12', '全军士气 +5'] },
          { id: 'b', label: '守城不出，趁机练兵', effects: ['全军士气 +15', '宾主之谊 −3'] },
          { id: 'c', label: '劝他遣使求和', effects: ['谋政出众者有四成把握说动两家罢兵', '说不动时宾主之谊 −8'] },
        ],
      };
      if (k === 'shi') {
        const n = neighborOf(st, h, f);
        const nm = n ? facName(st, n) : '邻郡';
        return {
          title: '出使的差事', portrait: hr, data: { ...data, n: n ?? '' },
          body: `${hr}想与${nm}修好，身边找不出会说话的人，便请你代为走一趟，礼物都备好了。`,
          options: [
            { id: 'a', label: '尽心替主人说合', effects: [`主人与${nm}好感 +20`, '宾主之谊 +8，名望 +3'] },
            { id: 'b', label: '席间多说自己几句', effects: [`你与${nm}好感 +25`, '宾主之谊 −2'] },
            { id: 'c', label: '推辞不去', effects: ['宾主之谊 −8'] },
          ],
        };
      }
      const slander = best(st, h, 'pol');
      const sn = slander && slander.id !== H.ruler ? slander.name : '帐下旧人';
      return {
        title: '枕边谗言', portrait: hr, with: slander && slander.id !== H.ruler ? slander.name : undefined, data: { ...data, s: slander?.id ?? '' },
        body: `你待士卒宽厚，附近的豪杰渐渐往你营里走。${sn}对${hr}说：“客军得人心，不是好事，宜早作打算。”这话传到了你耳朵里。`,
        options: [
          { id: 'a', label: '登门剖白，自请减兵', effects: ['兵马 −1 营', '宾主之谊 +12'] },
          { id: 'b', label: '备厚礼，请他多美言', effects: ['钱 −60', '宾主之谊 +7'] },
          { id: 'c', label: '暗中结交城里不得志的人', effects: ['埋下内应：日后反客为主胜算 +15%', '宾主之谊 −8'] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const F = st.facs[f], g = F.guest;
      if (!g || !alive(st, g.host)) return;
      const h = g.host, H = st.facs[h];
      g.done += 1; g.next = st.turn + 3 + Math.floor(rand(st) * 2);
      const big = armiesOf(st, f).sort((a, b) => size(b) - size(a))[0];
      const k = String(ev.data?.k) as Chai;
      if (k === 'zei') {
        if (opt === 'a') { hurtPct(big, 0.08); F.grain += 50; F.coin += 50; F.prestige += 6; addTrust(st, f, 10); log(st, `${F.name}替${H.name}剿平山贼`); }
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
            F.prestige += 6; addTrust(st, f, 6); log(st, `${F.name}从中说合，${H.name}与${facName(st, e)}罢兵`);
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
        body: `${hr}卧病，屏退左右，握着你的手说：“我诸子不才，守不住这份家业。这几年你做的事，我都看在眼里。我死之后，这里的事，你替我看着。”帐外，他的旧部神色各异。`,
        options: [
          { id: 'a', label: '泣拜辞谢，愿辅其子', effects: ['名望 +15，大义 +10', '宾主之谊 +20，主人增拨两营兵马'] },
          { id: 'b', label: '受命权领近郊诸城', effects: ['你驻地所在的郡，城池都归你管', '其余诸城仍归他的儿子，部分旧部不服'] },
          { id: 'c', label: '请他立字为据，日后再议', effects: ['宣称其治所所在的郡', '宾主之谊 −10'] },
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
        body: `${r?.name ?? O.name}失了城池，带着${Math.max(1, Math.round(batt(st, o) * 10)) * 100}人来到界上，愿托身门下。左右议论不一：有人说穷鸟入怀，不可不救；有人说此人非久居人下者，留着是祸。`,
        options: [
          { id: 'a', label: c ? `借他${c.name}屯驻` : '收为客军', effects: [c ? `${c.name}暂借给他，他替你守边` : '随军安置', '他成为你的附庸，随你征战', '大义 +4'] },
          { id: 'b', label: '留在身边，不给城池', effects: ['他成为你的附庸，难免怏怏：好感 −10', '大义 +1'] },
          { id: 'c', label: '赠些钱粮，请他另寻去处', effects: ['粮 −40，钱 −40', '与他好感 +10'] },
          { id: 'd', label: '趁他势穷，缴了他的械', effects: ['得他一半兵马', '大义 −12，他从此散伙'] },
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
