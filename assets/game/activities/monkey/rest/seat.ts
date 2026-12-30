import type { Act, Run } from '../../../brain/behaviour';
import type { MonkeyRequest } from '../../../ports/monkey';

// How often he looks whether he still has a seat: the loop sleeps in between.
const LOOK_MS = 1000;
// How long he enjoys the view, before he may think of something else.
const STAY_MS = 60_000;

// Done up there, he gets down by himself to the road under him, from what caught him too if his seat went from
// under him. In the visitor's hand, he stays where he is put.
export function* comeDown(act: Act): Run<MonkeyRequest> {
    const { free, monkeyX, onFloor } = act.context();
    if (monkeyX !== undefined && onFloor === false && free !== false) {
        yield { type: 'go', to: { x: monkeyX }, pace: 'walk', wary: true };
    }
}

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

// The same, then he comes down. No longer wanting to be there, what comes next has him.
export function* sitAWhile(
    act: Act,
    wants = (): boolean => true,
): Run<MonkeyRequest> {
    yield* sitThere(act, wants);
    if (wants()) {
        yield* comeDown(act);
    }
}
