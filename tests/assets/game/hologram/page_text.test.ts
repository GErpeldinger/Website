import { describe, expect, it } from 'vitest';
import { quietOf } from '../../../../assets/game/hologram/page_text';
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
