import { after, glide, letGo, nextFrame, now, take } from './hand';

// How far to his side and over his head it is let go: he catches it in a leap.
const ASIDE = 10;
const OVER = 100;
// He smokes the first one for this long before the next theft.
const SMOKES_MS = 1500;
// He looks for it, and lights it, within this long, or the hand gives up.
const WAITS_MS = 20_000;

const isShown = (element: Element): boolean =>
    getComputedStyle(element).visibility !== 'hidden';

// The one of his two cigarettes that is drawn, while he has it lit.
const grip = (): Element | undefined => {
    const him = document.querySelector<SVGElement>('svg[data-pose]');
    return him && him.dataset.cigarette === undefined
        ? [...him.querySelectorAll('.cig-grip')].find(isShown)
        : undefined;
};

const rob = (from: Element, then?: () => void): void => {
    const at = take(from);
    glide(at, { x: at.x + ASIDE, y: at.y - OVER }, () => {
        letGo(at);
        then?.();
    });
};

const onceLit = (then: (from: Element) => void): void => {
    const start = now();
    const look = (): void => {
        const from = grip();
        if (from) {
            then(from);
        } else if (now() - start < WAITS_MS) {
            nextFrame(look);
        }
    };
    look();
};

// The hand takes his cigarette right from him, and again as soon as he has smoked a little.
export const robTwice = (): string | undefined => {
    const first = grip();
    if (!first) {
        return 'He has no lit cigarette in sight to take.';
    }
    rob(first, () => {
        onceLit(() => {
            after(SMOKES_MS, () => {
                onceLit((from) => {
                    rob(from);
                });
            });
        });
    });
    return undefined;
};
