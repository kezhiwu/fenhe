import { useState } from 'preact/hooks';
import { EN } from '../../i18n/lang';
import { tr } from '../../i18n/tr';
import { CATS, CODEX } from './codex';
import { I } from './icons';
import { Rich } from './tip';

/** 英文检索不分大小写，也不分直的、弯的撇号 */
const plain = (s: string) => s.toLowerCase().replace(/[‘’]/g, "'");

/** 典籍：词条库的目录，可检索，词条之间可跳转 */
export function Help({ onClose, start }: { onClose: () => void; start?: string }) {
  const [cur, setCur] = useState(start && CODEX[start] ? start : 'season');
  const [kw, setKw] = useState('');
  const ids = Object.keys(CODEX);
  const has = (s: string) => (EN ? plain(tr(s)).includes(plain(kw)) : s.includes(kw));
  const hits = kw ? ids.filter((id) => has(CODEX[id].t) || has(CODEX[id].b)) : ids;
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
