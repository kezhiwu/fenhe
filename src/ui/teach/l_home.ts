// 第四、五课：城池与营建、人物与任用
import { char, county } from '../../engine/core/util';
import { choose } from './hand';
import { find, type Lesson, type Step, type View } from './kit';

const cty = (v: View, id: string) => county(v.st, id);
const at = (id: string) => (v: View) => !v.ui.sheet && v.ui.sel?.kind === 'county' && v.ui.sel.id === id;
const tileOn = (i: number) => !!find(`.fm-t.sel[data-tile="${i}"]`);
/** 先点图上的第 i 块地 */
const tile = (i: number, op: string) => () => (tileOn(i) ? null : { at: `[data-tile="${i}"] .fm-hit`, op });
const Z = 'zhuojun', S = 'shanggu', J = 'juyong';

const CITY: Step[] = [
  { t: '打开城池', in: 'map', at: `[data-town="${Z}"]`, look: Z, done: at(Z), op: '点击地图上的涿郡。', b: '粮、钱、兵源与学均出自城池。本课讲解城池面板的内容、营建的方法，以及太守的任用。' },
  { t: '人口', at: '.county-s .y:nth-child(1)', b: '前为现有[[pop|人口]]，后为上限。人口越多，可耕之地、赋税与兵源越多。余粮充足时人口逐月增长，修建粮仓可提高上限。' },
  { t: '民心', at: '.county-s .y:nth-child(2)', b: '[[order|民心]]取值 0 至 100，取决于大义、太守与政令等。低于 30 时产出大减，敌国可施计策反。' },
  { t: '守备', at: '.county-s .y:nth-child(3)', b: '[[garrison|守备]]为常驻城中的兵力，随人口与城墙增加。军团不在城中时，由守备守城。' },
  { t: '城郊地块', at: '.farm-box', b: '中央为城内，四周六块为城外的[[tiles|地块]]，地形各异。带「＋」的圆标为可以营建之处，较大的圆标为当前最宜营建之处。' },
  { t: '选取地块', in: `city:${Z}`, at: '[data-tile="3"] .fm-hit', done: () => tileOn(3), op: '点击图中标出的林地。', b: '选中地块后，下方列出该地的地形、每月所产，以及可以开垦的种类。' },
  { t: '营建项目', at: '.tcard', b: '每张卡片为一个[[build|营建]]项目，列有建成后每月所增、预计工期与现有等级。在卡片上停留或长按，可查看用途与所需之工。' },
  { t: '安排动工', in: `city:${Z}`, at: ['.bd.best', '.bd[data-b="farm"]'], way: tile(6, '点击图中标出的平原。'), done: (v) => cty(v, Z).queue.some((q) => q.target.kind === 'imp'), op: '点击标有「最宜」的项目。', b: '「最宜」依地形、人口与现有产出评定。点击卡片即行动工。开垦与城建只用本城之[[prod|工]]，不另花钱。' },
  { t: '营建队列', at: '.bq', b: '动工的项目列于此处，注明尚需多久。一城同时施工一项，其余依次排队，最多三项。' },
  { t: '城内建筑', in: `city:${Z}`, at: '.bd[data-b="granary"]', way: tile(0, '点击图中央的城池。'), done: (v) => cty(v, Z).queue.some((q) => q.target.kind === 'bld' && q.target.b === 'granary'), op: '点击「粮仓」，排入队列。', b: '城内可建城墙、军营、市坊、粮仓、学宫与官署，分别增加守备、兵源、钱、人口上限、学与民心。' },
  { t: '撤下项目', in: `city:${Z}`, at: '.bq-i:nth-child(2) .bq-x', mark: (v) => cty(v, Z).queue.length, done: (v) => cty(v, Z).queue.length < (v.m as number), op: '点击第二项右端的「×」。', b: '队列中的项目可随时撤下，后面的项目依次补上。' },
  { t: '赶工', in: `city:${Z}`, at: '.bq-i:nth-child(1) .mini', mark: (v) => cty(v, Z).queue.length, done: (v) => cty(v, Z).queue.length < (v.m as number), op: '点击「赶工」。', b: '花钱可使当前项目即刻完工，费用取决于剩余之工。' },
  { t: '入城', in: `city:${Z}`, at: '.mini.into', done: () => !!find('.cstage'), op: '点击「入城」。', b: '全屏查看此城。画面中的田地与建筑，均与实际开垦和营建一致。' },
  { t: '出城', in: `city:${Z}`, at: '.cstage > .x', done: () => !find('.cstage'), op: '点击右上角的「×」。', b: '在此处点选地块，同样可以安排营建。开垦与营建达到一定级数后，城池的[[tier|等第]]随之提升。' },
  { t: '任命太守', in: `city:${Z}`, g: 'pick', at: '.govrow select', done: (v) => !!cty(v, Z).governor, auto: (_, el) => choose(el, 'jianyong'), op: '在「太守」一栏中选择简雍。', b: '[[governor|太守]]于郡治任命，以「政」为准：高于 10 则全郡产出与民心上升，低于 10 则下降。建有官署时，加成再增五成。' },
  { t: '托付营建', in: `city:${Z}`, at: '.tend .seg button:nth-child(2)', done: (v) => !!cty(v, Z).tend, op: '在「托付」一栏中点击「重农」。', b: '[[tend|托付]]之后，城中无工程时由太守依所选方针自行动工。再次点击即可收回。' },
  { t: '前往闲置之城', in: `city:${Z}`, at: '.tend .mini.next', done: at(S), op: '点击「去上谷」。', b: '尚有城池无工程时，此处显示前往该城的按钮，便于逐城安排。' },
  { t: '赈济', in: `city:${S}`, at: '[data-act="relief"]', mark: (v) => cty(v, S).order, done: (v) => cty(v, S).order > (v.m as number) + 5, op: '点击「赈济」。', b: '上谷民心仅 40。[[relief|赈济]]费粮 40 万斛，民心立即 +15，每城每季一次。' },
  { t: '募民', in: `city:${S}`, at: '[data-act="settle"]', mark: (v) => cty(v, S).pop, done: (v) => cty(v, S).pop > (v.m as number) + 0.5, op: '点击「募民」。', b: '[[settle|募民]]费粮 80 万斛、钱 20 万，人口 +10 万。同一城每四季一次，人口已达上限时不可用。' },
  { t: '选中全郡', in: `city:${S}`, at: `[data-town="${S}"]`, done: (v) => v.ui.sel?.kind === 'jun', op: '再次点击地图上的上谷。', b: '一郡可辖数城。城池已选中时再次点击，即选中其所在之郡；双击任一城池，效果相同。' },
  { t: '合郡动工', in: `jun:${S}`, at: '.jun-go', done: (v) => cty(v, S).queue.length > 0, op: '点击「合郡动工」。', b: '面板列出郡内各城的归属、人口、民心与工程。一郡各城均归本方时，[[whole_jun|全郡]]产出与民心另有加成。' },
  { t: '等待落成', in: 'map', run: true, at: '.ck-go', done: (v) => (cty(v, J).blds.market ?? 0) > 0, lack: (v) => !cty(v, J).queue.length, op: '点击「推进」，等待居庸关的市坊落成。', b: '工程随时间推进，落成时地图与通知均有提示。月底各城的粮与钱入账，所得数目显示于城池上方。' },
  { t: '郡县总表', in: 'sheet:realm', at: '[data-tut="grp-zheng"]', done: (v) => v.ui.sheet === 'realm', op: '点击左下角的「政」。', b: '城池增多后，可在总表中一并查看。' },
  { t: '总表', at: '.sheet .tbl', b: '每行一城，列有人口、民心、余粮、工、钱、学、太守与营建。标为「闲置」者尚无工程，点击该行即可前往。上方为全境收支。' },
  { t: '粜籴', in: 'sheet:realm', at: '.acts2 .act:nth-child(1)', mark: (v) => v.F.grain, done: (v) => v.F.grain < (v.m as number) - 50, op: '点击「粜」。', b: '[[trade_grain|粜籴]]为粮钱互换：粜为售粮，籴为购粮。存粮接近[[storage|仓储]]上限时宜粜，军粮不足时宜籴。' },
  { t: '自动营建', in: 'sheet:realm', at: '[data-act="auto"]', done: (v) => !!v.st.auto, op: '点击「自动营建」。', b: '[[auto|自动营建]]开启后，各城无工程时自行安排，季末以余钱赶工。再次点击即可关闭。' },
  { t: '返回地图', in: 'any', at: '.sheet-tabs .x', done: (v) => !v.ui.sheet, op: '点击「×」返回地图。', b: '城池闲置或民心不稳时，左上角均有提醒。' },
];

