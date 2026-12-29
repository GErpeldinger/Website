import type { Point } from '../../../../assets/game/events/game_events';
import type { Posture } from '../../../../assets/game/physics/strokes';

const round = (value: number): number => Math.round(value * 10) / 10 || 0;
export const point = ({ x, y }: Point): string =>
    `${String(round(x))},${String(round(y))}`;

const posture = ({ at, hands, feet, sink }: Posture): string =>
    [
        point(at),
        `hands ${hands.map(point).join(' ')}`,
        `feet ${feet.map(point).join(' ')}`,
        ...(sink ? [`sink ${String(round(sink))}`] : []),
    ].join(', ');

// How he is all along a move, a line for each of its steps: what a snapshot keeps of a move that is settled.
export const drawn = (
    at: (part: number) => Posture,
    count = 12,
): Record<string, string> =>
    Object.fromEntries(
        Array.from({ length: count + 1 }, (_, step) => [
            `${String(step)}/${String(count)}`,
            posture(at(step / count)),
        ]),
    );
