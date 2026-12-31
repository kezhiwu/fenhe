// 程序画的水墨山水：标题画面载不到底图时用它，局内菜单、终局页拿它做底。
const W = 844, H = 390;

// —— 山水：几层远近山、雾、江、帆、雁、松，一次算好 ——
let seed = 11;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
function ridge(y0: number, peaks: [number, number, number][], step: number, jag: number) {
  let d = `M-40,${H + 10}`;
  for (let x = -40; x <= W + 40; x += step) {
    let h = 0;
    for (const [c, ph, w] of peaks) h = Math.max(h, ph * Math.exp(-(((x - c) / w) ** 2)));
    d += ` L${x},${(y0 - h + (rnd() - 0.5) * jag).toFixed(1)}`;
  }
  return d + ` L${W + 40},${H + 10} Z`;
}
const SCENE = (() => {
  seed = 11;
  return {
    far: ridge(250, [[120, 70, 90], [300, 95, 70], [520, 60, 120], [700, 110, 80], [840, 70, 90]], 5, 2),
    mid: ridge(300, [[40, 120, 60], [190, 80, 70], [430, 70, 90], [610, 150, 55], [690, 120, 50], [790, 90, 60]], 4, 3),
    near: ridge(395, [[600, 120, 70], [720, 170, 60], [830, 140, 80]], 4, 4),
  };
})();

export function InkScene({ dim = false }: { dim?: boolean }) {
  return (
    <svg class="ink-scene" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <defs>
        <linearGradient id="isFar" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7E8A8C" stop-opacity=".55" /><stop offset=".7" stop-color="#9BA3A0" stop-opacity=".05" /></linearGradient>
        <linearGradient id="isMid" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2E2B27" stop-opacity=".85" /><stop offset=".55" stop-color="#4A4640" stop-opacity=".25" /><stop offset="1" stop-color="#EFE6D2" stop-opacity="0" /></linearGradient>
        <linearGradient id="isNear" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#151310" /><stop offset="1" stop-color="#2A2620" stop-opacity=".7" /></linearGradient>
        <radialGradient id="isSun"><stop offset="0" stop-color="#B8352A" stop-opacity=".9" /><stop offset=".7" stop-color="#B8352A" stop-opacity=".75" /><stop offset="1" stop-color="#B8352A" stop-opacity="0" /></radialGradient>
        <linearGradient id="isMist" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#EFE6D2" stop-opacity="0" /><stop offset="1" stop-color="#EFE6D2" stop-opacity=".95" /></linearGradient>
        <filter id="isB2"><feGaussianBlur stdDeviation="2.2" /></filter>
        <filter id="isB1"><feGaussianBlur stdDeviation=".8" /></filter>
        <filter id="isPaper" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="3" stitchTiles="stitch" /><feColorMatrix values="0 0 0 0 0.3  0 0 0 0 0.25  0 0 0 0 0.18  0 0 0 .1 0" /></filter>
      </defs>
      <rect width={W} height={H} fill="#EFE6D2" />
      <circle cx="250" cy="120" r="44" fill="url(#isSun)" class="is-sun" />
      <path d={SCENE.far} fill="url(#isFar)" filter="url(#isB2)" />
      <g class="is-geese" stroke="#2A241E" stroke-width="1.2" fill="none" opacity=".7">
        {[0, 1, 2, 3, 4, 5, 6].map((i) => { const x = 330 + i * 16 - (i % 2) * 4, y = 70 + Math.abs(i - 3) * 7; return <path key={i} d={`M${x - 5},${y - 2} Q${x},${y + 1} ${x + 5},${y - 2}`} />; })}
      </g>
      <path d={SCENE.mid} fill="url(#isMid)" filter="url(#isB1)" />
      <rect y="250" width={W} height="80" fill="url(#isMist)" />
      <path d="M-10,330 C120,300 260,345 380,322 C470,305 520,318 600,312 L600,322 C520,330 470,318 390,336 C260,360 120,318 -10,350 Z" fill="#8FA2A4" opacity=".35" />
      <g class="is-boat" opacity=".85"><path d="M416,318 L444,318 L439,323 L421,323 Z" fill="#1E1A16" /><path d="M430,318 L430,302" stroke="#1E1A16" stroke-width="1.2" /><path d="M431,303 L440,315 L431,315 Z" fill="#1E1A16" opacity=".75" /></g>
      <path d={SCENE.near} fill="url(#isNear)" />
      {[[690, 248], [712, 238], [735, 252], [760, 230], [785, 246]].map(([x, y], k) => (
        <g key={k} transform={`translate(${x},${y})`} opacity=".9">
          <path d="M0,0 L0,40" stroke="#1E1A16" stroke-width="2" />
          {[0, 8, 16, 24].map((d, i) => <ellipse key={i} cx={i % 2 ? 4 : -4} cy={d} rx={12 - i * 2} ry="3.2" fill="#1E1A16" opacity=".85" />)}
        </g>
      ))}
      <rect width={W} height={H} filter="url(#isPaper)" />
      {dim && <rect width={W} height={H} fill="#EFE6D2" opacity=".55" />}
    </svg>
  );
}
