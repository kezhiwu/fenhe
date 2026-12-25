// 一家一套任务书，只有一套：有专属的用专属的，没有的用通用的。第一次用到时才读。
import { TREE_SRC } from '../../data/trees';
import { POSTS } from '../office';
import type { FacId } from '../types';
import { legacyTree } from './legacy';
import type { Tree } from './model';
import { parseTree } from './parse';

const got = new Map<FacId, Tree>();
export function treeOf(f: FacId): Tree {
  let T = got.get(f);
  if (!T) {
    const src = TREE_SRC[f];
    T = src ? parseTree(src, f) : legacyTree(f);
    if (T.posts.length) POSTS.set(f, T.posts);
    got.set(f, T);
  }
  return T;
}
/** 有没有专属的一套 */
export const hasOwn = (f: FacId) => f in TREE_SRC;
