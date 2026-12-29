import type { ExitSide } from '../events/game_events';
import { MONKEY_HEIGHT } from '../physics/bodies';
import { WALL_MARGIN } from '../ports/monkey';
import type { MoveContext } from './move';

// How far inside the page he is put back: under the top, or from the edge, for a side.
const ENTRY_GAP = 10;

// Back in the page, his hands empty: under the top at his x for the top, on the floor inside the edge otherwise.
export const enter = ({ world, body }: MoveContext, from: ExitSide): void => {
    const { width, floor, inset: notch = 0 } = world().bounds;
    const inset = notch + WALL_MARGIN + ENTRY_GAP;
    const x = {
        top: Math.max(inset, Math.min(width - inset, body().position.x)),
        left: inset,
        right: width - inset,
    }[from];
    world().letGoOfEdge();
    body().placeAt({
        x,
        y:
            from === 'top'
                ? MONKEY_HEIGHT / 2 + ENTRY_GAP
                : floor - MONKEY_HEIGHT / 2,
    });
    // Past the piece he stood on, too near the top: he would be up there again.
    world().stepDown();
};
