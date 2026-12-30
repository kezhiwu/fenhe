// 导出人物画像清单（CSV）：id、姓名、生卒、外貌要点、英文提示词，给自己生成正式立绘用
// 用法：npx vite-node scripts/portrait-list.ts > 人物画像清单.csv
import { turnOf } from '../src/engine/core/util';
import { newGame } from '../src/engine/game/start';
import { describeLook, lookOf, TRIBE_OF } from '../src/ui/art/portrait';

const seen = new Map<string, { sc: string; st: ReturnType<typeof newGame>; ch: ReturnType<typeof newGame>['chars'][number] }>();
for (const sc of ['200', '190', '184']) {
  const st = newGame({ player: sc === '184' ? 'liubei' : 'cao', scenario: sc, mode: 'expected' } as never);
  for (const ch of st.chars) if (!seen.has(ch.id)) seen.set(ch.id, { sc, st, ch });
}
const q = (s: string | number) => `"${String(s).replace(/"/g, '""')}"`;
const rows = [['id', '姓名', '生年', '约卒年', '身份', '外貌要点', '英文提示词'].map(q).join(',')];
for (const { st, ch } of seen.values()) {
  const prime = ['diaochan'].includes(ch.id) ? 18 : Math.max(16, Math.min(35, ch.dies - ch.born - 2));
  const s2 = { ...st, turn: turnOf(ch.born + prime) };
  const ch2 = { ...ch, status: 'active' as const };
  const L = lookOf(s2 as typeof st, ch2);
  const d = describeLook(L);
  const tribe = TRIBE_OF(ch.id);
  const role = L.body === 'female' || L.hat === 'bun' ? 'noble lady' : tribe ? `${tribe} chieftain` : L.hat === 'mian' ? 'emperor' : L.body === 'armor' ? 'general' : L.body === 'dao' ? 'Taoist leader' : 'scholar-official';
  const zhRole = role === 'general' ? '武将' : role === 'scholar-official' ? '文臣' : role === 'emperor' ? '天子' : role === 'noble lady' ? '女性' : role === 'Taoist leader' ? '道首' : '部族首领';
  const en = `Woodblock print portrait of ${ch.name}, ${role} of late Eastern Han China (about age ${prime}), ${d.en}, half-length, facing viewer, bold black ink outlines, flat muted colors on aged xuan paper, cinnabar red accents, plain background, no text`;
  rows.push([ch.id, ch.name, ch.born, ch.dies, zhRole, d.zh, en].map(q).join(','));
}
process.stdout.write('﻿' + rows.join('\n') + '\n');
