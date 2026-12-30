import type { PieceKind } from '../../../../assets/game/events/game_events';
import type {
    Backdrop,
    Bounds,
    PieceSpec,
} from '../../../../assets/game/physics/bodies';
import { heightScaleOf, traitsOf } from '../../../../assets/game/physics/kinds';
import measured from './pages.json';
import { pictureOn } from './picture';

type Box = readonly [number, number, number, number];

// The French home page as a browser laid it out in some windows, the same with the hologram and without: each
// piece as its kind, its text and what else it says of itself, and its box in each window (left, top, width,
// height). The role is in letters or in words, by the window.
interface Measured {
    pieces: Record<
        'letters' | 'words',
        [PieceKind, string, Record<string, string>?][]
    >;
    pages: Record<
        string,
        {
            width: number;
            height: number;
            floor: number;
            role: 'letters' | 'words';
            boxes: Box[];
            board: Box;
            texts: Box[];
        }
    >;
}

const { pieces, pages } = measured as unknown as Measured;
export const sizes = Object.keys(pages);

export interface Named extends PieceSpec {
    text: string;
}

export interface Page {
    bounds: Bounds;
    specs: Named[];
    backdrop: Backdrop;
}

// The page in a window of that size, with the hologram or, where it can't run, the board as a piece.
export const pageOf = (size: string, picture = true): Page => {
    const page = pages[size];
    if (!page) {
        throw new Error(`No page was measured at ${size}.`);
    }
    const { width, height, floor, role, boxes, board, texts } = page;
    const low =
        width >= 640 && height <= 500 ? { left: 0, right: 0 } : undefined;
    const all = pieces[role].flatMap(([kind, text, more], index) => {
        const box = boxes[index];
        return box ? [{ kind, text: text || 'a dot', more, box }] : [];
    });
    if (!picture) {
        all.push({ kind: 'block', text: 'the board', more: {}, box: board });
    }
    return {
        bounds: { width, floor },
        specs: all.map(
            ({ kind, text, more = {}, box: [left, top, wide, high] }, id) => ({
                id,
                kind,
                text,
                traits: traitsOf(kind, more),
                x: left + wide / 2,
                y: top + high / 2,
                width: wide,
                height: high * heightScaleOf(kind),
                ofName: more.name === 'true',
            }),
        ),
        backdrop: {
            ...(picture && pictureOn({ width, height, ground: floor, low })),
            texts: texts.map(([x, y, wide, high]) => ({
                min: { x, y },
                max: { x: x + wide, y: y + high },
            })),
        },
    };
};

export const topOf = ({ y, height }: Named): number => y - height / 2;
