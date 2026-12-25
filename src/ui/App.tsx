import { useEffect, useState } from 'preact/hooks';
import { newGame } from '../engine/game';
import type { GameState, Level } from '../engine/types';
import { Game } from './Game';
import { Help } from './Help';
import { LIVE } from './clock';
import { nowPlaying } from './crash';
import { CopyErrors, Guard } from './Guard';
import { backFromLang, LangCtl } from './LangCtl';
import { installAudio, setMusic } from './audio';
import { Modal } from './common';
import { SoundCtl } from './Sound';
import { PickScreen, TitleScreen } from './Title';
import { listSaves, loadCurrent, saveCurrent } from './saves';
import { SaveBook } from './SaveBook';
import { PlayCtl, safeInsets } from './Prefs';
import { dress } from './dress';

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
  const [st, setSt] = useState<GameState | null>(() => (backFromLang() ? loadCurrent() : null));
  const [saved, setSaved] = useState<GameState | null>(loadCurrent);
  const [mode, setMode] = useState<'random' | 'expected'>('random');
  const [dismissRotate, setDismissRotate] = useState(false);
  const { scale, x, y, portrait } = useStageScale();
  useEffect(() => { installAudio(); }, []);
  useEffect(() => { if (!st) setMusic('menu'); }, [!!st]);

  // quiet：钟在走时每旬只换画面，停下来才写盘。写盘在后台，真写的时候才取最新的棋局
  const update = (s: GameState, quiet = false) => {
    setSt(s);
    if (quiet) return;
    saveCurrent(() => (LIVE.st?.seed === s.seed && LIVE.st.t0 === s.t0 ? LIVE.st : s));
    setSaved(s);
  };
  const drop = () => { saveCurrent(null); setSaved(null); setSt(null); };
  const start = (player: string, scenario: string, level: Level) => update(newGame({ player, scenario, mode, level }));
  const quit = () => setSt(null);
  nowPlaying(st);
  dress(st?.player, st?.t0); // 玩海外之国，界面上的名目换成当地的

  return (
    <div class="viewport">
      <div class="stage" style={{ width: `${W}px`, height: `${H}px`, left: `${x}px`, top: `${y}px`, transform: `translate(-50%, -50%) scale(${scale})` }}>
        <Guard onLoad={(s) => update(s)} onHome={() => { setSaved(loadCurrent()); setSt(null); }}>{st ? (
          <Game key={st.seed + ':' + st.t0} st={st} onChange={update} onLoad={(s) => update(s)} onQuit={quit} onRestart={drop} />
        ) : (
          <Menu saved={saved} mode={mode} setMode={setMode} onStart={start} onContinue={() => saved && setSt(saved)} onLoad={(s) => update(s)} />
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

function Menu(p: { saved: GameState | null; mode: 'random' | 'expected'; setMode: (m: 'random' | 'expected') => void; onStart: (f: string, sc: string, lv: Level) => void; onContinue: () => void; onLoad: (s: GameState) => void }) {
  const [help, setHelp] = useState(false);
  const [book, setBook] = useState(false);
  const sv = listSaves();
  const hasSaves = sv.auto.length > 0 || sv.slots.some(Boolean);
  const [cfg, setCfg] = useState(false);
  const [screen, setScreen] = useState<'title' | 'pick'>('title');
  return (
    <div class="menu">
      {screen === 'title' ? (
        <TitleScreen saved={p.saved} onContinue={p.onContinue} onLoad={hasSaves ? () => setBook(true) : undefined} onNew={() => setScreen('pick')} onBook={() => setHelp(true)} onSettings={() => setCfg(true)} />
      ) : (
        <PickScreen onBack={() => setScreen('title')} onStart={(f, sc, lv) => p.onStart(f, sc, lv)} />
      )}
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
