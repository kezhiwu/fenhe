// 一家一套任务书，只有一套：有专属的用专属的，没有的用通用的。第一次用到时才读。
import { TREE_SRC } from '../../data/trees';
import type { FacId } from '../core/types';
import { POSTS } from '../world/office';
import { legacyTree } from './legacy';
import type { Tree } from './model';
import { parseTree, postsIn } from './parse';

const got = new Map<FacId, Tree>();
export function treeOf(f: FacId): Tree {
  let T = got.get(f);
  if (!T) {
    const src = TREE_SRC[f];
    T = src ? parseTree(src, f) : legacyTree(f);
    if (T.posts.length && !POSTS.has(f)) POSTS.set(f, T.posts);
    got.set(f, T);
  }
  return T;
}
/** 先认得一家任务书里写的官职。读档时用：整本等用到再读，可授过的官职一读回来就得算数 */
export function knowPosts(f: FacId) {
  if (POSTS.has(f) || !TREE_SRC[f]) return;
  const posts = postsIn(TREE_SRC[f]);
  if (posts.length) POSTS.set(f, posts);
}
/** 有没有专属的一套 */
export const hasOwn = (f: FacId) => f in TREE_SRC;
