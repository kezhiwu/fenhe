import { LANG, type Lang, setLang } from '../../i18n/lang';
import { LIVE, settle } from '../state/live';
import { flush, saveCurrent, saveTeach } from '../state/saves';

const BACK = 'fenhe-back';

/** 设置里的语言切换。换语言要重载整页；在棋局里换的，存好当前棋局，重载后直接回到局中。
 *  两个按钮各用本语言写，所以不经过翻译（data-notr） */
export function LangCtl() {
  const opts: [Lang, string][] = [['zh', '中文'], ['en', 'English']];
  const pick = async (k: Lang) => {
    if (LANG === k) return;
    if (LIVE.st) {
      settle();
      if (LIVE.st.tutorial) void saveTeach(LIVE.st); else saveCurrent(LIVE.st);
      try { sessionStorage.setItem(BACK, LIVE.st.tutorial ? 'teach' : '1'); } catch { /* 从“继续棋局”回去 */ }
    }
    await flush(true);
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

/** 刚在棋局里（或教学局里）换过语言：是就回到局中（只问一次） */
export function backFromLang(): 'game' | 'teach' | null {
  try { const v = sessionStorage.getItem(BACK); sessionStorage.removeItem(BACK); return v === '1' ? 'game' : v === 'teach' ? 'teach' : null; } catch { return null; }
}
