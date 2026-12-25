import { AN_TALES } from './an';
import { CULT_TALES } from './cults';
import { DONG_TALES } from './dong';
import { LATE_TALES_ABROAD } from './late';
import { NAN_TALES } from './nan';
import { QIN_TALES } from './qin';

export const TALES = [CULT_TALES, DONG_TALES, NAN_TALES, AN_TALES, QIN_TALES, LATE_TALES_ABROAD].map((x) => x.trim()).join('\n\n');
