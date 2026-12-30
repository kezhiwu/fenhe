// 各国自己的官职：军师、长史之外，朝中还有几把椅子，坐什么人、管什么事，各国不一样。
// by 是看哪一样本事；mods 是由十六分本事的人坐着时的好处，本事高低按成数增减（engine/world/office.ts）。
import type { CultId } from './abroad/kit';
import type { Mods } from '../engine/world/mods';

export type StatKey = 'lead' | 'war' | 'wit' | 'pol';
export interface OfficeDef { id: string; /** 汉地的官名随位号升：州牧、公、王、帝 */ name: string | [string, string, string, string]; by: StatKey; mods: Mods; note: string }
const O = (id: string, name: OfficeDef['name'], by: StatKey, mods: Mods, note: string): OfficeDef => ({ id, name, by, mods, note });

export const OFFICES: Record<CultId | 'han', OfficeDef[]> = {
  han: [
    O('hu', ['门下督', '中护军', '中尉', '卫尉'], 'lead', { fresh: 8, upkeep: -0.05 }, '掌亲军宿卫与武官选任。'),
    O('nong', ['劝农从事', '典农中郎将', '司农', '大司农'], 'pol', { grain: 0.08, growth: 0.05 }, '掌屯田，督察耕种与收成，管理屯田民户。'),
    O('jian', ['督邮', '校事', '御史大夫', '司隶校尉'], 'war', { order: 3, coin: 0.03 }, '巡行各县，纠察官吏。'),
    O('xue', ['文学从事', '文学祭酒', '博士祭酒', '太常'], 'wit', { sci: 0.08, charCost: -0.08 }, '掌学校与礼仪，主持经学教育。'),
    O('bin', ['从事中郎', '主客', '大行', '大鸿胪'], 'wit', { opinion: 8, scheme: 0.04 }, '掌接待各方使者，参与交涉。'),
  ],
  rome: [
    O('liang', '粮务长官', 'pol', { grain: 0.08, order: 1 }, '掌罗马城的粮食供应，督运埃及与阿非利加的粮船。'),
    O('cheng', '城市长官', 'pol', { order: 4 }, '由资深元老担任，统辖三个城防大队，维持罗马城治安。'),
    O('jian', '舰队长官', 'lead', { river: 0.15, routeC: 0.08 }, '驻于米塞努姆，统领海军。老普林尼曾任此职，死于维苏威火山喷发。'),
    O('fa', '诉状官', 'wit', { legit: 0.4, sci: 0.05 }, '掌各省呈文，为皇帝起草批复。'),
    O('xi', '希腊文书长', 'wit', { opinion: 8, scheme: 0.03 }, '掌致东方诸城与诸国的希腊文书信，多由著名演说家担任。'),
  ],
  pers: [
    O('qian', '千夫长', 'lead', { fresh: 8, upkeep: -0.05 }, '掌宫门守卫，觐见国王者均须经其准许。'),
    O('ma', '骑兵长', 'war', { cav: 0.06, horse: 1 }, '波斯高级官职，铭文中位次在诸王之后、大贵族之前。'),
    O('ku', '司库', 'pol', { coin: 0.06 }, '掌泰西封府库与各省贡赋。'),
    O('si', '祭司长', 'wit', { legit: 0.4, order: 2 }, '掌圣火祭祀与婚丧诉讼，主持国王加冕。'),
    O('jie', '军械长', 'war', { iron: 1, def: 0.03 }, '掌军械库，登记并保管铠甲兵器。'),
  ],
  kush: [
    O('dao', '大总督', 'lead', { notCore: 4, forceLimit: 0.04 }, '贵霜于秣菟罗与波罗奈斯各设一员，治理恒河流域，天竺语称“大刹帝利”。'),
    O('bian', '边将', 'lead', { garrison: 0.12, def: 0.03 }, '镇守开伯尔与铁门两处山口，大夏语称“卡拉兰格”。'),
    O('shuai', '军帅', 'war', { att: 0.04 }, '碑铭中称“执杖者”，出征时行于军旗之前。'),
    O('miao', '神庙总管', 'wit', { order: 3, legit: 0.2 }, '国中奉祀神祇二十余位，由其主持祭祀。'),
    O('shang', '商队长', 'pol', { routeC: 0.12, coin: 0.03 }, '掌过境商队的稽查与征税。'),
  ],
  ind: [
    O('guo', '国师', 'wit', { legit: 0.5, sci: 0.04 }, '由通晓吠陀的婆罗门担任，辅佐国王，参议和战。'),
    O('shui', '税务总管', 'pol', { coin: 0.06, grain: 0.03 }, '据《利论》，掌城、乡、矿、田、林、畜、路七项收入。'),
    O('shuai', '军帅', 'lead', { att: 0.04, fresh: 4 }, '统领步、马、车、象四军。'),
    O('xiang', '象厩长', 'war', { cav: 0.07 }, '掌战象的捕捉、饲养与训练。'),
    O('bian', '边防长', 'lead', { garrison: 0.14 }, '掌关隘与渡口，查验往来行人。'),
  ],
  tam: [
    O('si', '祭司', 'wit', { legit: 0.4, order: 2 }, '泰米尔诗中所称国王左右五众之一，掌祭祀。'),
    O('shuai', '军帅', 'lead', { att: 0.04, inf: 0.03 }, '统军将领，凯旋时由国王授予刻名金戒指。'),
    O('shi', '使者', 'wit', { opinion: 10 }, '掌出使交涉，战时往来于两军之间。'),
    O('mi', '密探', 'wit', { scheme: 0.06, vision: 1 }, '以苦行僧、花贩、卜者等身份潜入敌城刺探。'),
    O('gang', '港监', 'pol', { coin: 0.05, routeC: 0.08 }, '掌市舶税收，货物须加盖虎、鱼或弓形印记后方可起运。'),
  ],
  wa: [
    O('zhi', '伊支马', 'pol', { order: 4 }, '邪马台首席官职，其下有弥马升、弥马获支等。'),
    O('shuai', '一大率', 'lead', { opinion: 5, att: 0.03 }, '常治伊都国，检察诸国，诸国畏惮之，职如汉之刺史。'),
    O('da', '大倭', 'pol', { coin: 0.06, routeC: 0.05 }, '国国有市，交易有无，由其监督。'),
    O('shuai2', '持衰', 'wit', { river: 0.15, legit: 0.2 }, '渡海时不梳洗、不食肉、不近妇人，以求航行平安。平安则获厚赠，遇险则受责罚。'),
    O('nu', '卑奴母离', 'war', { garrison: 0.14 }, '各国副官，掌边境烽火与栅栏。'),
  ],
  kor: [
    O('dui', '对卢', 'wit', { legit: 0.4, tech: -0.04 }, '由诸大加推举。设对卢则不置沛者。'),
    O('pei', '沛者', 'lead', { att: 0.04, forceLimit: 0.03 }, '率本部作战，战后向国王呈报兵员。'),
    O('you', '优台', 'pol', { order: 3, growth: 0.04 }, '原为一部之长，入王城任官。'),
    O('shi', '使者', 'pol', { grain: 0.05, tribute: 0.1 }, '掌沃沮、东濊的租税，征收貊布、鱼盐与海中食物。'),
    O('zao', '皂衣先人', 'war', { fresh: 8, garrison: 0.05 }, '着黑衣、不剃发，率领青年习武。'),
  ],
  nan: [
    O('xina', '西那婆帝', 'lead', { att: 0.04, fresh: 4 }, '林邑两大官之一，掌军事。其名源自天竺语，意为军帅。'),
    O('sapo', '萨婆地歌', 'pol', { coin: 0.05, order: 1 }, '林邑两大官之一，掌政务。'),
    O('lun', '伦多姓', 'pol', { grain: 0.05, order: 2 }, '属官第一等，掌田租征收。'),
    O('ge', '歌伦致帝', 'war', { inf: 0.05 }, '属官第二等，掌藤牌与弓箭。'),
    O('yi', '乙他伽兰', 'lead', { garrison: 0.12 }, '属官第三等，驻守各处木城。'),
  ],
  nomad: [
    O('lu', '大禄', 'wit', { opinion: 6, legit: 0.3 }, '乌孙之相，辅佐昆莫处理国事。'),
    O('jiang', '左大将', 'lead', { cav: 0.05, att: 0.02 }, '掌左部草场与军队。'),
    O('xi', '翕侯', 'lead', { forceLimit: 0.06 }, '自领一部，听命随军出征。'),
    O('jian', '大监', 'pol', { order: 3, coin: 0.03 }, '掌人口与牲畜的统计。'),
    O('qi', '骑君', 'war', { horse: 1, fresh: 5 }, '掌马匹的挑选与饲养。'),
  ],
  ger: [
    O('jun', '军头', 'lead', { att: 0.05 }, '日耳曼诸部的军事首领，由部众依勇武推举，与国王并立。'),
    O('ji', '听马的祭司', 'wit', { order: 3, legit: 0.2 }, '于圣林中饲养白马，出兵前听其嘶鸣以占吉凶。'),
    O('bai', '百户长', 'pol', { forceLimit: 0.05, man: 0.03 }, '每村出百人，由其统领并裁断争讼。'),
    O('hu', '扈从首领', 'war', { loyalty: 4, fresh: 4 }, '首领的扈从，首领战死而独自生还者终身蒙羞。'),
    O('ge', '歌者', 'wit', { prestige: 0.5, charCost: -0.05 }, '以歌谣传述部族历史，因其族尚无文字。'),
  ],
  arab: [
    O('gai', '盖勒', 'lead', { forceLimit: 0.05, att: 0.02 }, '部族之长，率本部从军，并掌水井与牧地。'),
    O('ba', '修坝官', 'pol', { grain: 0.08 }, '掌水利，以水钟计时，分配各村用水。'),
    O('shang', '商队长', 'pol', { coin: 0.05, routeC: 0.08 }, '率大队骆驼往来沙漠，成功者由城中立柱记功。'),
    O('tuo', '驼骑长', 'war', { cav: 0.05, vision: 1 }, '熟悉沙漠水井与路径，为大军引路。'),
    O('miao', '神庙司库', 'wit', { legit: 0.3, store: 0.1 }, '掌神庙香料，征收十分之一后方许过秤出售。'),
  ],
  xi: [
    O('fu', '辅国侯', 'wit', { legit: 0.4, opinion: 3 }, '位次仅次于国王，多由国王的叔父担任。'),
    O('que', '却胡侯', 'lead', { def: 0.05, garrison: 0.05 }, '汉朝所置官号，意为抵御胡人，由西域本地人担任。'),
    O('yi', '译长', 'wit', { opinion: 8, routeC: 0.04 }, '掌各方语言的翻译。'),
    O('zhou', '州长', 'pol', { order: 4 }, '见于佉卢文木牍的官号，掌地方诉讼与缉捕。'),
    O('shui', '税监', 'pol', { coin: 0.05, grain: 0.03 }, '掌谷物、酒与毡毯等实物税的征收。'),
  ],
};
