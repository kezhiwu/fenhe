// 第十一到十三课：家室与婚姻；事件与献策；后期与存档
import { subsOf, taxOf } from '../../engine/world/liege';
import { find, type Lesson, type Step } from './kit';

const Y = 'guanyu';
const HOME: Step[] = [
  { t: '家室页', in: 'sheet:home', at: '.sheet-tabs', done: (v) => v.ui.sheet === 'home', op: '打开「人」一组中的「家室」。', b: '[[home|家室]]页列出主公的配偶、子女与兄弟姊妹，以及正在办理的婚事与往来。' },
  { t: '主公与正室', in: 'sheet:home', at: '.hm-row', b: '正室主持家务：长于理财者增加钱粮，有谋略者有助计策，尚武者稳定军心。所带来的加成注明于其名下。' },
  { t: '子女', in: 'sheet:home', at: '.home > .sub-h', b: '子女的能力与[[temper|性情]]承自父母。满六岁可在此择师，师傅的专长决定其成长；十六七岁出仕，可立为[[heir|储君]]。' },
  { t: '为部下做媒', in: 'sheet:home', at: `[data-wed="${Y}"]`, done: (v) => v.ui.wed === Y, op: '点击「关羽」之后的「做媒」。', b: '主公自己的婚事点击其名下的「议婚」或「纳室」，未婚部下则由主公做媒。成婚后其[[tie|交情]]上升。' },
  { t: '选择人选', in: `wed:${Y}`, at: '.cand:nth-child(2)', done: () => !!find('.cand.on:nth-child(2)'), op: '点击标出的人选。', b: '左侧列出人选的出身、性情、能力与把握。出身分名门、部将之家、诸侯之家、外族与本家，各有得失。' },
  { t: '名分与聘礼', in: `wed:${Y}`, at: '.mt-o .sgr:nth-child(2) button:last-child', done: () => !!find('.mt-o .sgr:nth-child(2) button.on:last-child'), op: '点击最后一项聘礼。', b: '名分分正室与侧室，正室只有一位。聘礼越厚，把握越大。' },
  { t: '收益与代价', in: `wed:${Y}`, at: '.mt-g', b: '此处列出这桩[[match|婚事]]的收益与代价。其下为把握，以及提高或降低把握的各项缘由。' },
  { t: '遣媒', in: `wed:${Y}`, at: '.mt-f .btn', done: (v) => !!v.F.suits?.length, op: '点击「遣媒」。', b: '聘礼预付。本家六日即有回音，外族则需五十日。未成，则一年后方可再议。' },
  { t: '等候回音', in: 'map', run: true, at: '.ck-go', done: (v) => !v.F.suits?.length, op: '点击「推进」，直至媒人回报。', b: '办理中的婚事列于家室页与「大纲」，注明剩余日数。' },
  { t: '婚事已成', at: ['.toasts .toast', '.toasts'], b: '结果以通知示出，并载入近事。配偶与亲族列于人物名帖的「其人」一页，与双方家族的[[tie|交情]]列于「交情」一页。' },
];

const EVENT: Step[] = [
  { t: '等待事件', in: 'map', run: true, at: '.ck-go', done: (v) => !!v.ui.ev, op: '点击「推进」，直至事件发生。', b: '[[events|事件]]依人物所在、存亡与各方交战情况触发。有明确年月的史事按期发生，其余均匀分布于整局。' },
  { t: '事件窗', in: 'event', at: '.evw-b', b: '事件发生时，时间停止，窗口于地图中央弹出。按住窗口题头可将其拖开。' },
  { t: '各项后果', in: 'event', at: '.evw .ev-opt', b: '各选项下方列出其后果。不可选者为灰色，并注明原因。' },
  { t: '先看地图', in: 'event', at: '.evw .bn-tools button:last-child', done: (v) => v.ui.fold, op: '点击窗口右上角的「—」。', b: '裁定之前可收起窗口，查看地图与各页。' },
  { t: '重新打开', in: 'map', at: '.ck-go', done: (v) => !v.ui.fold, op: '点击「待决事件」。', b: '事件裁定之前，时间不能推进。点击左上角的提醒，亦可重新打开。' },
  { t: '裁定', in: 'event', at: '.evw .ev-opt', done: (v) => !v.ui.ev, op: '点击第一项。', b: '选项的后果即时生效。部分事件引出后续，数月或数年后再至。' },
  { t: '献策', in: 'map', at: '[data-alert="report"]', done: (v) => v.ui.counsel, op: '点击左上角标出的图标。', b: '[[advisor|军师]]议军事，[[steward|长史]]议民政，每季各至多[[counsel|献策]]一项。有策待裁定时，左上角出现此图标。' },
  { t: '采纳或驳回', in: 'counsel', keep: true, at: '.evw .ev-opt', done: (v) => !v.st.counsels?.length, op: '点击「采纳」。', b: '采纳，则献策者忠诚 +4；驳回，则忠诚 −4。季末仍未答复者作废，并无惩罚。采纳攻取之策，即立下[[decree|军令]]，六季内须攻下目标。' },
];

