import { SITES, SITE_BY_ID } from '../../src/data/sites';
import { graph } from '../../src/engine/map';
const g = graph();
const ids = ['guangzong','xiaquyang','anxi','yijing','gaotang','juancheng','cangting','changshe','xihua','xiaopei','luyang','yicheng','liyangj','zishi','puzi','yeyu','nongdong','yiwu','pulei','cheshi','yanqi','loulan','shanshan','qiemo','danhan','mobei','hetao','wuhuan_sg','wuhuan_yb','wuhuan_lx','wuhuan_ld','yilou','woju','huimo','kunming','sou','yelang','pu','huangzhong','shanyue_kj','fuyu','gaogouli','dunhuang','jiuquan'];
for (const id of ids) console.log(SITE_BY_ID.get(id)!.name, '→', g.adj.get(id)!.map((n) => SITE_BY_ID.get(n)!.name + (g.cross.get([id,n].sort().join('|')) ? '(' + g.cross.get([id,n].sort().join('|')) + ')' : '')).join(' '));
console.log('sites', SITES.length);
