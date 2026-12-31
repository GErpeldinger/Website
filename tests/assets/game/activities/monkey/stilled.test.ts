import { describe, expect, it } from 'vitest';
import stilled from '../../../../../assets/game/activities/monkey/stilled';
import type { StillCause } from '../../../../../assets/game/events/game_events';
import {
    defineBehaviour,
    wait,
} from '../../../../../assets/game/brain/behaviour';
import type { MonkeyRequest } from '../../../../../assets/game/ports/monkey';
import { knowing } from './acting';
import { stage } from './stage';

describe('why the set is still', () => {
    it.each<[StillCause, string]>([
        ['slow', 'stillSlow'],
        ['asked', 'stillAsked'],
        ['card', 'stillDrawn'],
        ['webgl', 'stillFailed'],
        ['failed', 'stillFailed'],
    ])('is said once the first word has been read (%s)', (cause, line) => {
        const { events, advance, log, motor } = stage({ stilled });

        events.emit('picture.stilled', { cause });
        advance(6399);
        expect(log).toEqual(['+monkey/stilled']);
        advance(1);

        expect(log).toEqual(['+monkey/stilled', line, '-monkey/stilled:done']);
        advance(60_000);
        expect(log).toHaveLength(3);
        expect(motor.requests).toEqual([]);
    });

    it('waits for him to be done with another word', () => {
        const other = defineBehaviour<MonkeyRequest>({
            actor: 'monkey',
            kind: 'line',
            priority: 0,
            triggers: ['page.measured'],
            canStart: () => true,
            lines: ['other'],
            *run(_context, act) {
                yield wait(6000);
                act.say('other');
            },
        });
        const { events, advance, log } = stage({ stilled, other });

        events.emit('picture.stilled', { cause: 'slow' });
        events.emit('page.measured', undefined);
        advance(6000);
        advance(400);
        expect(log).not.toContain('stillSlow');
        advance(1699);
        expect(log).not.toContain('stillSlow');
        advance(1);
        expect(log).toContain('stillSlow');
    });

    it('is not said of anything else', () => {
        const { events, advance, log } = stage({ stilled });

        events.emit('page.measured', undefined);
        advance(10_000);

        expect(log).toEqual([]);
        expect(stilled.canStart(knowing({}))).toBe(false);
    });
});
