import { defineBehaviour } from '../../brain/behaviour';
import type { MonkeyRequest } from '../../ports/monkey';
import { isFedUp } from './search/fed_up';

// From the prototype: cross for 2.5 s when the visitor takes the cigarette, proud for 1.8 s when
// he snatches it back, unless he has had enough: then he is cross, and says he leaves.
const CROSS_MS = 2500;
const PROUD_MS = 1800;

// One reflex for both, so that the snatch restarts it and takes the cross face off: he often
// snatches within 2.5 s. Apart from `cig_face`, since the visitor often takes the cigarette while
// it falls, and that would cut the fall's face. The words are forced.
export default defineBehaviour<MonkeyRequest>({
    actor: 'monkey',
    kind: 'reflex',
    priority: 20,
    triggers: ['cig.grabbed', 'cig.lost', 'cig.snatched'],
    canStart: ({ trigger }) =>
        trigger?.name === 'cig.grabbed' ||
        trigger?.name === 'cig.snatched' ||
        (trigger?.name === 'cig.lost' && trigger.payload.cause === 'taken'),
    lines: ['stolen', 'robbed', 'snatched', 'fedUp'],
    *run({ trigger }, act) {
        if (trigger?.name !== 'cig.snatched') {
            // Off the ground, or right from him.
            act.say(
                trigger?.name === 'cig.lost' ? 'robbed' : 'stolen',
                undefined,
                { force: true },
            );
            yield { type: 'mood', mood: 'cross', ms: CROSS_MS };
        } else if (isFedUp(act.context())) {
            act.say('fedUp', undefined, { force: true });
            yield { type: 'mood', mood: 'cross', ms: CROSS_MS };
        } else {
            act.say('snatched', undefined, { force: true });
            yield { type: 'mood', mood: 'proud', ms: PROUD_MS };
        }
    },
});
