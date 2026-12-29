import { traitsOf } from '../../../../assets/game/physics/kinds';
import type {
    Backdrop,
    Bounds,
    PieceSpec,
} from '../../../../assets/game/physics/bodies';
import { pictureOn } from '../play/picture';
import type { PieceKind } from '../../../../assets/game/events/game_events';

// The French home page as the game measures it, without the board, at 1280 by 720, 375 by 812 and
// 320 by 568: each piece's kind, and its left, top, width and height.
type Measured = readonly [
    kind: PieceKind,
    left: number,
    top: number,
    width: number,
    height: number,
];

const PAGES: Record<
    'desktop' | 'phone' | 'small',
    { bounds: Bounds; pieces: readonly Measured[] }
> = {
    desktop: {
        bounds: { width: 1280, floor: 628 },
        pieces: [
            ['block', 50, 60.7, 186, 42],
            ['letter', 50, 132.4, 70.8, 78.2],
            ['letter', 120.8, 132.4, 61.8, 78.2],
            ['letter', 182.6, 132.4, 28.8, 78.2],
            ['letter', 211.4, 132.4, 28.8, 78.2],
            ['letter', 240.2, 132.4, 28.8, 78.2],
            ['letter', 269.1, 132.4, 57.8, 78.2],
            ['letter', 326.9, 132.4, 61.8, 78.2],
            ['letter', 388.7, 132.4, 90.8, 78.2],
            ['letter', 479.5, 132.4, 57.8, 78.2],
            ['letter', 50, 238.1, 57.8, 78.2],
            ['letter', 107.8, 238.1, 42.8, 78.2],
            ['letter', 150.6, 238.1, 61.8, 78.2],
            ['letter', 212.4, 238.1, 57.8, 78.2],
            ['letter', 270.2, 238.1, 28.8, 78.2],
            ['letter', 299.1, 238.1, 62.8, 78.2],
            ['letter', 361.9, 238.1, 28.8, 78.2],
            ['letter', 390.7, 238.1, 61.8, 78.2],
            ['letter', 452.5, 238.1, 59.8, 78.2],
            ['letter', 512.3, 238.1, 57.8, 78.2],
            ['letter', 570.1, 238.1, 42.8, 78.2],
            ['block', 50, 346, 317, 44],
            ['link', 50, 406, 102, 44],
            ['link', 162, 406, 90, 44],
            ['block', 829.1, 54.4, 124, 124],
            ['block', 829.1, 194.4, 360, 70.6],
        ],
    },
    phone: {
        bounds: { width: 375, floor: 728 },
        pieces: [
            ['block', 16, 37, 129, 30],
            ['letter', 16, 83.3, 32, 35.5],
            ['letter', 48, 83.3, 28, 35.5],
            ['letter', 76, 83.3, 13, 35.5],
            ['letter', 89, 83.3, 13, 35.5],
            ['letter', 102, 83.3, 13, 35.5],
            ['letter', 115, 83.3, 26, 35.5],
            ['letter', 141, 83.3, 28, 35.5],
            ['letter', 169, 83.3, 41, 35.5],
            ['letter', 210, 83.3, 26, 35.5],
            ['letter', 16, 131.3, 26, 35.5],
            ['letter', 42, 131.3, 20, 35.5],
            ['letter', 62, 131.3, 28, 35.5],
            ['letter', 90, 131.3, 26, 35.5],
            ['letter', 116, 131.3, 13, 35.5],
            ['letter', 129, 131.3, 28, 35.5],
            ['letter', 157, 131.3, 13, 35.5],
            ['letter', 170, 131.3, 28, 35.5],
            ['letter', 198, 131.3, 27, 35.5],
            ['letter', 225, 131.3, 26, 35.5],
            ['letter', 251, 131.3, 20, 35.5],
            ['block', 16, 183, 205, 28.6],
            ['link', 16, 221.6, 102, 44],
            ['link', 128, 221.6, 90, 44],
            ['block', 16, 281.6, 112, 112],
            ['block', 144, 290.2, 215, 94.9],
        ],
    },
    small: {
        bounds: { width: 320, floor: 542 },
        pieces: [
            ['block', 16, 10, 129, 30],
            ['letter', 16, 56.2, 32, 35.5],
            ['letter', 48, 56.2, 28, 35.5],
            ['letter', 76, 56.2, 13, 35.5],
            ['letter', 89, 56.2, 13, 35.5],
            ['letter', 102, 56.2, 13, 35.5],
            ['letter', 115, 56.2, 26, 35.5],
            ['letter', 141, 56.2, 28, 35.5],
            ['letter', 169, 56.2, 41, 35.5],
            ['letter', 210, 56.2, 26, 35.5],
            ['letter', 16, 104.2, 26, 35.5],
            ['letter', 42, 104.2, 20, 35.5],
            ['letter', 62, 104.2, 28, 35.5],
            ['letter', 90, 104.2, 26, 35.5],
            ['letter', 116, 104.2, 13, 35.5],
            ['letter', 129, 104.2, 28, 35.5],
            ['letter', 157, 104.2, 13, 35.5],
            ['letter', 170, 104.2, 28, 35.5],
            ['letter', 198, 104.2, 27, 35.5],
            ['letter', 225, 104.2, 26, 35.5],
            ['letter', 251, 104.2, 20, 35.5],
            ['block', 16, 156, 205, 28.6],
            ['link', 16, 194.6, 102, 44],
            ['link', 128, 194.6, 90, 44],
            ['block', 16, 252.2, 112, 112],
            ['block', 144, 248.6, 160, 119.2],
        ],
    },
};

export type PageName = keyof typeof PAGES;

// Its height, and the board in the hologram's light: left, top, width and height.
const BOARDS: Record<PageName, readonly number[]> = {
    desktop: [720, 829.1, 281, 360, 175.3],
    phone: [812, 16, 403.6, 343, 158.3],
    small: [568, 16, 377.8, 288, 82.5],
};

// What the hologram shows there.
const pictureOf = (name: PageName): Backdrop => {
    const [height = 0, x = 0, y = 0, wide = 0, high = 0] = BOARDS[name];
    const { width, floor } = PAGES[name].bounds;
    return {
        ...pictureOn({ width, height, ground: floor }),
        texts: [{ min: { x, y }, max: { x: x + wide, y: y + high } }],
    };
};

export const homePage = (
    name: PageName,
): { bounds: Bounds; specs: PieceSpec[]; backdrop: () => Backdrop } => {
    const { bounds, pieces } = PAGES[name];
    const backdrop = pictureOf(name);
    return {
        bounds,
        backdrop: () => backdrop,
        specs: pieces.map(([kind, left, top, width, height], id) => ({
            id,
            kind,
            traits: traitsOf(kind, {}),
            x: left + width / 2,
            y: top + height / 2,
            width,
            height,
        })),
    };
};
