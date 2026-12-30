import type { Act, Run } from '../../../brain/behaviour';
import type { MonkeyRequest } from '../../../ports/monkey';

// How often he looks whether he still has a seat: the loop sleeps in between.
const LOOK_MS = 1000;
// How long he enjoys the view, before he may think of something else.
const STAY_MS = 60_000;

// Up on a piece, he sits on its edge until something takes the body, or the piece, from him, or he has seen
// enough.
export function* sitThere(
    act: Act,
    wants = (): boolean => true,
): Run<MonkeyRequest> {
    const until = act.context().now + STAY_MS;
    const goesOn = (): boolean => {
        const { now, seats = [] } = act.context();
        return seats.length > 0 && now < until && wants();
    };
    while (goesOn()) {
        yield { type: 'pose', pose: 'perch', ms: LOOK_MS };
    }
}

// The same, then he gets down by himself, from what caught him too if his seat went from under him. In the
// visitor's hand, he stays where he is put; no longer wanting to be there, what comes next has him.
export function* sitAWhile(
    act: Act,
    wants = (): boolean => true,
): Run<MonkeyRequest> {
    yield* sitThere(act, wants);
    const { free, monkeyX, onFloor } = act.context();
    const isLeftUp = onFloor === false && free !== false;
    if (monkeyX !== undefined && isLeftUp && wants()) {
        yield { type: 'go', to: { x: monkeyX }, pace: 'walk', wary: true };
    }
}
