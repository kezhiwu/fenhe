// 史评：终局时按这一局的走法写成。先定谥号（谥法原文），再依次论起家、用兵、治民、用人、名分、远略、得失。
// 每句都是整句，依起居注和局面挑选；旧存档缺了记录的，就少说几句。
import { scenarioById } from '../../data/scenarios';
import { isFar } from '../../data/tribes';
import type { GameState } from '../core/types';
import { hz } from '../core/units';
import { char, countiesOf, facName, hasTrait, rk, yearOf } from '../core/util';
import { avgOrder, tallyOf } from '../world/annals';
import { isTribe } from '../world/facts';
import { WORK } from '../econ/works';
import { blocSeats, popShare, rivals, totalSeats } from '../realm/closing';

interface Verdict { shi: { id: string; ch: string; en: string; gloss: string }; who: string; paras: { h: string; t: string[] }[] }
/** 谥与谥法原文（《逸周书·谥法解》） */
const SHI: Record<string, { ch: string; en: string; gloss: string }> = {
  wu: { ch: '武', en: 'Martial', gloss: '克定祸乱曰武' },
  wen: { ch: '文', en: 'Cultured', gloss: '经纬天地曰文' },
  xuan: { ch: '宣', en: 'Far-Famed', gloss: '圣善周闻曰宣' },
  ming: { ch: '明', en: 'Bright', gloss: '照临四方曰明' },
  cheng: { ch: '成', en: 'Accomplished', gloss: '安民立政曰成' },
  huan: { ch: '桓', en: 'Pillar', gloss: '辟土服远曰桓' },
  xiang: { ch: '襄', en: 'Broadening', gloss: '辟地有德曰襄' },
  hui: { ch: '惠', en: 'Kind', gloss: '爱民好与曰惠' },
  jing: { ch: '景', en: 'Luminous', gloss: '布义行刚曰景' },
  zhao: { ch: '昭', en: 'Illustrious', gloss: '圣闻周达曰昭' },
  mu: { ch: '穆', en: 'Solemn', gloss: '布德执义曰穆' },
  zhuang: { ch: '庄', en: 'Stern', gloss: '武而不遂曰庄' },
  xian: { ch: '献', en: 'Yielding', gloss: '聪明睿智曰献' },
  huai: { ch: '怀', en: 'Remembered', gloss: '慈仁短折曰怀' },
  min: { ch: '愍', en: 'Pitied', gloss: '在国逢难曰愍' },
  li: { ch: '厉', en: 'Harsh', gloss: '杀戮无辜曰厉' },
  yang: { ch: '炀', en: 'Scorching', gloss: '去礼远众曰炀' },
};

interface Facts {
  win: number; lose: number; take: number; drop: number; loss: number; kill: number; ren: number; bao: number; relief: number; xiang: number; jian: number; nujian: number; tac: number; rulers: number;
  order: number; works: number; techs: number; legit: number; prestige: number; seats: number; all: number; years: number; tribes: number; far: number; share: number; age: number; start: number; men: number; mighty: number;
}
function facts(st: GameState): Facts {
  const me = st.player, F = st.facs[me], R = char(st, F.ruler), T = (k: Parameters<typeof tallyOf>[1]) => tallyOf(st, k);
  const mine = st.chars.filter((c) => c.fac === me && c.status === 'active' && c.id !== F.ruler);
  return {
    win: T('win'), lose: T('lose'), take: T('take'), drop: T('drop'), loss: T('lossMe'), kill: T('lossFoe'), ren: T('ren'), bao: T('bao'), relief: T('relief'), xiang: T('xiang'), jian: T('jian'), nujian: T('nujian'), tac: T('tac'), rulers: T('rulers'),
    order: avgOrder(st, me), works: F.works?.length ?? 0, techs: F.techs.length, legit: F.legit, prestige: F.prestige, seats: blocSeats(st, me), all: totalSeats(st, me), years: yearOf(st.turn) - yearOf(st.t0),
    tribes: Object.values(st.facs).filter((o) => o.alive && isTribe(o.id) && !isFar(o.id) && o.overlord === me).length,
    far: Object.values(st.facs).filter((o) => o.alive && isFar(o.id) && (st.flags[`feng_${o.id}`] === me || st.rels[rk(me, o.id)]?.envoy !== undefined)).length,
    share: popShare(st, me), age: R ? yearOf(st.turn) - R.born : 40, start: F.startCounties, men: mine.length, mighty: mine.filter((c) => c.lead + c.war + c.wit + c.pol >= 60).length,
  };
}