const GUAN = '.ccard[data-tut="char-guanyu"]';
const tab = (i: number) => !!find(`.cq-t button:nth-child(${i}).on`);
const toDeal = () => (tab(3) ? null : { at: '.cq-t button:nth-child(3)', op: '点击「来往」页签。' });

const PEOPLE: Step[] = [
  { t: '人物页', in: 'sheet:chars', at: '[data-tut="grp-ren"]', done: (v) => v.ui.sheet === 'chars', op: '点击左下角的「人」。', b: '主将、太守与各项职务均由[[char|人物]]担任。麾下文武、[[office2|官职]]、在野名士与俘虏均列于此页。' },
  { t: '人物卡', at: GUAN, b: '姓名之旁为年岁，其下为[[post|职务]]。「统、武、谋、政」为四项[[stats|能力]]，依[[rating|统一规则]]评定，满分 20。长条为[[loyalty|忠诚]]，条上刻度为其趋向值。' },
  { t: '打开名帖', in: 'sheet:chars', at: GUAN, done: (v) => v.ui.who === 'guanyu', op: '点击关羽的人物卡。', b: '名帖分三页：其人、交情、来往。界面各处的人名，点击后亦可打开名帖。' },
  { t: '其人', at: '.cq-b', clear: '.cq-st, .cq-line, .cc-rel', b: '列出能力、性情、特质、出身与亲族。[[temper|性情]]决定其好恶，未详者可经往来得知；[[traits|特质]]影响作战、产出与忠诚。' },
  { t: '交情', in: 'who:guanyu', at: '.cq-t button:nth-child(2)', done: () => tab(2), op: '点击「交情」。', b: '[[tie|交情]]列出其人对主公的看法，每一条均注明缘由；其下为与其亲厚者、有嫌隙者。有嫌隙的两人不宜同任一处。' },
  { t: '来往', in: 'who:guanyu', clear: '.cq-ties section', at: '.cq-t button:nth-child(3)', done: () => tab(3), op: '点击「来往」。', b: '[[deed|来往]]为主公亲自与其人交往，分公开与暗中两类，每类同时限办一件。暗中打探，可得知其[[grip|把柄]]。' },
  { t: '选择对酌', in: 'who:guanyu', clear: '.dgrp', at: '[data-deed="drink"]', way: toDeal, done: () => !!find('[data-deed="drink"].on'), op: '点击「对酌」。', b: '名称之下为胜算：八成表示十次之中约有八次成功。' },
  { t: '开始办理', in: 'who:guanyu', at: '.deal-r .btn', way: () => toDeal() ?? (find('[data-deed].on') ? null : { at: '[data-deed="drink"]', op: '点击「对酌」。' }), done: (v) => !!v.F.deeds?.open, op: '点击右下方的「对酌」按钮。', b: '左侧为成功与失败的后果，右侧为影响胜算的因素、花费与所需日数。' },
  { t: '恩威', in: 'who:guanyu', clear: '[data-dg="power"]', at: '[data-dg="power"]', way: toDeal, b: '「恩威」为主公之权柄。[[sworn|结义]]、[[marry|许婚]]与收为[[adopt|义子]]使其长期亲附，[[study|劝学]]可增长能力，[[exile|放逐]]与[[execute|赐死]]则折损大义。' },
  { t: '合上名帖', in: 'any', at: '.charcard .x', done: (v) => !v.ui.who, op: '点击「×」。', b: '对酌需二日，时间推进后方见结果。' },
  { t: '赏', in: 'sheet:chars', at: `${GUAN} .cc-acts button:nth-child(1)`, mark: (v) => char(v.st, 'guanyu')!.loyalty, done: (v) => char(v.st, 'guanyu')!.loyalty > (v.m as number) + 2, op: '点击关羽卡片上的「赏」。', b: '[[reward|赏]]费钱 50 万，忠诚立即 +15，此后逐渐回落。宜用于忠诚偏低而急需挽留之人。' },
  { t: '封', in: 'sheet:chars', at: `${GUAN} .cc-acts button:nth-child(2)`, done: (v) => !!char(v.st, 'guanyu')!.titled, op: '点击关羽卡片上的「封」。', b: '[[title|封]]费名望 120，忠诚立即 +25，此后长期 +15，每人限一次。' },
  { t: '征辟', in: 'sheet:chars', at: '.chip[data-ch="chengyu"] .mini', done: (v) => char(v.st, 'chengyu')!.fac === v.F.id, op: '点击程昱右侧的「征辟」。', b: '在野名士尚未出仕，花费名望与钱即可[[recruit|征辟]]。名士依史实年份陆续出现，亦可能先为他方所用。' },
  { t: '劝降', in: 'sheet:chars', at: '.chip[data-ch="dengmao"] .mini', done: (v) => char(v.st, 'dengmao')!.fac === v.F.id, op: '点击邓茂右侧的「劝降」。', b: '交战中擒获的敌将为[[captive|俘虏]]，可[[persuade|劝降]]、[[release|释放]]或[[behead|斩首]]。劝降的胜算取决于其忠诚与本方大义。' },
  { t: '任命军师', in: 'sheet:chars', g: 'pick', at: '.ch-bar .ch-post:nth-of-type(1) select', done: (v) => !!v.F.advisor, auto: (_, el) => choose(el, 'chengyu'), op: '在「军师」一栏中选择程昱。', b: '[[advisor|军师]]以「谋」为准，提高进攻战力与计策胜算。其旁的[[steward|长史]]以「政」为准，增加钱的收入。' },
  { t: '官职', in: 'sheet:chars', at: '.offices .sub-h .mini', mark: (v) => Object.values(v.F.offices ?? {}).filter(Boolean).length, done: (v) => Object.values(v.F.offices ?? {}).filter(Boolean).length > (v.m as number), op: '点击「择才补缺」。', b: '各国官职不同，每职对应一项能力。「择才补缺」自[[idle|赋闲]]人物中选择合适者就任，亦可在各职之下逐一指定。' },
  { t: '宴饮群臣', in: 'sheet:chars', at: '.ch-feast', done: (v) => v.F.feast === v.st.turn, op: '点击「宴饮群臣」。', b: '[[feast|宴饮群臣]]使麾下众人忠诚 +8，每八季一次。多人忠诚偏低时，较逐一赏赐更为节省。' },
  { t: '返回地图', in: 'any', at: '.sheet-tabs .x', done: (v) => !v.ui.sheet, op: '点击「×」返回地图。', b: '同组的「家室」与「外交」分别见第十一课与第八课。' },
  { t: '等待结果', in: 'map', run: true, keep: true, at: '.ck-go', done: (v) => !v.F.deeds?.open, op: '点击「推进」，等待对酌的结果。', b: '进行中的往来列于「大纲」。结果以通知显示，并记入双方的交情。' },
];

export const L_HOME: Lesson[] = [
  { id: 'city', name: '城池与营建', min: 7, basic: true, learn: ['realm'], sub: ['人口、民心、守备与城郊地块', '动工、排队、撤下、赶工与入城', '任命太守、托付营建、赈济与募民', '郡县总表、粜籴与自动营建'], steps: CITY },
  { id: 'people', name: '人物与任用', min: 5, basic: true, learn: ['chars'], sub: ['人物卡、忠诚与名帖', '来往、赏、封与宴饮群臣', '征辟名士、劝降俘虏', '军师、长史与官职'], steps: PEOPLE },
];
