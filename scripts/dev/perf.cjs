// 量画面：起一个静态服务指着打好的包，用无头浏览器照真人的手法点、拖、走日期，记帧数、卡顿、内存、载入和存档的用时。
//   NODE_PATH=$(npm root -g) node scripts/dev/perf.cjs <网址> <名字> <哪几项,逗号隔开> [存档.json] [zh|en] [降速倍数]
// 项目：load 载入  map 拖地图和缩放  run0..run3 四档走日期  pages 各页开合  order 下令  heap 内存  save 存档
const { chromium } = require('playwright'); const fs = require('fs');
const [url, name, what = 'load,map,run2,run3,pages,order', save = '', lang = 'zh', slow = '4'] = process.argv.slice(2);
const PROBE = () => {
  const P = (window.__perf = { fr: [], long: [], on: false });
  new PerformanceObserver((l) => { for (const e of l.getEntries()) if (P.on) P.long.push(e.duration); }).observe({ entryTypes: ['longtask'] });
  P.start = () => { P.fr = []; P.long = []; P.on = true; let last = 0; const f = (t) => { if (!P.on) return; if (last) P.fr.push(t - last); last = t; requestAnimationFrame(f); }; requestAnimationFrame(f); };
  P.stop = () => {
    P.on = false; const a = [...P.fr].sort((x, y) => x - y), q = (p) => +(a[Math.min(a.length - 1, Math.floor(a.length * p))] ?? 0).toFixed(0), sum = a.reduce((x, y) => x + y, 0);
    return { fps: +(a.length / (sum / 1000)).toFixed(1), p50: q(0.5), p95: q(0.95), p99: q(0.99), max: q(1), jank50: a.filter((x) => x > 50).length, long: P.long.length, longMs: Math.round(P.long.reduce((x, y) => x + y, 0)), worst: Math.round(Math.max(0, ...P.long)) };
  };
  // 点一下到画出来：点击处理 + 下一帧画完
  P.click = (sel, i = 0) => new Promise((ok) => { const el = typeof sel === 'string' ? document.querySelectorAll(sel)[i] : sel; if (!el) return ok(-1); const t = performance.now(); el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 9 })); el.click(); requestAnimationFrame(() => setTimeout(() => ok(+(performance.now() - t).toFixed(0)), 0)); });
};
(async () => {
  const b = await chromium.launch({ args: ['--enable-precise-memory-info'] });
  const c = await b.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, hasTouch: false });
  const p = await c.newPage(); p.setDefaultTimeout(60000);
  const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text().slice(0, 160)));
  await p.addInitScript(PROBE);
  const cdp = await c.newCDPSession(p), out = { name, lang, slow: +slow };
  const heap = async () => { await cdp.send('HeapProfiler.collectGarbage'); await cdp.send('HeapProfiler.collectGarbage'); const { usedSize } = await cdp.send('Runtime.getHeapUsage'); return +(usedSize / 1048576).toFixed(1); };
  const brake = (r) => cdp.send('Emulation.setCPUThrottlingRate', { rate: r });
  const has = (k) => what.split(',').includes(k);
  // —— 载入 ——
  if (has('load')) await brake(+slow);
  let t = Date.now(); await p.goto(`${url}?lang=${lang}`); await p.waitForSelector('[data-menu=settings]'); if (has('load')) out.load = Date.now() - t;
  await brake(1);
  if (save) { await p.evaluate(([s, l]) => { localStorage.setItem('fenhe-rt-cur', s); localStorage.setItem('fenhe-lang', l); localStorage.setItem('fenhe-offered', '1'); localStorage.setItem('fenhe-council', '0'); localStorage.setItem('fenhe-rt-halt', '0'); }, [fs.readFileSync(save, 'utf8'), lang]); await p.reload(); }
  if (save) { await p.waitForSelector('[data-menu=continue]'); await p.waitForTimeout(1500); /* 人看清标题页、伸手去点，少说也要这么久 */ if (has('load')) { await brake(+slow); t = Date.now(); } await p.click('[data-menu=continue]'); }
  else { await p.evaluate(() => localStorage.setItem('fenhe-offered', '1')); await p.waitForTimeout(1500); if (has('load')) { await brake(+slow); t = Date.now(); } await p.click('[data-menu=new]'); await p.waitForSelector('[data-fac=cao]'); if (has('load')) out.pick = Date.now() - t; await p.waitForTimeout(2500); await p.click('[data-fac=cao]'); await p.waitForTimeout(500); t = Date.now(); await p.click('[data-go]'); }
  await p.waitForSelector('.top .date'); if (has('load')) { out.enter = Date.now() - t; await brake(1); }
  await p.waitForTimeout(1500);
  // 开局的提示、待决事件：先收起来
  const clear = async () => { for (let i = 0; i < 12; i++) { const did = await p.evaluate(() => { const o = document.querySelector('.evw-f .ev-opt:not([disabled]), .tw-opts .t-opt:not([disabled]), .tw-f .btn, .guide .btn, .modal .btn'); if (o) { o.click(); return true; } const w = document.querySelector('.win .x, .jw .btn.on'); if (w) { w.click(); return true; } return false; }); if (!did) break; await p.waitForTimeout(120); } };
  await clear();
  out.heap0 = await heap(); out.dom0 = await p.evaluate(() => document.querySelectorAll('*').length);
  await brake(+slow); await p.waitForTimeout(400);
  const rec = async (k, f) => { await p.evaluate(() => window.__perf.start()); await f(); out[k] = await p.evaluate(() => window.__perf.stop()); };
  if (has('map')) {
    await rec('idle', () => p.waitForTimeout(1500));
    await rec('pan', async () => { for (let k = 0; k < 3; k++) { await p.mouse.move(600, 200); await p.mouse.down(); for (let i = 0; i < 36; i++) { await p.mouse.move(600 - i * 10, 200 + Math.sin(i / 6) * 50); await p.waitForTimeout(12); } await p.mouse.up(); await p.waitForTimeout(120); } });
    await rec('zoom', async () => { await p.mouse.move(420, 200); for (let k = 0; k < 2; k++) { for (let i = 0; i < 24; i++) { await p.mouse.wheel(0, -60); await p.waitForTimeout(16); } for (let i = 0; i < 24; i++) { await p.mouse.wheel(0, 60); await p.waitForTimeout(16); } } await p.waitForTimeout(300); });
  }
  for (const v of [0, 1, 2, 3]) if (has('run' + v)) {
    const day = () => p.evaluate(() => document.querySelector('.date-main')?.textContent + ' ' + document.querySelector('.date-sub b')?.textContent);
    const d0 = await day(); let halts = 0;
    await p.keyboard.press(String(v + 1));
    await rec('run' + v, async () => { const end = Date.now() + (v === 3 ? 12000 : 9000); while (Date.now() < end) { await p.waitForTimeout(250); const stuck = await p.evaluate(() => !!document.querySelector('.win, .ck-go.wait') || !document.querySelector('.clock.run')); if (stuck) { halts++; await clear(); await p.keyboard.press(String(v + 1)); } } });
    if (await p.$('.clock.run')) await p.keyboard.press('Space'); await clear(); out['run' + v].days = `${d0} → ${await day()}`; out['run' + v].halts = halts;
    await p.waitForTimeout(300);
  }
  if (has('pages')) {
    out.pages = {};
    const n = await p.evaluate(() => document.querySelectorAll('.groups .grp').length);
    for (let i = 0; i < n; i++) {
      const lab = await p.evaluate((i) => document.querySelectorAll('.groups .grp')[i].innerText.replace(/\s+/g, ''), i);
      out.pages[lab] = await p.evaluate((i) => window.__perf.click('.groups .grp', i), i); await p.waitForTimeout(500);
      const tabs = await p.evaluate(() => document.querySelectorAll('.sheet .stab, .sheet [data-sheet]').length);
      for (let k = 0; k < tabs; k++) { const tl = await p.evaluate((k) => document.querySelectorAll('.sheet .stab, .sheet [data-sheet]')[k]?.innerText.replace(/\s+/g, '') ?? '', k); const ms = await p.evaluate((k) => window.__perf.click('.sheet .stab, .sheet [data-sheet]', k), k); if (tl) out.pages[lab + '/' + tl] = ms; await p.waitForTimeout(350); }
      await p.keyboard.press('Escape'); await p.evaluate(() => { const x = document.querySelector('.sheet .x, .tpage .x, .sheet-x, [aria-label="关闭"], [aria-label="Close"]'); x?.click(); }); await p.waitForTimeout(250);
    }
  }
  if (has('heap')) { out.heap1 = await heap(); out.dom1 = await p.evaluate(() => document.querySelectorAll('*').length); }
  out.errs = errs.slice(0, 3);
  console.log(JSON.stringify(out, null, 1).replace(/\{\n\s+"fps"[^}]+\}/g, (s) => s.replace(/\s+/g, ' ')));
  await b.close();
})().catch((e) => { console.log(name, String(e).slice(0, 600)); process.exit(1); });
