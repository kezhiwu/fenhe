// 郡下面的县城、关隘、营垒，以及边地部族。经纬度是大致位置，人口是游戏单位。
// 县城、关隘和营垒属于所在的郡；owner 不填就跟郡治同属一家。

export type XianKind = 'xian' | 'pass' | 'fort';
export type XianRow = [id: string, name: string, jun: string, lon: number, lat: number, pop: number, kind: XianKind, owner?: string | null, note?: string];

export const XIAN: XianRow[] = [
  // 司隶
  ['hulao', '虎牢关', 'henan', 113.25, 34.85, 1, 'pass', null, '成皋天险，洛阳东门'],
  ['guandu', '官渡', 'henan', 114.0, 34.78, 1, 'fort', null, '曹操筑垒拒袁绍于此'],
  ['zhaoge', '朝歌', 'henei', 114.1, 35.58, 1, 'xian'],
  ['pingyang', '平阳', 'hedong', 111.5, 36.1, 1, 'xian', null, '南匈奴部众杂居'],
  ['puban', '蒲坂', 'hedong', 110.4, 34.88, 1, 'xian', null, '蒲津渡口'],
  ['tongguan', '潼关', 'hongnong', 110.25, 34.55, 1, 'pass', null, '关中东门'],
  ['wuguan', '武关', 'jingzhao', 110.65, 33.65, 1, 'pass', null, '关中南门，通南阳'],
  ['xiayang', '夏阳', 'pingyi', 110.45, 35.52, 1, 'xian'],
  ['meixian', '郿', 'fufeng', 107.75, 34.2, 1, 'xian', null, '董卓郿坞旧址，五丈原在其南'],
  ['chencang', '陈仓', 'fufeng', 107.1, 34.38, 1, 'fort', null, '扼陈仓道'],
  // 豫州
  ['yangzhai', '阳翟', 'yingchuan', 113.42, 34.18, 2, 'xian', null, '荀、郭、钟、陈诸名族故里'],
  ['yangan', '阳安', 'runan', 114.05, 32.85, 1, 'xian', 'liubei', '刘备与刘辟聚众之地'],
  ['ruyin', '汝阴', 'runan', 115.8, 32.9, 2, 'xian'],
  ['qiao', '谯', 'peiguo', 115.78, 33.85, 2, 'xian', null, '曹氏、夏侯氏故里'],
  // 兖州
  ['yanjin', '延津', 'chenliu', 114.2, 35.2, 1, 'xian', null, '酸枣县，延津渡口'],
  ['baima', '白马', 'dongjun', 114.72, 35.45, 1, 'xian', null, '白马津，颜良围刘延于此'],
  // 冀州
  ['liyang', '黎阳', 'weijun', 114.45, 35.8, 1, 'fort', null, '大河北岸渡口，袁军屯兵'],
  // 并州
  ['meiji', '美稷', 'xihe', 111.0, 39.6, 1, 'xian', 'xiongnu', '南匈奴单于庭'],
  ['jiexiu', '界休', 'taiyuan', 111.9, 37.05, 1, 'xian'],
  ['pingcheng', '平城', 'yanmen', 113.3, 40.1, 1, 'xian', null, '白登山在其东'],
  // 徐州、青州
  ['xuyi', '盱眙', 'xiapi', 118.5, 33.0, 1, 'xian'],
  ['qu', '朐', 'donghai', 119.2, 34.6, 1, 'xian', null, '糜氏世居于此'],
  ['muping', '牟平', 'donglai', 121.6, 37.4, 1, 'xian'],
  ['licheng', '历城', 'jinan', 117.0, 36.67, 1, 'xian'],
  // 幽州
  ['juyong', '居庸关', 'shanggu', 116.05, 40.3, 1, 'pass', null, '燕山要隘'],
  ['lulong', '卢龙塞', 'youbeiping', 118.85, 40.45, 1, 'pass', null, '白檀故道，通柳城'],
  ['pingguo', '平郭', 'liaodong', 122.35, 40.4, 1, 'xian', null, '公孙度起家之地'],
  ['changli', '昌黎', 'liaodong', 121.1, 41.1, 1, 'xian', 'wuhuan', '辽东属国，乌桓苏仆延所据'],
  ['daifang', '带方', 'lelang', 126.4, 38.1, 1, 'xian', null, '屯有以南荒地'],
  // 凉州
  ['xiaoguan', '萧关', 'anding', 106.3, 36.0, 1, 'pass', null, '关中北门'],
  ['lingzhou', '灵州', 'beidi', 106.3, 37.95, 1, 'xian'],
  ['fuhan', '枹罕', 'longxi', 103.2, 35.6, 1, 'xian', 'none', '宋建自号河首平汉王'],
  ['shanggui', '上邽', 'hanyang', 105.75, 34.58, 1, 'xian'],
  ['jieting', '街亭', 'hanyang', 106.05, 34.95, 1, 'pass', null, '陇山道口'],
  ['qishan', '祁山', 'hanyang', 105.05, 34.15, 1, 'pass', null, '祁山堡，出陇右必经'],
  ['juyan', '居延', 'zhangye', 101.1, 41.9, 1, 'xian', null, '居延海畔的屯城'],
  ['yumen', '玉门关', 'dunhuang', 93.85, 40.35, 1, 'pass', null, '西出阳关、玉门即西域'],
  // 益州
  ['yangping', '阳平关', 'hanzhong', 106.1, 33.15, 1, 'pass', null, '定军山在其南'],
  ['xicheng', '西城', 'hanzhong', 109.0, 32.7, 1, 'xian'],
  ['shangyong', '上庸', 'hanzhong', 110.25, 32.25, 1, 'xian', null, '申氏豪族所据'],
  ['fu', '涪', 'guanghan', 104.75, 31.45, 1, 'xian'],
  ['jianmeng', '葭萌', 'guanghan', 105.85, 32.45, 1, 'xian', null, '白水关在其北'],
  ['jiange', '剑阁', 'guanghan', 105.55, 32.05, 1, 'pass', null, '剑门天险'],
  ['zhuti', '朱提', 'qianwei', 103.7, 27.35, 1, 'xian'],
  ['jiangyang', '江阳', 'qianwei', 105.45, 28.9, 1, 'xian'],
  ['zhi', '枳', 'bajun', 107.4, 29.7, 1, 'xian'],
  ['dangqu', '宕渠', 'baxi', 107.0, 31.1, 1, 'xian', null, '賨人聚居'],
  ['dingzuo', '定莋', 'yuexi', 101.55, 27.4, 1, 'xian', null, '盐铁之利'],
  ['weixian', '味县', 'yizhou', 103.8, 25.5, 1, 'xian', null, '南中大姓聚居'],
  ['bengu', '贲古', 'yizhou', 103.3, 23.5, 1, 'xian'],
  // 荆州
  ['xinye', '新野', 'nanyang', 112.35, 32.5, 1, 'xian', 'liubiao', '刘表北境，刘备曾屯驻于此'],
  ['bowang', '博望', 'nanyang', 112.95, 33.25, 1, 'xian'],
  ['dangyang', '当阳', 'nanjun', 111.8, 30.85, 1, 'xian', null, '长坂在其北'],
  ['yiling', '夷陵', 'nanjun', 111.3, 30.7, 1, 'xian', null, '三峡东口'],
  ['chibi', '赤壁', 'jiangxia', 113.7, 29.85, 1, 'xian', null, '大江南岸，对岸乌林'],
  ['anlu', '安陆', 'jiangxia', 113.68, 31.27, 1, 'xian'],
  ['yiyang', '益阳', 'changsha', 112.35, 28.6, 1, 'xian'],
  ['shian', '始安', 'lingling', 110.3, 25.3, 1, 'xian'],
  ['leiyang', '耒阳', 'guiyang', 112.85, 26.42, 1, 'xian'],
  ['yuanling', '沅陵', 'wuling', 110.4, 28.45, 1, 'xian', null, '五溪蛮出没'],
  ['gongan', '公安', 'wuling', 112.15, 29.95, 1, 'xian', null, '油江口'],
  // 扬州
  ['hefei', '合肥', 'jiujiang', 117.25, 31.85, 1, 'fort', null, '扬州刺史刘馥新筑'],
  ['ruxu', '濡须口', 'lujiang', 117.85, 31.4, 1, 'pass', null, '巢湖入江之口'],
  ['moling', '秣陵', 'danyang', 118.78, 32.05, 1, 'xian', null, '后改名建业'],
  ['jingkou', '京口', 'wujun', 119.45, 32.2, 1, 'fort', null, '北固山下'],
  ['qiantang', '钱唐', 'wujun', 120.15, 30.27, 1, 'xian'],
  ['juzhang', '句章', 'kuaiji', 121.5, 29.9, 1, 'xian'],
  ['zhangan', '章安', 'kuaiji', 121.35, 28.85, 1, 'xian'],
  ['chaisang', '柴桑', 'yuzhang', 115.95, 29.7, 1, 'xian', null, '扼彭蠡入江处'],
  ['poyang', '鄱阳', 'yuzhang', 116.65, 29.0, 1, 'xian'],
  ['ganxian', '赣', 'luling', 114.95, 25.85, 1, 'xian'],
  // 交州
  ['jieyang', '揭阳', 'nanhai', 116.35, 23.55, 1, 'xian'],
  ['longchuan', '龙川', 'nanhai', 115.25, 24.1, 1, 'xian', null, '赵佗旧治'],
  ['linhe', '临贺', 'cangwu', 111.55, 24.4, 1, 'xian'],
  ['duanxi', '端溪', 'cangwu', 112.0, 23.15, 1, 'xian'],
  ['tanzhong', '潭中', 'yulin', 109.4, 24.3, 1, 'xian'],
  ['jufeng', '居风', 'jiuzhen', 105.4, 19.5, 1, 'xian'],
  // v0.5 黄巾至官渡年间的要地
  ['guangzong', '广宗', 'julu', 115.15, 36.95, 1, 'xian', null, '张角据守之地，皇甫嵩破张梁于此'],
  ['xiaquyang', '下曲阳', 'julu', 114.95, 38.0, 1, 'xian', null, '张宝据守，后为皇甫嵩所破'],
  ['anxi', '安喜', 'zhongshan', 115.45, 38.35, 1, 'xian', null, '刘备讨黄巾有功，除安喜尉'],
  ['yijing', '易京', 'hejian', 116.05, 38.95, 1, 'fort', null, '公孙瓒筑楼自守之地'],
  ['gaotang', '高唐', 'pingyuan', 116.2, 36.85, 1, 'xian', null, '刘备曾任高唐令'],
  ['juancheng', '鄄城', 'jiyin', 115.5, 35.6, 1, 'xian', null, '兖州治所，荀彧、程昱在此拒吕布'],
  ['cangting', '仓亭', 'dongjun', 115.85, 36.15, 1, 'xian', null, '皇甫嵩擒卜己于此'],
  ['changshe', '长社', 'yingchuan', 113.95, 34.38, 1, 'xian', null, '皇甫嵩火攻破波才于此'],
  ['xihua', '西华', 'runan', 114.5, 33.8, 1, 'xian', null, '汝南黄巾彭脱起事之地'],
  ['xiaopei', '小沛', 'peiguo', 116.9, 34.7, 1, 'xian', null, '沛县，刘备屯驻之地'],
  ['luyang', '鲁阳', 'nanyang', 112.9, 33.75, 1, 'xian', null, '袁术屯驻，孙坚自此北伐董卓'],
  ['yicheng', '宜城', 'xiangyang', 112.25, 31.7, 1, 'xian', null, '刘表单骑入宜城，招诱宗贼'],
  ['liyangj', '历阳', 'jiujiang', 118.35, 31.85, 1, 'xian', null, '孙策自此渡江'],
  ['zishi', '兹氏', 'xihe', 111.75, 37.3, 1, 'xian', null, '南匈奴分部散居于此'],
  ['puzi', '蒲子', 'hedong', 110.95, 36.45, 1, 'xian', null, '南匈奴分部散居于此'],
  ['yeyu', '叶榆', 'yongchang', 100.2, 25.65, 1, 'xian', null, '洱海之滨，昆明诸种杂居'],
  ['nongdong', '弄栋', 'yizhou', 101.25, 25.5, 1, 'xian'],
];

