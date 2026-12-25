// 学过哪几课（存在本机 localStorage）
const KEY = 'fenhe-lessons';
export function lessonsDone(): Set<string> {
  try { return new Set(JSON.parse(localStorage.getItem(KEY) ?? '[]') as string[]); } catch { return new Set(); }
}
export function markLesson(id: string) {
  const s = lessonsDone(); s.add(id);
  try { localStorage.setItem(KEY, JSON.stringify([...s])); } catch { /* 存不下就算了 */ }
}
