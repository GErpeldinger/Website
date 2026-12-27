import type { CigaretteLoss } from '../events/game_events';
import type { Answer, MoveContext } from './move';

// The cigarette falls in front of him, as he faces. The request is answered first: the search hears
// the fall and asks for the body.
export const lose = (
    { world: current, stance }: MoveContext,
    cause: CigaretteLoss,
): Answer => {
    const world = current();
    return {
        outcome: world.cigaretteState === 'lit' ? 'done' : 'failed',
        after: (): void => {
            // The world refuses it when he has none lit.
            world.loseCigarette(stance.facing === 'right' ? 1 : -1, cause);
        },
    };
};
