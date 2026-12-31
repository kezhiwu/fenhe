// 事件场面图：public/events/<代号>.webp，宽 1440。哪件事用哪张，都在这里登记；没登记的事件仍用人物立绘或城市图。
// 新图用 scripts/scene-import.py 导入（会更新 scenelist.ts）。
import { TRIBE } from '../../data/tribes';
import type { GameState } from '../../engine/core/types';
import { SCENE_IDS } from './scenelist';

type SceneId = (typeof SCENE_IDS)[number];
export const sceneUrl = (id: SceneId) => `events/${id}.webp`;

/** 名场面：主角已经画在图里，文字栏不再放立绘 */
const STORY: [SceneId, string[]][] = [
  ['huangjin', ['中平元年春', '两路告急', '官军大至', '黄巾复起']], ['hj_zhangjiao', ['大贤良师病逝', '张角病死']], ['hj_duyou', ['鞭督邮']],
  ['hj_luoyang', ['洛阳火起', '何进诛宦官', '宫中之变']], ['hj_dongzhuo', ['董卓进京']], ['hj_mengzhu', ['关东会盟', '初平元年春']],
  ['h_huaxiong', ['温酒斩华雄']], ['h_yangren', ['阳人之战']], ['h_sanying', ['三英战吕布']], ['h_qiandu', ['焚洛阳，迁长安']], ['h_yuxi', ['传国玉玺']], ['h_xianshan', ['岘山', '孙坚之死']],
  ['h_jieqiao', ['界桥', '界桥之战']], ['h_lianhuan', ['连环计']], ['h_sanrang', ['三让徐州']], ['h_jiebing', ['孙策借兵', '孙策渡江']], ['h_yingtianzi', ['奉迎天子', '迎天子都许', '袁绍迎天子', '天子东归']],
  ['h_yuanmen', ['辕门射戟']], ['h_wancheng', ['宛城', '宛城之变']], ['h_baimen', ['白门楼']], ['h_zhujiu', ['煮酒论英雄']], ['sunce_death', ['孙策遇刺']], ['guanyu_leave', ['关羽辞归']],
  ['xuyou_cao', ['许攸投曹']], ['wuchao', ['火烧乌巢']], ['xushu', ['徐庶辞行']], ['longzhong', ['三顾茅庐']], ['bailang', ['北征乌桓']], ['changban', ['长坂坡']], ['sunliu', ['舌战群儒', '孙刘联盟']],
  ['chibi', ['赤壁']], ['huarong', ['华容道']], ['sun_marry', ['东吴招亲', '孙刘联姻']], ['tongguan', ['潼关']], ['tongque', ['铜雀台']], ['xiaoyaojin', ['逍遥津']], ['dingjun', ['定军山']],
  ['shuiyan', ['水淹七军']], ['baiyi', ['白衣渡江']], ['yiling', ['火烧连营']], ['baidi', ['白帝托孤']], ['shanrang', ['汉帝禅让', '禅位于晋']], ['qibu', ['七步诗']], ['qiqin', ['七擒孟获']],
  ['chushi', ['出师表']], ['jieting', ['街亭']], ['kongcheng', ['空城计']], ['zhan_masu', ['挥泪斩马谡']], ['wuzhang', ['星落五丈原']], ['gaopingling', ['高平陵之变']], ['yinping', ['偷渡阴平']], ['louchuan', ['楼船伐吴']],
  ['lt_dayi', ['大疫']], ['locust', ['蝗灾']], ['harvest', ['岁大熟']], ['lt_shuihuan', ['河水决溢']], ['lt_rishi', ['日有食之']], ['gongshi', ['府库充盈']], ['lt_majun', ['巧思']], ['lt_zhulin', ['竹林']], ['ev_qiuxian', ['求贤令']],
  ['sm_zhu', ['蛮王请战', '五溪蛮王']], ['sm_duan', ['连营失火']], ['gl_wandu', ['束马悬车']], ['fx_wonv', ['倭女王遣使']], ['fx_qinlun', ['大秦商人']], ['fx_huanren', ['幻人']], ['fx_huseng', ['胡僧东来']],
  ['fx_chengxiang', ['称象']], ['fx_bosi', ['安息之亡']],
  ['h_puyang', ['吕布袭兖州', '定陶之战']], ['h_yijing', ['易京', '易京之战']],
  ['k_licui', ['李郭交兵', '李郭之乱']], ['k_caosong', ['曹嵩被害']], ['k_yuanshu', ['袁术之死']], ['k_zhangsong', ['张松献图']], ['k_amen', ['吴下阿蒙']], ['k_heishan', ['张燕降汉']], ['k_zhangchun', ['石门之战']], ['k_shiguan', ['史笔']], ['w_hezong', ['天下分裂']],
  ['k_guandu', ['建安五年春']], ['k_quyizhou', ['取益州']], ['k_xunyu', ['荀令君之死']], ['k_zhangfei', ['张飞']],
  // 海外：罗马
  ['r_paimai', ['一年五帝']], ['r_jiaodou', ['皇帝登竞技场', '除夕之谋']], ['r_yongli', ['多瑙军团拥立德西乌斯']], ['x_junying', ['莱茵军兵变', '六帝之年', '近卫军与亚历山大']], ['r_yuanlaoyuan', ['元老院的冷遇', '安东尼努斯敕令', '瓦勒良父子共治']],
  ['r_liangchuan', ['克里安德与粮荒', '陶里海盗', '罗马粮价']], ['r_sanfen', ['埃德萨之围']], ['r_nvwang', ['帝国三分']], ['x_xinjiao', ['拒绝献祭者']], ['x_duanqiao', ['奥伊乌姆']],
  ['r_bianjing', ['界墙的缺口']], ['r_changcheng', ['皇帝远征不列颠', '远戍不列颠的部众']], ['r_wenyi', ['安东尼瘟疫再起', '居普良瘟疫']], ['r_kaixuan', ['凯旋门的铭文']], ['w_zili_x', ['埃德萨的抉择']], ['x_qiannian', ['罗马建城千年']], ['x_zhaoze', ['阿布里图斯之战', '沼泽设伏']],
  ['x_linhui', ['阿勒曼尼联盟', '公爵的兵权']], ['x_binghe', ['人马具装', '高加索山口']],
  // 安息、波斯、阿拉伯
  ['r_taixifeng', ['泰西封旧创']], ['p_jiamian', ['苏伦家族的特权', '沙普尔受冠', '七大家族的抗议']], ['p_huoer', ['霍尔木兹甘之约']], ['x_shenghuo', ['圣火减弱']], ['w_zhengwei_x', ['安息两王并立']],
  ['x_daba', ['大坝预言', '水坝渗漏', '马里卜水坝开裂']], ['x_shacheng', ['罗马军逼近哈特拉', '哈特拉之围', '罗马军驻防哈特拉', '哈特拉的内应']],
  ['p_chaojin', ['安息末年']], ['x_shoulie', ['王室狩猎', '阿纳克之谋']], ['w_xiantu_x', ['居鲁士故土']], ['w_fuguo_x', ['安息王族仅存者']], ['x_puxie', ['突袭安条克']], ['x_moni', ['摩尼觐见']],
  ['x_ruxiang', ['神庙乳香短少', '香料驼队逾期']], ['x_duhai', ['阿克苏姆人渡海', '求援于阿克苏姆']], ['x_shibei', ['阿克苏姆巨碑']], ['x_kandake', ['独眼的坎达刻']],
  // 贵霜、天竺、南海
  ['k_zaoxiang', ['檀木佛像', '诸神钱币', '部派之争']], ['i_xiangzhen', ['阿毗罗将军', '七方联军来犯', '朱罗内争']], ['x_shiren', ['诗人来访']], ['x_rinan', ['象林之变', '古战湾', '日南边界']],
  ['k_shuiguan', ['贵霜征税', '萨珊代安息']], ['x_bodiao', ['亲魏大月氏王']], ['i_haigang', ['西方商船']], ['i_data', ['恒河大施会']], ['x_maji', ['商多牟罗的马祭']], ['x_zuixiang', ['战象失控']], ['x_guanchi', ['卡里卡拉石坝', '妙见湖大堤']], ['x_lunshi', ['龙树致书', '方广经典之争']],
  ['n_dachuan', ['范蔓受推举']], ['x_liuye', ['柳叶与混填']], ['x_xuanxiang', ['捕获白象']],
  // 海东
  ['w_gongli', ['倭国之乱']], ['w_dazhong', ['卑弥呼之死', '修筑大冢', '祭祀器台']], ['x_gounu', ['张政劝和', '黄幢与檄文']], ['x_chishuai', ['持衰']], ['g_yehu', ['延优与拔奇']], ['x_yibasu', ['举荐乙巴素']], ['x_shancheng', ['北部来犯']], ['x_zhuogu', ['灼骨占卜']], ['x_shiwei', ['遣使中国', '亲魏倭王', '带方郡的调停']], ['x_jitian', ['十月祭天', '苏涂']], ['x_tieting', ['铁铤贸易', '乐浪征铁']], ['x_fengyun', ['伐休占候']],
  // 草原、西域
  ['n_dongying', ['鲜卑部众西迁', '小昆弥来猎']], ['x_baizai', ['白灾']], ['x_saima', ['部族赛马']], ['x_liangshi', ['两国使者争先']], ['x_cansi', ['东国公主与蚕种']],
  // 远嫁
  ['hun_yuanjia', ['夫余请婚', '汉公主的琵琶']], ['hun_song', ['辽东宗女许婚']],
];
/** 谁都会碰到的事：图里的人不露脸，或是无名之人，文字栏另放当事人的立绘 */
const COMMON: [SceneId, string[]][] = [
  ['envoy', ['来使劝降', '姻亲求援', '姻亲来助', '委派：出使邻国']], ['sickbed', ['主公患病', '托孤', '托以州事', '刘表病逝', '袁绍病逝']],
  ['debate', ['战略之争', '部将不和', '宗室之议', '徙戎之议', '立嗣之争', '储位之争', '田丰进谏', '九品官人']], ['secret', ['密告', '截获密信', '主人起疑', '衣带诏', '大将军密信', '郭图进谗', '校事']],
  ['revolt', ['部下反叛', '边将拥兵', '连城而叛']], ['oath', ['结为义兄弟', '义兄请战', '义弟请战']], ['kj_ben', ['失去据点']], ['kj_xiang', ['乡里募兵']], ['ev_qiuxian', ['名士求见']], ['ev_tuntian', ['屯田许下', '济河论']],
  ['lt_xiang', ['受降']], ['lt_tongren', ['金人辞汉']], ['works', ['大役告成', '园中起土山']], ['lt_xiangrui', ['龙见井中']], ['lt_youlie', ['夜猎']], ['lt_yanbing', ['白骨蔽野']], ['lt_anle', ['归降之君']],
  ['tr_raid', ['边城告警']], ['tr_beg', ['荒年乞粮']], ['xy_shang', ['西域商胡', '关市命案']], ['sy_kun', ['丹阳山民']], ['qz_meng', ['赐支河曲之会']], ['fx_hanxue', ['天马来']], ['fx_wusun', ['昆弥请婚']],
  ['fx_huxue', ['敌使同至']], ['fx_yizhou', ['出海寻夷洲', '海外之洲']], ['fx_laichao', ['重译来朝']],
  ['k_quanjin', ['群臣劝进', '称帝']], ['k_lungong', ['论功行赏', '讨董论功']], ['hun_yiqin', ['他国求婚', '女儿成年']], ['r_kaoshang', ['军团要求赏金']],
  ['hun_neizhu', ['夫人进言', '为家人求官']], ['hun_guining', ['姻亲得子']], ['hun_shoucheng', ['夫人登城']], ['k_youxue', ['青年求学', '择师']], ['k_zhizi', ['遣子入侍']], ['k_ximin', ['实京师']],
  ['w_qingguo', ['大军压境']], ['w_zhengwei', ['拒赴国丧', '争立双方遣使']], ['w_quanchen', ['权臣控制宫禁', '权倾朝野']], ['w_zili', ['乘虚自立', '边远驻军之将']], ['w_fuguo', ['故国之思', '亡国之人']], ['w_xiantu', ['伐国之议']],
  // 包围网、内忧、大变局
  ['w_hezong', ['四邻结网', '邀入包围网', '诸侯将会盟', '邀赴诸侯之会', '诸侯会盟']], ['w_qingguo', ['各方传檄共讨', '盟主传檄出兵', '各方同时出兵']],
  ['envoy', ['各方要求割地', '各方请求罢兵', '双方相持日久', '小国请附', '小国请求归附', '受礼而不退盟', '招抚未成', '各方使者往来频繁']],
  ['debate', ['群臣议分封']], ['gongshi', ['远郡截留赋税']], ['w_zili', ['大将渐不可制', '边镇据地自立']], ['secret', ['宗亲外镇相结', '离间未成']],
];
/** 标题里带势力名、人名的 */
const LIKE: [SceneId, RegExp][] = [['hun_yiqin', /遣使求亲$/], ['wedding', /^(亲迎|纳室)$/], ['sickbed', /^(抱病视事|悼亡)$/], ['debate', /^(嫡庶之争|两将争功|席上失言)$/], ['secret', /^夜半叩门$/], ['envoy', /^故人来书$/], ['envoy', /(遣使请和|遣使结好|索地求和)$/], ['envoy', /^使归/], ['kj_ben', /来投$/],
  ['w_hezong', /^各方结网防/], ['w_qingguo', /^各方共讨/], ['envoy', /退出盟约$/], ['w_zili', /(据地自立|起兵抗命)$/], ['w_zhengwei', /(内争将起|分裂)$/], ['debate', /朝中生隙$/], ['k_quanjin', /(请承认尊号|群臣劝进|进称.)$/], ['tr_raid', /(合众南下|诸部合众|南下)$/]];

