// 切段：一件大活写成“做一段、歇一下”（generator），每段开头报一声做的是什么。
// 规则、测试一口气做完；界面每帧只给几毫秒，做到哪里停在哪里，下一帧接着做，重的日子就不卡画面。

/** 切成段的活。每次 yield 报出接下来这一段的名字 */
export type Work = Generator<string, void>;
/** 哪一段出了错。不接就照常抛出去（测试、跑局），接了就丢开这一段、接着做后面的（界面） */
export type Oops = (name: string, e: unknown) => void;
export interface Step<T> { name: string; run: (t: T) => Work | void }

/** 照单子一件一件做 */
export function* walk<T>(list: readonly Step<T>[], t: T, oops?: Oops): Work {
  for (const s of list) {
    yield s.name;
    try { const w = s.run(t); if (w) yield* w; } catch (e) { if (!oops) throw e; oops(s.name, e); }
  }
}
/** 一口气做完 */
export function drain(w: Work) { while (!w.next().done); }
