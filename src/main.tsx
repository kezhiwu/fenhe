// 先在原生 App 里把存档、语言设置从 Preferences 补回 localStorage，再加载游戏（语言在模块加载时就读）
import { nativeStorage } from './ui/state/native';

void nativeStorage().then(() => import('./boot'));
