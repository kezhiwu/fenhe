import { flush } from './saves';
import { LANG, setLang, type Lang } from '../i18n/lang';

/** 设置里的语言切换。两个按钮各用本语言写，所以不经过翻译（data-notr） */
export function LangCtl() {
  const opts: [Lang, string][] = [['zh', '中文'], ['en', 'English']];
  return (
    <div class="cfg-row lang-row"><b>{LANG === 'en' ? 'Language' : '语言'}</b>
      <div class="seg" data-notr>
        {opts.map(([k, label]) => (
          <button key={k} class={LANG === k ? 'on' : ''} lang={k} onClick={() => { if (LANG !== k) void flush().then(() => setLang(k)); }}>{label}</button>
        ))}
      </div>
    </div>
  );
}
