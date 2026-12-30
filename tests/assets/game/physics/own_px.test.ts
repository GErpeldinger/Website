import { expect, it } from 'vitest';
import { onPage, own, ownPiece } from '../../../../assets/game/physics/own_px';
import { traitsOf } from '../../../../assets/game/physics/kinds';

it('goes from the page to his own px and back', () => {
    expect(own({ x: 300, y: 600 }, 1.5)).toEqual({ x: 200, y: 400 });
    expect(onPage({ x: 200, y: 400 }, 1.5)).toEqual({ x: 300, y: 600 });
});

const piece = (over: object = {}): Parameters<typeof ownPiece>[0] => ({
    id: 3,
    traits: traitsOf('letter', {}),
    width: 60,
    body: {
        angle: 0.2,
        position: { x: 300, y: 600 },
        bounds: { min: { x: 270, y: 570 }, max: { x: 330, y: 630 } },
        vertices: [{ x: 270, y: 630 }],
    },
    ...over,
});

it('gives a piece as he sees it: smaller, and as turned', () => {
    expect(ownPiece(piece(), 1.5)).toMatchObject({
        id: 3,
        traits: traitsOf('letter', {}),
        width: 40,
        body: {
            angle: 0.2,
            position: { x: 200, y: 400 },
            bounds: { min: { x: 180, y: 380 }, max: { x: 220, y: 420 } },
            vertices: [{ x: 180, y: 420 }],
        },
    });
});

it('gives where its letters are in it, for one that has any', () => {
    const ink = { top: 9, bottom: 48 };

    expect(ownPiece(piece({ ink }), 1.5).ink).toEqual({ top: 6, bottom: 32 });
    expect(ownPiece(piece(), 1.5)).not.toHaveProperty('ink');
});
