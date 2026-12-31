// 第八到十课：外交与邻邦；任务、方略与理念；工商与朝堂
import { rel } from '../../engine/core/util';
import { auxOf } from '../../engine/world/facts';
import { routesOf } from '../../engine/econ/trade';
import { polOf } from '../../engine/people/estates';
import { tripTo } from '../../engine/realm/foreign';
import { find, type Lesson, type Step, type View } from './kit';

const row = (f: string) => `tr[data-fac="${f}"] .cname`;
const facing = (f: string) => (v: View) => !v.ui.sheet && v.ui.sel?.kind === 'fac' && v.ui.sel.id === f;
const at = (id: string) => (v: View) => !v.ui.sheet && v.ui.sel?.kind === 'county' && v.ui.sel.id === id;
const with_ = (v: View, f: string) => rel(v.st, v.F.id, f);

const G = 'gongsunzan', W = 'wuhuan', D = 'daijun', O = 'wo';
const FRIEND: Step[] = [
  { t: '打开公孙瓒军', in: 'sheet:diplo', at: row(G), done: facing(G), op: '在表中点击「公孙瓒军」。', b: '公孙瓒据易京、右北平，与本方接壤。[[opinion|好感]]自 −100 至 100：赠礼、联姻、通商与共同之敌使其上升，交战与背盟使其下降。' },
  { t: '赠礼', in: `fac:${G}`, at: '.side [data-act="gift"]', mark: (v) => with_(v, G).opinion, done: (v) => with_(v, G).opinion > (v.m as number), op: '点击「赠礼」。', b: '「结盟」暂不可用，其提示框注明尚缺的好感。[[gift|赠礼]]一次用钱 60 万，好感 +15。' },
  { t: '结盟', in: `fac:${G}`, at: '.side [data-act="ally"]', way: () => (find('.side [data-act="ally"]:disabled') ? { at: '.side [data-act="gift"]', op: '点击「赠礼」。' } : null), done: (v) => !!with_(v, G).ally, op: '点击「结盟」。', b: '[[ally|盟友]]可应请出兵，彼此可于对方地界取得补给。断盟则损失名望与好感。' },
  { t: '盟约之外', at: '.side .acts2.wrap', b: '盟友可应请对本方之敌[[calltoarms|出兵]]。「联姻」使两家结为[[kin|姻亲]]。「劝其归附」可使弱小势力成为[[vassal|附庸]]，每季纳贡，并随本方参战。' },
  { t: '无主之城', in: 'map', at: `[data-town="${D}"]`, look: D, done: at(D), op: '点击地图上的代郡。', b: '代郡无主，守卒闭门自保。此类城池可出兵攻取，亦可遣使[[woo|招抚]]。' },
  { t: '遣使招抚', in: `city:${D}`, at: '.side .woo .act', done: (v) => v.F.woo === D, op: '点击「遣使招抚」。', b: '花费名望与钱，季末判定。名望、大义与边境驻军提高胜算，城中守备降低胜算。每季限派一位使者。' },
  { t: '打开乌桓', in: 'sheet:diplo', at: row(W), done: facing(W), op: '在「部族」一栏点击「乌桓」。', b: '塞外与山地诸族为[[tribe|部族]]，各有首领，不主动争夺郡县。亲附者可互市、借兵，怨望者于秋冬犯边。' },
  { t: '开关互市', in: `fac:${W}`, at: '.side .tribe [data-act="coin"]', done: (v) => with_(v, W).mart !== undefined, op: '点击「开关互市」。', b: '[[mart|互市]]使双方每季获益：胡羌出马，山越出铁，西域多财货。互市期间好感上升，对方不犯边。' },
  { t: '借兵', in: `fac:${W}`, at: '.side .tribe [data-act="flag"]', done: (v) => auxOf(v.st, v.F.id, W).length > 0, op: '点击「借兵」。', b: '[[borrow|借兵]]为期两年，番兵自成一营，不与本部合并。期满可厚赏遣归，或加饷续留。' },
  { t: '煽动', at: '.side .tribe [data-act="war"]', b: '[[incite|煽动]]使部族进攻与本方交战的邻国。成败取决于部族对双方的好感与军师之谋。敌方亦可施行。' },
  { t: '打开倭国', in: 'sheet:diplo', at: row(O), done: facing(O), op: '在「外国」一栏点击「倭国」。', b: '倭国、林邑、贵霜、安息、大秦等为[[foreign|外国]]。疆界不相接且未曾通使者，无法往来。' },
  { t: '遣使通好', in: `fac:${O}`, at: '.side .tribe [data-act="flag"]', done: () => !!find('.envoys'), op: '点击「遣使通好」。', b: '[[envoy|使团]]逐站行进，往返需时数季。路程越远，渡海与途经敌境越多，归途风险越高。通使之后方可[[mart|通商]]与[[fief|册封]]。' },
  { t: '选定使者', in: `fac:${O}`, at: '.envoys .chip', way: () => (find('.envoys') ? null : { at: '.side .tribe [data-act="flag"]', op: '点击「遣使通好」。' }), done: (v) => !!tripTo(v.st, v.F.id, O), op: '点击列出的第一人。', b: '无职务的人物方可出使，谋略与政事较高者胜算较高；无人可派时，由译长前往。出使期间不得领兵或任官。' },
  { t: '推进至季末', in: 'map', run: true, at: '.ck-go', mark: (v) => v.st.turn, done: (v) => v.st.turn > (v.m as number), op: '点击「推进」，直至季末。', b: '招抚于季末判定。使团与借来之兵均显示于地图。' },
  { t: '代郡归附', in: 'map', keep: true, at: `[data-town="${D}"]`, look: D, done: at(D), op: '点击地图上的代郡。', b: '代郡已归附本方。招抚所得之城[[order|民心]]较低，宜[[relief|赈济]]并委任太守。招抚不引起四邻的[[wary|戒心]]。' },
];