/** 新增的郡（v0.4 扩图） */
export const NEW_JUN: [id: string, name: string, zhou: string, owner: string, lon: number, lat: number, pop: number, seat: string, note?: string][] = [
  ['lelang', '乐浪', '幽州', 'gongsundu', 125.75, 39.0, 2, '朝鲜', '汉四郡之一，公孙度遥领'],
  ['jiuquan', '酒泉', '凉州', 'none', 98.5, 39.75, 1, '禄福', '河西诸郡与中原隔绝，豪强自守'],
  ['dunhuang', '敦煌', '凉州', 'none', 94.65, 40.15, 1, '敦煌', '通西域的门户'],
  ['yinping', '阴平', '益州', 'liuzhang', 104.7, 32.95, 1, '阴平道', '广汉属国，氐人杂居，有小路通江油'],
  ['rinan', '日南', '交州', 'shixie', 107.1, 16.85, 1, '西卷', '南境象林已被区连据为林邑'],
];

/** 改正几处郡治位置 */
export const JUN_FIX: Record<string, { lon: number; lat: number; seat?: string; note?: string }> = {
  youbeiping: { lon: 118.15, lat: 39.85 },
  guanghan: { lon: 104.25, lat: 31.0 },
  fufeng: { lon: 108.4, lat: 34.32 },
  liaoxi: { lon: 120.4, lat: 41.4, seat: '柳城', note: '郡治阳乐，乌桓蹋顿据柳城' },
  dongjun: { lon: 115.15, lat: 35.75 },
};

