// 离线渲染配乐/音效并量电平：先 npx esbuild src/ui/sound/audio.ts --bundle --format=iife --global-name=Snd --outfile=/tmp/snd/snd.js，再 node scripts/sound-render.cjs peace:30 war:30 turn:3
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const fs = require('fs');
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
  const pg = await b.newPage();
  const errs = [];
  pg.on('pageerror', (e) => errs.push(String(e)));
  pg.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await pg.setContent('<html><body></body></html>');
  await pg.addScriptTag({ content: fs.readFileSync(process.env.SND ?? '/tmp/snd/snd.js', 'utf8') });
  const items = process.argv.slice(2);
  for (const it of items) {
    const [name, secs] = it.split(':');
    const r = await pg.evaluate(async ([name, secs]) => {
      const buf = await Snd.renderOffline(name, +secs);
      let peak = 0, sum = 0, nan = 0, n = 0, clip = 0;
      const win = Math.floor(buf.sampleRate * 0.5); const rmsW = [];
      for (let ch = 0; ch < buf.numberOfChannels; ch++) {
        const d = buf.getChannelData(ch);
        for (let i = 0; i < d.length; i++) { const v = d[i]; if (Number.isNaN(v)) { nan++; continue; } const a = Math.abs(v); if (a > peak) peak = a; if (a > 0.99) clip++; sum += v * v; n++; }
        if (ch === 0) for (let i = 0; i + win <= d.length; i += win) { let s = 0; for (let j = i; j < i + win; j++) s += d[j] * d[j]; rmsW.push(Math.sqrt(s / win)); }
      }
      // 写 wav（16-bit 立体声）
      const L = buf.getChannelData(0), R = buf.getChannelData(1);
      const out = new Int16Array(L.length * 2);
      for (let i = 0; i < L.length; i++) { out[2 * i] = Math.max(-1, Math.min(1, L[i])) * 32767; out[2 * i + 1] = Math.max(-1, Math.min(1, R[i])) * 32767; }
      const db = (x) => (20 * Math.log10(x + 1e-9)).toFixed(1);
      const mx = Math.max(...rmsW), mn = Math.min(...rmsW.slice(1, -1));
      return { peak: db(peak), rms: db(Math.sqrt(sum / n)), nan, clip, maxWin: db(mx), minWin: db(mn), silentWins: rmsW.filter((x) => x < 0.001).length, wins: rmsW.length, pcm: Array.from(new Uint8Array(out.buffer)).map((x) => String.fromCharCode(x)).join(''), sr: buf.sampleRate };
    }, [name, secs]);
    const pcm = Buffer.from(r.pcm, 'latin1');
    const hdr = Buffer.alloc(44);
    hdr.write('RIFF', 0); hdr.writeUInt32LE(36 + pcm.length, 4); hdr.write('WAVE', 8); hdr.write('fmt ', 12); hdr.writeUInt32LE(16, 16); hdr.writeUInt16LE(1, 20); hdr.writeUInt16LE(2, 22); hdr.writeUInt32LE(r.sr, 24); hdr.writeUInt32LE(r.sr * 4, 28); hdr.writeUInt16LE(4, 32); hdr.writeUInt16LE(16, 34); hdr.write('data', 36); hdr.writeUInt32LE(pcm.length, 40);
    fs.writeFileSync(`${process.env.OUT ?? '/tmp/snd'}/${name}.wav`, Buffer.concat([hdr, pcm]));
    delete r.pcm;
    console.log(name.padEnd(8), JSON.stringify(r));
  }
  console.log('errors', errs);
  await b.close();
})();
