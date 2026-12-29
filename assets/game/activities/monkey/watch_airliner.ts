import { defineBehaviour } from '../../brain/behaviour';
import type { MonkeyRequest } from '../../ports/monkey';
import traffic from '../../sky/air_traffic.json';
import { isIdle } from './sky/idle';

const ID = 'monkey/watch_airliner';
const { chance, looks, each, back } = traffic.airliner.watched;

// An airliner crosses the sky over him, who has nothing to do: he looks up and follows it for a moment.
// A reflex, for his hand to go on smoking, and for the armchair to keep him.
export default defineBehaviour<MonkeyRequest>({
    actor: 'monkey',
    kind: 'reflex',
    priority: 0,
    triggers: ['airliner.passing'],
    canStart: (context) =>
        context.roll !== undefined && context.roll < chance && isIdle(context),
    *run(_context, act) {
        for (let look = 0; look < looks; look++) {
            const context = act.context();
            if (!context.airliner || !isIdle(context, ID)) {
                break;
            }
            yield { type: 'watch', at: context.airliner, ms: each };
        }
        yield { type: 'watch', ms: back };
    },
});
