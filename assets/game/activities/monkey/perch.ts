import { defineBehaviour } from '../../brain/behaviour';
import type { MonkeyRequest } from '../../ports/monkey';
import { sitThere } from './rest/seat';

// Up on a piece with nothing to do, he sits on its edge. He has a smoke there too, so it comes before
// smoking on his feet (0), and stays for a while, until something takes the body, or the piece, from him.
export default defineBehaviour<MonkeyRequest>({
    actor: 'monkey',
    kind: 'ambient',
    priority: 1,
    triggers: [],
    canStart: ({ seats = [] }) => seats.length > 0,
    *run(_context, act) {
        yield* sitThere(act);
    },
});
