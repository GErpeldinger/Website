import { Bodies, Body } from 'matter-js';
import type { Ledge } from '../../../../assets/game/physics/rails';

// A pinned piece by its left and its top.
export const ledge = (
    id: number,
    [left, top, width, height = 40]: readonly [number, number, number, number?],
    {
        angle = 0,
        ...over
    }: Partial<Pick<Ledge, 'traits' | 'ink'>> & { angle?: number } = {},
): Ledge => {
    const body = Bodies.rectangle(
        left + width / 2,
        top + height / 2,
        width,
        height,
        { isStatic: true },
    );
    Body.setAngle(body, angle);
    return { id, width, traits: { round: false }, body, ...over };
};
