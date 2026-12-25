// v0.5：黄巾之乱到官渡之前登场的人物，以及全体人物的出处与评定依据。
//
// 评定规则（本作自定，公开给玩家看）：
// 一、先看正史记载（“史”）：z 三国志有本传或合传；f 附于他人传中；h 后汉书、晋书有传而三国志无传；
//     j 只散见于他人传记或注引；y 正史无其人或几无事迹，出自《三国演义》。
// 二、再看《三国演义》里的知名度（“演”）：0 未出场，1 一笔带过，2 偶有戏份，3 常见，4 有名场面，5 核心人物。
// 三、四项能力 1–20，按正史功业定基准，演义名场面可加 1–2 点；上限：y ≤ 17，j ≤ 18（演 4 以上 ≤ 19），
//     达到 19–20 需史 z/f/h 且演 3 以上，或演 5；演 5 的人物至少有一项 ≥ 17。
// 生卒年取通行说法，不详者按大致年代估计；被杀、战死的人物这里填的是实际卒年，由史实事件或战斗决定。

import { TREE_HAN } from './people_tree';

export type Zz = 'z' | 'f' | 'h' | 'j' | 'y';
/** [id, 名, 统, 武, 谋, 政, 个人倾向, 生, 卒, 登场年, 去向, 父, 特质, 注, 史, 演] */
export type EarlyRow = [id: string, name: string, lead: number, war: number, wit: number, pol: number, loyMod: number, born: number, dies: number,
  debut: number, hint: string, father: string | undefined, traits: string[] | undefined, note: string | undefined, zz: Zz, yy: number];

