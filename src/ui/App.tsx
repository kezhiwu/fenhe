import { useEffect, useState } from 'preact/hooks';
import { newGame } from '../engine/game';
import type { GameState } from '../engine/types';
import { SCENARIOS } from '../data/scenarios';
import { Game } from './Game';
import { installAudio, setMusic } from './audio';
import { Modal } from './common';
import { CATS, CODEX } from './codex';
import { Rich } from './tip';
import { I } from './icons';
import { SoundCtl } from './Sound';
import { LangCtl } from './LangCtl';
import { PickScreen, TitleScreen } from './Title';
import { listSaves, loadCurrent, saveCurrent } from './saves';
import { SaveBook } from './SaveBook';
import { PlayCtl, safeInsets } from './Prefs';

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
  const [st, setSt] = useState<GameState | null>(null);
  const [saved, setSaved] = useState<GameState | null>(loadCurrent);
  const [mode, setMode] = useState<'random' | 'expected'>('random');
  const [dismissRotate, setDismissRotate] = useState(false);
  const { scale, x, y, portrait } = useStageScale();
  useEffect(() => { installAudio(); }, []);
  useEffect(() => { if (!st) setMusic('menu'); }, [!!st]);

  const update = (s: GameState) => { setSt(s); saveCurrent(s); setSaved(s); };
  const start = (player: string, scenario: string, tutorial = false) => update(newGame({ player, scenario, mode, tutorial }));
  const quit = () => setSt(null);

  return (
    <div class="viewport">
      <div class="stage" style={{ width: `${W}px`, height: `${H}px`, left: `${x}px`, top: `${y}px`, transform: `translate(-50%, -50%) scale(${scale})` }}>
        {st ? (
          <Game key={st.seed + ':' + st.t0} st={st} onChange={update} onLoad={update} onQuit={quit} onRestart={() => { saveCurrent(null); setSaved(null); setSt(null); }} />
        ) : (
          <Menu saved={saved} mode={mode} setMode={setMode} onStart={start} onContinue={() => saved && setSt(saved)} onLoad={update} />
        )}
      </div>
      {portrait && !dismissRotate && (
        <div class="rotate">
          <div class="rotate-card">
            <div class="rotate-icon">⟲</div>
            <p>请把手机横过来玩</p>
            <button class="btn" onClick={() => setDismissRotate(true)}>仍然继续</button>
          </div>
        </div>
      )}
    </div>
  );
}

function Menu(p: { saved: GameState | null; mode: 'random' | 'expected'; setMode: (m: 'random' | 'expected') => void; onStart: (f: string, sc: string, tut?: boolean) => void; onContinue: () => void; onLoad: (s: GameState) => void }) {
  const [help, setHelp] = useState(false);
  const [book, setBook] = useState(false);
  const sv = listSaves();
  const hasSaves = sv.auto.length > 0 || sv.slots.some(Boolean);
  const [cfg, setCfg] = useState(false);
  const [screen, setScreen] = useState<'title' | 'pick'>('title');
  const tut = SCENARIOS.find((x) => x.tutorial);
  return (
    <div class="menu">
      {screen === 'title' ? (
        <TitleScreen saved={p.saved} onContinue={p.onContinue} onLoad={hasSaves ? () => setBook(true) : undefined} onNew={() => setScreen('pick')} onTutorial={() => tut && p.onStart(tut.tutorial!, tut.id, true)} onBook={() => setHelp(true)} onSettings={() => setCfg(true)} />
      ) : (
        <PickScreen onBack={() => setScreen('title')} onStart={(f, sc) => p.onStart(f, sc)} />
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
          <p class="info">随机：胜负有几分天意。期望值：按平均结果结算。新开一局起效。</p>
          <SoundCtl />
          <PlayCtl />
          <p class="info" style={{ marginTop: '8px' }}>海岸线与大河取自 Natural Earth 公开数据；正文字体为文鼎 PL 中楷（Arphic Public License）；英文字体 EB Garamond、Cormorant Garamond（SIL Open Font License）。</p>
        </Modal>
      )}
    </div>
  );
}

/** 典籍：词条库的目录，可检索，词条之间可跳转 */
export function Help({ onClose, start }: { onClose: () => void; start?: string }) {
  const [cur, setCur] = useState(start && CODEX[start] ? start : 'season');
  const [kw, setKw] = useState('');
  const ids = Object.keys(CODEX);
  const hits = kw ? ids.filter((id) => CODEX[id].t.includes(kw) || CODEX[id].b.includes(kw)) : ids;
  const e = CODEX[cur];
  const back = ids.filter((id) => id !== cur && CODEX[id].b.includes(`[[${cur}`));
  return (
    <div class="modal-back" onClick={onClose}>
      <div class="modal help codex" onClick={(ev) => ev.stopPropagation()}>
        <div class="cx-l">
          <input class="cx-q" placeholder="检索词条" value={kw} onInput={(ev) => setKw((ev.target as HTMLInputElement).value.trim())} />
          {CATS.map((c) => { const xs = hits.filter((id) => CODEX[id].c === c); return xs.length ? (
            <div key={c} class="cx-cat"><b>{c}</b>{xs.map((id) => <a key={id} class={id === cur ? 'on' : ''} onClick={() => setCur(id)}>{CODEX[id].t}</a>)}</div>
          ) : null; })}
          {!hits.length && <div class="muted">无此词条</div>}
        </div>
        <div class="cx-r">
          <div class="cx-h"><h2>{e.t}</h2><small>{e.c}</small><button class="x" onClick={onClose} aria-label="合上"><I n="close" /></button></div>
          <p class="cx-b"><Rich text={e.b} onGo={setCur} /></p>
          {back.length > 0 && <div class="cx-see"><span>相关</span>{back.map((id) => <a key={id} onClick={() => setCur(id)}>{CODEX[id].t}</a>)}</div>}
        </div>
      </div>
    </div>
  );
}
