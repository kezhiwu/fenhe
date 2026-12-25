import { SITES, SITE_BY_ID } from '../../src/data/sites';
import { graph, P } from '../../src/engine/map';
const g = graph();
const lines: string[] = [];
for (const s of SITES) {
  const n = g.adj.get(s.id)!;
  const flag = n.length === 0 ? ' !!ISOLATED' : '';
  lines.push(`${s.id}(${s.name},${s.kind},${s.junName}) -> ${n.map((x) => { const t = SITE_BY_ID.get(x)!; if (!t) return "??" + x; const [ax, ay] = P(s.lon, s.lat), [bx, by] = P(t.lon, t.lat); const d = Math.round(Math.hypot(ax - bx, ay - by)); const cr = g.cross.get(s.id < x ? `${s.id}|${x}` : `${x}|${s.id}`); return `${t.name}${cr ? '[' + cr + ']' : ''}${d > 110 ? '(' + d + ')' : ''}`; }).join(' ')}${flag}`);
}
console.log(lines.join('\n'));
console.log('sites', SITES.length, 'edges', g.edges.length);
