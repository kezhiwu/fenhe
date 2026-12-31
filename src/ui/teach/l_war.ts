// 第六、七课：军队与作战、计策与议和
import { armiesOf, armyById } from '../../engine/core/armies';
import type { Army } from '../../engine/core/types';
import { county, rel, size } from '../../engine/core/util';
import { find, type Lesson, type Step, type View } from './kit';

const G = 'guangyang', S = 'shanggu';
const led = (v: View, gen: string): Army | undefined => v.st.armies.find((a) => a.gen === gen);
const n = (v: View, gen: string) => { const a = led(v, gen); return a ? size(a) : 0; };
const mine = (v: View, id: string) => county(v.st, id).owner === v.F.id;
/** 这支军正往 id 去（攻城、移动、远行都算） */
const bound = (v: View, gen: string, id: string) => { const a = led(v, gen); return !!a && ((a.order.k !== 'hold' && a.order.to === id) || a.dest === id || a.leg?.to === id || a.loc === id); };
const picked = (id: string) => () => !!find(`.tpl.on[data-tpl="${id}"]`);

const ARMY: Step[] = [
  { t: '选中军团', in: 'map', at: '[data-gen~="guanyu"]', look: 'zhuojun', done: (v) => v.ui.sel?.kind === 'army' && armyById(v.st, v.ui.sel!.id)?.gen === 'guanyu', op: '点击涿郡的军旗。', b: '本课以攻取广阳为例，讲解征兵、行军、攻城与补给。广阳为黄巾军所据，与本方交战。' },
  { t: '兵种', at: '.side .statrow.big', b: '[[army|军团]]由[[inf|步卒]]、[[arc|弓弩手]]与[[cav|骑兵]]组成。步卒费用最低；弓弩手长于守城；骑兵长于平原与草原，于山林泽地减弱。' },
  { t: '士气与主将', at: '.side .statrow.big ~ .statrow', b: '[[morale|士气]]随作战与缺粮下降，驻守时回升，过低则接战即溃。[[general|主将]]统率每高一点，[[power|战力]]约 +3%，可在下方更换。' },
  { t: '军务页', in: 'sheet:army', at: '[data-tut="grp-jun"]', done: (v) => v.ui.sheet === 'army', op: '点击左下角的「军」。', b: '征募新军与设定编制，均在「军务」页办理。' },
  { t: '编制', in: 'sheet:army', at: '.tpl[data-tpl="t3"]', done: picked('t3'), op: '在「编制」一栏中点击「守军」。', b: '[[template|编制]]为预设的兵种配比，已有中军、先锋、守军三种。选中之后，右侧可逐[[ying|营]]增减人数，亦可另立新编制。' },
  { t: '集结地与主将', at: '.mu-r .govrow', b: '新军于集结地成军，须为本方未被围困的城池。主将可在征召时一并指派，亦可暂缺。' },
  { t: '征召新军', in: 'sheet:army', at: '.mu-r [data-act="barracks"]', way: (v) => (picked('t3')() || armiesOf(v.st, v.F.id).length !== v.m ? null : { at: '.tpl[data-tpl="t3"]', op: '在「编制」一栏中点击「守军」。' }), mark: (v) => armiesOf(v.st, v.F.id).length, done: (v) => armiesOf(v.st, v.F.id).length > (v.m as number), op: '点击「征召『守军』」。', b: '[[muster|征兵]]费钱与[[manpower|兵源]]，弓弩手另耗铁，骑兵另耗马。每城每季可征一千人，军营每级再加一千。' },
  { t: '精兵', in: 'sheet:army', at: '.corps', b: '[[corps|精兵]]为史书有载的精锐部队，须具备相应的人物、地点与钱粮方可练成。作战时位于前列，伤亡后在本方地界逐渐补足。' },
  { t: '返回地图', in: 'any', at: '.sheet-tabs .x', done: (v) => !v.ui.sheet, op: '点击「×」返回地图。', b: '新军已在涿郡成军，尚无主将。' },
  { t: '合兵', in: 'army:guanyu', at: '[data-act="merge"]', mark: (v) => n(v, 'guanyu'), done: (v) => n(v, 'guanyu') > (v.m as number) + 0.5, op: '点击「合兵」。', b: '同城的军团可并为一支，由当前主将统领。其旁「分兵」分出一半另成一军，「遣散」退回一半兵源。' },
  { t: '补满', in: 'army:zhangfei', at: '.recruit [data-tpl="t2"]', mark: (v) => n(v, 'zhangfei'), done: (v) => n(v, 'zhangfei') > (v.m as number) + 0.5, op: '在「补满」一栏中点击「先锋」。', b: '驻于本方城池的军团，可按所选编制补足缺额，兵员由全境就近征集。' },
  { t: '进攻', in: 'army:guanyu', at: `[data-town="${G}"]`, look: G, done: (v) => bound(v, 'guanyu', G), op: '点击地图上的广阳。', b: '选中军团后，相邻各城以颜色标示：绿色为可以前往，红色为可以进攻。点击即下达军令。' },
  { t: '两路并进', in: 'army:zhangfei', at: `[data-town="${G}"]`, look: G, done: (v) => bound(v, 'zhangfei', G), op: '点击地图上的广阳。', b: '数支军团可同攻一城。兵力多于战场所能容纳时，多出之兵自侧翼[[flank|包抄]]。' },
  { t: '行军', in: 'map', run: 'on', at: '.ck-go', done: (v) => v.ui.war || v.ui.scroll || mine(v, G), op: '点击「推进」，等待两军抵达广阳。', b: '军旗逐日前移，军令一栏注明尚余几日。兵临城下后即行[[siege|围城]]，每十日进攻一次。' },
  { t: '战前军议', at: '.vs', b: '大战开始之前召开[[council|军议]]。上方为双方主将、兵力与士气，中间为地形、[[walls|城防]]与时节，其下「探报」推测敌方的打法。[[pass|关隘]]利于守方，[[river|渡河]]不利于攻方。' },
  { t: '打法', at: '.jw-grid', b: '每种打法旁为[[odds|胜算]]，以「成」计；标有「荐」者为谋士所荐。点选任一打法，下方列出成败的后果与影响胜算的因素。' },
  { t: '定计', in: 'war', at: '.jw-foot .btn.on', done: (v) => !v.ui.war, op: '点击右下角的「采用」。', skip: '军议已结束，可跳过此步。', b: '「主将自决」为交由主将选择，「暂且收兵」为解围而去。' },
  { t: '战况', at: '.zk', b: '战后逐段演示经过，上方列出双方主将、兵力、打法与成败，下方为记述。点击画面可进至下一段，「跳过」则直接显示结果。此后可在季报中再次查阅。' },
  { t: '合上战况', in: 'any', at: '.zk .jw-foot .btn', done: (v) => !v.ui.scroll, op: '点击「关闭」。', b: '一次进攻未必攻克。围城进度随历次进攻累积，满值即告城破。' },
  { t: '攻克广阳', in: 'map', run: true, at: '.ck-go', done: (v) => mine(v, G), op: '等待广阳攻克。时间暂停时，点击「推进」。', b: '点击「疾」或「飞」可加快时间。围城期间，城中粮道断绝，守军士气渐低。' },
  { t: '新得之城', in: 'map', at: `[data-town="${G}"]`, look: G, done: (v) => !v.ui.sheet && v.ui.sel?.kind === 'county' && v.ui.sel.id === G, op: '点击地图上的广阳。', b: '新近易手之城民心偏低，两年之内逐渐恢复。宜留兵驻守，并施赈济，以防策反。' },
  { t: '远行', in: 'army:guanyu', at: `[data-town="${S}"]`, look: S, done: (v) => v.ui.far === S || bound(v, 'guanyu', S), op: '点击地图上的上谷。', b: '目的地不相邻时，亦可直接点选，称为[[march|远行]]。军团沿途逐城前行，直至抵达。' },
  { t: '出发', in: 'any', at: '.farbar-in .mini.on', way: (v) => (v.ui.far ? null : wayFar(v)), done: (v) => bound(v, 'guanyu', S), op: '点击「出发」。', b: '下方注明全程日数，以及途中须攻破的城池。确认之后，军团方始动身。' },
  { t: '改为固守', in: 'army:guanyu', at: '.side .statrow .mini', done: (v) => !led(v, 'guanyu')?.dest, op: '点击「改为固守」。', b: '军令可随时更改。改为固守后，军团就地驻扎，不再前行。' },
  { t: '补给图', in: 'map', at: '[data-mode="supply"]', way: (v) => (v.ui.modeOpen ? null : { at: '.mode-cur', op: '点击右上角，展开地图模式。' }), done: (v) => v.ui.mode === 'supply', op: '选择「补给」。', b: '每处可供养的兵力有限，由就地之粮与[[supply|粮道]]转运之粮合计。驻军超过此数即为[[starve|缺粮]]，士卒逃散，战力下降。' },
  { t: '补给不足时', in: 'army:guanyu', at: '.side .statrow.big ~ .statrow ~ .statrow', b: '军团面板亦注明当地的补给比例，低于 100% 即须分兵就食，或在前线郡治修建粮仓。出境作战时，军粮消耗加半。' },
  { t: '开局次序', at: '.alerts', b: '正式开局之初，宜依左上角的提醒逐项办理：各城安排[[build|营建]]，任命[[governor|太守]]与[[advisor|军师]]，选定[[tech|方略]]，推行一项[[mission|任务]]，然后推进日期。此后每季重复一次。' },
];
/** 远行条收起来了：回去再点一次目的地 */
const wayFar = (v: View) => (v.ui.sel?.kind === 'army' ? { at: `[data-town="${S}"]`, op: '再次点击地图上的上谷。', look: S } : { at: '[data-gen~="guanyu"]', op: '选中关羽所部。', look: led(v, 'guanyu')?.loc });

