// 战斗画面的沙盘：两边的人马、箭、烟、火各自怎么走。只算位置，不管怎么画；同一场仗每回看都一样。
// 横向 x 0–100：左边是攻方来路，右边是城。纵深 z 0（远）–1（近）。离地 up 以城墙的高度为 1。
import type { Cue } from '../../sound/audio';
import { seeded } from '../layout';

export type Kind = 'inf' | 'arc' | 'cav' | 'gen' | 'folk';
/** 站着、交手、张弓、欢呼、缩着、叫阵、坐着 */
export type Pose = 'idle' | 'fight' | 'aim' | 'cheer' | 'cower' | 'taunt' | 'sit';
export interface Man {
  art: string; kind: Kind; side: 0 | 1; wide: number; // 图集里的代号；占多宽（横向单位）
  x: number; z: number; up: number; face: 1 | -1;
  to?: { x: number; z: number; up: number; v: number; then?: () => void };
  pose: Pose; ph: number; gait: number; // gait：现在走多快
  a: number; show: number; // 看得见几分、要变到几分
  dead: number; // 倒下多久了；没倒是 −1
  shot: number; // 上一箭是多久以前放的
}
export interface Shot { x0: number; z0: number; u0: number; x1: number; z1: number; u1: number; t: number; T: number; arc: number; k: 'arrow' | 'fire' | 'rock' }
export interface Puff { k: 'dust' | 'smoke' | 'mist' | 'spark' | 'splash' | 'ember'; x: number; z: number; up: number; vx: number; vu: number; r: number; t: number; T: number }
export interface Prop { k: string; x: number; z: number; up: number; s: number; a: number; show: number; ph: number; was?: boolean; to?: number; v?: number }
export interface Mark { k: 'ink' | 'arrow'; x: number; z: number; up: number; r: number; t: number }
type Sky = 'night' | 'dusk' | 'rain' | 'snow' | 'fog' | 'water' | 'wind' | 'river';