export const EARLY_CHARS: EarlyRow[] = [
  // —— 汉廷 ——
  ['lingdi', '汉灵帝', 3, 2, 8, 4, 30, 156, 189, 168, 'han', undefined, ['多疑'], '卖官鬻爵，宠信宦官', 'h', 2],
  ['shaodi', '刘辩', 2, 1, 5, 4, 30, 176, 190, 189, 'han', 'lingdi', undefined, '灵帝长子，即位五月而废', 'h', 2],
  ['hejin', '何进', 7, 6, 4, 7, 10, 140, 189, 184, 'han', undefined, undefined, '大将军，外戚', 'h', 3],
  ['hemiao', '何苗', 7, 7, 4, 5, 10, 145, 189, 184, 'han', undefined, undefined, '车骑将军，何进之弟', 'h', 1],
  ['huangfusong', '皇甫嵩', 18, 13, 14, 14, 25, 133, 195, 184, 'han', undefined, ['奇谋', '忠义'], '长社火攻、广宗破张梁', 'h', 3],
  ['zhujun', '朱儁', 16, 14, 11, 12, 20, 133, 195, 184, 'han', undefined, ['勇猛'], '破宛城黄巾', 'h', 3],
  ['luzhi', '卢植', 15, 9, 14, 16, 25, 139, 192, 184, 'han', undefined, ['善守', '忠义'], '海内大儒，刘备、公孙瓒之师', 'h', 3],
  ['wangyun', '王允', 6, 3, 16, 15, 10, 137, 192, 184, 'han', undefined, ['奇谋'], '豫州刺史，后定计诛董卓', 'h', 4],
  ['yangbiao', '杨彪', 3, 2, 12, 15, 15, 142, 225, 184, 'han', undefined, ['治世'], '弘农杨氏，四世三公', 'h', 2],
  ['caiyong', '蔡邕', 2, 1, 13, 14, 10, 133, 192, 184, 'free:wujun', undefined, undefined, '流亡江海十余年', 'h', 2],
  ['zhangrang', '张让', 3, 2, 12, 8, 0, 135, 189, 184, 'han', undefined, ['野心'], '十常侍之首', 'h', 3],
  ['zhaozhong', '赵忠', 3, 2, 9, 7, 0, 135, 189, 184, 'han', undefined, undefined, '十常侍', 'h', 2],
  ['jianshuo', '蹇硕', 9, 8, 7, 5, 0, 145, 189, 184, 'han', undefined, undefined, '西园上军校尉', 'j', 2],
  ['zhangwen', '张温', 11, 7, 10, 12, 10, 133, 191, 184, 'han', undefined, undefined, '司空，督军讨凉州', 'j', 1],
  ['fuxie', '傅燮', 12, 11, 12, 12, 30, 140, 187, 184, 'han', undefined, ['忠义'], '死守汉阳', 'h', 0],
  ['gaixun', '盖勋', 11, 9, 12, 13, 25, 141, 191, 184, 'han', undefined, ['忠义'], '曾当面斥责董卓', 'h', 0],
  ['zoujing', '邹靖', 10, 10, 6, 6, 10, 145, 195, 184, 'han', undefined, undefined, '校尉，刘备从其讨黄巾', 'j', 2],
  ['dingyuan', '丁原', 13, 13, 6, 7, 10, 145, 189, 184, 'han', undefined, ['骑将'], '并州名将，吕布义父', 'j', 3],
  ['lvbu', '吕布', 16, 20, 6, 3, -20, 161, 198, 184, 'han', undefined, ['勇猛', '骑将', '野心'], '时语称“人中有吕布，马中有赤兔”', 'z', 5],
  ['gaoshun', '高顺', 15, 15, 8, 7, 20, 165, 198, 184, 'han', undefined, ['善守', '忠义'], '陷阵营所向无前', 'j', 3],
  ['zhangyang', '张杨', 12, 12, 7, 9, 10, 155, 198, 184, 'han', undefined, ['仁德'], '并州武猛从事，性仁和', 'z', 2],
  ['liuyan', '刘焉', 9, 5, 14, 15, 0, 135, 194, 184, 'han', undefined, ['野心'], '汉室宗亲，倡议废史立牧', 'z', 2],
  ['liuyu', '刘虞', 6, 3, 12, 17, 20, 140, 193, 184, 'han', undefined, ['仁德'], '汉室宗亲，以恩信抚乌桓', 'h', 2],
  ['taoqian', '陶谦', 11, 8, 10, 12, 0, 132, 194, 184, 'han', undefined, undefined, '后为徐州刺史', 'z', 3],
  ['yuanshu', '袁术', 13, 10, 9, 9, 0, 155, 199, 184, 'han', undefined, ['骄傲', '野心'], '袁绍从弟，虎贲中郎将', 'z', 4],
  ['kongrong', '孔融', 3, 2, 14, 12, 10, 153, 208, 184, 'han', undefined, undefined, '孔子二十世孙', 'h', 4],
  ['liudai', '刘岱', 9, 7, 9, 10, 5, 150, 192, 184, 'han', undefined, undefined, '后为兖州刺史', 'j', 1],
  ['liuyao', '刘繇', 8, 6, 9, 11, 10, 156, 197, 184, 'han', undefined, undefined, '刘岱之弟，后为扬州刺史', 'z', 2],
  ['hanfu', '韩馥', 6, 4, 7, 10, 5, 140, 191, 184, 'han', undefined, undefined, '御史中丞，后为冀州牧', 'j', 2],
  ['zhangmiao', '张邈', 9, 7, 9, 11, 10, 145, 195, 184, 'han', undefined, ['仁德'], '八厨之一，以侠闻', 'f', 2],
  ['zhangchao', '张超', 9, 7, 8, 10, 15, 150, 195, 184, 'han', undefined, undefined, '张邈之弟', 'j', 1],
  ['qiaomao', '桥瑁', 8, 6, 9, 11, 10, 145, 191, 184, 'han', undefined, undefined, '后为东郡太守', 'j', 1],
  ['yuanyi', '袁遗', 7, 4, 12, 12, 10, 150, 192, 184, 'han', undefined, undefined, '袁绍从兄，长大而好学', 'j', 1],
  ['baoxin', '鲍信', 13, 11, 12, 11, 15, 152, 192, 184, 'han', undefined, ['仁德'], '早识曹操', 'j', 1],
  ['wangkuang', '王匡', 10, 9, 7, 7, 5, 150, 191, 184, 'han', undefined, undefined, '后为河内太守', 'j', 2],
  ['kongzhou', '孔伷', 3, 2, 11, 10, 5, 150, 191, 184, 'han', undefined, undefined, '善清谈，时称“嘘枯吹生”', 'j', 1],
  ['liuchong', '刘宠', 13, 13, 7, 10, 10, 145, 197, 184, 'han', undefined, ['善守'], '陈王，善弩射', 'h', 0],
  ['zanghong', '臧洪', 12, 9, 12, 12, 25, 160, 195, 184, 'han', undefined, ['忠义'], '酸枣登坛歃血的盟主司仪', 'z', 1],
  ['weizi', '卫兹', 6, 4, 10, 12, 15, 150, 190, 184, 'free:chenliu', undefined, undefined, '倾家资助曹操起兵', 'j', 2],
  // —— 黄巾 ——
  ['zhangjiao', '张角', 12, 7, 15, 13, 30, 140, 184, 172, 'huangjin', undefined, ['仁德'], '天公将军，以符水治病传太平道', 'j', 4],
  ['zhangbao', '张宝', 9, 8, 12, 6, 30, 145, 184, 172, 'huangjin', undefined, ['奇谋'], '地公将军', 'j', 3],
  ['zhangliang', '张梁', 11, 12, 6, 5, 30, 146, 184, 172, 'huangjin', undefined, ['勇猛'], '人公将军', 'j', 3],
  ['bocai', '波才', 12, 11, 6, 5, 20, 150, 184, 180, 'huangjin', undefined, undefined, '颍川黄巾渠帅', 'j', 1],
  ['zhangmancheng', '张曼成', 12, 11, 6, 5, 20, 150, 184, 180, 'huangjin', undefined, undefined, '南阳黄巾“神上使”', 'j', 1],
  ['zhaohong', '赵弘', 10, 10, 4, 4, 20, 155, 184, 180, 'huangjin', undefined, undefined, '南阳黄巾', 'j', 1],
  ['hanzhong', '韩忠', 10, 10, 5, 4, 20, 155, 184, 180, 'huangjin', undefined, undefined, '南阳黄巾', 'j', 1],
  ['sunzhong', '孙仲', 9, 10, 4, 4, 20, 155, 184, 180, 'huangjin', undefined, undefined, '南阳黄巾', 'j', 1],
  ['pengtuo', '彭脱', 9, 9, 4, 4, 20, 150, 184, 180, 'huangjin', undefined, undefined, '汝南黄巾', 'j', 0],
  ['buji', '卜己', 10, 10, 4, 4, 20, 150, 184, 180, 'huangjin', undefined, undefined, '东郡黄巾', 'j', 0],
  ['chengyuanzhi', '程远志', 9, 12, 2, 2, 20, 150, 184, 180, 'huangjin', undefined, undefined, '据《三国演义》，率军犯涿郡，为关羽所斩', 'y', 2],
  ['dengmao', '邓茂', 8, 11, 2, 2, 20, 155, 184, 180, 'huangjin', undefined, undefined, '据《三国演义》，为程远志副将，死于张飞之手', 'y', 2],
  ['guanhai', '管亥', 11, 14, 3, 3, 15, 155, 195, 180, 'huangjin', undefined, ['勇猛'], '青州黄巾，曾围孔融', 'j', 2],
  ['peiyuanshao', '裴元绍', 8, 11, 3, 3, 15, 160, 200, 180, 'huangjin', undefined, undefined, '据《三国演义》，为黄巾余党，占山为寇', 'y', 2],
  ['zhoucang', '周仓', 11, 16, 4, 3, 30, 165, 219, 180, 'huangjin', undefined, ['忠义'], '据《三国演义》，为关羽执刀', 'y', 3],
  ['heyi', '何仪', 9, 10, 4, 4, 10, 155, 196, 180, 'huangjin', undefined, undefined, '汝南、颍川黄巾', 'j', 1],
  ['huangshao', '黄邵', 8, 10, 4, 4, 10, 155, 196, 180, 'huangjin', undefined, undefined, '汝南、颍川黄巾', 'j', 1],
  ['heman', '何曼', 9, 13, 2, 2, 10, 160, 196, 180, 'huangjin', undefined, ['勇猛'], '据《三国演义》，号“截天夜叉”', 'j', 2],
  ['liupi', '刘辟', 9, 10, 4, 4, 15, 160, 201, 180, 'huangjin', undefined, undefined, '汝南黄巾，后从刘备', 'j', 2],
  ['gongdu', '龚都', 8, 10, 4, 4, 15, 160, 201, 180, 'huangjin', undefined, undefined, '汝南黄巾，后从刘备', 'j', 2],
  ['suigu', '眭固', 10, 11, 5, 4, 5, 160, 199, 184, 'zhangyan', undefined, undefined, '黑山别帅', 'j', 1],
  // —— 董卓与凉州 ——
  ['dongzhuo', '董卓', 15, 17, 9, 8, 0, 139, 192, 170, 'dong', undefined, ['骑将', '野心'], '凉州豪强，后专擅朝政', 'z', 5],
  ['lijue', '李傕', 13, 13, 7, 4, 0, 150, 198, 184, 'dong', undefined, ['野心'], '董卓部曲校尉', 'f', 3],
  ['guosi', '郭汜', 12, 13, 5, 3, 0, 150, 197, 184, 'dong', undefined, undefined, '董卓部曲校尉', 'f', 3],
  ['zhangjiz', '张济', 13, 12, 8, 7, 10, 150, 196, 184, 'dong', undefined, undefined, '张绣族叔', 'j', 2],
  ['fanchou', '樊稠', 12, 14, 5, 4, 0, 150, 195, 184, 'dong', undefined, ['勇猛'], '', 'j', 2],
  ['niufu', '牛辅', 10, 10, 5, 4, 10, 150, 192, 184, 'dong', undefined, undefined, '董卓之婿', 'j', 1],
  ['dongmin', '董旻', 8, 8, 5, 5, 20, 145, 192, 184, 'dong', undefined, undefined, '董卓之弟', 'j', 1],
  ['huzhen', '胡轸', 10, 11, 4, 3, 5, 150, 192, 184, 'dong', undefined, undefined, '凉州大人', 'j', 1],
  ['xurong', '徐荣', 15, 13, 10, 7, 10, 150, 192, 189, 'dong', undefined, undefined, '汴水败曹操、梁东败孙坚', 'j', 1],
  ['huaxiong', '华雄', 13, 16, 5, 4, 10, 155, 191, 189, 'dong', undefined, ['勇猛'], '董卓都督；《三国演义》记其为关羽所斩', 'j', 4],
  ['liru', '李儒', 6, 3, 15, 9, 15, 150, 200, 189, 'dong', undefined, ['奇谋'], '董卓谋主，鸩杀少帝', 'j', 4],
  ['lisu', '李肃', 9, 10, 10, 6, 0, 155, 192, 189, 'dong', undefined, undefined, '与吕布同郡，说其归附董卓', 'j', 2],
  ['duanwei', '段煨', 12, 11, 10, 13, 10, 145, 209, 189, 'dong', undefined, ['屯田'], '屯华阴，勤农桑', 'j', 1],
  ['weixu', '魏续', 9, 10, 4, 3, 0, 160, 210, 189, 'dong', undefined, undefined, '吕布部将', 'j', 2],
  ['songxian', '宋宪', 9, 11, 3, 3, 0, 160, 210, 189, 'dong', undefined, undefined, '吕布部将', 'j', 2],
  ['houcheng', '侯成', 9, 10, 4, 4, 0, 160, 210, 189, 'dong', undefined, undefined, '吕布部将', 'j', 2],
  ['beigongboyu', '北宫伯玉', 12, 13, 5, 4, 0, 145, 186, 184, 'free:huangzhong', undefined, ['骑将'], '湟中义从胡首领', 'j', 0],
  ['bianzhang', '边章', 11, 9, 11, 10, 0, 140, 186, 184, 'free:jincheng', undefined, undefined, '凉州名士，被劫为帅', 'j', 1],
  ['wangguo', '王国', 11, 10, 7, 6, 0, 145, 189, 186, 'hansui', undefined, undefined, '汉阳人，自号合众将军', 'j', 0],
  ['songjian', '宋建', 10, 10, 6, 6, 0, 150, 214, 184, 'free:fuhan', undefined, ['野心'], '河首平汉王', 'j', 1],
  ['yangfeng', '杨奉', 11, 12, 6, 5, -5, 155, 197, 188, 'baibo', undefined, undefined, '白波帅', 'j', 2],
  ['hanxian', '韩暹', 10, 11, 4, 4, -5, 155, 197, 188, 'baibo', undefined, undefined, '白波帅', 'j', 1],
  ['guotai', '郭太', 11, 11, 5, 5, 10, 150, 191, 188, 'baibo', undefined, undefined, '起于西河白波谷', 'j', 0],
  // —— 河北、辽东 ——
  ['gongsunzan', '公孙瓒', 16, 16, 8, 7, 0, 153, 199, 175, 'gongsunzan', undefined, ['骑将', '骄傲'], '白马将军', 'z', 4],
  ['gongsunyue', '公孙越', 11, 11, 5, 5, 25, 155, 191, 184, 'gongsunzan', undefined, undefined, '公孙瓒从弟', 'j', 1],
  ['gongsunfan', '公孙范', 11, 10, 5, 5, 25, 158, 200, 184, 'gongsunzan', undefined, undefined, '公孙瓒从弟', 'j', 1],
  ['gongsunxu', '公孙续', 10, 10, 5, 5, 25, 176, 199, 192, 'gongsunzan', 'gongsunzan', undefined, '公孙瓒之子', 'j', 1],
  ['tiankai', '田楷', 12, 11, 7, 7, 15, 155, 200, 184, 'gongsunzan', undefined, undefined, '后为青州刺史', 'j', 1],
  ['yangangz', '严纲', 12, 12, 5, 4, 10, 155, 191, 184, 'gongsunzan', undefined, undefined, '界桥之战为麴义所斩', 'j', 2],
  ['shanjing', '单经', 11, 11, 5, 5, 10, 155, 196, 184, 'gongsunzan', undefined, undefined, '', 'j', 1],
  ['guanjing', '关靖', 6, 4, 11, 9, 15, 155, 199, 188, 'gongsunzan', undefined, undefined, '公孙瓒长史', 'j', 1],
  ['xianyufu', '鲜于辅', 11, 10, 8, 9, 10, 160, 225, 188, 'liuyu', undefined, undefined, '刘虞从事，后归曹操', 'j', 0],
  ['xianyuyin', '鲜于银', 10, 10, 6, 6, 10, 160, 200, 188, 'liuyu', undefined, undefined, '', 'j', 0],
  ['yanrou', '阎柔', 13, 12, 9, 10, 10, 165, 230, 188, 'liuyu', undefined, ['骑将'], '少没乌桓，为胡人所信', 'j', 0],
  ['tianchou', '田畴', 9, 7, 15, 14, 20, 169, 214, 190, 'liuyu', undefined, ['奇谋'], '隐居徐无山，熟知卢龙故道', 'z', 1],
  ['quyi', '麴义', 14, 15, 8, 5, -10, 160, 194, 188, 'hanfu', undefined, ['骄傲'], '以先登死士于界桥破白马义从', 'j', 1],
  ['gengwu', '耿武', 6, 5, 9, 9, 25, 150, 191, 188, 'hanfu', undefined, ['忠义'], '韩馥长史', 'j', 1],
  ['minchun', '闵纯', 5, 4, 9, 9, 25, 150, 191, 188, 'hanfu', undefined, ['忠义'], '韩馥别驾', 'j', 1],
  ['panfeng', '潘凤', 10, 12, 3, 2, 10, 155, 190, 188, 'hanfu', undefined, undefined, '据《三国演义》，为冀州上将，死于华雄之手', 'y', 3],
  ['xunchen', '荀谌', 4, 2, 15, 12, 10, 160, 205, 189, 'yuan', undefined, undefined, '荀彧之兄', 'j', 1],
  ['xinping', '辛评', 5, 3, 13, 12, 15, 160, 204, 189, 'hanfu', undefined, undefined, '', 'j', 1],
  ['xinpi', '辛毗', 6, 4, 15, 14, 10, 170, 235, 190, 'hanfu', undefined, undefined, '后归曹魏，以直谏闻', 'z', 1],
  ['zhuling', '朱灵', 13, 12, 8, 7, 10, 165, 225, 190, 'yuan', undefined, undefined, '后从曹操', 'f', 1],
  // —— 曹、孙、袁术诸部 ——
  ['dianwei', '典韦', 13, 19, 4, 3, 30, 160, 197, 191, 'cao', undefined, ['勇猛', '忠义'], '古之恶来', 'z', 4],
  ['caochun', '曹纯', 12, 12, 8, 9, 30, 170, 210, 190, 'cao', undefined, ['骑将'], '统虎豹骑', 'f', 1],
  ['zaozhi', '枣祗', 5, 3, 12, 15, 15, 155, 200, 190, 'cao', undefined, ['屯田'], '首倡屯田', 'j', 1],
  ['xizhicai', '戏志才', 4, 2, 16, 11, 15, 160, 196, 190, 'cao', undefined, ['奇谋'], '曹操早期谋主', 'j', 1],
  ['maojie', '毛玠', 5, 3, 13, 15, 15, 160, 216, 192, 'cao', undefined, ['治世'], '奉天子以令不臣', 'z', 1],
  ['hanhao', '韩浩', 12, 11, 9, 10, 15, 160, 215, 189, 'free:henei', undefined, ['屯田'], '与枣祗共建屯田', 'j', 1],
  ['chengong', '陈宫', 11, 5, 16, 12, 0, 160, 198, 190, 'cao', undefined, ['奇谋'], '刚直烈壮，后从吕布', 'j', 4],
  ['sunjian', '孙坚', 17, 18, 11, 9, 0, 155, 191, 172, 'sunce', undefined, ['勇猛'], '江东猛虎', 'z', 4],
  ['sunjing', '孙静', 9, 8, 10, 12, 25, 160, 220, 190, 'sunce', undefined, undefined, '孙坚季弟', 'z', 1],
  ['sunben', '孙贲', 12, 11, 8, 10, 20, 165, 210, 184, 'sunce', undefined, undefined, '孙坚兄子', 'z', 1],
  ['wujing', '吴景', 11, 10, 8, 10, 20, 155, 203, 188, 'sunce', undefined, undefined, '孙坚妻弟', 'f', 1],
  ['zhuzhi', '朱治', 13, 10, 11, 13, 20, 156, 224, 184, 'sunce', undefined, ['治世'], '', 'z', 1],
  ['zumao', '祖茂', 11, 13, 5, 4, 30, 155, 191, 184, 'sunce', undefined, ['忠义'], '代孙坚戴赤帻诱敌', 'j', 3],
  ['jiling', '纪灵', 13, 15, 7, 6, 20, 155, 199, 189, 'yuanshu', undefined, ['勇猛'], '袁术大将', 'j', 3],
  ['zhangxun', '张勋', 12, 11, 6, 6, 15, 155, 199, 189, 'yuanshu', undefined, undefined, '', 'j', 1],
  ['qiaorui', '桥蕤', 11, 11, 5, 5, 15, 155, 197, 189, 'yuanshu', undefined, undefined, '', 'j', 1],
  ['yanxiang', '阎象', 4, 3, 13, 12, 15, 155, 199, 189, 'yuanshu', undefined, undefined, '谏阻袁术称帝', 'j', 1],
  ['yanghong', '杨弘', 5, 3, 12, 11, 15, 155, 199, 189, 'yuanshu', undefined, undefined, '袁术长史', 'j', 1],
  ['leibo', '雷薄', 10, 11, 4, 4, 5, 160, 200, 189, 'yuanshu', undefined, undefined, '', 'j', 1],
  ['chenlan', '陈兰', 10, 11, 4, 4, 5, 160, 209, 189, 'yuanshu', undefined, undefined, '', 'j', 1],
  ['liuxunz', '刘勋', 10, 9, 7, 8, 5, 160, 220, 189, 'yuanshu', undefined, undefined, '后为庐江太守', 'j', 1],
  // —— 荆、益、徐 ——
  ['zhangyun', '张允', 9, 8, 7, 7, 10, 165, 210, 190, 'liubiao', undefined, ['水战'], '刘表外甥', 'j', 2],
  ['hansong', '韩嵩', 4, 3, 12, 14, 10, 150, 210, 190, 'liubiao', undefined, undefined, '', 'j', 1],
  ['zhaowei', '赵韪', 11, 9, 9, 10, 0, 150, 201, 188, 'liuzhang', undefined, ['野心'], '刘焉旧部，后起兵攻刘璋', 'j', 1],
  ['zhangxiuz', '张修', 9, 8, 10, 9, 0, 155, 191, 188, 'liuzhang', undefined, undefined, '五斗米道别帅', 'j', 1],
  ['wuban', '吴班', 11, 11, 7, 7, 15, 170, 232, 188, 'liuzhang', undefined, undefined, '吴懿族弟', 'j', 1],
  ['caobao', '曹豹', 9, 10, 4, 5, 10, 150, 196, 188, 'taoqian', undefined, undefined, '陶谦部将', 'j', 2],
  ['chengui', '陈珪', 5, 3, 14, 13, 10, 140, 199, 188, 'taoqian', undefined, ['奇谋'], '陈登之父', 'j', 2],
  ['zerong', '笮融', 8, 8, 7, 5, -10, 155, 195, 188, 'taoqian', undefined, ['野心'], '大起浮屠祠', 'j', 1],
  ['wudun', '吴敦', 9, 11, 4, 4, 15, 160, 220, 188, 'taoqian', undefined, undefined, '泰山诸将', 'j', 1],
  ['yinli', '尹礼', 9, 10, 4, 4, 15, 160, 220, 188, 'taoqian', undefined, undefined, '泰山诸将', 'j', 1],
  ['tianyu', '田豫', 14, 11, 12, 13, 15, 171, 252, 191, 'liubei', undefined, ['善守'], '少从刘备，后镇北疆', 'z', 1],
  ['chendao', '陈到', 13, 13, 8, 7, 25, 170, 232, 194, 'liubei', undefined, ['忠义'], '白毦兵统领', 'j', 1],
  // —— 塞外诸族 ——
  ['qiangqu', '羌渠', 11, 12, 6, 6, 0, 140, 188, 179, 'xiongnu', undefined, ['骑将'], '南匈奴单于', 'j', 0],
  ['yufuluo', '於夫罗', 12, 13, 6, 6, 0, 155, 195, 180, 'xiongnu', 'qiangqu', ['骑将'], '羌渠之子', 'j', 1],
  ['helian', '和连', 11, 12, 5, 4, 0, 150, 186, 181, 'xianbei', undefined, ['骑将'], '檀石槐之子', 'j', 0],
  ['kuitou', '魁头', 11, 12, 5, 5, 0, 155, 195, 181, 'xianbei', undefined, ['骑将'], '和连兄子', 'j', 0],
  ['budugen', '步度根', 13, 14, 6, 6, 0, 162, 233, 184, 'xianbei', undefined, ['骑将'], '魁头之弟', 'j', 1],
  ['suli', '素利', 11, 12, 5, 5, 0, 160, 230, 184, 'xianbei', undefined, ['骑将'], '东部鲜卑大人', 'j', 0],
  ['qiuliju', '丘力居', 13, 13, 7, 6, 0, 140, 193, 175, 'wuhuan', undefined, ['骑将'], '辽西乌桓大人', 'j', 0],
  ['loupan', '楼班', 9, 10, 4, 4, 15, 178, 207, 194, 'wuhuan', 'qiuliju', undefined, '丘力居之子', 'j', 1],
  ['nanlou', '难楼', 11, 12, 5, 5, 0, 145, 207, 175, 'wuhuan', undefined, ['骑将'], '上谷乌桓大人', 'j', 0],
  ['supuyan', '苏仆延', 11, 12, 6, 5, 0, 150, 207, 175, 'wuhuan', undefined, ['骑将'], '辽东属国乌桓大人', 'j', 0],
  ['wuyan', '乌延', 10, 11, 5, 4, 0, 150, 207, 175, 'wuhuan', undefined, ['骑将'], '右北平乌桓大人', 'j', 0],
  // —— 南中（南蛮） ——
  ['mengyou', '孟优', 10, 13, 5, 4, 30, 180, 240, 200, 'nanman', undefined, undefined, '据《三国演义》，为孟获之弟', 'y', 3],
  ['zhurong', '祝融夫人', 12, 15, 6, 4, 30, 180, 245, 200, 'nanman', undefined, ['勇猛'], '据《三国演义》，为孟获之妻，善飞刀', 'y', 4],
  ['dailai', '带来洞主', 10, 12, 5, 4, 20, 185, 245, 205, 'nanman', undefined, undefined, '据《三国演义》，为祝融之弟', 'y', 2],
  ['wutugu', '兀突骨', 12, 17, 3, 2, 10, 170, 225, 200, 'nanman', undefined, ['勇猛'], '据《三国演义》，为乌戈国主，统藤甲兵', 'y', 3],
  ['mulu', '木鹿大王', 11, 13, 8, 3, 10, 170, 225, 200, 'nanman', undefined, undefined, '据《三国演义》，能驱使虎豹豺狼', 'y', 2],
  ['duosi', '朵思大王', 9, 10, 9, 4, 10, 170, 225, 200, 'nanman', undefined, ['善守'], '据《三国演义》，为秃龙洞主，据守毒泉', 'y', 2],
  ['yongkai', '雍闿', 11, 10, 9, 9, -10, 180, 225, 210, 'free:yizhou', undefined, ['野心'], '益州郡大姓', 'j', 2],
  ['gaoding', '高定', 11, 12, 6, 6, -5, 180, 225, 210, 'free:yuexi', undefined, undefined, '越巂夷王', 'j', 2],
  ['zhubao', '朱褒', 10, 9, 6, 7, -10, 180, 225, 210, 'free:zangke', undefined, undefined, '牂柯太守', 'j', 1],
  // —— v0.7：190–200 年事件里的人物 ——
  // 貂蝉只在“连环计”事件里登场（登场年设为 999，不会自然出现）
  ['diaochan', '貂蝉', 2, 1, 16, 9, 10, 176, 235, 999, '', undefined, undefined, '据《三国演义》，为司徒王允府中歌伎，以连环计离间董卓、吕布', 'y', 4],
  ['caoang', '曹昂', 9, 9, 8, 9, 25, 177, 197, 192, 'cao', 'caocao', ['忠义'], '曹操长子，宛城让马救父而死', 'f', 2],
  ['dongcheng', '董承', 9, 8, 8, 7, 15, 150, 200, 195, 'cao', undefined, ['忠义'], '车骑将军，称受衣带诏', 'j', 3],
  ...TREE_HAN,
];

