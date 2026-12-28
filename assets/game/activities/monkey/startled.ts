import { defineBehaviour } from '../../brain/behaviour';
import type { MonkeyRequest } from '../../ports/monkey';

const SCARED_MS = 900;

// A bomb blows while he is in the background, where no blast reaches: he only starts.
export default defineBehaviour<MonkeyRequest>({
    actor: 'monkey',
    kind: 'reflex',
    priority: 10,
    triggers: ['bomb.exploded'],
    canStart: ({ inBackground }) => inBackground === true,
    *run() {
        yield { type: 'mood', mood: 'scared', ms: SCARED_MS };
    },
});