/** 边地部族：无主，可以出兵征服，守备强、人口少 */
export const TRIBES: [id: string, name: string, lon: number, lat: number, pop: number, note?: string, zhou?: string][] = [
  ['xianbei_e', '东部鲜卑', 119.5, 42.6, 1, '素利、弥加诸部'],
  ['xianbei_c', '中部鲜卑', 115.0, 42.5, 1, '轲比能部渐强'],
  ['xianbei_w', '西部鲜卑', 110.5, 42.4, 1, '步度根诸部'],
  ['xianbei_h', '河西鲜卑', 106.3, 41.8, 1],
  ['fuyu', '夫余', 126.4, 43.85, 1, '附汉的东北古国'],
  ['gaogouli', '高句丽', 125.9, 41.15, 1, '伯固、伊夷模父子相继'],
  ['qiang_sd', '烧当羌', 99.2, 34.6, 1],
  ['qiang_mn', '牦牛羌', 101.0, 32.8, 1],
  ['qiang_fa', '发羌', 98.0, 31.5, 1],
  ['qiang_bh', '卑禾羌', 99.6, 37.3, 1, '西海之滨'],
  ['qiang_sl', '参狼羌', 102.6, 34.6, 1],
  ['di', '武都氐', 103.3, 33.6, 1, '杨氏世为氐王'],
  ['zuodu', '筰都夷', 99.0, 28.5, 1],
  ['gouding', '句町', 104.0, 22.5, 1],
  ['ailao', '哀牢', 100.5, 22.6, 1],
  ['wuxi', '五溪蛮', 109.4, 27.6, 1, '沙摩柯所部'],
  ['shanyue', '山越', 117.7, 29.4, 2, '丹阳、鄱阳山中的宗部'],
  ['minyue', '闽越山越', 117.8, 27.2, 1],
  ['yueren', '越人', 115.4, 24.95, 1],
  ['wuhu', '乌浒蛮', 108.3, 24.2, 1],
  ['linjun', '廪君蛮', 110.4, 30.0, 1],
  // v0.5 扩图：西域东部
  ['yiwu', '伊吾', 93.5, 42.8, 1, '汉置宜禾都尉屯田之地', '西域'],
  ['pulei', '蒲类', 92.9, 43.65, 1, '蒲类海畔的游牧之国', '西域'],
  ['cheshi', '车师前部', 89.2, 42.95, 1, '交河城，戊己校尉屯高昌壁于其旁', '西域'],
  ['yanqi', '焉耆', 86.6, 42.05, 1, '近海之滨的城郭之国', '西域'],
  ['loulan', '楼兰', 89.9, 40.55, 1, '西域长史屯田之地', '西域'],
  ['shanshan', '鄯善', 88.4, 39.05, 1, '西域南道大国', '西域'],
  ['qiemo', '且末', 85.7, 38.15, 1, '南道小国', '西域'],
  // 漠南、漠北、河套
  ['danhan', '弹汗山', 114.2, 41.4, 1, '檀石槐所立鲜卑王庭'],
  ['mobei', '漠北', 107.5, 45.3, 1, '匈奴故地，北单于西遁后鲜卑据之'],
  ['hetao', '河南地', 108.5, 39.4, 1, '匈奴、羌胡杂居的河套草场'],
  // 乌桓四部
  ['wuhuan_sg', '上谷乌桓', 115.6, 41.35, 1, '难楼所部'],
  ['wuhuan_yb', '右北平乌桓', 118.2, 41.25, 1, '乌延所部'],
  ['wuhuan_lx', '辽西乌桓', 120.0, 42.0, 1, '丘力居、蹋顿所部'],
  ['wuhuan_ld', '辽东属国乌桓', 121.6, 42.1, 1, '苏仆延所部'],
  // 东北诸族
  ['yilou', '挹娄', 130.0, 45.2, 1, '肃慎之后，善射，楛矢石砮'],
  ['woju', '东沃沮', 127.6, 40.0, 1, '臣属高句丽'],
  ['huimo', '濊貊', 128.3, 38.4, 1],
  // 南中诸部（南蛮）与湟中、山越
  ['kunming', '昆明夷', 100.6, 26.3, 1, '随畜迁徙的西南大种'],
  ['sou', '叟', 102.0, 26.8, 1, '越巂、益州之间的大种'],
  ['yelang', '夜郎', 105.2, 26.0, 1, '牂柯故国'],
  ['pu', '濮', 105.3, 24.6, 1, '牂柯以南的百濮'],
  ['huangzhong', '湟中义从胡', 101.3, 36.75, 1, '月氏余种，曾为汉守边'],
  ['shanyue_kj', '会稽山越', 120.5, 28.8, 1, '会稽、临海山中的宗部'],
];

/** 只作背景、不可占领的远方 */
export const FAR_WILDS: [name: string, lon: number, lat: number][] = [
  ['夷洲', 121.0, 23.7], ['珠崖', 109.8, 19.4], ['葱岭以西', 86.0, 40.0], ['三韩', 127.4, 36.4], ['林邑', 108.3, 15.9],
  ['乌孙', 86.2, 44.6], ['丁零', 101.5, 46.1], ['羌中', 94.0, 34.2], ['掸国', 97.0, 21.8], ['勿吉', 124.0, 46.1], ['发羌以西', 92.0, 30.5],
];
