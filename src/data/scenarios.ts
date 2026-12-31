// 剧本：开局年份、各家地盘、人物归属、开局军团与外交。
// 地盘以郡为单位按当年史实排定（县城默认随郡，可单独改），史书没写明归属的郡交给“无主”（汉官自守或豪强据守）。
import { type Site, SITES } from './sites';
import { withTribes } from './tribes';
import { ALLIES, ARMIES, type FactionDef, FACTIONS, OPINION, SUBJECTS, WARS } from './world';

export interface FacSpec extends FactionDef {
  court?: boolean; // 汉室朝廷：只讨伐叛逆，不吞并附庸
  rebel?: boolean; // 叛军：不议和
  rank?: number; // 开局的位号，不写是 0
  claims?: string[]; // 开局就宣称的郡
}
export type ArmyRow = [fac: string, gen: string, loc: string, inf: number, cav: number, arc: number];
export interface Scenario {
  id: '184' | '190' | '200';
  year: number;
  name: string;
  title: string;
  desc: string;
  facs: FacSpec[];
  /** 郡或单个地点的归属，未列出的用 base */
  own: Record<string, string>;
  base: (s: Site) => string;
  wars: [string, string, string?][]; // 先动手的一方、对方；写了名目的，目标是对方的治所
  allies: [string, string][];
  subjects: [string, string][];
  opinion: [string, string, number][];
  truce?: [string, string, number][];
  rivals?: [string, string][]; // 开局的宿敌：认定的一方、对方。玩家那一家由玩家自定
  armies: ArmyRow[];
  /** 人物归属：势力 id，'free:地点' 在野，'dead' 已故 */
  place: Record<string, string>;
  emperor: string;
  /** 天子所在（默认许县所在的颍川） */
  emperorAt?: string;
  /** 选将界面的顺序（推荐在前） */
  playable: string[];
  /** 新手教程扮演的势力 */
  tech?: Record<string, string[]>;
  /** 开局时已完成的任务（只生效永久增益） */
  done?: Record<string, string[]>;
}

const F = (id: string, name: string, ruler: string, color: string, capital: string, r: [number, number, number, number, number, number, number], note: string, extra: Partial<FacSpec> = {}): FacSpec => ({
  id, name, ruler, color, capital, grain: r[0], coin: r[1], manpower: r[2], iron: r[3], horse: r[4], prestige: r[5], legit: r[6], note, ...extra,
});

const tribeOrNone = (s: Site) => (s.kind === 'tribe' ? 'none' : 'han');

