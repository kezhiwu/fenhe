// 存档簿：3 个手动档 + 最近 5 季自动存档；棋局中可存入，开始界面只能读取
import { useState } from 'preact/hooks';
import { scenarioById } from '../../data/scenarios';
import { EN } from '../../i18n/lang';
import type { GameState } from '../../engine/core/types';
import { dateOf } from '../../engine/core/util';
import { Modal } from '../kit/common';
import { sfx } from '../sound/audio';
import { deleteSave, listSaves, loadSave, type SaveMeta, saveSlot, takeRescue } from '../state/saves';

const two = (n: number) => String(n).padStart(2, '0');
const when = (at: number) => { const d = new Date(at); return `${d.getMonth() + 1}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`; };

export function saveLabel(m: SaveMeta) {
  const d = dateOf(m.turn);
  return { h: `${m.fac} · ${d.era}${d.season}`, s: `${scenarioById(m.scenario).name} · 第 ${m.turn - m.t0 + 1} 季` };
}

/** 开机时当前棋局读不出来：说清楚改用了哪一份 */
export function Rescue() {
  const [r, setR] = useState(takeRescue);
  if (!r) return null;
  const close = () => setR(null);
  return (
    <Modal title="存档" icon="report" onClose={close} cls="small">
      <p class="info">{r === 'none' ? '当前战役的存档无法读取，可能写入时中断，或来自更新的版本；亦无可用的自动存档。' : `当前战役的存档无法读取，已改用自动存档：${saveLabel(r).h}。`}</p>
      <div class="acts2" style={{ marginTop: '10px' }}><button class="btn" onClick={close}>确认</button></div>
    </Modal>
  );
}

export function SaveBook({ st, onLoad, onClose }: { st?: GameState; onLoad: (s: GameState) => void; onClose: () => void }) {
  const [, setTick] = useState(0);
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState<string | null>(null); // 覆盖/删除前再点一次确认
  const [sorry, setSorry] = useState('');
  const m = listSaves();
  const refresh = () => setTick((t) => t + 1);
  const load = async (x: SaveMeta) => { setBusy(true); const s = await loadSave(x); setBusy(false); if (s) { sfx('choose'); onLoad(s); onClose(); } else setSorry('该存档无法读取，可能写入时中断，或来自更新的版本。请选择其他存档。'); };
  const store = async (i: number) => { if (!st) return; setBusy(true); const ok = await saveSlot(st, i); setBusy(false); setSorry(ok ? '' : '存档写入失败，可能因存储空间不足。'); setAsk(null); if (ok) sfx('coin'); refresh(); };
  const row = (x: SaveMeta | null, i: number | null) => {
    const lb = x ? saveLabel(x) : null;
    const id = x?.key ?? `empty-${i}`;
    return (
      <div key={id} class={'sv-row' + (x ? '' : ' empty')}>
        <span class="sv-n" data-notr>{i !== null ? (EN ? '123' : '壹贰叁')[i] : EN ? 'A' : '自'}</span>
        <div class="sv-t">{lb ? <><b>{lb.h}</b><small>{lb.s}<span class="sv-when">{when(x!.at)}</span></small></> : <small>空档</small>}</div>
        <div class="sv-acts">
          {i !== null && st && (ask === 'save' + i
            ? <button class="mini on" disabled={busy} onClick={() => store(i)}>确认覆盖</button>
            : <button class="mini" disabled={busy} onClick={() => (x ? setAsk('save' + i) : store(i))}>存入</button>)}
          {x && <button class="mini" disabled={busy} onClick={() => load(x)}>读取</button>}
          {x && (ask === 'del' + x.key
            ? <button class="mini bad" onClick={() => { setAsk(null); void deleteSave(x).then(refresh); }}>确认删除</button>
            : <button class="mini ghost" onClick={() => setAsk('del' + x.key)} aria-label="删除">删</button>)}
        </div>
      </div>
    );
  };
  return (
    <Modal title="存档" icon="report" onClose={onClose} cls="savebook">
      {sorry && <p class="sv-sorry">{sorry}</p>}
      <div class="sv-h">手动存档</div>
      {m.slots.map((x, i) => row(x, i))}
      <div class="sv-h">自动存档<small>每季结束前自动存档，保留最近五季</small></div>
      {m.auto.length ? m.auto.map((x) => row(x, null)) : <p class="info">尚无自动存档。</p>}
    </Modal>
  );
}
