import { describe, expect, it } from 'vitest';
import flee from '../../../../../../assets/game/activities/monkey/flee';
import {
    lightWhatCameBack,
    takeAndLight,
} from '../../../../../../assets/game/activities/monkey/search/lighting';
import { answering, type Changing } from '../acting';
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
        expect(asked()).toMatchObject({ type: 'go', pace: 'run' });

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
            type: 'go',
            to: { x: 600 },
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
            type: 'go',
            to: { x: 190 },
            wary: true,
        });
    });
});

describe('having found it up on the page', () => {
    const NEAR = { type: 'go', to: { rest: 'near' } };
    const DOWN = {
        type: 'go',
        to: { x: 340 },
        pace: 'walk',
        wary: true,
    };
    // What he does next, once he has it.
    const found = (world: Changing): ReturnType<typeof answering> => {
        const s = answering((act) => takeAndLight(act, 'found'), world);
        expect(s.next()).toEqual({ type: 'pickup' });
        return s;
    };

    it('lights it there when he can sit there, or on the road', () => {
        expect(found({}).next()).toEqual(light);
        expect(found({ onFloor: true }).next()).toEqual(light);
        expect(found({ onFloor: false, seats: [4] }).next()).toEqual(light);
    });

    it.each([
        ['hanging', { hanging: true }],
        ['hanging from where he can sit', { hanging: true, seats: [4] }],
        ['standing where he can’t', { onFloor: false }],
        ['standing over a text', { onFloor: false, seats: [] }],
    ])('goes to where he can stay first: %s', (_, world) => {
        const s = found(world);
        expect(s.next()).toEqual(NEAR);
        // He says it as he takes it, not once there.
        expect(s.say.mock.calls).toEqual([
            ['found', undefined, { force: true }],
        ]);
        expect(s.next()).toEqual(light);
        expect(s.say).toHaveBeenCalledOnce();
    });

    it('goes down with nowhere to stay', () => {
        const s = found({ hanging: true, monkeyX: 340 });
        expect(s.next()).toEqual(NEAR);
        expect(s.next({}, 'failed')).toEqual(DOWN);
        expect(s.next()).toEqual(light);
    });

    it('starts again when the visitor takes him on his way down', () => {
        const s = found({ hanging: true, monkeyX: 340, free: true });
        s.next();
        expect(s.next({}, 'failed')).toEqual(DOWN);
        expect(s.next({ free: false })).toEqual({ type: 'wait', ms: 100 });
        expect(s.next({ hanging: false, onFloor: true, free: true })).toEqual(
            light,
        );
    });

    it('waits for the visitor to put him down', () => {
        const s = found({ hanging: true });
        expect(s.next()).toEqual(NEAR);
        expect(s.next({ free: false }, 'failed')).toEqual({
            type: 'wait',
            ms: 100,
        });
        expect(s.next()).toEqual(NEAR);
        s.next({}, 'failed');
        expect(s.next({ hanging: false, onFloor: true })).toEqual(light);
    });
});

describe('having caught it in a leap', () => {
    const inTheAir = { grounded: false, onFloor: false };
    const down = { grounded: true, onFloor: true };
    const pause = { type: 'wait', ms: 100 };
    const caught = (
        world: Changing,
        isRobbed = true,
    ): ReturnType<typeof answering> => {
        const s = answering((act) => takeAndLight(act, 'found', isRobbed), {
            ...world,
        });
        expect(s.next()).toEqual({ type: 'pickup' });
        return s;
    };

    it('comes down, and lights it where he lands', () => {
        const s = caught(inTheAir);
        expect(s.next()).toEqual(pause);
        expect(s.next()).toEqual(pause);
        expect(s.next(down)).toEqual(light);
    });

    it('comes down first even as he has just left the road, or passes a seat', () => {
        expect(caught({ grounded: false, onFloor: true }).next()).toEqual(
            pause,
        );
        expect(caught({ ...inTheAir, seats: [4] }).next()).toEqual(pause);
    });

    it('goes to where he can stay when he lands on a text', () => {
        const s = caught(inTheAir);
        expect(s.next()).toEqual(pause);
        expect(s.next({ grounded: true })).toEqual({
            type: 'go',
            to: { rest: 'near' },
        });
    });

    it('waits for no landing where he floats, or by his hands', () => {
        for (const over of [{ zeroGravity: true }, { hanging: true }]) {
            expect(caught({ ...inTheAir, ...over }).next()).toEqual({
                type: 'go',
                to: { rest: 'near' },
            });
        }
    });

    it('says he found it only when he had to look for it', () => {
        for (const [isRobbed, line] of [
            [true, 'snatched'],
            [false, 'found'],
        ] as const) {
            const s = caught(inTheAir, isRobbed);
            s.next();
            expect(s.say.mock.calls).toEqual([
                [line, undefined, { force: true }],
            ]);
        }
    });
});

