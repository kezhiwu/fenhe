// 各国的精兵：史书或传说里有名有姓的那几支。凑齐了人、地和本钱才养得起，编进军中，跟着主将打仗。
// need 用 engine/tree/reward.ts 的目标代号，| 是有一样就行；who 里 han 是汉地群雄，cult.xx 是一整套国风，其余是国名。
import type { Terrain, UnitType } from '../engine/core/types';

export interface CorpsDef {
  id: string; name: string; who: string[]; u: UnitType;
  /** 初成军的营数，国大了还能多养 */
  n: number;
  /** 上阵时比同样多的寻常兵强几成 */
  att: number; def: number;
  /** 在这些地形上再强几成 */
  on?: [Terrain[], number];
  /** 攻城时削去几成城墙；渡水时补回几成；对面骑兵越多越占便宜 */
  wall?: number; cross?: number; antiCav?: number;
  need?: string; year?: number; till?: number;
  /** 只有任务树能解锁的 */
  tree?: boolean;
  note: string;
  /** 图还没画好时借谁的 */
  art?: string;
}
const OPEN: Terrain[] = ['plain', 'steppe', 'desert'], HILL: Terrain[] = ['hills', 'mountain', 'forest'], WET: Terrain[] = ['river', 'marsh', 'coast'];
const C = (id: string, name: string, who: string, u: UnitType, n: number, att: number, def: number, note: string, x: Partial<CorpsDef> = {}): CorpsDef => ({ id, name, who: who.split(' '), u, n, att, def, note, ...x });

