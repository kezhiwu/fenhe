// 日历制的“钟”：按速度一天天往前走，把日期写到顶栏、把路上的兵马画到该在的地方。
// 每天直接改同一份棋局，不每天重画界面；兵马的位置由 LIVE 每帧读，真有变化或过了一旬才重画一次。
import { useEffect, useRef, useState } from 'preact/hooks';
import { absDay, dueEvent, startClock, tickDay, XUN, type Note } from '../engine/clock';
import { decide, type Council } from '../engine/tactics';
import type { BattleReport, GameState } from '../engine/types';
import { cnNum, countiesOf, county, yearOf } from '../engine/util';
import { outcome } from '../engine/tale';
import { countyOut } from '../engine/econ';
import { dqm, men } from '../engine/units';
import { councilOn, haltOn } from './Prefs';
import { addStep, wake } from './frame';
import { I } from './icons';
import { tip } from './tip';

/** 四档速度：一秒走几天（一年约六分钟、两分钟、三十六秒、十二秒） */
export const SPEEDS = [1, 3, 10, 30];
export const SPEED_NAME = ['缓', '常', '疾', '飞'];
/** 走着的时候每隔几秒顺手存一次（毫秒）：网页突然关掉，丢的只是这几秒 */
const KEEP = 8000;
const SPEED_HINT = ['一年约六分钟', '一年约两分钟', '一年约三十六秒', '一年约十二秒'];

