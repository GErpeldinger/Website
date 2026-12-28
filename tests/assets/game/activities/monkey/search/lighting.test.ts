import { describe, expect, it } from 'vitest';
import flee from '../../../../../../assets/game/activities/monkey/flee';
import { fallen, held, searching } from './searching';

const light = { type: 'pose', pose: 'light', ms: 1900 };
const onTheFloor = { x: 600, y: 690 };

describe('finding it', () => {
    it('picks it up, says so even right after another line, and lights it with the lighter', () => {
        const { log, motor, advance, asked, next } = searching({
            monkeyX: 600,
        });
        expect(asked()).toEqual({ type: 'pickup' });

        // The world takes it off the floor.
        expect(next({ cigarette: undefined })).toEqual(light);
        expect(log.at(-1)).toBe('found');
        expect(motor.layers.at(-1)).toBe('body');
        expect(next()).toEqual({ type: 'relight' });
        next();
        advance(100);

        expect(log.at(-1)).toBe('-monkey/search:done');
    });

    it('does nothing more when it is no longer there to be picked up', () => {
        const { log, advance, asked, next } = searching({ monkeyX: 600 });
        expect(asked()).toEqual({ type: 'pickup' });

        expect(next({ cigarette: undefined }, 'failed')).toBeUndefined();
        advance(100);

        expect(log.at(-1)).toBe('-monkey/search:done');
    });
});

describe('snatching it', () => {
    it('lights it without the line of finding it, which the snatch has', () => {
        const { log, advance, asked, next } = held({
            cigarette: { x: 310, y: 610 },
        });
        expect(asked()).toEqual({ type: 'pickup' });

        expect(next()).toEqual(light);
        expect(next()).toEqual({ type: 'relight' });
        next({ cigarette: undefined, cigaretteHeld: false });
        advance(100);

        expect(log).toEqual(['+monkey/search', '-monkey/search:done']);
    });
});

describe('giving up on it', () => {
    // It is high up against the wall, and 12 s have gone by.
    const hopeless = (): ReturnType<typeof searching> => {
        const s = searching({ cigarette: { x: 1000, y: 5 } });
        s.advance(12_000);
        return s;
    };

    it('says it has gone out, and lights a new one the same way', () => {
        const { log, advance, next } = hopeless();
        expect(next()).toEqual({ type: 'discard' });

        expect(next({ cigarette: undefined })).toEqual(light);
        expect(log.at(-1)).toBe('giveUp');
        expect(next()).toEqual({ type: 'relight' });
        next();
        advance(100);

        expect(log.at(-1)).toBe('-monkey/search:done');
    });

    it('says nothing when he spoke a moment ago', () => {
        const { log, advance, next } = searching({
            cigarette: { x: 1000, y: 5 },
        });
        advance(11_999);
        expect(next({ monkeyX: 980 })).toMatchObject({ type: 'jump' });
        expect(log.at(-1)).toBe('jump');
        advance(1);
        expect(next()).toEqual({ type: 'discard' });

        expect(next({ cigarette: undefined })).toEqual(light);
        expect(log.at(-1)).toBe('jump');
    });

    it('does nothing more when there is nothing to give up', () => {
        const { log, advance, next } = hopeless();
        expect(next()).toEqual({ type: 'discard' });

        expect(next({ cigarette: undefined }, 'failed')).toBeUndefined();
        advance(100);

        expect(log.at(-1)).toBe('-monkey/search:done');
    });

    it('is the same when the visitor held it', () => {
        const { log, advance, asked, next } = held({ monkeyX: 600 });
        advance(12_000);
        expect(asked()).toEqual({ type: 'discard' });

        expect(next({ cigarette: undefined, cigaretteHeld: false })).toEqual(
            light,
        );
        expect(log.at(-1)).toBe('giveUp');
    });
});

describe('a flee while he lights it', () => {
    it('has him ask for the lighter again, and light it', () => {
        const { events, asked, next } = searching({ monkeyX: 600 }, { flee });
        expect(next()).toEqual(light);

        events.emit('bomb.placed', { id: 1, at: { x: 100, y: 690 } });
        expect(asked()).toMatchObject({ type: 'walk', pace: 'run' });

        expect(next()).toEqual(light);
        expect(next()).toEqual({ type: 'relight' });
    });

    it('has him look for it again when it was lost again meanwhile', () => {
        const { events, context, advance, asked, next } = searching(
            { monkeyX: 600 },
            { flee },
        );
        expect(next({ cigarette: undefined })).toEqual(light);

        // The page is measured again as he flees, and a hit loses the new cigarette.
        events.emit('bomb.placed', { id: 1, at: { x: 100, y: 690 } });
        context.cigarette = onTheFloor;
        events.emit('cig.lost', { cause: 'hit', at: onTheFloor });
        expect(next()).toEqual(light);
        expect(next()).toEqual({ type: 'relight' });

        expect(next({}, 'failed')).toBeUndefined();
        advance(100);
        expect(asked()).toEqual({ type: 'pickup' });
    });
});

describe('the cigarette super-monkey took back', () => {
    // Out of his mouth, and off the page once super-monkey has it.
    const out = { hasCigarette: false, grounded: true };
    const back = { cigarette: undefined };

    it('is lit at once when he stands', () => {
        const { log, next } = searching(out);

        expect(next(back)).toEqual(light);
        expect(next()).toEqual({ type: 'relight' });
        next({ hasCigarette: true });

        expect(log.at(-1)).toBe('-monkey/search:done');
    });

    it('is lit once he has landed', () => {
        const { context, advance, asked, next } = searching(out);
        next({ ...back, grounded: false });
        advance(500);
        expect(asked()).toBeUndefined();

        context.grounded = true;
        advance(100);

        expect(asked()).toEqual(light);
    });

    it('is lit after 2 s in the air, as he never lands in zero gravity', () => {
        const { advance, asked, next } = searching(out);
        next({ ...back, grounded: false });

        for (let look = 1; look < 20; look++) {
            advance(100);
            expect(asked()).toBeUndefined();
        }
        advance(100);

        expect(asked()).toEqual(light);
    });

    it('is not lit when the page gave it back lit', () => {
        const { log, next } = searching(out);

        expect(next({ ...back, hasCigarette: true })).toBeUndefined();

        expect(log.at(-1)).toBe('-monkey/search:done');
    });

    it('is looked for again when it was lost again before he lit it', () => {
        const { next } = searching(out);
        expect(next(back)).toEqual(light);

        expect(next({ cigarette: onTheFloor })).toEqual({ type: 'relight' });

        expect(next({}, 'failed')).toEqual({
            type: 'walk',
            x: 600,
            wary: true,
        });
    });

    it('is lit without a notice or a look when the search only starts then', () => {
        const { log, next } = fallen({ ...out, ...back });

        expect(next()).toEqual(light);

        expect(log).toEqual(['+monkey/search']);
    });

    it('is looked for from the start when it was lost again during that lighting', () => {
        const { next } = fallen({ ...out, ...back });
        expect(next()).toEqual(light);
        expect(next()).toEqual({ type: 'relight' });

        expect(next({ cigarette: onTheFloor }, 'failed')).toEqual({
            type: 'walk',
            x: 190,
            wary: true,
        });
    });
});
