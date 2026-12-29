import { defineBehaviour, wait } from '../../brain/behaviour';
import type { MonkeyRequest } from '../../ports/monkey';
import { isIdle } from './rest/idle';

// He looks at one in two, for that long, and has a word for one in three of those: it stays rare.
const CHANCE = 0.5;
const WORD = 0.33;
const LOOK_MS = 3500;

// The squirrel of the hologram sits up behind him, who has nothing to do: he turns to it for a moment.
// Ambient, over smoking (0) and sitting on a piece (1): anything else he has to do comes first.
export default defineBehaviour<MonkeyRequest>({
    actor: 'monkey',
    kind: 'ambient',
    priority: 2,
    triggers: ['squirrel.passing'],
    canStart: (context) =>
        context.trigger?.name === 'squirrel.passing' &&
        context.roll !== undefined &&
        context.roll < CHANCE &&
        context.inBackground === false &&
        isIdle(context),
    lines: ['squirrel'],
    *run({ trigger, monkeyX }, act) {
        if (trigger?.name !== 'squirrel.passing' || monkeyX === undefined) {
            return;
        }
        const { roll, seats = [] } = act.context();
        yield {
            type: 'face',
            direction: trigger.payload.at.x < monkeyX ? 'left' : 'right',
        };
        if (roll !== undefined && roll < WORD) {
            act.say('squirrel');
        }
        // Up on a piece, he looks at it from where he sits.
        yield seats.length > 0
            ? { type: 'pose', pose: 'perch', ms: LOOK_MS }
            : wait(LOOK_MS);
    },
});
