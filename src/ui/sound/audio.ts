// 《分合》· 声音
// 全部用浏览器的 Web Audio 现场合成：古琴、琵琶用拨弦算法（Karplus-Strong），箫、编钟、磬、战鼓、锣、号角、木鱼用振荡器和噪声。
// 不带任何音频文件，曲子由程序按五声音阶即兴生成，每次都不一样。

type MusicMode = 'off' | 'menu' | 'peace' | 'tense' | 'war';
export type Sfx =
  | 'tap' | 'page' | 'turn' | 'event' | 'choose' | 'march' | 'charge' | 'muster' | 'war' | 'build' | 'learn'
  | 'battle' | 'victory' | 'defeat' | 'triumph' | 'lament' | 'coin' | 'none';

/** 战斗画面里的声响 */
export type Cue = 'march' | 'horn' | 'drums' | 'blades' | 'hooves' | 'roar' | 'volley' | 'burn' | 'flood' | 'gate' | 'ram' | 'fall' | 'gong' | 'qin' | 'seal';

interface SoundSettings { music: number; sfx: number; mute: boolean }
const KEY = 'shanhe-audio';
const DEF: SoundSettings = { music: 0.55, sfx: 0.7, mute: false };

function loadSettings(): SoundSettings {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (s && typeof s.music === 'number') return { ...DEF, ...s };
  } catch { /* 无痕模式等 */ }
  return { ...DEF };
}
let S: SoundSettings = loadSettings();
export const getSound = () => S;
const subs = new Set<(s: SoundSettings) => void>();
/** 订阅设置变化（顶栏静音键和菜单里的滑块保持一致） */
export function onSound(fn: (s: SoundSettings) => void) { subs.add(fn); return () => { subs.delete(fn); }; }
export function setSound(p: Partial<SoundSettings>) {
  S = { ...S, ...p };
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* */ }
  if (!S.mute) unlock(); // 静音着进来的，到开声时才搭音频
  applyVolumes();
  power();
  for (const f of subs) f(S);
}

// —— 音频图 ——
interface Bus { mix: GainNode; post: GainNode; send: GainNode }
let ac: AudioContext | null = null;
let master: GainNode;
let music: Bus, fx: Bus;
let noiseBuf: AudioBuffer;

const MUSIC_MAX = 0.7, SFX_MAX = 0.9;

function applyVolumes() {
  if (!ac) return;
  const t = ac.currentTime;
  master.gain.setTargetAtTime(S.mute ? 0 : 0.9, t, 0.05);
  music.post.gain.setTargetAtTime(S.music * MUSIC_MAX, t, 0.08);
  fx.post.gain.setTargetAtTime(S.sfx * SFX_MAX, t, 0.03);
}

function impulse(ctx: BaseAudioContext, secs: number, decay: number) {
  const n = Math.floor(ctx.sampleRate * secs);
  const b = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < n; i++) {
      const r = Math.random() * 2 - 1;
      lp += (r - lp) * (0.25 + 0.6 * (1 - i / n)); // 越往后越暗
      d[i] = lp * Math.pow(1 - i / n, decay);
    }
  }
  return b;
}

function makeBus(ctx: BaseAudioContext, dest: AudioNode, vol: number): Bus {
  const post = ctx.createGain(); post.gain.value = vol; post.connect(dest);
  const mix = ctx.createGain(); mix.connect(post);
  return { mix, post, send: ctx.createGain() };
}
/** 给一条总线接上混响。算混响要一会儿 */
function addRoom(ctx: BaseAudioContext, b: Bus, secs: number, decay: number) {
  const conv = ctx.createConvolver(); conv.buffer = impulse(ctx, secs, decay);
  b.send.connect(conv); conv.connect(b.mix);
}
const rooms: ((ctx: BaseAudioContext) => void)[] = [(ctx) => addRoom(ctx, music, 3.2, 3.2), (ctx) => addRoom(ctx, fx, 1.8, 2.6)];

function build(ctx: BaseAudioContext, dest: AudioNode) {
  master = ctx.createGain(); master.gain.value = S.mute ? 0 : 0.9;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14; comp.knee.value = 10; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.25;
  master.connect(comp); comp.connect(dest);
  music = makeBus(ctx, master, S.music * MUSIC_MAX);
  fx = makeBus(ctx, master, S.sfx * SFX_MAX);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}

let beat = 0, nap = 0;
/** 出声才通电：静音、切到后台时整条音频线停下（混响一直在算，很费电）；没有配乐时拍子也不走 */
function power() {
  if (!ac) return;
  const on = !S.mute && !document.hidden;
  window.clearTimeout(nap);
  if (on) { if (ac.state === 'suspended') ac.resume().catch(() => {}); }
  else nap = window.setTimeout(() => { ac?.suspend().catch(() => {}); }, document.hidden ? 0 : 300); // 静音先让声音淡下去
  if (on && S.music > 0) { if (!beat) beat = window.setInterval(tick, 240); }
  else if (beat) { window.clearInterval(beat); beat = 0; }
}
/** 第一次点按时调用：iOS 必须在手势里创建/恢复 AudioContext */
function unlock() {
  if (S.mute) return;
  const C: typeof AudioContext | undefined = typeof window === 'undefined' ? undefined : (window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext);
  if (!C) return;
  if (!ac) {
    try { ac = new C({ latencyHint: 'interactive' }); } catch { return; }
    build(ac, ac.destination);
    rooms.forEach((add, i) => window.setTimeout(() => add(ac!), 1500 + i * 400)); // 头一下点按多半是「开局」「继续」，混响让一让，等画面出来再接
    // 老版 iOS 的解锁窍门：放一段静音
    const s = ac.createBufferSource(); s.buffer = ac.createBuffer(1, 1, 22050); s.connect(ac.destination); s.start(0);
    if (want !== 'off') switchNow();
  }
  if (!beat || ac.state === 'suspended') power();
}

