// 战况里那幅会动的画：把战报一段一段演出来。点一下画面跳到下一段；设成“只看结果”或系统要求少动时，直接摆出末了的样子。
import type { ComponentChildren, RefObject } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { BattleReport, GameState } from '../../../engine/core/types';
import { county } from '../../../engine/core/util';
import { report } from '../../kit/crash';
import { addStep, wake } from '../../kit/frame';
import { din, holdMusic } from '../../sound/audio';
import type { Beat } from './acts';
import { draw } from './draw';
import { Show } from './play';
import { mount } from './stage';

/** 画布最多开多少像素：照屏幕真正的像素开，画面才清楚 */
const ROOM = 2.4e6;
/** 演完以后旗子、火堆再动多少秒，之后停下省电 */
const LINGER = 25;

export interface Hand { skip: () => void }
interface P {
  st: GameState; b: BattleReport; turn: number; still: boolean; hand: RefObject<Hand | null>;
  /** 演到第几段，全场的戏单 */
  onBeat: (i: number, beats: Beat[]) => void;
  /** 演完了；画面摆不出来时也算演完 */
  onEnd: () => void; children?: ComponentChildren;
}
export function BattleScene({ st, b, turn, still, hand, onBeat, onEnd, children }: P) {
  const box = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null), tap = useRef<() => void>(() => {});
  const [cry, setCry] = useState<{ text: string; side: 0 | 1 | 2; n: number } | null>(null), [bare, setBare] = useState(false);
  useEffect(() => {
    const c = county(st, b.county), e = box.current!, q = cv.current!; // 先记下画布：窗合上时 ref 先空，循环可能还差一帧才停
    let live = true, w = 0, h = 0, k = 1, set: Awaited<ReturnType<typeof mount>>, show: Show | undefined, told = false, skip = still, tail = 0, acc = 0, turnOf = 0, cries = 0;
    const end = () => { if (!told) { told = true; onEnd(); } };
    const fail = (e?: unknown) => { off(); if (e) report('battle', e); if (live) { setBare(true); end(); } };
    const safely = (f: () => void) => { try { f(); } catch (e) { fail(e); } };
    const off = addStep((_t, dt) => {
      if (!set || !show) return false;
      acc += dt; if (show.over) { tail += dt; if (acc < 0.03) return true; } // 演完了只剩旗子和火，一半的帧数够了
      safely(() => { show!.step(Math.min(0.05, acc)); acc = 0; draw(q.getContext('2d')!, set!.stage, show!.F, set!.sides); if (show!.over) end(); });
      return live && tail < LINGER;
    });
    /** 照现在的大小搭台；头一回搭好就开演 */
    const build = async () => {
      if (!e.clientWidth) return;
      const W = e.clientWidth, H = e.clientHeight, K = Math.min((e.getBoundingClientRect().width / W) * Math.min(3, window.devicePixelRatio || 1), Math.sqrt(ROOM / (W * H)));
      if (W === w && H === h && Math.abs(K - k) < 0.01) return;
      w = W; h = H; k = K; const id = ++turnOf, got = await mount(st, b, c, Math.round(w * k), Math.round(h * k), turn);
      if (!live || id !== turnOf) return;
      if (!got) { fail(); return; }
      q.width = Math.round(w * k); q.height = Math.round(h * k); set = got; tail = Math.min(tail, LINGER - 1);
      show ??= new Show(st, b, { hear: din, beat: onBeat, cry: (text, side) => setCry({ text, side, n: ++cries }) });
      if (skip && !show.over) show.finish();
      wake();
    };
    const again = () => { build().catch(fail); };
    hand.current = { skip: () => { skip = true; if (show) safely(() => show!.finish()); wake(); } };
    tap.current = () => { if (show) safely(() => show!.hurry()); wake(); };
    const free = still ? null : holdMusic('war');
    again();
    const o = new ResizeObserver(again); o.observe(e);
    return () => { live = false; off(); o.disconnect(); hand.current = null; free?.(); };
  }, []);
  return (
    <div class={'bt' + (bare ? ' bare' : '')} ref={box} onClick={() => tap.current()}>
      <canvas ref={cv} />
      {cry && <b key={cry.n} class={`bt-cry s${cry.side}`}>{cry.text}</b>}
      {children}
    </div>
  );
}
