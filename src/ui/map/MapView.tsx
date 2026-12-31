// 天下大图：把各层拼起来，认点击。镜头在 map/camera.ts，各层在 map/ 里。
import { useEffect, useMemo } from 'preact/hooks';
import type { GameState } from '../../engine/core/types';
import { county } from '../../engine/core/util';
import { P, WORLD_H, WORLD_W } from '../../engine/world/map';
import { I } from '../kit/icons';
import { STAGE } from '../kit/stage';
import type { Pop } from '../state/clock';
import { Ground, Marks, Picked } from './Ground';
import { Arrows, Badges, Envoys, Rings, Routes } from './Over';
import { Realms, Towns } from './Towns';
import { Units } from './Units';
import { PAD_X, PAD_Y, useCamera } from './camera';
import { geo, paperTexture } from './geo';
import { Figures, Zones } from './Figures';
import { calm } from './modes';
import type { Sel } from './parts';
import { Defs, Fades, PlaceNames, Scenery, Sea } from './scenery';
import type { Survey } from './survey';

export type { Sel };

export function MapView(p: {
  st: GameState;
  S: Survey; // 照哪一种图式画
  only: number | null; // 只看图例里的哪一格
  sel: Sel;
  targets: Map<string, 'move' | 'attack'>;
  path: string[] | null; // 选中军团的远行路线（含起点）
  focus: { id: string; n: number } | null;
  inset: { l: number; r: number };
  onCounty: (id: string) => void;
  onArmy: (id: string) => void;
  onBlank: () => void;
  pops?: Pop[]; // 日历制：每旬攻城的折损，浮在城上
  live?: boolean; // 钟在走：攻城的刀才晃动
}) {
  const { st } = p;
  const G = useMemo(geo, []), paper = useMemo(paperTexture, []);
  const home = (): [number, number] => { const c = county(st, st.facs[st.player].capital); return P(c.lon + 0.6, c.lat + 0.9); };
  // 地图铺到刘海后面去了：两边让出来的宽，连刘海一起算
  const inset = { l: p.inset.l + STAGE.pad.l, r: p.inset.r + STAGE.pad.r };
  const cam = useCamera({ home, inset });
  useEffect(() => {
    const c = p.focus && county(st, p.focus.id);
    if (c) cam.flyTo(...P(c.lon, c.lat), Math.max(cam.zoom(), 1.5));
  }, [p.focus?.n]);

  // 不随局势变的几层只造一次，之后原样留用
  const still = useMemo(() => ({
    defs: <Defs G={G} paper={paper} />, sea: <Sea G={G} />, land: <Scenery G={G} />, names: <PlaceNames G={G} />, fades: <Fades />,
    paper: paper && <rect class="wide" y="0" width={WORLD_W * 2} height={WORLD_H} fill="url(#paperTex)" opacity=".85" pointer-events="none" />,
  }), []);
  const fac = p.sel?.kind === 'fac' ? p.sel.id : undefined;
  const box = { left: `${-PAD_X}px`, top: `${-PAD_Y}px`, width: `calc(100% + ${PAD_X * 2}px)`, height: `calc(100% + ${PAD_Y * 2}px)` };
  const hit = (sel: string, e: Event) => (e.target as Element).closest<HTMLElement | SVGElement>(sel)?.dataset;

  return (
    <div class={'mapwrap' + (p.live ? ' live' : '') + (p.sel?.kind === 'army' ? '' : calm(p.S.mode) ? ' calm' : p.S.mode !== 'owner' ? ' tinted' : '') + (p.S.look.zone ? ' zoned' : '')} ref={cam.wrap} onPointerDown={cam.onDown} onPointerMove={cam.onMove} onPointerUp={cam.onUp} onPointerCancel={cam.onUp}>
      <svg class="map" ref={cam.ground} style={box} onClick={cam.tap((e) => { const id = hit('[data-id]', e)?.id; if (id) p.onCounty(id); else p.onBlank(); })}>
        {still.defs}
        <g>
          {still.sea}
          <Ground st={st} G={G} S={p.S} only={p.only} />
          <Marks st={st} G={G} targets={p.targets} fac={fac} />
          {still.land}
          {still.paper}
          <Picked st={st} G={G} sel={p.sel} />
          {still.names}
          {p.S.look.zone ? <Zones st={st} S={p.S} /> : <Realms st={st} S={p.S} />}
          <Towns st={st} trade={p.S.mode === 'trade'} />
          <Figures st={st} S={p.S} only={p.only} />
          {still.fades}
        </g>
      </svg>
      <svg class="map over" ref={cam.over} style={box}>
        <g>
          <Rings st={st} />
          <Arrows st={st} />
          <Routes st={st} path={p.path} />
          <Envoys st={st} G={G} fac={fac} />
          <Badges st={st} targets={p.targets} />
        </g>
      </svg>
      <div class="map units" ref={cam.units} style={box} onClick={cam.tap((e) => { const id = hit('[data-aid]', e)?.aid; if (id) p.onArmy(id); })}>
        <Units st={st} sel={p.sel} pops={p.pops ?? []} cam={cam} />
      </div>
      <div class="map-vignette" />
      <div class="map-ui zoom" style={{ right: `${inset.r + 8}px` }}>
        <button onClick={() => cam.zoomMid(1.3)} aria-label="放大"><I n="plus" /></button>
        <button onClick={() => cam.zoomMid(1 / 1.3)} aria-label="缩小"><I n="minus" /></button>
        <button onClick={() => cam.flyTo(...home(), 1.6)} aria-label="回到治所"><I n="home" /></button>
      </div>
    </div>
  );
}
