import { defineConfig, type Plugin } from 'vite';
import preact from '@preact/preset-vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

/** 打成一个文件以后，把几兆的脚本从页首挪到正文末尾：浏览器先画出载入画面，再读脚本 */
const scriptLast: Plugin = {
  name: 'script-last', enforce: 'post',
  generateBundle(_, bundle) {
    const page = bundle['index.html'];
    if (page?.type !== 'asset') return;
    const html = String(page.source), a = html.indexOf('<script type="module"'), z = html.indexOf('</script>', a) + 9, end = html.lastIndexOf('</body>');
    if (a < 0 || end < z) return;
    page.source = `${html.slice(0, a).trimEnd()}\n${html.slice(z, end).trimStart()}${html.slice(a, z)}\n${html.slice(end)}`;
  },
};

export default defineConfig({
  plugins: [preact(), viteSingleFile(), scriptLast],
  test: { globals: true, testTimeout: 120000 },
});
