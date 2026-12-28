import type { PhysicsWorld, Spot } from '../physics/world';
import type { Misplaced } from '../ports/monkey';
import type { Outcome } from '../ports/motor';
import type { MoveContext } from './move';
import { send } from './send';

// How far a crooked piece leans, in radians.
const CROOKED = 0.35;

export interface Misplacing {
    pieces: readonly number[];
    how: Misplaced;
    gap: number;
}

// Where each of them stops: at the home of the one across from it in the list, or at its own.
const stopsOf = (
    world: PhysicsWorld,
    { pieces, how }: Misplacing,
): Map<number, Spot> => {
    const places = how === 'swapped' ? pieces.toReversed() : pieces;
    const angle = how === 'swapped' ? 0 : CROOKED;
    return new Map(
        pieces.flatMap((id, index) => {
            const home = world.piece(places[index] ?? id)?.home;
            return home ? [[id, { ...home, angle }]] : [];
        }),
    );
};

// Sends the pieces in his hands to the wrong place, and waits for them to get there. They are the
// world's from then on, which sees them home: cut short, this leaves nothing to put right.
export function* misplace(
    { world, elapsed, hands, mostFlying }: MoveContext,
    misplacing: Misplacing,
): Generator<void, Outcome> {
    const { pieces, gap } = misplacing;
    const has = (id: number): boolean => hands.holding(id) !== undefined;
    if (pieces.length === 0 || !pieces.every(has)) {
        return 'failed';
    }
    const stops = stopsOf(world(), misplacing);
    yield* send(pieces, {
        gap,
        elapsed,
        room: () => world().flying.length < mostFlying,
        over: () => !pieces.some(has),
        release: (id) =>
            has(id) && hands.send(id, 'disc', { stop: stops.get(id) }),
    });
    const there = (id: number): boolean => world().astray(id);
    while (pieces.some((id) => world().flying.includes(id) && !there(id))) {
        yield;
    }
    return pieces.every(there) ? 'done' : 'failed';
}
