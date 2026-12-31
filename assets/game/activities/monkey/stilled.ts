import { defineBehaviour, wait } from '../../brain/behaviour';
import type { StillCause } from '../../events/game_events';
import type { MonkeyRequest } from '../../ports/monkey';

// After what the site is (`monkey/hello`, 0.9 s after he appears), once it has been read.
const HELLO_MS = 6400;
// As long as he has just said something else.
const AGAIN_MS = 1700;

const LINES: Readonly<Record<StillCause, string>> = {
    slow: 'stillSlow',
    asked: 'stillAsked',
    card: 'stillDrawn',
    webgl: 'stillFailed',
    failed: 'stillFailed',
};

// The page has the still picture of the hologram: he says why, once. The mention on the road stays
// (`hologram/still/notice.ts`).
export default defineBehaviour<MonkeyRequest>({
    actor: 'monkey',
    kind: 'line',
    priority: 0,
    triggers: ['picture.stilled'],
    canStart: ({ trigger }) => trigger?.name === 'picture.stilled',
    lines: ['stillSlow', 'stillAsked', 'stillDrawn', 'stillFailed'],
    *run({ trigger }, act) {
        if (trigger?.name !== 'picture.stilled') {
            return;
        }
        yield wait(HELLO_MS);
        while (!act.say(LINES[trigger.payload.cause])) {
            yield wait(AGAIN_MS);
        }
    },
});
