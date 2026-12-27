import type { MotorRequest } from '../ports/motor';
import type { Behaviour } from './behaviour';

const assertNumber = (
    what: string,
    id: string,
    value: number,
    ok: (value: number) => boolean,
    expected: string,
): void => {
    if (!Number.isFinite(value) || !ok(value)) {
        throw new RangeError(
            `The ${what} of "${id}" must be ${expected}, got ${String(value)}.`,
        );
    }
};

// Refuses what the types can't: a behaviour of another actor, a taken id, a number out of range.
export const checkBehaviours = <Request extends MotorRequest>(
    actor: string,
    behaviours: readonly Behaviour<Request>[],
): void => {
    const ids = new Set<string>();
    for (const behaviour of behaviours) {
        const { id, priority, weight, cooldown } = behaviour;
        if (behaviour.actor !== actor) {
            throw new Error(
                `The behaviour "${id}" belongs to the ${behaviour.actor}, not to the ${actor}.`,
            );
        }
        if (ids.has(id)) {
            throw new Error(`Two behaviours are called "${id}".`);
        }
        ids.add(id);
        assertNumber('priority', id, priority, () => true, 'a number');
        assertNumber('weight', id, weight ?? 1, (n) => n > 0, 'above 0');
        assertNumber(
            'cooldown',
            id,
            cooldown ?? 0,
            (n) => n >= 0,
            'at least 0',
        );
    }
};
