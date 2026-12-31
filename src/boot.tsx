import { render } from 'preact';
import { startDomTranslate } from './i18n/dom';
import { EN } from './i18n/lang';
import { learnNames } from './i18n/learn';
import { watchErrors } from './ui/kit/crash';
import { openSaves } from './ui/state/saves';
import { App } from './ui/app/App';
import './ui/css/style.css';
import './ui/css/tree.css';
import './ui/css/teach.css';
import './ui/css/battle.css';
import './ui/css/war.css';
import './ui/css/modes.css';
import './ui/css/edge.css';
import './ui/css/phone.css';
import './ui/app/fonts';

document.documentElement.lang = EN ? 'en' : 'zh-CN';
document.title = EN ? 'Fenhe' : '分合';
watchErrors();
await openSaves(); // 目录和当前棋局先读进来，开始界面才知道有没有可继续的局
render(<App />, document.getElementById('app')!);
if (EN) {
  learnNames();
  startDomTranslate();
}