function pickShi(st: GameState, x: Facts): string {
  const k = st.over?.kind, win = !!st.over?.win;
  if (x.jian >= 3 && x.bao > x.ren) return 'li';
  if (x.nujian >= 2 && x.bao > x.ren) return 'yang';
  if (k === 'fall' || k === 'submit' || !x.seats) {
    if (k === 'submit' && x.ren >= x.bao) return 'xian';
    if (x.age <= 32 && x.ren >= x.bao) return 'huai';
    return x.win > x.lose && x.win >= 10 ? 'zhuang' : 'min';
  }
  const s: [string, number][] = [
    ['wu', x.win / 45 + x.take / 60 + (k === 'unify' ? 0.6 : k === 'tree' ? 0.3 : 0)],
    ['huan', x.tribes * 0.28 + x.far * 0.22 + x.take / 120],
    ['wen', Math.max(0, x.techs - 18) * 0.09 + (st.facs[st.player].works?.some((w) => ['shijing', 'guoshi', 'yutu'].includes(w)) ? 0.4 : 0)],
    ['cheng', Math.max(0, x.order - 58) * 0.06 + x.works * 0.12],
    ['hui', x.relief * 0.2 + (x.ren - x.bao) * 0.03],
    ['xuan', x.mighty * 0.07 + x.legit / 160],
    ['ming', x.rulers >= 1 ? 0.45 + x.works * 0.1 : 0.2],
    ['xiang', x.xiang * 0.3 + x.take / 140],
    ['jing', win ? 0.5 : 0.75],
    ['zhao', x.rulers >= 1 ? 0.3 + x.legit / 200 : x.legit / 250],
    ['mu', k === 'tripod' ? 1.05 + (x.ren - x.bao) * 0.02 : 0],
    ['zhuang', k === 'time' || k === 'other' ? x.win / 70 + 0.3 : 0],
  ];
  return s.sort((a, b) => b[1] - a[1])[0][0];
}

