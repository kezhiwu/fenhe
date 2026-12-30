import { useState } from 'preact/hooks';
import type { Character, GameState } from '../../engine/core/types';
import { ATLAS_COLS, ATLAS_N, BUST_COLS, BUST_H, BUST_N, BUST_SHEET, BUST_W, HEAD_ATLAS } from '../art/art';
import { artId, drawnFace } from '../art/portrait';

/** 圆形小头像 */
export function Face({ st, ch, s = 22, onClick }: { st: GameState; ch?: Character | null; s?: number; onClick?: () => void }) {
  if (!ch) return null;
  const cls = 'face' + (ch.status === 'dead' ? ' dead' : '') + (onClick ? ' click' : '');
  const tipJ = JSON.stringify({ h: ch.name, s: `统${ch.lead} 武${ch.war} 谋${ch.wit} 政${ch.pol}` });
  const a = HEAD_ATLAS[artId(st, ch)];
  if (a) {
    const rows = ATLAS_N / ATLAS_COLS;
    return <span class={cls + ' art'} role="img" aria-label={ch.name} style={{ width: `${s}px`, height: `${s}px`, backgroundImage: `url(${a.f})`, backgroundSize: `${ATLAS_COLS * s}px ${rows * s}px`, backgroundPosition: `${-a.c * s}px ${-a.r * s}px` }} data-tip={tipJ} onClick={onClick} />;
  }
  return <img class={cls} src={drawnFace(st, ch, true)} style={{ width: `${s}px`, height: `${s}px` }} alt="" data-tip={tipJ} onClick={onClick} draggable={false} />;
}

/** 半身画像。立绘四张一拼，用 SVG 的 viewBox 取其中一格，铺满外框、多出来的裁掉（同 object-fit: cover，从顶上对齐） */
export function Portrait({ st, ch, cls = 'portrait-img' }: { st: GameState; ch: Character; cls?: string }) {
  const [bad, setBad] = useState('');
  const a = BUST_SHEET[artId(st, ch)], c = cls + (ch.status === 'dead' ? ' dead' : '');
  if (!a || bad === a.f) return <img class={c} src={drawnFace(st, ch)} alt={ch.name} draggable={false} />;
  return (
    <svg class={c} viewBox={`1 1 ${BUST_W - 2} ${BUST_H - 2}`} preserveAspectRatio="xMidYMin slice" role="img" aria-label={ch.name}>
      <image href={a.f} x={-a.c * BUST_W} y={-a.r * BUST_H} width={BUST_COLS * BUST_W} height={(BUST_N / BUST_COLS) * BUST_H} preserveAspectRatio="none" onError={() => setBad(a.f)} />
    </svg>
  );
}
