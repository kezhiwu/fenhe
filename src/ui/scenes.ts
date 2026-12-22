// 事件场面图：public/events/<代号>.webp，宽 1440。哪件事用哪张，都在这里登记；没登记的事件仍用人物立绘或城市图。
// 新图用 scripts/scene-import.py 导入（会更新 scenelist.ts）。
import { SCENE_IDS } from './scenelist';

export type SceneId = (typeof SCENE_IDS)[number];
export const sceneUrl = (id: SceneId) => `events/${id}.webp`;

/** 名场面：主角已经画在图里，文字栏不再放立绘 */
const STORY: [SceneId, string[]][] = [
  ['huangjin', ['中平元年春', '两路告急', '官军大至', '黄巾复起']], ['hj_zhangjiao', ['大贤良师病逝', '张角病死']], ['hj_duyou', ['鞭督邮']],
  ['hj_luoyang', ['洛阳火起', '何进诛宦官', '宫中之变']], ['hj_dongzhuo', ['董卓进京']], ['hj_mengzhu', ['关东会盟', '初平元年春']],
  ['h_huaxiong', ['温酒斩华雄']], ['h_yangren', ['阳人之战']], ['h_sanying', ['三英战吕布']], ['h_qiandu', ['焚洛阳，迁长安']], ['h_yuxi', ['传国玉玺']], ['h_xianshan', ['岘山', '孙坚之死']],
  ['h_jieqiao', ['界桥', '界桥之战']], ['h_lianhuan', ['连环计']], ['h_sanrang', ['三让徐州']], ['h_jiebing', ['孙策借兵', '孙策渡江']], ['h_yingtianzi', ['奉迎天子', '迎天子都许', '袁绍迎天子', '天子东归']],
  ['h_yuanmen', ['辕门射戟']], ['h_wancheng', ['宛城', '宛城之变']], ['h_baimen', ['白门楼']], ['h_zhujiu', ['煮酒论英雄']], ['sunce_death', ['孙策遇刺']], ['guanyu_leave', ['挂印封金']],
  ['xuyou_cao', ['许攸夜奔']], ['wuchao', ['火烧乌巢']], ['xushu', ['徐庶辞行']], ['longzhong', ['三顾茅庐']], ['bailang', ['北征乌桓']], ['changban', ['长坂坡']], ['sunliu', ['舌战群儒', '孙刘联盟']],
  ['chibi', ['赤壁']], ['huarong', ['华容道']], ['sun_marry', ['东吴招亲', '孙刘联姻']], ['tongguan', ['潼关']], ['tongque', ['铜雀台']], ['xiaoyaojin', ['逍遥津']], ['dingjun', ['定军山']],
  ['shuiyan', ['水淹七军']], ['baiyi', ['白衣渡江']], ['yiling', ['火烧连营']], ['baidi', ['白帝托孤']], ['shanrang', ['汉帝禅让', '禅位于晋']], ['qibu', ['七步诗']], ['qiqin', ['七擒孟获']],
  ['chushi', ['出师表']], ['jieting', ['街亭']], ['kongcheng', ['空城计']], ['zhan_masu', ['挥泪斩马谡']], ['wuzhang', ['星落五丈原']], ['gaopingling', ['高平陵之变']], ['yinping', ['偷渡阴平']], ['louchuan', ['王濬楼船']],
  ['lt_dayi', ['大疫']], ['locust', ['蝗灾']], ['harvest', ['岁大熟']], ['lt_shuihuan', ['河水决溢']], ['lt_rishi', ['日有食之']], ['gongshi', ['府库充盈']], ['lt_majun', ['巧思']], ['lt_zhulin', ['竹林']], ['ev_qiuxian', ['求贤令']],
  ['sm_zhu', ['蛮王请战', '五溪蛮王']], ['sm_duan', ['火光里的蛮王']], ['gl_wandu', ['束马悬车']], ['fx_wonv', ['倭女王遣使']], ['fx_qinlun', ['大秦贾人']], ['fx_huanren', ['幻人']], ['fx_huseng', ['胡僧东来']],
  ['fx_chengxiang', ['称象']], ['fx_bosi', ['安息之亡']],
];
/** 谁都会碰到的事：图里的人不露脸，或是无名之人，文字栏另放当事人的立绘 */
const COMMON: [SceneId, string[]][] = [
  ['envoy', ['来使劝降', '姻亲求援', '姻亲报德', '姻亲添丁', '出使的差事']], ['sickbed', ['主公染疾', '托孤', '托以州事', '刘表病逝', '袁绍病逝']],
  ['debate', ['廷前争策', '将相不和', '伐国之议', '宗室之议', '徙戎之议', '立嗣之争', '储位之争', '田丰进谏', '九品官人']], ['secret', ['密告', '截获密信', '枕边谗言', '衣带诏', '大将军的密信', '郭图之谮', '校事']],
  ['revolt', ['反目', '边将拥兵', '连城而叛']], ['oath', ['歃血为盟', '义兄请战', '义弟请战']], ['kj_ben', ['无家可归']], ['kj_xiang', ['乡里募兵']], ['ev_qiuxian', ['名士来谒']], ['ev_tuntian', ['屯田许下', '济河论']],
  ['lt_xiang', ['受降']], ['lt_tongren', ['金人辞汉']], ['works', ['大役告成', '园中起土山']], ['lt_xiangrui', ['龙见井中']], ['lt_youlie', ['夜猎']], ['lt_yanbing', ['白骨蔽野']], ['lt_anle', ['颇思故国否']],
  ['tr_raid', ['边城告警']], ['tr_beg', ['荒年乞粮']], ['xy_shang', ['西域商胡', '市上争讼']], ['sy_kun', ['丹阳山民']], ['qz_meng', ['赐支河曲之会']], ['fx_hanxue', ['天马来']], ['fx_wusun', ['昆弥请婚', '夫余请婚']],
  ['fx_huxue', ['虎穴']], ['fx_yizhou', ['浮海求夷洲', '亶洲']], ['fx_laichao', ['重译来朝']],
];
/** 标题里带势力名、人名的 */
const LIKE: [SceneId, RegExp][] = [['wedding', /遣使求亲$/], ['envoy', /(遣使请和|遣使结好|索地求和)$/], ['envoy', /^使归/], ['kj_ben', /来投$/]];

