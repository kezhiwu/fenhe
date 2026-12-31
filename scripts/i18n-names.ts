// 人名、地名的英文：按拼音自动生成（复姓、多音字、地名后缀单独处理），写到 i18n/names.json。
// 用法：npx vite-node scripts/i18n-names.ts
import { writeFileSync } from 'node:fs';
import { pinyin } from 'pinyin-pro';
import { NEW_CHARS } from '../src/data/people';
import { EARLY_CHARS } from '../src/data/people_early';
import { CHARS, COUNTIES, EXTRA_RIVERS, MOUNTAINS, OLD_LAKES, WILDS, ZHOU_LABELS } from '../src/data/world';
import { XIAN } from '../src/data/xian';
import { F_NAMES, HOUSES } from '../src/data/ladies';
import { DOUBLE_SURNAMES } from '../src/engine/core/estdata';
import { BOY } from '../src/engine/people/home';

// 多音字、约定俗成的读法
const FIX: Record<string, string> = {
  会稽: 'Kuaiji', 番禺: 'Panyu', 龟兹: 'Qiuci', 盱眙: 'Xuyi', 秭归: 'Zigui', 单父: 'Shanfu', 阆中: 'Langzhong', 朐: 'Qu',
  乐浪: 'Lelang', 乐安: "Le'an", 乐平: 'Leping', 长安: "Chang'an", 长沙: 'Changsha', 长社: 'Changshe', 长坂: 'Changban', 长子: 'Zhangzi',
  华容: 'Huarong', 华阴: 'Huayin', 夏阳: 'Xiayang', 大宛: 'Dayuan', 句章: 'Gouzhang', 句容: 'Jurong', 涪: 'Fu', 洨: 'Xiao', 郿: 'Mei',
  宛: 'Wan', 宛城: 'Wancheng', 南阳: 'Nanyang', 朝歌: 'Zhaoge', 朝那: 'Zhuna', 重泉: 'Chongquan', 沮: 'Ju', 沮阳: 'Juyang', 柏人: 'Boren',
  泌阳: 'Biyang', 莎车: 'Shache', 枹罕: 'Fuhan', 令居: 'Lianju', 氐道: 'Didao', 冤句: 'Yuanqu', 蕃: 'Pi', 繁阳: 'Poyang', 番阳: 'Poyang',
  鄱阳: 'Poyang', 鄳: 'Meng', 酇: 'Cuo', 郪: 'Qi', 僰道: 'Bodao', 邛都: 'Qiongdu', 牂柯: 'Zangke', 犍为: 'Qianwei', 不韦: 'Buwei',
  厍: 'She', 解: 'Xie', 单于: 'Chanyu', 尉氏: 'Weishi', 区: 'Ou', 召陵: 'Shaoling', 都昌: 'Duchang', 曲阿: "Qu'e", 曲阳: 'Quyang',
  下曲阳: 'Xiaquyang', 上曲阳: 'Shangquyang', 广宗: 'Guangzong', 渑池: 'Mianchi', 隃麋: 'Yumi', 濡须: 'Ruxu', 濡须口: 'Ruxukou',
  阿: "E", 东阿: "Dong'e", 柴桑: 'Chaisang', 沓氏: 'Tashi', 狄道: 'Didao', 番须: 'Panxu', 汶山: 'Minshan', 汶江: 'Minjiang',
  茌平: 'Chiping', 甾: 'Zi', 临菑: 'Linzi', 临淄: 'Linzi', 沛: 'Pei', 酸枣: 'Suanzao', 葭萌: 'Jiameng', 白帝城: 'Baidicheng',
  乌巢: 'Wuchao', 合肥: 'Hefei', 濮阳: 'Puyang', 雒阳: 'Luoyang', 洛阳: 'Luoyang', 雒: 'Luo', 夷陵: 'Yiling', 江陵: 'Jiangling',
  涿郡: 'Zhuo', 涿: 'Zhuo', 蓟: 'Ji', 邺: 'Ye', 许: 'Xu', 许昌: 'Xuchang', 樊城: 'Fancheng', 襄阳: 'Xiangyang', 当阳: 'Dangyang',
};
// 人名里的多音字（姓氏和名字）
const SUR_FIX: Record<string, string> = { 乐: 'Yue', 区: 'Ou', 单: 'Shan', 解: 'Xie', 仇: 'Qiu', 盖: 'Ge', 种: 'Chong', 召: 'Shao', 曾: 'Zeng', 华: 'Hua', 査: 'Zha', 繁: 'Po', 员: 'Yun', 卜: 'Bu', 朴: 'Piao', 尉迟: 'Yuchi', 万俟: 'Moqi', 郤: 'Xi', 阚: 'Kan', 费: 'Fei', 秘: 'Bi', 谌: 'Chen', 句: 'Gou' };
const NAME_FIX: Record<string, string> = {
  汉灵帝: 'Emperor Ling of Han', 祝融夫人: 'Lady Zhurong', 魁头: 'Kuitou', 和连: 'Helian', 素利: 'Suli', 钟繇: 'Zhong Yao', 曹操: 'Cao Cao', 甘宁: 'Gan Ning', 乐进: 'Yue Jin', 吕蒙: 'Lü Meng', 吕布: 'Lü Bu', 吕岱: 'Lü Dai', 吕范: 'Lü Fan', 吕虔: 'Lü Qian', 吕凯: 'Lü Kai', 吕乂: 'Lü Yi', 吕旷: 'Lü Kuang', 吕翔: 'Lü Xiang', 吕伯奢: 'Lü Boshe', 吕据: 'Lü Ju', 吕壹: 'Lü Yi', 吕常: 'Lü Chang', 区星: 'Ou Xing', 单经: 'Shan Jing', 种辑: 'Chong Ji', 张郃: 'Zhang He', 郭汜: 'Guo Si', 李傕: 'Li Jue', 阎行: 'Yan Xing', 麴义: 'Qu Yi', 祢衡: 'Mi Heng', 张闿: 'Zhang Kai', 蹋顿: 'Tadun', 于夫罗: 'Yufuluo', 於夫罗: 'Yufuluo', 呼厨泉: 'Huchuquan', 羌渠: 'Qiangqu', 轲比能: 'Kebineng', 步度根: 'Budugen', 丘力居: 'Qiuliju', 楼班: 'Louban', 难楼: 'Nanlou', 苏仆延: 'Supuyan', 乌延: 'Wuyan', 孟获: 'Meng Huo', 孟优: 'Meng You', 祝融: 'Zhurong', 兀突骨: 'Wutugu', 木鹿大王: 'King Mulu', 朵思大王: 'King Duosi', 带来洞主: 'Dailai', 金环三结: 'Jinhuan Sanjie', 阿会喃: "Ahuinan", 董荼那: 'Dong Tuna', 忙牙长: 'Mangyachang', 沙摩柯: 'Shamoke', 雍闿: 'Yong Kai', 朱褒: 'Zhu Bao', 高定: 'Gao Ding', 貂蝉: 'Diaochan', 大乔: 'Da Qiao', 小乔: 'Xiao Qiao', 蔡琰: 'Cai Yan', 甄宓: 'Zhen Fu', 孙尚香: 'Sun Shangxiang', 黄月英: 'Huang Yueying', 糜竺: 'Mi Zhu', 糜芳: 'Mi Fang', 费祎: 'Fei Yi', 夏侯惇: 'Xiahou Dun', 夏侯渊: 'Xiahou Yuan', 郝昭: 'Hao Zhao', 臧霸: 'Zang Ba', 笮融: 'Ze Rong', 眭固: 'Sui Gu', 逄纪: 'Pang Ji', 逢纪: 'Pang Ji', 蒯越: 'Kuai Yue', 蒯良: 'Kuai Liang', 阚泽: 'Kan Ze', 薛综: 'Xue Zong', 谯周: 'Qiao Zhou', 郤正: 'Xi Zheng', 秦宓: 'Qin Mi', 尹默: 'Yin Mo', 来敏: 'Lai Min', 宓: 'Mi', 张嶷: 'Zhang Yi', 王平: 'Wang Ping', 句扶: 'Gou Fu', 毌丘俭: 'Guanqiu Jian', 诸葛诞: 'Zhuge Dan', 诸葛恪: 'Zhuge Ke', 文鸯: 'Wen Yang', 文钦: 'Wen Qin', 何晏: 'He Yan', 曹芳: 'Cao Fang', 曹髦: 'Cao Mao', 曹奂: 'Cao Huan', 曹叡: 'Cao Rui', 曹爽: 'Cao Shuang', 曹真: 'Cao Zhen', 曹休: 'Cao Xiu', 刘禅: 'Liu Shan', 刘谌: 'Liu Chen', 孙綝: 'Sun Chen', 孙亮: 'Sun Liang', 孙休: 'Sun Xiu', 孙皓: 'Sun Hao', 皇甫嵩: 'Huangfu Song', 朱儁: 'Zhu Jun', 卢植: 'Lu Zhi', 张角: 'Zhang Jue', 张梁: 'Zhang Liang', 张宝: 'Zhang Bao', 波才: 'Bo Cai', 张曼成: 'Zhang Mancheng', 管亥: 'Guan Hai', 何仪: 'He Yi', 黄邵: 'Huang Shao', 何曼: 'He Man', 刘辟: 'Liu Pi', 龚都: 'Gong Du', 裴元绍: 'Pei Yuanshao', 周仓: 'Zhou Cang', 廖化: 'Liao Hua', 张燕: 'Zhang Yan', 于毒: 'Yu Du', 白绕: 'Bai Rao', 眭元进: 'Sui Yuanjin', 韩暹: 'Han Xian', 杨奉: 'Yang Feng', 胡才: 'Hu Cai', 李乐: 'Li Yue', 郭太: 'Guo Tai', 宋建: 'Song Jian', 北宫伯玉: 'Beigong Boyu', 边章: 'Bian Zhang', 王国: 'Wang Guo', 阎忠: 'Yan Zhong', 士燮: 'Shi Xie', 士壹: 'Shi Yi', 士䵋: 'Shi Wei', 士武: 'Shi Wu', 华歆: 'Hua Xin', 华佗: 'Hua Tuo', 华雄: 'Hua Xiong', 華歆: 'Hua Xin', 牵招: 'Qian Zhao', 鲜于辅: 'Xianyu Fu', 阎柔: 'Yan Rou', 淳于琼: 'Chunyu Qiong', 太史慈: 'Taishi Ci', 公孙瓒: 'Gongsun Zan', 公孙度: 'Gongsun Du', 公孙康: 'Gongsun Kang', 公孙渊: 'Gongsun Yuan', 公孙越: 'Gongsun Yue', 公孙续: 'Gongsun Xu', 司马懿: 'Sima Yi', 司马师: 'Sima Shi', 司马昭: 'Sima Zhao', 司马炎: 'Sima Yan', 司马朗: 'Sima Lang', 诸葛亮: 'Zhuge Liang', 诸葛瑾: 'Zhuge Jin', 诸葛均: 'Zhuge Jun', 王濬: 'Wang Jun', 杜预: 'Du Yu', 羊祜: 'Yang Hu', 陆抗: 'Lu Kang', 陆逊: 'Lu Xun', 卫觊: 'Wei Ji', 贾逵: 'Jia Kui', 孟达: 'Meng Da', 申耽: 'Shen Dan', 申仪: 'Shen Yi', 张任: 'Zhang Ren', 张既: 'Zhang Ji', 张绣: 'Zhang Xiu', 张济: 'Zhang Ji', 张鲁: 'Zhang Lu', 张卫: 'Zhang Wei', 阎圃: 'Yan Pu', 杨任: 'Yang Ren', 杨昂: 'Yang Ang', 庞德: 'Pang De', 庞统: 'Pang Tong', 庞羲: 'Pang Xi', 马超: 'Ma Chao', 马岱: 'Ma Dai', 马腾: 'Ma Teng', 马休: 'Ma Xiu', 马铁: 'Ma Tie', 韩遂: 'Han Sui', 成公英: 'Chenggong Ying', 刘璋: 'Liu Zhang', 刘焉: 'Liu Yan', 刘表: 'Liu Biao', 刘琦: 'Liu Qi', 刘琮: 'Liu Cong', 刘备: 'Liu Bei', 刘虞: 'Liu Yu', 刘岱: 'Liu Dai', 刘繇: 'Liu Yao', 刘宠: 'Liu Chong', 刘晔: 'Liu Ye', 刘巴: 'Liu Ba', 刘封: 'Liu Feng', 刘豹: 'Liu Bao' };

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
function joinSyl(sy: string[]): string {
  return sy.map((x, i) => (i > 0 && /^[aeo]/.test(x) ? "'" + x : x)).join('');
}
function py(s: string): string[] {
  return pinyin(s, { toneType: 'none', type: 'array', v: true }).map((x: string) => x.replace(/v/g, 'ü'));
}
function placeWord(s: string): string {
  if (FIX[s]) return FIX[s];
  return cap(joinSyl(py(s)));
}