describe('having had enough of being robbed', () => {
    const tired: Changing = {
        robbedAgain: true,
        reducedMotion: false,
        zeroGravity: false,
        perches: [{ x: 100, y: 200, far: true }],
        onFloor: true,
        monkeyX: 480,
        now: 0,
    };
    const upThere: Changing = { onFloor: false, seats: [-1] };
    const GO = { type: 'go', to: { rest: { x: 100, y: 200 } } };
    const gone = { cigarette: { x: 5, y: 690 } };
    const taking = (
        how: 'found' | 'snatched' | 'gave up',
        over: Changing = {},
    ): ReturnType<typeof answering> => {
        const s = answering((act) => takeAndLight(act, how, true), {
            ...tired,
            ...over,
        });
        s.next();
        return s;
    };

    it('says so, goes up with it unlit, lights it there, and says he is there', () => {
        const s = taking('found');
        expect(s.next()).toEqual(GO);
        expect(s.say.mock.calls).toEqual([
            ['fedUp', undefined, { force: true }],
        ]);
        expect(s.next(upThere)).toEqual(light);
        expect(s.next()).toEqual({ type: 'relight' });
        expect(s.emit).not.toHaveBeenCalled();
        expect(s.next()).toBe('end');
        expect(s.emit.mock.calls).toEqual([['retreat.reached', undefined]]);
        expect(s.say).toHaveBeenCalledOnce();
    });

    it('goes up too with the one he snatched, whose line is the snatch’s', () => {
        const s = taking('snatched');
        expect(s.next()).toEqual(GO);
        expect(s.say).not.toHaveBeenCalled();
    });

    it('lights it on the spot, with the usual line, when he can’t leave or gave up on it', () => {
        const s = taking('found', { perches: [] });
        expect(s.next()).toEqual(light);
        expect(s.say.mock.calls[0]?.[0]).toBe('snatched');
        s.next();
        expect(s.next()).toBe('end');

        expect(taking('gave up').next()).toEqual(light);
    });

    it('lights it where he is left when he never gets there', () => {
        const s = taking('found');
        for (let turn = 1; turn <= 3; turn++) {
            expect(s.next()).toEqual(GO);
            expect(s.next({}, 'failed')).toEqual({ type: 'wait', ms: 100 });
        }
        expect(s.next()).toEqual(light);
        s.next();
        expect(s.next()).toBe('end');
    });

    it('goes up again before it is lit when he is brought down meanwhile, three times in all', () => {
        const s = taking('found');
        const road: Changing = { onFloor: true, seats: [] };
        for (let turn = 1; turn <= 3; turn++) {
            expect(s.next(road)).toEqual(GO);
            expect(s.next(upThere)).toEqual(light);
        }
        expect(s.next(road)).toEqual({ type: 'relight' });
        expect(s.next()).toBe('end');
    });

    it('lights it on the road with nowhere to go up again', () => {
        const s = taking('found');
        s.next();
        expect(s.next(upThere)).toEqual(light);
        expect(s.next({ onFloor: true, seats: [], perches: [] })).toEqual({
            type: 'relight',
        });
    });

    it('does not go up again with the one the page gave back lit, nor after one taken from him', () => {
        const given = taking('found');
        given.next();
        given.next(upThere);
        expect(given.next({ seats: [], hasCigarette: true })).toBe('end');
        expect(given.emit).toHaveBeenCalledOnce();

        const robbed = taking('found');
        robbed.next();
        robbed.next(upThere);
        expect(robbed.next({ seats: [], ...gone })).toBe('end');
        expect(robbed.emit).not.toHaveBeenCalled();
    });

    it('lights nothing when the page gave it back lit on his way, and is there all the same', () => {
        const s = taking('found');
        s.next();
        expect(s.next({ ...upThere, hasCigarette: true })).toBe('end');
        expect(s.emit).toHaveBeenCalledOnce();
    });

    it('goes after it instead once it is taken from him, on his way or as he lights it', () => {
        const going = taking('found');
        going.next();
        expect(going.next({ ...upThere, ...gone })).toBe('end');
        expect(going.emit).not.toHaveBeenCalled();

        const settling = taking('found');
        settling.next();
        const pause = { type: 'wait', ms: 100 };
        expect(settling.next({ onFloor: false, grounded: false })).toEqual(
            pause,
        );
        expect(settling.next({ ...gone, grounded: true, onFloor: true })).toBe(
            'end',
        );

        const lighting = taking('found');
        lighting.next();
        expect(lighting.next(upThere)).toEqual(light);
        lighting.next();
        expect(lighting.next(gone, 'failed')).toBe('end');
        expect(lighting.emit).not.toHaveBeenCalled();
    });

    it('goes up with the one super-monkey took back, once he has landed', () => {
        const back = { ...tired, hasCigarette: false, grounded: false };
        const s = answering(lightWhatCameBack, { ...back, saidHeLeaves: true });
        expect(s.next()).toEqual({ type: 'wait', ms: 100 });
        expect(s.next({ grounded: true })).toEqual(GO);
        expect(s.next(upThere)).toEqual(light);
        s.next();
        expect(s.next()).toBe('end');
        expect(s.emit).toHaveBeenCalledOnce();

        // He said nothing of it as he took it.
        const calm = answering(lightWhatCameBack, { ...back, grounded: true });
        expect(calm.next()).toEqual(light);
    });
});
