import { prefersReducedMotion } from '../page/page';
import { after, centre } from './hand';
import type { Scenario, ScenarioGame } from './scenarios';

// By then it has come out, and sits up.
const OUT_MS = 2600;

// Asks it to come out now, or says why it won't.
const call = ({ events, inBackground }: ScenarioGame): string | undefined => {
    if (!document.querySelector('.hologram')) {
        return 'There is no hologram for it to live in.';
    }
    if (prefersReducedMotion()) {
        return 'It stays away under reduced motion.';
    }
    if (document.documentElement.dataset.timeOfDay === 'night') {
        return 'It sleeps at night.';
    }
    if (inBackground) {
        return 'The monkey is in its garden.';
    }
    events.emit('squirrel.wished', {}, 'director');
    return undefined;
};

// It comes by itself, minutes apart: these call it now.
export const squirrel: readonly Scenario[] = [
    {
        label: 'A squirrel passes',
        note: 'In the hologram, on one of its runs drawn at random, 15 to 30 s. The monkey may turn to it if he is doing nothing. None at night, under reduced motion or while he sits in the garden.',
        run: call,
    },
    {
        label: 'A squirrel is scared off',
        note: 'The same, and a bomb blows near it once it has sat up: it bolts for the nearest end of its way.',
        run: (game): string | undefined => {
            const refusal = call(game);
            if (refusal === undefined) {
                after(OUT_MS, () => {
                    const it = document.querySelector('.squirrel');
                    if (it) {
                        const { x, y } = centre(it);
                        game.bomb({
                            x: window.scrollX + x,
                            y: window.scrollY + y,
                        });
                    }
                });
            }
            return refusal;
        },
    },
];
