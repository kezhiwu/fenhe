// 日历制的“钟”：按速度一天天往前走。
// 每一帧只拿几毫秒来算（live.ts、engine/game/clock.ts 把一天切成了小段），算不完下一帧接着算，画面不等它；
// 每天直接改同一份棋局，不每天重画界面：兵马的位置由 LIVE 每帧读，真有变化或过了一旬才换一次外壳重画。
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Beat, Council, Note } from '../../engine/core/beat';
import type { BattleReport, GameState } from '../../engine/core/types';
import { dqm, men } from '../../engine/core/units';
import { absDay, cnNum, countiesOf, county } from '../../engine/core/util';
import { XUN } from '../../engine/world/field';
import { countyOut } from '../../engine/econ/yields';
import { decide } from '../../engine/war/tactics';
import { outcome } from '../../engine/war/tale';
import { dueEvent } from '../../engine/tales/pace';
import { addStep, wake } from '../kit/frame';
import { councilOn, haltOn } from './Prefs';
import { adopt, begin, jotting, LIVE, onSlip, release, settle, shell, take, today } from './live';
import { keepCurrent } from './saves';

/** 四档速度：一秒走几天（一年约六分钟、两分钟、三十六秒、十二秒）；每一帧至多拿几毫秒来算 */
const SPEEDS = [1, 3, 10, 30], BUDGET = [4, 4, 5, 8];
/** 界面至少隔多久重画一次；走着的时候隔多久顺手存一次（毫秒）。关网页、切出去另有一存，这里防的是断电和闪退 */
const REDRAW = 280, KEEP = 20000;

export interface Toast extends Note { id: number; at0: number; rep?: BattleReport } // rep：点开看哪一场战况
/** 哪条更要紧：要停下来看的、天下大事和任务、寻常小事 */
const weight = (n: Note) => n.stop + (n.k === 'news' || n.k === 'mission' ? 0.5 : 0);
export interface Pop { id: number; at: string; text: string; bad: boolean; tone?: 'crop' | 'coin' | 'done'; wait?: number }

