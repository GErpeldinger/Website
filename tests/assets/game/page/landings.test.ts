import { describe, expect, it } from 'vitest';
import { Landings } from '../../../../assets/game/page/landings';
import type { Measured } from '../../../../assets/game/page/page';
import { traitsOf } from '../../../../assets/game/physics/kinds';

// Id, centre and size of a piece, pinned unless said otherwise.
type Piece = [x: number, y: number, width: number, height: number];

const page = (...pieces: Piece[]): Measured => {
    const specs: Measured['specs'] = [];
    const elements = new Map<number, HTMLElement>();
    for (const [id, [x, y, width, height]] of pieces.entries()) {
        const element = document.createElement('p');
        element.dataset.state = 'pinned';
        specs.push({
            id,
            kind: 'block',
            traits: traitsOf('block', {}),
            x,
            y,
            width,
            height,
        });
        elements.set(id, element);
    }
    return { specs, elements, ids: new Map() };
};

const elementOf = (measured: Measured, id: number): HTMLElement => {
    const element = measured.elements.get(id);
    if (!element) {
        throw new Error(`No element ${String(id)}.`);
    }
    return element;
};

interface Running {
    keyframes: Record<string, unknown>[];
    timing: EffectTiming;
}

const running = (measured: Measured, id: number): Running[] =>
    elementOf(measured, id)
        .getAnimations()
        .map((animation) => {
            const effect = animation.effect as KeyframeEffect;
            return {
                keyframes: effect.getKeyframes(),
                timing: effect.getTiming(),
            };
        });

const framesOf = (
    measured: Measured,
    id: number,
    property: 'scale' | 'translate',
): unknown[] =>
    running(measured, id)
        .flatMap(({ keyframes }) => keyframes.map((frame) => frame[property]))
        .filter((value) => value !== undefined);