export const GATE = 84, WALL = 69.5;
/** 纵深走到头，抵横向走多少 */
const DEEP = 16;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** 一边的人马 */
export class Host {
  men: Man[] = []; gen?: Man; lord?: Man; // gen 骑马的主将；lord 城上步行的主将（只有守方有）
  flag = { show: 1, a: 1, x: 0, z: 0.5, up: 0, down: 0 }; // 帅旗；down 倒下几分
  readonly dir: 1 | -1;
  constructor(private F: Field, readonly side: 0 | 1) { this.dir = side ? -1 : 1; }
  live(where?: 'field' | 'wall') { return this.men.filter((m) => m.dead < 0 && m.show > 0 && (!where || (where === 'wall') === m.up > 0.5)); }
  kind(...k: Kind[]) { return this.live('field').filter((m) => k.includes(m.kind)); }
  /** 在 x 处列阵：步卒在前，弓手在后，骑兵分两翼，主将和帅旗居中。list 只排这些人；lag 一个接一个动身，隔几秒 */
  line(x: number, v = 10, o: { list?: Man[]; lag?: number } = {}) {
    const f = o.list ?? this.live('field'), cav = f.filter((m) => m.kind === 'cav'), foot = [...f.filter((m) => m.kind === 'inf'), ...f.filter((m) => m.kind === 'arc')];
    const Z = cav.length ? [0.22, 0.42, 0.62, 0.82] : [0.12, 0.34, 0.56, 0.78, 0.98], off = Z.map((_, i) => (i % 2) * 1.6), rnd = seeded(`${this.side}${f.length}`);
    let i = 0;
    const go = (m: Man, tx: number, tz: number, u = v) => { if (o.lag) this.F.at(o.lag * i++, () => { m.show = 1; this.F.send(m, tx, tz, u); }); else this.F.send(m, tx, tz, u); };
    for (const m of foot) {
      const r = off.indexOf(Math.min(...off));
      go(m, x - this.dir * (off[r] + m.wide / 2) + rnd() - 0.5, Z[r] + (rnd() - 0.5) * 0.06);
      off[r] += m.wide * 0.9;
    }
    cav.forEach((m, j) => go(m, x - this.dir * (3 + Math.floor(j / 2) * 9.5 + (j % 2) * 8), j % 2 ? 1.02 : 0.02, v * 1.15)); // 近处那一翼退后些，不挡住步卒
    this.lead(x - this.dir * (Math.max(...off, 6) + 4), 0.5, v);
  }
  /** 主将和帅旗到 x 这里 */
  lead(x: number, z = 0.5, v = 10) { if (this.gen && this.gen.dead < 0 && this.gen.show > 0) this.F.send(this.gen, x, z, v); this.flagTo(x - this.dir * 4, z - 0.08, v); }
  flagTo(x: number, z = 0.42, v = 10, up = 0) { this.flag.up = up; this.F.flagRun[this.side] = { x, z, v }; }
  /** 挑一队人：靠前的、靠后的，或只要某几种兵 */
  squad(n: number, ...k: Kind[]) { const L = k.length ? this.kind(...k) : this.live('field'); return (L.length ? L : this.live('field')).slice(0, n); }
  pose(p: Pose, L = this.live()) { for (const m of L) m.pose = p; }
  /** 收兵入城：走到城门口就看不见了 */
  enter(L = this.live('field'), v = 14) {
    const F = this.F, g = this.gen;
    if (L.length) { F.gateTo = 1; F.cue('gate'); F.at(2, () => { F.gateTo = 0; }); }
    L.forEach((m, i) => F.at(i * 0.05, () => F.send(m, GATE + (i % 3) - 1, 0.1, v, 0, () => { m.show = 0; })));
    if (this.side && g && g.show > 0) F.send(g, GATE, 0.1, v, 0, () => this.mount(false)); // 主将进了城，换到城上露面
  }
  /** 开门出城，在 x 处列阵。城下没人时从城上、城里调一队下来 */
  sally(x: number, v = 17, n = 8) {
    const out = this.live('field'), more = out.length >= 5 ? [] : this.men.filter((m) => m.dead < 0 && !out.includes(m)).sort((a, b) => a.show - b.show || (a.kind === 'arc' ? 1 : 0) - (b.kind === 'arc' ? 1 : 0)).slice(0, n - out.length);
    more.forEach((m, i) => { m.up = 0; m.x = GATE + (i % 3) - 1; m.z = 0.1; m.a = m.show = 0; m.to = undefined; });
    this.F.gateTo = 1; this.F.cue('gate'); this.F.at(2.2, () => { this.F.gateTo = 0; });
    this.mount(true); this.line(x, v, { list: [...out, ...more], lag: more.length ? 0.07 : 0 });
  }
  /** 往来路溃散，跑出画外 */
  rout(v = 20) { const F = this.F; this.live('field').concat(this.gen ?? []).forEach((m) => F.at(F.rnd() * 0.5, () => { m.pose = 'idle'; F.send(m, this.side ? 112 : -14 - F.rnd() * 10, clamp(m.z + (F.rnd() - 0.5) * 0.3, 0, 1), v * (0.8 + F.rnd() * 0.5)); })); this.flagTo(this.side ? 112 : -16, 0.4, v); }
  /** 守方主将上马出城，或下马登城 */
  mount(on: boolean) { const g = this.gen, l = this.lord; if (!g || !l || g.dead >= 0) return; if (on && g.show <= 0) { l.show = 0; g.show = 1; g.x = GATE; g.z = 0.14; g.a = 0; } if (!on) { g.show = 0; l.show = 1; this.flag.x = GATE - 8; this.F.flagRun[1] = undefined; } this.flag.up = on ? 0 : 1; }
  /** 眼下出面的那位主将 */
  get chief() { return this.gen && this.gen.show > 0 ? this.gen : this.lord; }
}

