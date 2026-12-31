// 第一至三课：界面与地图、时间与提醒、词条与典籍
import { EN } from '../../i18n/lang';
import { press, write } from './hand';
import { find, type Lesson, stageOf, type Step, type View } from './kit';

/** 涿郡在画面上的位置，和它到广阳的距离：前者变了是拖动过，后者变了是缩放过 */
const town = (id: string) => { const r = find(`[data-town="${id}"]`)?.getBoundingClientRect(); return r ? [r.left + r.width / 2, r.top + r.height / 2] : null; };
const span = (): number => { const a = town('zhuojun'), b = town('guangyang'); return a && b ? Math.hypot(a[0] - b[0], a[1] - b[1]) : 0; };
const moved = (v: View) => { const a = town('zhuojun'), b = v.m as number[] | null; return !a || !b || Math.hypot(a[0] - b[0], a[1] - b[1]) > (stageOf()?.getBoundingClientRect().width ?? 844) * 0.05; };
/** 代拖一段地图 */
const haul = () => {
  const w = stageOf()?.querySelector('.mapwrap'), r = w?.getBoundingClientRect(); if (!w || !r) return;
  const at = (type: string, x: number) => w.dispatchEvent(new PointerEvent(type, { bubbles: true, clientX: x, clientY: r.top + r.height * 0.55, pointerId: 77, pointerType: 'mouse', button: 0 }));
  const x0 = r.left + r.width * 0.55;
  at('pointerdown', x0);
  for (let i = 1; i <= 8; i++) setTimeout(() => at('pointermove', x0 - (r.width * 0.12 * i) / 8), i * 30);
  setTimeout(() => at('pointerup', x0 - r.width * 0.12), 280);
};

/** 代滚一格滚轮 */
const wheel = () => { const w = stageOf()?.querySelector('.mapwrap'), r = w?.getBoundingClientRect(); if (w && r) w.dispatchEvent(new WheelEvent('wheel', { deltaY: -160, bubbles: true, cancelable: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 })); };