let installed = false;
/** 全局监听：解锁音频；按钮按下时按 data-sfx 播放（缺省为轻敲） */
export function installAudio() {
  if (installed || typeof document === 'undefined') return;
  installed = true;
  const down = (e: Event) => {
    unlock();
    const el = (e.target as Element | null)?.closest?.('[data-sfx], button') as HTMLElement | null;
    if (!el || (el as HTMLButtonElement).disabled) return;
    const s = (el.dataset.sfx ?? 'tap') as Sfx;
    if (s !== 'none') sfx(s);
  };
  document.addEventListener('pointerdown', down, true);
  document.addEventListener('touchend', () => unlock(), true);
  document.addEventListener('keydown', () => unlock(), true);
  document.addEventListener('visibilitychange', power);
}

// —— 乐器 ——
type Ctx = BaseAudioContext;
const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

/** 一个声部的出口：干声进总线，按比例送混响 */
function voiceOut(ctx: Ctx, bus: Bus, wet: number) {
  const g = ctx.createGain();
  g.connect(bus.mix);
  if (wet > 0) { const w = ctx.createGain(); w.gain.value = wet; g.connect(w); w.connect(bus.send); }
  return g;
}
function cleanup(src: AudioScheduledSourceNode, ...nodes: AudioNode[]) {
  src.onended = () => { for (const n of nodes) { try { n.disconnect(); } catch { /* */ } } };
}

const ksCache = new Map<string, { buf: AudioBuffer; rate: number }>();
/** 拨弦：Karplus-Strong。t60 是衰减到 -60dB 的秒数；soft 越大起音越柔 */
function ksBuf(ctx: Ctx, f: number, t60: number, soft: number, sr = 22050) {
  // 缓冲按较低采样率生成（古琴本身经低通，够用），省内存；播放时由浏览器重采样
  const key = `${sr}|${f.toFixed(1)}|${t60}|${soft}`;
  const hit = ksCache.get(key);
  if (hit) return hit;
  const exact = sr / f - 0.5;
  const p = Math.max(2, Math.round(exact));
  const dur = Math.min(t60, 3.8);
  const n = Math.floor(sr * dur);
  const buf = ctx.createBuffer(1, n, sr);
  const d = buf.getChannelData(0);
  const line = new Float32Array(p);
  let lp = 0, mean = 0;
  for (let i = 0; i < p; i++) { const r = Math.random() * 2 - 1; lp += (r - lp) * (1 - soft); line[i] = lp; mean += lp; }
  mean /= p;
  for (let i = 0; i < p; i++) line[i] -= mean;
  const decay = Math.pow(0.001, 1 / (t60 * f));
  let j = 0, peak = 1e-6;
  for (let i = 0; i < n; i++) {
    const a = line[j];
    const jn = j + 1 === p ? 0 : j + 1;
    line[j] = decay * 0.5 * (a + line[jn]);
    d[i] = a;
    const ab = a < 0 ? -a : a;
    if (ab > peak) peak = ab;
    j = jn;
  }
  // 尾巴淡出，避免截断的咔哒声
  const fade = Math.min(n, Math.floor(sr * 0.15));
  for (let i = 0; i < fade; i++) d[n - 1 - i] *= i / fade;
  const k = 0.9 / peak;
  for (let i = 0; i < n; i++) d[i] *= k;
  const out = { buf, rate: (p + 0.5) / (sr / f) };
  if (ksCache.size > 120) ksCache.delete(ksCache.keys().next().value!);
  ksCache.set(key, out);
  return out;
}

interface PluckOpt { slide?: number; vib?: number; t60?: number; soft?: number; wet?: number; bright?: number; body?: boolean }
/** 古琴：低沉、长余音，可带“猱”（从下方滑入）和“吟”（揉弦） */
function guqin(ctx: Ctx, bus: Bus, t: number, midi: number, vel: number, o: PluckOpt = {}) {
  const f = mtof(midi);
  const { buf, rate } = ksBuf(ctx, f, o.t60 ?? (midi < 50 ? 4.5 : 3.2), o.soft ?? 0.55);
  const src = ctx.createBufferSource(); src.buffer = buf;
  const pr = src.playbackRate;
  if (o.slide) { pr.setValueAtTime(rate * o.slide, t); pr.exponentialRampToValueAtTime(rate, t + 0.14); } else pr.setValueAtTime(rate, t);
  const nodes: AudioNode[] = [];
  if (o.vib) {
    const lfo = ctx.createOscillator(); lfo.frequency.value = 4.2 + Math.random();
    const lg = ctx.createGain(); lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(0, t + 0.35); lg.gain.linearRampToValueAtTime(rate * o.vib, t + 0.9);
    lfo.connect(lg); lg.connect(pr); lfo.start(t); lfo.stop(t + buf.duration); nodes.push(lfo, lg);
  }
  const lpf = ctx.createBiquadFilter(); lpf.type = 'lowpass'; lpf.frequency.value = Math.min(3200, f * (o.bright ?? 7)); lpf.Q.value = 0.4;
  const body = ctx.createBiquadFilter(); body.type = 'peaking'; body.frequency.value = 190; body.Q.value = 1.1; body.gain.value = o.body === false ? 0 : 5;
  const g = ctx.createGain(); g.gain.value = vel;
  const out = voiceOut(ctx, bus, o.wet ?? 0.35);
  src.connect(lpf); lpf.connect(body); body.connect(g); g.connect(out);
  src.start(t);
  cleanup(src, src, lpf, body, g, out, ...nodes);
}