const chosen = (id: string) => () => !!find(`.tn.sel[data-id="${id}"]`);
const pickTask = (id: string, name: string) => () => (chosen(id)() ? null : { at: `.tn[data-id="${id}"]`, op: `点击「${name}」。` });
const paged = (n: number) => () => !!find(`.tp-tabs button:nth-child(${n}).on`);
/** 详情已关、总览未开时，先指向下方的「总览」 */
const overview = () => (find('.tp-tabs') ? null : find('.tp-back') ? { at: '.tp-back', op: '点击详情上方的箭头，返回总览。' } : { at: '.tp-tools button:last-child', op: '点击「总览」。' });
const AIM: Step[] = [
  { t: '任务书', in: 'sheet:mission', at: '.tp-v', done: (v) => v.ui.sheet === 'mission', op: '点击左下角的「志」。', b: '每个势力各有一套[[mission|任务]]，以史事为骨架，为经营提供方向。奖励以永久宣称与永久修正为主。' },
  { t: '分卷', in: 'sheet:mission', at: '.tp-v', b: '任务分卷排列，点击卷名即跳至该卷。拖动可移动画面，滚轮或双指可缩放；左下角的「全卷」将本卷收入画面。' },
  { t: '查看任务', in: 'sheet:mission', at: '.tn[data-id="a1"]', done: chosen('a1'), op: '点击「桃园结义」。', b: '卡片左上角为任务类型，小印为奖励类别，底部为状态：可推行、条件未达成、未解锁。' },
  { t: '任务详情', in: 'sheet:mission', at: '.tp-p .tp-c', way: pickTask('a1', '桃园结义'), b: '右侧列出史实依据、所需时间、花费、前置任务、完成条件与奖励。永久修正终局有效；永久宣称使该地可名正言顺地攻取。' },
  { t: '推行任务', in: 'sheet:mission', at: '.tp-f .t-go', way: pickTask('a1', '桃园结义'), done: (v) => !!v.F.tree?.run, op: '点击「推行任务」。', b: '同一时间只能推行一项。推行期间条件不足，则进度停止；中止推行，则退还半数花费。' },
  { t: '未解锁的任务', in: 'sheet:mission', at: '.tn[data-id="a3"]', done: chosen('a3'), op: '点击「讨伐黄巾」。', b: '带锁的任务尚未解锁。前置任务全部完成之后，方可着手。' },
  { t: '红字条目', in: 'sheet:mission', at: '.tp-p .t-box', way: pickTask('a3', '讨伐黄巾'), b: '未满足的各条以红字标明。目标任务在条件达成后自动完成；危机任务须于限期内达成；以「或」相连者为[[excl|互斥任务]]，只能完成一项。' },
  { t: '总览', in: 'sheet:mission', at: '.tp-back', way: overview, done: () => !!find('.tp-tabs'), op: '点击详情上方的箭头，返回总览。', b: '总览分为「进行」「概要」「所得」三页，列出推行中的任务、结局，以及已得的宣称与修正。' },
  { t: '两种结局', in: 'sheet:mission', at: '.tp-tabs button:nth-child(2)', way: overview, done: paged(2), op: '点击「概要」。', b: '[[ending|路线结局]]给予一项永久修正，游戏继续进行；最终结局完成后，游戏以胜利告终。' },
  { t: '关闭任务书', in: 'any', at: '.tp-h .x', done: (v) => !v.ui.sheet, op: '点击「×」返回地图。', b: '推行中的任务随日期推进，无须停留在此页。' },
  { t: '等待完成', in: 'map', run: true, at: '.ck-go', done: (v) => !!v.ui.ev && !!find('.tw-f .btn'), lack: (v) => !v.F.tree?.run && !v.ui.ev, op: '点击「推进」，直至任务完成。', b: '「桃园结义」所需时间为一个月。' },
  { t: '任务完成', in: 'event', at: '.tw-f .btn', done: (v) => !v.ui.ev, op: '点击「知悉」。', b: '任务完成后弹出此窗，列明所得。奖励即时生效，永久修正可在「所得」页中查看。' },
  { t: '方略页', in: 'sheet:tech', at: '.sheet-tabs', done: (v) => v.ui.sheet === 'tech', op: '点击左下角的「略」。', b: '[[tech|方略]]分农政、军略、治术三支，各十二级，每级对应一个年份。' },
  { t: '选定方略', in: 'sheet:tech', at: ['.tnode.can:not(:has(.bad))', '.tnode.can'], done: (v) => !!v.F.research, op: '点击标出的一项。', b: '研究消耗[[sci|学]]。各城学宫与「兴学」之策增加学的产出。提前于年份研究，费用上升；落后于年份，费用下降。' },
  { t: '鼓舞', in: 'sheet:tech', at: '.tpeek', b: '下方列出该项效果、费用构成与[[boost|鼓舞]]条件。达成鼓舞条件，费用 −30%。' },
  { t: '理念页', in: 'sheet:idea', at: '.sheet-tabs', done: (v) => v.ui.sheet === 'idea', op: '切换到「理念」。', b: '方略达到一定项数，开放一个[[idea|理念]]槽，全局共八槽。' },
  { t: '理念入槽', in: 'sheet:idea', at: '.igroup .mini', done: (v) => v.F.groups.length > 0, op: '点击标出的「入槽」。', b: '每槽放置一组理念，分经济、军事、治术三类。特定两组均学成后，另有[[combo|组合奖励]]。' },
  { t: '学习理念', in: 'sheet:idea', keep: true, at: '.islot.on .mini', done: (v) => Object.values(v.F.ideas).some((n) => n > 0), op: '点击「学」字开头的按钮。', b: '每组五条，以学逐条学习，全部学成后获得组奖励。撤下一组时，已学内容作废。' },
];