export class Field {
  t = 0; A = new Host(this, 0); D = new Host(this, 1);
  folk: Man[] = []; shots: Shot[] = []; puffs: Puff[] = []; props: Prop[] = []; marks: Mark[] = [];
  /** 天色、雨雪、水：now 是眼下，aim 是要变成的样子 */
  now: Record<Sky, number> = { night: 0, dusk: 0, rain: 0, snow: 0, fog: 0, water: 0, wind: 0.3, river: 0 };
  aim: Record<Sky, number> = { ...this.now };
  gate = 0; gateTo = 0; shake = 0; breach = 0; broke = 0; // breach 要塌几分，broke 眼下塌了几分
  cam = { x: 50, k: 1 }; camTo = { x: 50, k: 1 };
  flagRun: ({ x: number; z: number; v: number } | undefined)[] = [];
  /** 两军正在 x 处交手，到什么时候为止 */
  clash = { x: 50, until: -1 };
  /** 大字：打法的名字、“斩”。画面上另外盖字 */
  cries: { text: string; side: 0 | 1 | 2; n: number }[] = [];
  /** 这一段要倒下几个：[攻方, 守方] */
  quota: [number, number] = [0, 0];
  rnd: () => number;
  private todo: { t: number; f: () => void }[] = []; private tick = 0; private tock = 0;
  constructor(seed: string, private hear: (c: Cue) => void = () => {}) { this.rnd = seeded(seed); }

  cue(c: Cue, wait = 0) { if (wait) this.at(wait, () => this.hear(c)); else this.hear(c); }
  at(wait: number, f: () => void) { this.todo.push({ t: this.t + wait, f }); }
  /** 隔 gap 秒做一回，一共 n 回 */
  every(gap: number, n: number, f: (i: number) => void, wait = 0) { for (let i = 0; i < n; i++) this.at(wait + i * gap, () => f(i)); }
  send(m: Man, x: number, z: number, v: number, up = m.up, then?: () => void) { if (m.dead < 0) m.to = { x, z: clamp(z, 0, 1.06), up, v: v * (m.kind === 'cav' || m.kind === 'gen' ? 1.12 : 0.94 + (m.ph % 1) * 0.12), then }; }
  look(x: number, k = 1.15) { this.camTo = { x, k }; }
  cry(text: string, side: 0 | 1 | 2 = 2) { this.cries.push({ text, side, n: this.cries.length }); }
  /** 添一件东西。wait 秒后立起来 */
  put(k: string, x: number, z: number, s = 1, o: Partial<Prop> & { wait?: number } = {}): Prop {
    const p: Prop = { k, x, z, up: 0, s, a: 0, show: 0, ph: this.rnd() * 9, ...o };
    this.props.push(p); this.at(o.wait ?? 0, () => { p.show = 1; });
    return p;
  }
  clear(...k: string[]) { for (const p of this.props) if (k.includes(p.k)) p.show = 0; }
  puff(k: Puff['k'], x: number, z: number, up = 0, r = 1) { if (this.puffs.length > 150) this.puffs.shift(); this.puffs.push({ k, x, z, up, r, vx: (k === 'smoke' || k === 'ember' ? this.now.wind * 9 : 0) + (this.rnd() - 0.5) * 3, vu: k === 'smoke' ? 0.42 : k === 'ember' ? 0.6 : k === 'splash' ? 0.5 : 0.08, t: 0, T: k === 'spark' ? 0.16 : k === 'splash' ? 0.5 : k === 'smoke' ? 2.4 : 1.1 }); }
  /** 点一把火；life 秒后熄。没写就一直烧到清场 */
  fire(x: number, z: number, s = 1, wait = 0, up = 0, life = 0) { const p = this.put('fire', x, z, s, { wait, up }); if (life) this.at(wait + life, () => { p.show = 0; }); return p; }

