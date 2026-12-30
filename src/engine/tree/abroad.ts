// 海外的「立国之志」：data/abroad/trees/ 里一行一项，在这里拼成任务书。各国专属的一棵不走这里，见 engine/tree/。
import { TREES } from '../../data/abroad/trees';
import { goalOf } from '../world/goals';
import type { MissionDef } from './missions';
import { rewardOf } from './reward';

/** 排格子：前置总在上一排或更上面；撞了格子就挪到同排最近的空位，一排满了再往下 */
function settle(ms: MissionDef[]) {
  const by = new Map(ms.map((m) => [m.id, m])), used = new Set<string>(), done = new Set<string>();
  const place = (m: MissionDef) => {
    if (done.has(m.id)) return;
    done.add(m.id);
    const up = [...(m.req ?? []), ...(m.reqAny ?? [])].map((x) => by.get(x)!).filter(Boolean);
    up.forEach(place);
    let y = Math.max(m.y, ...up.map((u) => u.y + 1));
    for (;; y++) {
      const x = [0, 1, 2, 3, 4].sort((a, b) => Math.abs(a - m.x) - Math.abs(b - m.x) || a - b).find((c) => !used.has(`${c},${y}`));
      if (x !== undefined) { m.x = x; m.y = y; break; }
    }
    used.add(`${m.x},${m.y}`);
  };
  ms.forEach(place);
}
/**
 * 一行的写法：代号 名目 列行 季数 [#目标] [<前置,前置 或 <前置/前置] [^互斥] [?前提] [y年份] | 好处 | 说明
 * 例：b 一大率 11 4 #o:yidu <a | l5 +一大率:order=2 | 设官于伊都，检察诸国。
 */
export function buildTrees(): MissionDef[] {
  const out: MissionDef[] = [];
  for (const [f, src] of Object.entries(TREES)) {
    const rows: MissionDef[] = [];
    const id = (k: string) => (f === 'r*' ? 'r_' : `ab_${f}_`) + k;
    for (const line of src.trim().split('\n')) {
      const [head, gain, desc] = line.split('|').map((x) => x.trim()), [key, name, xy, turns, ...more] = head.split(/\s+/);
      const m: MissionDef = { id: id(key), tree: f, name, desc, x: Number(xy[0]), y: Number(xy.slice(1)), turns: Number(turns), reward: rewardOf(gain) };
      for (const t of more) {
        const x = t.slice(1);
        if (t[0] === '#') m.goal = goalOf(x, f);
        else if (t[0] === '?') m.avail = goalOf(x, f);
        else if (t[0] === 'y') m.minYear = Number(x);
        else if (t[0] === '^') m.excl = x.split(',').map(id);
        else if (t[0] === '<') { if (x.includes('/')) m.reqAny = x.split('/').map(id); else m.req = x.split(',').map(id); }
        else throw new Error(`${f}：不认得 ${t}`);
      }
      rows.push(m);
    }
    settle(rows);
    out.push(...rows);
  }
  return out;
}