describe('Landings', () => {
    it('squashes a landed piece for 180 ms, standing on its bottom edge', () => {
        const measured = page([100, 100, 40, 80]);

        new Landings(false).land(measured, 0);

        const [squash, ...others] = running(measured, 0);
        expect(others).toEqual([]);
        expect(squash?.timing).toMatchObject({
            duration: 180,
            easing: 'ease-out',
        });
        // 12 px over the 80 px side: 0.15 flatter, and half that wider.
        expect(squash?.keyframes).toMatchObject([
            { scale: '1 1', transformOrigin: '50% 100%' },
            { scale: '1.075 0.85', transformOrigin: '50% 100%' },
            { scale: '1 1', transformOrigin: '50% 100%' },
        ]);
    });

    it('squashes a large piece barely and a tiny one no more than a fifth', () => {
        const measured = page([600, 600, 1200, 300], [3000, 100, 20, 30]);
        const landings = new Landings(false);

        landings.land(measured, 0);
        landings.land(measured, 1);

        expect(framesOf(measured, 0, 'scale')[1]).toBe('1.005 0.99');
        expect(framesOf(measured, 1, 'scale')[1]).toBe('1.1 0.8');
    });

    it('nudges a pinned neighbour away from the landing, and back', () => {
        // Touching on the right: the gap is 0, so the push is the full 3 px.
        const measured = page([100, 100, 40, 80], [140, 100, 40, 80]);

        new Landings(false).land(measured, 0);

        const [nudge, ...others] = running(measured, 1);
        expect(others).toEqual([]);
        expect(nudge?.timing).toMatchObject({
            duration: 180,
            easing: 'ease-out',
        });
        expect(framesOf(measured, 1, 'translate')).toEqual([
            '0px 0px',
            '3.00px 0.00px',
            '0px 0px',
        ]);
    });

    it('pushes along the line between the centres, less the further the edges are', () => {
        // 12 px of gap down and to the left: half of the 24 px reach, so 2 px.
        const measured = page([100, 100, 40, 40], [70, 152, 40, 40]);

        new Landings(false).land(measured, 0);

        // The centres are 30 px and 52 px apart: (-1.00, 1.73) of a 2 px push.
        expect(framesOf(measured, 1, 'translate')[1]).toBe('-1.00px 1.73px');
    });

    it('reaches a neighbour 24 px away with 1 px, and no further', () => {
        const measured = page(
            [100, 100, 40, 40],
            [164, 100, 40, 40],
            [100, 165, 40, 40],
            // Within 24 px on each axis, but not across the corner.
            [160, 160, 40, 40],
        );

        new Landings(false).land(measured, 0);

        expect(framesOf(measured, 1, 'translate')[1]).toBe('1.00px 0.00px');
        expect(running(measured, 2)).toEqual([]);
        expect(running(measured, 3)).toEqual([]);
    });

    it('measures the gap from the edges, so a large piece has near neighbours', () => {
        const measured = page([600, 400, 1000, 300], [130, 570, 40, 40]);

        new Landings(false).land(measured, 1);

        expect(running(measured, 0)).toHaveLength(1);
    });

    it('leaves a neighbour that is loose or held where it is', () => {
        const measured = page(
            [100, 100, 40, 40],
            [140, 100, 40, 40],
            [60, 100, 40, 40],
        );
        elementOf(measured, 1).dataset.state = 'loose';
        elementOf(measured, 2).dataset.state = 'held';

        new Landings(false).land(measured, 0);

        expect(running(measured, 1)).toEqual([]);
        expect(running(measured, 2)).toEqual([]);
    });

    it('has no direction to push a piece with the same centre', () => {
        const measured = page([100, 100, 40, 40], [100, 100, 60, 60]);

        new Landings(false).land(measured, 0);

        expect(running(measured, 1)).toEqual([]);
    });

    it('restarts, rather than stacks, on a piece hit twice', () => {
        const measured = page([100, 100, 40, 40], [140, 100, 40, 40]);
        const landings = new Landings(false);

        landings.land(measured, 0);
        landings.land(measured, 0);

        expect(running(measured, 0)).toHaveLength(1);
        expect(running(measured, 1)).toHaveLength(1);
    });

    it('lets a piece squash and be nudged at once', () => {
        const measured = page([100, 100, 40, 40], [140, 100, 40, 40]);
        const landings = new Landings(false);

        landings.land(measured, 0);
        landings.land(measured, 1);

        expect(running(measured, 0)).toHaveLength(2);
        expect(running(measured, 1)).toHaveLength(2);
    });

    it('stills one piece, squash and nudge, and no other', () => {
        const measured = page([100, 100, 40, 40], [140, 100, 40, 40]);
        const landings = new Landings(false);
        landings.land(measured, 0);
        landings.land(measured, 1);

        landings.still(elementOf(measured, 0));

        expect(running(measured, 0)).toEqual([]);
        expect(running(measured, 1)).toHaveLength(2);
    });

    it('ends everything when cleared', () => {
        const measured = page([100, 100, 40, 40], [140, 100, 40, 40]);
        const landings = new Landings(false);
        landings.land(measured, 0);
        landings.land(measured, 1);

        landings.clear();

        expect(running(measured, 0)).toEqual([]);
        expect(running(measured, 1)).toEqual([]);
    });

    it('plays nothing under reduced motion', () => {
        const measured = page([100, 100, 40, 40], [140, 100, 40, 40]);

        new Landings(true).land(measured, 0);

        expect(running(measured, 0)).toEqual([]);
        expect(running(measured, 1)).toEqual([]);
    });

    it('ignores a piece the page does not have', () => {
        const measured = page([100, 100, 40, 40]);

        new Landings(false).land(measured, 7);

        expect(running(measured, 0)).toEqual([]);
    });

    it('gives where it is bumped, the way it is pushed, by a third of the speed, and back', () => {
        const measured = page([100, 100, 40, 80], [140, 100, 40, 80]);

        new Landings(false).bump(measured, 0, { x: -4, y: 10 });

        expect(running(measured, 0)[0]?.timing.duration).toBe(180);
        expect(framesOf(measured, 0, 'translate')).toEqual([
            '0px 0px',
            '-1.40px 3.50px',
            '0px 0px',
        ]);
        expect(framesOf(measured, 0, 'scale')).toEqual([]);
        expect(running(measured, 1)).toEqual([]);
    });

    it('does not give under reduced motion, nor for a piece that is not there', () => {
        const measured = page([100, 100, 40, 80]);

        new Landings(true).bump(measured, 0, { x: 0, y: 10 });
        new Landings(false).bump(measured, 7, { x: 0, y: 10 });

        expect(running(measured, 0)).toEqual([]);
    });
});