const SUFFIX: [RegExp, (b: string) => string][] = [
  [/^(.+)关$/, (b) => `${placeWord(b)} Pass`],
  [/^(.+)口$/, (b) => `${placeWord(b)} Ford`],
  [/^(.+)津$/, (b) => `${placeWord(b)} Crossing`],
  [/^(.+)坞$/, (b) => `${placeWord(b)} Stronghold`],
  [/^(.+)垒$/, (b) => `${placeWord(b)} Fort`],
  [/^(.+)营$/, (b) => `${placeWord(b)} Camp`],
  [/^(.+)郡$/, (b) => `${placeWord(b)} Commandery`],
  [/^(.+)州$/, (b) => `${placeWord(b)} Province`],
  [/^(.+)县$/, (b) => `${placeWord(b)}`],
  [/^(.+)尹$/, (b) => `${placeWord(b)}`],
  [/^(.{1,2})国$/, (b) => `${placeWord(b)} State`],
  [/^(.+)(水|河)$/, (b) => `${placeWord(b)} River`],
  [/^(.+)江$/, (b) => `${placeWord(b)} River`],
  [/^(.+)(湖)$/, (b) => `Lake ${placeWord(b)}`],
  [/^(.+)(泽|陂)$/, (b) => `${placeWord(b)} Marsh`],
  [/^(.+)(山|岭)$/, (b) => `${placeWord(b)} Mountains`],
  [/^(.+)城$/, (b) => `${placeWord(b)}`],
];
const PLACE_FIX: Record<string, string> = {
  河: 'Yellow River', 黄河: 'Yellow River', 江: 'Yangtze', 长江: 'Yangtze', 大江: 'Yangtze', 汉水: 'Han River', 淮水: 'Huai River',
  鲜卑: 'Xianbei', 匈奴故地: 'Old Xiongnu Lands', 夫余: 'Buyeo', 高句丽: 'Goguryeo', 乐浪: 'Lelang', 羌: 'Qiang', 酒泉: 'Jiuquan',
  西南夷: 'Southwestern Yi', 哀牢: 'Ailao', 五溪蛮: 'Wuxi Man', 山越: 'Shanyue', 南岭: 'Nanling Mountains', 夷洲: 'Yizhou Isle', 珠崖: 'Zhuya',
  九真以南: 'South of Jiuzhen', 蛮: 'Man Tribes', 氐: 'Di', 定军山: 'Mount Dingjun', 五丈原: 'Wuzhang Plains', 祁山: 'Mount Qi', 街亭: 'Jieting',
  赤壁: 'Red Cliffs', 官渡: 'Guandu', 白马: 'Baima', 延津: 'Yanjin', 虎牢关: 'Hulao Pass', 函谷关: 'Hangu Pass', 潼关: 'Tong Pass',
  阳平关: 'Yangping Pass', 剑阁: 'Jiange', 白帝城: 'Baidicheng', 郿坞: 'Mei Stronghold', 易京: 'Yijing', 赤岸: "Chi'an", 秦岭: 'Qinling Mountains',
  南中: 'Nanzhong', 交趾: 'Jiaozhi', 辽东属国: 'Liaodong Dependency', 河南尹: 'Henan', 京兆: 'Jingzhao', 右扶风: 'Youfufeng', 左冯翊: 'Zuopingyi',
  扶风: 'Fufeng', 冯翊: 'Pingyi', 太原: 'Taiyuan', 上党: 'Shangdang', 广陵: 'Guangling', 会稽: 'Kuaiji', 丹阳: 'Danyang', 庐江: 'Lujiang',
  黑山: 'Black Mountains', 塞外: 'Beyond the Wall', 信都: 'Xindu', 西都: 'Xidu', 江州: 'Jiangzhou', 灵州: 'Lingzhou', 高句骊: 'Goguryeo',
  允吾: 'Yunwu', 觻得: 'Lude', 阳翟: 'Yangdi', 㶟水: 'Lei River', 沙羡: 'Shayi', 卢龙塞: 'Lulong Fort', 汴渠: 'Bian Canal', 洞庭: 'Lake Dongting',
  西域: 'Western Regions', 漠南: 'Southern Steppe', 小沛: 'Xiaopei', 下曲阳: 'Xiaquyang', 叶榆: 'Yeyu', 叶榆泽: 'Lake Yeyu', 云梦泽: 'Yunmeng Marshes', 琅邪: 'Langya', 琅琊: 'Langya', 泰山: 'Taishan', 中山: 'Zhongshan', 常山: 'Changshan',
  乐浪郡: 'Lelang', 单于庭: "Chanyu's Court", 洛阳: 'Luoyang', 长安: "Chang'an", 西安: "Xi'an", 六安: "Lu'an", 番禺: 'Panyu', 蕲春: 'Qichun',
  句章: 'Gouzhang', 句容: 'Jurong', 合肥: 'Hefei', 濡须: 'Ruxu', 濡须口: 'Ruxu Ford', 柴桑: 'Chaisang', 夏口: 'Xiakou', 沔阳: 'Mianyang',
  阆中: 'Langzhong', 犍为: 'Qianwei', 牂柯: 'Zangke', 牂牁: 'Zangke', 朱提: 'Zhushi', 越巂: 'Yuexi', 武都: 'Wudu', 天水: 'Tianshui',
  汉阳: 'Hanyang', 陇西: 'Longxi', 金城: 'Jincheng', 敦煌: 'Dunhuang', 武威: 'Wuwei', 张掖: 'Zhangye', 乐陵: 'Leling', 渤海: 'Bohai',
  下邳: 'Xiapi', 东海: 'Donghai', 彭城: 'Pengcheng', 沛: 'Pei', 沛国: 'Pei State', 谯: 'Qiao', 谯郡: 'Qiao', 宛: 'Wan', 宛城: 'Wancheng',
  襄阳: 'Xiangyang', 江陵: 'Jiangling', 长沙: 'Changsha', 零陵: 'Lingling', 桂阳: 'Guiyang', 武陵: 'Wuling', 南郡: 'Nanjun', 南阳: 'Nanyang',
  汝南: 'Runan', 颍川: 'Yingchuan', 陈留: 'Chenliu', 濮阳: 'Puyang', 东郡: 'Dongjun', 魏郡: 'Weijun', 邺: 'Ye', 邺城: 'Ye', 巨鹿: 'Julu', 钜鹿: 'Julu',
  吴郡: 'Wu', 吴: 'Wu', 豫章: 'Yuzhang', 庐陵: 'Luling', 鄱阳: 'Poyang', 建业: 'Jianye', 秣陵: 'Moling', 曲阿: 'Qu’a', 寿春: 'Shouchun', 九江: 'Jiujiang',
  涿郡: 'Zhuo', 涿: 'Zhuo', 蓟: 'Ji', 右北平: 'Youbeiping', 辽西: 'Liaoxi', 辽东: 'Liaodong', 玄菟: 'Xuantu', 代郡: 'Dai', 雁门: 'Yanmen',
  上谷: 'Shanggu', 渔阳: 'Yuyang', 西河: 'Xihe', 河东: 'Hedong', 河内: 'Henei', 弘农: 'Hongnong', 北地: 'Beidi', 安定: 'Anding', 上郡: 'Shangjun',
  汉中: 'Hanzhong', 巴郡: 'Ba', 巴西: 'Baxi', 巴东: 'Badong', 蜀郡: 'Shu', 成都: 'Chengdu', 广汉: 'Guanghan', 梓潼: 'Zitong', 永昌: 'Yongchang', 益州郡: 'Yizhou Commandery',
  交州: 'Jiao Province', 南海: 'Nanhai', 苍梧: 'Cangwu', 郁林: 'Yulin', 合浦: 'Hepu', 九真: 'Jiuzhen', 日南: 'Rinan',
  任城: 'Rencheng', 东平: 'Dongping', 济北: 'Jibei', 济南: 'Jinan', 济阴: 'Jiyin', 山阳: 'Shanyang', 鲁国: 'Lu State', 鲁: 'Lu', 北海: 'Beihai', 东莱: 'Donglai', 齐国: 'Qi State', 乐安国: "Le'an State", 乐安: "Le'an", 平原: 'Pingyuan', 清河: 'Qinghe', 安平: 'Anping', 河间: 'Hejian', 赵国: 'Zhao State', 甘陵: 'Ganling', 博陵: 'Boling',
};