/** 琵琶：明亮、短促，适合急弦 */
function pipa(ctx: Ctx, bus: Bus, t: number, midi: number, vel: number, o: PluckOpt = {}) {
  const f = mtof(midi);
  const { buf, rate } = ksBuf(ctx, f, o.t60 ?? 1.1, o.soft ?? 0.12, 32000);
  const src = ctx.createBufferSource(); src.buffer = buf; src.playbackRate.setValueAtTime(rate, t);
  const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 110;
  const tw = ctx.createBiquadFilter(); tw.type = 'peaking'; tw.frequency.value = 2400; tw.Q.value = 1.4; tw.gain.value = 4;
  const lpf = ctx.createBiquadFilter(); lpf.type = 'lowpass'; lpf.frequency.value = 5200;
  const g = ctx.createGain(); g.gain.value = vel;
  const out = voiceOut(ctx, bus, o.wet ?? 0.2);
  src.connect(hp); hp.connect(tw); tw.connect(lpf); lpf.connect(g); g.connect(out);
  src.start(t);
  cleanup(src, src, hp, tw, lpf, g, out);
}

/** 琵琶轮指：同一音快速连拨 */
function lun(ctx: Ctx, bus: Bus, t: number, midi: number, vel: number, dur: number) {
  const step = 0.07;
  for (let k = 0, x = 0; x < dur - 0.02; k++, x += step) pipa(ctx, bus, t + x, midi, vel * (k === 0 ? 1 : 0.55 - Math.min(0.25, x * 0.15)), { t60: 0.5 });
}

/** 箫：正弦为主、带气声和揉音 */
function xiao(ctx: Ctx, bus: Bus, t: number, midi: number, dur: number, vel: number, wet = 0.5) {
  const f = mtof(midi);
  const o1 = ctx.createOscillator(); o1.type = 'sine'; o1.frequency.value = f;
  const o2 = ctx.createOscillator(); o2.type = 'triangle'; o2.frequency.value = f * 2;
  const g2 = ctx.createGain(); g2.gain.value = 0.08;
  const lfo = ctx.createOscillator(); lfo.frequency.value = 4.8 + Math.random() * 0.6;
  const lg = ctx.createGain(); lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(0, t + Math.min(0.5, dur * 0.4)); lg.gain.linearRampToValueAtTime(9, t + Math.min(1.2, dur * 0.8));
  lfo.connect(lg); lg.connect(o1.detune); lg.connect(o2.detune);
  const nz = ctx.createBufferSource(); nz.buffer = noiseBuf; nz.loop = true;
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f * 2; bp.Q.value = 2.5;
  const ng = ctx.createGain(); ng.gain.setValueAtTime(0, t); ng.gain.linearRampToValueAtTime(0.22, t + 0.06); ng.gain.exponentialRampToValueAtTime(0.05, t + 0.35);
  const env = ctx.createGain();
  const a = Math.min(0.18, dur * 0.3), r = Math.min(0.45, dur * 0.4);
  env.gain.setValueAtTime(0, t); env.gain.linearRampToValueAtTime(vel, t + a);
  env.gain.setValueAtTime(vel * 0.9, t + dur - r); env.gain.linearRampToValueAtTime(0, t + dur);
  const lpf = ctx.createBiquadFilter(); lpf.type = 'lowpass'; lpf.frequency.value = 2600;
  const out = voiceOut(ctx, bus, wet);
  o1.connect(env); o2.connect(g2); g2.connect(env); nz.connect(bp); bp.connect(ng); ng.connect(env);
  env.connect(lpf); lpf.connect(out);
  for (const s of [o1, o2, lfo, nz]) { s.start(t); s.stop(t + dur + 0.05); }
  cleanup(o1, o1, o2, g2, lfo, lg, nz, bp, ng, env, lpf, out);
}

/** 由若干不谐和泛音叠成的敲击音：编钟、磬、锣、金铁 */
function struck(ctx: Ctx, bus: Bus, t: number, f: number, vel: number, parts: [number, number, number][], wet: number, bend = 0) {
  const out = voiceOut(ctx, bus, wet);
  const g = ctx.createGain(); g.gain.value = vel; g.connect(out);
  let last: OscillatorNode | null = null;
  let longest = 0;
  const nodes: AudioNode[] = [g, out];
  for (const [ratio, amp, dec] of parts) {
    const o = ctx.createOscillator(); o.type = 'sine';
    const fr = f * ratio * (1 + (Math.random() - 0.5) * 0.004);
    o.frequency.setValueAtTime(fr, t);
    if (bend) o.frequency.linearRampToValueAtTime(fr * (1 + bend), t + Math.min(1.2, dec));
    const e = ctx.createGain();
    e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(amp, t + 0.004); e.gain.exponentialRampToValueAtTime(0.0008, t + dec);
    o.connect(e); e.connect(g); o.start(t); o.stop(t + dec + 0.05);
    nodes.push(o, e);
    if (dec > longest) { longest = dec; last = o; }
  }
  if (last) cleanup(last, ...nodes);
}
const BELL: [number, number, number][] = [[0.5, 0.25, 3.5], [1, 1, 2.8], [2.76, 0.4, 1.1], [5.4, 0.18, 0.45], [8.93, 0.08, 0.2]];
const QING: [number, number, number][] = [[1, 1, 2.2], [2.32, 0.5, 1.2], [4.25, 0.25, 0.6], [6.63, 0.1, 0.3]];
const GONG: [number, number, number][] = [[1, 1, 3.8], [1.52, 0.6, 3.0], [2.03, 0.45, 2.4], [2.61, 0.35, 1.9], [3.27, 0.25, 1.4], [4.1, 0.15, 1.0], [5.2, 0.1, 0.7]];
const METAL: [number, number, number][] = [[1, 0.6, 0.45], [1.43, 0.45, 0.35], [2.17, 0.3, 0.25], [2.9, 0.2, 0.18]];