const MAP: Step[] = [
  { t: '说明卡', b: '每一步的内容写在此卡上。红框标示操作的位置，办成后自动进入下一步。「代为操作」演示此步，「上一步」返回重看。按住此卡可将其移开，右上角的两个按钮为课目表与收起。' },
  { t: '目标', b: '每局统治一方势力：经营郡县，任用人物，或战或和。据有天下多数郡县，或完成[[mission|任务书]]中的最终结局，即为获胜。以下以中平元年的刘备军为例。' },
  { t: '界面布局', b: '上方为资源栏与日期，中央为天下大图。左上为提醒，左下为五组功能页，右下为时间控制。本课依次介绍各处的用途。' },
  { t: '资源栏', at: '.top .res-main', b: '左起为[[grain|粮]]、[[coin|钱]]、[[manpower|兵源]]、[[prestige|名望]]。大字为现有数量，小字为每月增减，绿色为增，红色为减。' },
  { t: '收支明细', in: 'map', at: '[data-tut="res-grain"]', keep: true, done: (v) => v.ui.res === 'grain', op: '点击资源栏中的「粮」。', b: '每一项资源均可点开，逐条列出收入与支出，即[[ledger|账簿]]。粮产自各郡余粮，用于供养军队；超出[[storage|仓储]]上限的部分逐月腐坏。' },
  { t: '其余资源', at: '.top .res-more', b: '其后为[[iron|铁]]、[[horse|马]]、[[sci|学]]、[[legit|大义]]。铁用于征募弓弩手，马用于征募骑兵，学用于研究方略与学习理念，大义影响民心、忠诚与爵位。' },
  { t: '移动地图', in: 'map', g: 'drag', mark: () => town('zhuojun'), done: moved, auto: haul, op: ['按住地图任意处并拖动。', '单指按住地图并滑动。'], b: '地图东西相连，可一直向一个方向移动。东起倭地，西至罗马，均在同一幅图上。' },
  { t: '缩放地图', in: 'map', g: 'zoom', mark: span, done: (v) => { const a = span(), b = v.m as number; return !a || !b || Math.abs(a / b - 1) > 0.12; }, auto: wheel, op: ['在地图上滚动鼠标滚轮，或在触控板上双指上下滑动。', '双指在地图上张开或合拢。'], b: '缩小后只显示各势力的名号与疆域，放大后显示县城、关隘与军旗。' },
  { t: '返回治所', in: 'map', at: '.map-ui.zoom button:last-child', done: (v) => v.hit('.map-ui.zoom button:last-child'), op: '点击右侧的圆形准星按钮。', b: '无论地图移到何处，此按钮均将画面移回本方[[capital|治所]]。' },
  { t: '城池', in: 'map', at: '[data-town="zhuojun"]', look: 'zhuojun', done: (v) => v.ui.sel?.kind === 'county' && v.ui.sel.id === 'zhuojun', op: '点击地图上的涿郡。', b: '红色城徽为势力治所，城楼图形为[[county|郡治]]，圆点为县城，关隘、营垒与部落各有图形。深色城徽表示该城筑有城墙。' },
  { t: '城池面板', in: 'any', at: '.side .x', done: (v) => !v.ui.sel, op: ['点击「×」关闭面板。点击已选中的城池以外的空白处亦可。', '点按「×」关闭面板。'], b: '右侧面板列出该城的人口、民心、守备、产出与营建，第四课详述。' },
  { t: '军旗', at: '[data-gen~="guanyu"]', look: 'zhuojun', b: '旗帜表示一支[[army|军团]]，旗上为主将之姓，旗下为兵数。其他势力的军队仅在本方[[fog|视野]]之内显示。' },
  { t: '地图模式', in: 'map', at: '.mode-cur', done: (v) => v.ui.modeOpen || v.ui.mode !== 'owner', op: '点击右上角的「势力」。', b: '地图有多种[[modes|显示模式]]，分疆域、邦交、内政、军务四组，各以颜色与数字呈现一类情形。' },
  { t: '外交图', in: 'map', at: '[data-mode="diplo"]', way: (v) => (v.ui.modeOpen ? null : { at: '.mode-cur', op: '点击右上角，展开地图模式。' }), done: (v) => v.ui.mode === 'diplo', op: '选择「外交」。', b: '外交图以颜色区分各势力与本方的关系：红为交战，绿为同盟。图例列于地图下方。选中他方城池时，改以该方的立场显示。' },
  { t: '一处的详情', in: 'map', g: 'hover', at: '[data-town="zhuojun"]', look: 'zhuojun', done: () => !!find('.tip.slim'), op: ['将指针停在涿郡之上，稍待片刻。', '长按涿郡约半秒，然后松开。'], b: '提示随模式而变：外交图列出该方的邦交，民心图列出民心的来源。停在军旗之上，则列出主将、兵力与士气。' },
  { t: '恢复势力图', in: 'map', at: '[data-mode="owner"]', way: (v) => (v.ui.modeOpen ? null : { at: '.mode-cur', op: '点击右上角，展开地图模式。' }), done: (v) => v.ui.mode === 'owner', op: '再次展开，选择「势力」。', b: '势力图为默认模式，各色代表各势力的疆域。' },
  { t: '大纲', in: 'map', at: '.tab.left', done: (v) => v.ui.outline, op: '点击屏幕左缘的「大纲」。', b: '大纲列出本方各军团、进行中的往来与婚约、战事及近事记录。' },
  { t: '由大纲前往', in: 'map', at: '.outline-drawer .ol-row', way: (v) => (v.ui.outline ? null : { at: '.tab.left', op: '点击屏幕左缘的「大纲」。' }), done: (v) => v.ui.sel?.kind === 'army', op: '点击大纲中的任一军团。', b: '点击其中一行，地图即移至该处并打开对应面板。' },
  { t: '收起大纲', in: 'map', at: '.tab.left', done: (v) => !v.ui.outline, op: '点击「收」，收起大纲。', b: '收起后地图恢复原有宽度。' },
  { t: '五组功能页', at: '.groups', b: '「志」为任务；「政」为郡县、工商、朝堂、大役与决议；「军」为军务与计策；「人」为人物、家室与外交；「略」为方略与理念。' },
  { t: '打开功能页', in: 'map', at: '[data-tut="grp-zheng"]', done: (v) => v.ui.sheet === 'realm' || v.ui.sheet === 'trade', op: '点击左下角的「政」。', b: '点击其中一字，打开该组的首页。再次点击同一字即可关闭。' },
  { t: '切换页签', in: 'sheet:realm', at: '[data-tut="sheet-trade"]', done: (v) => v.ui.sheet === 'trade', op: '点击上方的「工商」页签。', b: '同组各页以页签排列于上方。页面打开期间时间暂停。' },
  { t: '返回地图', in: 'any', at: '.sheet-tabs .x', done: (v) => !v.ui.sheet, op: '点击右上角的「×」。', b: '关闭页面后回到地图，时间仍处于暂停状态。' },
];

