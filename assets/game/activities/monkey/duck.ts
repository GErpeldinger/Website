import { defineBehaviour, type Context } from '../../brain/behaviour';
import type { MonkeyRequest } from '../../ports/monkey';
import traffic from '../../sky/air_traffic.json';
import { BURNT } from './burnt';
import { isIdle } from './rest/idle';

const { ms, flinch, drops } = traffic.jet.ducked;

// On the page: from the background, it would fall where nobody can take it.
const canDrop = (context: Context): boolean =>
    context.inBackground !== true && context.hasCigarette === true;

// A jet passes right over him: he ducks, his hands on his ears, and has a word for it; now and then his
// cigarette falls, and that is his word. At anything that matters, he only starts, and goes on.
export default defineBehaviour<MonkeyRequest>({
    actor: 'monkey',
    kind: 'reflex',
    priority: 10,
    triggers: ['jet.passing'],
    // In the visitor's hand, out of the page or burnt, he has worse to deal with.
    canStart: ({ free, running }) =>
        free === true && running?.includes(BURNT) !== true,
    lines: ['jet'],
    *run(context, act) {
        if (!isIdle(context)) {
            yield { type: 'mood', mood: 'scared', ms: flinch };
            return;
        }
        yield { type: 'duck', ms };
        const now = act.context();
        // Something called him meanwhile: that is what he has a word for.
        if (!isIdle(now)) {
            return;
        }
        if (
            context.roll !== undefined &&
            context.roll < drops &&
            canDrop(now)
        ) {
            yield { type: 'lose', cause: 'fright' };
        } else {
            act.say('jet');
        }
    },
});
