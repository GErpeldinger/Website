import { describe, expect, it } from 'vitest';
import { looks } from '../../../../../assets/game/projection/looks';
import type {
    Plate,
    Setting,
} from '../../../../../assets/game/projection/pixels/plate';
import { depthOf } from '../../../../../assets/game/projection/pixels/lens';
import { paintStrokes } from '../../../../../assets/game/projection/pixels/strokes';
import { litOn, painted, pixelOf, printOf, settingOf } from './stage';

interface Line {
    from?: [x: number, y: number, z: number];
    to?: [x: number, y: number, z: number];
    width?: number;
    bright?: number;
    heat?: number;
    light?: number;
    strength?: number;
}

const linesOf = (lines: readonly Line[]): Float32Array =>
    Float32Array.from(
        lines.flatMap(
            ({
                from = [-2, 0, 10],
                to = [2, 0, 10],
                width = 1,
                bright = 1,
                heat = 0.5,
                light = 0xff0000,
                strength = 1,
            }) => [...from, ...to, width, bright, heat, 0.5, light, strength],
        ),
    );
const strokesOn = (
    lines: readonly Line[],
    more: Partial<Setting> = {},
    before?: (plate: Plate) => void,
): Plate => {
    const setting = settingOf(more);
    return painted(
        setting,
        (plate, lens) => paintStrokes(plate, linesOf(lines), lens, setting),
        before,
    );
};
const reach = (lit: [number, number][]): number[] => [
    Math.min(...lit.map(([x]) => x)),
    Math.max(...lit.map(([x]) => x)),
    Math.min(...lit.map(([, y]) => y)),
    Math.max(...lit.map(([, y]) => y)),
];
const redOf = (plate: Plate, x: number, y: number): number =>
    pixelOf(plate, x, y)[0] ?? 0;

const RISING: Line = { from: [-2, -1, 10], to: [1.5, 1.5, 10] };