  /** 放一轮箭。from 放箭的人；射向 x、z、up 一带，散开 wide */
  volley(from: Man[], x: number, z = 0.5, o: { up?: number; wide?: number; k?: Shot['k']; wait?: number; per?: number } = {}) {
    const { up = 0, wide = 12, k = 'arrow', wait = 0, per = 2 } = o;
    if (!from.length) return;
    this.cue('volley', wait + 0.3);
    for (const m of from) {
      this.at(wait, () => { if (m.dead < 0) { m.pose = 'aim'; m.face = x > m.x ? 1 : -1; } });
      for (let i = 0; i < per; i++) this.at(wait + 0.3 + this.rnd() * 0.35 + i * 0.12, () => {
        if (m.dead >= 0) return;
        m.shot = 0;
        const x1 = x + (this.rnd() - 0.5) * wide, z1 = clamp(z + (this.rnd() - 0.5) * 0.9, 0.02, 1);
        this.shots.push({ x0: m.x, z0: m.z, u0: m.up + 0.45, x1, z1: up ? 0.03 : z1, u1: up ? up + this.rnd() * 0.2 : 0, t: 0, T: 0.5 + Math.abs(x1 - m.x) * 0.011, arc: 0.25 + Math.abs(x1 - m.x) * 0.012, k });
      });
    }
  }
  /** 这一段该倒下的人，在 t0–t1 秒里先后倒下，离 near 近的先倒 */
  hurt(t0: number, t1: number, near?: number, only?: 0 | 1) {
    for (const s of [0, 1] as const) {
      if (only !== undefined && only !== s) continue;
      const n = this.quota[s]; this.quota[s] = 0;
      for (let i = 0; i < n; i++) this.at(t0 + ((i + this.rnd()) / n) * (t1 - t0), () => {
        const H = s ? this.D : this.A, at = near ?? this.clash.x, L = H.live().filter((m) => m.x > -4 && m.x < 104).sort((a, b) => Math.abs(a.x - at) - Math.abs(b.x - at));
        const m = L[Math.floor(this.rnd() * Math.min(5, L.length))];
        if (m) this.fell(m);
      });
    }
  }
  fell(m: Man) { m.dead = 0; m.to = undefined; this.puff('dust', m.x, m.z, m.up, 0.9); if (m.up < 0.5) this.marks.push({ k: 'ink', x: m.x - m.face * 2, z: m.z, up: 0, r: 0.8 + this.rnd() * 0.5, t: -0.35 }); this.cue('fall'); }
  /** 两军在 x 处撞上，厮杀 T 秒。前两排交手，后面的跟着往前拥 */
  melee(x: number, T: number, v = 21) {
    const wait = Math.min(1.5, Math.max(...this.A.live('field').concat(this.D.live('field')).map((m) => Math.abs(m.x - x)), 0) / v * 0.7);
    this.A.line(x - 1.4, v); this.D.line(x + 1.4, v); this.cue('roar'); this.cue('hooves');
    this.at(wait, () => { this.clash = { x, until: this.t + T }; this.shake = 0.6; for (const m of [...this.A.live('field'), ...this.D.live('field')]) m.pose = Math.abs((m.to?.x ?? m.x) - x) < 9 ? 'fight' : 'taunt'; });
    this.at(wait + T, () => this.ease());
    return wait;
  }
  ease() { for (const m of [...this.A.live(), ...this.D.live()]) if (m.pose !== 'sit') m.pose = 'idle'; }

