import { wait, type Act, type Run } from '../../../brain/behaviour';
import type { Facing, MonkeyRequest } from '../../../ports/monkey';
import type { Sight } from './sight';

// The prototype's timings, in ms of game time, and distances, in his own px.
const NOTICE = 700;
const NOTICE_AFTER_SNEEZE = 900;
const LOOK = 1500;
const TURN = 380;
const TURNS = Math.ceil(LOOK / TURN);
const WRONG_WAY = 110;
const MARGIN = 40;

const other = (facing: Facing): Facing =>
    facing === 'left' ? 'right' : 'left';

// The visitor taking the cigarette ends the notice and the look: he goes for it. So does
// super-monkey getting it back: there is nothing to look for.
const taken = (act: Act): boolean => {
    const { cigarette, cigaretteHeld } = act.context();
    return cigaretteHeld === true || cigarette === undefined;
};

// He notices, standing still, then looks about, turning the other way every so often.
export function* notice(act: Act, sneezed: boolean): Run<MonkeyRequest> {
    if (taken(act)) {
        return;
    }
    yield wait(sneezed ? NOTICE_AFTER_SNEEZE : NOTICE);
    if (taken(act)) {
        return;
    }
    act.say('search', undefined, { force: true });
    let facing = other(act.context().facing ?? 'right');
    for (let turn = 0; turn < TURNS && !taken(act); turn++) {
        yield { type: 'face', direction: facing };
        facing = other(facing);
        yield wait(Math.min(TURN, LOOK - turn * TURN));
    }
}

// He looks the wrong way first, unless he sees the visitor holding it. Wary: put down beside it meanwhile,
// he doesn't go on with that.
export function* goTheWrongWay(
    act: Act,
    { cigarette, held, monkeyX, pageWidth, pageInset, scale }: Sight,
): Run<MonkeyRequest> {
    if (held) {
        return;
    }
    const side = cigarette.x > monkeyX ? -1 : 1;
    const x = monkeyX + side * WRONG_WAY * scale;
    const inset = pageInset + MARGIN * scale;
    yield {
        type: 'go',
        to: { x: Math.max(inset, Math.min(pageWidth - inset, x)) },
        wary: true,
    };
    act.say('search');
}
