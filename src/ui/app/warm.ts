// 趁空先备好：不随棋局变、头一回用到要算一会儿的几样东西。停在标题页时就做起来，点「开局」「继续」时不用等；没做完的进了棋局接着做。
import { SCENARIOS } from '../../data/scenarios';
import { TREE_SRC } from '../../data/trees';
import { treeOf } from '../../engine/tree';
import { graph } from '../../engine/world/map';
import { geo, paperTexture } from '../map/geo';

/** 每一口最多做几毫秒，隔多久再做一口 */
const BITE = 5, GAP = 30;
let begun = false;
export function warmUp() {
  if (begun) return;
  begun = true;
  const realms = new Set([...Object.keys(TREE_SRC), ...SCENARIOS.flatMap((s) => s.facs.map((f) => f.id))]);
  // 地图的底稿、谁挨着谁、纸纹；然后是各家的任务书，一棵要拆几毫秒
  const jobs: (() => unknown)[] = [geo, graph, paperTexture, ...[...realms].map((f) => () => treeOf(f))];
  const bite = () => {
    const t = performance.now();
    do jobs.shift()!(); while (jobs.length && performance.now() - t < BITE);
    if (jobs.length) setTimeout(bite, GAP);
  };
  setTimeout(bite, 500); // 先让标题页画出来
}
