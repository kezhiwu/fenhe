import { useEffect, useState } from 'preact/hooks';
import type { GameState, Level } from '../../engine/core/types';
import { newGame } from '../../engine/game/start';
import { type LessonId, teachGame } from '../../engine/game/teach';
import { Help } from '../kit/Help';
import { Modal } from '../kit/common';
import { nowPlaying } from '../kit/crash';
import { dress } from '../kit/dress';
import { SoundCtl } from '../sound/Sound';
import { installAudio, setMusic } from '../sound/audio';
import { PlayCtl, safeInsets } from '../state/Prefs';
import { LIVE, settle } from '../state/live';
import { listSaves, loadCurrent, loadTeach, saveCurrent, saveTeach } from '../state/saves';
import { LessonList } from '../teach/List';
import { lessonsDone } from '../teach/progress';
import { Game } from './Game';
import { CopyErrors, Guard } from './Guard';
import { backFromLang, LangCtl } from './LangCtl';
import { Rescue, SaveBook } from './SaveBook';
import { PickScreen, TitleScreen } from './Title';
import { warmUp } from './warm';

const W = 844, H = 390;

/** 舞台按安全区缩放、居中在安全区里 */
function useStageScale() {
  const calc = () => {
    const i = safeInsets();
    const aw = window.innerWidth - i.l - i.r, ah = window.innerHeight - i.t - i.b;
    return { scale: Math.min(aw / W, ah / H), x: i.l + aw / 2, y: i.t + ah / 2 };
  };
  const [box, setBox] = useState(calc);
  const [portrait, setPortrait] = useState(window.innerHeight > window.innerWidth);
  useEffect(() => {
    const on = () => { setBox(calc()); setPortrait(window.innerHeight > window.innerWidth); };
    window.addEventListener('resize', on);
    window.addEventListener('orientationchange', on);
    return () => { window.removeEventListener('resize', on); window.removeEventListener('orientationchange', on); };
  }, []);
  return { ...box, portrait };
}

export function App() {
  const [st, setSt] = useState<GameState | null>(() => { const b = backFromLang(); return b === 'game' ? loadCurrent() : b === 'teach' ? loadTeach() : null; });
  const [round, setRound] = useState(0); // 第几次开课：每开一课，界面从头来过
  const [saved, setSaved] = useState<GameState | null>(loadCurrent);
  const [mode, setMode] = useState<'random' | 'expected'>('random');
  const [dismissRotate, setDismissRotate] = useState(false);
  const { scale, x, y, portrait } = useStageScale();
  useEffect(() => { installAudio(); warmUp(); }, []);
  useEffect(() => { if (!st) setMusic('menu'); }, [!!st]);

  // quiet：钟在走时每旬只换画面，停下来才写盘。写盘在后台，真写的时候才取最新的棋局
  const update = (s: GameState, quiet = false) => {
    setSt(s);
    if (quiet) return;
    if (s.tutorial) { void saveTeach(s); return; } // 教学局不碰正式的存档
    saveCurrent(s);
    setSaved(s);
  };
  const drop = () => { saveCurrent(null); setSaved(null); setSt(null); };
  const start = (player: string, scenario: string, level: Level) => update(newGame({ player, scenario, mode, level }));
  const quit = () => { settle(); if (LIVE.st && !LIVE.st.tutorial) setSaved(LIVE.st); setSt(null); };
  const teach = (id: LessonId) => { setRound(round + 1); update(teachGame(id)); };
  const resume = () => { setRound(round + 1); setSt(loadTeach()); };
  nowPlaying(st);
  dress(st?.player, st?.t0); // 玩海外之国，界面上的名目换成当地的

  return (
    <div class="viewport">
      <div class="stage" style={{ width: `${W}px`, height: `${H}px`, left: `${x}px`, top: `${y}px`, transform: `translate(-50%, -50%) scale(${scale})` }}>
        <Guard onLoad={(s) => update(s)} onHome={() => { setSaved(loadCurrent()); setSt(null); }}>{st ? (
          <Game key={st.tutorial ? 'teach' + round : st.seed + ':' + st.t0} st={st} onChange={update} onLoad={(s) => update(s)} onQuit={quit} onRestart={drop} onLesson={(id) => (id ? teach(id) : resume())} />
        ) : (
          <Menu saved={saved} mode={mode} setMode={setMode} onStart={start} onContinue={() => saved && setSt(saved)} onLoad={(s) => update(s)} onLesson={teach} onResume={resume} />
        )}</Guard>
      </div>
      {portrait && !dismissRotate && (
        <div class="rotate">
          <div class="rotate-card">
            <div class="rotate-icon">⟲</div>
            <p>请将设备横置</p>
            <button class="btn" onClick={() => setDismissRotate(true)}>仍然继续</button>
          </div>
        </div>
      )}
    </div>
  );
}

