// 女子的名册：史书上有名有事的几十位，加上各州名门、闺名用字，给无名的那些配出身。
// 史书多只记姓氏（“甄氏”“步氏”），不另编名字；生年不详的按夫君、子女推估，成婚年从史，未满十八的一律推到成年以后。
import type { TemperId } from '../engine/types';
import type { Zz } from './people_early';

/** 娘家：f 父、b 兄弟（人物 id）；都没有就只写郡望 */
export interface LadyRow {
  id: string; name: string; born: number; dies: number;
  st: [lead: number, war: number, wit: number, pol: number];
  temper: TemperId; traits?: string[];
  f?: string; b?: string; m?: string; house: string; jun: string;
  wed?: [year: number, man: string, rank: 'wife' | 'con']; // 夫君在名册上
  wedTo?: string; // 夫君不在名册上
  note: string; zz: Zz; yy: number;
}
const L = (id: string, name: string, born: number, dies: number, st: LadyRow['st'], temper: TemperId, house: string, jun: string, note: string, zz: Zz, yy: number, o: Partial<LadyRow> = {}): LadyRow => ({ id, name, born, dies, st, temper, house, jun, note, zz, yy, ...o });

export const LADIES: LadyRow[] = [
  // —— 曹魏 ——
  L('dingshi', '丁氏', 156, 218, [4, 2, 11, 13], 'gang', '沛国丁氏', 'peiguo', '曹操原配，抚养曹昂如己出', 'j', 2, { wed: [175, 'caocao', 'wife'] }),
  L('bianshi', '卞氏', 160, 230, [6, 2, 14, 17], 'jing', '琅邪卞氏', 'langya', '性俭约，不尚华丽，有母仪德行', 'z', 3, { wed: [179, 'caocao', 'con'], traits: ['治世'] }),
  L('caojie', '曹节', 196, 260, [5, 3, 13, 14], 'gang', '沛国曹氏', 'peiguo', '曹操之女，怒斥夺玺之使，掷玺于轩下', 'h', 2, { f: 'caocao' }),
  L('zhenshi', '甄氏', 183, 221, [3, 2, 15, 15], 'yi', '中山甄氏', 'zhongshan', '上蔡令甄逸之女，九岁喜书，劝家中散谷济乡里', 'z', 4, { wed: [201, 'yuanxi', 'wife'], traits: ['仁德'] }),
  L('guohou', '郭氏', 184, 235, [5, 2, 17, 13], 'ming', '安平郭氏', 'anping', '其父奇之，字以“女王”；有智数，时时进言', 'z', 2, { traits: ['奇谋'] }),
  L('zhangchunhua', '张春华', 189, 247, [6, 5, 16, 12], 'ji', '河内张氏', 'henei', '少有德行，智识过人', 'h', 2, { wed: [208, 'simayi', 'wife'] }),
  L('wangyuanji', '王元姬', 217, 268, [4, 2, 16, 16], 'jing', '东海王氏', 'donghai', '王朗孙女，八岁诵诗论；早言钟会见利忘义', 'h', 1, { wed: [236, 'simazhao', 'wife'], traits: ['治世'] }),
  L('xinxianying', '辛宪英', 191, 269, [6, 2, 18, 14], 'jing', '颍川辛氏', 'yingchuan', '辛毗之女，聪朗有才鉴，料事多中', 'j', 2, { f: 'xinpi', traits: ['奇谋'] }),
  L('xiahoulingnv', '夏侯令女', 222, 280, [4, 3, 12, 11], 'yi', '沛国夏侯氏', 'peiguo', '守义不移，断发截耳以明志', 'j', 2, { traits: ['忠义'] }),
  L('xiahoushi', '夏侯氏', 186, 245, [5, 6, 9, 10], 'hao', '沛国夏侯氏', 'peiguo', '夏侯霸从妹，出行樵采，遇张飞', 'j', 2, { wed: [205, 'zhangfei', 'wife'], b: 'xiahouyuan' }),
  // —— 袁、刘、吕 ——
  L('liufuren', '刘氏', 160, 212, [4, 2, 10, 11], 'ji', '渤海刘氏', 'bohai', '袁绍后妻，袁尚之母，性酷妒', 'j', 2, { wed: [179, 'yuanshao', 'wife'] }),
  L('caishi', '蔡氏', 168, 220, [4, 2, 12, 12], 'ji', '襄阳蔡氏', 'xiangyang', '蔡瑁之姊，与弟共誉刘琮而毁刘琦', 'f', 3, { wed: [191, 'liubiao', 'wife'], b: 'caimao' }),
  L('lvshi', '吕氏', 180, 240, [9, 13, 7, 5], 'hao', '五原吕氏', 'wuyuan', '吕布之女，父缚之马上突围求援', 'j', 2, { f: 'lvbu', traits: ['勇猛'] }),
  L('yanshi_lv', '严氏', 164, 215, [3, 3, 8, 8], 'ji', '五原严氏', 'wuyuan', '吕布之妻，临危劝勿轻出', 'j', 2, { wed: [180, 'lvbu', 'wife'] }),
  // —— 蜀汉 ——
  L('ganfuren', '甘夫人', 176, 209, [4, 2, 11, 13], 'yi', '沛国甘氏', 'peiguo', '随先主于荆州，屡摄内事，刘禅之母', 'z', 3, { wed: [195, 'liubei', 'con'], traits: ['仁德'] }),
  L('mifuren', '糜夫人', 175, 208, [4, 2, 10, 12], 'yi', '东海糜氏', 'donghai', '糜竺之妹，先主军资困匮时来归', 'f', 4, { wed: [196, 'liubei', 'wife'], b: 'mizhu' }),
  L('wuhou_shu', '吴氏', 184, 245, [4, 2, 12, 14], 'jing', '陈留吴氏', 'chenliu', '吴懿之妹，相者言其当大贵', 'z', 1, { b: 'wuyi' }),
  L('huangfuren', '黄氏', 182, 234, [6, 2, 18, 15], 'jing', '沔南黄氏', 'xiangyang', '黄承彦之女，黄头黑色，而才堪配孔明', 'j', 4, { wed: [205, 'zhugeliang', 'wife'], traits: ['奇谋'] }),
  L('zhanghou', '张氏', 206, 237, [5, 7, 9, 11], 'hao', '涿郡张氏', 'zhuojun', '张飞长女，后为刘禅皇后', 'z', 2, { f: 'zhangfei', m: 'xiahoushi' }),
  L('guanshi', '关氏', 199, 250, [11, 13, 9, 8], 'gang', '河东关氏', 'hedong', '关羽之女，孙权曾遣使为子求婚', 'j', 3, { f: 'guanyu', traits: ['忠义'] }),
  // —— 孙吴 ——
  L('wufuren', '吴夫人', 155, 207, [8, 3, 16, 17], 'gang', '吴郡吴氏', 'wujun', '孙策、孙权之母，助治军国，甚有补益', 'z', 3, { wed: [174, 'sunjian', 'wife'], b: 'wujing', traits: ['治世'] }),
  L('daqiao', '大乔', 178, 235, [3, 2, 12, 13], 'jing', '庐江桥氏', 'lujiang', '桥公长女，国色', 'j', 3, { wed: [199, 'sunce', 'con'] }),
  L('xiaoqiao', '小乔', 180, 240, [3, 2, 14, 12], 'hao', '庐江桥氏', 'lujiang', '桥公次女，国色', 'j', 3, { wed: [199, 'zhouyu', 'wife'] }),
  L('sunfuren', '孙夫人', 188, 240, [11, 14, 11, 8], 'gang', '吴郡孙氏', 'wujun', '孙策、孙权之妹，才捷刚猛，侍婢百余人皆执刀', 'f', 3, { f: 'sunjian', m: 'wufuren', traits: ['勇猛'] }),
  L('bufuren', '步氏', 182, 238, [3, 2, 12, 15], 'yi', '临淮步氏', 'xiapi', '步骘同族，性不妒忌，多所推进', 'z', 2, { wed: [204, 'sunquan', 'wife'], traits: ['仁德'] }),
  L('xushi', '徐氏', 183, 235, [7, 8, 16, 10], 'yi', '吴郡徐氏', 'wujun', '孙翊之妻，设计诛杀叛将，为夫报仇', 'j', 3, { wed: [203, 'sunyi', 'wife'], traits: ['奇谋'] }),
  L('sunluban', '孙鲁班', 209, 260, [6, 3, 15, 9], 'ji', '吴郡孙氏', 'wujun', '孙权长女，全公主，屡预朝政', 'f', 2, { f: 'sunquan', m: 'bufuren', wed: [229, 'quancong', 'wife'], traits: ['野心'] }),
  L('sunluyu', '孙鲁育', 212, 255, [4, 2, 11, 12], 'yi', '吴郡孙氏', 'wujun', '孙权少女，朱公主，不肯附和其姊', 'f', 1, { f: 'sunquan', m: 'bufuren' }),
  L('yuanshi_sun', '袁氏', 184, 240, [3, 2, 11, 13], 'jing', '汝南袁氏', 'runan', '袁术之女，有节行', 'j', 1, { f: 'yuanshu' }),
  // —— 汉室与其他 ——
  L('hehou', '何皇后', 153, 189, [4, 2, 9, 8], 'ji', '南阳何氏', 'nanyang', '家本屠者，何进之妹，性强忌', 'h', 3, { wed: [175, 'lingdi', 'wife'], b: 'hejin' }),
  L('caiyan', '蔡琰', 176, 249, [3, 2, 17, 12], 'jing', '陈留蔡氏', 'chenliu', '蔡邕之女，博学有才辩，妙于音律', 'h', 5, { f: 'caiyong' }),
  L('wangyi', '王异', 178, 235, [13, 11, 16, 11], 'gang', '天水王氏', 'hanyang', '赵昂之妻，躬著布韝佐昂守备，出奇计者九', 'j', 2, { wedTo: '赵昂', traits: ['善守', '忠义'] }),
];
/** 早就在名册上的几位女子 */
export const WOMEN_KNOWN = ['diaochan', 'zhurong', 'beimihu', 'yiyu', 'yushi', 'denag', 'marcia', 'domna', 'maesa', 'zenobia'];
/** 祝融是孟获之妻 */
/** 不在上面名册里的女子，史书说她嫁了谁：[女, 夫君, 名分, 哪年成的亲]。没写年份的，开局就是一家；改嫁的写两行 */
export const OLD_WED: [string, string, 'wife' | 'con', number?][] = [
  ['zhurong', 'menghuo', 'wife'], ['domna', 'severus', 'wife', 187], ['marcia', 'commodus', 'con', 183], ['zenobia', 'odaenathus', 'wife', 258], ['denag', 'ardashir', 'wife', 205],
  ['yushi', 'nanwu', 'wife', 180], ['yushi', 'yanyou', 'wife', 197],
];
/** 史实里的母子（名册上原来只记父亲） */
export const MOTHERS: Record<string, string> = {
  caopi: 'bianshi', caozhang: 'bianshi', caozhi: 'bianshi', yuanshang: 'liufuren', liushan: 'ganfuren', sunce: 'wufuren', sunquan: 'wufuren', sunyi: 'wufuren',
  caracalla: 'domna', geta: 'domna', shaodi: 'hehou', simashi: 'zhangchunhua', simazhao: 'zhangchunhua', simayan: 'wangyuanji', caorui: 'zhenshi', zhugezhan: 'huangfuren',
};

