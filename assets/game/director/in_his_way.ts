import { after, centre, moveBy, slide } from './hand';

// How far from the middle of him the first piece starts, clear of his body, and what is left between
// two of them.
const CLEAR = 45;
const GAP = 10;
// The room kept beyond them for the cigarette, up to the side of the screen.
const BEYOND = 50;
// It is given this long to leave his mouth. Then the hand throws it over them: that hard, or less
// where it would bounce back off the side.
const FALL_MS = 300;
const MOVES = 6;
const FAST = 25;
const BOUNCES = 28;
const UP = 12;

// The links, then the last block, which is the largest: light ones he would push along.
const heavy = (): Element[] => [
    ...document.querySelectorAll('[data-physics="link"]'),
    ...[...document.querySelectorAll('[data-physics="block"]')].slice(-1),
];

// The hand lays pieces in a row beside him, as many as there is room for, has him lose his cigarette
// and throws it beyond them.
export const blockHisWay = (
    knockOff: (then: () => void) => void,
): string | undefined => {
    const him = document.querySelector('[data-pose]');
    if (!him) {
        return 'The monkey is not on the page.';
    }
    const { x, y } = centre(him);
    const { clientWidth } = document.documentElement;
    const side = x < clientWidth / 2 ? 1 : -1;
    const room = side === 1 ? clientWidth - x : x;
    const throwOver = (): void => {
        const cigarette = document.querySelector('svg.lost-cigarette');
        if (cigarette) {
            const speed = Math.min(FAST, room / BOUNCES);
            moveBy(cigarette, { x: side * speed, y: -UP }, MOVES);
        }
    };
    const lay = ([piece, ...others]: Element[], from: number): boolean => {
        const width = piece?.getBoundingClientRect().width ?? Infinity;
        if (!piece || from + width + BEYOND > room) {
            return false;
        }
        slide(piece, { x: x + side * (from + width / 2), y }, () => {
            if (!lay(others, from + width + GAP)) {
                knockOff(() => {
                    after(FALL_MS, throwOver);
                });
            }
        });
        return true;
    };
    return lay(heavy(), CLEAR)
        ? undefined
        : 'Nothing heavy enough fits beside him here.';
};
