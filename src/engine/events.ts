// 事件：正史为骨架、演义名场面为分支。玩家的事件弹卡片，电脑势力自动选。另含使命检查。
import { setOwner } from './land';
import { allyAcceptance, makeAlliance } from './diplo';
import { ESTATE_EVENTS } from './estates';
import { neighbors } from './map';
import type { FacId, GameEvent, GameState, PeaceTerm } from './types';
import { applyTerms, demandTerms, offerTerms, termText } from './peace';
import { peaceWill } from './diplo';
import { absDay, allied, armiesOf, atWar, char, countiesOf, county, elapsed, enemiesOf, facName, log, rand, rel, tale, turnOf as T, rk } from './util';
import { kill, succession, vacate } from './life';
import { tidy } from './tidy';
import { active, addMod, alive, calamK, type EventDef, hurt, hurtPct, largest, owns } from './evkit';
import { HISTORY } from './history';
import { HISTORY184 } from './history184';
import { HISTORY190 } from './history190';
import { HISTORY191 } from './history191';
import { HISTORY194 } from './history194';
import { COMMON_EVENTS } from './common_tales';
import { PEOPLE_EVENTS } from './people_events';
import { PEOPLE_CHAINS } from './people_chains';
import { PEOPLE_HOME } from './people_home';
import { PEOPLE_TALES } from './people_tales';
import { GUEST_EVENTS } from './guest_events';
import { FOREIGN_TALES } from './foreign_tales';
import { GRAND_TALES } from './grand_tales';
import { TRIBE_TALES } from './tribe_tales';
import { ABROAD_TALES, forRealm } from './abroad/tales';
import { unifyEnd } from './closing';
import { outsider, realmy } from './spheres';
import { scenarioById } from '../data/scenarios';
import { armyName, refreshName } from './names';
import { note, tally, weigh, weighAfter } from './annals';
import { LATE_TALES } from './late_tales';
import { defect } from './posts';
import { HOOK } from './tree/verbs';
import { treeOf } from './tree/index';
import { answer } from './tree/run';

const QING = ['pingyuan', 'jinan', 'lean', 'qiguo', 'beihai', 'donglai'];
const JI = ['weijun', 'zhaoguo', 'julu', 'changshan', 'zhongshan', 'bohai', 'hejian', 'qinghe', 'anping'];
/** 某州（或几个郡）下的全部地点，含县城关隘 */
const inJun = (st: GameState, juns: string[]) => st.counties.filter((c) => juns.includes(c.jun));
/** 事件画像用主公本人（势力名已改成“某某军”，对不上人物） */
const rulerName = (st: GameState, f: string) => st.chars.find((c) => c.id === st.facs[f]?.ruler)?.name ?? st.facs[f]?.name ?? '';

export { JI, QING };