// ———————————————————— 184 黄巾之乱 ————————————————————
const S184: Scenario = {
  id: '184', year: 184, name: '黄巾之乱', title: '中平元年（184）',
  desc: '张角以太平道聚众数十万，三十六方同日而起，八州皆应。朝廷以何进为大将军，皇甫嵩、朱儁、卢植分兵征讨。涿郡刘备、骑都尉曹操、下邳丞孙坚各引兵从征。',
  facs: [
    F('han', '汉室', 'lingdi', '#8F2F3A', 'henan', [3000, 1500, 60, 40, 30, 60, 80], '天下名义之所归，然宦官专权、卖官鬻爵', { court: true }),
    F('huangjin', '黄巾', 'zhangjiao', '#C9A227', 'julu', [900, 120, 40, 4, 2, 30, 10], '苍天已死，黄天当立', { rebel: true }),
    F('liubei', '刘备', 'liubei', '#8E3B5E', 'zhuojun', [80, 60, 3, 2, 3, 10, 40], '涿郡义勇，与关张结义从征'),
    F('cao', '曹操', 'caocao', '#3E5F7A', 'yingchuan', [100, 80, 3, 2, 4, 15, 50], '骑都尉，奉诏讨颍川黄巾'),
    F('sunce', '孙坚', 'sunjian', '#C08A2E', 'xiapi', [80, 50, 3, 2, 1, 10, 40], '佐军司马，率淮泗精兵从朱儁'),
    F('dong', '董卓', 'dongzhuo', '#5A3E36', 'hedong', [300, 120, 10, 5, 12, 25, 45], '河东太守，凉州宿将，拥西凉兵'),
    F('gongsunzan', '公孙瓒', 'gongsunzan', '#8E9A8C', 'changli', [150, 60, 5, 3, 10, 15, 45], '辽东属国长史，善骑射'),
    F('zhangyan', '张燕', 'zhangyan', '#4A4A42', 'heishan', [80, 20, 5, 2, 2, 10, 15], '博陵、常山之众应黄巾，聚于黑山', { minor: true, rebel: true }),
    F('xiongnu', '南匈奴', 'qiangqu', '#8D6E5A', 'meiji', [60, 10, 4, 1, 10, 8, 25], '羌渠单于，称臣于汉', { minor: true }),
    F('wuhuan', '乌桓', 'qiuliju', '#8A7A66', 'wuhuan_lx', [40, 10, 4, 1, 12, 8, 15], '丘力居等四部大人', { minor: true }),
    F('xianbei', '鲜卑', 'helian', '#6A5A4A', 'danhan', [60, 10, 6, 1, 14, 10, 10], '檀石槐死后诸部渐散', { minor: true }),
  ],
  own: {
    julu: 'huangjin', anping: 'huangjin', qinghe: 'huangjin', yingchuan: 'huangjin', yangzhai: 'huangjin', changshe: 'han',
    runan: 'huangjin', xihua: 'huangjin', yangan: 'han', ruyin: 'han', nanyang: 'huangjin', bowang: 'han', xinye: 'han', luyang: 'han',
    cangting: 'huangjin', guangyang: 'huangjin', heishan: 'zhangyan',
    hedong: 'dong', changli: 'gongsunzan', meiji: 'xiongnu', hetao: 'xiongnu',
    wuhuan_sg: 'wuhuan', wuhuan_yb: 'wuhuan', wuhuan_lx: 'wuhuan', wuhuan_ld: 'wuhuan',
    xianbei_e: 'xianbei', xianbei_c: 'xianbei', xianbei_w: 'xianbei', xianbei_h: 'xianbei', danhan: 'xianbei', mobei: 'xianbei',
    yiwu: 'han',
  },
  base: tribeOrNone,
  wars: [['han', 'huangjin'], ['han', 'zhangyan']],
  allies: [['huangjin', 'zhangyan']],
  subjects: [['liubei', 'han'], ['cao', 'han'], ['sunce', 'han'], ['dong', 'han'], ['gongsunzan', 'han'], ['xiongnu', 'han'], ['wuhuan', 'han']],
  opinion: [['han', 'xianbei', -40], ['gongsunzan', 'wuhuan', -20], ['han', 'liubei', 40], ['han', 'cao', 40], ['han', 'sunce', 40], ['han', 'dong', 20]],
  armies: [
    ['han', 'huangfusong', 'changshe', 7, 3, 2], ['han', 'zhujun', 'changshe', 5, 1, 2], ['han', 'luzhi', 'weijun', 8, 2, 2],
    ['han', 'hejin', 'henan', 6, 2, 1], ['han', 'zoujing', 'zhuojun', 2, 1, 0], ['han', 'dingyuan', 'taiyuan', 2, 2, 0],
    ['huangjin', 'zhangjiao', 'guangzong', 7, 0, 1], ['huangjin', 'zhangliang', 'guangzong', 6, 0, 1], ['huangjin', 'zhangbao', 'xiaquyang', 5, 0, 1],
    ['huangjin', 'bocai', 'yingchuan', 8, 0, 1], ['huangjin', 'zhangmancheng', 'nanyang', 7, 0, 1], ['huangjin', 'pengtuo', 'xihua', 4, 0, 0],
    ['huangjin', 'buji', 'cangting', 4, 0, 0], ['huangjin', 'chengyuanzhi', 'guangyang', 2, 0, 0], ['huangjin', 'guanhai', 'anping', 3, 0, 0],
    ['huangjin', 'heyi', 'runan', 3, 0, 0],
    ['zhangyan', 'zhangyan', 'heishan', 3, 0, 0],
    ['liubei', 'guanyu', 'zhuojun', 4, 1, 0],
    ['cao', 'caocao', 'henan', 1, 3, 0],
    ['sunce', 'sunjian', 'xiapi', 3, 0, 1],
    ['dong', 'dongzhuo', 'hedong', 4, 3, 0], ['dong', 'lijue', 'puban', 1, 2, 0],
    ['gongsunzan', 'gongsunzan', 'changli', 2, 3, 0],
    ['xiongnu', 'qiangqu', 'meiji', 1, 3, 0],
    ['wuhuan', 'qiuliju', 'wuhuan_lx', 0, 3, 0],
    ['xianbei', 'helian', 'danhan', 0, 3, 0], ['xianbei', 'budugen', 'xianbei_w', 0, 2, 0],
  ],
  place: {
    liubei: 'liubei', guanyu: 'liubei', zhangfei: 'liubei', jianyong: 'liubei',
    caocao: 'cao',
    sunjian: 'sunce', chengpu: 'sunce', huanggai: 'sunce', handang: 'sunce', zumao: 'sunce', zhuzhi: 'sunce', sunben: 'sunce',
    gongsunzan: 'gongsunzan', gongsunyue: 'gongsunzan', gongsunfan: 'gongsunzan', tiankai: 'gongsunzan', yangangz: 'gongsunzan', shanjing: 'gongsunzan',
    liubiao: 'han', yuanshao: 'han',
  },
  emperor: 'han', emperorAt: 'henan',
  playable: ['liubei', 'cao', 'sunce', 'dong', 'gongsunzan', 'huangjin'],
  tech: { han: ['chaju'], dong: ['lianbing'], huangjin: [], cao: [], liubei: [], sunce: ['lianbing'] },
};