/**
 * 已有人物在 184、190 年开局时的登场年与去向（200 年开局沿用原表）。
 * 去向：势力 id；“free:郡县”表示在野于该地；省略则随父亲。
 */
export const EARLY_DEBUT: Record<string, [number, string]> = {
  xunyu: [191, 'cao'], xunyou: [189, 'han'], guojia: [191, 'cao'], jiaxu: [189, 'dong'], chengyu: [184, 'free:dongjun'],
  zhangliao: [185, 'han'], xuhuang: [192, 'free:hedong'], yujin: [184, 'han'], yuejin: [189, 'cao'], caoren: [189, 'cao'],
  xiahoudun: [189, 'cao'], xiahouyuan: [189, 'cao'], caohong: [189, 'cao'], lidian: [194, 'cao'], xuchu: [197, 'cao'],
  manchong: [194, 'cao'], zhongyao: [184, 'han'], zhangxiu: [184, 'dong'], chendeng: [190, 'taoqian'],
  yanliang: [189, 'yuan'], wenchou: [189, 'yuan'], zhanghe: [184, 'han'], gaolan: [189, 'hanfu'], chunyuqiong: [184, 'han'],
  tianfeng: [184, 'han'], jushou: [184, 'han'], shenpei: [189, 'hanfu'], guotu: [189, 'yuan'], fengji: [184, 'han'],
  chenlin: [184, 'han'], xuyou: [184, 'han'], gaogan: [189, 'yuan'], yuantan: [189, ''], yuanxi: [192, ''], yuanshang: [196, ''], jiangqi: [189, 'yuan'],
  caimao: [189, 'liubiao'], kuaiyue: [184, 'han'], huangzu: [189, 'liubiao'], wenpin: [189, 'liubiao'], liupan: [190, 'liubiao'],
  huangzhong: [189, 'liubiao'], sunce: [190, ''], sunquan: [196, ''], zhouyu: [192, 'sunce'], zhangzhao: [190, 'free:xiapi'],
  taishici: [190, 'free:donglai'], lusu: [195, 'sunce'], liuzhang: [184, ''], zhangren: [188, 'liuzhang'], yanyan: [188, 'liuzhang'],
  fazheng: [196, 'liuzhang'], huangquan: [195, 'liuzhang'], zhangsong: [190, 'liuzhang'], zhanglu: [188, 'liuzhang'], yanpu: [191, 'liuzhang'],
  yangang: [190, 'liuzhang'], yangren: [190, 'liuzhang'], mateng: [184, 'han'], machao: [192, ''], pangde: [188, 'mateng'],
  hansui: [184, 'free:jincheng'], chenggongying: [190, 'hansui'], yanxing: [190, 'hansui'], gongsundu: [184, 'han'], gongsunkang: [191, ''],
  liuyi: [190, 'gongsundu'], zangba: [188, 'taoqian'], sunguan: [188, 'taoqian'], changxi: [190, 'taoqian'], shixie: [184, 'han'],
  shiyi: [187, 'shixie'], liubao: [191, ''], duji: [195, 'free:jingzhao'], simalang: [189, 'free:henei'], guoyuan: [190, 'free:liaodong'],
  cuiyan: [190, 'free:qinghe'], huaxin: [184, 'han'], qianzhao: [190, 'free:zhuojun'], xushu: [190, 'free:yingchuan'], simayi: [199, 'free:henei'],
  zhaoyun: [191, 'gongsunzan'], sunqian: [194, 'liubei'], mizhu: [190, 'taoqian'], mifang: [190, 'taoqian'], guanping: [194, ''],
  weiyan: [195, 'liubiao'], chenqun: [194, 'liubei'], liuye: [196, 'free:jiujiang'], wanglang: [184, 'han'], zhangji: [191, 'free:pingyi'],
  lvmeng: [194, 'sunce'], zhanghong: [190, 'free:guangling'], yufan: [190, 'free:kuaiji'], zhoutai: [195, 'sunce'], jiangqin: [195, 'sunce'],
  lvfan: [192, 'sunce'], sunyi: [199, ''], zhugejin: [196, 'sunce'], xusheng: [196, 'sunce'], panzhang: [196, 'sunce'], ganning: [190, 'liuzhang'],
  liuqi: [196, ''], yiji: [190, 'liubiao'], wangcan: [193, 'liubiao'], kuailiang: [189, 'liubiao'], liyan: [195, 'liubiao'], wuyi: [188, 'liuzhang'],
  mengda: [196, 'liuzhang'], pangxi: [188, 'liuzhang'], zhangwei: [188, 'liuzhang'], madai: [195, 'mateng'], maxiu: [195, ''], matie: [196, ''],
  gongsungong: [194, ''], shihui: [196, ''], qubei: [186, 'xiongnu'], kebineng: [200, 'xianbei'], huchuquan: [181, 'xiongnu'], tadun: [181, 'wuhuan'],
  jianyong: [184, 'liubei'], menghuo: [200, 'nanman'],
};

