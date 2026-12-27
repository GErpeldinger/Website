import type { Act, Step } from '../../../brain/behaviour';
import type { MonkeyRequest } from '../../../ports/monkey';
import type { Outcome } from '../../../ports/motor';

// The visitor holds the last piece: he waits this long for it, looking again this often.
export const PATIENCE_MS = 6000;
export const LOOK_MS = 100;

// What he says, by how long he has waited: at once, then with time to have read it.
const ASKS: Readonly<Record<number, string>> = { 0: 'give', 3500: 'giveAgain' };
export const ASK_LINES: readonly string[] = Object.values(ASKS);

// One look at the piece he waits for, his foot tapping. `waited` is a number of looks, in ms.
export function* askForIt(
    act: Act,
    waited: number,
): Generator<Step<MonkeyRequest>, void, Outcome> {
    const line = ASKS[waited];
    if (line !== undefined) {
        act.say(line, undefined, { force: true });
    }
    yield { type: 'pose', pose: 'impatient', ms: LOOK_MS };
}