function place(s: string): string {
  if (PLACE_FIX[s]) return PLACE_FIX[s];
  if (FIX[s]) return FIX[s];
  for (const [re, f] of SUFFIX) {
    const m = s.match(re);
    if (!m) continue;
    // 两字地名里的“山/城/口/津/营/坞/垒/岭”多是专名的一部分（泰山郡、襄城、濡须口除外的两字），整体拼读
    if (s.length === 2 && /[山城口津营坞垒岭]$/.test(s)) break;
    return f(m[1]);
  }
  return placeWord(s);
}

function person(s: string): string {
  if (NAME_FIX[s]) return NAME_FIX[s];
  const sur = DOUBLE_SURNAMES.find((x) => s.startsWith(x)) ?? s[0];
  const given = s.slice(sur.length);
  const sp = SUR_FIX[sur] ?? cap(py(sur).join(''));
  if (!given) return sp;
  const syl = pinyin(s, { toneType: 'none', type: 'array', surname: 'head', v: true }).map((x: string) => x.replace(/v/g, 'ü')).slice(sur.length);
  return `${sp} ${cap(joinSyl(syl))}`;
}

const people: Record<string, string> = {}, places: Record<string, string> = {};
for (const r of CHARS) people[r[1]] = person(r[1]);
for (const r of NEW_CHARS) people[r[1]] = person(r[1]);
for (const r of EARLY_CHARS) people[r[1]] = person(r[1]);
for (const r of COUNTIES) { places[r[1]] = place(r[1]); if (r[7]) places[r[7]] = place(r[7]); }
for (const r of XIAN) places[r[1]] = place(r[1]);
for (const [n] of WILDS) places[n] = place(n);
for (const m of MOUNTAINS) if (m.name) places[m.name] = place(m.name);
for (const r of EXTRA_RIVERS) places[r.name] = place(r.name);
for (const l of OLD_LAKES) places[l.name] = place(l.name);
for (const [n] of ZHOU_LABELS) places[n] = place(n);

