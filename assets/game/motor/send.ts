import type { Outcome } from '../ports/motor';

export interface Sending {
    // Between two pieces, in ms.
    gap: number;
    elapsed: () => number;
    // There is room in the air for one more.
    room: () => boolean;
    // None of them can leave any more.
    over: () => boolean;
    // Lets one go, and says whether it left.
    release: (id: number) => boolean;
}

// Lets the pieces go one after the other, `gap` ms apart, the first at once, each once there is
// `room` in the air. It ends once the last has left, or none can, and fails if none did.
export function* send(
    pieces: readonly number[],
    { gap, elapsed, room, over, release }: Sending,
): Generator<void, Outcome> {
    let waited = 0;
    let sent = false;
    for (const [index, id] of pieces.entries()) {
        while (!over() && (waited < index * gap || !room())) {
            yield;
            waited += elapsed();
        }
        if (over()) {
            break;
        }
        sent = release(id) || sent;
    }
    return sent ? 'done' : 'failed';
}
