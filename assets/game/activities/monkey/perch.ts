import { defineBehaviour } from '../../brain/behaviour';
import type { MonkeyRequest } from '../../ports/monkey';

// How often he looks whether he still has a seat: the loop sleeps in between.
const LOOK_MS = 1000;

// Up on a piece with nothing to do, he sits on its edge. He has a smoke there too, so it comes before
// smoking on his feet (0), and stays until something takes the body, or the piece, from him.
export default defineBehaviour<MonkeyRequest>({
    actor: 'monkey',
    kind: 'ambient',
    priority: 1,
    triggers: [],
    canStart: ({ seats = [] }) => seats.length > 0,
    *run(_context, act) {
        while ((act.context().seats ?? []).length > 0) {
            yield { type: 'pose', pose: 'perch', ms: LOOK_MS };
        }
    },
});