const TIME: Step[] = [
  { t: '日历', at: '.top .date', b: '时间逐日推进，每月三十日，三月为一[[season|季]]。钱粮于每月月底入账，计策、招抚与人事于季末判定。' },
  { t: '推进', in: 'map', at: '.ck-go', done: (v) => v.ui.run, op: ['点击右下角的「推进」，或按空格键。', '点按右下角的「推进」。'], b: '本局开始时时间处于暂停状态。推进后日期逐日变化，军队行军，工程施工。' },
  { t: '暂停', in: 'map', at: '.ck-go', done: (v) => !v.ui.run, op: ['再次点击该按钮，或按空格键。', '再次点按该按钮。'], auto: (_, el) => { if (el) press(el); }, b: '时间可随时暂停，次数不限。暂停期间可查看任何页面并下达任何命令。' },
  { t: '速度', in: 'map', run: true, at: '.ck-row .ck-v:nth-child(3)', done: (v) => v.ui.v === 2 && v.day >= 6, auto: (v, el) => { if (el && !v.ui.run) press(el); }, op: ['点击「疾」，或按数字键 3。', '点按「疾」。'], b: '速度分缓、常、疾、飞四档，每秒分别推进约一日、三日、十日、三十日。选定速度后时间即开始推进。' },
  { t: '推进至下一事件', in: 'map', run: true, at: '.ck-skip', mark: (v) => v.st.turn, done: (v) => v.st.turn > (v.m as number), auto: (v, el) => { if (el && !v.ui.run) press(el); }, op: ['点击「推进至下一事件」，或按 N 键。', '点按「推进至下一事件」。'], b: '快速推进，遇军队抵达、城池易主、敌军来犯或换季时自动停止。无事可办时宜用此键。' },
  { t: '通知', in: 'map', at: '.toasts .toast', done: (v) => v.ui.report, op: '点击屏幕下方的「入夏」通知。', skip: '通知已消失。可跳过此步。', b: '营建落成、军队抵达、战事与换季均以通知形式显示于屏幕下方。点击通知可查看详情，不点击则数秒后消失。' },
  { t: '季报', at: '.report.season', b: '每季之初可查阅上一季的季报，内有收支、营建、战事与人事变动。' },
  { t: '关闭季报', in: 'any', at: '.report .x', done: (v) => !v.ui.report, op: '点击「×」关闭季报。', b: '季报不会自动弹出，仅以通知提示。' },
  { t: '提醒', at: '.alerts', b: '左上角的图标为待办提醒：红色为紧急，黄色为应尽快处理，其余为可选事项。图标右下的数字为同类事项的数量。' },
  { t: '处理提醒', in: 'map', at: '.alert[data-alert="sci"]', done: (v) => v.ui.sheet === 'tech', op: '点击「方略未定」提醒。', b: '点击图标可直接前往处理。事项办妥后，提醒自行消失。' },
  { t: '返回地图', in: 'any', at: '.sheet-tabs .x', done: (v) => !v.ui.sheet, op: '点击「×」返回地图。', b: '方略的研究见第九课。推进时间之前先查看提醒，可避免遗漏。' },
];

/** 开着几张提示框；地图上指着一处弹出来的不算 */
const tips = () => stageOf()?.querySelectorAll('.tip:not(.slim)').length ?? 0;
/** 「钱」的那一张提示框 */
const coin = () => find('.tip [data-go="upkeep"]')?.closest('.tip');
/** 提示框收起来了：先把它重新叫出来 */
const recall = () => (coin() ? null : { at: '[data-tut="res-coin"]', op: ['将指针停在「钱」上片刻，重新显示提示框。', '长按「钱」约半秒，重新显示提示框。'] as [string, string], g: 'hover' as const });

