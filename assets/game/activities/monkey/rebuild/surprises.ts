import type { Surprise } from '../../../events/game_events';
import { crooked } from './crooked';
import type { ShowNumber } from './show_number';
import { topple } from './topple';
import { typo } from './typo';

// What only happens now and then: a new one is a module, an entry here and its slots in the
// repertoire. Each is an armful that goes wrong.
export const surprises: Readonly<Record<Surprise, ShowNumber>> = {
    typo,
    crooked,
    topple,
};

// What he may say of them, for a behaviour to declare.
export const SURPRISE_LINES: readonly string[] = Object.keys(surprises);