function bell(ctx: Ctx, bus: Bus, t: number, midi: number, vel: number, wet = 0.45) {
  struck(ctx, bus, t, mtof(midi), vel, BELL, wet);
  noiseHit(ctx, bus, t, 'highpass', 3000, 0.03, vel * 0.15, 0.1);
}
/** 泛音：轻、纯 */
function harm(ctx: Ctx, bus: Bus, t: number, midi: number, vel: number) {
  struck(ctx, bus, t, mtof(midi), vel, [[1, 1, 1.8], [2, 0.12, 0.8], [3, 0.05, 0.4]], 0.55);
}

function noiseHit(ctx: Ctx, bus: Bus, t: number, type: BiquadFilterType, freq: number, dur: number, vel: number, wet: number, q = 0.8) {
  const src = ctx.createBufferSource(); src.buffer = noiseBuf;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const e = ctx.createGain(); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(vel, t + 0.003); e.gain.exponentialRampToValueAtTime(0.0005, t + dur);
  const out = voiceOut(ctx, bus, wet);
  src.connect(f); f.connect(e); e.connect(out);
  src.start(t, Math.random() * 1.5); src.stop(t + dur + 0.02);
  cleanup(src, src, f, e, out);
}

/** 战鼓：big 大鼓、small 小鼓 */
function drum(ctx: Ctx, bus: Bus, t: number, vel: number, big = true, wet = 0.25) {
  const f0 = big ? 58 + Math.random() * 6 : 150 + Math.random() * 20;
  const dur = big ? 0.9 : 0.28;
  const o = ctx.createOscillator(); o.type = 'sine';
  o.frequency.setValueAtTime(f0 * 2.3, t); o.frequency.exponentialRampToValueAtTime(f0, t + 0.045); o.frequency.exponentialRampToValueAtTime(f0 * 0.82, t + dur);
  const e = ctx.createGain(); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(vel, t + 0.003); e.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  const out = voiceOut(ctx, bus, wet);
  o.connect(e); e.connect(out); o.start(t); o.stop(t + dur + 0.05);
  cleanup(o, o, e, out);
  noiseHit(ctx, bus, t, big ? 'lowpass' : 'bandpass', big ? 700 : 1800, big ? 0.12 : 0.07, vel * (big ? 0.5 : 0.35), wet);
}

/** 木鱼、梆子 */
function wood(ctx: Ctx, bus: Bus, t: number, f: number, vel: number, wet = 0.12) {
  const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(f * 1.06, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.02);
  const e = ctx.createGain(); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(vel, t + 0.002); e.gain.exponentialRampToValueAtTime(0.0005, t + 0.11);
  const out = voiceOut(ctx, bus, wet);
  o.connect(e); e.connect(out); o.start(t); o.stop(t + 0.14);
  cleanup(o, o, e, out);
  noiseHit(ctx, bus, t, 'bandpass', f * 3, 0.02, vel * 0.4, wet, 2);
}

/** 号角：两只略失谐的锯齿波，滤波器慢慢打开 */
function horn(ctx: Ctx, bus: Bus, t: number, midi: number, dur: number, vel: number) {
  const f = mtof(midi);
  const out = voiceOut(ctx, bus, 0.45);
  const lpf = ctx.createBiquadFilter(); lpf.type = 'lowpass'; lpf.Q.value = 2;
  lpf.frequency.setValueAtTime(250, t); lpf.frequency.linearRampToValueAtTime(1300, t + dur * 0.45); lpf.frequency.linearRampToValueAtTime(500, t + dur);
  const env = ctx.createGain();
  env.gain.setValueAtTime(0, t); env.gain.linearRampToValueAtTime(vel, t + 0.3); env.gain.setValueAtTime(vel, t + dur - 0.5); env.gain.linearRampToValueAtTime(0, t + dur);
  env.connect(lpf); lpf.connect(out);
  const nodes: AudioNode[] = [env, lpf, out];
  let first: OscillatorNode | null = null;
  for (const det of [-7, 6]) {
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.detune.value = det;
    o.frequency.setValueAtTime(f * 0.93, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.22);
    o.connect(env); o.start(t); o.stop(t + dur + 0.05); nodes.push(o);
    first ??= o;
  }
  cleanup(first!, ...nodes);
}

function swish(ctx: Ctx, bus: Bus, t: number, vel: number) {
  const src = ctx.createBufferSource(); src.buffer = noiseBuf;
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 0.9;
  f.frequency.setValueAtTime(700, t); f.frequency.exponentialRampToValueAtTime(3600, t + 0.2);
  const e = ctx.createGain(); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(vel, t + 0.08); e.gain.linearRampToValueAtTime(0, t + 0.24);
  const out = voiceOut(ctx, bus, 0.1);
  src.connect(f); f.connect(e); e.connect(out); src.start(t, Math.random()); src.stop(t + 0.26);
  cleanup(src, src, f, e, out);
}

