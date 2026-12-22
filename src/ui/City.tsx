// 城市图的几处用法：右侧栏的横幅、点开看全图、军议战况的题头、事件卡背景
import { useEffect, useState } from 'preact/hooks';
import { createPortal } from 'preact/compat';
import type { ComponentChildren } from 'preact';
import type { County, GameState } from '../engine/types';
import { cityArt, cityUrl, type CityId } from './cityart';
import { I } from './icons';

/** 右侧栏题头：背后铺一张城市图，点图看全景；图载不到就是原来的素题头 */
export function CityHead({ st, c, children }: { st: GameState; c?: County; children: ComponentChildren }) {
  const [bad, setBad] = useState(false), [full, setFull] = useState(false);
  if (!c || bad) return <div class="side-h">{children}</div>;
  const id = cityArt(st, c);
  return (
    <>
      <div class="side-h city-h">
        <button class="city-pic" onClick={() => setFull(true)} aria-label={`看${c.name}全景`}>
          <img key={id} src={cityUrl(id)} alt="" draggable={false} onError={() => setBad(true)} />
        </button>
        {children}
      </div>
      {full && <CityView c={c} id={id} onClose={() => setFull(false)} />}
    </>
  );
}

/** 全景：铺满一屏，角上写地名和按语，点一下收起 */
function CityView({ c, id, onClose }: { c: County; id: CityId; onClose: () => void }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);
  const seat = c.kind === 'seat' && c.seat !== c.name ? c.seat : '';
  // 挂到舞台最外层：侧栏自成一层，留在里面会被顶栏压住
  return createPortal(
    <div class="city-full" onClick={onClose} role="dialog" aria-label={c.name}>
      <img src={cityUrl(id)} alt={c.name} draggable={false} />
      <div class="city-cap"><b>{seat || c.name}</b><span>{seat ? `${c.zhou} · ${c.name}` : c.zhou}</span>{c.note && <small>{c.note}</small>}</div>
      <button class="x" aria-label="关闭"><I n="close" s={18} /></button>
    </div>,
    document.querySelector('.stage') ?? document.body,
  );
}

/** 题头右边淡出的一条景 */
export function CityBand({ id }: { id: CityId }) {
  const [bad, setBad] = useState(false);
  return bad ? null : <img class="city-band" src={cityUrl(id)} alt="" draggable={false} onError={() => setBad(true)} />;
}

/** 事件卡左边没有人物时放的景；载不到就写一个大字 */
export function CityPic({ id, at, glyph }: { id: CityId; at: number; glyph: string }) {
  const [bad, setBad] = useState(false);
  if (bad) return <div class="ev2-noimg"><span>{glyph}</span></div>;
  return <img class="ev2-city" src={cityUrl(id)} style={{ objectPosition: `${at}% 50%` }} alt="" draggable={false} onError={() => setBad(true)} />;
}

/** 铺满一屏的淡景，垫在事件卡或终局页背后 */
export const CityBack = ({ id }: { id: CityId }) => <img class="city-back" src={cityUrl(id)} alt="" draggable={false} onError={(e) => { e.currentTarget.style.display = 'none'; }} />;