/** 已有人物需要补的父子关系（184 年开局才用得上的长辈） */
export const EARLY_FATHER: Record<string, string> = {
  sunce: 'sunjian', sunquan: 'sunjian', sunyi: 'sunjian', liuzhang: 'liuyan', huchuquan: 'qiangqu', liubao: 'yufuluo',
};

/** 已有人物的出处：[史, 演] */
export const PROV: Record<string, [Zz, number]> = {
  caocao: ['z', 5], xunyu: ['z', 4], xunyou: ['z', 3], guojia: ['z', 4], jiaxu: ['z', 4], chengyu: ['z', 3], guanyu: ['z', 5], zhangliao: ['z', 4],
  xuhuang: ['z', 3], yujin: ['z', 3], yuejin: ['z', 2], caoren: ['z', 3], xiahoudun: ['z', 4], xiahouyuan: ['z', 4], caohong: ['z', 3], lidian: ['z', 2],
  xuchu: ['z', 4], manchong: ['z', 2], zhongyao: ['z', 2], zhangxiu: ['z', 3], chendeng: ['f', 3], yuanshao: ['z', 5], yanliang: ['j', 4], wenchou: ['j', 4],
  zhanghe: ['z', 4], gaolan: ['j', 2], chunyuqiong: ['j', 2], tianfeng: ['f', 3], jushou: ['f', 3], shenpei: ['f', 3], guotu: ['j', 2], fengji: ['j', 2],
  chenlin: ['f', 2], xuyou: ['j', 3], gaogan: ['j', 2], yuanxi: ['j', 2], yuantan: ['f', 3], yuanshang: ['f', 3], jiangqi: ['j', 1], liubiao: ['z', 4],
  caimao: ['j', 3], kuaiyue: ['j', 2], huangzu: ['j', 3], wenpin: ['z', 2], liupan: ['j', 1], huangzhong: ['z', 5], sunce: ['z', 5], sunquan: ['z', 5],
  zhouyu: ['z', 5], zhangzhao: ['z', 3], chengpu: ['z', 3], huanggai: ['z', 4], taishici: ['z', 4], lusu: ['z', 4], liuzhang: ['z', 3], zhangren: ['j', 3],
  yanyan: ['j', 3], fazheng: ['z', 3], huangquan: ['z', 2], zhangsong: ['j', 3], zhanglu: ['z', 3], yanpu: ['j', 1], yangang: ['j', 1], yangren: ['j', 1],
  mateng: ['j', 4], machao: ['z', 5], pangde: ['z', 3], hansui: ['j', 3], chenggongying: ['j', 1], yanxing: ['j', 2], gongsundu: ['z', 1], gongsunkang: ['f', 1],
  liuyi: ['j', 1], zhangyan: ['z', 1], sunqing: ['j', 0], zangba: ['z', 2], sunguan: ['f', 1], changxi: ['j', 1], shixie: ['z', 1], shiyi: ['f', 1],
  tadun: ['j', 2], huchuquan: ['j', 1], liubao: ['j', 1], duji: ['z', 1], simalang: ['z', 1], guoyuan: ['z', 1], cuiyan: ['z', 1], huaxin: ['z', 2],
  qianzhao: ['z', 1], xushu: ['j', 4], simayi: ['h', 5],
  liubei: ['z', 5], zhangfei: ['z', 5], zhaoyun: ['z', 5], jianyong: ['z', 2], sunqian: ['z', 2], mizhu: ['z', 2], mifang: ['j', 2], guanping: ['j', 3],
  liufeng: ['z', 2], zhugeliang: ['z', 5], pangtong: ['z', 4], maliang: ['z', 3], masu: ['f', 3], liaohua: ['z', 3], jiangwan: ['z', 2], feiyi: ['z', 2],
  dongyun: ['z', 1], yangyi: ['z', 2], dengzhi: ['z', 2], wangping: ['z', 2], zhangni: ['z', 1], jiangwei: ['z', 4], liushan: ['z', 3], guanxing: ['f', 3],
  zhugezhan: ['f', 2], menghuo: ['j', 4], weiyan: ['z', 4], chenqun: ['z', 1], liuye: ['z', 2], wanglang: ['z', 2], zhangji: ['z', 1], caopi: ['z', 3],
  caozhen: ['z', 3], caoxiu: ['z', 2], caozhang: ['z', 2], xiahoushang: ['f', 1], jiangji: ['z', 1], caozhi: ['z', 3], guohuai: ['z', 2], xiahouba: ['f', 3],
  caorui: ['z', 2], haozhao: ['j', 3], dengai: ['z', 4], caoshuang: ['f', 3], simashi: ['h', 3], chentai: ['f', 1], simazhao: ['h', 3], guanqiujian: ['z', 2],
  zhugedan: ['z', 2], wenqin: ['j', 2], wangjun: ['h', 2], jiachong: ['h', 2], zhonghui: ['z', 4], yanghu: ['h', 3], duyu: ['h', 2], simayan: ['h', 3],
  lvmeng: ['z', 4], zhanghong: ['z', 1], yufan: ['z', 2], handang: ['z', 2], zhoutai: ['z', 3], jiangqin: ['z', 2], lvfan: ['z', 1], sunyi: ['f', 1],
  zhugejin: ['z', 3], xusheng: ['z', 3], panzhang: ['z', 3], zhuhuan: ['z', 1], zhuran: ['z', 2], buzhi: ['z', 1], luxun: ['z', 5], lingtong: ['z', 3],
  lvdai: ['z', 1], dingfeng: ['z', 3], quancong: ['z', 1], zhugeke: ['z', 3], sundeng: ['z', 1], sunhe: ['z', 1], lukang: ['f', 3], sunxiu: ['z', 2],
  sunliang: ['z', 2], sunhao: ['z', 3], ganning: ['z', 4], liuqi: ['j', 3], liucong: ['j', 2], yiji: ['z', 2], wangcan: ['z', 1], kuailiang: ['j', 2],
  liyan: ['z', 2], wuyi: ['j', 1], mengda: ['j', 3], pangxi: ['j', 1], liuxun: ['j', 1], zhangwei: ['j', 2], madai: ['j', 3], maxiu: ['j', 1], matie: ['j', 1],
  gongsungong: ['j', 1], gongsunyuan: ['f', 3], shihui: ['j', 1], qubei: ['j', 1], kebineng: ['f', 2],
};

export const ZZ_NAME: Record<Zz, string> = { z: '三国志有传', f: '附于他传', h: '后汉书/晋书有传', j: '散见史籍', y: '演义人物' };

/** 按评定规则检查一个人物的四项能力，返回不合规之处（空数组为合规） */
export function rubricCheck(stats: number[], zz: Zz, yy: number): string[] {
  const out: string[] = [];
  const top = Math.max(...stats);
  const cap = zz === 'y' ? 17 : zz === 'j' ? (yy >= 4 ? 19 : 18) : 20;
  if (top > cap) out.push(`最高项 ${top} 超过上限 ${cap}`);
  if (top >= 19 && !((zz !== 'j' && zz !== 'y' && yy >= 3) || yy >= 5 || (zz === 'j' && yy >= 4 && top <= 19))) out.push(`19 以上需要正史有传且演义常见`);
  if (yy >= 5 && top < 17) out.push('演义核心人物至少一项 17');
  return out;
}
