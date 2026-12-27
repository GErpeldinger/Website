import { defineBehaviour } from '../../brain/behaviour';
import type { Mood, MonkeyRequest } from '../../ports/monkey';
import { catchesIn, isAskedFor } from './rebuild/state';

interface Take {
    line: string;
    mood: Mood;
    ms: number;
}

// What he makes of the first catch of a rebuild, of the second and of the third: startled, cross,
// then he gives up on the visitor. He lets the others go.
const TAKES: readonly [Take, ...Take[]] = [
    { line: 'caught', mood: 'scared', ms: 900 },
    { line: 'caughtAgain', mood: 'cross', ms: 1500 },
    { line: 'caughtEnough', mood: 'cross', ms: 2500 },
];

// The visitor catches a piece on its way home. A reflex: he goes on with his work, and the piece
// comes back to it once let go of. The line is forced, before the usual word for a grab.
export default defineBehaviour<MonkeyRequest>({
    actor: 'monkey',
    kind: 'reflex',
    priority: 10,
    triggers: ['item.caught'],
    canStart: (context) =>
        isAskedFor(context) && catchesIn(context) <= TAKES.length,
    lines: TAKES.map(({ line }) => line),
    *run(context, act) {
        // The first when the director starts it with nothing caught.
        const { line, mood, ms } = TAKES[catchesIn(context) - 1] ?? TAKES[0];
        act.say(line, undefined, { force: true });
        yield { type: 'mood', mood, ms };
    },
});
