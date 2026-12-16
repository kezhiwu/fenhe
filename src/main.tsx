import { render } from 'preact';
import { App } from './ui/App';
import './ui/style.css';
import './ui/fonts';
import { EN } from './i18n/lang';
import { startDomTranslate } from './i18n/dom';

document.documentElement.lang = EN ? 'en' : 'zh-CN';
render(<App />, document.getElementById('app')!);
if (EN) startDomTranslate();