/** 各州名门：姓、郡、门第（3 四世三公，2 州里冠族，1 郡中大姓）、家风 */
export interface House { s: string; jun: string; at: string; rank: 1 | 2 | 3; note: string }
const H = (s: string, jun: string, at: string, rank: 1 | 2 | 3, note: string): House => ({ s, jun, at, rank, note });
export const HOUSES: House[] = [
  H('荀', 'yingchuan', '颍川', 3, '荀淑之后，八龙之家'), H('陈', 'yingchuan', '颍川', 3, '陈寔之家，德行为世所宗'), H('钟', 'yingchuan', '颍川', 2, '世善刑律'), H('韩', 'yingchuan', '颍川', 2, '韩韶之后'),
  H('袁', 'runan', '汝南', 3, '四世三公，门生故吏遍天下'), H('应', 'runan', '汝南', 2, '世传儒学，多识故事'), H('许', 'runan', '汝南', 2, '以“月旦评”品评人物'),
  H('杨', 'hongnong', '弘农', 3, '自杨震以来四世太尉'), H('韦', 'jingzhao', '京兆', 2, '经学传家'), H('杜', 'jingzhao', '京兆', 2, '城南著姓'), H('耿', 'fufeng', '扶风', 2, '将门之后'), H('窦', 'fufeng', '扶风', 2, '后族之裔'),
  H('卫', 'hedong', '河东', 2, '世以书法名'), H('裴', 'hedong', '河东', 2, '闻喜旧族'), H('司马', 'henei', '河内', 2, '家教严整'),
  H('王', 'taiyuan', '太原', 2, '王泽、王柔之家'), H('郭', 'taiyuan', '太原', 2, '郭泰之族'), H('崔', 'qinghe', '清河', 3, '崔琰之族，冀州冠冕'), H('甄', 'zhongshan', '中山', 2, '世吏二千石，家多积谷'), H('卢', 'zhuojun', '涿郡', 2, '卢植之家'),
  H('张', 'julu', '钜鹿', 1, '郡中大姓'), H('高', 'bohai', '渤海', 1, '渤海高氏'), H('田', 'youbeiping', '右北平', 1, '田畴之族'), H('公孙', 'liaoxi', '辽西', 1, '边郡著姓'),
  H('王', 'langya', '琅邪', 2, '王祥之家，以孝闻'), H('诸葛', 'langya', '琅邪', 1, '诸葛丰之后'), H('羊', 'taishan', '泰山', 2, '九世二千石'), H('糜', 'donghai', '东海', 1, '僮客万人，资产巨亿'), H('陈', 'xiapi', '下邳', 2, '陈珪、陈登之家'),
  H('孔', 'luguo', '鲁国', 3, '圣人之后'), H('华', 'pingyuan', '平原', 1, '华歆之族'), H('孙', 'beihai', '北海', 1, '孙嵩之家，好义'), H('蔡', 'chenliu', '陈留', 2, '三世不分财'), H('边', 'chenliu', '陈留', 1, '边让之族，能辞赋'), H('满', 'shanyang', '山阳', 1, '山阳满氏'),
  H('蔡', 'xiangyang', '襄阳', 2, '荆州豪右之首'), H('蒯', 'xiangyang', '襄阳', 2, '蒯通之后'), H('庞', 'xiangyang', '襄阳', 1, '庞德公之家'), H('习', 'xiangyang', '襄阳', 1, '宗族富盛，世为乡豪'), H('邓', 'nanyang', '南阳', 2, '邓禹之后'), H('阴', 'nanyang', '南阳', 2, '光烈皇后之族'), H('黄', 'jiangxia', '江夏', 2, '黄香之后'), H('桓', 'changsha', '长沙', 1, '桓阶之家'),
  H('顾', 'wujun', '吴郡', 2, '顾雍之家'), H('陆', 'wujun', '吴郡', 2, '世江东大族'), H('朱', 'wujun', '吴郡', 2, '吴中武宗'), H('张', 'wujun', '吴郡', 2, '张温之家'), H('虞', 'kuaiji', '会稽', 2, '五世治易'), H('贺', 'kuaiji', '会稽', 1, '世传礼学'), H('周', 'lujiang', '庐江', 2, '从祖父太尉周景'), H('胡', 'jiujiang', '九江', 1, '寿春著姓'), H('徐', 'yuzhang', '豫章', 1, '徐稚之后'),
  H('张', 'shujun', '蜀郡', 1, '张肃、张松之家'), H('赵', 'shujun', '蜀郡', 2, '赵戒之后，两世三公'), H('彭', 'guanghan', '广汉', 1, '广汉彭氏'), H('费', 'qianwei', '犍为', 1, '费诗之族'), H('黄', 'baxi', '巴西', 1, '黄权之家'), H('阎', 'baxi', '巴西', 1, '巴西阎氏'), H('雍', 'yizhou', '益州郡', 1, '什方侯之后，南中大姓'),
  H('皇甫', 'anding', '安定', 2, '将门世家'), H('梁', 'anding', '安定', 2, '后族之裔'), H('傅', 'beidi', '北地', 2, '傅介子之后'), H('李', 'longxi', '陇西', 2, '李广之后'), H('姜', 'hanyang', '天水', 1, '天水四姓'), H('阎', 'hanyang', '天水', 1, '天水四姓'), H('张', 'zhangye', '河西', 1, '凉州旧姓'),
  H('士', 'cangwu', '苍梧', 1, '其先鲁国人，避地交州'), H('区', 'cangwu', '苍梧', 1, '岭南旧姓'),
];
/** 闺名用字（两字名取一字，三字名取两字） */
export const F_NAMES = ['婉', '琰', '瑾', '兰', '静', '贞', '徽', '昭', '宪', '节', '华', '琬', '蕙', '淑', '嘉', '宁', '芷', '蘅', '媛', '韶', '仪', '清', '云', '采', '秀', '月', '英', '宣', '令', '惠', '素', '绮', '苓', '鸾', '瑶', '敬'];
/** 外族公主：史书没留下名字的只称长幼，不另编本名；匈奴的公主叫居次 */
export const FAR_RANK = ['长女', '次女', '少女'];