const F = 'zhangyan', Z = 'zhongshan';
const facing = (id: string) => (v: View) => !v.ui.sheet && v.ui.sel?.kind === 'fac' && v.ui.sel.id === id;
const war = (v: View, f: string) => !!rel(v.st, v.F.id, f).war;
const dealing = () => (find('.pact') ? null : { at: '[data-act="peace"]', op: '点击「议和」。' });

const FOE: Step[] = [
  { t: '外交页', in: 'sheet:diplo', at: '.sheet-tabs', done: (v) => v.ui.sheet === 'diplo', op: '打开「人」一组中的「外交」。', b: '外交页列出已知的各方势力，注明其郡县、兵力，以及与本方的关系与好感。他方兵力为[[fog|斥候]]估计之数。' },
  { t: '打开黑山军', in: 'sheet:diplo', at: `tr[data-fac="${F}"] .cname`, done: facing(F), op: '在表中点击「黑山军」。', b: '点击势力名称，即打开其面板，地图同时移至其治所。点击城池面板左上角的印章，效果相同。' },
  { t: '双方强弱', at: '.side .relrow', b: '「军力对比」为本方军力与对方之比，高于 100% 即本方占优。面板上方另列其城池、兵力、府库与[[exhaustion|厌战]]。' },
  { t: '出师之名', at: '.side [data-act="war"]', b: '宣战宜有[[cb|出师之名]]，如宣称其地、收复故地、援助盟友、报[[revenge|血仇]]、奉天子讨不臣。无名而战，大义 −120。本方对中山郡已有宣称。' },
  { t: '宣战', in: `fac:${F}`, at: '.side [data-act="war"]', done: (v) => war(v, F), op: '点击「宣战」。', b: '[[war|宣战]]后，对方的盟友、宗主与附庸可能一同参战。攻取无主之城则无须宣战。' },
  { t: '计策页', in: 'sheet:scheme', at: '.sheet-tabs', done: (v) => v.ui.sheet === 'scheme', op: '打开「军」一组中的「计策」。', b: '[[scheme|计策]]每季可施行一项，季末判定成败。主谋为[[advisor|军师]]，其「谋」越高，[[odds|胜算]]越大。' },
  { t: '四种计策', at: '.schemes', b: '劫粮焚毁敌方存粮，并断其粮道；流言降低敌郡民心；离间降低敌将忠诚；招降使民心低于 30 的邻近敌郡改旗归附。' },
  { t: '施行流言', in: 'sheet:scheme', at: `[data-scheme="liuyan"] [data-to="${Z}"]`, done: (v) => !!v.F.scheme, op: '在「流言」一栏中点击中山。', b: '各目标之后注明现状与胜算。选定之后，季末之前仍可更换或作罢，费用于季末支付。' },
  { t: '返回地图', in: 'any', at: '.sheet-tabs .x', done: (v) => !v.ui.sheet, op: '点击「×」返回地图。', b: '计策于季末见效，出兵不必等候。' },
  { t: '进攻中山', in: 'army:guanyu', at: `[data-town="${Z}"]`, look: Z, done: (v) => bound(v, 'guanyu', Z), op: '点击地图上的中山。', b: '攻取城池与获胜均累积[[warscore|战争分]]，议和时以此折算条款。' },
  { t: '攻克中山', in: 'map', run: true, at: '.ck-go', done: (v) => mine(v, Z), op: '点击「推进」，直至中山攻克。', b: '小规模的战斗不召开军议，由主将自行决断。此役约需六十日，点击「疾」或「飞」可加快。' },
  { t: '季末判定', in: 'map', run: true, at: '.ck-go', mark: (v) => v.st.turn, done: (v) => v.st.turn > (v.m as number) || !v.F.scheme, op: '点击「推进」，直至季末。', b: '计策、[[woo|招抚]]与人事均于季末判定，结果载于季报与「大纲」的近事之中。' },
  { t: '再议黑山军', in: 'sheet:diplo', at: `tr[data-fac="${F}"] .cname`, done: facing(F), op: '在表中点击「黑山军」。', b: '表中「战争分」一栏为正，表示本方占优。' },
  { t: '战争分与厌战', at: '.side .relrow', b: '战争越久，双方[[exhaustion|厌战]]越高，民心与产出随之下降。目的已达时，宜及早议和。' },
  { t: '其余举措', at: '.side .acts2.wrap', b: '「大举出征」动用储备征募新军，两年内战力提高，到期依战果论功过。疆域达到对方四倍且兵力占优时，可[[summon|遣使招降]]，使其举国归附；重赂其近臣，胜算更高。' },
  { t: '议和', in: `fac:${F}`, at: '.side [data-act="peace"]', done: () => !!find('.pact'), op: '点击「议和」。', b: '[[peace|和约]]条款有割地、赔款、称臣、[[hostage|质子]]与断盟，双方均可让出。' },
  { t: '拟定条款', in: `fac:${F}`, at: '.pact .acts2 .mini:nth-child(1)', way: dealing, done: () => !!find('.pact .term.on'), op: '点击「按对方底线拟定」。', b: '各条款旁为折算的战争分。所要之数不得超过战果；「罢兵之意」为正，表示对方尚可让步。亦可逐条点选。' },
  { t: '提出和约', in: `fac:${F}`, at: '.pact .acts2 .mini:nth-child(2)', way: dealing, done: (v) => !war(v, F), op: '点击「提出和约」。', b: '条款之下注明对方是否应允。不附条款者为白和，双方各守现有之地。' },
  { t: '停战', at: '.side .relrow', b: '议和后[[truce|停战]]八季，期间双方不得再次开战。' },
  { t: '各方的戒心', in: 'sheet:diplo', at: '.netb', done: (v) => v.ui.sheet === 'diplo', op: '打开「人」一组中的「外交」。', b: '攻取土地会使四邻生出[[wary|戒心]]，相距越近、取地越急，增加越多。竖线标示五十之处，过线者可能结网。' },
  { t: '包围网', in: 'sheet:diplo', at: '.netb', b: '戒心满五十者达三家，即可能结成[[net|包围网]]：攻击其中一方，其余一同应战。暂缓取地、遣使解释、归还故土，均可使各方退出。' },
  { t: '动手之前', in: 'map', at: '.modes2 .mode-cur', done: (v) => v.ui.modeOpen, op: '关闭页面，点击右上角，展开地图模式。', b: '「戒心」模式以颜色标示各方的戒心。点开他方城池，亦可看到攻取此城将使何方戒心增加。' },
];

export const L_WAR: Lesson[] = [
  { id: 'army', name: '军队与作战', min: 7, basic: true, learn: ['army'], sub: ['兵种、士气与主将', '编制、征召、精兵、合兵与补满', '两路攻城、战前军议与战况', '远行、固守、补给与开局次序'], steps: ARMY },
  { id: 'foe', name: '计策、宣战与议和', min: 5, learn: ['scheme', 'diplo'], sub: ['出师之名、宣战与招降', '四种计策与季末判定', '战争分、厌战与和约条款', '停战、戒心与包围网'], steps: FOE },
];
