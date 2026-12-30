// 兜底：画面或结算出了错，不留白屏，换成一张出错页，能从最近的存档接着玩。
import { Component, type ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import type { GameState } from '../../engine/core/types';
import { Modal } from '../kit/common';
import { copyDiagnosis, onHalt, report, slips } from '../kit/crash';
import { listSaves } from '../state/saves';
import { SaveBook } from './SaveBook';

export class Guard extends Component<{ onLoad: (s: GameState) => void; onHome: () => void; children: ComponentChildren }, { bad: boolean }> {
  override state = { bad: false };
  override componentDidMount() { onHalt(() => this.setState({ bad: true })); }
  override componentWillUnmount() { onHalt(null); }
  override componentDidCatch(e: unknown) { report('render', e); this.setState({ bad: true }); }
  render() {
    if (!this.state.bad) return this.props.children;
    const back = (f: () => void) => { f(); this.setState({ bad: false }); };
    return <Crash onLoad={(s) => back(() => this.props.onLoad(s))} onHome={() => back(this.props.onHome)} />;
  }
}

function Crash(p: { onLoad: (s: GameState) => void; onHome: () => void }) {
  const [book, setBook] = useState(false);
  const has = listSaves().auto.length > 0 || listSaves().slots.some(Boolean);
  return (
    <div class="menu">
      <Modal title="史官搁笔" icon="report" cls="small crash">
        <p>游戏运行出错，无法继续。每季均有自动存档，可从最近的存档继续。</p>
        <div class="crash-a">
          {has && <button class="btn" onClick={() => setBook(true)}>打开存档</button>}
          <button class="btn ghost" onClick={p.onHome}>回主菜单</button>
          <CopyErrors />
        </div>
        <p class="info">出错信息仅保存于本机，不会自动外传。可复制后发送给作者以便修复。</p>
      </Modal>
      {book && <SaveBook onLoad={p.onLoad} onClose={() => setBook(false)} />}
    </div>
  );
}

/** 复制出错信息；没出过错就不露面（出错页上总在） */
export function CopyErrors({ row }: { row?: boolean }) {
  const [done, setDone] = useState<boolean | null>(null);
  if (row && !slips()) return null;
  const b = <button class={row ? 'mini' : 'btn ghost'} onClick={() => void copyDiagnosis().then(setDone)}>{done === null ? '复制出错信息' : done ? '已复制' : '复制失败'}</button>;
  return row ? <div class="cfg-row"><b>出错记录</b>{b}</div> : b;
}
