import { render } from 'preact';
import { App } from './ui/App';
import './ui/style.css';
import './ui/tree.css';
import './ui/teach.css';
import './ui/fonts';
import { watchErrors } from './ui/crash';
import { openSaves } from './ui/saves';
import { EN } from './i18n/lang';
import { startDomTranslate } from './i18n/dom';
import { knowNames } from './i18n/tr';
import { LADIES } from './data/ladies';
import { TRIBE, TRIBE_CHARS } from './data/tribes';
import { SITES } from './data/sites';
import { CHARS } from './data/world';

document.documentElement.lang = EN ? 'en' : 'zh-CN';
document.title = EN ? 'Fenhe' : '分合';
watchErrors();
await openSaves(); // 目录和当前棋局先读进来，开始界面才知道有没有可继续的局
render(<App />, document.getElementById('app')!);
if (EN) {
  knowNames([...CHARS.map((c) => c[1]), ...TRIBE_CHARS.map((c) => c[1]), ...LADIES.map((l) => l.name)], Object.values(TRIBE).flatMap((t) => (t.native ? [t.name, t.native] : [t.name])), SITES.map((s) => s.name));
  startDomTranslate();
}
