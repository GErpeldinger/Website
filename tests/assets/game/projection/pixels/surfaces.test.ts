import { describe, expect, it } from 'vitest';
import { looks } from '../../../../../assets/game/projection/looks';
import { depthOf } from '../../../../../assets/game/projection/pixels/lens';
import type {
    Plate,
    Setting,
} from '../../../../../assets/game/projection/pixels/plate';
import { paintSurfaces } from '../../../../../assets/game/projection/pixels/surfaces';
import { lensFor, litOn, painted, pixelOf, printOf, settingOf } from './stage';

type Corners = [x: number, y: number, z: number][];
interface Face {
    corners: Corners;
    glow?: number;
    light?: number;
    strength?: number;
}

// Two triangles for a face, as the pen lays them.
const hullOf = (faces: readonly Face[]): Float32Array =>
    Float32Array.from(
        faces.flatMap(
            ({ corners, glow = 0.3, light = 0xff0000, strength = 1 }) => {
                const [a, b, c, d] = corners.map((at) => [
                    ...at,
                    glow,
                    light,
                    strength,
                ]);
                return [a, b, c, a, c, d].flatMap((corner) => corner ?? []);
            },
        ),
    );
const wall = (
    [left, bottom, right, top]: [number, number, number, number],
    z = 10,
): Corners => [
    [left, bottom, z],
    [right, bottom, z],
    [right, top, z],
    [left, top, z],
];

const surfacesOn = (
    faces: readonly Face[],
    more: Partial<Setting> = {},
    before?: (plate: Plate) => void,
): Plate => {
    const setting = settingOf(more);
    return painted(
        setting,
        (plate, lens) => paintSurfaces(plate, hullOf(faces), lens, setting),
        before,
    );
};
// The colors of one row that is not dimmed.
const rowOf = (plate: Plate, y: number): number[][] =>
    [21, 40, 59].map((x) => pixelOf(plate, x, y));

const FACE = wall([-2, -1, 2, 1]);

