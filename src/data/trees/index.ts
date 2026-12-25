// 各家自己的任务树。一家一套；没有写在这里的，用通用的那一套（engine/tree/legacy.ts）。
import { akesumu } from './akesumu';
import { anxi } from './anxi';
import { baicheng } from './baicheng';
import { baiji } from './baiji';
import { bosi } from './bosi';
import { bosporus } from './bosporus';
import { cao } from './cao';
import { cheshi } from './cheshi';
import { chuyun } from './chuyun';
import { daqin } from './daqin';
import { dawan } from './dawan';
import { dingling } from './dingling';
import { dong } from './dong';
import { dunxun } from './dunxun';
import { elimai } from './elimai';
import { funan } from './funan';
import { fuyu } from './fuyu';
import { gaogouli } from './gaogouli';
import { ger } from './ger';
import { gete } from './gete';
import { gongsundu } from './gongsundu';
import { gongsunzan } from './gongsunzan';
import { gounu } from './gounu';
import { gouye } from './gouye';
import { guishuang } from './guishuang';
import { hadalamao } from './hadalamao';
import { han3 } from './han3';
import { hanfu } from './hanfu';
import { hansui } from './hansui';
import { hatela } from './hatela';
import { huangjin } from './huangjin';
import { jiankun } from './jiankun';
import { jiaoshangmi } from './jiaoshangmi';
import { kangju } from './kangju';
import { kongrong } from './kongrong';
import { kushi } from './kushi';
import { linyi } from './linyi';
import { liubei } from './liubei';
import { liubiao } from './liubiao';
import { liuyu } from './liuyu';
import { liuzhang } from './liuzhang';
import { maka } from './maka';
import { mateng } from './mateng';
import { nanman } from './nanman';
import { osroene } from './osroene';
import { pandiya } from './pandiya';
import { piao } from './piao';
import { qiuci } from './qiuci';
import { saba } from './saba';
import { saizhong } from './saizhong';
import { sarmat } from './sarmat';
import { shanguo } from './shanguo';
import { shanshan } from './shanshan';
import { shixie } from './shixie';
import { shizi } from './shizi';
import { shule } from './shule';
import { silu } from './silu';
import { sunce } from './sunce';
import { taoqian } from './taoqian';
import { tianzhu } from './tianzhu';
import { touma } from './touma';
import { wo } from './wo';
import { wuhuan } from './wuhuan';
import { wusun } from './wusun';
import { wuyi } from './wuyi';
import { xianbei } from './xianbei';
import { ximuye } from './ximuye';
import { xiongnu } from './xiongnu';
import { yameiniya } from './yameiniya';
import { yancai } from './yancai';
import { yanqi } from './yanqi';
import { yibiliya } from './yibiliya';
import { yidu } from './yidu';
import { yuan } from './yuan';
import { yuanshu } from './yuanshu';
import { yuedeya } from './yuedeya';
import { yutian } from './yutian';
import { zangba } from './zangba';
import { zhanglu } from './zhanglu';
import { zhangyan } from './zhangyan';
import { zheluo } from './zheluo';
import { zhuluo } from './zhuluo';

export const TREE_SRC: Record<string, string> = {
  cao, liubei, gaogouli, daqin, sunce, yuan, dong, huangjin, mateng, hansui, gongsunzan, gongsundu, liubiao, liuzhang,
  zhanglu, yuanshu, taoqian, hanfu, liuyu, kongrong, zangba, zhangyan, shixie, nanman, xiongnu, xianbei, wuhuan,
  wo, anxi, bosi, guishuang, baiji, silu, gouye, han3, fuyu, yidu, touma, gounu, chuyun, shanshan, cheshi, yanqi,
  qiuci, yutian, shule, wusun, dawan, kangju, yancai, dingling, jiankun, linyi, funan, dunxun, shanguo, piao, yuedeya,
  jiaoshangmi, tianzhu, saizhong, baicheng, zhuluo, pandiya, zheluo, shizi, yameiniya, yibiliya, elimai, wuyi,
  hatela, osroene, saba, ximuye, hadalamao, ger, maka, gete, sarmat, bosporus, akesumu, kushi,
};
