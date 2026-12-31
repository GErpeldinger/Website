import { chance } from '../dice';
import type { Pen } from '../pen';
import type { Camera, Side } from '../scene';
import {
    between,
    clamp,
    lerp,
    mix,
    segments,
    steps,
    type Point,
} from '../vector';

// Where a side of the drive is at depth z. Its points go from the back to the front.
const across = (side: Side, z: number): number =>
    segments(side).reduce(
        (x, [[x0, z0], [x1, z1]]) =>
            x + (x1 - x0) * clamp((z0 - z) / (z0 - z1), 0, 1),
        side[0][0],
    );

// The drive stops at the wall at the back.
const DRIVE_ENDS = 3.7;

// Laid without a pause.
const AT_ONCE = 1000;

// Grass and gravel. The dots are spread evenly on the screen, then laid on the floor: spread on
// the floor, they would crowd the horizon and leave the foreground empty.
export function* drawGround(
    pen: Pen,
    {
        sides,
        drive,
        color,
        camera: { eye, yaw },
        road,
    }: {
        sides: readonly [Side, Side];
        drive: string;
        color: string;
        camera: Camera;
        road: number;
    },
): Generator<void> {
    const { roll, floor } = pen;
    const height = eye[1] - floor;
    // `u` and `v` are the slopes from the eye: sideways, and down from the horizon.
    const lay = (u: number, v: number): Point => {
        const z = height / v;
        const x = u * z;
        return [
            eye[0] + Math.cos(yaw) * x + Math.sin(yaw) * z,
            floor,
            eye[2] - Math.sin(yaw) * x + Math.cos(yaw) * z,
        ];
    };
    const onDrive = ([x, , z]: Point): boolean =>
        between(z, -Infinity, DRIVE_ENDS) &&
        between(
            x,
            across(sides[0], z) + 0.14 * Math.sin(z * 7),
            across(sides[1], z) + 0.12 * Math.sin(z * 6),
        );
    const count = Math.round(24_000 * pen.density);
    for (let i = 0; i < count; i += 1) {
        if (i % AT_ONCE === 0) {
            yield;
        }
        // Past the frame on both sides, for the widest pages.
        const v = lerp(0.027, height / road, roll() ** 1.25);
        const at = lay(lerp(-1.05, 0.9, roll()), v);
        const near = Math.min(1, v / 0.07);
        if (onDrive(at)) {
            const k = roll();
            pen.dip(drive);
            pen.dot(
                at,
                0.9 + 0.7 * k * k,
                0.75 * (0.24 + 0.75 * k ** 3) * lerp(0.7, 1, near),
                0.4 + 0.45 * k,
            );
            continue;
        }
        pen.dip(color);
        const [x, y, z] = at;
        if (chance(roll, 0.09)) {
            const tip: Point = [
                x + (roll() - 0.5) * 0.09,
                y + 0.05 + 0.1 * roll(),
                z,
            ];
            pen.line(at, tip, [0.85, (0.15 + 0.26 * roll()) * near, 0.36]);
        } else if (chance(roll, 0.5)) {
            const tall = 0.02 + 0.13 * roll() * roll();
            pen.dot([x, y + tall, z], 1.2, 0.2 + 2.4 * tall, 0.3 + tall);
        }
    }
    // The ragged edge of the grass.
    pen.dip(color);
    for (const side of sides) {
        for (const [[x0, z0], [x1, z1]] of segments(side)) {
            const edge = [...steps(0, 9, 1)].map((i): Point => {
                const [x, y, z] = mix([x0, floor, z0], [x1, floor, z1], i / 8);
                return [
                    x + 0.05 * Math.sin(z * 9) + 0.03 * Math.sin(z * 23),
                    y,
                    z,
                ];
            });
            for (const [from, to] of segments(edge)) {
                pen.line(from, to, [1, 0.5, 0.5]);
            }
        }
    }
}
