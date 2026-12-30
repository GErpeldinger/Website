import type { Line, Scene } from '../../../../../assets/game/projection/scene';
import { viewOf, type View } from '../../../../../assets/game/projection/view';

// A pole on the right, and a wire that goes to the left from its top, both 10 m away. On the page of
// `lineView`, a metre is 100 px.
export const lineScene: Scene = {
    camera: { eye: [0, 0, -10], yaw: 0, focus: 10 },
    floor: 0,
    road: 5,
    colors: {
        yellow: { light: '#ffcc00', strength: 0 },
        slate: { light: '#334466', strength: 0 },
        red: { light: '#cc3311', strength: 0 },
        white: { light: '#ffffff', strength: 0 },
    },
    objects: [
        {
            name: 'another',
            color: 'white',
            shapes: [{ kind: 'pole', foot: [0, 0, 0], height: 9, radius: 0.1 }],
        },
        {
            name: 'line',
            color: 'white',
            narrow: -1,
            shapes: [
                { kind: 'pole', foot: [4, -1, 0], height: 3, radius: 0.1 },
                {
                    kind: 'wire',
                    role: 'edge',
                    from: [4, 2, 0],
                    to: [-16, 2, 0],
                    sag: 0,
                },
                {
                    kind: 'wire',
                    role: 'edge',
                    from: [4, 0, 0],
                    to: [-16, 0, 0],
                    sag: 0,
                },
            ],
        },
    ],
};

export const line: Line = {
    object: 'line',
    glow: 'yellow',
    core: 'white',
    birds: { body: 'white', back: 'slate', throat: 'red' },
    seats: [3, 2],
    // On the page of `lineView`, at 600 and 450, and out of it.
    perches: [
        { name: 'roof', at: [1, 0.5, 0] },
        { name: 'away', at: [20, 0, 0] },
    ],
    beyond: [[0, 10, 190]],
};

export const lineView = (options: Partial<View> = {}): View => ({
    ...viewOf({ width: 1000, height: 800, ground: 700 }, lineScene),
    center: 500,
    horizon: 500,
    focal: 1000,
    quiet: 0.2,
    narrow: false,
    ...options,
});