// —— 音效 ——
const D = 62; // 宫音 D4
export function sfx(name: Sfx, delay = 0) {
  if (!ac || ac.state !== 'running' || S.mute || S.sfx <= 0) return;
  playSfx(ac, fx, name, ac.currentTime + 0.01 + delay);
}

let lastTap = 0;
function playSfx(ctx: Ctx, b: Bus, name: Sfx, t: number) {
  switch (name) {
    case 'tap':
      if (t - lastTap < 0.05) return;
      lastTap = t;
      wood(ctx, b, t, 1250, 0.09, 0.05); return;
    case 'page': swish(ctx, b, t, 0.2); return;
    case 'coin': struck(ctx, b, t, 2350, 0.2, METAL, 0.2); struck(ctx, b, t + 0.07, 3100, 0.15, METAL, 0.2); return;
    case 'choose': wood(ctx, b, t, 900, 0.14); bell(ctx, b, t + 0.02, D + 7, 0.16, 0.35); return;
    case 'turn':
      struck(ctx, b, t, 440, 0.26, QING, 0.45);
      drum(ctx, b, t, 0.22, true, 0.3); return;
    case 'event': bell(ctx, b, t, D + 12, 0.24); bell(ctx, b, t + 0.2, D + 7, 0.22); return;
    case 'learn': [D + 12, D + 14, D + 19].forEach((m, i) => bell(ctx, b, t + i * 0.12, m, 0.14)); return;
    case 'build': wood(ctx, b, t, 420, 0.3, 0.15); wood(ctx, b, t + 0.16, 380, 0.26, 0.15); return;
    case 'march': drum(ctx, b, t, 0.35, false); drum(ctx, b, t + 0.17, 0.3, false); drum(ctx, b, t + 0.34, 0.4, true); return;
    case 'charge':
      drum(ctx, b, t, 0.6, true); drum(ctx, b, t + 0.06, 0.3, false); drum(ctx, b, t + 0.2, 0.4, false);
      struck(ctx, b, t + 0.12, 1700, 0.14, METAL, 0.3); noiseHit(ctx, b, t + 0.12, 'highpass', 2600, 0.12, 0.18, 0.2); return;
    case 'muster':
      for (let k = 0; k < 8; k++) drum(ctx, b, t + 0.42 * (1 - Math.pow(0.86, k)) / 0.14, 0.18 + k * 0.04, false);
      drum(ctx, b, t + 1.3, 0.7, true); horn(ctx, b, t + 1.3, 45, 1.6, 0.16); return;
    case 'war':
      horn(ctx, b, t, 45, 1.9, 0.2); horn(ctx, b, t + 0.02, 52, 1.9, 0.1);
      drum(ctx, b, t + 0.1, 0.7, true); drum(ctx, b, t + 0.75, 0.7, true); drum(ctx, b, t + 1.4, 0.85, true); return;
    case 'battle':
      drum(ctx, b, t, 0.5, true); struck(ctx, b, t + 0.05, 1800, 0.12, METAL, 0.3);
      noiseHit(ctx, b, t + 0.05, 'highpass', 2800, 0.1, 0.15, 0.2); drum(ctx, b, t + 0.3, 0.45, true); return;
    case 'victory':
      drum(ctx, b, t, 0.6, true); drum(ctx, b, t + 0.22, 0.6, true); drum(ctx, b, t + 0.44, 0.75, true);
      struck(ctx, b, t + 0.44, 210, 0.3, GONG, 0.5, 0.025); return;
    case 'defeat':
      struck(ctx, b, t, 150, 0.32, GONG, 0.55, -0.02); drum(ctx, b, t + 0.5, 0.45, true); drum(ctx, b, t + 1.2, 0.3, true); return;
    case 'triumph':
      [D, D + 4, D + 7, D + 12, D + 16].forEach((m, i) => bell(ctx, b, t + i * 0.16, m, 0.22));
      drum(ctx, b, t, 0.6, true); drum(ctx, b, t + 0.32, 0.6, true); drum(ctx, b, t + 0.8, 0.8, true);
      struck(ctx, b, t + 0.8, 230, 0.3, GONG, 0.6, 0.02); return;
    case 'lament':
      struck(ctx, b, t, 130, 0.3, GONG, 0.6, -0.025);
      [D + 7, D + 4, D + 2, D].forEach((m, i) => xiao(ctx, b, t + 0.6 + i * 0.75, m, 0.9, 0.16)); return;
    case 'none': return;
  }
}

