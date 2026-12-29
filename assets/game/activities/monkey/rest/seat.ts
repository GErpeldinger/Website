import type { Act, Run } from '../../../brain/behaviour';
import type { MonkeyRequest } from '../../../ports/monkey';

// How often he looks whether he still has a seat: the loop sleeps in between.
const LOOK_MS = 1000;
// How long he enjoys the view, before he may think of something else.
const STAY_MS = 60_000;

// Up on a piece, he sits on its edge until something takes the body, or the piece, from him, or he has seen
// enough.
export function* sitThere(act: Act): Run<MonkeyRequest> {
    const until = act.context().now + STAY_MS;
    const goesOn = (): boolean => {
        const { now, seats = [] } = act.context();
        return seats.length > 0 && now < until;
    };
    while (goesOn()) {
        yield { type: 'pose', pose: 'perch', ms: LOOK_MS };
    }
}
