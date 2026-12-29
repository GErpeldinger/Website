import search from '../../../../../../assets/game/activities/monkey/search';
import type { Outcome } from '../../../../../../assets/game/ports/motor';
import { stage, type LiveContext, type Stage } from '../stage';

// The whole search on stage: each of its steps is tested where it comes in the story.
interface Searching extends Stage {
    // The world, for a test to change.
    context: LiveContext;
    // What his body is asked for now: nothing while he waits.
    asked: () => unknown;
    // What he asks for once his request has ended, in the world as it is by then.
    next: (changed?: LiveContext, outcome?: Outcome) => unknown;
}

// A 1000 px page, the monkey on the floor at 300 facing right, the top of his head at 630, and a
// cigarette lying 300 px away on the floor. Nothing has happened yet.
export const onStage = (
    over: LiveContext = {},
    others: Record<string, unknown> = {},
): Searching => {
    const context: LiveContext = {
        cigarette: { x: 600, y: 690 },
        cigaretteStill: true,
        monkeyX: 300,
        monkeyTop: 630,
        onFloor: true,
        pageWidth: 1000,
        facing: 'right',
        ...over,
    };
    const s = stage({ search, ...others }, { context });
    const asked = (): unknown => s.motor.pending.at(-1);
    return {
        ...s,
        context,
        asked,
        next: (changed = {}, outcome = 'done'): unknown => {
            Object.assign(context, changed);
            s.motor.finish(outcome);
            return asked();
        },
    };
};

// The cigarette has just fallen: he gets on his feet.
export const fallen: typeof onStage = (over, others) => {
    const s = onStage(over, others);
    s.events.emit('cig.lost', { cause: 'hit', at: { x: 600, y: 690 } });
    return s;
};

// He has noticed and looked about: he goes the wrong way.
export const looked: typeof onStage = (over, others) => {
    const s = fallen(over, others);
    for (const ms of [700, 380, 380, 380, 360]) {
        s.next();
        s.advance(ms);
    }
    return s;
};

// He is back from the wrong way: he goes after it.
export const searching: typeof onStage = (over, others) => {
    const s = looked(over, others);
    s.next();
    return s;
};

// The visitor had it in hand before he was on his feet: he goes after it at once.
export const held: typeof onStage = (over, others) => {
    const s = fallen({ cigaretteHeld: true, ...over }, others);
    s.next();
    return s;
};