export const SCENE_OF: Record<string, { id: SceneId; bust: boolean }> = {};
for (const [id, names] of STORY) for (const n of names) SCENE_OF[n] = { id, bust: false };
for (const [id, names] of COMMON) for (const n of names) SCENE_OF[n] = { id, bust: true };

/** 横幅只截全图中间一条，这里记各图该截的高度（object-position 的百分数），免得切掉人头。没写的用 36 */
const FOCUS: Partial<Record<SceneId, number>> = {
  changban: 10, hj_dongzhuo: 8, h_yangren: 12, hj_mengzhu: 10, jieting: 14, shanrang: 10, zhan_masu: 16, h_xianshan: 14, gaopingling: 18, h_huaxiong: 12, lt_tongren: 3,
  sm_duan: 14, sm_zhu: 14, h_jiebing: 14, hj_duyou: 18, qiqin: 10, baidi: 18, dingjun: 18, h_sanying: 22, sunliu: 22, sunce_death: 24, tongguan: 20, xiaoyaojin: 24,
  shuiyan: 14, h_yuanmen: 20, huangjin: 14, h_baimen: 22, sun_marry: 22, h_wancheng: 24, chibi: 30, longzhong: 55, kj_xiang: 50, sickbed: 50, xuyou_cao: 30, wuzhang: 45,
  lt_rishi: 75, locust: 55, lt_yanbing: 50, hj_zhangjiao: 55, chushi: 45, lt_anle: 50, succession: 50, xushu: 25, yiling: 28, lt_shuihuan: 25, ev_tuntian: 55, h_yuxi: 45,
  h_jieqiao: 38, h_lianhuan: 22, yinping: 45, kongcheng: 22, works: 45, xy_shang: 55, fx_huxue: 40, oath: 45, huarong: 20, guanyu_leave: 42, bailang: 30, baiyi: 60,
  tr_beg: 50,
  h_puyang: 45, h_yijing: 30, hun_song: 55, hun_yiqin: 55, hun_yuanjia: 50, i_xiangzhen: 30, k_guandu: 38, k_lungong: 50, k_quanjin: 65, k_quyizhou: 60, k_xunyu: 62, k_zaoxiang: 38, k_zhangfei: 62,
  p_huoer: 35, r_jiaodou: 45, r_liangchuan: 30, r_nvwang: 55, r_paimai: 40, r_sanfen: 38, r_taixifeng: 35, r_yongli: 50, r_yuanlaoyuan: 55, w_fuguo: 38,
  w_gongli: 32, w_qingguo: 48, w_qingguo_q: 40, w_qingguo_x: 48, w_quanchen: 48, w_xiantu: 42, w_zhengwei: 55, w_zhengwei_x: 55, w_zili: 38, x_fengyun: 42,
  x_jitian: 55, x_junying: 52, x_rinan: 38, x_shenghuo: 35, x_shiwei: 48, x_tieting: 55, x_xinjiao: 62, x_zhuogu: 60,
  // 剩余一批
  g_yehu: 30, hun_guining: 41, hun_neizhu: 30, hun_shoucheng: 25, i_data: 54, i_haigang: 52, k_amen: 34, k_caosong: 49, k_heishan: 55, k_licui: 44, k_shiguan: 52, k_shuiguan: 60, k_ximin: 62, k_youxue: 44, k_yuanshu: 34, k_zhangchun: 38, k_zhangsong: 30, k_zhizi: 44, n_dachuan: 47, n_dongying: 70, p_chaojin: 55, p_jiamian: 41, r_bianjing: 70, r_changcheng: 67, r_kaixuan: 43, r_kaoshang: 30, r_wenyi: 44, w_dazhong: 57, w_fuguo_x: 46, w_hezong: 38, w_xiantu_x: 44, w_zili_x: 44, x_baizai: 55, x_binghe: 34, x_bodiao: 44, x_cansi: 48, x_chishuai: 38, x_daba: 14, x_duanqiao: 45, x_duhai: 55, x_gounu: 50, x_guanchi: 43, x_kandake: 37, x_liangshi: 58, x_linhui: 28, x_liuye: 41, x_lunshi: 50, x_maji: 44, x_moni: 52, x_puxie: 62, x_qiannian: 68, x_ruxiang: 52, x_saima: 57, x_shacheng: 55, x_shancheng: 30, x_shibei: 62, x_shiren: 34, x_shoulie: 41, x_xuanxiang: 52, x_yibasu: 65, x_zhaoze: 43, x_zuixiang: 28,
};