// —— 战阵：战斗画面用 ——
/** 同一种声响至少隔多久再响一回（秒），免得糊成一片 */
const GAP: Record<Cue, number> = { march: 1.6, horn: 1.2, drums: 1.8, blades: 0.07, hooves: 0.9, roar: 0.7, volley: 0.25, burn: 1.2, flood: 2, gate: 0.6, ram: 0.2, fall: 0.1, gong: 0.6, qin: 2, seal: 1 };
const rang: Partial<Record<Cue, number>> = {};
export function din(c: Cue) {
  if (!ac || ac.state !== 'running' || S.mute || S.sfx <= 0) return;
  const t = ac.currentTime + 0.01;
  if (t - (rang[c] ?? -9) < GAP[c]) return;
  rang[c] = t; playDin(ac, fx, c, t);
}
/** 一阵持续的响动：人声、火、水。band 是几道带通，走一条起落线 */
function surge(ctx: Ctx, b: Bus, t: number, dur: number, vel: number, bands: [from: number, to: number, q: number, amp: number][], rise = 0.15) {
  const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
  const e = ctx.createGain(); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(vel, t + dur * rise); e.gain.setValueAtTime(vel, t + dur * 0.5); e.gain.linearRampToValueAtTime(0, t + dur);
  const out = voiceOut(ctx, b, 0.3), nodes: AudioNode[] = [src, e, out];
  for (const [f0, f1, q, amp] of bands) {
    const f = ctx.createBiquadFilter(), g = ctx.createGain(); f.type = 'bandpass'; f.Q.value = q; g.gain.value = amp;
    f.frequency.setValueAtTime(f0, t); f.frequency.linearRampToValueAtTime(f1, t + dur * 0.5); f.frequency.linearRampToValueAtTime(f0, t + dur);
    src.connect(f); f.connect(g); g.connect(e); nodes.push(f, g);
  }
  e.connect(out); src.start(t, Math.random()); src.stop(t + dur + 0.05); cleanup(src, ...nodes);
}
/** 一声闷响：脚步、马蹄、倒地 */
function thud(ctx: Ctx, b: Bus, t: number, f: number, vel: number, wet = 0.1) {
  const o = ctx.createOscillator(), e = ctx.createGain(), out = voiceOut(ctx, b, wet); o.type = 'sine';
  o.frequency.setValueAtTime(f * 1.8, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.03);
  e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(vel, t + 0.004); e.gain.exponentialRampToValueAtTime(0.0006, t + 0.13);
  o.connect(e); e.connect(out); o.start(t); o.stop(t + 0.15); cleanup(o, o, e, out);
  noiseHit(ctx, b, t, 'lowpass', f * 6, 0.05, vel * 1.1, wet);
}
function playDin(ctx: Ctx, b: Bus, c: Cue, t: number) {
  const R = Math.random;
  switch (c) {
    // 一队人的脚步：一声重一声轻，前后略有参差
    case 'march': for (let i = 0; i < 6; i++) { const at = t + i * 0.36; thud(ctx, b, at, i % 2 ? 84 : 96, i % 2 ? 0.17 : 0.25, 0.12); for (let j = 0; j < 3; j++) noiseHit(ctx, b, at + R() * 0.07, 'bandpass', 700 + R() * 700, 0.05, 0.2, 0.1, 1.1); } return;
    case 'horn': horn(ctx, b, t, 45, 1.5, 0.15); horn(ctx, b, t + 0.03, 52, 1.5, 0.08); return;
    case 'drums': [0, 0.34, 0.5, 0.68, 1.02, 1.36, 1.52].forEach((d, i) => drum(ctx, b, t + d, i % 3 === 0 ? 0.5 : 0.33, i !== 2 && i !== 6, 0.3)); return;
    case 'blades': struck(ctx, b, t, 1500 + R() * 1500, 0.17 + R() * 0.17, METAL, 0.25); if (R() < 0.5) noiseHit(ctx, b, t, 'highpass', 3000, 0.06, 0.14, 0.15); return;
    // 马蹄三声一组，几匹马错开
    case 'hooves': for (let i = 0; i < 4; i++) for (let h = 0; h < 2; h++) for (const [d, v] of [[0, 0.24], [0.085, 0.15], [0.165, 0.3]]) thud(ctx, b, t + i * 0.31 + h * 0.13 + d + R() * 0.025, 105 + R() * 45, v * (h ? 0.6 : 1), 0.12); return;
    case 'roar': surge(ctx, b, t, 1.7, 0.85, [[420, 640, 2.4, 1], [980, 1250, 3, 0.55], [2300, 2600, 3, 0.16]], 0.1); return;
    case 'volley': for (let i = 0; i < 7; i++) swish(ctx, b, t + i * 0.045 + R() * 0.03, 0.18 + R() * 0.14); return;
    case 'burn': surge(ctx, b, t, 2.8, 0.4, [[180, 300, 0.8, 1], [700, 900, 1, 0.3]]); for (let i = 0; i < 26; i++) noiseHit(ctx, b, t + R() * 2.6, 'highpass', 1800 + R() * 2600, 0.015 + R() * 0.02, 0.1 + R() * 0.2, 0.05); return;
    case 'flood': surge(ctx, b, t, 3.4, 0.5, [[160, 520, 0.7, 1], [600, 1500, 0.8, 0.45]], 0.35); return;
    case 'gate': wood(ctx, b, t, 170, 0.5, 0.3); wood(ctx, b, t + 0.12, 140, 0.44, 0.3); surge(ctx, b, t, 0.7, 0.3, [[240, 330, 9, 1]]); return;
    case 'ram': drum(ctx, b, t, 0.7, true, 0.35); wood(ctx, b, t, 120, 0.4, 0.3); noiseHit(ctx, b, t, 'lowpass', 900, 0.2, 0.3, 0.3); return;
    case 'fall': thud(ctx, b, t, 74, 0.26, 0.12); return;
    case 'gong': struck(ctx, b, t, 235, 0.2, GONG, 0.5, 0.02); return;
    case 'qin': [50, 57, 62, 64, 59, 57].forEach((m, i) => guqin(ctx, b, t + [0, 0.5, 0.9, 1.5, 2, 2.7][i], m, 0.42, { vib: i % 2 ? 0.004 : 0, wet: 0.5 })); return;
    case 'seal': drum(ctx, b, t, 0.7, true, 0.4); return;
  }
}