// ———————————————————— 190 群雄讨董 ————————————————————
const S190: Scenario = {
  id: '190', year: 190, name: '群雄讨董', title: '初平元年（190）',
  desc: '董卓入洛阳，废少帝、立献帝，专擅朝政。关东州郡同时起兵，推袁绍为盟主，屯于酸枣、河内、鲁阳。董卓挟天子西迁长安，焚毁洛阳宫室。',
  facs: [
    F('dong', '董卓', 'dongzhuo', '#5A3E36', 'henan', [1500, 600, 30, 20, 25, 45, 50], '挟天子，据司隶，拥西凉精骑'),
    F('yuan', '袁绍', 'yuanshao', '#A8322A', 'bohai', [400, 200, 10, 5, 4, 45, 55], '关东盟主，渤海太守'),
    F('cao', '曹操', 'caocao', '#3E5F7A', 'yanjin', [100, 80, 4, 2, 3, 20, 50], '行奋武将军，散家财于陈留起兵'),
    F('sunce', '孙坚', 'sunjian', '#C08A2E', 'changsha', [250, 100, 8, 4, 2, 25, 45], '长沙太守，北上讨董'),
    F('liubei', '刘备', 'liubei', '#8E3B5E', 'gaotang', [60, 40, 2, 1, 2, 12, 40], '高唐令，与关张恩若兄弟'),
    F('yuanshu', '袁术', 'yuanshu', '#B5654A', 'nanyang', [500, 250, 12, 6, 3, 35, 50], '后将军，据南阳户口百万'),
    F('gongsunzan', '公孙瓒', 'gongsunzan', '#8E9A8C', 'youbeiping', [300, 100, 8, 5, 14, 25, 45], '白马义从，威震塞外'),
    F('liubiao', '刘表', 'liubiao', '#5E7F4E', 'xiangyang', [400, 200, 10, 5, 2, 30, 55], '单骑入荆州，诛宗贼五十五人'),
    F('liuzhang', '刘焉', 'liuyan', '#7E5B8F', 'shujun', [500, 200, 12, 8, 2, 25, 50], '益州牧，阴图异计'),
    F('taoqian', '陶谦', 'taoqian', '#5A8A6A', 'pengcheng', [400, 200, 10, 5, 3, 25, 50], '徐州刺史，百姓殷盛'),
    F('hanfu', '韩馥', 'hanfu', '#6B8F71', 'weijun', [900, 300, 18, 8, 6, 30, 50], '冀州牧，带甲百万，谷支十年', { minor: false }),
    F('liuyu', '刘虞', 'liuyu', '#6E7DA8', 'guangyang', [400, 150, 8, 4, 8, 35, 60], '幽州牧，宽政爱民，胡汉归心'),
    F('mateng', '马腾', 'mateng', '#9A6B47', 'hanyang', [150, 50, 7, 3, 14, 20, 35], '凉州军阀，羌胡畏服'),
    F('hansui', '韩遂', 'hansui', '#7A7448', 'jincheng', [120, 40, 7, 3, 14, 15, 25], '凉州叛帅，据金城'),
    F('gongsundu', '公孙度', 'gongsundu', '#5D6E9A', 'liaodong', [150, 60, 5, 4, 6, 15, 30], '辽东太守，自立为辽东侯'),
    F('kongzhou', '孔伷', 'kongzhou', '#6A7F9A', 'yingchuan', [250, 120, 6, 3, 1, 20, 50], '豫州刺史', { minor: true }),
    F('liudai', '刘岱', 'liudai', '#7A5A7A', 'jiyin', [200, 100, 5, 3, 1, 20, 50], '兖州刺史', { minor: true }),
    F('zhangmiao', '张邈', 'zhangmiao', '#5F7F8F', 'chenliu', [200, 100, 5, 2, 1, 20, 50], '陈留太守，其弟张超守广陵', { minor: true }),
    F('wangkuang', '王匡', 'wangkuang', '#7C6A8E', 'henei', [150, 60, 4, 2, 1, 15, 50], '河内太守，屯河阳津', { minor: true }),
    F('qiaomao', '桥瑁', 'qiaomao', '#8A8F5A', 'dongjun', [150, 60, 4, 2, 1, 15, 50], '东郡太守，矫三公书传檄州郡', { minor: true }),
    F('yuanyi', '袁遗', 'yuanyi', '#9A5F4E', 'shanyang', [150, 60, 4, 2, 1, 15, 50], '山阳太守', { minor: true }),
    F('baoxin', '鲍信', 'baoxin', '#4F6F5A', 'jibei', [120, 50, 4, 2, 1, 15, 50], '济北相', { minor: true }),
    F('chenwang', '陈王', 'liuchong', '#A07050', 'chenguo', [200, 100, 4, 3, 1, 15, 55], '陈王刘宠，强弩数千', { minor: true }),
    F('kongrong', '孔融', 'kongrong', '#8C7AA0', 'beihai', [150, 60, 3, 1, 1, 25, 55], '北海相，立学校、表儒术', { minor: true }),
    F('huangjin', '青州黄巾', 'guanhai', '#C9A227', 'lean', [300, 30, 12, 2, 1, 10, 10], '青、徐黄巾余众复起', { minor: true, rebel: true }),
    F('zhangyan', '张燕', 'zhangyan', '#4A4A42', 'heishan', [100, 30, 6, 2, 2, 12, 20], '黑山贼帅，众号百万', { minor: true }),
    F('baibo', '白波', 'guotai', '#7F7F6A', 'pingyang', [100, 20, 5, 1, 2, 8, 10], '黄巾余党起于西河白波谷', { minor: true, rebel: true }),
    F('songjian', '宋建', 'songjian', '#9A8A6A', 'fuhan', [60, 15, 2, 1, 3, 5, 10], '河首平汉王，割据枹罕', { minor: true }),
    F('shixie', '士燮', 'shixie', '#8C9A5B', 'jiaozhi', [120, 70, 3, 2, 0, 15, 45], '交趾太守，士氏世居交州', { minor: true }),
    F('xiongnu', '南匈奴', 'yufuluo', '#8D6E5A', 'meiji', [60, 10, 4, 1, 10, 8, 15], '於夫罗单于，国人不纳，留居汉地', { minor: true }),
    F('wuhuan', '乌桓', 'qiuliju', '#8A7A66', 'wuhuan_lx', [60, 10, 4, 1, 12, 8, 10], '丘力居诸部', { minor: true }),
    F('xianbei', '鲜卑', 'kuitou', '#6A5A4A', 'danhan', [60, 10, 6, 1, 14, 10, 10], '魁头、步度根诸部', { minor: true }),
  ],
  own: {
    // 司隶、凉州东部：董卓
    henan: 'dong', hongnong: 'dong', jingzhao: 'dong', pingyi: 'dong', fufeng: 'dong', hedong: 'dong', anding: 'dong', beidi: 'dong', pingyang: 'baibo',
    henei: 'wangkuang',
    // 冀州：韩馥，渤海：袁绍，黑山：张燕
    bohai: 'yuan', weijun: 'hanfu', zhaoguo: 'hanfu', julu: 'hanfu', changshan: 'hanfu', zhongshan: 'hanfu', hejian: 'hanfu', qinghe: 'hanfu', anping: 'hanfu', heishan: 'zhangyan',
    // 兖州
    chenliu: 'zhangmiao', yanjin: 'cao', dongjun: 'qiaomao', shanyang: 'yuanyi', jibei: 'baoxin', jiyin: 'liudai', taishan: 'liudai',
    // 豫州
    yingchuan: 'kongzhou', runan: 'kongzhou', liangguo: 'kongzhou', peiguo: 'kongzhou', luguo: 'kongzhou', chenguo: 'chenwang', yangan: 'huangjin',
    // 徐州、广陵
    pengcheng: 'taoqian', xiapi: 'taoqian', donghai: 'taoqian', langya: 'taoqian', guangling: 'zhangmiao',
    // 青州
    beihai: 'kongrong', lean: 'huangjin', jinan: 'huangjin', qiguo: 'none', donglai: 'none', pingyuan: 'none', gaotang: 'liubei',
    // 幽州
    guangyang: 'liuyu', zhuojun: 'liuyu', daijun: 'liuyu', shanggu: 'liuyu', yuyang: 'liuyu', youbeiping: 'gongsunzan', liaoxi: 'gongsunzan', changli: 'gongsunzan',
    liaodong: 'gongsundu', xuantu: 'gongsundu', lelang: 'gongsundu',
    // 并州
    shangdang: 'none', taiyuan: 'none', yanmen: 'none', xihe: 'xiongnu', yunzhong: 'none', wuyuan: 'none', shuofang: 'none', shangjun: 'none',
    // 凉州西部
    jincheng: 'hansui', longxi: 'hansui', xiping: 'hansui', fuhan: 'songjian', hanyang: 'mateng', wudu: 'none', wuwei: 'none', zhangye: 'none', jiuquan: 'none', dunhuang: 'none',
    // 荆州
    nanyang: 'yuanshu', xiangyang: 'liubiao', nanjun: 'liubiao', jiangxia: 'liubiao', wuling: 'liubiao', lingling: 'liubiao', guiyang: 'liubiao', changsha: 'sunce',
    // 益州
    hanzhong: 'liuzhang', baxi: 'liuzhang', bajun: 'liuzhang', badong: 'liuzhang', shujun: 'liuzhang', guanghan: 'liuzhang', qianwei: 'liuzhang',
    yuexi: 'liuzhang', zangke: 'liuzhang', yizhou: 'liuzhang', yongchang: 'liuzhang', yinping: 'liuzhang',
    // 扬州：刺史与诸郡守各自守境，尚无诸侯
    jiujiang: 'none', lujiang: 'none', danyang: 'none', wujun: 'none', kuaiji: 'none', yuzhang: 'none', luling: 'none', dongye: 'none',
    // 交州：士燮只有交趾
    jiaozhi: 'shixie', jiuzhen: 'none', rinan: 'none', nanhai: 'none', cangwu: 'none', yulin: 'none', hepu: 'none',
    // 塞外
    meiji: 'xiongnu', hetao: 'xiongnu', wuhuan_sg: 'wuhuan', wuhuan_yb: 'wuhuan', wuhuan_lx: 'wuhuan', wuhuan_ld: 'wuhuan',
    xianbei_e: 'xianbei', xianbei_c: 'xianbei', xianbei_w: 'xianbei', xianbei_h: 'xianbei', danhan: 'xianbei', mobei: 'xianbei',
  },
  base: () => 'none',
  wars: [
    ['yuan', 'dong', '讨伐逆贼'], ['hanfu', 'dong', '讨伐逆贼'], ['cao', 'dong', '讨伐逆贼'], ['sunce', 'dong', '讨伐逆贼'], ['yuanshu', 'dong', '讨伐逆贼'], ['kongzhou', 'dong', '讨伐逆贼'], ['liudai', 'dong', '讨伐逆贼'],
    ['zhangmiao', 'dong', '讨伐逆贼'], ['wangkuang', 'dong', '讨伐逆贼'], ['qiaomao', 'dong', '讨伐逆贼'], ['yuanyi', 'dong', '讨伐逆贼'], ['baoxin', 'dong', '讨伐逆贼'],
    ['dong', 'baibo'], ['gongsunzan', 'wuhuan'], ['hanfu', 'zhangyan'], ['kongrong', 'huangjin'], ['taoqian', 'huangjin'],
  ],
  allies: [['yuanshu', 'sunce'], ['yuan', 'xiongnu'], ['liubei', 'gongsunzan']],
  subjects: [],
  opinion: [
    ['gongsunzan', 'liuyu', -40], ['yuan', 'yuanshu', -10], ['sunce', 'liubiao', -30], ['yuanshu', 'liubiao', -20], ['liubei', 'gongsunzan', 40],
    ['cao', 'yuan', 40], ['cao', 'zhangmiao', 50], ['cao', 'baoxin', 60], ['liudai', 'qiaomao', -30], ['yuan', 'hanfu', 10], ['mateng', 'hansui', 30],
  ],
  truce: [],
  rivals: [['yuan', 'dong'], ['cao', 'dong'], ['sunce', 'dong'], ['dong', 'yuan'], ['yuan', 'yuanshu'], ['yuanshu', 'yuan'], ['gongsunzan', 'liuyu'], ['liuyu', 'gongsunzan'], ['yuanshu', 'liubiao'], ['liubiao', 'yuanshu'], ['taoqian', 'huangjin']],
  armies: [
    ['dong', 'dongzhuo', 'henan', 10, 4, 2], ['dong', 'lvbu', 'hulao', 4, 3, 0], ['dong', 'xurong', 'henan', 4, 1, 1], ['dong', 'huaxiong', 'henan', 3, 1, 0],
    ['dong', 'lijue', 'jingzhao', 3, 2, 0], ['dong', 'guosi', 'pingyi', 2, 2, 0], ['dong', 'niufu', 'hedong', 3, 2, 0], ['dong', 'huangfusong', 'fufeng', 4, 1, 1],
    ['yuan', 'yuanshao', 'bohai', 5, 2, 1], ['yuan', 'yanliang', 'bohai', 3, 1, 0],
    ['hanfu', 'hanfu', 'weijun', 6, 1, 2], ['hanfu', 'quyi', 'julu', 3, 0, 2], ['hanfu', 'zhanghe', 'hejian', 3, 1, 0],
    ['wangkuang', 'wangkuang', 'henei', 4, 0, 1],
    ['zhangmiao', 'zhangmiao', 'chenliu', 3, 0, 1], ['zhangmiao', 'zhangchao', 'guangling', 3, 0, 1],
    ['cao', 'caocao', 'yanjin', 2, 1, 0], ['cao', 'xiahoudun', 'yanjin', 1, 1, 0],
    ['qiaomao', 'qiaomao', 'dongjun', 3, 0, 1], ['yuanyi', 'yuanyi', 'shanyang', 3, 0, 1], ['baoxin', 'baoxin', 'jibei', 3, 0, 0],
    ['liudai', 'liudai', 'jiyin', 3, 0, 1], ['kongzhou', 'kongzhou', 'yingchuan', 3, 0, 1], ['chenwang', 'liuchong', 'chenguo', 2, 0, 2],
    ['yuanshu', 'yuanshu', 'luyang', 5, 1, 1], ['yuanshu', 'jiling', 'nanyang', 3, 0, 1],
    ['sunce', 'sunjian', 'changsha', 5, 0, 1], ['sunce', 'chengpu', 'yiyang', 2, 0, 0],
    ['liubiao', 'caimao', 'xiangyang', 3, 0, 1], ['liubiao', 'huangzu', 'jiangxia', 3, 0, 2],
    ['liuzhang', 'liuyan', 'shujun', 4, 0, 1], ['liuzhang', 'zhanglu', 'hanzhong', 2, 0, 1], ['liuzhang', 'zhangren', 'guanghan', 3, 0, 1],
    ['taoqian', 'taoqian', 'pengcheng', 4, 1, 1], ['taoqian', 'zangba', 'langya', 3, 1, 0],
    ['liuyu', 'liuyu', 'guangyang', 3, 2, 0], ['liuyu', 'xianyufu', 'yuyang', 2, 1, 0],
    ['gongsunzan', 'gongsunzan', 'youbeiping', 3, 4, 0], ['gongsunzan', 'yangangz', 'liaoxi', 2, 1, 0],
    ['gongsundu', 'gongsundu', 'liaodong', 3, 1, 1],
    ['huangjin', 'guanhai', 'lean', 5, 0, 0], ['huangjin', 'heyi', 'yangan', 3, 0, 0],
    ['zhangyan', 'zhangyan', 'heishan', 5, 0, 1],
    ['baibo', 'guotai', 'pingyang', 4, 1, 0],
    ['hansui', 'hansui', 'jincheng', 2, 4, 0], ['mateng', 'mateng', 'hanyang', 2, 3, 0], ['songjian', 'songjian', 'fuhan', 2, 1, 0],
    ['shixie', 'shiyi', 'jiaozhi', 2, 0, 1],
    ['xiongnu', 'yufuluo', 'meiji', 1, 3, 0], ['wuhuan', 'qiuliju', 'wuhuan_lx', 0, 3, 0], ['xianbei', 'kuitou', 'danhan', 0, 3, 0],
    ['kongrong', 'kongrong', 'beihai', 2, 0, 1], ['liubei', 'liubei', 'gaotang', 1, 1, 0],
  ],
  place: {
    dongzhuo: 'dong', lijue: 'dong', guosi: 'dong', zhangjiz: 'dong', fanchou: 'dong', niufu: 'dong', dongmin: 'dong', huzhen: 'dong', xurong: 'dong',
    huaxiong: 'dong', liru: 'dong', lisu: 'dong', duanwei: 'dong', lvbu: 'dong', zhangliao: 'dong', gaoshun: 'dong', weixu: 'dong', songxian: 'dong',
    houcheng: 'dong', jiaxu: 'dong', zhangxiu: 'dong', wangyun: 'dong', yangbiao: 'dong', caiyong: 'dong', huangfusong: 'dong', zhongyao: 'dong',
    gaixun: 'dong', zhangwen: 'dong', xunyou: 'dong', zhujun: 'free:henan', luzhi: 'free:shanggu', shaodi: 'dead',
    yuanshao: 'yuan', fengji: 'yuan', xuyou: 'yuan', chunyuqiong: 'yuan', tianfeng: 'yuan', yanliang: 'yuan', wenchou: 'yuan', guotu: 'yuan',
    xunchen: 'yuan', chenlin: 'yuan', gaogan: 'yuan', yuantan: 'yuan', jiangqi: 'yuan', zhuling: 'yuan', xunyu: 'yuan', zhangyang: 'yuan',
    hanfu: 'hanfu', jushou: 'hanfu', shenpei: 'hanfu', zhanghe: 'hanfu', gaolan: 'hanfu', quyi: 'hanfu', gengwu: 'hanfu', minchun: 'hanfu',
    panfeng: 'hanfu', xinping: 'hanfu', xinpi: 'hanfu',
    wangkuang: 'wangkuang', hanhao: 'wangkuang',
    zhangmiao: 'zhangmiao', zhangchao: 'zhangmiao', zanghong: 'zhangmiao',
    caocao: 'cao', xiahoudun: 'cao', xiahouyuan: 'cao', caoren: 'cao', caohong: 'cao', caochun: 'cao', yuejin: 'cao', zaozhi: 'cao', weizi: 'cao',
    xizhicai: 'free:yingchuan', chengong: 'free:dongjun',
    qiaomao: 'qiaomao', yuanyi: 'yuanyi', baoxin: 'baoxin', yujin: 'baoxin', liudai: 'liudai', kongzhou: 'kongzhou', liuchong: 'chenwang',
    yuanshu: 'yuanshu', jiling: 'yuanshu', zhangxun: 'yuanshu', qiaorui: 'yuanshu', yanxiang: 'yuanshu', yanghong: 'yuanshu', leibo: 'yuanshu',
    chenlan: 'yuanshu', liuxunz: 'yuanshu', huaxin: 'yuanshu',
    sunjian: 'sunce', chengpu: 'sunce', huanggai: 'sunce', handang: 'sunce', zumao: 'sunce', zhuzhi: 'sunce', sunben: 'sunce', wujing: 'sunce', sunjing: 'sunce',
    liubiao: 'liubiao', kuaiyue: 'liubiao', kuailiang: 'liubiao', caimao: 'liubiao', huangzu: 'liubiao', wenpin: 'liubiao', liupan: 'liubiao',
    huangzhong: 'liubiao', zhangyun: 'liubiao', hansong: 'liubiao', yiji: 'liubiao',
    liuyan: 'liuzhang', liuzhang: 'liuzhang', zhaowei: 'liuzhang', zhanglu: 'liuzhang', zhangwei: 'liuzhang', zhangxiuz: 'liuzhang', zhangren: 'liuzhang',
    yanyan: 'liuzhang', zhangsong: 'liuzhang', pangxi: 'liuzhang', wuyi: 'liuzhang', wuban: 'liuzhang', yangang: 'liuzhang', yangren: 'liuzhang',
    ganning: 'liuzhang', yanpu: 'free:baxi',
    taoqian: 'taoqian', caobao: 'taoqian', chengui: 'taoqian', chendeng: 'taoqian', zerong: 'taoqian', zangba: 'taoqian', sunguan: 'taoqian',
    wudun: 'taoqian', yinli: 'taoqian', changxi: 'taoqian', mizhu: 'taoqian', mifang: 'taoqian', wanglang: 'taoqian',
    zhangzhao: 'free:xiapi', zhanghong: 'free:guangling',
    liuyu: 'liuyu', xianyufu: 'liuyu', xianyuyin: 'liuyu', yanrou: 'liuyu', tianchou: 'liuyu',
    gongsunzan: 'gongsunzan', gongsunyue: 'gongsunzan', gongsunfan: 'gongsunzan', tiankai: 'gongsunzan', yangangz: 'gongsunzan', shanjing: 'gongsunzan',
    guanjing: 'gongsunzan',
    gongsundu: 'gongsundu', liuyi: 'gongsundu',
    liubei: 'liubei', guanyu: 'liubei', zhangfei: 'liubei', jianyong: 'liubei',
    kongrong: 'kongrong', taishici: 'free:donglai',
    guanhai: 'huangjin', heyi: 'huangjin', huangshao: 'huangjin', heman: 'huangjin', liupi: 'huangjin', gongdu: 'huangjin', peiyuanshao: 'huangjin', zhoucang: 'huangjin',
    zhangyan: 'zhangyan', sunqing: 'zhangyan', suigu: 'zhangyan',
    yufuluo: 'xiongnu', huchuquan: 'xiongnu', qubei: 'xiongnu',
    guotai: 'baibo', yangfeng: 'baibo', hanxian: 'baibo',
    hansui: 'hansui', chenggongying: 'hansui', yanxing: 'hansui', mateng: 'mateng', pangde: 'mateng', songjian: 'songjian',
    shixie: 'shixie', shiyi: 'shixie',
    qiuliju: 'wuhuan', tadun: 'wuhuan', nanlou: 'wuhuan', supuyan: 'wuhuan', wuyan: 'wuhuan', kuitou: 'xianbei', budugen: 'xianbei', suli: 'xianbei',
    chengyu: 'free:dongjun', guojia: 'free:yingchuan', xushu: 'free:yingchuan', zhaoyun: 'free:changshan', cuiyan: 'free:qinghe',
  },
  emperor: 'dong', emperorAt: 'jingzhao',
  playable: ['cao', 'liubei', 'sunce', 'yuan', 'dong', 'yuanshu', 'gongsunzan', 'liubiao', 'liuzhang', 'taoqian', 'hanfu', 'liuyu', 'mateng', 'hansui', 'gongsundu', 'kongrong'],
  tech: { dong: ['lianbing'], yuan: ['chaju'], hanfu: ['tuntian'], liubiao: ['chaju'], sunce: ['lianbing'], liuzhang: [], taoqian: ['chaju'] },
};

