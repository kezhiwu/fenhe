// 导演：照戏本把一场仗一段一段往下演。只管次序和时辰，不管怎么画，所以快进、测试都用同一套。
import type { BattleReport, GameState } from '../../../engine/core/types';
import type { Cue } from '../../sound/audio';
import { ACTS, type Beat, script, settle, weather } from './acts';
import { muster } from './cast';
import type { Field } from './field';

/** 台下听着的：声响、演到第几段、台上喊出的字。快进掠过去的不报 */
export interface Watch { hear?: (c: Cue) => void; beat?: (i: number, all: Beat[]) => void; cry?: (text: string, side: 0 | 1 | 2) => void }

const TICK = 1 / 30;
export class Show {
  readonly F: Field; readonly beats: Beat[]; private sky: Partial<Field['now']>;
  /** 演到第几段；演完没有 */
  i = -1; over = false;
  private end = 0; private mute = false; private cried = 0;
  constructor(st: GameState, b: BattleReport, private on: Watch = {}) {
    const { F, down } = muster(st, b, (c) => { if (!this.mute) this.on.hear?.(c); });
    this.F = F; this.beats = script(b, down); this.sky = weather(this.beats[0].act); Object.assign(F.now, this.sky);
  }
  step(dt: number) {
    if (this.i < 0) this.next();
    this.F.step(dt); this.shout();
    if (!this.over && this.F.t >= this.end) this.next();
  }
  /** 台上新喊的字报给台下 */
  private shout() { const L = this.F.cries; for (; this.cried < L.length; this.cried++) if (!this.mute) this.on.cry?.(L[this.cried].text, L[this.cried].side); }
  private next(loud = true) {
    if (this.i >= this.beats.length - 1) { this.over = true; return; }
    const q = this.beats[++this.i], F = this.F; if (loud) this.mute = false;
    settle(F, this.sky); F.quota = [...q.down]; ACTS[q.act][3](F);
    if (q.cry) F.cry(q.cry.text, q.cry.side);
    this.end = F.t + q.sec; this.shout(); if (!this.mute) this.on.beat?.(this.i, this.beats);
  }
  /** 这一段快进到头，接着演下一段 */
  hurry() { if (this.over) return; const at = this.i; this.mute = true; while (!this.over && this.i === at) this.step(TICK); this.mute = false; }
  /** 全场快进到头 */
  finish() {
    this.mute = true;
    while (!this.over) { if (this.i < 0 || this.F.t >= this.end) this.next(false); else { this.F.step(TICK); this.shout(); } }
    this.mute = false;
  }
}
