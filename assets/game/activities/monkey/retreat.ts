import { defineBehaviour } from '../../brain/behaviour';
import type { MonkeyRequest } from '../../ports/monkey';
import { sitAWhile } from './rest/seat';

// Robbed twice, he has gone up and lit it there (`search/fed_up.ts`): he smokes in peace, then gets down. Over
// his own tidying (40), which has him wait, and under all that the visitor calls him with. Sent elsewhere by the
// panel, which is weaker, he no longer wants to be there.
export default defineBehaviour<MonkeyRequest>({
    actor: 'monkey',
    kind: 'activity',
    priority: 45,
    triggers: ['retreat.reached'],
    // It waits for the search to end.
    canStart: ({ hasCigarette, seats = [] }) =>
        hasCigarette === true && seats.length > 0,
    *run(_context, act) {
        yield* sitAWhile(act, () => act.context().saidHeLeaves === true);
    },
});
