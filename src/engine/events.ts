// 事件：正史为骨架、演义名场面为分支。玩家的事件弹卡片，电脑势力自动选。另含使命检查。
import { allyAcceptance, defect, makeAlliance, makePeace, peaceAcceptance } from './diplo';
import { ESTATE_EVENTS } from './estates';
import { neighbors } from './map';
import type { Army, FacId, GameEvent, GameState, PeaceTerm } from './types';
import { applyTerms, demandTerms, offerTerms, termText } from './peace';
import { peaceWill } from './diplo';
import { allied, armiesOf, atWar, char, countiesOf, county, elapsed, enemiesOf, facName, log, rand, rel, size, tale, turnOf as T } from './util';
import { kill, seats } from './life';
import { active, addMod, alive, type EventDef, hurt, hurtPct, largest, owns } from './evkit';
import { HISTORY } from './history';
import { HISTORY184 } from './history184';
import { HISTORY190 } from './history190';
import { HISTORY191 } from './history191';
import { HISTORY194 } from './history194';
import { PEOPLE_EVENTS } from './people_events';
import { PEOPLE_CHAINS } from './people_chains';
import { PEOPLE_TALES } from './people_tales';
import { GUEST_EVENTS } from './guest_events';
import { FOREIGN_TALES } from './foreign_tales';
import { TRIBE_TALES } from './tribe_tales';
import { scenarioById } from '../data/scenarios';
import { armyName, refreshName } from './names';
import { note, tally, weigh, weighAfter } from './annals';
import { LATE_TALES } from './late_tales';

const QING = ['pingyuan', 'jinan', 'lean', 'qiguo', 'beihai', 'donglai'];
const JI = ['weijun', 'zhaoguo', 'julu', 'changshan', 'zhongshan', 'bohai', 'hejian', 'qinghe', 'anping'];
/** 某州（或几个郡）下的全部地点，含县城关隘 */
const inJun = (st: GameState, juns: string[]) => st.counties.filter((c) => juns.includes(c.jun));
/** 事件画像用主公本人（势力名已改成“某某军”，对不上人物） */
const rulerName = (st: GameState, f: string) => st.chars.find((c) => c.id === st.facs[f]?.ruler)?.name ?? st.facs[f]?.name ?? '';

export { JI, QING };

