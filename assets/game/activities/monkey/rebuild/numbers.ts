import type { RebuildNumber } from '../../../events/game_events';
import type { ShowNumber } from './show_number';
import { carryOne, throwOne } from './single';
import { stompCrowd } from './stomp';

// Every number of the show: a new one is a module, an entry here and its weight in the repertoire.
export const numbers: Readonly<Record<RebuildNumber, ShowNumber>> = {
    stomp: stompCrowd,
    throw: throwOne,
    carry: carryOne,
};
