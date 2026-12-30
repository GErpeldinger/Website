import { describe, expect, it } from 'vitest';
import {
    placeOf,
    quietAt,
    quietOf,
} from '../../../../assets/game/hologram/page_text';
import { written } from './shaders';
import light from '../../../../assets/game/hologram/shaders/light.glsl?raw';

// happy-dom has no layout: each element is given its place.
const placed = (
    parent: HTMLElement | null,
    [offsetLeft, offsetTop, offsetWidth, offsetHeight]: [
        number,
        number,
        number,
        number,
    ],
): HTMLElement =>
    Object.defineProperties(document.createElement('p'), {
        offsetLeft: { value: offsetLeft },
        offsetTop: { value: offsetTop },
        offsetWidth: { value: offsetWidth },
        offsetHeight: { value: offsetHeight },
        offsetParent: { value: parent },
    });

describe('placeOf', () => {
    const drawn = (element: HTMLElement, ...at: number[]): HTMLElement =>
        Object.assign(element, {
            getBoundingClientRect: () => new DOMRect(...at),
        });

    it('gives the box that the stylesheet moved, wherever the page is shaken to', () => {
        const frame = placed(null, [100, 100, 500, 500]);
        const main = drawn(placed(frame, [10, 20, 400, 400]), 113, 77);
        const row = drawn(placed(main, [50, 60, 40, 9]), 143, 137, 40, 9);
        expect(placeOf(row, frame)).toEqual([40, 80, 40, 9]);
    });

    it('is on the page itself without a parent', () => {
        const row = drawn(placed(null, [50, 60, 40, 9]), 30, 60, 40, 9);
        expect(placeOf(row, null)).toEqual([30, 60, 40, 9]);
    });
});

describe('quietOf', () => {
    it('leaves out the texts that the shaders have no box for', () => {
        const texts = [1, 2, 3, 4, 5, 6].map((i) => placed(null, [i, i, i, i]));
        expect(quietOf(texts, null)).toEqual(
            [1, 2, 3, 4, 5].flatMap((i) => [i, i, i, i]),
        );
    });

    it('gives as many boxes as the shaders read', () => {
        const boxes = quietOf([], null).length / 4;
        expect(light).toContain(`#define QUIET ${String(boxes)}\n`);
    });

    it('gives the box of each text in the frame, and fills up to five', () => {
        const body = placed(null, [7, 7, 0, 0]);
        const frame = placed(body, [100, 100, 500, 500]);
        const shifted = placed(frame, [10, 20, 0, 0]);
        const texts = [
            placed(frame, [1, 2, 30, 40]),
            placed(shifted, [3, 4, 50, 60]),
        ];
        expect(quietOf(texts, frame)).toEqual([
            1, 2, 30, 40, 13, 24, 50, 60, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
        ]);
        // With no frame, up to the page.
        expect(quietOf(texts.slice(0, 1), null).slice(0, 2)).toEqual([
            108, 109,
        ]);
    });
});

describe('quietAt', () => {
    const boxes = [100, 100, 200, 50, 0, 0, 0, 0];

    it('is dim behind a text, and fades back around it', () => {
        const at = (x: number, y: number): number =>
            quietAt(boxes, 0.2, { x, y });
        for (const [x, y] of [
            [200, 120],
            [100, 100],
            [300, 150],
        ] as const) {
            expect(at(x, y)).toBeCloseTo(0.2);
        }
        // Half of the way, on each side.
        expect(at(77, 120)).toBeCloseTo(0.6);
        expect(at(323, 120)).toBeCloseTo(0.6);
        expect(at(200, 77)).toBeCloseTo(0.6);
        expect(at(200, 173)).toBeCloseTo(0.6);
        expect(at(200, 161.5)).toBeCloseTo(0.2 + 0.8 * 0.15625);
        expect(
            at(300 + 23 * Math.SQRT1_2, 150 + 23 * Math.SQRT1_2),
        ).toBeCloseTo(0.6);
        expect(at(54, 120)).toBe(1);
        expect(at(120, 200)).toBe(1);
    });

    it('is full with no text, and takes the nearest of two', () => {
        expect(quietAt([0, 0, 0, 0], 0.2, { x: 0, y: 0 })).toBe(1);
        const two = [100, 100, 200, 50, 320, 100, 50, 50];
        expect(quietAt(two, 0.2, { x: 323, y: 120 })).toBeCloseTo(0.2);
        expect(
            quietAt([...two.slice(4), ...two.slice(0, 4)], 0.2, {
                x: 323,
                y: 120,
            }),
        ).toBeCloseTo(0.2);
    });

    it('is what the shaders do', () => {
        expect(written(light)).toContain(
            written(`
            float quietAt(vec2 at) {
                float near = 0.0;
                for (int i = 0; i < QUIET; i++) {
                    vec4 box = uQuiet[i];
                    if (box.z <= 0.0) continue;
                    vec2 away = max(max(box.xy - at, at - box.xy - box.zw), 0.0);
                    near = max(near, 1.0 - smoothstep(0.0, 46.0, length(away)));
                }
                return mix(1.0, uQuietTo, near);
            }`),
        );
    });
});