/** 头一回开新局时问一声要不要先学教程，只问一次 */
const OFFER = 'fenhe-offered';
const offered = () => { try { const on = localStorage.getItem(OFFER) === '1'; localStorage.setItem(OFFER, '1'); return on; } catch { return true; } };

function Menu(p: { saved: GameState | null; mode: 'random' | 'expected'; setMode: (m: 'random' | 'expected') => void; onStart: (f: string, sc: string, lv: Level) => void; onContinue: () => void; onLoad: (s: GameState) => void; onLesson: (id: LessonId) => void; onResume: () => void }) {
  const [help, setHelp] = useState(false);
  const [book, setBook] = useState(false);
  const sv = listSaves();
  const hasSaves = sv.auto.length > 0 || sv.slots.some(Boolean);
  const [cfg, setCfg] = useState(false);
  const [screen, setScreen] = useState<'title' | 'pick' | 'teach'>('title');
  const [offer, setOffer] = useState(false);
  const novice = !p.saved && !hasSaves && !lessonsDone().size, T = loadTeach()?.tutorial;
  return (
    <div class="menu">
      {screen === 'title' ? (
        <TitleScreen saved={p.saved} novice={novice} onContinue={p.onContinue} onLoad={hasSaves ? () => setBook(true) : undefined} onNew={() => (novice && !offered() ? setOffer(true) : setScreen('pick'))} onTutorial={() => setScreen('teach')} onBook={() => setHelp(true)} onSettings={() => setCfg(true)} />
      ) : screen === 'teach' ? (
        <LessonList cur={T?.id} at={T?.i} onPick={p.onLesson} onResume={p.onResume} onClose={() => setScreen('title')} />
      ) : (
        <PickScreen onBack={() => setScreen('title')} onStart={(f, sc, lv) => p.onStart(f, sc, lv)} />
      )}
      {offer && (
        <Modal title="新手教程" icon="mission" onClose={() => setOffer(false)} cls="small">
          <p class="info">尚未进行过新手教程。教程共十三课，逐项讲解界面、营建、人物、作战与外交，前六课约半小时，可随时退出，进度保留。</p>
          <div class="acts2" style={{ marginTop: '10px' }}>
            <button class="btn" data-offer="teach" onClick={() => { setOffer(false); setScreen('teach'); }}>进入教程</button>
            <button class="btn ghost" data-offer="new" onClick={() => { setOffer(false); setScreen('pick'); }}>直接开局</button>
          </div>
        </Modal>
      )}
      <Rescue />
      {help && <Help onClose={() => setHelp(false)} />}
      {book && <SaveBook onLoad={p.onLoad} onClose={() => setBook(false)} />}
      {cfg && (
        <Modal title="设置" icon="sound" onClose={() => setCfg(false)} cls="small">
          <LangCtl />
          <div class="cfg-row"><b>战斗结算</b>
            <div class="seg">
              <button class={p.mode === 'random' ? 'on' : ''} onClick={() => p.setMode('random')}>随机</button>
              <button class={p.mode === 'expected' ? 'on' : ''} onClick={() => p.setMode('expected')}>期望值</button>
            </div>
          </div>
          <p class="info">随机：战斗结果带有随机波动。期望值：按平均结果结算。新开一局后生效。</p>
          <SoundCtl />
          <PlayCtl />
          <CopyErrors row />
          <p class="info" style={{ marginTop: '8px' }}>海岸线与大河取自 Natural Earth 公开数据；正文字体为文鼎 PL 中楷（Arphic Public License）；英文字体 EB Garamond、Cormorant Garamond（SIL Open Font License）。</p>
        </Modal>
      )}
    </div>
  );
}