  /** 往前走 dt 秒 */
  step(dt: number) {
    this.t += dt; this.tick += dt;
    if (this.todo.length) { const due = this.todo.filter((q) => q.t <= this.t); if (due.length) { this.todo = this.todo.filter((q) => q.t > this.t); due.sort((a, b) => a.t - b.t).forEach((q) => q.f()); } }
    for (const k of Object.keys(this.now) as Sky[]) this.now[k] += (this.aim[k] - this.now[k]) * Math.min(1, dt * (k === 'water' ? 1.1 : 2.4));
    this.gate += clamp(this.gateTo - this.gate, -dt * 1.8, dt * 1.8); this.shake = Math.max(0, this.shake - dt * 1.6); this.broke += clamp(this.breach - this.broke, 0, dt * 1.7);
    this.cam.x += (this.camTo.x - this.cam.x) * Math.min(1, dt * 2.6); this.cam.k += (this.camTo.k - this.cam.k) * Math.min(1, dt * 2.6);
    for (const H of [this.A, this.D]) {
      for (const m of H.men) this.walk(m, dt);
      if (H.gen) this.walk(H.gen, dt); if (H.lord) this.walk(H.lord, dt);
      const f = H.flag, r = this.flagRun[H.side]; f.a += (f.show - f.a) * Math.min(1, dt * 5); f.down = clamp(f.down + (f.show ? 0 : dt * 2), 0, 1);
      if (r) { const d = r.x - f.x; f.x += clamp(d, -r.v * dt, r.v * dt); f.z += (r.z - f.z) * Math.min(1, dt * 3); }
    }
    for (const m of this.folk) this.walk(m, dt);
    // 交手的地方溅火星、扬尘
    if (this.t < this.clash.until && this.tick > 0.07) {
      this.tick = 0; const x = this.clash.x + (this.rnd() - 0.5) * 5, z = this.rnd();
      this.puff(this.rnd() < 0.5 ? 'spark' : 'dust', x, z, 0.3 * this.rnd(), 0.8); if (this.rnd() < 0.34) this.cue('blades');
    }
    this.tock += dt; if (this.tock > 0.3) { this.tock = 0; this.murmur(); }
    for (const s of this.shots) s.t += dt;
    for (const s of this.shots.filter((q) => q.t >= q.T)) {
      if (s.k === 'rock') { this.puff('dust', s.x1, s.z1, s.u1, 1.6); this.shake = Math.max(this.shake, 0.4); }
      else if (s.u1 < 0.2) this.marks.push({ k: 'arrow', x: s.x1, z: s.z1, up: 0, r: s.x1 > s.x0 ? 1 : -1, t: 0 });
      if (s.k === 'fire' && this.rnd() < 0.4) this.fire(s.x1, s.z1, 0.45 + this.rnd() * 0.3, 0, s.u1 > 0.5 ? s.u1 - 0.1 : 0, 6);
    }
    this.shots = this.shots.filter((q) => q.t < q.T);
    for (const p of this.puffs) { p.t += dt; p.x += p.vx * dt; p.up += p.vu * dt; p.vx *= 1 - dt * 0.8; }
    this.puffs = this.puffs.filter((p) => p.t < p.T);
    for (const m of this.marks) m.t += dt;
    if (this.marks.length > 90) this.marks.splice(0, this.marks.length - 90);
    for (const p of this.props) {
      p.a += clamp(p.show - p.a, -dt * 2.5, dt * 3.5); if (p.show) p.was = true;
      if (p.to !== undefined) { const d = p.to - p.x; p.x += clamp(d, -(p.v ?? 10) * dt, (p.v ?? 10) * dt); if (Math.abs(d) < 0.1) p.to = undefined; }
      if (p.k === 'fire' && p.show && this.rnd() < dt * 2.2) this.puff(this.rnd() < 0.7 ? 'smoke' : 'ember', p.x, p.z, p.up + 0.3 * p.s, p.s * 1.1);
    }
    this.props = this.props.filter((p) => p.show > 0 || p.a > 0.01 || !p.was); // 收掉的不留；还没立起来的不算收掉
  }
  /** 场上正有什么动静就出什么声：脚步、马蹄、喊杀、火、水 */
  private murmur() {
    let foot = 0, hoof = 0; for (const m of [...this.A.live(), ...this.D.live()]) if (m.show > 0) { if (m.kind === 'cav') hoof += m.gait > 11 ? 1 : 0; else foot += m.gait > 7 ? 1 : 0; }
    if (hoof > 1) this.cue('hooves'); if (foot > 3) this.cue('march');
    if (this.t < this.clash.until && this.rnd() < 0.22) this.cue('roar');
    if (this.props.some((p) => p.k === 'fire' && p.show && p.s > 0.4)) this.cue('burn'); if (this.now.water > 0.25) this.cue('flood');
  }
  private walk(m: Man, dt: number) {
    m.a += clamp(m.show - m.a, -dt * 4, dt * 4); m.shot += dt;
    if (m.dead >= 0) { m.dead += dt; return; }
    const q = m.to;
    if (!q) { m.gait *= 1 - Math.min(1, dt * 8); return; }
    const dx = q.x - m.x, dz = (q.z - m.z) * DEEP, du = (q.up - m.up) * 9, d = Math.hypot(dx, dz, du), s = q.v * dt;
    if (d <= s) { m.x = q.x; m.z = q.z; m.up = q.up; m.to = undefined; m.face = m.side ? -1 : 1; if (m.kind === 'folk') m.face = 1; q.then?.(); return; }
    m.x += (dx / d) * s; m.z += (dz / DEEP / d) * s; m.up += (du / 9 / d) * s; m.gait += (q.v - m.gait) * Math.min(1, dt * 6);
    if (Math.abs(dx) > 1.2) m.face = dx > 0 ? 1 : -1;
    if (m.kind === 'cav' && q.v > 14 && this.rnd() < dt * 5) this.puff('dust', m.x - m.face * 3, m.z, 0, 0.8);
  }
}
