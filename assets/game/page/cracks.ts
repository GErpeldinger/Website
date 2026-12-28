import '../../styles/blocks/effects.css';
import type { Point } from '../events/game_events';

const SVG = 'http://www.w3.org/2000/svg';
const WIDTH = 60;
// How far the mark goes past the piece, up and down.
const PAST = 45;
// From the end of the cut at (0, 0), away from the piece, in the left side of the page.
const LINES = [
    '0,0 7,-13 3,-24 9,-40',
    '0,0 15,-8 21,-19 36,-23',
    '7,-13 17,-22',
];
// Each a chip of the side, and the way it falls.
const SPLINTERS = [
    { points: '4,-6 13,-2 5,4', dx: 26, dy: 70 },
    { points: '8,-14 15,-17 13,-7', dx: 44, dy: 52 },
    { points: '2,4 9,7 3,12', dx: 14, dy: 84 },
];

const draw = (name: string, given: Record<string, string>): SVGElement => {
    const element = document.createElementNS(SVG, name);
    for (const [key, value] of Object.entries(given)) {
        element.setAttribute(key, value);
    }
    return element;
};

// The cracks from one end of the cut.
const cracked = (transform: string): SVGElement => {
    const end = draw('g', { transform });
    end.append(...LINES.map((points) => draw('polyline', { points })));
    return end;
};

// What a piece that plants itself does to the side of the page: cracks from both ends of the cut, for as
// long as it is there, and a few splinters that fall. How they look is the CSS's: `[data-cracks]`.
export class Cracks {
    readonly #parent: HTMLElement;

    constructor(parent: HTMLElement) {
        this.#parent = parent;
    }

    add(id: number, { x, y }: Point, span: number): void {
        const height = span + 2 * PAST;
        const mark = draw('svg', {
            'data-cracks': x === 0 ? 'left' : 'right',
            'data-by': String(id),
            'aria-hidden': 'true',
            width: String(WIDTH),
            height: String(height),
        });
        mark.style.left = `${String(x === 0 ? 0 : x - WIDTH)}px`;
        mark.style.top = `${String(y - height / 2)}px`;
        const upper = cracked(`translate(0 ${String(PAST)})`);
        const lower = cracked(
            `translate(0 ${String(PAST + span)}) scale(1 -1)`,
        );
        lower.append(
            ...SPLINTERS.map(({ points, dx, dy }) => {
                const splinter = draw('polygon', { points });
                splinter.style.setProperty('--dx', `${String(dx)}px`);
                // Drawn upside down: up is down.
                splinter.style.setProperty('--dy', `${String(-dy)}px`);
                return splinter;
            }),
        );
        mark.append(upper, lower);
        this.#parent.append(mark);
    }

    remove(id: number): void {
        this.#wipe(`[data-cracks][data-by="${String(id)}"]`);
    }

    clear(): void {
        this.#wipe('[data-cracks]');
    }

    #wipe(marks: string): void {
        for (const mark of this.#parent.querySelectorAll(marks)) {
            mark.remove();
        }
    }
}
