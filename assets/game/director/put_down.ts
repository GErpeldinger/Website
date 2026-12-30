import { after, centre, sizeOf, slide } from './hand';

// It is given this long to fall from his mouth and settle.
const SETTLE_MS = 700;
// How far from the middle of him a piece lies within reach of his arm, clear of his body, for his art's
// size.
const BESIDE = 35;

// The hand puts the dropped cigarette down on the top edge of `piece`.
const putDownOn = (piece: Element): void => {
    const cigarette = document.querySelector('svg.lost-cigarette');
    if (cigarette) {
        const { x } = centre(piece);
        slide(cigarette, { x, y: piece.getBoundingClientRect().top });
    }
};

type KnockOff = (then: () => void) => string | undefined;

// The hand puts his cigarette down on the first letter of the name.
export const putOnName = (knockOff: KnockOff): string | undefined => {
    const letter = document.querySelector('[data-physics="letter"]');
    return letter
        ? knockOff(() => {
              after(SETTLE_MS, () => {
                  putDownOn(letter);
              });
          })
        : 'There is no name on the page.';
};

// The hand lays a link beside him, on the roomier side, and puts his cigarette down on it.
export const putBesideHim = (knockOff: KnockOff): string | undefined => {
    const him = document.querySelector('[data-pose]');
    const link = document.querySelector('[data-physics="link"]');
    if (!him || !link) {
        return 'He, or a link to lay beside him, is not on the page.';
    }
    const { x, y } = centre(him);
    const side = x < document.documentElement.clientWidth / 2 ? 1 : -1;
    const from = BESIDE * sizeOf(him) + link.getBoundingClientRect().width / 2;
    slide(link, { x: x + side * from, y }, () => {
        knockOff(() => {
            after(SETTLE_MS, () => {
                putDownOn(link);
            });
        });
    });
    return undefined;
};
