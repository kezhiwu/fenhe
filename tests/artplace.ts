// 任务配图画的是哪里的人和房子。外国的树不许借不相干的地方的图（倭人的院子不能放进龟兹，罗马凯旋不能放进于阗）。
// 没列的是汉地的图：写汉使、汉将、来往中国的事都用得上，不查。汉地各家反过来也查：汉室中兴不能配罗马凯旋。
const PLACE: Record<string, string> = {
  kor: 'gl_wandu x_shancheng x_jitian x_yibasu g_yehu x_tieting',
  wa: 'x_shiwei x_gounu x_chishuai w_dazhong w_gongli fx_wonv',
  rome: 'r_bianjing r_changcheng r_jiaodou r_kaixuan r_kaoshang r_liangchuan r_nvwang r_paimai r_taixifeng r_wenyi r_yongli r_yuanlaoyuan x_puxie x_qiannian x_junying w_zili_x w_qingguo_x x_duanqiao x_zhaoze',
  ger: 'x_linhui',
  greek: 'x_xinjiao',
  pers: 'p_chaojin p_huoer p_jiamian w_zhengwei_x w_xiantu_x w_fuguo_x x_shacheng x_moni x_shoulie x_shenghuo r_sanfen',
  xi: 'x_cansi xy_shang fx_bosi fx_hanxue fx_huanren tr_beg tr_raid fx_wusun x_bodiao x_liangshi k_shuiguan fx_huxue x_zhuogu',
  ind: 'i_data i_haigang i_xiangzhen x_xuanxiang x_zuixiang x_maji x_shiren x_guanchi',
  fo: 'x_lunshi k_zaoxiang fx_huseng i_data',
  nan: 'n_dachuan x_liuye x_rinan',
  arab: 'x_shibei x_kandake x_ruxiang x_daba x_duhai',
  nomad: 'n_dongying x_saima x_baizai x_binghe qz_meng hun_yuanjia',
};
/** 各地的树能用哪里的图：本地的，和确有往来的 */
const LEND: Record<string, string> = {
  kor: 'kor wa nomad fo', wa: 'wa kor fo', xi: 'xi pers nomad fo', nomad: 'nomad xi pers fo ger', kush: 'xi pers nomad ind fo',
  ind: 'ind fo pers nan arab', tam: 'ind fo nan arab', nan: 'nan ind fo', pers: 'pers xi nomad rome greek', arab: 'arab pers rome greek xi',
  rome: 'rome greek pers ger nomad', ger: 'ger rome nomad',
};
/** 说的正是远方的事，单独放行 */
const ALLOW: Record<string, string> = {
  shixie: 'x_rinan i_haigang',
  gouye: 'i_haigang n_dachuan', shanguo: 'fx_huanren', baiji: 'tr_raid', silu: 'tr_beg', han3: 'tr_beg', fuyu: 'tr_raid', gaogouli: 'x_zhuogu', touma: 'x_zhuogu', gounu: 'x_zhuogu', chuyun: 'x_zhuogu', wo: 'x_zhuogu',
  anxi: 'i_haigang', bosi: 'i_haigang', hadalamao: 'i_haigang', sarmat: 'r_bianjing r_changcheng r_kaoshang w_qingguo_x', daqin: 'i_haigang x_cansi fx_qinlun',
};
/** 汉地各家能用的外图：塞上、西域来往、佛像、倭使，画里有汉人汉城 */
const HAN = 'tr_beg tr_raid xy_shang x_bodiao fx_hanxue fx_huseng fx_wonv k_zaoxiang qz_meng x_binghe'.split(' ');
/** 没有 cult 的部族，除了汉地的图还能借哪里的 */
const TRIBAL: Record<string, string> = { xiongnu: 'nomad xi', xianbei: 'nomad xi', wuhuan: 'nomad xi', nanman: 'nan' };
const at: Record<string, string[]> = {};
for (const [p, s] of Object.entries(PLACE)) for (const id of s.split(' ')) (at[id] ??= []).push(p);

/** 这张图放在这一国合不合当地 */
export function outOfPlace(f: string, cult: string | undefined, img: string): boolean {
  const [t, id] = img.split(':');
  if (t === 'i') return !!cult; // 结局图画的是汉地的宫殿和帝王
  if (t !== 'e' || !at[id]) return false;
  const ok = (cult ? LEND[cult] ?? '' : TRIBAL[f] ?? '').split(' ');
  return !at[id].some((p) => ok.includes(p)) && !(ALLOW[f] ?? '').split(' ').includes(id) && !(!cult && HAN.includes(id));
}
