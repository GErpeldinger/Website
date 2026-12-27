import { describe, expect, it } from 'vitest';
import { EventBus } from '../../../../assets/game/events/event_bus';
import type {
    FreedBy,
    GameEvents,
} from '../../../../assets/game/events/game_events';
import { monkeyWreck } from '../../../../assets/game/ports/monkey_wreck';

const setup = (): {
    wreck: ReturnType<typeof monkeyWreck>;
    time: { now: number };
    free: (by: FreedBy, count?: number) => void;
    restore: (count?: number) => void;
} => {
    const events = new EventBus<GameEvents>();
    const time = { now: 0 };
    let away = 0;
    return {
        time,
        wreck: monkeyWreck(events, {
            now: () => time.now,
            away: () => away,
        }),
        free: (by, count = 1): void => {
            for (let i = 0; i < count; i++) {
                away++;
                events.emit('item.freed', { id: i, kind: 'letter', by });
            }
        },
        restore: (count = 1): void => {
            for (let i = 0; i < count; i++) {
                away--;
                events.emit('item.restored', { id: i, kind: 'letter' });
            }
        },
    };
};
describe('what broke the page, as a context source', () => {
    it('stops listening', () => {
        const { wreck, free, restore } = setup();
        wreck.stop();

        free('bomb');
        restore();
        free('bomb');

        expect(wreck.source()).toEqual({
            wreckedAgain: false,
        });
    });
});

describe('what broke the page', () => {
    it('is the last thing that wrecks, whatever the hand and the falls add', () => {
        const { wreck, free } = setup();
        const by = (): unknown => wreck.source().wreckedBy;

        free('grab');
        free('impact');
        expect('wreckedBy' in wreck.source()).toBe(false);
        free('bomb');
        expect(by()).toBe('bomb');
        free('impact');
        free('grab');
        expect(by()).toBe('bomb');
        free('tornado');
        expect(by()).toBe('tornado');
        free('gravity');
        expect(by()).toBe('gravity');
    });

    it('is forgotten once a whole page is broken anew', () => {
        const { wreck, free, restore } = setup();
        free('bomb', 2);

        restore();
        free('grab');
        expect(wreck.source().wreckedBy).toBe('bomb');
        restore(2);
        free('grab');

        expect(wreck.source().wreckedBy).toBeUndefined();
    });
});

describe('a page wrecked again', () => {
    const again = (after: number, left = 0): boolean | undefined => {
        const { wreck, time, free, restore } = setup();
        free('bomb', 3);
        time.now = 5000;
        restore(3 - left);
        time.now += after;
        free('bomb', 2);
        // Whatever breaks next is the same wreck.
        time.now += 60_000;
        free('bomb');
        return wreck.source().wreckedAgain;
    };

    it('was whole ten seconds before at most', () => {
        expect(again(0)).toBe(true);
        expect(again(10_000)).toBe(true);
        expect(again(10_001)).toBe(false);
    });

    it('was whole: a rebuild that is not over does not count', () => {
        expect(again(100, 1)).toBe(false);
    });

    it('was not when it breaks for the first time, or long after', () => {
        const { wreck, time, free, restore } = setup();
        free('bomb');
        expect(wreck.source().wreckedAgain).toBe(false);
        restore();
        free('bomb');
        expect(wreck.source().wreckedAgain).toBe(true);
        restore();
        time.now = 20_000;

        free('bomb');

        expect(wreck.source().wreckedAgain).toBe(false);
    });
});