export const CORPS: CorpsDef[] = [
  // —— 汉地 ——
  C('hubaoqi', '虎豹骑', 'han', 'cav', 3, 0.6, 0.3, '曹军最精锐的骑兵，缺员由百人将中选补。曾于长坂一日一夜追击三百余里。', { on: [OPEN, 0.2], need: 'c:caochun|c:caoxiu|c:caozhen|c:caoren' }),
  C('baier', '白毦兵', 'han', 'inf', 3, 0.35, 0.65, '刘备麾下精兵，以白牦牛尾为饰。诸葛亮称其为“西方上兵”。', { need: 'c:chendao|c:liubei&c:zhaoyun' }),
  C('xianzhen', '陷阵营', 'han', 'inf', 2, 0.7, 0.35, '高顺所部，七百余人，号称千人。铠甲兵器精练齐整，攻击无不破者。', { wall: 0.35, need: 'c:gaoshun' }),
  C('baima', '白马义从', 'han', 'cav', 3, 0.5, 0.25, '选善射者组成，皆乘白马，分列左右两翼。乌桓人相告须避开白马长史。', { on: [['steppe', 'desert'], 0.3], need: 'c:gongsunzan|c:zhaoyun&z2:幽州' }),
  C('xiandeng', '先登死士', 'han', 'arc', 3, 0.45, 0.5, '伏于盾下不动，待敌骑进至数十步，同时跃起，以强弩射击。', { antiCav: 0.8, need: 'c:quyi' }),
  C('xiliang', '西凉铁骑', 'han', 'cav', 4, 0.5, 0.2, '以凉州大马著称，羌汉混编，其地妇女亦能挟弓而斗。', { on: [OPEN, 0.15], need: 'z3:凉州|c:machao|c:mateng|c:dongzhuo' }),
  C('danyang', '丹阳兵', 'han', 'inf', 4, 0.35, 0.35, '丹阳山险，民多果劲。曹操、刘备、陶谦均曾在此募兵。', { on: [HILL, 0.3], need: 'o:danyang' }),
  C('qingzhou', '青州兵', 'han', 'inf', 5, 0.3, 0.25, '黄巾降众自成一军，仅听命于收编者。', { need: 'c:caocao&z1:兖州|z3:青州' }),
  C('wudang', '无当飞军', 'han', 'arc', 3, 0.45, 0.5, '南中青羌劲卒万余家，移至蜀地，编为五部，所当无前，号为飞军。', { on: [HILL, 0.4], need: 'k2:yizhou,yongchang,yuexi,zangke&z4:益州|c:wangping&z4:益州' }),
  C('yuanrong', '元戎连弩士', 'han', 'arc', 3, 0.35, 0.65, '诸葛亮所制连弩，一弩十矢俱发，以铁为矢，矢长八寸。', { need: 'c:zhugeliang&A2', art: 'unit_han_arc' }),
  C('jiefan', '解烦兵', 'han', 'inf', 3, 0.45, 0.45, '吴国精兵，因应急赴难、为君解忧而得名。', { cross: 0.6, on: [WET, 0.15], need: 'z3:扬州&r1|c:handang&z2:扬州' }),
  C('dongzhou', '东州兵', 'han', 'inf', 4, 0.25, 0.4, '南阳、三辅流民数万户入益州，州牧收编为兵。其众与当地大族不和。', { need: 'z4:益州', art: 'unit_han_inf' }),
  C('bingzhou', '并州骑', 'han', 'cav', 3, 0.45, 0.2, '并州长期与匈奴交战，其民自幼熟习骑射。', { on: [OPEN, 0.2], need: 'z2:并州|c:lvbu&c:zhangliao', art: 'unit_xiliang' }),
  C('huben', '虎贲羽林', 'han', 'inf', 3, 0.35, 0.55, '天子宿卫。战死者的遗孤由羽林收养，教以五兵，称羽林孤儿。', { need: 'L60&r2', art: 'unit_han_inf' }),
  C('hushi', '虎士', 'han', 'inf', 2, 0.5, 0.55, '主将的亲卫，由典韦、许褚等猛士统领，出则随行，入则宿卫。', { tree: true, art: 'unit_han_inf' }),
  C('tuqi', '乌桓突骑', 'han', 'cav', 4, 0.55, 0.2, '柳城之战后内迁的乌桓部众，由其首领统率，随军征伐，号为天下名骑。', { on: [OPEN, 0.2], tree: true, art: 'unit_nomad_elite' }),
  C('louchuan', '楼船', 'han', 'inf', 4, 0.35, 0.45, '船上起楼三重，列女墙战格，外蒙皮革以防矢石，用于江湖作战。', { cross: 1.2, on: [WET, 0.35], tree: true, art: 'unit_han_inf' }),
  C('huangjin', '黄巾力士', 'huangjin han', 'inf', 5, 0.35, 0.2, '黄巾精兵，饮用符水，深信可避刀兵。', { need: 'c:zhangjiao|c:zhangbao|c:guanhai' }),
  C('tengjia', '藤甲兵', 'nanman han', 'inf', 3, 0.3, 0.7, '以藤条浸油制成甲胄，刀箭难入，渡江不沉，唯惧火攻。（据《三国演义》）', { cross: 1, on: [WET, 0.2], need: 'c:wutugu|c:menghuo|k3:yizhou,yongchang,yuexi,zangke' }),
  // —— 罗马 ——
  C('jinwei', '禁卫军', 'cult.rome', 'inf', 4, 0.4, 0.4, '驻于罗马城外，军饷三倍于军团士兵。负责护卫皇帝，亦曾多次废立皇帝。', { need: 'z2:意大利', art: 'unit_rome_elite' }),
  C('duonao', '多瑙老兵', 'cult.rome', 'inf', 5, 0.35, 0.45, '长期戍守边境河流的军团士兵，可在封冻的河面上列阵作战。', { wall: 0.2, need: 'z4:多瑙', art: 'unit_rome_inf' }),
  C('damatia', '达尔马提亚骑兵', 'cult.rome', 'cav', 4, 0.55, 0.25, '加里恩努斯将各军骑兵集中为一支，驻于米兰，机动驰援各地。', { on: [OPEN, 0.15], year: 250, need: 'z2:多瑙', art: 'unit_rome_cav' }),
  C('tuoqi', '铁甲驼骑', 'h_palmyra hatela osroene', 'cav', 3, 0.45, 0.35, '人与骆驼均披鳞甲。战马不耐骆驼气味，往往受惊。', { antiCav: 0.6, on: [['desert'], 0.35], need: 'T1', art: 'unit_arab_elite' }),
  C('paermila', '沙漠弓手', 'h_palmyra hatela osroene', 'arc', 3, 0.45, 0.5, '帕尔米拉与奥斯若恩的弓手，受罗马雇用，戍守不列颠边墙与撒哈拉边境。', { need: 'n2', art: 'unit_arab_arc' }),
  // —— 波斯 ——
  C('busi', '不死军', 'bosi', 'cav', 4, 0.5, 0.45, '员额一万，缺员即时补足，人数始终不变。其名沿自居鲁士时代。', { need: 'r2|n8', art: 'unit_pers_elite' }),
  C('tieqi', '全甲铁骑', 'cult.pers', 'cav', 4, 0.6, 0.2, '人马全身披甲，仅露双目。罗马史家称其状如铜像。', { on: [OPEN, 0.2], need: 'S1|i10|L50', art: 'unit_pers_cav' }),
  // —— 贵霜、天竺、泰米尔 ——
  C('guishuangxiang', '贵霜战象', 'cult.kush', 'cav', 3, 0.5, 0.4, '象背设木楼，载弓手两名。贵霜钱币上亦有国王骑象之像。', { antiCav: 0.5, wall: 0.25, need: 'C200', art: 'unit_kush_elite' }),
  C('yuezhi', '月氏铁骑', 'cult.kush', 'cav', 4, 0.45, 0.2, '先祖自敦煌西迁至妫水，世代善于养马骑射。', { on: [['steppe', 'desert', 'plain'], 0.2], need: 'S2', art: 'unit_kush_cav' }),
  C('xiangjiu', '王家象厩', 'cult.ind', 'cav', 4, 0.5, 0.35, '《利论》称王者之胜首在于象。战象可用于破阵、踏营与撞击城门。', { wall: 0.35, antiCav: 0.5, need: 'n4', art: 'unit_ind_elite' }),
  C('hanghui', '行会兵', 'cult.ind', 'arc', 4, 0.25, 0.4, '织工、油商与金匠行会各自供养的武装，平时护送商队，战时受雇于国王。', { need: 'T2', art: 'unit_ind_arc' }),
  C('wangqian', '王前勇士', 'cult.tam', 'inf', 3, 0.6, 0.35, '出征前由国王赐予战花。背部负伤者以此为耻，面北绝食而死。', { need: 'P20', art: 'unit_tam_elite' }),
  // —— 倭、三韩 ——
  C('chibing', '女王持兵者', 'wo yidu', 'inf', 3, 0.25, 0.65, '女王宫室楼观、城栅严设，常有人持兵守卫。', { need: 'c:beimihu|c:yiyu|n6', art: 'unit_wa_elite' }),
  C('tiezu', '铁镞队', 'cult.wa', 'arc', 3, 0.45, 0.35, '木弓短下长上，竹箭用骨镞或铁镞，铁料来自弁辰。', { need: 'i6|t1', art: 'unit_wa_arc' }),
  C('kaima', '铠马武士', 'gaogouli fuyu baiji', 'cav', 3, 0.55, 0.35, '人马均披铁札甲，其形象见于高句丽古墓壁画。', { on: [OPEN, 0.15], need: 'i10|M1', art: 'unit_kor_elite' }),
  C('tangong', '檀弓手', 'cult.kor', 'arc', 3, 0.4, 0.45, '乐浪檀弓出其地。能步战，矛长三丈，或数人共持之。', { on: [HILL, 0.3], need: 'n3', art: 'unit_kor_arc' }),
  C('mogong', '貊弓手', 'cult.kor', 'arc', 3, 0.45, 0.4, '小水貊所产良弓，汉地称为貊弓。其人居于山地，行步皆走。', { on: [HILL, 0.3], tree: true, art: 'unit_kor_arc' }),
  C('guoxia', '果下马骑兵', 'cult.kor', 'cav', 3, 0.4, 0.35, '马高三尺，能行于果树之下，登山涉谷与平地无异。', { on: [HILL, 0.45], tree: true, art: 'unit_kor_cav' }),
  C('yilou', '挹娄射手', 'cult.kor', 'arc', 3, 0.55, 0.3, '弓长四尺，力如弩；箭用楛木，青石为镞，施毒于上，中人即死。', { on: [['forest', 'hills', 'mountain'], 0.3], tree: true, art: 'unit_kor_arc' }),
  // —— 南海 ——
  C('dachuan', '扶南大船', 'funan dunxun', 'inf', 4, 0.35, 0.3, '每船可载百人，桨手分列两舷，依号令同时划桨。', { cross: 1.2, on: [WET, 0.3], need: 'n2', art: 'unit_nan_elite' }),
  C('xiangzhen', '象阵', 'linyi shanguo piao funan', 'cav', 3, 0.5, 0.35, '战时乘象作战，前后以持藤牌者护卫象足。', { antiCav: 0.5, on: [['forest', 'marsh'], 0.25], need: 'n3', art: 'unit_ind_cav' }),
  // —— 草原、北方 ——
  C('shediao', '射雕手', 'cult.nomad xiongnu xianbei wuhuan', 'cav', 3, 0.5, 0.25, '匈奴中善射猎雕者。李广所遇三人，曾射伤汉军数十骑。', { on: [['steppe', 'desert'], 0.35], need: 'S1|n3', art: 'unit_nomad_elite' }),
  C('hanxue', '汗血骑', 'dawan', 'cav', 3, 0.5, 0.3, '所乘为大宛贰师良马，汉武帝曾用兵四年求取。', { on: [OPEN, 0.2], need: 'S1', art: 'unit_xi_cav' }),
  C('langpi', '狼皮战士', 'cult.ger', 'inf', 4, 0.6, 0.1, '不着甲，仅披狼皮，作战时狂呼冲锋，据称不觉伤痛。', { on: [['forest', 'marsh', 'hills'], 0.25], need: 'W1|B6', art: 'unit_ger_elite' }),
  C('changmao', '长矛铁骑', 'sarmat yancai bosporus', 'cav', 4, 0.6, 0.2, '矛长两丈，须双手持握，以双膝控马。', { on: [OPEN, 0.25], need: 'S1|n3', art: 'unit_sar_elite' }),
  // —— 红海、西域 ——
  C('beidu', '贝都因驼骑', 'saba ximuye hadalamao', 'cav', 3, 0.4, 0.25, '一驼乘两人，前者驾驭，后者射箭。南阿拉伯碑铭中称其为“国王的阿拉伯人”。', { on: [['desert'], 0.4], need: 'n3', art: 'unit_arab_cav' }),
  C('zhuowa', '渡海矛兵', 'akesumu', 'inf', 4, 0.45, 0.3, '自阿杜利斯乘船渡海作战。所征服的部族均刻于国王石座之上。', { cross: 1, need: 'n3', art: 'unit_arab_inf' }),
  C('nubia', '努比亚弓手', 'kushi', 'arc', 4, 0.5, 0.45, '古埃及人称此地为“弓之国”。弓手拇指佩戴石制扳指。', { on: [['desert', 'river'], 0.2], need: 'n3', art: 'unit_arab_arc' }),
  C('foguo', '佛国甲士', 'cult.xi', 'inf', 3, 0.3, 0.6, '着高领铁甲，胸前有圆护两面。其形象见于龟兹石窟壁画。', { on: [['desert'], 0.25], need: 'n2', art: 'unit_xi_elite' }),
];
export const CORPS_BY = Object.fromEntries(CORPS.map((c) => [c.id, c])) as Record<string, CorpsDef>;
