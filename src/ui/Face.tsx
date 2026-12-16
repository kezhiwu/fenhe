import type { Character, GameState } from '../engine/types';
import { ATLAS_COLS, ATLAS_N, HEAD_ATLAS } from './art';
import { artFallback, portraitOf } from './portrait';

/** 圆形小头像 */
export function Face({ st, ch, s = 22, onClick }: { st: GameState; ch?: Character | null; s?: number; onClick?: () => void }) {
  if (!ch) return null;
  const cls = 'face' + (ch.status === 'dead' ? ' dead' : '') + (onClick ? ' click' : '');
  const tipJ = JSON.stringify({ h: ch.name, s: `统${ch.lead} 武${ch.war} 谋${ch.wit} 政${ch.pol}` });
  const a = HEAD_ATLAS[ch.id];
  if (a) {
    const rows = ATLAS_N / ATLAS_COLS;
    return <span class={cls + ' art'} role="img" aria-label={ch.name} style={{ width: `${s}px`, height: `${s}px`, backgroundImage: `url(${a.f})`, backgroundSize: `${ATLAS_COLS * s}px ${rows * s}px`, backgroundPosition: `${-a.c * s}px ${-a.r * s}px` }} data-tip={tipJ} onClick={onClick} />;
  }
  return <img class={cls} src={portraitOf(st, ch, true)} onError={artFallback(st, ch, true)} style={{ width: `${s}px`, height: `${s}px` }} alt="" data-tip={tipJ} onClick={onClick} draggable={false} />;
}

/** 半身画像 */
export function Portrait({ st, ch }: { st: GameState; ch: Character }) {
  return <img class={'portrait-img' + (ch.status === 'dead' ? ' dead' : '')} src={portraitOf(st, ch)} onError={artFallback(st, ch)} alt={ch.name} draggable={false} />;
}
