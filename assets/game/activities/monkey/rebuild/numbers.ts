import type { RebuildNumber } from '../../../events/game_events';
import { armful } from './armful';
import { kickRun } from './kick_run';
import { rollHome } from './roll';
import type { ShowNumber } from './show_number';
import { carryOne, throwOne } from './single';
import { stompCrowd } from './stomp';
import { SURPRISE_LINES } from './surprises';

// Every number of the show: a new one is a module, an entry here and its weight in the repertoire.
export const numbers: Readonly<Record<RebuildNumber, ShowNumber>> = {
    stomp: stompCrowd,
    armful,
    kick: kickRun,
    roll: rollHome,
    throw: throwOne,
    carry: carryOne,
};

// What he may say as he plays one, for a behaviour to declare.
export const NUMBER_LINES: readonly string[] = [
    'armful',
    'roll',
    ...SURPRISE_LINES,
];
