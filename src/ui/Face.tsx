import type { Character, GameState } from '../engine/types';
import './art';
import { HEAD_ART, artFallback, portraitOf } from './portrait';

/** 圆形小头像 */
export function Face({ st, ch, s = 22, onClick }: { st: GameState; ch?: Character | null; s?: number; onClick?: () => void }) {
  if (!ch) return null;
  return <img class={'face' + (ch.status === 'dead' ? ' dead' : '') + (onClick ? ' click' : '') + (HEAD_ART[ch.id] ? ' art' : '')} src={portraitOf(st, ch, true)} onError={artFallback(st, ch, true)} style={{ width: `${s}px`, height: `${s}px` }} alt="" data-tip={JSON.stringify({ h: ch.name, s: `统${ch.lead} 武${ch.war} 谋${ch.wit} 政${ch.pol}` })} onClick={onClick} draggable={false} />;
}

/** 半身画像 */
export function Portrait({ st, ch }: { st: GameState; ch: Character }) {
  return <img class={'portrait-img' + (ch.status === 'dead' ? ' dead' : '')} src={portraitOf(st, ch)} onError={artFallback(st, ch)} alt={ch.name} draggable={false} />;
}
