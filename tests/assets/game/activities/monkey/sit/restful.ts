import type { LiveContext } from '../stage';

// A page where nothing is left to do, with the seat in its background.
export const restful: LiveContext = {
    places: ['armchair'],
    inBackground: false,
    free: true,
    zeroGravity: false,
    hasCigarette: true,
    reducedMotion: false,
    loosePieces: [],
    monkeyX: 500,
};
