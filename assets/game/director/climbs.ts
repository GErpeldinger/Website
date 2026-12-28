import { after, centre, slide } from './hand';

// How far under its place the letter is let go, clear of the text on every width, and how long it is
// given to fall.
const DOWN = 330;
const FALL_MS = 1200;
// He is let go with his feet over the line below: he lands in the hole, instead of going through.
const ABOVE = 20;

// The hand pulls a letter out of the name, then slides him slowly in its place and lets go. The widest
// one: he fits there on a phone too.
export const slideIntoName = (): string | undefined => {
    const him = document.querySelector('[data-pose]');
    if (!him) {
        return 'The monkey is not on the page.';
    }
    const [widest] = [
        ...document.querySelectorAll('[data-physics="letter"]'),
    ].sort(
        (a, b) =>
            b.getBoundingClientRect().width - a.getBoundingClientRect().width,
    );
    if (!widest) {
        return 'There is no name on the page.';
    }
    const { x, y } = centre(widest);
    slide(widest, { x, y: y + DOWN }, () => {
        after(FALL_MS, () => {
            slide(him, { x, y: y - ABOVE });
        });
    });
    return undefined;
};
