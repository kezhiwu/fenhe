// 随机乱点：在真网页上看得见什么点什么，报错、崩溃页、日子不走、漏译都记下来，连同出事之前点过的几下。改了界面以后中英各跑一两分钟。
//   node scripts/dev/monkey.cjs <网址> <存档.json|new> <种子> <秒> [zh|en] [mouse|touch]
//   SHOT=图.png 收尾截一张；要先 npm run build，再给 dist 起一个静态服务。playwright 装在全局时先 export NODE_PATH=$(npm root -g)
const { chromium } = require('playwright'); const fs = require('fs');
const [url, save, seed = '1', secs = '40', lang = 'zh', how = 'mouse'] = process.argv.slice(2);
let s = Number(seed) * 7919 + 17; const R = (n) => { s = (s * 1103515245 + 12345) & 0x7fffffff; return Math.floor((s / 0x80000000) * n); };
(async () => {
  const b = await chromium.launch(); const c = await b.newContext({ viewport: { width: 844, height: 390 }, hasTouch: how === 'touch', isMobile: how === 'touch' }); const p = await c.newPage(); p.setDefaultTimeout(4000);
  const errs = new Map(), trail = []; const err = (t) => { const k = t.slice(0, 260); if (!errs.has(k)) errs.set(k, trail.slice(-5).join(' → ')); };
  p.on('pageerror', (e) => err('页面报错 ' + (e.stack ?? e.message))); p.on('console', (m) => { if (m.type() === 'error') err('控制台 ' + m.text()); });
  await p.goto(url + '?lang=' + lang); await p.waitForSelector('[data-menu=settings]');
  await p.evaluate(([v, l]) => { if (v) localStorage.setItem('fenhe-rt-cur', v); localStorage.setItem('fenhe-lang', l); localStorage.setItem('fenhe-offered', '1'); }, [save === 'new' ? '' : fs.readFileSync(save, 'utf8'), lang]); await p.reload();
  if (save !== 'new') { await p.waitForSelector('[data-menu=continue]'); await p.click('[data-menu=continue]'); } else { await p.waitForSelector('[data-menu=new]'); await p.click('[data-menu=new]'); await p.waitForSelector('[data-fac]'); const L = await p.$$('[data-fac]'); await L[R(Math.min(L.length, 12))].click(); await p.waitForTimeout(300); await p.evaluate(() => [...document.querySelectorAll('.pick .btn, .btn.go, .pk-go, button')].filter((x) => /开局|Begin|Start/.test(x.innerText)).at(-1)?.click()); }
  await p.waitForSelector('.date-main', { timeout: 9000 }); await p.waitForTimeout(400);
  const hist = {}; const miss = new Set(), end = Date.now() + secs * 1000; let n = 0, still = 0, last = '', stuck = 0;
  while (Date.now() < end) {
    // 看得见、点得到的东西里随便挑一样；离开本局、换语言、全屏这些不点
    const t = await p.evaluate((r) => {
      const ban = /放弃|回主菜单|确定放弃|退出|Abandon|Main menu|Quit|Really/i;
      const L = [...document.querySelectorAll('button, a, select, [data-gen], [data-town], [data-lk], .lk, .grp, .tn, [role=button], svg .site, .unit')].filter((e) => { if (e.disabled || e.closest('[data-lang]') || ban.test(e.innerText ?? '')) return false; const q = e.getBoundingClientRect(); if (q.width < 4 || q.height < 4 || q.right < 2 || q.bottom < 2 || q.left > innerWidth - 2 || q.top > innerHeight - 2) return false; const x = q.left + q.width / 2, y = q.top + q.height / 2, h = document.elementFromPoint(x, y); return !!h && (e.contains(h) || h.contains(e)); });
      if (!L.length) return null; const top = L.filter((e) => e.closest('.win, .modal, .sheet, .panel, .side')); const P = top.length && r % 10 < 6 ? top : L, e = P[r % P.length], q = e.getBoundingClientRect();
      return { x: q.left + q.width / 2, y: q.top + q.height / 2, tag: e.tagName, n: e.options?.length ?? 0, name: (e.getAttribute('aria-label') || e.innerText || e.className?.baseVal || e.className || '').toString().replace(/\s+/g, ' ').slice(0, 26) };
    }, R(1e6));
    const k = R(100); n++;
    if (k < 6) { const key = ['1', '2', '3', '4', 'Space', 'n', 'Escape'][R(7)]; trail.push('键' + key); await p.keyboard.press(key); }
    else if (k < 12) { trail.push('拖'); const x = 100 + R(640), y = 60 + R(260); await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + R(300) - 150, y + R(160) - 80, { steps: 4 }); await p.mouse.up(); }
    else if (k < 15) { trail.push('滚'); await p.mouse.move(200 + R(500), 80 + R(240)); await p.mouse.wheel(0, R(600) - 300); }
    else if (k < 24 || !t) { const x = 60 + R(720), y = 50 + R(300); trail.push(`点图(${x},${y})`); if (how === 'touch') await p.touchscreen.tap(x, y); else await p.mouse.click(x, y); }
    else { trail.push(t.tag === 'SELECT' ? `选「${t.name}」` : `点「${t.name}」`); if (t.tag === 'SELECT') { await p.evaluate(([x, y, r]) => { const e = document.elementFromPoint(x, y)?.closest('select'); if (!e) return; e.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); e.focus(); setTimeout(() => { const o = [...e.options].filter((v) => !v.disabled); if (o.length) { e.value = o[r % o.length].value; e.dispatchEvent(new Event('change', { bubbles: true })); } }, 40); }, [t.x, t.y, R(1e6)]); await p.waitForTimeout(60); } else if (how === 'touch') await p.touchscreen.tap(t.x, t.y); else await p.mouse.click(t.x, t.y); }
    if (trail.length > 40) trail.splice(0, 20);
    await p.waitForTimeout(25 + R(70));
    if (n % 6 === 0) {
      const z = await p.evaluate((en) => {
        const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), L = []; let t;
        const bad = en ? /[\u4e00-\u9fff\u3000-\u303f\uff01-\uff5e]/ : /\b(undefined|NaN|null|Infinity)\b|\[object/;
        while ((t = w.nextNode())) { const e = t.parentElement; if (!e || e.closest('[data-notr],script,style')) continue; const s = t.data.trim(); if (s && (bad.test(s) || /\b(undefined|NaN|Infinity)\b|\[object/.test(s))) L.push((e.className?.baseVal ?? e.className ?? '') + ':' + s.slice(0, 70)); }
        return { L: L.slice(0, 6), crash: !!document.querySelector('.crash'), menu: !!document.querySelector('[data-menu=settings]'), day: (document.querySelector('.date-main')?.textContent ?? '') + (document.querySelector('.date-sub')?.textContent ?? ''), run: !!document.querySelector('.clock.run'), win: document.querySelector('.win, .modal, .sheet, .pause')?.className ?? '' };
      }, lang === 'en');
      const st0 = (z.run ? '走' : '停') + '/' + (z.win || '-'); hist[st0] = (hist[st0] ?? 0) + 1;
      for (const x of z.L) miss.add(x);
      if (z.crash) { err('崩溃页！'); break; }
      if (z.menu && !z.day) { trail.push('回到了主菜单'); await p.click('[data-menu=continue]').catch(() => {}); await p.waitForTimeout(500); }
      if (!z.run && !z.win && R(10) < 6) { trail.push('键' + '4'); await p.keyboard.press(String(2 + R(3))); } // 老停着就让日子走起来
      if (z.run && !z.win && z.day === last) { if (++still > 25) { stuck++; still = 0; err('日子不走了 ' + z.day); } } else still = 0; last = z.day;
    }
  }
  const day = await p.evaluate(() => (document.querySelector('.date-main')?.textContent ?? '') + ' ' + (document.querySelector('.date-sub')?.textContent ?? ''));
  const dom = await p.evaluate(() => document.querySelectorAll('*').length);
  console.log(`${lang} ${how} ${save.split('/').at(-1)} 种子${seed}：点了 ${n} 下，到 ${day}，节点 ${dom}，出错 ${errs.size}，漏译 ${miss.size}`);
  for (const [k, v] of errs) console.log('  ✗ ' + k + '\n      之前：' + v);
  for (const m of [...miss].slice(0, 14)) console.log('  漏 ' + m);
  console.log('  状态', JSON.stringify(hist)); if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT });
  await b.close();
})().catch((e) => { console.log('断了', e.message.slice(0, 300)); process.exit(1); });
