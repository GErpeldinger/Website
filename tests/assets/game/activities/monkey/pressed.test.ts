import { expect, it } from 'vitest';
import pressed from '../../../../../assets/game/activities/monkey/pressed';

// What it answers, next to the rush, is in rush.test.ts.
it('is a line, so that it stops nothing', () => {
    expect(pressed).toMatchObject({
        kind: 'line',
        triggers: ['rebuild.requested'],
        lines: ['rushing'],
    });
});
