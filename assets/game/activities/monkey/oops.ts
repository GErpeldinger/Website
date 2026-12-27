import { defineBehaviour } from '../../brain/behaviour';
import type { MonkeyRequest } from '../../ports/monkey';
import { isRebuilding } from './rebuild/state';

// He knocks something loose in about one rebuild in twenty to one in two: the joke must stay rare.
const CHANCE = 0.3;

// A piece came loose under his own feet while he tidies up. A line, not forced: it stops nothing,
// and gives way to whatever he has just said. What the visitor breaks is for `monkey/wrecked`.
export default defineBehaviour<MonkeyRequest>({
    actor: 'monkey',
    kind: 'line',
    priority: 0,
    triggers: ['item.freed'],
    cooldown: 60_000,
    canStart: (context) => {
        const { trigger, visitorBreaking, roll } = context;
        return (
            trigger?.name === 'item.freed' &&
            trigger.payload.by === 'impact' &&
            visitorBreaking === false &&
            roll !== undefined &&
            roll < CHANCE &&
            isRebuilding(context)
        );
    },
    lines: ['oops'],
    // eslint-disable-next-line require-yield -- a line has nothing to wait for
    *run(_context, act) {
        act.say('oops');
    },
});