const INTRO184: Record<string, string> = {
  liubei: '张角借太平道聚众，三十六方同日起事。幽州黄巾进犯涿郡，官府出榜招募义兵。刘备为中山靖王之后，早年以织席贩履为业，与关羽、张飞结交，得马商张世平、苏双资助，聚集乡勇数百，随校尉邹靖讨贼。立功之后可望获得朝廷任命。',
  cao: '朝廷任命曹操为骑都尉，率骑兵赴颍川，与皇甫嵩、朱儁合讨波才。黄巾正围攻长社。此战若胜，曹操可望出任郡国长官。其目前尚无私属兵马与地盘，须先立功，取得任所，并招揽人才。',
  sunce: '孙坚任下邳丞，随右中郎将朱儁讨伐黄巾，招募乡里少年及淮泗精兵千余人，程普、黄盖、韩当均在军中。张曼成占据宛城，拥众数万，攻取该城可立首功。',
  dong: '董卓久镇凉州，熟悉羌胡事务，现任河东太守，所部凉州兵精悍。朝廷以皇甫嵩、卢植主持讨伐，二人若失利，董卓可能受命接替。河东距洛阳仅数日路程。',
  gongsunzan: '公孙瓒出身辽西，曾师从卢植，现任辽东属国长史，常率数十骑出塞防御胡人。乌桓、鲜卑邻近边塞，幽州黄巾又已起事，可借此建立军功。',
  huangjin: '太平道以“苍天已死，黄天当立，岁在甲子，天下大吉”为号，三十六方同日起事，冀州、颍川、南阳、汝南、东郡、幽州均已响应。汉廷派皇甫嵩、朱儁、卢植分路征讨。当前须固守广宗与下曲阳，攻取周边郡县，并扩大信众。',
};
const INTRO190: Record<string, string> = {
  cao: '曹操散家财，在陈留己吾起兵，得卫兹资助，夏侯惇、曹仁等人前来会合，共五千人，屯于酸枣。联军诸将每日置酒聚会，不愿西进。董卓已焚毁洛阳，迫使天子西迁。曹操主张乘机进攻，但兵力不足。',
  liubei: '刘备任高唐令，关羽、张飞随行左右。关东诸侯起兵讨伐董卓，刘备兵少地狭。幽州公孙瓒曾与其同师卢植，可前往依附。',
  sunce: '长沙太守孙坚响应关东诸侯，率军北上，途中杀荆州刺史王叡、南阳太守张咨，与袁术会师于鲁阳。华雄、吕布率军守卫洛阳以南，击破二人即可进抵洛阳。',
  yuan: '关东诸侯推举渤海太守袁绍为盟主。袁绍实际控制仅渤海一郡，军粮依赖冀州牧韩馥供给。',
  dong: '董卓废少帝，立献帝，诛杀大臣，关东诸侯起兵讨伐。洛阳四面受敌。董卓可挟天子西迁长安，据守关中，待联军内部生变。',
};
const INTRO: Record<string, string> = {
  cao: '袁绍征发冀、青、幽、并四州军队，号称十万，屯于黎阳，准备渡河南下。曹操兵少粮缺，屯驻官渡一线。刘表持观望态度，孙策有意北上，关中诸将立场未定，刘备在汝南活动。当前须守住黄河一线，推行屯田，再谋求北进。',
  yuan: '公孙瓒已灭，袁绍据有冀、青、幽、并四州。曹操奉天子居许都，兵力不足三万。袁绍准备渡河南下，攻取许都。谋士对战略意见不一，诸子继承问题亦未解决。',
  liubei: '刘备兵败徐州，家眷被曹操俘获，关羽暂留曹营。其现驻汝南，张飞、赵云、简雍、孙乾随行，兵力仅数千。北面袁绍与曹操相持，南面荆州牧刘表为汉室同宗。当前须先取得立足之地，再招揽人才。',
  sunce: '孙策已平定江东六郡。曹操与袁绍相持于官渡，许都防务空虚。孙策可西取江夏，讨伐杀父仇人黄祖，亦可北袭许都，奉迎天子。许贡的门客仍在江东活动。',
  liubiao: '刘表据有荆州，带甲十余万，土地富庶，北邻曹操，东接孙策。袁绍遣使求援，曹操亦派人联络。荆州可固守江汉，亦可乘中原交战北上。',
  liuzhang: '刘璋据有益州，土地富饶，四面险要。张鲁占据汉中，以五斗米道聚众，与刘璋为敌。州内东州兵与本地大族矛盾日深。',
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
        ?? `${st.facs[f].name}现据有 ${countiesOf(st, f).filter((c) => c.kind === 'seat').length} 个郡。${scenarioById(st.scenario).desc}当前须先巩固根基，再图发展。`,
      options: [{ id: 'ok', label: '开始', effects: ['点按城池查看详情，双击查看全郡。点按军团，再点目的地，即可下达命令。点按右下角“推进”，日期开始前进。'] }],
    }),
    apply: () => {},
  },
  {
    // 继位等通知：只有一个“确认”的选项，效果已经生效
    id: 'notice', repeat: true,
    who: () => null,
    when: () => false,
    make: () => ({ title: '', body: '', options: [{ id: 'ok', label: '确认', effects: [] }] }),
    apply: () => {},
  },
  {
    id: 'sunce_death',
    who: () => 'sunce',
    when: (st) => st.turn >= T(200, 1) && alive(st, 'sunce') && active(st, 'sunce') && st.facs.sunce.ruler === 'sunce',
    make: () => ({
      title: '孙策遇刺', portrait: '孙策',
      body: '孙策在丹徒出猎，遭许贡门客袭击，伤重身亡，年二十六。临终以印绶授其弟孙权，嘱张昭等人辅佐，并称：“举贤任能，各尽其心，以保江东，我不如卿。”',
      options: [{ id: 'ok', label: '孙权继位', effects: ['孙权继承江东基业', '孙氏名望 −10', '张昭受遗命辅佐孙权'] }],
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
      if (zz && zz.status === 'active' && zz.fac === 'sunce') { zz.regent = 'sunquan'; tale(st, zz, '受孙策遗命，辅佐孙权'); }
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
      body: '刘备与黄巾余部刘辟等在汝南会合，响应袁绍，附近郡县多有叛离，许都以南局势动荡。',
      options: [
        { id: 'suppress', label: '派曹仁征讨', effects: ['钱 −40', '汝南民心 +10', '曹仁所部士气 −10'] },
        { id: 'zhao', label: '赦免刘辟，悬赏刘备', effects: ['钱 −80，兵员 +2 营', '汝南民心 +5，与刘备好感 −20'] },
        { id: 'ignore', label: '暂不处置', effects: ['汝南民心 −30', '四成可能：汝南郡城归附刘备'] },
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
          setOwner(st, c, 'liubei'); c.captured = st.turn; c.queue = []; c.governor = undefined;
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
      body: '田丰认为曹操用兵多变，兵力虽少，不可轻视，建议采取持久之策，派精锐骑兵轮番袭扰黄河以南，使其疲于奔命，两年之内即可取胜。',
      options: [
        { id: 'adopt', label: '采纳持久之策', effects: ['袁军守方战力 +10%，持续 8 季', '曹军厌战 +12'] },
        { id: 'jail', label: '以动摇军心之罪下狱', effects: ['田丰下狱，不再任用', '名望 +5', '袁军攻方战力 +10%，持续 4 季'] },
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
      title: '关羽辞归', portrait: '关羽',
      body: `${st.flags.slain_yanliang ? '关羽在白马刺杀颜良，斩首而还。' : ''}关羽封存全部赏赐，留书告辞，前往投奔刘备。左右请求追击，曹操称：“彼各为其主，勿追也。”`,
      options: [
        { id: 'let', label: '准其离去', effects: ['关羽离去，投奔刘备', '大义 +8，名望 +5'] },
        { id: 'keep', label: '厚待强留', effects: ['名望 −5', '关羽留下，忠诚降至 25，此后可能再度出走'] },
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
        log(st, '关羽封存赏赐，离开曹营');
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
      body: '许攸家人犯法，审配将其妻儿收押。许攸此前献分兵袭许之计，亦未被采纳。左右报告许攸心怀不满，可能叛离。',
      options: [
        { id: 'pardon', label: '赦免其家人，并加抚慰', effects: ['钱 −60', '许攸忠诚 +30，留在袁营'] },
        { id: 'punish', label: '依法处置', effects: ['大义 +3', '许攸很可能投奔曹操，并泄露乌巢屯粮所在'] },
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
      title: '许攸投曹', portrait: '许攸',
      body: '许攸夜投曹营，曹操赤足出迎。许攸报告，袁军辎重一万余车屯于故市、乌巢，守备松懈，若以轻兵奇袭，焚其粮草，不出三日袁军自溃。',
      options: [
        { id: 'raid', label: '率五千步骑夜袭乌巢', effects: ['胜算八成，袁军有备则降低；本季末结算', '若成功：袁军存粮仅余四成，全军士气 −30，主力折半，余部折损一成半', '若失败：主力折损 2 营，士气 −15'] },
        { id: 'doubt', label: '疑其有诈，按兵不动', effects: ['许攸留任谋士，失去奇袭乌巢的机会'] },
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
      title: '乌巢守备', portrait: '沮授',
      body: '许攸已投奔曹操。沮授建议派蒋奇另率一军驻守乌巢外围，以防曹军袭击。乌巢屯粮一万余车，现由淳于琼率一万人守卫。',
      options: [
        { id: 'guard', label: '派蒋奇增援乌巢', effects: ['从兵力最多的军团抽调 3 营', '曹军奇袭的胜算大幅降低'] },
        { id: 'trust', label: '仍由淳于琼驻守', effects: ['不分散兵力'] },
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
          ? '曹操亲率步骑五千，冒用袁军旗号，人衔枚，马缚口，夜间由小路出发，每人携柴一束。抵达乌巢后围营放火，袁军大乱。淳于琼被斩，粮草辎重全部焚毁。'
          : '曹军夜袭乌巢，淳于琼已有戒备，坚守营垒。天明后袁军援兵抵达，曹军伤亡甚众，引兵退还。',
        options: [{ id: 'ok', label: f === 'cao' ? (ok ? '袁军溃败' : '收拢残部') : ok ? '收拢残部，退守河北' : '嘉奖淳于琼', effects: ok ? ['袁军存粮仅余四成', '袁军主力折半，余部折损一成半，全军士气 −30', '曹操名望 +15'] : ['曹军主力折损 2 营，士气 −15'] }],
      };
    },
    apply: () => {},
  },
  {
    id: 'zhanghe',
    who: () => 'yuan',
    when: (st) => st.flags.wuchao === 'burned' && active(st, 'zhanghe', 'yuan') && atWar(st, 'cao', 'yuan'),
    make: () => ({
      title: '郭图进谗', portrait: '张郃',
      body: '乌巢失守。郭图因献策有误，向袁绍诬告张郃，称其以兵败为快，出言不逊。张郃、高览恐受牵连，有意投奔曹操。',
      options: [
        { id: 'trust', label: '斥退郭图，安抚张郃', effects: ['名望 −5', '张郃、高览留下，忠诚 +15'] },
        { id: 'guotu', label: '听信郭图', effects: ['张郃、高览率部投奔曹操'] },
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
      const heir = !!st.flags.yuan_heir;
      return {
        title: '袁绍病逝', portrait: '袁绍',
        body: '袁绍兵败后发病，在邺城去世，生前未指定继承人。审配、逢纪主张立幼子袁尚，辛评、郭图支持长子袁谭。两派各有兵马，冀州人心不安。',
        options: [
          { id: 'younger', label: '立幼子袁尚', effects: ['袁尚继位', `袁谭据青州自立的可能：${heir ? '六成' : '八成半'}（黄河以南诸州归附）`] },
          { id: 'elder', label: '立长子袁谭', effects: ['袁谭继位，审配一派不满，民心 −5', `袁尚据青州自立的可能：${heir ? '三成' : '四成'}（黄河以南诸州归附）`] },
        ],
      };
    },
    apply: (st, f, opt) => {
      const F = st.facs.yuan;
      const sh = char(st, 'yuanshao')!;
      const heir = opt === 'elder' ? 'yuantan' : 'yuanshang';
      const loser = opt === 'elder' ? 'yuanshang' : 'yuantan';
      const hc = char(st, heir);
      if (hc && hc.status === 'active' && hc.fac === 'yuan') {
        if (sh.status === 'active' || sh.status === 'captive') { sh.status = 'dead'; sh.captor = undefined; vacate(st, sh.id); }
        for (const c of st.counties) if (c.governor === heir) c.governor = undefined;
        F.ruler = heir; refreshName(st, F);
      } else {
        // 要立的人已不在：照常例由族中另推一位
        kill(st, sh, '病逝', true);
        if (F.ruler === sh.id) succession(st, 'yuan', sh.id, '病逝');
        if (!F.title) { F.fixed = '袁氏'; refreshName(st, F); }
      }
      st.flags.succession = opt === 'elder' ? 'elder' : 'younger';
      if (opt === 'elder') for (const c of countiesOf(st, 'yuan')) c.order = Math.max(0, c.order - 5);
      const pBase = opt === 'elder' ? 0.4 : 0.85;
      const p = pBase * (st.flags.yuan_heir ? 0.7 : 1);
      log(st, `袁绍病逝，${char(st, F.ruler)?.name ?? '袁氏子弟'}继位`);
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
      body: `${st.facs.yuan2.name}遭${st.facs.yuan.name}进攻，派辛毗到曹营请降求援。诸将多主张先平定荆州，荀攸则认为，河北兄弟相争，应乘乱攻取，待其和解便难以对付。`,
      options: [
        { id: 'ally', label: '接受请求，结为同盟', effects: [`与${st.facs.yuan2.name}结盟`, '可在北方牵制袁氏'] },
        { id: 'refuse', label: '静观其变', effects: ['不结盟，日后可分别击破'] },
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
      body: '诸葛亮隐居南阳隆中，躬耕自给，好吟《梁父吟》，常自比管仲、乐毅，时人称为“卧龙”。徐庶认为此人只可登门求见，不可召其前来。',
      options: [
        { id: 'visit', label: '亲自登门，三次求见', effects: ['名望 −10，钱 −40', '诸葛亮加入（统 15 武 5 谋 20 政 20）'] },
        { id: 'skip', label: '不予理会', effects: ['诸葛亮仍为在野之士，其他势力亦可征辟'] },
      ],
    }),
    apply: (st, f, opt) => {
      const z = char(st, 'zhugeliang');
      if (!z) return;
      const half = st.flags.jianzhuge === f ? 0.5 : 1;
      if (opt === 'visit') { z.fac = f; z.status = 'active'; z.loyalty = 95; st.facs[f].prestige -= 10 * half; st.facs[f].coin -= 40 * half; log(st, `诸葛亮出仕，辅佐${st.facs[f].name}`); }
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
        title: '蝗灾', portrait: '飞蝗', data: { c: c.id, g: Math.round(big(st, f, 60) * calamK(st, f)), o: Math.round(15 * calamK(st, f)) },
        body: `${c.name}发生蝗灾，庄稼大面积受损，部分饥民流离。`,
        options: [
          { id: 'relief', label: '开仓赈济', effects: [`粮 −${Math.round(big(st, f, 60) * calamK(st, f))}`, `${c.name}民心 +10`] },
          { id: 'none', label: '由地方自行处置', effects: [`${c.name}民心 −${Math.round(15 * calamK(st, f))}，人口增长清零`] },
        ],
      };
    },
    apply: (st, f, opt, ev) => {
      const c = county(st, String(ev.data!.c));
      if (opt === 'relief') { st.facs[f].grain -= Number(ev.data!.g ?? 60); c.order = Math.min(100, c.order + 10); tally(st, 'relief'); }
      else { c.order = Math.max(0, c.order - Number(ev.data!.o ?? 15)); c.growth = Math.min(0, c.growth); }
    },
  },
  {
    id: 'harvest', repeat: true,
    who: (st) => st.player,
    when: (st) => st.turn % 4 === 3 && rand(st) < 0.25,
    make: (st, f) => { const g = big(st, f, 80), m = Math.round(g / 2); return { title: '岁大熟', portrait: '丰年', data: { g, m }, body: '今秋收成丰足，谷价下跌。', options: [{ id: 'store', label: '平价收购入仓', effects: [`粮 +${g}`] }, { id: 'sell', label: '准许民间自售', effects: [`钱 +${m}，各郡民心 +3`] }] }; },
    apply: (st, f, opt, ev) => { if (opt === 'store') st.facs[f].grain += Number(ev.data?.g ?? 80); else { st.facs[f].coin += Number(ev.data?.m ?? 40); for (const c of countiesOf(st, f)) c.order = Math.min(100, c.order + 3); } },
  },
  {
    id: 'scholar', repeat: true,
    who: (st) => st.player,
    when: (st, f) => elapsed(st) > 1 && rand(st) < 0.08 && st.facs[f].prestige >= 30 && st.chars.some((c) => c.status === 'free' && !outsider(f, c)),
    make: (st, f) => {
      const c = st.chars.filter((x) => x.status === 'free' && !outsider(f, x)).sort((a, b) => b.pol + b.wit - a.pol - a.wit)[0];
      return {
        title: '名士求见', portrait: c.name, data: { ch: c.id },
        body: c.note ? `${c.name}（统 ${c.lead} 武 ${c.war} 谋 ${c.wit} 政 ${c.pol}），${c.note}，前来求见，有意出仕。` : `${c.name}（统 ${c.lead} 武 ${c.war} 谋 ${c.wit} 政 ${c.pol}）前来求见，有意出仕。`,
        options: [{ id: 'hire', label: '以礼相待，授以职务', effects: ['名望 −8', `${c.name}加入`] }, { id: 'no', label: '婉言谢绝', effects: ['无事'] }],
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
        title: '部下离心', portrait: c.name, data: { ch: c.id, to },
        body: `${c.name}对现状不满（忠诚 ${Math.round(c.loyalty)}），${to !== 'none' ? `与${facName(st, to)}使者私下往来` : '有意辞官离去'}。`,
        options: [
          { id: 'reward', label: '厚赐金帛', effects: ['钱 −80', `${c.name}忠诚 +25`] },
          { id: 'let', label: '听其去留', effects: [`${c.name}离去${to !== 'none' ? `，投奔${facName(st, to)}（若领兵则带走军团）` : ''}`] },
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
        body: `${facName(st, e)}战事不利，遣使请和，条件如下：${lines.join('；')}。`,
        options: [{ id: 'yes', label: '接受', effects: [...lines, `与${facName(st, e)}停战 8 季`] }, { id: 'no', label: '拒绝', effects: ['继续交战，亦可在势力面板中自拟和约'] }],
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
        body: `${facName(st, e)}战事占优，遣使提出条件：${lines.join('；')}。接受即可停战，拒绝则继续交战。`,
        options: [{ id: 'yes', label: '接受条件', effects: [...lines, `与${facName(st, e)}停战 8 季`] }, { id: 'no', label: '拒绝并斩杀来使', effects: ['继续交战'] }],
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
        body: `${facName(st, o)}与本方有共同的敌人，遣使提议结盟。`,
        options: [{ id: 'yes', label: '结盟', effects: [`与${facName(st, o)}结盟，对方遭受攻击时须参战`] }, { id: 'no', label: '婉拒', effects: ['好感 −10'] }],
      };
    },
    apply: (st, f, opt, ev) => { const o = String(ev.data!.o); if (opt === 'yes') makeAlliance(st, f, o); else rel(st, f, o).opinion -= 10; },
  },
];
export const DEFS: EventDef[] = [...BASE, ...HISTORY184, ...HISTORY190, ...HISTORY191, ...HISTORY194, ...HISTORY, ...GUEST_EVENTS, ...TRIBE_TALES, ...FOREIGN_TALES, ...LATE_TALES, ...GRAND_TALES, ...PEOPLE_EVENTS, ...COMMON_EVENTS, ...PEOPLE_CHAINS, ...PEOPLE_TALES, ...PEOPLE_HOME, ...ESTATE_EVENTS, ...ABROAD_TALES];
function scoreOfSafe(st: GameState, a: FacId, b: FacId) {
  const k = rk(a, b);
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
    groups: [...F.groups], ideas: { ...F.ideas }, buffs: [], missions: [], templates: F.templates.map((t) => ({ ...t })), claims: [],
    startCounties: 0, caps: 0, wins: 0, rank: 0,
  };
  F.grain -= st.facs.yuan2.grain; F.coin -= st.facs.yuan2.coin; F.manpower -= st.facs.yuan2.manpower;
  // 失意的一方据青州，河南（兖、徐、豫）诸城多半随他；还不到三成就连幽州一起带走
  const yz = (z: string[]) => st.counties.filter((c) => c.owner === 'yuan' && z.includes(c.zhou));
  const taken = [...inJun(st, QING).filter((c) => c.owner === 'yuan'), ...yz(['兖州', '徐州', '豫州'])].map((c) => c.id);
  const seatN = (ids: string[]) => ids.filter((id) => county(st, id).kind === 'seat').length;
  const all = countiesOf(st, 'yuan').filter((c) => c.kind === 'seat').length;
  if (seatN(taken) < all * 0.3) taken.push(...yz(['幽州']).map((c) => c.id));
  for (const id of taken) { const c = county(st, id); setOwner(st, c, 'yuan2'); c.governor = undefined; c.queue = []; }
  if (!taken.includes('qiguo') && taken[0]) st.facs.yuan2.capital = taken[0];
  st.facs.yuan2.startCounties = taken.length;
  for (const a of st.armies) if (a.fac === 'yuan' && (taken.includes(a.loc) || a.gen === who)) { const g = char(st, a.gen); if (g && g.id !== F.ruler) g.fac = 'yuan2'; a.fac = 'yuan2'; if (!taken.includes(a.loc) && taken[0]) a.loc = taken[0]; }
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
  log(st, `${ch.name}据青州自立，与${F.name}交战`);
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
    const q = char(st, 'chunyuqiong'); if (q && q.status === 'active') kill(st, q, '死于乌巢之战', true);
    log(st, '曹操夜袭乌巢，焚毁袁军粮草');
  } else {
    st.flags.wuchaoResult = 'failed';
    hurt(caoArmy, 2);
    if (caoArmy) caoArmy.morale = Math.max(0, caoArmy.morale - 15);
    log(st, '曹军夜袭乌巢，未能得手');
  }
}

const FILLER = new Set(['harvest', 'locust', 'scholar', 'qingfeng', 'gongshi', 'qiuxue', 'yq_yuan', 'tr_shi']);
/** 寻常小事见得多了，便不再件件来报 */
function weary(st: GameState, id: string): boolean {
  if (!FILLER.has(id)) return false;
  const k = `n_${id}`, n = Number(st.flags[k] ?? 0);
  if (rand(st) > 1 / (1 + 0.3 * n)) return true;
  st.flags[k] = n + 1;
  return false;
}
/** 这件事眼下轮到谁家；没有轮到就是 null。aiAll：玩家那一家也归电脑 */
export function whose(st: GameState, d: EventDef, aiAll = false): FacId[] | null {
  if (!d.repeat && st.fired.includes(d.id)) return null;
  if (d.repeat && st.pending.some((e) => e.def === d.id)) return null;
  const w = d.who(st);
  if (!w) return null;
  let list = Array.isArray(w) ? w : [w];
  // 玩海外之国：汉地的事由汉地的人去应付
  if (realmy(st.player) && !forRealm(d.id)) list = list.filter((f) => f !== st.player);
  // 写进了任务书的那几件史事，由任务书来说，不再另来一回
  if (!aiAll && list.includes(st.player) && treeOf(st.player).takes.includes(d.id)) list = list.filter((f) => f !== st.player);
  return list.some((f) => alive(st, f)) ? list : null;
}
/** 事情来了：电脑各家自己拿主意，玩家的那一份交回去，由来处决定哪天送到案前 */
export function fire(st: GameState, d: EventDef, list: FacId[], aiAll = false): GameEvent[] {
  const mine: GameEvent[] = [];
  if (!d.repeat) st.fired.push(d.id);
  for (const f of list) {
    if (!alive(st, f)) continue;
    const body = d.make(st, f);
    const ev: GameEvent = { ...body, id: `${d.id}-${st.turn}-${f}`, def: d.id };
    if (f === st.player && !aiAll) { mine.push(ev); continue; }
    const opt = afford(ev, d.ai ? d.ai(st, f) : ev.options[0].id);
    const top = st.log[0], n0 = st.news?.length ? st.news[st.news.length - 1] : undefined;
    d.apply(st, f, opt, ev);
    tidy(st);
    // 天下事记下自己写的那几句大事记，季报里不再重复
    const nw = st.news?.[st.news.length - 1];
    if (nw && nw !== n0) { const i = top ? st.log.indexOf(top) : st.log.length; nw.l = st.log.slice(0, i < 0 ? 0 : i).map((x) => x.text); }
  }
  if (d.id === 'wuchao') st.flags.wuchao = st.flags.wuchaoResult as string;
  return mine;
}
/** 任务书里借旧事件的做法：照那一项的效果办，记作已经发生过 */
HOOK.ev = (st, f, id, opt) => {
  const d = DEFS.find((x) => x.id === id);
  if (!d || (!d.repeat && st.fired.includes(id))) return;
  if (!d.repeat) st.fired.push(id);
  try { d.apply(st, f, opt, { ...d.make(st, f), id: `${id}-${st.turn}-${f}`, def: id }); } catch { /* 那件事的人或地已经不在了：没有可做的 */ }
};
/** 按季走的局：一季问一遍，玩家的进入待处理，电脑势力自动选择。日历制另有排法，见 pace.ts */
export function checkEvents(st: GameState, aiAll = false) {
  for (const d of DEFS) {
    const list = whose(st, d, aiAll);
    if (!list || !d.when(st, list[0]) || weary(st, d.id)) continue;
    st.pending.push(...fire(st, d, list, aiAll));
  }
}
/** 电脑挑中的那一项若是办不到（钱不足、人不在），改挑头一个办得到的 */
const afford = (ev: GameEvent, opt: string) => (ev.options.find((o) => o.id === opt)?.disabled ? ev.options.find((o) => !o.disabled)?.id ?? opt : opt);
export function chooseEvent(st: GameState, evId: string, opt: string) {
  const ev = st.pending.find((e) => e.id === evId);
  if (!ev) return;
  const d = DEFS.find((x) => x.id === ev.def);
  st.pending = st.pending.filter((e) => e !== ev);
  if (st.pace) st.pace.last = absDay(st);
  if (ev.def === 'tree') { answer(st, ev, opt); tidy(st); note(st, 'ev', ev.title, ev.data?.fin ? undefined : ev.options.find((o) => o.id === opt)?.label); return; }
  if (ev.def === 'unify') { st.flags.unify_ask = opt; if (opt === 'end') unifyEnd(st); return; }
  if (ev.def === 'notice' || !d) return;
  const w = weigh(st);
  d.apply(st, st.player, opt, ev);
  tidy(st);
  weighAfter(st, w);
  if (!d.repeat || d.id.startsWith('lt_')) note(st, 'ev', ev.title, ev.options.find((o) => o.id === opt)?.label);
}

/** 电脑占优时向玩家要的价：够它罢兵、再多要两成 */
function demandOf(st: GameState, e: FacId, player: FacId) {
  const need = Math.max(8, -peaceWill(st, e, player));
  return demandTerms(st, e, player, need * 1.2 + 6, need);
}
