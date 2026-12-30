// 下拉单。平时只写出选中的那一项；鼠标移上来、手指按下、键盘走到时，才把整张名单写出来。
// 名单动辄七八十人，官职那一页有十来个下拉单，全写出来光选项就有上千个元素，开页要顿一下。
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';

interface Props<T> {
  now?: T; // 眼下选中的；没有就停在 none 上
  none?: string; // 第一项，如“空缺”；不给就是非选一个不可
  list: () => T[]; // 名单，用到时才取
  say: (x: T) => ComponentChildren;
  set: (id: string | undefined) => void;
  attrs?: Record<string, string>; // 提示、读屏用的名字
}
export function Choose<T extends { id: string }>({ now, none, list, say, set, attrs }: Props<T>) {
  const [full, setFull] = useState(false);
  const fill = full ? undefined : () => setFull(true);
  const rows = full ? list() : [];
  if (now && !rows.some((x) => x.id === now.id)) rows.unshift(now);
  return (
    <select value={now?.id ?? ''} onPointerEnter={fill} onPointerDown={fill} onFocus={fill} onChange={(e) => set(e.currentTarget.value || undefined)} {...attrs}>
      {none !== undefined && <option value="">{none}</option>}
      {rows.map((x) => <option key={x.id} value={x.id}>{say(x)}</option>)}
    </select>
  );
}
