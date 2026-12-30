import {
    wait,
    type Act,
    type Context,
    type Run,
} from '../../../brain/behaviour';
import type { MonkeyRequest } from '../../../ports/monkey';

const WAIT = 100;
// Taken, blown away or on a page measured again on his way up, or brought down before it is lit, he starts again,
// so many times in all.
const TRIES = 3;

type Perch = NonNullable<Context['perches']>[number];

// A roof where there is one: nobody bothers him there. Or else as high as he can go.
const refuge = ({ perches = [], roll = 0 }: Context): Perch | undefined => {
    const roofs = perches.filter(({ far }) => far === true);
    return roofs.length > 0
        ? roofs[Math.floor(roll * roofs.length)]
        : perches.toSorted((a, b) => a.y - b.y)[0];
};

// Robbed again so soon, he goes and smokes elsewhere. Not where he can't climb, nor from up there; and as his
// outing for the view, not under reduced motion.
export const isFedUp = (context: Context): boolean =>
    context.robbedAgain === true &&
    context.hanging !== true &&
    context.upOnPage?.() !== true &&
    context.reducedMotion === false &&
    context.zeroGravity === false &&
    refuge(context) !== undefined;

// It lies on the page, or the visitor has it.
export const isGone = ({ cigarette }: Context): boolean =>
    cigarette !== undefined;

// His way up there, over one smoke.
export class Ascent {
    #left = TRIES;

    // Brought down since, he has somewhere to go again, and has not tried enough.
    isDue(context: Context): boolean {
        const { seats = [] } = context;
        return (
            this.#left > 0 &&
            seats.length === 0 &&
            refuge(context) !== undefined
        );
    }

    // Up there, or left where he is once he has tried enough, or has nowhere to go, or nothing to
    // smoke there, any more.
    *goUp(act: Act): Run<MonkeyRequest> {
        while (this.#left > 0) {
            const to = refuge(act.context());
            if (!to || isGone(act.context())) {
                return;
            }
            this.#left -= 1;
            const { x, y } = to;
            if ((yield { type: 'go', to: { rest: { x, y } } }) === 'done') {
                return;
            }
            // Thrown, he still lies on his side: from there he has no way anywhere, and would try it all at once.
            do {
                yield wait(WAIT);
            } while (act.context().free === false);
        }
    }
}