/** 此刻的棋局和“今天过了几成”，地图每帧来读 */
export const LIVE: { st: GameState | null; f: number; run: boolean } = { st: null, f: 0, run: false };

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
  const R = useRef({ run: false, v: 1, skip: false, acc: 0, dirty: false, pub: 0, kept: 0, id: 1, halted: -99, o });
  R.current.o = o;
  startClock(o.st);
  LIVE.st = o.st;

  const publish = (save = false) => {
    const r = R.current, ns = { ...LIVE.st! };
    LIVE.st = ns; r.dirty = false; r.pub = performance.now();
    if (save) r.kept = r.pub;
    r.o.publish(ns, save);
  };
  const setRun = (on: boolean) => {
    const r = R.current;
    if (on === r.run && !r.skip) return;
    r.run = on; setRun0(on);
    if (!on) { r.skip = false; setSkip0(false); publish(true); }
  };
  const setV = (i: number) => { R.current.v = i; R.current.skip = false; setSkip0(false); setV0(i); if (!R.current.run) setRun(true); };
  const setSkip = () => { const r = R.current; r.skip = true; r.run = true; setSkip0(true); setRun0(true); };
  /** 至多三条：上头已有两条，小事就不挤了；要挤，先挤掉最不要紧、最早的 */
  const say = (n: Note, rep?: BattleReport) => setToasts((all) => {
    const L = all.filter((x) => x.text !== n.text);
    if (!weight(n) && L.length > 1) return L;
    while (L.length > 2) { const low = Math.min(...L.map(weight)); L.splice(L.findIndex((x) => weight(x) === low), 1); }
    return [...L, { ...n, id: R.current.id++, at0: Date.now(), rep }];
  });

  useEffect(() => {
    const step = (now: number, dt: number): boolean => {
      const r = R.current, st = LIVE.st;
      LIVE.run = false;
      if (!st || st.over || !r.run || r.o.held) return false;
      if (dueEvent(st)) { if (r.dirty) publish(); return false; } // 有事等着拿主意
      LIVE.run = true;
      r.acc += dt * SPEEDS[r.skip ? 3 : r.v];
      const t0 = performance.now();
      while (r.acc >= 1 && r.run) {
        r.acc -= 1;
        if (!day(st)) { r.acc = 0; break; }
        if (performance.now() - t0 > 10) { r.acc = Math.min(r.acc, 1); break; } // 机器慢就走慢些，不卡画面
      }
      LIVE.f = Math.min(1, r.acc);
      if (r.dirty && now - r.pub > 280 && LIVE.st === st) publish(now - r.kept > KEEP);
      return true;
    };
    /** 走一天；返回 false 表示停下来了 */
    const day = (st: GameState): boolean => {
      const r = R.current;
      const ask = councilOn() || !!st.tutorial;
      let b = tickDay(st);
      if (b.councils) {
        if (ask) { r.dirty = true; publish(); r.o.onCouncil(b.councils); return false; }
        for (const k of b.councils) decide(st, k, 'auto');
        b = tickDay(st);
      }
      if (b.changed || st.day! % XUN === 0) r.dirty = true;
      const me = st.player;
      const mine = b.rounds.filter((x) => x.att.fac === me || x.def.fac === me);
      if (mine.length) {
        const add = mine.map((x): Pop => { const own = x.att.fac === me ? x.att : x.def, foe = own === x.att ? x.def : x.att; return { id: r.id++, at: x.county, text: `折${men(own.loss)} · 斩${men(foe.loss)}`, bad: own === x.att ? x.d < 0 : x.d > 0 }; });
        setPops((L) => [...L.slice(-6), ...add]);
        r.dirty = true;
      }
      // 月底入账：各城上头浮起收成；刚落成的也报一声（飞快走的时候就不闪了）
      if (!r.skip && r.v < 3) {
        const add: Pop[] = (b.built ?? []).slice(0, 4).map((x) => ({ id: r.id++, at: x.county, text: `${x.name}落成`, bad: false, tone: 'done' }));
        if (b.month) for (const x of harvest(st)) add.push({ id: r.id++, bad: false, ...x });
        if (add.length) { setPops((L) => [...L.slice(-4), ...add]); r.dirty = true; }
      }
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
      else for (const x of b.tac ?? []) { const own = x.att.fac === me ? x.att : x.def, foe = own === x.att ? x.def : x.att; say({ k: 'fight', stop: 1, at: x.county, text: `${county(st, x.county).name}之战${outcome(x, me).t}：折${men(own.loss)}，斩${men(foe.loss)}` }, x); }
      if (st.over || dueEvent(st)) { if (r.skip) stop = true; else { publish(true); return false; } }
      if (stop) { r.run = false; r.skip = false; setRun0(false); setSkip0(false); publish(true); return false; }
      return true;
    };
    const off = addStep(step);
    // 切出去就停，回来不会发现天下已变
    const hide = () => { if (document.hidden && R.current.run) setRun(false); };
    document.addEventListener('visibilitychange', hide);
    return () => { off(); document.removeEventListener('visibilitychange', hide); LIVE.st = null; };
  }, []);

  useEffect(() => { if (o.held && R.current.run) publish(true); }, [o.held]); // 走到一半开了菜单、整页：先存好，从菜单离开也不丢日子
  useEffect(wake); // 走起来了、小窗合上了：叫醒逐帧循环
  return { run, v, skip, toasts, pops, setRun, setV, setSkip, say, drop: (id: number) => setToasts((L) => L.filter((x) => x.id !== id)) };
}
export type Clock = ReturnType<typeof useClock>;

/** 顶栏日期：每帧自己改字，不惊动别处。ce：年号之外再注公元（没有年号时上一行已是公元，不重复） */
export function DateText({ st, ce }: { st: GameState; ce: boolean }) {
  const el = useRef<HTMLSpanElement>(null);
  const bar = useRef<HTMLElement>(null);
  useEffect(() => {
    let was = -1;
    return addStep(() => {
      const s = LIVE.st;
      if (!s || !el.current) return false;
      const k = s.turn * 100 + (s.day ?? 0);
      if (k !== was) { was = k; el.current.textContent = monthDay(s.turn, s.day ?? 0); }
      if (bar.current) bar.current.style.transform = `scaleX(${(((s.day ?? 0) + (LIVE.run ? LIVE.f : 0)) / 90).toFixed(3)})`;
      return false;
    });
  }, []);
  useEffect(wake);
  return <span class="date-sub rt"><b ref={el}>{monthDay(st.turn, st.day ?? 0)}</b>{ce ? ` · 公元 ${yearOf(st.turn)}` : ''}<i class="date-bar"><i ref={bar} /></i></span>;
}

