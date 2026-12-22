// 史评：终局时按这一局的走法写成。先定谥号（谥法原文），再依次论起家、用兵、治民、用人、名分、远略、得失。
// 每句都是整句，依起居注和局面挑选；旧存档缺了记录的，就少说几句。
import { avgOrder, tallyOf } from './annals';
import { blocSeats, popShare, rivals, totalSeats } from './closing';
import { isFar } from '../data/tribes';
import { isTribe } from './tribe';
import { char, countiesOf, facName, hasTrait, yearOf } from './util';
import { WORK } from './works';
import { hz } from './units';
import { scenarioById } from '../data/scenarios';
import type { GameState } from './types';

export interface Verdict { shi: { id: string; ch: string; en: string; gloss: string }; who: string; paras: { h: string; t: string[] }[] }
/** 谥与谥法原文（《逸周书·谥法解》） */
export const SHI: Record<string, { ch: string; en: string; gloss: string }> = {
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
    order: avgOrder(st, me), works: F.works?.length ?? 0, techs: F.techs.length, legit: F.legit, prestige: F.prestige, seats: blocSeats(st, me), all: totalSeats(st), years: yearOf(st.turn) - yearOf(st.t0),
    tribes: Object.values(st.facs).filter((o) => o.alive && isTribe(o.id) && !isFar(o.id) && o.overlord === me).length,
    far: Object.values(st.facs).filter((o) => o.alive && isFar(o.id) && (st.flags[`feng_${o.id}`] === me || st.rels[[me, o.id].sort().join('|')]?.envoy !== undefined)).length,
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
    ['wu', x.win / 45 + x.take / 60 + (k === 'unify' ? 0.6 : 0)],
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
    x.start <= 0 ? `${A}起于漂泊，无尺土之封，所恃者数人而已。`
      : x.start <= 3 ? `${A}起于微末，初有${x.start}城，四面皆强敌。`
        : x.start <= 25 ? `${A}初据${x.start}城，在群雄之中不算最强，也不算最弱。`
          : `${A}初起便据${x.start}城，带甲之众为一时之冠，天下以为大事可以立就。`,
    x.rulers === 0 ? (x.years >= 30 ? `前后${x.years}年，自少及老，终始其事者一人而已。` : `前后${x.years}年，皆及身而见其成败。`)
      : x.rulers === 1 ? `前后${x.years}年，传位于${B}，父兄之业赖以不坠。` : `前后${x.years}年，历${x.rulers + 1}主，至${B}而有此局。`);

  // 用兵
  const fights = x.win + x.lose, big = [...(st.annals ?? [])].reverse().find((a) => a.k === 'win'), bad = [...(st.annals ?? [])].reverse().find((a) => a.k === 'loss');
  add('用兵',
    !fights ? null
      : fights < 12 ? `其用兵也少，大小不过${fights}战，得地多不以力。`
        : x.win >= x.lose * 3 ? `大小${fights}战，胜者${x.win}，几于战无不克。`
          : x.win >= x.lose ? `大小${fights}战，胜者${x.win}，胜负相参而终能自立。`
            : `大小${fights}战，败多而胜少，屡蹶屡起，其志可称，其术可议。`,
    big && `${big.a}一役破${big.b}，天下始知其不可当。`,
    bad && x.win >= x.lose && `${bad.a}之败，折伤甚众，终身以为戒。`,
    fights >= 12 && x.kill > x.loss * 1.6 ? '能以寡取众，不肯把士卒的性命轻掷。' : fights >= 12 && x.loss > x.kill * 1.3 ? '然而一将功成，枯骨盈野，民间至今有不忍闻其战事者。' : null,
    x.tac >= 8 && '临阵多奇，夜袭、断粮、诱敌、用火，敌将往往堕其计中而不自知。',
    x.xiang >= 3 ? '晚年遣一介之使而下人之国，不战而屈人之兵，善之善者也。' : x.xiang >= 1 ? '间亦以辞命下城，不专恃兵。' : null);

  // 治民
  const W = (F.works ?? []).map((w) => WORK[w]?.name).filter(Boolean).slice(0, 4).join('、');
  add('治民',
    !countiesOf(st, me).length ? null
      : x.order >= 70 ? '其治民也宽，郡县晏然，路有遗物而人不拾。'
        : x.order >= 55 ? '其治民也，不扰不弛，百姓虽未富，亦不思乱。'
          : x.order >= 42 ? '四境初定而民未安枕，赋役之重，父老时有怨言。'
            : '民心始终不附，每下一城，后方必有一城思叛。',
    x.relief >= 4 ? '水旱疾疫，必先赈而后问罪，活人以万计。' : null,
    W && `所兴大役，有${W}，费虽巨万，后世赖之。`,
    x.bao > x.ren * 1.3 && x.bao >= 6 ? '然而遇事多取其利而轻其义，民敬之而不亲。' : x.ren > x.bao * 1.6 && x.ren >= 8 ? '遇事常舍利而取义，当时或笑其迂，久而人皆信之。' : null);

  // 用人
  add('用人',
    x.men >= 40 ? '其得人之盛，一时无两，谋臣如雨，猛将如云。' : x.men >= 15 ? '左右多一时之选，各当其任。' : x.men >= 5 ? '人才不多，而能尽其用。' : countiesOf(st, me).length ? '晚岁左右寥落，能与谋事者屈指可数。' : null,
    x.nujian >= 1 ? '独不能容直言，有以谏而得罪者，识者惜之。' : null,
    x.jian >= 1 ? '又尝杀已降之人，由是远者疑惧，此其大失。' : x.xiang >= 1 && st.flags[`xiang_hou_${me}`] ? '待亡国之君以礼，来者如归。' : null,
    hasTrait(first, '仁德') && x.ren >= x.bao && `${A}以仁厚著称，士之从者，有历患难而不去者。`);

  // 名分
  const emp = String(st.flags.emperor ?? '');
  add('名分',
    F.rank >= 3 ? (x.legit >= 60 ? '及其登极，天下以为当然。' : '及其登极，海内有腹诽而无敢言者。')
      : emp === me ? '奉天子以令不臣，终其世不自称帝，或以为忠，或以为有待。'
        : F.rank === 2 ? '位止于王，去帝一间而不逾，后人论其心迹，各执一词。'
          : F.rank === 1 ? '爵为公而权倾一方，名器之际，尚知有所止。'
            : '始终不受公王之号，以一州牧守终。',
    x.legit < 30 ? '大义有亏，讨之者未尝无辞。' : null);

  // 远略
  add('远略',
    x.tribes >= 4 ? '四夷君长，稽颡于阙下者数部，边郡数十年不闻鸣镝。' : x.tribes >= 1 ? '塞外之众，亦有受其印绶者。' : null,
    x.far >= 5 ? '使节西越葱岭，东浮大海，重译而至者，史不绝书。' : x.far >= 1 ? '尝遣使绝域，中国之名闻于海外。' : null,
    st.flags.fx_dan !== undefined && '亶洲之遇，近于志怪，而使者言之凿凿，姑存其说。');

  // 得失
  const top = rivals(st, me)[0], foe = top ? facName(st, top.f) : '';
  add('得失',
    k === 'unify' ? `合九州于一，自黄巾之乱以来，至${name}而兵戈始息。合之难，守之尤难，此后之事，非本篇所及。`
      : k === 'settle' ? `天下十分，已有其${hz(Math.min(9, Math.round((x.seats / x.all) * 10)))}，知止而不穷兵，使余民得免于锋镝，其识过于拓地者远矣。`
        : k === 'tripod' ? '会盟分疆，论者或讥其不能一统。然数十年间耕者有其田，戍者得还其家，未可以成败论也。'
          : k === 'submit' ? `奉图籍而降，宗庙虽屈，百姓得全。昔人有言：以一人之辱易万户之命，仁者为之。`
            : k === 'fall' ? (x.years <= 6 ? `兴也勃焉，亡也忽焉。以${name}之众，而${x.years}年之间城邑尽失，非独天命，亦人谋之不臧。` : `据地${x.years}年，一旦而失，方其盛时，岂知有今日。后之有国者，可以鉴矣。`)
              : k === 'other' ? `天下终归于${foe || '他人'}。${name}虽不得其全，而当鼎沸之时，能保一方、存其礼乐，亦可谓不辱。`
                : x.seats >= x.all * 0.4 ? '享国最久，拓地最广，而终未能一。岂天命犹有所待，抑筋力已衰而不自知欤？' : '保境数十年，不为天下先，亦不为天下弃。守成之主，史家往往略之，百姓却记得。',
    st.flags.lt_shi === 'zhi' ? '其生前尝见史稿，知史官直书己过，命一字勿改。今所论者，多据此稿。' : st.flags.lt_shi === 'hui' ? '国史多所讳饰，今参以别家记载，仍不能尽信。' : st.flags.lt_shi === 'sha' ? '国史尝经焚毁，更其史官，今从野老遗闻中掇拾如上，读者当自辨之。' : null,
    x.share > 0.5 && k !== 'fall' && '计其户口，海内过半归之。');
  return { shi: { id, ...SHI[id] }, who: B, paras };
}
