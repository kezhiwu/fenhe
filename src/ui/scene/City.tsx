// 城市图的几处用法：右侧栏的横幅、点开看全图、终局页背景（事件、军议的横幅见 Win.tsx、Council.tsx）
import { useEffect, useState } from 'preact/hooks';
import { createPortal } from 'preact/compat';
import type { ComponentChildren } from 'preact';
import type { County, GameState } from '../../engine/core/types';
import { cityArt, type CityId, cityUrl } from '../art/cityart';
import { I } from '../kit/icons';

/** 右侧栏题头：背后铺一张城市图，点图看全景；图载不到就是原来的素题头 */
export function CityHead({ st, c, wide, children }: { st: GameState; c?: County; wide?: string; children: ComponentChildren }) {
  const [bad, setBad] = useState(false), [full, setFull] = useState(false);
  if (!c || bad) return <div class="side-h">{children}</div>;
  const src = wide ?? cityUrl(cityArt(st, c));
  return (
    <>
      <div class={'side-h city-h' + (wide ? ' wide' : '')}>
        <button class="city-pic" onClick={() => setFull(true)} aria-label={`看${c.name}全景`}>
          <img key={src} src={src} alt="" draggable={false} onError={() => setBad(true)} />
        </button>
        {children}
      </div>
      {full && <CityView c={c} src={src} wide={!!wide} onClose={() => setFull(false)} />}
    </>
  );
}

/** 全景：铺满一屏，角上写地名和按语，点一下收起 */
function CityView({ c, src, wide, onClose }: { c: County; src: string; wide: boolean; onClose: () => void }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);
  const seat = c.kind === 'seat' && c.seat !== c.name ? c.seat : '';
  // 挂到舞台最外层：侧栏自成一层，留在里面会被顶栏压住
  return createPortal(
    <div class="city-full" onClick={onClose} role="dialog" aria-label={c.name}>
      <img src={src} alt={wide ? c.zhou : c.name} draggable={false} />
      {wide ? <div class="city-cap"><b>{c.zhou}</b><span>{c.name}</span></div> : <div class="city-cap"><b>{seat || c.name}</b><span>{seat ? `${c.zhou} · ${c.name}` : c.zhou}</span>{c.note && <small>{c.note}</small>}</div>}
      <button class="x" aria-label="关闭"><I n="close" s={18} /></button>
    </div>,
    document.querySelector('.stage') ?? document.body,
  );
}

/** 铺满一屏的淡景，垫在终局页背后 */
export const CityBack = ({ id, src }: { id?: CityId; src?: string }) => <img class="city-back" src={src ?? cityUrl(id!)} alt="" draggable={false} onError={(e) => { e.currentTarget.style.display = 'none'; }} />;
