import { wait, type Act, type Context } from '../../../brain/behaviour';
import { unlessCut } from '../../../brain/cut_short';
import { STYLES } from './opening';
import { isShow, type Programme } from './programme';
import repertoire from './repertoire.json';
import type { Steps } from './show_number';
import { piecesOut } from './state';
import { tidy, type Pause } from './tidy';

// He takes his time over a single piece: a look at it, then one neat move.
function* lookAt(context: Context): Steps<void> {
    const { loosePieces = [], monkeyX = 0 } = context;
    const [piece] = loosePieces;
    if (piece) {
        yield {
            type: 'face',
            direction: piece.x < monkeyX ? 'left' : 'right',
        };
        yield wait(repertoire.look);
    }
}

// The foreman looks the site over, behind him first.
function* survey({ facing = 'right' }: Context): Steps<void> {
    for (const direction of [
        facing === 'right' ? 'left' : 'right',
        facing,
    ] as const) {
        yield { type: 'face', direction };
        yield wait(repertoire.survey);
    }
}

// Tidies up as a show, at a run. A job of some size has a style, where motion is welcome: it is on
// his face until the page is whole, and he has a word about it once his opening line has been read.
export function* show(
    act: Act,
    programme: Programme,
    pause: (placed: number) => Pause | undefined,
): Steps<void> {
    const context = act.context();
    const moving = context.reducedMotion === false;
    const styled = moving && isShow(programme.size);
    const { mood, line } = STYLES[programme.style];
    let said = !styled;
    if (styled) {
        yield { type: 'mood', mood };
        if (programme.style === 'foreman') {
            yield* unlessCut(survey(context));
        }
    } else if (moving && programme.size === 'one') {
        yield* unlessCut(lookAt(context));
    }
    yield* tidy(act, {
        pace: 'run',
        programme,
        // Before he looked about: a second press meanwhile may have emptied the page.
        size: piecesOut(context),
        done: (last) => {
            last.say('done', undefined, { force: true });
        },
        pause: (placed) => {
            // Held back while another line is up: he says it after a later piece.
            said ||= act.say(line);
            return pause(placed);
        },
    });
    if (styled) {
        yield { type: 'mood', mood: 'calm' };
    }
}