const TERM: Step[] = [
  { t: '显示说明', in: 'map', g: 'hover', at: '[data-tut="res-coin"]', done: () => !!coin(), op: ['将指针停在「钱」上片刻，不必点击。', '长按「钱」约半秒，然后松开。'], b: '界面中的数字、图标与按钮大多附有说明。提示框列出数值的来源，以及相关规则。' },
  { t: '钉住提示框', in: 'map', at: ['.tip:has([data-go="upkeep"]) .tip-pin', '.tip .tip-pin'], way: recall, done: () => !!coin()?.classList.contains('pinned'), op: ['将指针移入提示框，点击右上角的「钉」。', '点按提示框右上角的「钉」。'], b: '移开指针或点击别处，提示框即自动收起。点击「钉」可将其固定在屏幕上，操作其他页面时仍可对照查看。' },
  { t: '词条', in: 'map', at: ['.tip .kw[data-go="upkeep"]', '.tip .kw'], way: recall, done: (v) => tips() > 1 && v.hit('.tip .kw'), op: '点击提示框中的「军饷」。', b: '带虚线的词为词条。点击后在旁展开该词条的释义，原提示框保持不变。' },
  { t: '逐层展开', in: 'map', at: ['.tip:last-child .kw', '.tip .kw'], way: recall, done: (v) => tips() > 2 && v.hit('.tip .kw'), op: '在新展开的提示框内，再点击一个带虚线的词。', skip: '此词条没有下一级词条，可跳过此步。', b: '释义中的词条可继续展开，最多同时显示三层，每一层均可单独钉住。' },
  { t: '关闭提示框', in: 'map', at: '.tip .tip-x', done: () => tips() === 0, op: ['点击各提示框的「×」，或按 Esc 键全部关闭。', '点按各提示框的「×」，直至全部关闭。'], b: '未钉住的提示框在点击别处时自动收起；已钉住的须点击「×」关闭。' },
  { t: '面板中的说明', in: 'city:zhuojun', g: 'hover', at: '.county-s .y:nth-child(2)', done: () => tips() > 0, op: ['将指针停在「民心」一项上。', '长按「民心」一项。'], b: '各面板中的数值均可如此查看。民心的说明列出当前值、趋向值，以及每一项影响因素。' },
  { t: '典籍', in: 'map', at: '.top .date', done: (v) => v.ui.help, op: '点击上方的日期，打开典籍。', b: '典籍收录全部词条，按类编排。菜单与标题画面亦设有入口。' },
  { t: '检索', in: 'help', g: 'type', at: '.cx-q', done: () => ((find('.cx-q') as HTMLInputElement | null)?.value.length ?? 0) > 0, auto: (_, el) => write(el, EN ? 'grain' : '粮'), op: '在左上角输入「粮」。', b: '输入任意字词，左侧即只列出名称或释义中含有该字词的词条。' },
  { t: '查阅词条', in: 'help', at: '.cx-l a:not(.on)', done: (v) => v.hit('.cx-l a'), op: '点击左侧任一词条。', b: '右侧显示该词条的释义，下方「相关」列出引用该词条的其他词条。' },
  { t: '词条互见', in: 'help', at: ['.cx-r .kw', '.cx-see a'], done: (v) => v.hit('.cx-r .kw') || v.hit('.cx-see a'), op: '点击释义中的词条，或「相关」中的词条。', b: '词条之间可直接跳转，便于循序了解一项制度的全貌。' },
  { t: '合上典籍', in: 'any', at: '.codex .x', done: (v) => !v.ui.help, op: '点击「×」合上典籍。', b: '此后各课的说明文字中，凡带虚线的词均可点击查阅。' },
];

export const L_BASIC: Lesson[] = [
  { id: 'map', name: '界面与地图', min: 4, basic: true, learn: ['realm'], sub: ['资源栏与收支明细', '移动、缩放地图，选取城池与军团', '地图模式、大纲与五组功能页'], steps: MAP },
  { id: 'time', name: '时间与提醒', min: 3, basic: true, learn: [], sub: ['推进、暂停与四档速度', '通知与季报', '左上角的待办提醒'], steps: TIME },
  { id: 'term', name: '词条与典籍', min: 3, basic: true, learn: [], sub: ['以悬停或长按查看说明', '点开词条，逐层展开，钉住提示框', '在典籍中检索词条'], steps: TERM },
];