// ———————————————————— 200 官渡之战（原有剧本） ————————————————————
const S200: Scenario = {
  id: '200', year: 200, name: '官渡之战', title: '建安五年（200）',
  desc: '袁绍据四州之地，带甲十万南下；曹操挟天子以令诸侯，兵少粮缺，屯官渡相持。孙策新定江东，刘表坐保荆州，刘备寄身汝南。',
  facs: [
    ...FACTIONS.map((f): FacSpec => ({ ...f })),
    F('xianbei', '鲜卑', 'budugen', '#6A5A4A', 'danhan', [60, 10, 6, 1, 14, 10, 10], '步度根、轲比能诸部', { minor: true }),
    F('nanman', '南蛮', 'menghuo', '#7A8C3E', 'kunming', [80, 20, 5, 2, 1, 10, 15], '南中豪帅孟获，夷汉并服', { minor: true }),
    F('songjian', '宋建', 'songjian', '#9A8A6A', 'fuhan', [60, 15, 2, 1, 3, 5, 10], '河首平汉王，割据枹罕三十余年', { minor: true }),
  ],
  own: {
    hetao: 'xiongnu', wuhuan_sg: 'wuhuan', wuhuan_yb: 'wuhuan', wuhuan_lx: 'wuhuan', wuhuan_ld: 'wuhuan',
    xianbei_e: 'xianbei', xianbei_c: 'xianbei', xianbei_w: 'xianbei', xianbei_h: 'xianbei', danhan: 'xianbei', mobei: 'xianbei',
    kunming: 'nanman', sou: 'nanman', ailao: 'nanman', gouding: 'nanman', pu: 'nanman', fuhan: 'songjian',
  },
  base: (s) => s.owner,
  wars: WARS, allies: ALLIES, subjects: SUBJECTS, opinion: OPINION,
  rivals: [['yuan', 'cao'], ['cao', 'yuan'], ['cao', 'liubei'], ['liubei', 'cao'], ['sunce', 'liubiao'], ['liubiao', 'sunce'], ['liuzhang', 'zhanglu'], ['zhanglu', 'liuzhang'], ['mateng', 'hansui'], ['hansui', 'mateng']],
  armies: [...ARMIES, ['xianbei', 'budugen', 'danhan', 0, 3, 0], ['nanman', 'menghuo', 'kunming', 3, 0, 1], ['songjian', 'songjian', 'fuhan', 2, 1, 0]],
  place: {
    dongcheng: 'dead',
    liupi: 'liubei', gongdu: 'liubei', chendao: 'liubei', zhoucang: 'free:yangan', peiyuanshao: 'free:yangan',
    caochun: 'cao', zaozhi: 'cao', maojie: 'cao', hanhao: 'cao', duanwei: 'cao', xianyufu: 'cao', xianyuyin: 'cao', yanrou: 'cao', tianyu: 'cao',
    zhuling: 'cao', liuxunz: 'cao', weixu: 'cao', songxian: 'cao', houcheng: 'cao', yangbiao: 'cao', kongrong: 'cao', xunchen: 'yuan', xinping: 'yuan', xinpi: 'yuan',
    tianchou: 'free:youbeiping', gongsunfan: 'free:pingyuan', tiankai: 'free:qiguo', jiling: 'free:jiujiang', zhangxun: 'free:jiujiang', chenlan: 'free:lujiang', leibo: 'free:lujiang',
    zhangyun: 'liubiao', hansong: 'liubiao', zhaowei: 'liuzhang', wuban: 'liuzhang', wudun: 'zangba', yinli: 'zangba',
    sunjing: 'sunce', sunben: 'sunce', wujing: 'sunce', zhuzhi: 'sunce',
    budugen: 'xianbei', suli: 'xianbei', loupan: 'wuhuan', nanlou: 'wuhuan', supuyan: 'wuhuan', wuyan: 'wuhuan',
    menghuo: 'nanman', mengyou: 'nanman', zhurong: 'nanman', wutugu: 'nanman', mulu: 'nanman', duosi: 'nanman', songjian: 'songjian', kebineng: 'xianbei',
  },
  emperor: 'cao',
  playable: ['cao', 'yuan', 'liubei', 'sunce', 'liubiao', 'liuzhang', 'mateng', 'hansui', 'zhanglu', 'gongsundu', 'shixie', 'zangba', 'zhangyan', 'wuhuan', 'xiongnu', 'xianbei', 'nanman'],
  tech: { cao: ['tuntian'], yuan: ['chaju'], liubiao: ['chaju'], sunce: ['lianbing'], liuzhang: [], shixie: ['chaju'], liubei: ['lianbing'] },
};

export const SCENARIOS: Scenario[] = [S184, S190, S200].map(withTribes);
export const scenarioById = (id: string) => SCENARIOS.find((s) => s.id === id) ?? SCENARIOS[2];

/** 地点在该剧本开局的主人 */
export function ownerIn(sc: Scenario, s: Site): string {
  if (sc.own[s.id] !== undefined) return sc.own[s.id];
  if (s.kind !== 'seat' && s.kind !== 'tribe' && sc.own[s.jun] !== undefined) return sc.own[s.jun];
  return sc.base(s);
}
export const seatsIn = (sc: Scenario, f: string) => SITES.filter((s) => s.kind === 'seat' && ownerIn(sc, s) === f).length;