export const SCENE_OF: Record<string, { id: SceneId; bust: boolean }> = {};
for (const [id, names] of STORY) for (const n of names) SCENE_OF[n] = { id, bust: false };
for (const [id, names] of COMMON) for (const n of names) SCENE_OF[n] = { id, bust: true };

/** 主要人物靠右的图，取景往右挪一点（占图宽的比例） */
const SHIFT: Partial<Record<SceneId, number>> = {
  lt_rishi: .2, wuzhang: .15, lt_youlie: .12, lt_xiang: .12, locust: .1, lt_anle: .1, sunce_death: .08, h_zhujiu: .06, huarong: .06, chibi: .06, chushi: .06, louchuan: .06, h_sanying: .04, debate: .04, kj_xiang: .04, tongguan: .04, longzhong: .03, sun_marry: .03,
};

/** 这件事有没有场面图；bust 说要不要另放立绘。只有标题的大事也能查 */
export function eventScene(e: { title: string; options?: { label: string }[] }): { id: SceneId; bust: boolean; x: number } | undefined {
  const hit = SCENE_OF[e.title] ?? (e.options?.[0]?.label === '继承大业' ? { id: 'succession' as SceneId, bust: true } : undefined);
  const like = hit ? undefined : LIKE.find(([, r]) => r.test(e.title));
  const s = hit ?? (like && { id: like[0], bust: true });
  return s && { ...s, x: SHIFT[s.id] ?? 0 };
}
