import { expect, it } from 'vitest';
import {
    ASK_LINES,
    askForIt,
    LOOK_MS,
    PATIENCE_MS,
} from '../../../../../../assets/game/activities/monkey/rebuild/ask';
import { acting } from '../acting';

it('taps his foot for a look at a time', () => {
    const steps = askForIt(acting(), 200);

    expect(steps.next().value).toEqual({
        type: 'pose',
        pose: 'impatient',
        ms: 100,
    });
    expect(steps.next('done').done).toBe(true);
    expect(LOOK_MS).toBe(100);
});

it('asks for it at once, asks again half way, and says nothing else in 6 s', () => {
    const act = acting();
    const asked: [number, unknown][] = [];

    for (let waited = 0; waited < PATIENCE_MS; waited += LOOK_MS) {
        act.say.mockClear();
        askForIt(act, waited).next();
        asked.push(
            ...act.say.mock.calls.map((call): [number, unknown] => [
                waited,
                call,
            ]),
        );
    }

    expect(PATIENCE_MS).toBe(6000);
    expect(asked).toEqual([
        [0, ['give', undefined, { force: true }]],
        [3500, ['giveAgain', undefined, { force: true }]],
    ]);
    expect(ASK_LINES).toEqual(['give', 'giveAgain']);
});