describe('the surfaces', () => {
    it('fill their place on the page, and nothing else', () => {
        const lit = litOn(surfacesOn([{ corners: FACE }]));
        expect(lit).toHaveLength(40 * 20);
        expect(lit[0]).toEqual([20, 15]);
        expect(lit.at(-1)).toEqual([59, 34]);
    });

    it('hide what is behind them, whichever comes first', () => {
        const near: Face = { corners: wall([-1, -0.5, 1, 0.5], 8) };
        const far: Face = { corners: FACE, light: 0x00ff00 };
        const plate = surfacesOn([near, far]);
        expect(printOf(plate)).toBe(printOf(surfacesOn([far, near])));
        // Never both: each has its light alone.
        const [side, middle] = rowOf(plate, 25);
        expect(side).toEqual(rowOf(surfacesOn([far]), 25)[0]);
        expect(middle).toEqual(pixelOf(surfacesOn([near]), 40, 25));
        expect(middle).not.toEqual(side);
    });

    it('leave how deep they are, along their slope', () => {
        const slanted: Corners = [
            [-2, -1, 10],
            [4, -1, 20],
            [4, 1, 20],
            [-2, 1, 10],
        ];
        const plate = surfacesOn([{ corners: slanted }]);
        const [from = 0, to = 0] = [20, 59].map(
            (x) => plate.depths[25 * 80 + x] ?? 0,
        );
        const step = (depthOf(20) - depthOf(10)) / 40;
        expect(from).toBeCloseTo(depthOf(10) + step / 2, 5);
        expect(to).toBeCloseTo(depthOf(20) - step / 2, 5);
        expect(plate.depths[0]).toBe(1);
        // Down the page too.
        const floor: Corners = [
            [-2, -1, 10],
            [2, -1, 10],
            [4, -2, 40],
            [-4, -2, 40],
        ];
        const { depths } = surfacesOn([{ corners: floor }]);
        const down = [31, 32, 33].map((y) => depths[y * 80 + 40] ?? 0);
        expect(down.map((depth) => depth.toFixed(4))).toMatchSnapshot();
    });

    it('stay behind what is nearer than the picture', () => {
        expect(
            litOn(surfacesOn([{ corners: wall([-1, -1, 1, 1], 2) }])),
        ).toEqual([]);
    });

    it('glow in their own color, less than a line does', () => {
        const of = (more: Partial<Face>, look = looks.night): string =>
            pixelOf(
                surfacesOn([{ corners: FACE, ...more }], { look }),
                40,
                25,
            ).join(' ');
        const strengths = [1, 0.5, 0, -0.4];
        const glows = [0.02, 0.1, 0.3, -0.1, -0.02, 0];
        expect(
            Object.values(looks).map((look) => [
                ...strengths.map((strength) => of({ strength }, look)),
                ...glows.map((glow) => of({ glow, strength: 0.3 }, look)),
                ...glows.map((glow) => of({ glow, strength: 0 }, look)),
            ]),
        ).toMatchSnapshot();
    });

    it('turn cyan far away', () => {
        const far = (z: number): number[] =>
            pixelOf(
                surfacesOn([
                    { corners: wall([-9, -9, 9, 9], z), strength: 0.9 },
                ]),
                40,
                25,
            );
        expect(far(12)).toEqual(far(20));
        expect(far(50)[0]).toBeLessThan(far(20)[0] ?? 0);
    });

    it('have one line of light in two dimmer', () => {
        const plate = surfacesOn([{ corners: FACE }]);
        const [red, dim] = [25, 26].map((y) => pixelOf(plate, 40, y)[0] ?? 0);
        expect((dim ?? 0) / (red ?? 1)).toBeCloseTo(0.84, 1);
    });

    it('dim behind the text, and pale', () => {
        const calm = surfacesOn([{ corners: FACE }], {}, (plate) => {
            plate.quiet.fill(0.3);
            plate.quiet.fill(0.31, 0, 80 * 25);
        });
        const full = surfacesOn([{ corners: FACE }]);
        const [red = 0, , blue = 0] = pixelOf(calm, 40, 28);
        const [fullRed = 0, , fullBlue = 0] = pixelOf(full, 40, 28);
        expect(red / fullRed).toBeLessThan(0.3);
        expect(blue).toBeGreaterThan(fullBlue * 0.3);
        // Told apart by steps of light: the same one here.
        expect(pixelOf(calm, 40, 22)).toEqual(pixelOf(calm, 40, 28));
        expect(printOf(calm)).toMatchSnapshot();
    });

    it('catch the sky by day in a window', () => {
        const window = { corners: wall([-3.5, -2, 3.5, 2]), glow: -0.05 };
        for (const look of [looks.day, looks.dusk]) {
            const plate = surfacesOn([window], { look });
            const shades = new Set(
                litOn(plate)
                    .filter(([, y]) => y % 3 === 1)
                    .map(([x, y]) => String(pixelOf(plate, x, y))),
            );
            expect(shades.size > 1).toBe(look === looks.day);
        }
        const wide = settingOf();
        const plate = surfacesOn(
            [{ ...window, corners: wall([-9, -3, 9, 3]) }],
            {
                look: looks.day,
                view: { ...wide.view, width: 180, center: 90 },
            },
        );
        expect(printOf(plate)).toMatchSnapshot();
        const sharp = surfacesOn([window], { look: looks.day, pixels: 2 });
        expect(printOf(sharp)).toMatchSnapshot();
    });

    it('are each painted for their own place, text and sky', () => {
        const windows = [-4, -2, 0, 2].map((x): Face => ({
            corners: wall([x, -2.5, x + 2, 2.5]),
            glow: -0.02 * (x + 5),
            light: 0x204060 * (x + 5),
        }));
        const plate = surfacesOn(windows, { look: looks.day }, (dim) => {
            for (const i of dim.quiet.keys()) {
                dim.quiet[i] = Math.floor(i / 80) / 50;
            }
        });
        // Each pixel as if it were painted alone.
        for (const [x, y] of [
            [3, 4],
            [22, 4],
            [22, 47],
            [41, 30],
            [79, 48],
            [79, 1],
        ] as const) {
            const alone = surfacesOn(windows, { look: looks.day }, (dim) => {
                dim.quiet.fill(y / 50);
            });
            expect(pixelOf(plate, x, y)).toEqual(pixelOf(alone, x, y));
        }
        expect(printOf(plate)).toMatchSnapshot();
        // No sky in what doesn't glow.
        const dark = { corners: FACE, glow: 0, strength: 0 };
        expect(litOn(surfacesOn([dark], { look: looks.day }))).toEqual([]);
    });

    it('stop for the page after each of them, then each eight rows', () => {
        const setting = settingOf();
        let pauses = 0;
        painted(setting, function* (plate, lens) {
            const work = paintSurfaces(
                plate,
                hullOf([{ corners: FACE }]),
                lens,
                setting,
            );
            for (const pause of work) {
                pauses += 1;
                yield pause;
            }
        });
        expect(pauses).toBe(2 + 6);
        expect(lensFor(setting)(0, 0, 10).x).toBe(40);
    });
});
