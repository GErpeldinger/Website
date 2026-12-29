import { defineBehaviour } from '../../brain/behaviour';
import type { MonkeyRequest } from '../../ports/monkey';

// He steps on the car twice on his way, and may go on to the awning: he says nothing of the car more often than not,
// or he would never get to the awning's lines.
const CHANCE = 0.3;

const lines = ['car', 'awning'] as const;

const lineOn = (on: string): (typeof lines)[number] | undefined =>
    lines.find((line) => line === on);

// What he says of what he steps on in the scene, now and then: he goes that way too often to say it each time.
export default defineBehaviour<MonkeyRequest>({
    actor: 'monkey',
    kind: 'line',
    priority: 0,
    triggers: ['monkey.stepped'],
    cooldown: 120_000,
    canStart: ({ trigger, roll = 1 }) => {
        const line =
            trigger?.name === 'monkey.stepped' && lineOn(trigger.payload.on);
        return line === 'awning' || (line === 'car' && roll < CHANCE);
    },
    lines,
    // eslint-disable-next-line require-yield -- a line has nothing to wait for
    *run({ trigger }, act) {
        const line =
            trigger?.name === 'monkey.stepped'
                ? lineOn(trigger.payload.on)
                : undefined;
        if (line) {
            act.say(line);
        }
    },
});