const INTRO184: Record<string, string> = {
  liubei: '张角以太平道惑众，三十六方同日而起。幽州黄巾犯涿郡，太守刘焉出榜招募义兵。你本是中山靖王之后，织席贩履为业，与关羽、张飞结为兄弟，得马商张世平、苏双资助，聚乡勇数百，交关羽统领。随校尉邹靖讨贼立功，朝廷自有封赏。',
  cao: '朝廷拜你为骑都尉，率骑兵赴颍川，与皇甫嵩、朱儁合讨波才。黄巾围长社甚急，此战若胜，可望出任郡国之职。你尚无一兵一卒是自己的，眼下要做的，是立功、得地、聚人。',
  sunce: '你以下邳丞从右中郎将朱儁讨黄巾，募乡里少年及淮泗精兵千余人。程普、黄盖、韩当诸人随你左右。宛城张曼成拥众数万，正是先登立功之时。',
  dong: '你久镇凉州，羌胡畏服，现为河东太守，麾下西凉兵马精悍。朝廷倚重皇甫嵩、卢植讨贼，若他们失利，以你代之也未可知。汉室衰微，河东距洛阳不过数日之程。',
  gongsunzan: '你出身辽西，师事卢植，现为辽东属国长史，常领数十骑出塞御胡。乌桓、鲜卑在侧，幽州黄巾又起，正是以武功立名之时。',
  huangjin: '苍天已死，黄天当立，岁在甲子，天下大吉。三十六方同日举事，冀州、颍川、南阳、汝南、东郡、幽州皆已响应。汉廷遣皇甫嵩、朱儁、卢植来讨。守住广宗、下曲阳，四处攻取郡县，让太平道传遍天下。',
};
const INTRO190: Record<string, string> = {
  cao: '你散家财于陈留己吾起兵，得卫兹资助，夏侯惇、曹仁诸人来投，兵五千，屯于酸枣。诸将日置酒高会，无人肯西进。董卓焚洛阳、劫天子西迁，正是一战定天下之机，可惜兵少。',
  liubei: '你为高唐令，与关羽、张飞同寝共食。关东诸侯并起讨董，你兵少地狭，北边的公孙瓒是你的同学，或可依之。',
  sunce: '你为长沙太守，闻关东起兵，即率众北上，途中杀荆州刺史王叡、南阳太守张咨，与袁术合兵于鲁阳。华雄、吕布挡在前面，洛阳就在眼前。',
  yuan: '关东诸侯推你为盟主。你身为渤海太守，地不过一郡，冀州牧韩馥却坐拥冀州。讨董之名在你，实利在他人。',
  dong: '你废立天子，诛杀大臣，关东诸侯群起而攻。洛阳四面受敌，不如挟天子西迁长安，凭关中之固，坐观关东内乱。',
};
const INTRO: Record<string, string> = {
  cao: '袁绍尽起冀、青、幽、并四州之兵，号称十万，屯于黎阳，欲渡河南下。我军兵少粮缺，屯驻官渡一线。天下诸侯各怀心思：刘表坐观成败，孙策虎视江东，关中诸将首鼠两端，刘备又在汝南起事。守住大河一线，经营屯田，再图北进。',
  yuan: '公孙瓒已灭，河北四州尽入我手。曹操挟天子于许都，兵不满三万。今当渡河南下，直取许都，奉迎天子。只是谋士之间意见不一，许攸贪财，诸子争嗣，须防祸起萧墙。',
  liubei: '徐州一败，妻子为曹操所虏，关羽暂留曹营。如今寄身汝南，只有张飞、赵云、简雍、孙乾几人相随，兵不过数千。北边袁绍与曹操相持，南边刘表是同宗。先求立足之地，再访贤才。',
  sunce: '江东六郡初定，曹操与袁绍相持于官渡，许都空虚。可西取江夏，报杀父之仇；也可北袭许都，迎天子。只是许贡的门客还在暗处。',
  liubiao: '荆州带甲十万，沃野千里，北有曹操，东有孙策。袁绍遣使求援，曹操也来示好。坐保江汉，还是趁乱北上？',
  liuzhang: '益州天府之国，四塞险固。北边张鲁据汉中，以五斗米道聚众，与我为仇；州中东州兵与本地大族又不和。',
};
/** 寻常年景的数目随疆域水涨船高：不少于 min，约合一季粮入的三成 */
const big = (st: GameState, f: FacId, min: number) => Math.max(min, Math.round(((st.facs[f].income?.grain ?? 0) * 0.3) / 10) * 10);
const BASE: EventDef[] = [
  {
    id: 'intro',
    who: (st) => st.player,
    when: (st) => st.turn === st.t0,
    make: (st, f) => ({
      title: st.scenario === '184' ? '中平元年春' : st.scenario === '190' ? '初平元年春' : '建安五年春',
      portrait: rulerName(st, f),
      body: (st.scenario === '184' ? INTRO184[f] : st.scenario === '190' ? INTRO190[f] : INTRO[f])
        ?? `天下大乱，${st.facs[f].name}据有 ${countiesOf(st, f).filter((c) => c.kind === 'seat').length} 个郡。${scenarioById(st.scenario).desc}先站稳脚跟，再图天下。`,
      options: [{ id: 'ok', label: '开始', effects: ['点任何一处都能看到详情；左下切换地图模式', '点军团下令：固守、移动、进攻相邻的地点', '「决议」里可以称公称王、收附庸、立储'] }],
    }),
    apply: () => {},
  },
  {
    // 继位等通知：只有一个“知道了”的选项，效果已经生效
    id: 'notice', repeat: true,
    who: () => null,
    when: () => false,
    make: () => ({ title: '', body: '', options: [{ id: 'ok', label: '知道了', effects: [] }] }),
    apply: () => {},
  },
  {
    id: 'sunce_death',
    who: () => 'sunce',
    when: (st) => st.turn >= T(200, 1) && alive(st, 'sunce') && active(st, 'sunce') && st.facs.sunce.ruler === 'sunce',
    make: () => ({
      title: '孙策遇刺', portrait: '孙策',
      body: '孙策在丹徒出猎，被许贡的门客刺伤，不久身亡，年仅二十六。临终把印绶交给弟弟孙权，嘱托张昭、周瑜辅佐他：“率江东之众阵前决胜、与天下争雄，你不如我；举贤任能、让人人尽心、保住江东，我不如你。”',
      options: [{ id: 'ok', label: '江东易主', effects: ['孙策身亡，孙权继位', '孙氏势力的名望 −10', '张昭受托孤之重，辅佐孙权'] }],
    }),
    apply: (st) => {
      const ce = char(st, 'sunce')!;
      const F = st.facs.sunce;
      const qu = char(st, 'sunquan');
      st.flags.sunceDead = true;
      F.prestige = Math.max(0, F.prestige - 10);
      if (!qu || qu.status !== 'active' || qu.fac !== 'sunce') { kill(st, ce, '遇刺身亡'); return; } // 孙权不在江东：照常立嗣
      ce.status = 'dead';
      for (const a of st.armies) if (a.gen === 'sunce') a.gen = undefined;
      F.ruler = 'sunquan'; refreshName(st, F);
      st.flags.reign_sunce = st.turn;
      const zz = char(st, 'zhangzhao');
      if (zz && zz.status === 'active' && zz.fac === 'sunce') { zz.regent = 'sunquan'; tale(st, zz, '受孙策临终之托，辅佐孙权'); }
      for (const c of st.counties) if (c.governor === 'sunquan') c.governor = undefined;
      log(st, '孙策遇刺身亡，孙权继位');
    },
  },
  {
    id: 'liubei_runan',
    who: () => 'cao',
    when: (st) => st.turn >= T(200, 1) && st.turn <= T(201, 0) && owns(st, 'cao', 'runan') && alive(st, 'liubei') && atWar(st, 'cao', 'liubei'),
    make: () => ({
      title: '刘备汝南起事', portrait: '刘备',
      body: '刘备与黄巾余部刘辟等合兵于汝南，遥应袁绍，郡县多叛，许都以南震动。',
      options: [
        { id: 'suppress', label: '遣曹仁讨之', effects: ['钱 −40', '汝南民心 +10', '曹仁所部士气 −10'] },
        { id: 'zhao', label: '赦刘辟，专购刘备', effects: ['钱 −80，兵员 +2 营', '汝南民心 +5，与刘备好感 −20'] },
        { id: 'ignore', label: '无暇南顾', effects: ['汝南民心 −30', '有四成可能汝南郡城倒向刘备'] },
      ],
    }),
    apply: (st, f, opt) => {
      const c = county(st, 'runan');
      if (opt === 'suppress') {
        st.facs.cao.coin -= 40; c.order = Math.min(100, c.order + 10);
        const a = st.armies.find((x) => x.gen === 'caoren'); if (a) a.morale -= 10;
      } else if (opt === 'zhao') {
        st.facs.cao.coin -= 80; st.facs.cao.manpower += 2; c.order = Math.min(100, c.order + 5); rel(st, 'cao', 'liubei').opinion -= 20;
      } else {
        c.order = Math.max(0, c.order - 30);
        if (rand(st) < 0.4) {
          for (const a of st.armies.filter((x) => x.loc === 'runan' && x.fac === 'cao')) a.loc = 'yingchuan';
          c.owner = 'liubei'; c.captured = st.turn; c.queue = []; c.governor = undefined;
          st.armies.push({ id: 'a' + st.nextId++, fac: 'liubei', inf: 2.5, cav: 0, arc: 0.5, morale: 70, loc: 'runan', order: { k: 'hold' } });
          log(st, '刘备、刘辟据汝南');
        }
      }
    },
    ai: () => 'suppress',
  },
  {
    id: 'tianfeng',
    who: () => 'yuan',
    when: (st) => st.turn === T(200, 1) && active(st, 'tianfeng', 'yuan') && atWar(st, 'cao', 'yuan'),
    make: () => ({
      title: '田丰进谏', portrait: '田丰',
      body: '田丰进谏：“曹公善于用兵，变化莫测，兵虽少，也不可轻敌。不如与他久耗，分派精骑骚扰其边境，让他不得安宁。我军不劳而他先困，不出两年，可坐等其败。”',
      options: [
        { id: 'adopt', label: '采纳持久之策', effects: ['袁军守方战力 +10%，持续 8 季', '曹军厌战 +12'] },
        { id: 'jail', label: '以沮众之罪下狱', effects: ['田丰入狱，不再可用', '名望 +5', '袁军攻方战力 +10%，持续 4 季'] },
      ],
    }),
    apply: (st, f, opt) => {
      if (opt === 'adopt') { addMod(st, 'yuan', 'def+', '持久之策', 8); if (st.facs.cao) st.facs.cao.exhaustion += 12; st.flags.tianfeng = 'adopt'; }
      else {
        const t = char(st, 'tianfeng')!;
        t.status = 'captive'; t.captor = 'yuan';
        if (st.facs.yuan.steward === 'tianfeng') st.facs.yuan.steward = undefined;
        st.facs.yuan.prestige += 5; addMod(st, 'yuan', 'att+', '急攻', 4); st.flags.tianfeng = 'jail';
      }
    },
    ai: (st) => (rand(st) < 0.7 ? 'jail' : 'adopt'),
  },
  {
    id: 'guanyu_leave',
    who: () => 'cao',
    when: (st) => active(st, 'guanyu', 'cao') && st.turn >= T(200, 2) && (!!st.flags.slain_yanliang || !!st.flags.slain_wenchou || st.turn >= T(201, 0)),
    make: (st) => ({
      title: '挂印封金', portrait: '关羽',
      body: `${st.flags.slain_yanliang ? '关羽于万军之中刺杀颜良，斩其首而还。' : ''}关羽把所受赏赐尽数封存，留书告辞，要去寻找刘备。左右想追，曹操说：“各为其主，不必追了。”`,
      options: [
        { id: 'let', label: '彼各为其主，任其离去', effects: ['关羽离去，投奔刘备', '大义 +8，名望 +5'] },
        { id: 'keep', label: '厚待强留', effects: ['名望 −5', '关羽留下，但忠诚降到 25，随时可能出走'] },
      ],
    }),
    apply: (st, f, opt) => {
      const g = char(st, 'guanyu')!;
      if (opt === 'let') {
        for (const a of st.armies) if (a.gen === 'guanyu') a.gen = undefined;
        for (const c of st.counties) if (c.governor === 'guanyu') c.governor = undefined;
        g.fac = alive(st, 'liubei') ? 'liubei' : alive(st, 'liubiao') ? 'liubiao' : 'none'; g.status = g.fac === 'none' ? 'free' : 'active'; g.loyalty = 80;
        if (g.fac === 'liubei') g.loyalty = 100;
        st.facs.cao.legit = Math.min(100, st.facs.cao.legit + 8); st.facs.cao.prestige += 5;
        st.flags.guanyuLeft = true;
        log(st, '关羽挂印封金，过关南下');
      } else {
        st.facs.cao.prestige -= 5; g.loyalty = 25; g.loyMod = -35;
      }
    },
    ai: () => 'let',
  },
  {
    id: 'xuyou',
    who: () => 'yuan',
    when: (st) => st.turn >= T(200, 3) && st.turn <= T(202, 0) && active(st, 'xuyou', 'yuan') && atWar(st, 'cao', 'yuan') && alive(st, 'cao'),
    make: () => ({
      title: '许攸家人犯法', portrait: '许攸',
      body: '许攸家人犯法，审配把他的妻儿收押下狱。许攸愤愤不平，又献“分兵袭许”之计不被采纳，夜里常有怨言。左右密报：许攸似有二心。',
      options: [
        { id: 'pardon', label: '宽赦其家人，厚加抚慰', effects: ['钱 −60', '许攸忠诚 +30，留在袁营'] },
        { id: 'punish', label: '依法处置，以正纲纪', effects: ['大义 +3', '许攸多半投奔曹操，泄露乌巢屯粮之所'] },
      ],
    }),
    apply: (st, f, opt) => {
      const x = char(st, 'xuyou')!;
      if (opt === 'pardon') { st.facs.yuan.coin -= 60; x.loyalty = Math.min(100, x.loyalty + 30); x.loyMod += 25; st.flags.xuyou = 'yuan'; return; }
      st.facs.yuan.legit = Math.min(100, st.facs.yuan.legit + 3);
      if (rand(st) < 0.85) {
        defect(st, 'xuyou', 'cao');
        st.flags.xuyou = 'cao';
        if (st.player !== 'cao') st.flags.wuchaoPlan = st.turn + 1;
      } else st.flags.xuyou = 'yuan';
    },
    ai: (st) => (rand(st) < 0.85 ? 'punish' : 'pardon'),
  },
  {
    id: 'xuyou_cao',
    who: () => 'cao',
    when: (st) => st.flags.xuyou === 'cao' && !st.flags.wuchaoPlan && !st.flags.wuchao,
    make: () => ({
      title: '许攸夜奔', portrait: '许攸',
      body: '许攸夜投曹营，曹操来不及穿鞋便出来相迎，拍手笑道：“子远来了，我的大事成了！”许攸说：“袁军辎重万余车，屯在故市、乌巢，守备松懈。若以轻兵奇袭，烧其粮草，不出三日，袁军自败。”',
      options: [
        { id: 'raid', label: '亲率五千步骑，夜袭乌巢', effects: ['胜算八成（袁军有备则更低），本季末见分晓', '若成：袁军存粮只剩四成，全军士气 −30，主力折半、余部折损一成半', '若败：主力折损 2 营、士气 −15'] },
        { id: 'doubt', label: '恐其有诈，按兵不动', effects: ['许攸留作谋士，乌巢之机错过'] },
      ],
    }),
    apply: (st, f, opt) => { if (opt === 'raid') st.flags.wuchaoPlan = st.turn; else st.flags.wuchao = 'skipped'; },
    ai: () => 'raid',
  },
  {
    id: 'wuchao_guard',
    who: () => 'yuan',
    when: (st) => st.flags.xuyou === 'cao' && !st.flags.wuchao && !st.flags.guardAsked,
    make: () => ({
      title: '乌巢告急？', portrait: '沮授',
      body: '许攸投了曹操。沮授进言：“应派蒋奇另领一军守在乌巢外围，以防曹军偷袭。”乌巢屯粮万余车，只有淳于琼一万人看守。',
      options: [
        { id: 'guard', label: '遣蒋奇增援乌巢', effects: ['最大的一支军团抽走 3 营', '曹军奇袭胜算大减'] },
        { id: 'trust', label: '淳于琼足以守之', effects: ['不分兵'] },
      ],
    }),
    apply: (st, f, opt) => { st.flags.guardAsked = true; if (opt === 'guard') { hurt(largest(st, 'yuan'), 3); st.flags.guarded = true; } },
    ai: (st) => (rand(st) < 0.3 ? 'guard' : 'trust'),
  },
  {
    id: 'wuchao',
    who: () => ['cao', 'yuan'],
    when: (st) => !!st.flags.wuchaoResult && !st.flags.wuchao,
    make: (st, f) => {
      const ok = st.flags.wuchaoResult === 'burned';
      return {
        title: ok ? '火烧乌巢' : '乌巢之战', portrait: ok ? '曹操' : '淳于琼',
        body: ok
          ? '曹操亲率步骑五千，都打着袁军旗号，衔枚缚马，夜里从小路出发，每人抱一捆柴。到了乌巢便围营放火，营中大乱。斩淳于琼，粮草辎重尽数烧毁。'
          : '曹军夜袭乌巢，淳于琼早有防备，坚营固守。天明后袁军援兵大至，曹军死伤甚众，引兵退还。',
        options: [{ id: 'ok', label: f === 'cao' ? (ok ? '天助我也' : '收拾残兵') : ok ? '大势去矣' : '淳于琼立功', effects: ok ? ['袁军存粮剩四成', '袁军主力折半、余部折损一成半，全军士气 −30', '曹操名望 +15'] : ['曹军主力折损 2 营、士气 −15'] }],
      };
    },
    apply: () => {},
  },
  {
    id: 'zhanghe',
    who: () => 'yuan',
    when: (st) => st.flags.wuchao === 'burned' && active(st, 'zhanghe', 'yuan') && atWar(st, 'cao', 'yuan'),
    make: () => ({
      title: '郭图之谮', portrait: '张郃',
      body: '乌巢失守，郭图自愧献计有误，反在袁绍面前诬陷张郃：“张郃听说我军败了，暗自称快，出言不逊。”张郃、高览心中害怕，烧了攻城器械，投奔曹营。',
      options: [
        { id: 'trust', label: '斥退郭图，安抚张郃', effects: ['名望 −5', '张郃、高览留下，忠诚 +15'] },
        { id: 'guotu', label: '听信郭图', effects: ['张郃、高览带本部投奔曹操'] },
      ],
    }),
    apply: (st, f, opt) => {
      if (opt === 'trust') { st.facs.yuan.prestige -= 5; for (const id of ['zhanghe', 'gaolan']) { const c = char(st, id); if (c) c.loyalty = Math.min(100, c.loyalty + 15); } return; }
      for (const id of ['zhanghe', 'gaolan']) if (active(st, id, 'yuan')) defect(st, id, 'cao');
      st.flags.zhangheDefect = true;
    },
    ai: (st) => (rand(st) < 0.6 ? 'guotu' : 'trust'),
  },
  {
    id: 'yuanshao_death',
    who: () => 'yuan',
    when: (st) => alive(st, 'yuan') && st.facs.yuan.ruler === 'yuanshao' && (st.turn >= T(202, 1) || char(st, 'yuanshao')?.status !== 'active'),
    make: (st) => {
      const heir = st.facs.yuan.missions.includes('y_heir');
      return {
        title: '袁绍病逝', portrait: '袁绍',
        body: '袁绍兵败之后，忧愤吐血，死于邺城，生前未立继承人。审配、逢纪拥立幼子袁尚，辛评、郭图依附长子袁谭。两派各有兵马，冀州人心惶惶。',
        options: [
          { id: 'younger', label: '立幼子袁尚', effects: ['袁尚继位', `袁谭据青州自立的可能：${heir ? '六成' : '八成半'}（河南诸州随他）`] },
          { id: 'elder', label: '立长子袁谭', effects: ['袁谭继位，审配一派不满，民心 −5', `袁尚据青州自立的可能：${heir ? '三成' : '四成'}（河南诸州随他）`] },
        ],
      };
    },
    apply: (st, f, opt) => {
      const F = st.facs.yuan;
      const sh = char(st, 'yuanshao')!;
      if (sh.status === 'active') sh.status = 'dead';
      for (const a of st.armies) if (a.gen === 'yuanshao') a.gen = undefined;
      const heir = opt === 'elder' ? 'yuantan' : 'yuanshang';
      const loser = opt === 'elder' ? 'yuanshang' : 'yuantan';
      const hc = char(st, heir);
      if (hc && hc.status === 'active' && hc.fac === 'yuan') {
        for (const a of st.armies) if (a.gen === heir) { /* 继位者仍领本部 */ }
        for (const c of st.counties) if (c.governor === heir) c.governor = undefined;
        F.ruler = heir; refreshName(st, F);
      } else if (!F.title) { F.fixed = '袁氏'; refreshName(st, F); }
      st.flags.succession = opt === 'elder' ? 'elder' : 'younger';
      if (opt === 'elder') for (const c of countiesOf(st, 'yuan')) c.order = Math.max(0, c.order - 5);
      const pBase = opt === 'elder' ? 0.4 : 0.85;
      const p = pBase * (F.missions.includes('y_heir') ? 0.7 : 1);
      log(st, `袁绍病逝，${hc?.name ?? '袁氏子弟'}继位`);
      const lc = char(st, loser);
      if (rand(st) < p && lc && lc.status === 'active' && lc.fac === 'yuan') split(st, loser);
    },
    ai: (st) => (rand(st) < 0.7 ? 'younger' : 'elder'),
  },
  {
    id: 'tan_ally',
    who: () => 'cao',
    when: (st) => !!st.flags.split && alive(st, 'yuan2') && atWar(st, 'yuan2', 'yuan') && !rel(st, 'cao', 'yuan2').war && !rel(st, 'cao', 'yuan2').ally,
    make: (st) => ({
      title: '辛毗求援', portrait: '辛毗',
      body: `${st.facs.yuan2.name}被${st.facs.yuan.name}攻打，派辛毗到曹营请降求救。众人多说应先平定荆州，荀攸说：“河北兄弟相争，若等他们重归于好，就难对付了。趁乱取之，天下可定。”`,
      options: [
        { id: 'ally', label: '许之，结为同盟', effects: [`与${st.facs.yuan2.name}结盟`, '他会在北方牵制袁氏'] },
        { id: 'refuse', label: '坐观其变', effects: ['不结盟，日后可趁乱各个击破'] },
      ],
    }),
    apply: (st, f, opt) => { if (opt === 'ally') makeAlliance(st, 'cao', 'yuan2'); else rel(st, 'cao', 'yuan2').opinion -= 10; },
    ai: () => 'ally',
  },
  {
    id: 'longzhong',
    who: (st) => (alive(st, 'liubei') ? 'liubei' : st.player),
    when: (st, f) => char(st, 'zhugeliang')?.status === 'free' && (st.facs[f]?.ruler === 'liubei' || ['xiangyang', 'nanyang', 'xinye'].some((id) => owns(st, f, id))),
    make: () => ({
      title: '三顾茅庐', portrait: '诸葛亮',
      body: '南阳隆中有一位“卧龙”，在田间耕作，爱吟《梁父吟》，常自比管仲、乐毅。徐庶说：“此人只能登门去见，不可召他前来。”',
      options: [
        { id: 'visit', label: '亲往拜访，三顾而后见', effects: ['名望 −10，钱 −40', '诸葛亮出山相助（统 15 武 5 谋 20 政 20）'] },
        { id: 'skip', label: '一介村夫，何足道哉', effects: ['诸葛亮仍在野，别家也可征辟'] },
      ],
    }),
    apply: (st, f, opt) => {
      const z = char(st, 'zhugeliang');
      if (!z) return;
      const half = st.flags.jianzhuge === f ? 0.5 : 1;
      if (opt === 'visit') { z.fac = f; z.status = 'active'; z.loyalty = 95; st.facs[f].prestige -= 10 * half; st.facs[f].coin -= 40 * half; log(st, `诸葛亮出山，辅佐${st.facs[f].name}`); }
    },
    ai: () => 'visit',
  },
  // —— 通用事件（只发给玩家）——
  {
    id: 'locust', repeat: true,
    who: (st) => st.player,
    when: (st, f) => elapsed(st) > 2 && st.turn % 4 === 2 && rand(st) < 0.3 && countiesOf(st, f).length > 3,
    make: (st, f) => {
      const c = countiesOf(st, f).sort((a, b) => b.pop - a.pop)[Math.floor(rand(st) * 4)];
      return {
        title: '蝗灾', portrait: '飞蝗', data: { c: c.id, g: big(st, f, 60) },
        body: `${c.name}飞蝗蔽日，禾稼尽损，饥民流散。`,
        options: [
          { id: 'relief', label: '开仓赈济', effects: [`粮 −${big(st, f, 60)}`, `${c.name}民心 +10`] },
          { id: 'none', label: '各郡自理', effects: [`${c.name}民心 −15，人口增长清零`] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const c = county(st, String(ev.data!.c));
      if (opt === 'relief') { st.facs[f].grain -= Number(ev.data!.g ?? 60); c.order = Math.min(100, c.order + 10); tally(st, 'relief'); }
      else { c.order = Math.max(0, c.order - 15); c.growth = Math.min(0, c.growth); }
    },
  },
  {
    id: 'harvest', repeat: true,
    who: (st) => st.player,
    when: (st) => st.turn % 4 === 3 && rand(st) < 0.25,
    make: (st, f) => { const g = big(st, f, 80), m = Math.round(g / 2); return { title: '岁大熟', portrait: '丰年', data: { g, m }, body: '今秋风调雨顺，谷价大贱。', options: [{ id: 'store', label: '平籴入仓', effects: [`粮 +${g}`] }, { id: 'sell', label: '许民自卖', effects: [`钱 +${m}，各郡民心 +3`] }] }; },
    apply: (st, f, opt, ev) => { if (opt === 'store') st.facs[f].grain += Number(ev.data?.g ?? 80); else { st.facs[f].coin += Number(ev.data?.m ?? 40); for (const c of countiesOf(st, f)) c.order = Math.min(100, c.order + 3); } },
  },
  {
    id: 'scholar', repeat: true,
    who: (st) => st.player,
    when: (st, f) => elapsed(st) > 1 && rand(st) < 0.08 && st.facs[f].prestige >= 30 && st.chars.some((c) => c.status === 'free'),
    make: (st) => {
      const c = st.chars.filter((x) => x.status === 'free').sort((a, b) => b.pol + b.wit - a.pol - a.wit)[0];
      return {
        title: '名士来谒', portrait: c.name, data: { ch: c.id },
        body: c.note ? `${c.name}（统 ${c.lead} 武 ${c.war} 谋 ${c.wit} 政 ${c.pol}），${c.note}，慕名来谒，愿观我所为。` : `${c.name}（统 ${c.lead} 武 ${c.war} 谋 ${c.wit} 政 ${c.pol}）慕名来谒，愿观我所为。`,
        options: [{ id: 'hire', label: '以礼相待，辟为掾属', effects: ['名望 −8', `${c.name}加入`] }, { id: 'no', label: '婉言谢之', effects: ['无事'] }],
      };
    },
    apply: (st, f, opt, ev) => {
      if (opt !== 'hire') return;
      const c = char(st, String(ev.data!.ch));
      if (!c || c.status !== 'free') return;
      st.facs[f].prestige -= 8; c.fac = f; c.status = 'active'; c.loyalty = 65;
      log(st, `${c.name}加入`);
    },
  },
  {
    id: 'disloyal', repeat: true,
    who: (st) => st.player,
    when: (st, f) => st.chars.some((c) => c.fac === f && c.status === 'active' && c.loyalty < 20 && st.facs[f].ruler !== c.id) && rand(st) < 0.5,
    make: (st, f) => {
      const c = st.chars.filter((x) => x.fac === f && x.status === 'active' && x.loyalty < 20 && st.facs[f].ruler !== x.id)[0];
      const to = enemiesOf(st, f)[0] ?? 'none';
      return {
        title: '人心思去', portrait: c.name, data: { ch: c.id, to },
        body: `${c.name}近来郁郁不得志（忠诚 ${Math.round(c.loyalty)}），${to !== 'none' ? `与${facName(st, to)}使者私下往来` : '欲挂冠而去'}。`,
        options: [
          { id: 'reward', label: '厚赐金帛', effects: ['钱 −80', `${c.name}忠诚 +25`] },
          { id: 'let', label: '去留随意', effects: [`${c.name}离去${to !== 'none' ? `，投奔${facName(st, to)}（若领兵则带走军团）` : ''}`] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const id = String(ev.data!.ch), to = String(ev.data!.to);
      const c = char(st, id)!;
      if (opt === 'reward') { st.facs[f].coin -= 80; c.loyalty += 25; c.rewarded = st.turn; return; }
      if (to !== 'none' && alive(st, to)) defect(st, id, to);
      else { c.fac = 'none'; c.status = 'free'; for (const a of st.armies) if (a.gen === id) a.gen = undefined; for (const x of st.counties) if (x.governor === id) x.governor = undefined; }
    },
  },
  {
    id: 'peace_offer', repeat: true,
    who: (st) => st.player,
    when: (st, f) => rand(st) < 0.35 && enemiesOf(st, f).some((e) => scoreOfSafe(st, e, f) < 0 && !!offerTerms(st, e, f)),
    make: (st, f) => {
      const e = enemiesOf(st, f).find((x) => scoreOfSafe(st, x, f) < 0 && !!offerTerms(st, x, f))!;
      const terms = offerTerms(st, e, f)!;
      const lines = terms.map((t) => termText(st, t, f));
      return {
        title: `${facName(st, e)}遣使请和`, portrait: rulerName(st, e), data: { e, terms: JSON.stringify(terms) },
        body: `${facName(st, e)}连战不利，遣使奉书请和：${lines.join('；')}。`,
        options: [{ id: 'yes', label: '许和', effects: [...lines, `与${facName(st, e)}停战 8 季`] }, { id: 'no', label: '不许', effects: ['继续交战，或在势力面板里自拟和约'] }],
      };
    },
    apply: (st, f, opt, ev) => {
      if (opt !== 'yes') return;
      const e = String(ev.data!.e);
      if (!atWar(st, f, e)) return;
      applyTerms(st, f, e, JSON.parse(String(ev.data!.terms)) as PeaceTerm[]);
    },
  },
  {
    id: 'peace_demand', repeat: true,
    who: (st) => st.player,
    when: (st, f) => rand(st) < 0.25 && enemiesOf(st, f).some((e) => scoreOfSafe(st, e, f) >= 20 && !!demandOf(st, e, f)),
    make: (st, f) => {
      const e = enemiesOf(st, f).find((x) => scoreOfSafe(st, x, f) >= 20 && !!demandOf(st, x, f))!;
      const terms = demandOf(st, e, f)!;
      const lines = terms.map((t) => termText(st, t, e));
      return {
        title: `${facName(st, e)}索地求和`, portrait: rulerName(st, e), data: { e, terms: JSON.stringify(terms) },
        body: `${facName(st, e)}挟胜而来，遣使索要：${lines.join('；')}。答应便罢兵，不答应就接着打。`,
        options: [{ id: 'yes', label: '忍辱许之', effects: [...lines, `与${facName(st, e)}停战 8 季`] }, { id: 'no', label: '斩使拒之', effects: ['继续交战'] }],
      };
    },
    apply: (st, f, opt, ev) => {
      if (opt !== 'yes') return;
      const e = String(ev.data!.e);
      if (!atWar(st, f, e)) return;
      applyTerms(st, e, f, JSON.parse(String(ev.data!.terms)) as PeaceTerm[]);
    },
  },
  {
    id: 'ally_offer', repeat: true,
    who: (st) => st.player,
    when: (st, f) => rand(st) < 0.12 && Object.keys(st.facs).some((o) => o !== f && alive(st, o) && !allied(st, o, f) && !atWar(st, o, f) && allyAcceptance(st, o, f).ok && enemiesOf(st, o).some((e) => atWar(st, f, e))),
    make: (st, f) => {
      const o = Object.keys(st.facs).find((x) => x !== f && alive(st, x) && !allied(st, x, f) && !atWar(st, x, f) && allyAcceptance(st, x, f).ok && enemiesOf(st, x).some((e) => atWar(st, f, e)))!;
      return {
        title: `${facName(st, o)}遣使结好`, portrait: rulerName(st, o), data: { o },
        body: `${facName(st, o)}与我同仇，遣使愿结盟好，共讨不臣。`,
        options: [{ id: 'yes', label: '结盟', effects: [`与${facName(st, o)}结盟，他受到攻击时我也要参战`] }, { id: 'no', label: '婉拒', effects: ['好感 −10'] }],
      };
    },
    apply: (st, f, opt, ev) => { const o = String(ev.data!.o); if (opt === 'yes') makeAlliance(st, f, o); else rel(st, f, o).opinion -= 10; },
  },
];
export const DEFS: EventDef[] = [...BASE, ...HISTORY184, ...HISTORY190, ...HISTORY191, ...HISTORY194, ...HISTORY, ...GUEST_EVENTS, ...TRIBE_TALES, ...FOREIGN_TALES, ...LATE_TALES, ...PEOPLE_EVENTS, ...PEOPLE_CHAINS, ...PEOPLE_TALES, ...ESTATE_EVENTS];
function scoreOfSafe(st: GameState, a: FacId, b: FacId) {
  const k = a < b ? `${a}|${b}` : `${b}|${a}`;
  const r = st.rels[k];
  return r ? (a < b ? r.score : -r.score) : 0;
}

/** 袁氏分裂：失意的一方据青州自立 */
export function split(st: GameState, who: string) {
  const ch = char(st, who)!;
  const F = st.facs.yuan;
  st.facs.yuan2 = {
    id: 'yuan2', name: armyName(ch.name), ruler: who, color: '#B8862F', capital: 'qiguo', alive: true,
    grain: Math.round(F.grain * 0.3), coin: Math.round(F.coin * 0.3), manpower: Math.round(F.manpower * 0.3), iron: Math.round(F.iron * 0.3), horse: Math.round(F.horse * 0.3),
    sci: 0, prestige: 20, legit: 35, exhaustion: 0, research: null, techs: [...F.techs], boosts: [],
    groups: [...F.groups], ideas: { ...F.ideas }, buffs: [], mission: null, missions: [], templates: F.templates.map((t) => ({ ...t })), claims: [],
    startCounties: 0, caps: 0, wins: 0, rank: 0,
  };
  F.grain -= st.facs.yuan2.grain; F.coin -= st.facs.yuan2.coin; F.manpower -= st.facs.yuan2.manpower;
  // 失意的一方据青州，河南（兖、徐、豫）诸城多半随他；还不到三成就连幽州一起带走
  const yz = (z: string[]) => st.counties.filter((c) => c.owner === 'yuan' && z.includes(c.zhou));
  const taken = [...inJun(st, QING).filter((c) => c.owner === 'yuan'), ...yz(['兖州', '徐州', '豫州'])].map((c) => c.id);
  const seatN = (ids: string[]) => ids.filter((id) => county(st, id).kind === 'seat').length;
  const all = countiesOf(st, 'yuan').filter((c) => c.kind === 'seat').length;
  if (seatN(taken) < all * 0.3) taken.push(...yz(['幽州']).map((c) => c.id));
  for (const id of taken) { const c = county(st, id); c.owner = 'yuan2'; c.governor = undefined; c.queue = []; }
  if (!taken.includes('qiguo') && taken[0]) st.facs.yuan2.capital = taken[0];
  st.facs.yuan2.startCounties = taken.length;
  for (const a of st.armies) if (a.fac === 'yuan' && (taken.includes(a.loc) || a.gen === who)) { a.fac = 'yuan2'; if (!taken.includes(a.loc) && taken[0]) a.loc = taken[0]; }
  ch.fac = 'yuan2';
  for (const id of ['xinping', 'guotu']) { const c = char(st, id); if (c && c.status === 'active' && c.fac === 'yuan' && rand(st) < 0.6) c.fac = 'yuan2'; }
  for (const o of Object.keys(st.facs)) {
    if (o === 'yuan2') continue;
    const r0 = st.rels[o < 'yuan' ? `${o}|yuan` : `yuan|${o}`];
    const r = rel(st, 'yuan2', o);
    if (r0?.war && o !== 'yuan') { r.war = true; r.since = st.turn; }
  }
  const ry = rel(st, 'yuan', 'yuan2');
  ry.war = true; ry.since = st.turn; ry.opinion = -80;
  if (atWar(st, 'cao', 'yuan2')) { rel(st, 'cao', 'yuan2').war = false; rel(st, 'cao', 'yuan2').truce = 4; }
  rel(st, 'cao', 'yuan2').opinion = 30;
  st.flags.split = true;
  log(st, `${ch.name}据青州自立，与${F.name}兵戎相见`);
}

/** 乌巢的结算（在本季结算时调用） */
export function resolveWuchao(st: GameState) {
  const plan = st.flags.wuchaoPlan;
  if (typeof plan !== 'number' || st.turn < plan || st.flags.wuchao) return;
  const caoArmy = st.armies.find((a) => a.gen === 'caocao') ?? largest(st, 'cao');
  const near = caoArmy && (caoArmy.loc === 'chenliu' || neighbors('chenliu').includes(caoArmy.loc));
  const p = 0.8 - (st.flags.guarded ? 0.35 : 0) + (near ? 0.1 : -0.1);
  if (rand(st) < p && alive(st, 'yuan')) {
    st.flags.wuchaoResult = 'burned';
    st.facs.yuan.grain = Math.round(st.facs.yuan.grain * 0.4);
    for (const a of armiesOf(st, 'yuan')) a.morale = Math.max(0, a.morale - 30);
    addMod(st, 'yuan', 'morale-', '乌巢粮尽', 4);
    st.facs.cao.prestige += 15;
    // 官渡大溃：主力折半，余部各折一成半
    const big = largest(st, 'yuan');
    for (const a of armiesOf(st, 'yuan')) hurtPct(a, a === big ? 0.5 : 0.15);
    const q = char(st, 'chunyuqiong'); if (q && q.status === 'active') q.status = 'dead';
    log(st, '曹操夜袭乌巢，尽焚袁军粮草');
  } else {
    st.flags.wuchaoResult = 'failed';
    hurt(caoArmy, 2);
    if (caoArmy) caoArmy.morale = Math.max(0, caoArmy.morale - 15);
    log(st, '曹军夜袭乌巢不克');
  }
}

const FILLER = new Set(['harvest', 'locust', 'scholar', 'qingfeng', 'gongshi', 'qiuxue', 'yq_yuan', 'tr_shi']);
/** 本回合要发生的事件：玩家的进入待处理，电脑势力自动选择 */
export function checkEvents(st: GameState, aiAll = false) {
  for (const d of DEFS) {
    if (!d.repeat && st.fired.includes(d.id)) continue;
    if (d.repeat && st.pending.some((e) => e.def === d.id)) continue;
    const w = d.who(st);
    if (!w) continue;
    const list = Array.isArray(w) ? w : [w];
    if (!list.some((f) => alive(st, f))) continue;
    if (!d.when(st, list[0])) continue;
    // 寻常小事见得多了，便不再件件来报
    if (FILLER.has(d.id)) { const k = `n_${d.id}`, n = Number(st.flags[k] ?? 0); if (rand(st) > 1 / (1 + 0.3 * n)) continue; st.flags[k] = n + 1; }
    if (!d.repeat) st.fired.push(d.id);
    for (const f of list) {
      if (!alive(st, f)) continue;
      const body = d.make(st, f);
      const ev: GameEvent = { ...body, id: `${d.id}-${st.turn}-${f}`, def: d.id };
      if (f === st.player && !aiAll) st.pending.push(ev);
      else {
        const opt = d.ai ? d.ai(st, f) : ev.options[0].id;
        const top = st.log[0], n0 = st.news?.length ? st.news[st.news.length - 1] : undefined;
        d.apply(st, f, opt, ev);
        // 天下事记下自己写的那几句大事记，季报里不再重复
        const nw = st.news?.[st.news.length - 1];
        if (nw && nw !== n0) { const i = top ? st.log.indexOf(top) : st.log.length; nw.l = st.log.slice(0, i < 0 ? 0 : i).map((x) => x.text); }
      }
    }
    if (d.id === 'wuchao') st.flags.wuchao = st.flags.wuchaoResult as string;
  }
}
export function chooseEvent(st: GameState, evId: string, opt: string) {
  const ev = st.pending.find((e) => e.id === evId);
  if (!ev) return;
  const d = DEFS.find((x) => x.id === ev.def);
  st.pending = st.pending.filter((e) => e !== ev);
  if (ev.def === 'notice' || !d) return;
  const w = weigh(st);
  d.apply(st, st.player, opt, ev);
  weighAfter(st, w);
  if (!d.repeat || d.id.startsWith('lt_')) note(st, 'ev', ev.title, ev.options.find((o) => o.id === opt)?.label);
}

/** 电脑占优时向玩家要的价：够它罢兵、再多要两成 */
function demandOf(st: GameState, e: FacId, player: FacId) {
  const need = Math.max(8, -peaceWill(st, e, player));
  return demandTerms(st, e, player, need * 1.2 + 6, need);
}