// —— 配乐：按五声音阶即兴 ——
// 太平：D 宫调，古琴为主，偶有箫和泛音；危局：同调转入羽音（B），远处有闷鼓；交战：A 羽调，战鼓和琵琶急弦；主菜单：更慢、更空，编钟点缀。
const PENT = (root: number, lo: number, hi: number, steps: number[]) => {
  const out: number[] = [];
  for (let o = -4; o <= 4; o++) for (const s of steps) { const m = root + 12 * o + s; if (m >= lo && m <= hi) out.push(m); }
  return out.sort((a, b) => a - b);
};
const GONG_STEPS = [0, 2, 4, 7, 9];
const PEACE = PENT(50, 50, 72, GONG_STEPS); // D 宫：D E F# A B
const WAR = PENT(45, 52, 76, [0, 3, 5, 7, 10]); // A 羽：A C D E G
const BPM: Record<MusicMode, number> = { off: 60, menu: 50, peace: 64, tense: 70, war: 104 };

interface Comp { phrase: { m: number; d: number }[]; rest: number; idx: number; bar: number; xiaoLeft: number; harmPhrase: boolean }
const C: Comp = { phrase: [], rest: 4, idx: 7, bar: 0, xiaoLeft: 0, harmPhrase: false };

let mode: MusicMode = 'off', want: MusicMode = 'off', nextT = 0, step = 0, switching = 0;

function newPhrase(scale: number[], tonics: number[], long: boolean) {
  const len = 4 + Math.floor(Math.random() * 4);
  const out: { m: number; d: number }[] = [];
  let i = C.idx;
  for (let k = 0; k < len; k++) {
    if (k === len - 1) {
      // 收在主音或属音上
      let best = i, bd = 99;
      for (let j = 0; j < scale.length; j++) if (tonics.includes(scale[j] % 12) && Math.abs(j - i) < bd) { bd = Math.abs(j - i); best = j; }
      i = best;
    } else {
      const mv = [-2, -1, -1, 1, 1, 2, 0][Math.floor(Math.random() * 7)];
      i = Math.max(0, Math.min(scale.length - 1, i + mv));
      if (i === 0 || i === scale.length - 1) i += i === 0 ? 1 : -1;
    }
    const d = k === len - 1 ? (long ? 8 : 6) : [2, 2, 2, 1, 3, 4][Math.floor(Math.random() * 6)];
    out.push({ m: scale[i], d });
  }
  C.idx = i;
  return out;
}

/** 每个八分音符调用一次 */
function compose(ctx: Ctx, b: Bus, m: MusicMode, t: number, s: number) {
  const spb = 60 / BPM[m];
  if (m === 'war') return composeWar(ctx, b, t, s, spb);
  const scale = PEACE;
  const tonics = m === 'tense' ? [11, 4] : [2, 9]; // 危局收在 B/E，太平收在 D/A
  if (m === 'tense' && s % 8 === 0) { drum(ctx, b, t, 0.16, true, 0.5); if (Math.random() < 0.5) drum(ctx, b, t + spb * 0.5, 0.1, true, 0.5); }
  if (m === 'menu' && s % 16 === 0) bell(ctx, b, t, Math.random() < 0.5 ? 62 : 57, 0.12, 0.7);
  if (C.rest > 0) { C.rest--; return; }
  if (!C.phrase.length) {
    C.phrase = newPhrase(scale, tonics, m === 'menu');
    C.harmPhrase = Math.random() < (m === 'menu' ? 0.3 : 0.2);
    // 散音：低音空弦
    if (Math.random() < 0.55) guqin(ctx, b, t, m === 'tense' ? (Math.random() < 0.5 ? 35 : 40) : (Math.random() < 0.6 ? 38 : 45), 0.3, { t60: 5, soft: 0.7 });
    if (C.xiaoLeft <= 0 && Math.random() < (m === 'menu' ? 0.5 : 0.3)) C.xiaoLeft = 1 + Math.floor(Math.random() * 2);
    if (C.xiaoLeft > 0) {
      const pool = m === 'tense' ? [71, 66, 64, 69] : [66, 69, 74, 71, 62];
      const notes = 1 + Math.floor(Math.random() * 2);
      let x = t + spb * 2;
      for (let k = 0; k < notes; k++) { const d = spb * (4 + Math.floor(Math.random() * 4)); xiao(ctx, b, x, pool[Math.floor(Math.random() * pool.length)], d, 0.09); x += d; }
      C.xiaoLeft--;
    }
  }
  const n = C.phrase.shift()!;
  if (C.harmPhrase) harm(ctx, b, t, n.m + 12, 0.16);
  else {
    const slide = Math.random() < 0.25 ? 0.94 : Math.random() < 0.15 ? 1.06 : 0;
    guqin(ctx, b, t, n.m, 0.42 + Math.random() * 0.12, { slide: slide || undefined, vib: n.d >= 4 ? 0.006 : 0 });
    if (n.d >= 6 && Math.random() < 0.4) guqin(ctx, b, t + 0.02, n.m - 12, 0.2, { t60: 4 }); // 按音配低八度
  }
  C.rest = n.d - 1;
  if (!C.phrase.length) C.rest += m === 'menu' ? 3 + Math.floor(Math.random() * 5) : 3 + Math.floor(Math.random() * 5);
}

