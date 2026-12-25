import { LANG, setLang, type Lang } from '../i18n/lang';
import { LIVE } from './clock';
import { flush, saveCurrent } from './saves';

const BACK = 'fenhe-back';

/** 设置里的语言切换。换语言要重载整页；在棋局里换的，存好当前棋局，重载后直接回到局中。
 *  两个按钮各用本语言写，所以不经过翻译（data-notr） */
export function LangCtl() {
  const opts: [Lang, string][] = [['zh', '中文'], ['en', 'English']];
  const pick = async (k: Lang) => {
    if (LANG === k) return;
    if (LIVE.st) {
      saveCurrent(() => LIVE.st);
      try { sessionStorage.setItem(BACK, '1'); } catch { /* 从“继续棋局”回去 */ }
    }
    await flush();
    setLang(k);
  };
  return (
    <div class="cfg-row lang-row"><b>语言</b>
      <div class="seg" data-notr>
        {opts.map(([k, label]) => <button key={k} class={LANG === k ? 'on' : ''} lang={k} data-lang={k} onClick={() => void pick(k)}>{label}</button>)}
      </div>
    </div>
  );
}

/** 刚在棋局里换过语言：是就回到局中（只问一次） */
export function backFromLang(): boolean {
  try { const on = sessionStorage.getItem(BACK) === '1'; sessionStorage.removeItem(BACK); return on; } catch { return false; }
}
