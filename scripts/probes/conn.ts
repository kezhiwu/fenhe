import { SITES } from '../../src/data/sites';
import { graph } from '../../src/engine/map';
const g = graph();
const seen = new Set<string>(['henan']); const q = ['henan'];
while (q.length) { const x = q.shift()!; for (const n of g.adj.get(x)!) if (!seen.has(n)) { seen.add(n); q.push(n); } }
console.log('unreached', SITES.filter((s) => !seen.has(s.id)).map((s) => s.name).join(' '));
