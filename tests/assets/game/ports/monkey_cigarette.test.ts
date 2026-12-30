import { describe, expect, it } from 'vitest';
import { EventBus } from '../../../../assets/game/events/event_bus';
import type { GameEvents } from '../../../../assets/game/events/game_events';
import {
    isAtArm,
    isLevel,
    SNEEZE_LEAST,
    SNEEZE_SPREAD,
    sneezes,
    thefts,
    withinReach,
} from '../../../../assets/game/ports/monkey_cigarette';

const setup = (
    draw = 0.5,
): {
    events: EventBus<GameEvents>;
    time: { now: number };
    stop: () => void;
    sneezeDue: () => boolean | undefined;
} => {
    const events = new EventBus<GameEvents>();
    const time = { now: 1000 };
    const { source, stop } = sneezes(
        events,
        () => time.now,
        () => draw,
    );
    return { events, time, stop, sneezeDue: () => source().sneezeDue };
};

describe('a cigarette on what he stands on', () => {
    it.each([
        [0, true],
        [95, true],
        [-0.1, false],
        [95.1, false],
    ])('is %f px under the top of his head: %s', (dy, level) => {
        expect(isLevel({ x: 900, y: 200 + dy }, { x: 300, y: 200 })).toBe(
            level,
        );
    });
});

describe('a cigarette at arm’s length on a piece', () => {
    it.each([
        [60, 0, true],
        [-60, 95, true],
        [0, -30, true],
        [60.1, 0, false],
        [-60.1, 0, false],
        [0, -30.1, false],
        [0, 95.1, false],
    ])('is %f px beside and %f px under his head: %s', (dx, dy, near) => {
        expect(isAtArm({ x: 300 + dx, y: 200 + dy }, { x: 300, y: 200 })).toBe(
            near,
        );
    });
});

describe('the sneeze', () => {
    it('is not due in the first interval, 45 s plus the draw of 30 s from the start', () => {
        const { time, sneezeDue } = setup(0.5);
        const due = 1000 + SNEEZE_LEAST + 0.5 * SNEEZE_SPREAD;

        time.now = due - 1;
        expect(sneezeDue()).toBe(false);
        time.now = due;
        expect(sneezeDue()).toBe(true);
    });

    it('is due from 45 s at the soonest and 75 s at the latest', () => {
        const soon = setup(0);
        soon.time.now = 1000 + SNEEZE_LEAST;
        expect(soon.sneezeDue()).toBe(true);

        const late = setup(1);
        late.time.now = 1000 + SNEEZE_LEAST + SNEEZE_SPREAD - 1;
        expect(late.sneezeDue()).toBe(false);
        late.time.now = 1000 + SNEEZE_LEAST + SNEEZE_SPREAD;
        expect(late.sneezeDue()).toBe(true);
    });

    it('starts a new interval at every loss', () => {
        const { events, time, sneezeDue } = setup(0);
        time.now = 1000 + SNEEZE_LEAST;
        expect(sneezeDue()).toBe(true);

        events.emit('cig.lost', { cause: 'hit', at: { x: 0, y: 0 } });

        expect(sneezeDue()).toBe(false);
        time.now += SNEEZE_LEAST - 1;
        expect(sneezeDue()).toBe(false);
        time.now += 1;
        expect(sneezeDue()).toBe(true);
    });

    it('is no longer moved by losses once stopped', () => {
        const { events, time, stop, sneezeDue } = setup(0);
        stop();
        time.now = 1000 + SNEEZE_LEAST;

        events.emit('cig.lost', { cause: 'hit', at: { x: 0, y: 0 } });

        expect(sneezeDue()).toBe(true);
    });
});

describe('the reach of his head', () => {
    const head = { x: 300, y: 600 };

    it('is the straight distance, less than the reach', () => {
        expect(withinReach({ x: 329, y: 600 }, head, 30)).toBe(true);
        expect(withinReach({ x: 330, y: 600 }, head, 30)).toBe(false);
        expect(withinReach({ x: 300, y: 571 }, head, 30)).toBe(true);
        expect(withinReach({ x: 300, y: 570 }, head, 30)).toBe(false);
        expect(withinReach({ x: 300, y: 629 }, head, 30)).toBe(true);
        expect(withinReach({ x: 270, y: 600 }, head, 30)).toBe(false);
    });

    it('is across and up together: 18 and 24 are 30 away', () => {
        expect(withinReach({ x: 318, y: 576 }, head, 30)).toBe(false);
        expect(withinReach({ x: 317, y: 576 }, head, 30)).toBe(true);
    });
});

describe('the thefts of his cigarette', () => {
    const at = { x: 0, y: 0 };

    it('are too much from the second within a minute, and stay so until he loses it another way', () => {
        const events = new EventBus<GameEvents>();
        const time = { now: 5000 };
        const { source, stop } = thefts(events, () => time.now);
        const lose = (cause: 'taken' | 'hit', after: number): unknown => {
            time.now += after;
            events.emit('cig.lost', { cause, at });
            return source();
        };
        expect(source()).toMatchObject({ robbedAgain: false });
        expect(lose('taken', 0)).toMatchObject({ robbedAgain: false });
        expect(lose('taken', 60_001)).toMatchObject({ robbedAgain: false });
        expect(lose('taken', 60_000)).toMatchObject({ robbedAgain: true });
        time.now += 100_000;
        expect(source()).toMatchObject({ robbedAgain: true });

        expect(lose('taken', 0)).toMatchObject({ robbedAgain: false });
        // It is no theft, and he forgets none for it.
        expect(lose('hit', 20_000)).toMatchObject({ robbedAgain: false });
        expect(lose('taken', 40_000)).toMatchObject({ robbedAgain: true });
        expect(lose('hit', 0)).toMatchObject({ robbedAgain: false });

        stop();
        expect(lose('taken', 0)).toMatchObject({ robbedAgain: false });
    });

    it('have him leave from when he says so until he loses it again, or is sent elsewhere', () => {
        const events = new EventBus<GameEvents>();
        const { source, stop } = thefts(events, () => 0);
        const say = (key: string): unknown => {
            events.emit('line.said', { actor: 'monkey', key, text: '' });
            return source();
        };
        expect(source()).toMatchObject({ saidHeLeaves: false });
        expect(say('found')).toMatchObject({ saidHeLeaves: false });
        expect(say('fedUp')).toMatchObject({ saidHeLeaves: true });
        expect(say('relit')).toMatchObject({ saidHeLeaves: true });
        events.emit('cig.lost', { cause: 'hit', at });
        expect(source()).toMatchObject({ saidHeLeaves: false });
        say('fedUp');
        events.emit('climb.wished', { to: [] });
        expect(source()).toMatchObject({ saidHeLeaves: false });

        stop();
        expect(say('fedUp')).toMatchObject({ saidHeLeaves: false });
    });
});
