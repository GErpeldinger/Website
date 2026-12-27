import type { Outcome } from '../ports/motor';

// Lets the pieces go one after the other, `gap` ms apart, the first at once, each once there is
// `room` in the air. It ends once the last has left, and fails if none could: `release` says
// whether each did.
export function* send(
    pieces: readonly number[],
    gap: number,
    elapsed: () => number,
    room: () => boolean,
    release: (id: number) => boolean,
): Generator<void, Outcome> {
    let waited = 0;
    let sent = false;
    for (const [index, id] of pieces.entries()) {
        while (waited < index * gap || !room()) {
            yield;
            waited += elapsed();
        }
        sent = release(id) || sent;
    }
    return sent ? 'done' : 'failed';
}