export function verdict(st: GameState): Verdict {
  const me = st.player, F = st.facs[me], x = facts(st), k = st.over?.kind ?? 'time';
  const first = char(st, scenarioById(st.scenario).facs.find((f) => f.id === me)?.ruler) ?? char(st, F.ruler), R = char(st, F.ruler) ?? first;
  const A = first?.name ?? F.name, B = R?.name ?? A, name = F.name;
  const id = pickShi(st, x), paras: Verdict['paras'] = [];
  const add = (h: string, ...t: (string | null | undefined | false)[]) => { const y = t.filter((s): s is string => !!s); if (y.length) paras.push({ h, t: y }); };

  // 起家
  add('起家',
    x.start <= 0 ? `${A}起于流寓，初无封地，部属仅数人。`
      : x.start <= 3 ? `${A}初据${x.start}城，势力微弱，四面皆为强敌。`
        : x.start <= 25 ? `${A}初据${x.start}城，实力居群雄之中。`
          : `${A}初据${x.start}城，兵力为一时之冠。`,
    x.rulers === 0 ? (x.years >= 30 ? `前后${x.years}年，始终由一人主政。` : `前后${x.years}年，其间未曾易主。`)
      : x.rulers === 1 ? `前后${x.years}年，其后由${B}继位，基业得以延续。` : `前后${x.years}年，历${x.rulers + 1}主，末主为${B}。`);

  // 用兵
  const fights = x.win + x.lose, big = [...(st.annals ?? [])].reverse().find((a) => a.k === 'win'), bad = [...(st.annals ?? [])].reverse().find((a) => a.k === 'loss');
  add('用兵',
    !fights ? null
      : fights < 12 ? `用兵较少，前后仅${fights}战，扩展多不依赖武力。`
        : x.win >= x.lose * 3 ? `大小${fights}战，胜${x.win}战，鲜有败绩。`
          : x.win >= x.lose ? `大小${fights}战，胜${x.win}战，互有胜负。`
            : `大小${fights}战，败多胜少，仍屡次重整。`,
    big && `${big.a}一役击败${big.b}，声势由此大振。`,
    bad && x.win >= x.lose && `${bad.a}之败，伤亡甚众。`,
    fights >= 12 && x.kill > x.loss * 1.6 ? '用兵能以寡敌众，注重减少伤亡。' : fights >= 12 && x.loss > x.kill * 1.3 ? '历次战事伤亡甚重，民间负担沉重。' : null,
    x.tac >= 8 && '作战多用奇策，常以夜袭、断粮、诱敌、火攻取胜。',
    x.xiang >= 3 ? '后期多以使节招降他国，不战而得其地。' : x.xiang >= 1 ? '亦曾以交涉取得城池，不专恃武力。' : null);

  // 治民
  const W = (F.works ?? []).map((w) => WORK[w]?.name).filter(Boolean).slice(0, 4).join('、');
  add('治民',
    !countiesOf(st, me).length ? null
      : x.order >= 70 ? '治民宽简，郡县安定，盗贼罕见。'
        : x.order >= 55 ? '治民不扰不弛，百姓虽未富足，亦无变乱。'
          : x.order >= 42 ? '境内初定而赋役较重，民间时有怨言。'
            : '民心始终未附，后方屡有叛乱。',
    x.relief >= 4 ? '遇水旱疾疫，先行赈济，存活者以万计。' : null,
    W && `所兴大役有${W}，耗费甚巨，后世沿用。`,
    x.bao > x.ren * 1.3 && x.bao >= 6 ? '处事重利轻义，百姓敬畏而不亲附。' : x.ren > x.bao * 1.6 && x.ren >= 8 ? '处事重义轻利，久而为各方所信。' : null);

  // 用人
  add('用人',
    x.men >= 40 ? '所得人才为一时之冠，谋臣武将皆备。' : x.men >= 15 ? '左右多为一时之选，各任其职。' : x.men >= 5 ? '人才不多，而能各尽其用。' : countiesOf(st, me).length ? '晚期人才凋零，可与谋事者甚少。' : null,
    x.nujian >= 1 ? '不能容纳直言，有因进谏而获罪者。' : null,
    x.jian >= 1 ? '曾诛杀降者，远方因此疑惧。' : x.xiang >= 1 && st.flags[`xiang_hou_${me}`] ? '以礼待亡国之君，归附者日众。' : null,
    hasTrait(first, '仁德') && x.ren >= x.bao && `${A}以仁厚著称，部属虽历患难而不离去。`);

  // 名分
  const emp = String(st.flags.emperor ?? '');
  add('名分',
    F.rank >= 3 ? (x.legit >= 60 ? '称帝之时，各方多无异议。' : '称帝之时，海内有异议而未敢公开。')
      : emp === me ? '奉天子以令不臣，始终未称帝，后世对其本意评价不一。'
        : F.rank === 2 ? '位止于王，未曾称帝，后世对其本意评价不一。'
          : F.rank === 1 ? '爵至公，权倾一方，未再进号。'
            : '始终不受公王之号，以州牧终其事。',
    x.legit < 30 ? '大义有亏，屡为他方讨伐之名。' : null);

  // 远略
  add('远略',
    x.tribes >= 4 ? '四夷君长入朝归附者数部，边郡数十年无战事。' : x.tribes >= 1 ? '塞外部众亦有受其印绶者。' : null,
    x.far >= 5 ? '使节西越葱岭，东渡大海，远方遣使来朝者见于史册。' : x.far >= 1 ? '曾遣使远国，声名闻于海外。' : null,
    st.flags.fx_dan !== undefined && '使者所报亶洲之事近于传说，姑录以备考。');

  // 得失
  const top = rivals(st, me)[0], foe = top ? facName(st, top.f) : '';
  add('得失',
    k === 'unify' ? `自黄巾起事以来，至${name}始合九州于一，战事平息。此后之事不在本篇之内。`
      : k === 'tree' ? `至「${st.over!.title}」而大业告成，始末见前录。`
      : k === 'settle' ? `据有天下十分之${hz(Math.min(9, Math.round((x.seats / x.all) * 10)))}，不再扩张，百姓免于战事。`
        : k === 'tripod' ? '会盟分疆，虽未一统，其后数十年间农耕得以恢复，戍卒得以还乡。'
          : k === 'submit' ? `奉图籍归降，宗庙虽废，百姓得以保全。`
            : k === 'fall' ? (x.years <= 6 ? `${name}兴起迅速，败亡亦速，${x.years}年之间城邑尽失。` : `据地${x.years}年，终至全部失守。`)
              : k === 'other' ? `天下终归于${foe || '他人'}。${name}虽未能一统，仍得保有一方。`
                : x.seats >= x.all * 0.4 ? '享国最久，拓地最广，而终未完成统一。' : '保境数十年，未争天下，境内得以安定。',
    st.flags.lt_shi === 'zhi' ? '生前曾阅史稿，见有直书己过之处，命勿改动。本篇多据此稿。' : st.flags.lt_shi === 'hui' ? '国史多有讳饰，本篇参以别家记载。' : st.flags.lt_shi === 'sha' ? '国史曾遭焚毁，史官亦被更换，本篇据民间记载编成。' : null,
    x.share > 0.5 && k !== 'fall' && '计其户口，过海内之半。');
  return { shi: { id, ...SHI[id] }, who: B, paras };
}