/** 右下角的钟：走 / 停、四档速度、跑到下一件事 */
export function ClockBar({ c, wait, onWait, right, over }: { c: Clock; wait: string | null; onWait?: () => void; right: number; over: boolean }) {
  return (
    <div class={'clock' + (c.run ? ' run' : '')} style={{ right: `${right}px` }}>
      <div class="ck-row">
        {SPEED_NAME.map((n, i) => (
          <button key={n} class={'ck-v' + (c.v === i && !c.skip ? ' on' : '')} disabled={over} onClick={() => c.setV(i)} {...tip({ h: `${n}速`, b: `${SPEED_HINT[i]}。键盘按 ${i + 1}。` })}>{n}</button>
        ))}
        <button class={'ck-v ck-skip' + (c.skip ? ' on' : '')} disabled={over || !!wait} onClick={() => c.setSkip()} {...tip({ h: '推进至下一事件', b: '快速推进，军队抵达、城池攻克、敌军来犯或换季时停止。快捷键 N。' })}>推进至下一事件</button>
      </div>
      <button class={'ck-go' + (wait ? ' wait' : '')} data-sfx="turn" disabled={over || (!!wait && !onWait)} onClick={() => (wait ? onWait?.() : c.setRun(!c.run))} {...tip(wait ? { h: '待决事件', b: '有事件待处理，处理后时间方可推进。点击打开。' } : { h: c.run ? '暂停' : '继续推进', b: '暂停时仍可查看与下令。快捷键：空格。' })}>
        <i class={'ck-i ' + (c.run ? 'ii' : 'tri')} />
        <span><b>{over ? '已结束' : wait ? '待决事件' : c.run ? '暂停' : '推进'}</b><small>{over ? '' : wait ?? (c.skip ? '推进至下一事件' : c.run ? `${SPEED_NAME[c.v]}速` : '已暂停，可下令')}</small></span>
      </button>
    </div>
  );
}

const ICON: Record<Note['k'], string> = { home: 'person', siege: 'swords', lost: 'flag', won: 'flag', arrive: 'arrow', halt: 'hold', foe: 'war', meet: 'swords', season: 'report', fight: 'swords', built: 'prod', tier: 'star', tech: 'sci', news: 'report', mission: 'mission' };
/** 上方的一条条消息：点了去看那地方；要紧的一直留着，寻常的几秒就收（stay：教程里讲到通知的两课留久些；up：右侧面板开着，时间控制左移，消息改排在它上方） */
export function Toasts({ c, hide, stay, up, onGo }: { c: Clock; hide: boolean; stay?: boolean; up?: boolean; onGo: (t: Toast) => void }) {
  const [, tick] = useState(0);
  // 小窗开着时先不露面，合上以后从头计时
  useEffect(() => { if (!hide) for (const x of c.toasts) x.at0 = Date.now(); }, [hide]);
  useEffect(() => { if (!c.toasts.length || hide) return; const t = setInterval(() => { tick((n) => n + 1); for (const x of c.toasts) if (Date.now() - x.at0 > (x.stop === 2 || stay ? 60000 : c.run ? 5000 : 9000)) c.drop(x.id); }, 500); return () => clearInterval(t); }, [c.toasts, c.run, stay]);
  if (!c.toasts.length || hide) return null;
  return (
    <div class={'toasts' + (up ? ' up' : '')}>
      {c.toasts.map((t) => (
        <button key={t.id} class={'toast s' + t.stop + (t.k === 'won' ? ' good' : '')} onClick={() => { c.drop(t.id); onGo(t); }}>
          <I n={ICON[t.k]} s={12} /><span>{t.text}</span>
        </button>
      ))}
    </div>
  );
}
