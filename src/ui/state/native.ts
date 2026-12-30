// 原生 App（iPhone）专用：语言、音量这类小设置写进 localStorage 的同时写进 Preferences（iOS 的 UserDefaults）。
// 系统清理网页数据时 localStorage 可能被清掉，开机时再从 Preferences 补回来。网页版什么也不做。存档另有去处，见 store.ts。
import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';

export const NATIVE = Capacitor.isNativePlatform();
const KEEP = /^fenhe-(?!rt-)/;

export async function nativeStorage() {
  if (!NATIVE) return;
  try {
    const { keys } = await Preferences.keys();
    for (const k of keys) {
      if (!KEEP.test(k) || localStorage.getItem(k) !== null) continue;
      const { value } = await Preferences.get({ key: k });
      if (value !== null) localStorage.setItem(k, value);
    }
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)!;
      if (KEEP.test(k) && !keys.includes(k)) void Preferences.set({ key: k, value: localStorage.getItem(k)! });
    }
  } catch { /* Preferences 不可用就只用 localStorage */ }
  const set = Storage.prototype.setItem, rm = Storage.prototype.removeItem;
  Storage.prototype.setItem = function (k: string, v: string) {
    set.call(this, k, v);
    if (this === localStorage && KEEP.test(k)) void Preferences.set({ key: k, value: String(v) });
  };
  Storage.prototype.removeItem = function (k: string) {
    rm.call(this, k);
    if (this === localStorage && KEEP.test(k)) void Preferences.remove({ key: k });
  };
}