const TRADE: Step[] = [
  { t: '工商页', in: 'sheet:trade', at: '.sheet-tabs', done: (v) => v.ui.sheet === 'trade', op: '打开「政」一组中的「工商」。', b: '工商页列出物产行情、商路与奇观。最上方一行为工商岁入的构成。' },
  { t: '物产', in: 'sheet:trade', at: '.goods', b: '盐、铁、马、丝、铜为五种[[goods|物产]]。据有一处产地即获加成，产地每季另有收入，价格随供需浮动。加深的一格为本方已有产地者。' },
  { t: '开设商路', in: 'sheet:trade', at: '.route:not(.on) .mini', done: (v) => routesOf(v.st, v.F.id).length > 0, op: '点击标出的「开通」。', b: '有市坊的郡县可开设[[route|商路]]，通往本方或未交战的他方。收益取决于路程、两端市坊与人口。开战即中断，敌军压境的季度停运。' },
  { t: '奇观与古迹', in: 'sheet:trade', at: '.wonders', b: '[[wonder|奇观]]分为两类：古迹开局即存在，可修缮一次；营造须达到年份并据有该城，天下仅有一座，城破则归新主。' },
  { t: '朝堂页', in: 'sheet:court', at: '.sheet-tabs', done: (v) => v.ui.sheet === 'court', op: '切换到「朝堂」。', b: '朝堂页列出[[estates|世家豪族]]五个集团与五类政令。' },
  { t: '影响与好感', in: 'sheet:court', at: '.est[data-est="shizu"]', b: '[[clout|影响]]为该集团在朝中的分量。[[estate_app|好感]] 30 以上为拥戴，提供加成；−30 以下为不满，带来减益；−60 以下为怨望，将引发事端。' },
  { t: '赏赐', in: 'sheet:court', at: '.est[data-est="waiqi"] .gift', mark: (v) => v.F.estates?.waiqi?.app, done: (v) => (v.F.estates?.waiqi?.app ?? 0) > (v.m as number), op: '点击标出的按钮。', b: '宗亲外戚好感为负，宜加恩赏。每个集团四季可受赏一次。' },
  { t: '借重与抑制', in: 'sheet:court', at: '.est[data-est="shizu"] .est-2', b: '借重某一集团，可即时获得收益，其好感下降；抑制则损失大义，使其影响力降低。' },
  { t: '政令', in: 'sheet:court', at: '.pol-row', b: '[[policy|政令]]分田制、选官、财赋、兵制、教化五类，每类施行一项。各集团对政令的好恶列于其下。' },
  { t: '推行政令', in: 'sheet:court', at: '.pol[data-pol="qingyao"] .mini', done: (v) => polOf(v.F, 'tax') === 'qingyao', op: '点击「轻徭薄赋」之下的「推行」。', b: '推行须花钱，四季后完全生效，同类政令十二季内不得再改。' },
  { t: '返回地图', in: 'any', at: '.sheet-tabs .x', done: (v) => !v.ui.sheet, op: '点击「×」返回地图。', b: '集团好感每季向目标值变动。在「好感」一行停留或长按，可查看构成目标值的各项原因。' },
];

export const L_STATE: Lesson[] = [
  { id: 'friend', name: '外交与邻邦', min: 4, learn: ['diplo'], sub: ['好感、赠礼与结盟', '招抚无主之城', '部族：互市、借兵、煽动', '外国：遣使通好'], steps: FRIEND },
  { id: 'aim', name: '任务、方略与理念', min: 5, learn: ['mission', 'tech', 'idea'], sub: ['任务书与两种结局', '推行任务与领受奖励', '研究方略与鼓舞', '理念槽与理念组'], steps: AIM },
  { id: 'trade', name: '工商与朝堂', min: 3, learn: ['trade', 'court'], sub: ['物产、商路与奇观', '五个集团的影响与好感', '赏赐、借重与抑制', '五类政令'], steps: TRADE },
];