describe('the lines', () => {
    it('have a bright core and a glow around it, from one end to the other', () => {
        const plate = strokesOn([{}]);
        expect(reach(litOn(plate))).toEqual([20, 59, 21, 27]);
        expect([24, 25].map((y) => redOf(plate, 40, y))).toEqual([
            redOf(plate, 40, 24),
            redOf(plate, 40, 24),
        ]);
        expect(redOf(plate, 40, 25)).toBeGreaterThan(200);
        expect(redOf(plate, 40, 27)).toBeLessThan(25);
        expect(redOf(plate, 40, 27)).toBeGreaterThan(0);
    });

    it('are the same either way, and as wide whichever way they go', () => {
        const back = { from: RISING.to, to: RISING.from } as Line;
        expect(litOn(strokesOn([back])).length).toBeCloseTo(
            litOn(strokesOn([RISING])).length,
            -1,
        );
        const upright = strokesOn([{ from: [0, -1, 10], to: [0, 1, 10] }]);
        expect(reach(litOn(upright))).toEqual([36, 42, 15, 34]);
    });

    it('glow farther when they are hot, and are wider when they say so', () => {
        const rows = ({ bright = 1, width = 1 }: Line, grain = 1): number => {
            const { view } = settingOf();
            const lit = litOn(
                strokesOn([{ bright, width }], { view: { ...view, grain } }),
            );
            const [, , top = 0, bottom = 0] = reach(lit);
            return bottom - top + 1;
        };
        expect([
            rows({}),
            rows({ bright: 1.2 }),
            rows({ bright: 1.21 }),
            rows({ width: 3 }),
            rows({ width: 3 }, 2),
        ]).toEqual([7, 7, 14, 9, 12]);
    });

    it('are dimmer one row in two, but for the brightest', () => {
        const ratio = (bright: number): number => {
            const plate = strokesOn([
                { from: [0, -2, 10], to: [0, 2, 10], bright, light: 0x400000 },
            ]);
            return redOf(plate, 40, 26) / redOf(plate, 40, 25);
        };
        expect(ratio(1.1)).toBeCloseTo(0.84, 1);
        expect(ratio(1.11)).toBe(1);
    });

    it('go behind what is nearer, and stay on what they are drawn on', () => {
        const behind = (depth: number): number =>
            litOn(
                strokesOn([{}], {}, (plate) => {
                    plate.depths.fill(depth, 0, 80 * 25);
                }),
            ).length;
        expect(behind(depthOf(10))).toBe(40 * 7);
        expect(behind(depthOf(9.8))).toBe(40 * 3);
        // One that goes away is deeper at its far end.
        const away = strokesOn(
            [{ from: [-2, 0, 10], to: [4, 0, 20] }],
            {},
            (plate) => {
                plate.depths.fill(depthOf(13.2));
            },
        );
        const [left, right] = reach(litOn(away));
        expect(left).toBe(20);
        expect(right).toBe(39);
        const up = strokesOn(
            [{ from: [0, -2, 10], to: [0, 3, 20] }],
            {},
            (plate) => {
                plate.depths.fill(depthOf(13.2));
            },
        );
        const [, , top = 0, bottom = 0] = reach(litOn(up));
        expect(bottom).toBe(44);
        expect(top).toBe(27);
        // Nothing nearer than the picture.
        expect(litOn(strokesOn([{ from: [-1, 0, 2], to: [1, 0, 2] }]))).toEqual(
            [],
        );
    });

    it('dim behind the text, and pale where their middle is', () => {
        const full = strokesOn([{}]);
        const hush = (plate: Plate): void => {
            plate.quiet.fill(0.3, 25 * 80 + 40, 25 * 80 + 80);
        };
        const calm = strokesOn([{}], {}, hush);
        const [red = 0, , blue = 0] = pixelOf(calm, 45, 25);
        const [fullRed = 0, , fullBlue = 0] = pixelOf(full, 45, 25);
        expect(red / fullRed).toBeLessThan(0.3);
        expect(blue).toBeGreaterThan(fullBlue);
        // It pales as one, and is as bright as each place allows.
        const [bright = 0, dim = 0] = [30, 45].map(
            (x) => pixelOf(calm, x, 25)[3],
        );
        expect(dim / bright).toBeCloseTo(0.3, 1);
        expect(bright).toBeLessThan(pixelOf(full, 30, 25)[3] ?? 0);
        // Its middle may be out of the page.
        expect(
            litOn(strokesOn([{ from: [-9, 0, 10], to: [-3, 0, 10] }], {}, hush))
                .length,
        ).toBeGreaterThan(50);
    });

    it('don’t show when they are seen right from their end', () => {
        const end: Line = { from: [0, 0, 10], to: [0, 0, 12], width: 3 };
        expect(litOn(strokesOn([end]))).toEqual([]);
    });

    it('leave out what is too dim to see', () => {
        expect(litOn(strokesOn([{ bright: 0.004 }]))).toHaveLength(40 * 2);
    });

    it('keep their picture settled', () => {
        const lines: Line[] = [
            RISING,
            {
                ...RISING,
                bright: 1.6,
                heat: 2.4,
                light: 0x3355ff,
                from: [2, -2, 14],
            },
            {
                from: [-3, 1, 30],
                to: [3, 2, 60],
                light: -0x30a030,
                strength: 0.6,
            },
            { from: [-3, -1, 12], to: [3, -2, 9], strength: 0, width: 2 },
        ];
        const prints = Object.values(looks).flatMap((look) =>
            [1, 1.5, 2].map((pixels) =>
                printOf(strokesOn(lines, { look, pixels })),
            ),
        );
        expect(prints).toMatchSnapshot();
        const { view } = settingOf();
        expect(
            [0.4, 1.4].map((grain) =>
                printOf(strokesOn(lines, { view: { ...view, grain } })),
            ),
        ).toMatchSnapshot();
    });

    it('stop for the page each 64 of them', () => {
        const setting = settingOf();
        const pauses = (count: number): number => {
            let all = 0;
            painted(setting, function* (plate, lens) {
                const lines = linesOf(
                    Array.from({ length: count }, () => ({})),
                );
                for (const pause of paintStrokes(plate, lines, lens, setting)) {
                    all += 1;
                    yield pause;
                }
            });
            return all;
        };
        expect([0, 1, 64, 65].map(pauses)).toEqual([0, 1, 1, 2]);
    });
});