const H = 'zhangyan';
const card = (id: string) => `.dcard[data-dc="${id}"]`;
const LATE: Step[] = [
  { t: '本课局面', b: '本课假定本方已据有幽、冀、并三州，共二十余郡，用以说明后期的各项功能。' },
  { t: '大役页', in: 'sheet:works', at: '.sheet-tabs', done: (v) => v.ui.sheet === 'works', op: '打开「政」一组中的「大役」。', b: '据有十五郡后可兴办[[works|国之大役]]，如凿漕渠、铸五铢、缮塞垣、修国史。' },
  { t: '兴办大役', in: 'sheet:works', at: '.wk .mini.brush:not([disabled])', done: (v) => !!v.F.work, op: '点击标出的按钮。', b: '同时限办一项。钱粮分季支付，不足则停工。施工期间各郡民心下降，建成后效果永久，并可逐期续修。' },
  { t: '缓办与急办', in: 'sheet:works', at: '.wk-now', b: '「急办」使工期减半，每季花费加倍。「罢役」则已付钱粮不予退还。' },
  { t: '决议页', in: 'sheet:decide', at: '.sheet-tabs', done: (v) => v.ui.sheet === 'decide', op: '切换到「决议」。', b: '决议页汇集收官、爵位、储君、天子、附庸与迁都诸事。' },
  { t: '进位', in: 'sheet:decide', at: `${card('rank')} .btn`, done: (v) => v.F.rank > 0, op: '点击「进位」。', b: '据有 18、26、32 郡，且名望与大义足够，可依次进位为[[rank|公、王、帝]]。每进一级，钱、兵源与民心皆有提高，势力亦改用[[names|国号]]。' },
  { t: '储君', in: 'sheet:decide', at: card('heir'), b: '主公去世，由[[heir|储君]]继位。可册立子弟或义子，未立则按长幼。无人可继，则由众将推举，大义 −250。主公年高时可[[regent|托孤]]于重臣，使其辅佐幼主。' },
  { t: '天子', in: 'sheet:decide', at: card('emperor'), b: '据有汉帝所在之郡，即挟[[emperor|天子]]：大义与名望每季略增，宣战可用「奉天子讨不臣」之名。' },
  { t: '内忧', in: 'sheet:decide', at: card('strain'), b: '直辖之地过广、新得之地过多、民心与大义偏低，均使国中积成[[strain|内忧]]，各项来由列于卡上。超过 45，边远郡县可能截留赋税；超过 60，外镇将领可能据地自立。' },
  { t: '分封', in: 'sheet:decide', at: `${card('strain')} [data-fief]`, mark: (v) => subsOf(v.st, v.F.id).length, done: (v) => subsOf(v.st, v.F.id).length > (v.m as number), op: '点击标出的按钮。', b: '将远方数城[[feng|分封]]给宗亲或大将，立为附庸：直辖之地减少，内忧随之减轻。两次分封之间须隔六季。' },
  { t: '附庸', in: 'sheet:decide', at: `${card('vassal')} [data-sub="${H}"]`, done: (v) => !v.ui.sheet && v.ui.sel?.kind === 'fac' && v.ui.sel.id === H, op: '点击「黑山军」。', b: '黑山军已奉本方为宗主。[[vassal|附庸]]每季纳贡，随同参战。相邻的弱小势力标有「愿意」者，亦可劝其归附。' },
  { t: '离心', in: `fac:${H}`, at: '.side .lgb .wrow', b: '[[stray|离心]]表示附庸疏远宗主的程度，取值 0 至 100。附庸军力越强，离心越高；好感、宗主大义与归附日久使其降低。满 50 则不随本方出兵，并可能举兵自立。他国亦可暗许[[backer|外援]]，助其背离。' },
  { t: '更定贡赋', in: `fac:${H}`, at: '.side .lgb [data-tax="light"]', done: (v) => taxOf(v.st, H) === 'light', op: '点击「减免」。', b: '[[dues|贡赋]]分四等。减免或立为藩屏，离心下降；加征则上升。更定之后须隔一年方可再改。' },
  { t: '抚慰与归并', in: `fac:${H}`, at: '.side .lgb .acts2', b: '「抚慰」耗用名望，使离心暂降。归附满三年且好感足够者，可逐季[[annex|归并]]：每季耗用名望，办成之后疆土、兵马与人物尽归本方，其余附庸则因此生疑。' },
  { t: '迁都', in: 'sheet:decide', at: card('capital'), b: '[[move_capital|迁都]]花费名望 200，新[[capital|治所]]城墙 +1。治所宜设于腹地，以远离前线。' },
  { t: '胜负与收官', in: 'sheet:decide', at: '.dcard.wide', b: '据有天下多数郡县即[[unify|一统天下]]，所需比例依难度而定。形势已定时亦可提前[[closing|收官]]，由史官撰写评语。' },
  { t: '大变局', in: 'sheet:decide', b: '自公元 206 年起，每隔十余年发生一场[[era|大变局]]：正统之争、诸侯会盟、大国争立、边塞南下或小国归附。发生前两季先有消息，届时各方选边，疆界随之改变。' },
  { t: '失去据点', in: 'sheet:decide', b: '城池尽失而兵马尚存时，战役并未结束：可投奔他方，充任[[guest|客军]]，承担差事；亦可自行夺取城邑。寄居日久，还可[[usurp|反客为主]]。' },
  { t: '返回地图', in: 'any', at: '.sheet-tabs .x', done: (v) => !v.ui.sheet, op: '点击「×」返回地图。', b: '各项功能均可随时在[[season|典籍]]中查阅。' },
  { t: '打开菜单', in: 'map', at: '.menu-btn', done: (v) => v.ui.menu, op: '点击右上角的菜单。', b: '菜单中有存档、典籍、语言、难度与声音等设置。' },
  { t: '存档', in: 'menu', at: '.pause-menu', clear: '.pause-menu, .pause-snd', b: '正式战役每季自动存档，保留最近五季；另有三个手动存档位，可在菜单或开始界面读取。「回到上季」可撤回一季。' },
  { t: '设置', in: 'menu', at: '.pause-snd', clear: '.pause-snd', b: '语言、难度、音量与停表条件均可随时更改。难度分从容、寻常、艰难三档，初次游玩宜选从容。' },
  { t: '合上菜单', in: 'any', at: '.pause .ts-mi.on', done: (v) => !v.ui.menu, op: '点击「返回游戏」。', b: '开始新局时，依次选定剧本、势力与难度。剧本有[[start184|中平元年]]、[[start190|初平元年]]、[[start200|建安五年]]三种，各势力均有各自的任务书。' },
];

export const L_END: Lesson[] = [
  { id: 'home', name: '家室与婚姻', min: 3, learn: ['home'], sub: ['正室、子女与储君', '议婚：人选、名分与聘礼', '为部下做媒'], steps: HOME },
  { id: 'event', name: '事件与献策', min: 2, learn: [], sub: ['事件窗与各项后果', '收起、重新打开与裁定', '采纳或驳回献策'], steps: EVENT },
  { id: 'late', name: '后期与存档', min: 6, learn: ['decide', 'works'], sub: ['国之大役', '爵位、储君、天子与迁都', '内忧、分封与附庸', '胜负、收官与大变局', '存档与设置'], steps: LATE },
];
