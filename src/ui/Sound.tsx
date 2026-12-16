import { useEffect, useState } from 'preact/hooks';
import { getSound, onSound, setSound, sfx } from './audio';
import { I } from './icons';

function useSound() {
  const [s, setS] = useState(getSound());
  useEffect(() => onSound(setS), []);
  return s;
}

/** 音乐、音效音量和静音；设置记在本机 */
export function SoundCtl() {
  const s = useSound();
  const upd = (p: Partial<typeof s>) => setSound(p);
  return (
    <div class="sound">
      <label><I n="sound" s={14} /><span>音乐</span>
        <input type="range" min="0" max="100" step="5" value={Math.round(s.music * 100)} onInput={(e) => upd({ music: +(e.currentTarget as HTMLInputElement).value / 100 })} />
        <b>{Math.round(s.music * 100)}</b></label>
      <label><I n="sound" s={14} /><span>音效</span>
        <input type="range" min="0" max="100" step="5" value={Math.round(s.sfx * 100)} onInput={(e) => upd({ sfx: +(e.currentTarget as HTMLInputElement).value / 100 })} onChange={() => sfx('choose')} />
        <b>{Math.round(s.sfx * 100)}</b></label>
      <button class={'btn ghost mute' + (s.mute ? ' on' : '')} data-sfx="none" onClick={() => upd({ mute: !s.mute })}><I n={s.mute ? 'mute' : 'sound'} s={14} />{s.mute ? '已静音（点此恢复）' : '全部静音'}</button>
      <p class="info">配乐和音效都是现场合成的：太平时是古琴和箫，开战后换成战鼓和琵琶。iPhone 的静音键打开时听不到声音。</p>
    </div>
  );
}

/** 顶栏上的静音开关 */
export function MuteBtn() {
  const m = useSound().mute;
  return (
    <button class="snd-btn" data-sfx="none" aria-label={m ? '打开声音' : '静音'} data-tip={JSON.stringify({ h: m ? '打开声音' : '静音' })} onClick={() => { setSound({ mute: !m }); if (m) sfx('choose'); }}>
      <I n={m ? 'mute' : 'sound'} s={17} />
    </button>
  );
}