// —— 海外之国：汉家衣冠的图不能拿来画罗马宫廷，换成当地的；没有当地的就不用，退回自家都城的景 ——
type Swap = Partial<Record<SceneId, SceneId>>;
const WEST: Record<string, Swap> = {
  rome: { debate: 'r_yuanlaoyuan', w_zhengwei: 'w_zhengwei_x', w_zili: 'w_zili_x', revolt: 'r_yongli', w_quanchen: 'x_junying', k_lungong: 'r_kaixuan', lt_dayi: 'r_wenyi', tr_raid: 'r_bianjing', w_hezong: 'x_linhui' },
  pers: { w_zhengwei: 'w_zhengwei_x', w_xiantu: 'w_xiantu_x', w_fuguo: 'w_fuguo_x', debate: 'p_jiamian', k_lungong: 'p_jiamian', envoy: 'p_chaojin', lt_youlie: 'x_shoulie' }, arab: { w_zhengwei: 'w_zhengwei_x', w_xiantu: 'w_xiantu_x', w_fuguo: 'w_fuguo_x' }, kush: { w_zhengwei: 'w_zhengwei_x', w_xiantu: 'w_xiantu_x', w_fuguo: 'w_fuguo_x' },
  ind: { works: 'i_data', w_hezong: 'i_xiangzhen' }, tam: { works: 'x_guanchi', debate: 'x_shiren', w_hezong: 'i_xiangzhen' }, ger: { debate: 'x_linhui', w_quanchen: 'x_linhui', w_hezong: 'x_linhui' }, xi: { envoy: 'x_liangshi', w_hezong: 'x_liangshi' }, nan: {}, nomad: {},
};
/** 大军压境：看来的是谁家的兵 */
const HOST: Record<string, SceneId | null> = { nomad: 'w_qingguo_q', rome: 'w_qingguo_x', ind: 'i_xiangzhen', tam: 'i_xiangzhen', kush: 'i_xiangzhen', pers: null, arab: null, ger: null, xi: null, nan: 'n_dachuan', kor: 'x_shancheng', wa: 'x_gounu' };
/** 图上画的是具体的人和事，换谁看都一样；只有“谁都会碰到的事”才要按当地换 */
function local(st: GameState, id: SceneId, e: { title: string; data?: Record<string, string | number> }): SceneId | null {
  if (id === 'w_qingguo') { const T = TRIBE[String(e.data?.e)], k = T?.cult ?? (T?.kind === 'qi' ? 'nomad' : ''); return k in HOST ? HOST[k] : id; }
  if (id === 'wedding' && TRIBE[st.player]?.cult === undefined) { const w = st.chars.find((c) => c.id === e.data?.w); return w?.kinFac && TRIBE[w.kinFac]?.kind === 'qi' ? 'hun_yuanjia' : id; }
  const sw = WEST[TRIBE[st.player]?.cult ?? ''];
  return !sw ? id : sw[id] ?? (/^(lt_rishi|lt_xiangrui|locust|harvest|fx_|lt_dayi|r_|p_|x_|i_)/.test(id) ? id : null);
}

/** 这件事有没有场面图；bust 说要不要另放立绘。只有标题的大事也能查；给了 st 就按玩家是哪国人换图 */
export function eventScene(e: { title: string; options?: { label: string }[]; data?: Record<string, string | number> }, st?: GameState): { id: SceneId; bust: boolean; y: number } | undefined {
  const hit = SCENE_OF[e.title] ?? (e.options?.[0]?.label === '继承大业' ? { id: 'succession' as SceneId, bust: true } : undefined);
  const like = hit ? undefined : LIKE.find(([, r]) => r.test(e.title));
  const s = hit ?? (like && { id: like[0], bust: true });
  if (!s) return undefined;
  // 大疫是哪儿都有的事：罗马有罗马的画
  const id = st && (s.bust || s.id === 'lt_dayi') ? local(st, s.id, e) : s.id;
  return id ? { id, bust: s.bust, y: FOCUS[id] ?? 36 } : undefined;
}