const MON = ['正月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '十一月', '十二月'];
/** 几月几日：二月十七、三月二十四 */
export function monthDay(turn: number, day: number) {
  const m = ((turn - 1) % 4) * 3 + Math.floor(day / 30), d = (day % 30) + 1;
  const dd = d <= 10 ? '初' + cnNum(d) : d < 20 ? cnNum(d) : cnNum(d);
  return MON[m] + dd;
}

interface Opts {
  st: GameState;
  /** 界面上有东西挡着（整页、军议、事件……），钟先不走，合上再走 */
  held: boolean;
  /** 棋局变了，重画；save：停下来了，存一份 */
  publish: (s: GameState, save: boolean) => void;
  onCouncil: (q: Council[]) => void;
  onBattle: (b: BattleReport[]) => void;
  onNote: (n: Note) => void;
  onSeason: (s: GameState) => void;
}

/** 月底各城的收成：收得多的十来座，先后浮起来 */
function harvest(st: GameState): Omit<Pop, 'id' | 'bad'>[] {
  const L = countiesOf(st, st.player).filter((c) => !c.siege).map((c) => { const o = countyOut(st, c); return { c, F: o.surplus, C: o.C }; });
  return L.sort((a, b) => b.F + b.C - a.F - a.C).slice(0, 12).map(({ c, F, C }, i) => (F >= C ? { at: c.id, text: `粮 ${dqm('grain', F)}`, tone: 'crop' as const, wait: i * 90 } : { at: c.id, text: `钱 ${dqm('coin', C)}`, tone: 'coin' as const, wait: i * 90 }));
}

export function useClock(o: Opts) {
  const [run, setRun0] = useState(false);
  const [v, setV0] = useState(1);
  const [skip, setSkip0] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [pops, setPops] = useState<Pop[]>([]);
  const r = useRef({ run: false, v: 1, skip: false, acc: 0, dirty: false, pub: 0, kept: 0, id: 1, halted: -99, o }).current;
  r.o = o;
  if (adopt(o.st, r)) r.acc = 0;

  const publish = (save = false) => {
    r.dirty = false; r.pub = performance.now();
    if (save) r.kept = r.pub;
    r.o.publish(shell(), save);
  };
  const speed = (on: boolean, skipping: boolean) => { r.run = on; r.skip = skipping; setRun0(on); setSkip0(skipping); };
  /** 手上这一天做完，该报的报 */
  const close = () => { settle(); const d = take(); if (d) { r.acc = Math.max(0, r.acc - 1); after(d.beat); } };
  const setRun = (on: boolean) => {
    if (on === r.run && !r.skip) return;
    speed(on, false);
    if (!on) { close(); publish(true); }
  };
  const setV = (i: number) => { r.v = i; setV0(i); speed(true, false); };
  const setSkip = () => speed(true, true);
  /** 换了一局：停在读进来的那一天，旧局的消息不留 */
  const reset = () => { speed(false, false); r.acc = 0; r.dirty = false; r.halted = -99; setToasts([]); setPops([]); };
  /** 至多三条：上头已有两条，小事就不挤了；要挤，先挤掉最不要紧、最早的 */
  const say = (n: Note, rep?: BattleReport) => setToasts((all) => {
    const L = all.filter((x) => x.text !== n.text);
    if (!weight(n) && L.length > 1) return L;
    while (L.length > 2) { const low = Math.min(...L.map(weight)); L.splice(L.findIndex((x) => weight(x) === low), 1); }
    return [...L, { ...n, id: r.id++, at0: Date.now(), rep }];
  });
  const float = (keep: number, add: Omit<Pop, 'id'>[]) => { if (add.length) { setPops((L) => [...L.slice(-keep), ...add.map((x) => ({ ...x, id: r.id++ }))]); r.dirty = true; } };

  /** 开始走一天。要开军议就先问，返回 false */
  const start = (): boolean => {
    const st = LIVE.st!, q = begin(st).beat.councils;
    if (!q) return true;
    take();
    if (councilOn() || st.tutorial) { publish(); r.o.onCouncil(q); return false; }
    for (const k of q) decide(st, k, 'auto');
    begin(st);
    return true;
  };
  /** 走完一天：该浮的字、该报的消息、该停的停。返回 false 表示停下来了 */
  const after = (b: Beat): boolean => {
    const st = LIVE.st!, me = st.player, ask = councilOn() || !!st.tutorial;
    if (b.changed || st.day % XUN === 0) r.dirty = true;
    const side = (x: BattleReport) => { const own = x.att.fac === me ? x.att : x.def; return { own, foe: own === x.att ? x.def : x.att }; };
    float(6, b.rounds.filter((x) => x.att.fac === me || x.def.fac === me).map((x) => { const { own, foe } = side(x); return { at: x.county, text: `折${men(own.loss)} · 斩${men(foe.loss)}`, bad: own === x.att ? x.d < 0 : x.d > 0 }; }));
    // 月底入账：各城上头浮起收成；刚落成的也报一声（飞快走的时候就不闪了）
    if (!r.skip && r.v < 3) float(4, [...(b.built ?? []).slice(0, 4).map((x) => ({ at: x.county, text: `${x.name}落成`, bad: false, tone: 'done' as const })), ...(b.month ? harvest(st).map((x) => ({ ...x, bad: false })) : [])]);
    let stop = false;
    for (const n of b.notes) {
      r.o.onNote(n);
      if (n.k !== 'season') say(n);
      // 要紧的城被围，停一次就够；十天之内别处又被围，只报一声。失了城总要停
      const grave = n.stop === 2 && haltOn() && (n.k === 'lost' || absDay(st) - r.halted >= XUN);
      if (grave) r.halted = absDay(st);
      if (grave || (r.skip && n.stop)) stop = true;
    }
    if (b.season) { r.o.onSeason(st); r.dirty = true; }
    // 大仗的战况：亲自定的打法，打完就摊开看；交给主将自决的，报一声，点开才看
    if (b.tac?.length && ask) { publish(); r.o.onBattle(b.tac); if (!stop) return false; }
    else for (const x of b.tac ?? []) { const { own, foe } = side(x); say({ k: 'fight', stop: 1, at: x.county, text: `${county(st, x.county).name}之战${outcome(x, me).t}：折${men(own.loss)}，斩${men(foe.loss)}` }, x); }
    if (st.over || dueEvent(st)) { if (r.skip) stop = true; else { publish(true); return false; } }
    if (stop) { speed(false, false); publish(true); return false; }
    return true;
  };

  useEffect(() => {
    const step = (now: number, dt: number): boolean => {
      LIVE.run = false;
      if (!LIVE.st || LIVE.st.over) return false;
      if (!r.run || r.o.held) { if (today()) { close(); publish(); } return false; } // 停下来的时候，不留半天的账
      if (!today() && dueEvent(LIVE.st)) { if (r.dirty) publish(); return false; } // 有事等着拿主意
      LIVE.run = true;
      const i = r.skip ? 3 : r.v, end = performance.now() + BUDGET[i], spent = () => performance.now() > end;
      r.acc += dt * SPEEDS[i];
      while (r.run && (today() || r.acc >= 1)) {
        if (!today() && (!jotting(spent) || !start())) break;
        const d = today()!;
        if (!d.go(spent)) break; // 这一帧的时候用完了，下一帧接着做
        take();
        r.acc -= 1;
        if (!after(d.beat)) { r.acc = 0; break; }
        if (spent()) break;
      }
      r.acc = Math.min(r.acc, 2); // 机器慢就走慢些，不攒着
      if (!today() && LIVE.run) {
        if (now - r.kept > KEEP && !LIVE.st.tutorial) { r.kept = now; keepCurrent(LIVE.st); }
        jotting(spent);
        if (r.dirty && now - r.pub > REDRAW) publish();
      }
      LIVE.part = Math.min(1, r.acc);
      LIVE.f = r.acc - (today()?.marched ? 1 : 0); // 今天的路走过了，位置已经是明天的
      return true;
    };
    const off = addStep(step);
    // 切出去就停，回来不会发现天下已变
    const hide = () => { if (document.hidden && r.run) setRun(false); };
    document.addEventListener('visibilitychange', hide);
    onSlip((where) => say({ k: 'halt', stop: 1, text: where === 'act' ? '此项操作出错，已记录，未能全部完成。' : '部分结算出错，已记录并跳过，游戏继续。' }));
    return () => { off(); document.removeEventListener('visibilitychange', hide); onSlip(null); release(r); };
  }, []);

  useEffect(() => { if (o.held && r.run) { close(); publish(true); } }, [o.held]); // 走到一半开了菜单、整页：先存好，从菜单离开也不丢日子
  useEffect(wake); // 走起来了、小窗合上了：叫醒逐帧循环
  return { run, v, skip, toasts, pops, setRun, setV, setSkip, reset, say, drop: (id: number) => setToasts((L) => L.filter((x) => x.id !== id)) };
}
export type Clock = ReturnType<typeof useClock>;