// 随机人名兜底：所有出现在人名里的字
const chars: Record<string, string> = {};
const SURN = '王李张刘陈杨赵黄周吴徐孙胡朱高林何郭马罗梁宋郑谢韩唐冯于董萧程曹袁邓许傅沈曾彭吕苏卢蒋蔡贾丁魏薛叶阎余潘杜戴夏钟汪田任姜范方石姚谭廖邹熊金陆郝孔白崔康毛邱秦江史顾侯邵孟龙万段雷钱汤尹黎易常武乔贺赖龚文';
const GIVEN = '宏安平靖康和泰肃嘉昭彦纂綝翊震恪质谦隆奋规整颙充浚辅弼统基绪';
for (const c of SURN) chars[c] = (SUR_FIX[c] ?? py(c)[0]).toLowerCase();
for (const c of GIVEN) chars[c] = py(c)[0];
for (const c of [...HOUSES.map((h) => h.s), ...F_NAMES, ...BOY].join('')) chars[c] ??= (SUR_FIX[c] ?? py(c)[0]).toLowerCase(); // 名门的姓、闺名、给孩子起名的字
for (const s of DOUBLE_SURNAMES) for (const c of s) chars[c] ??= py(c)[0];
for (const n of Object.keys(people)) for (const c of n) chars[c] ??= py(c)[0];
chars['吕'] = 'lü';

writeFileSync('i18n/names.json', JSON.stringify({ people, places, chars, surnames: DOUBLE_SURNAMES }, null, 1));
console.log(Object.keys(people).length, 'people,', Object.keys(places).length, 'places,', Object.keys(chars).length, 'chars');
