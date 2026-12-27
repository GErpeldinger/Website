import { vi, type Mock } from 'vitest';
import type {
    Act,
    Context,
    Step,
} from '../../../../../assets/game/brain/behaviour';
import type { MonkeyRequest } from '../../../../../assets/game/ports/monkey';
import type { Outcome } from '../../../../../assets/game/ports/motor';

// The world as a behaviour reads it, where nobody says anything but what the test does.
export const knowing = (fields: Partial<Context> = {}): Context => ({
    actor: 'monkey',
    now: 0,
    ...fields,
});

interface Acting {
    readonly say: Mock<Act['say']>;
    readonly emit: Mock<Act['emit']>;
    readonly context: () => Context;
}

// What steps played without a Brain act on. No line is held back, and `world` is read again at each
// look: a test changes it between two steps, or gives it a getter.
export const acting = (world: Partial<Context> = {}): Acting => ({
    say: vi.fn(() => true),
    emit: vi.fn(),
    context: () => knowing(world),
});

// Plays steps to their end: what they asked for, and what they gave back. The requests end as
// `outcomes` says, in order, then well.
export const play = <Result>(
    steps: Generator<Step<MonkeyRequest>, Result, Outcome>,
    ...outcomes: Outcome[]
): { asked: Step<MonkeyRequest>[]; end: Result } => {
    const asked: Step<MonkeyRequest>[] = [];
    let step = steps.next('done');
    while (step.done !== true) {
        asked.push(step.value);
        step = steps.next(outcomes.shift() ?? 'done');
    }
    return { asked, end: step.value };
};