const OSTI = [[45, 45, 52, 45, 48, 45, 52, 50], [45, 52, 45, 52, 43, 50, 43, 50], [45, 45, 48, 50, 52, 50, 48, 45]];
let osti = OSTI[0];
function composeWar(ctx: Ctx, b: Bus, t: number, s: number, spb: number) {
  const e = s % 8;
  const bar = Math.floor(s / 8);
  if (e === 0) {
    C.bar = bar;
    if (bar % 4 === 0) osti = OSTI[Math.floor(Math.random() * OSTI.length)];
    if (bar % 8 === 0) { struck(ctx, b, t, 190, 0.16, GONG, 0.6, 0.02); if (Math.random() < 0.4) horn(ctx, b, t, 45, spb * 6, 0.07); }
  }
  const fill = bar % 4 === 3;
  // 鼓
  if (e === 0 || e === 4) drum(ctx, b, t, e === 0 ? 0.42 : 0.34, true);
  else if (e === 6 && Math.random() < 0.5) drum(ctx, b, t, 0.26, true);
  if (fill && e >= 4) drum(ctx, b, t, 0.12 + (e - 4) * 0.04, false), drum(ctx, b, t + spb / 4, 0.1 + (e - 4) * 0.04, false);
  else if (e % 2 === 1 && Math.random() < 0.6) drum(ctx, b, t, 0.12, false);
  // 琵琶急弦
  pipa(ctx, b, t, osti[e], e % 2 ? 0.11 : 0.16, { t60: 0.6 });
  // 旋律：每两小节一句，第二个两小节休息
  if (bar % 4 < 2) {
    if (C.rest > 0) { C.rest--; return; }
    if (!C.phrase.length) {
      if (e !== 0 || bar % 4 !== 0) return;
      C.idx = Math.min(C.idx, WAR.length - 2);
      C.phrase = newPhrase(WAR, [9, 4], false);
    }
    const n = C.phrase.shift()!;
    if (n.d >= 3) lun(ctx, b, t, n.m, 0.16, spb * n.d * 0.9); else pipa(ctx, b, t, n.m, 0.2, { t60: 0.9, wet: 0.3 });
    C.rest = n.d - 1;
  } else { C.phrase = []; C.rest = 0; }
}

function tick() {
  if (!ac || ac.state !== 'running' || mode === 'off' || switching) return;
  const now = ac.currentTime;
  if (nextT < now) nextT = now + 0.05;
  while (nextT < now + 0.7) {
    compose(ac, music, mode, nextT, step);
    nextT += 60 / BPM[mode] / 2;
    step++;
  }
}

function resetComp() { C.phrase = []; C.rest = 2; C.idx = 7; C.xiaoLeft = 0; C.bar = 0; step = 0; }
function switchNow() {
  if (!ac) return;
  mode = want; resetComp();
  nextT = ac.currentTime + 0.15;
  const g = music.mix.gain; g.cancelScheduledValues(ac.currentTime); g.setValueAtTime(0, ac.currentTime); g.linearRampToValueAtTime(1, ac.currentTime + 2.5);
}

let kept: MusicMode | null = null, holders = 0; // 战况窗开着时压在上面的那一首；有几处压着
/** 战况窗开着时换成战曲；叫一下返回的函数就放回原来那首。换下一场、再看一遍时一放一接，稍等片刻再放回，曲子不断 */
export function holdMusic(m: MusicMode) {
  if (!holders++ && kept === null) { kept = want; play(m); }
  let on = true;
  return () => { if (on) { on = false; holders--; window.setTimeout(() => { if (!holders && kept !== null) { const back = kept; kept = null; play(back); } }, 400); } };
}
/** 按局势换配乐 */
export function setMusic(m: MusicMode) { if (kept !== null) kept = m; else play(m); }
/** 切换配乐，带淡出淡入 */
function play(m: MusicMode) {
  if (m === want) return;
  want = m;
  if (!ac) return;
  if (mode === 'off') { switchNow(); return; }
  const now = ac.currentTime;
  const g = music.mix.gain; g.cancelScheduledValues(now); g.setValueAtTime(g.value, now); g.linearRampToValueAtTime(0, now + 1.2);
  window.clearTimeout(switching);
  switching = window.setTimeout(() => { switching = 0; switchNow(); }, 1300);
}

/** 离线渲染一段，用于检查电平（测试脚本用）；cues：几秒时叠上哪一声战阵声响 */
export async function renderOffline(m: MusicMode | Sfx | Cue, secs: number, sr = 44100, cues: [at: number, c: Cue][] = []) {
  const ctx = new OfflineAudioContext(2, Math.floor(sr * secs), sr);
  const keep = { master, music, fx, noiseBuf };
  build(ctx, ctx.destination);
  for (const add of rooms) add(ctx);
  master.gain.value = 0.9; music.post.gain.value = 0.55 * MUSIC_MAX; fx.post.gain.value = 0.7 * SFX_MAX;
  if (m in BPM) {
    resetComp();
    let t = 0.05, s = 0;
    while (t < secs - 0.5) { compose(ctx, music, m as MusicMode, t, s++); t += 60 / BPM[m as MusicMode] / 2; }
  } else if (m in GAP) playDin(ctx, fx, m as Cue, 0.05); else playSfx(ctx, fx, m as Sfx, 0.05);
  for (const [at, c] of cues) playDin(ctx, fx, c, at);
  const buf = await ctx.startRendering();
  ({ master, music, fx, noiseBuf } = keep);
  return buf;
}

export const audioReady = () => !!ac && ac.state === 'running';
export const musicMode = () => want;
