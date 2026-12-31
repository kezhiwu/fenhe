// 战斗画面试演：开发时把每一段戏排成一张大图看样子。用法：npm run dev 后打开 /scripts/dev/battle.html?acts=ye+0,huo+1&n=4
// acts 逗号隔开，all 全部；n 每段截几张；w、h 一张多大；k 放大几倍；c 哪座城；a、d 两家；an、dn 两边几营；q 第几季；base 哪种天
import { newGame } from '../../src/engine/game/start';
import type { BattleReport, Ranks } from '../../src/engine/core/types';
import { county } from '../../src/engine/core/util';
import { ACTS, script, settle, weather } from '../../src/ui/scene/battle/acts';
import { muster } from '../../src/ui/scene/battle/cast';
import { draw } from '../../src/ui/scene/battle/draw';
import { mount } from '../../src/ui/scene/battle/stage';

const q = new URLSearchParams(location.search), num = (k: string, d: number) => Number(q.get(k) ?? d), str = (k: string, d: string) => q.get(k) ?? d;
(async () => {
  const st = newGame({ player: str('a', 'cao'), seed: 7 } as never);
  st.turn += num('q', 2) - ((st.turn - 1) % 4);
  const cs = str('c', 'guandu').split(',').map((x) => county(st, x)), c = cs[0]; if (q.has('walls')) for (const x of cs) x.blds.walls = num('walls', 1) as never;
  const w = num('w', 640), h = num('h', 196), k = num('k', 1), n = num('n', 4), acts = str('acts', 'all') === 'all' ? Object.keys(ACTS) : str('acts', '').replace(/ /g, '+').split(',');
  const an = num('an', 12), dn = num('dn', 9), base = str('base', 'autumn1'), opening = str('open', 'host'), R = (x: string, m: number): Ranks => (q.has(x) ? str(x, '').split('.').map((y) => { const [i, v] = y.split('*'); return [i, Number(v ?? 1)]; }) : [['inf', m * 0.5], ['arc', m * 0.25], ['cav', m * 0.25]]);
  const b = { county: c.id, att: { fac: str('a', 'cao'), n: an, loss: 1 }, def: { fac: str('d', 'yuan'), n: dn, loss: 1 }, d: 0.3, p: 0.6, captured: false, garrison: opening === 'few', mods: [], tac: { att: 'zheng', def: 'jian', okA: true, okD: false, genA: 'caocao', genD: 'yuanshao', lossA: 2, lossD: 3, story: ['一', '二', '三', '四'], acts: [base, opening, 'zheng+0', 'sum'], ranks: [R('ra', an), R('rd', dn)] } } as unknown as BattleReport;
  const cv = document.getElementById('out') as HTMLCanvasElement, g = cv.getContext('2d')!, cols = num('cols', n), G = 4, one = document.createElement('canvas'); one.width = w * k; one.height = h * k;
  const cells = acts.length * n * cs.length, rows = Math.ceil(cells / cols); cv.width = cols * (w * k + G); cv.height = rows * (h * k + G + 16);
  const o = one.getContext('2d')!; let at = 0;
  for (const place of cs) {
   b.county = place.id; if (q.has('own')) b.def.fac = place.owner;
   const S = (await mount(st, b, place, w * k, h * k))!, sides = S.sides;
   for (const act of acts) {
    const { F, down } = muster(st, b, () => {}), sky = weather(/^(siege|spring|summer|autumn|damp|snow)/.test(act) ? act : base); script(b, down);
    const run = (id: string, sec: number, shot?: (i: number) => void) => { settle(F, sky); F.quota = [Math.round(down[0] / 3), Math.round(down[1] / 3)]; ACTS[id][3](F); const N = Math.round(sec * 30); for (let i = 1; i <= N; i++) { F.step(1 / 30); if (shot) for (let j = 0; j < n; j++) if (i === Math.round((N * (j + 1)) / n)) shot(j); } };
    if (act !== base && !/^(siege|spring|summer|autumn|damp|snow)/.test(act)) { run(base, 2.6); if (act !== 'host' && act !== 'few') run(opening, 2.4); }
    run(act, ACTS[act][2], () => { draw(o, S.stage, F, sides); const x = (at % cols) * (w * k + G), y = Math.floor(at / cols) * (h * k + G + 16); g.fillStyle = '#fff'; g.fillRect(x, y, w * k, 16); g.fillStyle = '#1E1A16'; g.font = '12px sans-serif'; g.fillText(`${place.name} ${act}  ${F.t.toFixed(1)}s  A${F.A.live().length} D${F.D.live().length} ${F.cries.map((z) => z.text).join(' ')}`, x + 4, y + 12); g.drawImage(one, x, y + 16); at++; });
   }
  }
  document.title = 'ready';
})().catch((e) => { document.title = 'err ' + (e as Error).stack; console.error(e); });
