import { defineBehaviour } from '../../brain/behaviour';
import type { MonkeyRequest } from '../../ports/monkey';

// As long as the art rocks him.
const WOBBLE_MS = 700;

// Something knocks on the piece he sits on, too softly to break it: he nearly falls off.
export default defineBehaviour<MonkeyRequest>({
    actor: 'monkey',
    kind: 'reflex',
    priority: 10,
    triggers: ['item.bumped'],
    canStart: ({ trigger, perched, seats = [] }) =>
        trigger?.name === 'item.bumped' &&
        perched === true &&
        seats.includes(trigger.payload.id),
    *run() {
        yield { type: 'mood', mood: 'scared', ms: WOBBLE_MS };
    },
});
