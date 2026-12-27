import { describe, expect, it } from 'vitest';
import finale from '../../../../../assets/game/activities/monkey/finale';
import flee from '../../../../../assets/game/activities/monkey/flee';
import rebuild from '../../../../../assets/game/activities/monkey/rebuild';
import search from '../../../../../assets/game/activities/monkey/search';
import { knowing } from './acting';
import { fallen, held, looked, onStage, searching } from './search/searching';
import { pieces, type LiveContext } from './stage';

// How he gets on his feet, notices and looks about is in search/notice.test.ts, and what he does
// once he has it in search/lighting.test.ts.

const discard = { type: 'discard' };
const pickup = { type: 'pickup' };
const chase = (x: number): unknown => ({ type: 'walk', x, pace: 'chase' });

// A cigarette lying where he walks to for as long as he is asked to: he looks again when he is there.
const far = { cigarette: { x: 1000, y: 5 } };

// He walks to one that lies, and gives up 12 s from now, not before.
const expectToGiveUpWalkingIn12s = ({
    advance,
    next,
}: ReturnType<typeof searching>): void => {
    advance(11_900);
    expect(next()).toMatchObject({ type: 'walk' });
    advance(100);
    expect(next()).toEqual(discard);
};

// He waits under it, and gives up 12 s from now, not before.
const expectToGiveUpIn12s = ({
    advance,
    asked,
}: ReturnType<typeof searching>): void => {
    advance(11_900);
    expect(asked()).toBeUndefined();
    advance(100);
    expect(asked()).toEqual(discard);
};

describe('when it starts', () => {
    it('starts on the cigarette falling, with it on the floor', () => {
        const { motor, log } = fallen();

        expect(log).toEqual(['+monkey/search']);
        expect(motor.requests).toEqual([{ type: 'stand' }]);
        expect(motor.layers).toEqual(['body']);
    });

    it('does not start with nothing on the floor', () => {
        expect(fallen({ cigarette: undefined }).asked()).toBeUndefined();
    });

    it('starts on nothing else', () => {
        const { events, context, asked } = onStage();
        events.emit('monkey.landed', { speed: 3 });

        expect(asked()).toBeUndefined();
        expect(
            search.canStart(
                knowing({
                    ...context,
                    trigger: { name: 'monkey.landed', payload: { speed: 3 } },
                }),
            ),
        ).toBe(false);
        expect(search.canStart(knowing())).toBe(false);
    });

    it('is weaker than the flee and the way back', () => {
        expect(search.priority).toBeLessThan(flee.priority);
        expect(search.priority).toBeLessThan(90);
        expect(search.resumes).toBe(true);
    });
});

describe('walking to the cigarette', () => {
    it('walks to its x', () => {
        expect(searching().asked()).toEqual({ type: 'walk', x: 600 });
    });

    it('reads the cigarette again each time: it rolls', () => {
        const { next } = searching();

        expect(next({ monkeyX: 600, cigarette: { x: 700, y: 690 } })).toEqual({
            type: 'walk',
            x: 700,
        });
    });

    it('squeezes past the fallen pieces once they have held him up, and not before', () => {
        const { asked, next } = searching();
        expect(asked()).toEqual({ type: 'walk', x: 600 });

        const past = { type: 'walk', x: 600, through: true };
        expect(next({}, 'failed')).toEqual(past);
        // Past them, he may meet others: he does not start over.
        expect(next()).toEqual(past);
        expect(next({ cigaretteHeld: true })).toEqual({
            type: 'walk',
            x: 340,
            pace: 'chase',
            through: true,
        });
    });

    it('reaches it within 10 px on either side', () => {
        expect(searching({ monkeyX: 590 }).asked()).toEqual(pickup);
        expect(searching({ monkeyX: 610 }).asked()).toEqual(pickup);
        expect(searching({ monkeyX: 589.9 }).asked()).toEqual({
            type: 'walk',
            x: 600,
        });
    });

    it('reaches one against a wall by standing against it', () => {
        const { asked, next } = searching({ cigarette: { x: 5, y: 690 } });
        expect(asked()).toEqual({ type: 'walk', x: 20 });
        expect(next({ monkeyX: 20 })).toEqual(pickup);

        const right = searching({ cigarette: { x: 997, y: 690 } });
        expect(right.asked()).toEqual({ type: 'walk', x: 980 });
    });

    it('gets down to it from text above it: he must be on the floor', () => {
        const { asked, next } = searching({
            monkeyX: 600,
            onFloor: false,
        });
        expect(asked()).toEqual({ type: 'walk', x: 600 });

        expect(next({ onFloor: true })).toEqual(pickup);
    });
});

describe('a cigarette over his head, at 630', () => {
    it('is walked under when it is too far to jump', () => {
        const { asked } = searching({ cigarette: { x: 500, y: 600 } });

        expect(asked()).toEqual({ type: 'walk', x: 500 });
    });

    it.each([
        { side: 'right', x: 640, vx: 4 },
        { side: 'left', x: 560, vx: -4 },
    ])(
        'is jumped for to the $side, with the jump the prototype made',
        ({ x, vx }) => {
            const { asked } = searching({
                monkeyX: 600,
                cigarette: { x, y: 530 },
            });

            // 100 px over his head.
            expect(asked()).toEqual({
                type: 'jump',
                vx,
                vy: -Math.sqrt(0.72 * 130),
            });
        },
    );

    it('says hup as he jumps, once his last line is 1.7 s behind him', () => {
        const { log, advance, next } = searching({
            cigarette: { x: 640, y: 530 },
        });
        advance(3000);

        expect(next({ monkeyX: 600 })).toMatchObject({ type: 'jump' });

        expect(log.at(-1)).toBe('jump');
    });

    it('is jumped for from 89 px but not from 90', () => {
        const from = (x: number): unknown =>
            searching({ monkeyX: x, cigarette: { x: 689, y: 530 } }).asked();

        expect(from(600)).toMatchObject({ type: 'jump' });
        expect(from(599)).toEqual({ type: 'walk', x: 689 });
    });

    it('is reached, not jumped for, at 6 px over his head, and jumped for at more', () => {
        const at = (y: number): unknown =>
            searching({ monkeyX: 600, cigarette: { x: 600, y } }).asked();

        expect(at(624)).toEqual(pickup);
        expect(at(623.9)).toMatchObject({ type: 'jump' });
    });

    it('is not jumped for from a piece above the floor: he gets down under it', () => {
        const from = (monkeyX: number): unknown =>
            searching({
                monkeyX,
                onFloor: false,
                cigarette: { x: 640, y: 530 },
            }).asked();

        expect(from(600)).toEqual({ type: 'walk', x: 640 });
        expect(from(630)).toEqual({ type: 'walk', x: 640 });
    });

    it.each([
        [
            'is floated up to without a walk, which would stop him',
            true,
            undefined,
        ],
        [
            'is got down to once there is gravity',
            false,
            { type: 'walk', x: 600 },
        ],
    ])('%s', (_what, zeroGravity, expected) => {
        const { asked } = searching({
            monkeyX: 600,
            onFloor: false,
            zeroGravity,
            cigarette: { x: 600, y: 300 },
        });

        expect(asked()).toEqual(expected);
    });

    it('is waited under, 100 ms at a time, until 700 ms after the last jump', () => {
        const { advance, asked, next } = searching({
            monkeyX: 600,
            cigarette: { x: 600, y: 530 },
        });
        expect(asked()).toMatchObject({ type: 'jump' });

        // He has landed, right under it.
        expect(next()).toBeUndefined();
        for (let look = 1; look < 7; look++) {
            advance(100);
            expect(asked()).toBeUndefined();
        }
        advance(100);

        expect(asked()).toMatchObject({ type: 'jump' });
    });

    it('is walked back under in the meantime, when he lands beside it', () => {
        const { asked, next } = searching({
            monkeyX: 600,
            cigarette: { x: 640, y: 530 },
        });
        expect(asked()).toMatchObject({ type: 'jump' });

        expect(next({ monkeyX: 700 })).toEqual({ type: 'walk', x: 640 });
    });
});

describe('the visitor holding the cigarette', () => {
    it('is chased, 40 px at a time so that he reads again where it is', () => {
        const at = (x: number): unknown =>
            held({ cigarette: { x, y: 690 } }).asked();

        expect(at(600)).toEqual(chase(340));
        expect(at(100)).toEqual(chase(260));
        expect(at(325)).toEqual(chase(325));
    });

    it('is waited for when it is 10 px away, and walked after from 10.1', () => {
        const near = held({ monkeyX: 590 });
        near.advance(500);
        // Not picked up either: it is not on the floor.
        expect(near.motor.requests).toEqual([{ type: 'stand' }]);

        expect(held({ monkeyX: 589.9 }).asked()).toEqual(chase(600));
    });

    it('is walked to at the usual pace once it lies again', () => {
        const { next } = held();

        expect(next({ cigaretteHeld: false })).toEqual({
            type: 'walk',
            x: 600,
        });
    });

    it('is jumped for with a reach of 30, so that he snatches it in the air', () => {
        const { asked } = held({ monkeyX: 600, cigarette: { x: 640, y: 510 } });

        expect(asked()).toEqual({
            type: 'jump',
            vx: 4,
            vy: -Math.sqrt(0.72 * 150),
            reach: 30,
        });
    });

    it('is snatched within 30 px of the top of his head, at (300, 630)', () => {
        const at = (x: number, y: number): unknown =>
            held({ cigarette: { x, y } }).asked();

        // 10 across and 20 up is 22 px away.
        expect(at(310, 610)).toEqual(pickup);
        expect(at(329.9, 630)).toEqual(pickup);
        expect(at(330, 630)).toEqual(chase(330));
        expect(at(300, 601)).toEqual(pickup);
        expect(at(300, 599)).toMatchObject({ type: 'jump' });
        expect(at(300, 659)).toEqual(pickup);
        // Nearer his centre than that, but not his head.
        expect(at(300, 665)).toBeUndefined();
    });
});

describe('giving up after 12 s', () => {
    it('does so when he has searched that long, whatever he was doing', () => {
        const { advance, next } = searching({ cigarette: { x: 1000, y: 5 } });

        advance(11_999);
        expect(next({ monkeyX: 980 })).toMatchObject({ type: 'jump' });
        advance(1);

        expect(next()).toEqual(discard);
    });

    it('counts only the time he searched, not the time the search was suspended', () => {
        const s = searching(far);
        s.context.away = { 'monkey/search': 5000 };
        s.advance(5000);

        expectToGiveUpWalkingIn12s(s);
    });

    it('leaves out what it was suspended before that', () => {
        expectToGiveUpWalkingIn12s(
            searching({ ...far, away: { 'monkey/search': 3000 } }),
        );
    });

    it('counts from when he first sees it held', () => {
        const s = fallen({
            monkeyX: 600,
            cigaretteHeld: true,
        });
        s.advance(3000);
        s.next();

        expectToGiveUpIn12s(s);
    });

    it('counts again from the grab when he was searching', () => {
        const s = searching();
        s.advance(9000);
        s.next({ monkeyX: 600, cigaretteHeld: true });

        expectToGiveUpIn12s(s);
    });

    it('counts again from the end of the walk it was taken in', () => {
        const s = looked({ monkeyX: 600 });
        s.advance(5000);
        s.next({ cigaretteHeld: true });

        expectToGiveUpIn12s(s);
    });

    it('counts again from when it lies again', () => {
        const s = held({ monkeyX: 600 });
        s.advance(5000);
        Object.assign(s.context, far, { cigaretteHeld: false });
        s.advance(100);

        expectToGiveUpWalkingIn12s(s);
    });
});

describe('the cigarette held out of his reach', () => {
    // He may turn super-monkey here: motion, and a full device.
    const withheld = (over: LiveContext = {}): ReturnType<typeof held> =>
        held({
            monkeyX: 600,
            cigaretteOutOfReach: true,
            reducedMotion: false,
            deviceTier: 'full',
            ...over,
        });

    it('is never given up on where he can turn super-monkey', () => {
        const { motor, advance } = withheld();

        advance(60_000);

        expect(motor.requests).toEqual([{ type: 'stand' }]);
    });

    it.each<LiveContext>([{ reducedMotion: true }, { deviceTier: 'lite' }])(
        'is given up on after 12 s, as before, where he cannot: %o',
        (over) => {
            const s = withheld(over);

            expectToGiveUpIn12s(s);
        },
    );

    it('is given up on 12 s after it came within his reach', () => {
        const s = withheld();
        s.advance(20_000);
        s.context.cigaretteOutOfReach = false;
        s.advance(100);

        expectToGiveUpIn12s(s);
    });

    it('does not start the 12 s again as it goes in and out of reach where he cannot', () => {
        const { context, advance, asked } = withheld({ reducedMotion: true });
        advance(6000);
        context.cigaretteOutOfReach = false;
        advance(6000);

        expect(asked()).toEqual(discard);
    });

    it('is searched for 12 s once it lies again, whatever is said of its reach', () => {
        const s = withheld();
        s.advance(20_000);
        Object.assign(s.context, far, { cigaretteHeld: false });
        s.advance(100);

        expectToGiveUpWalkingIn12s(s);
    });
});

describe('what cuts it short', () => {
    it('is suspended by a flee, then asks again for the walk it was in', () => {
        const { events, motor, log, asked, next } = searching({}, { flee });
        const walk = { type: 'walk', x: 600 };
        expect(asked()).toEqual(walk);

        events.emit('bomb.placed', { id: 1, at: { x: 100, y: 690 } });
        expect(log).toContain('-monkey/search:interrupted');
        expect(motor.cancelled).toEqual([walk]);

        expect(next({ monkeyX: 960 })).toEqual(walk);
        expect(log.at(-1)).toBe('+monkey/search');
    });

    it('goes on with the notice after a flee too', () => {
        const { events, log, advance, next } = fallen({}, { flee });
        next();

        events.emit('bomb.placed', { id: 1, at: { x: 100, y: 690 } });
        next();
        expect(log.at(-1)).toBe('+monkey/search');
        advance(700);

        expect(log).toContain('search');
    });

    it('is over when the page was measured again and gave him his cigarette', () => {
        for (const { log, next } of [looked(), searching()]) {
            expect(next({ cigarette: undefined })).toBeUndefined();
            expect(log.at(-1)).toBe('-monkey/search:done');
        }
    });

    it('is over when the world does not say where he is', () => {
        const { log } = looked({ monkeyX: undefined });

        expect(log.at(-1)).toBe('-monkey/search:done');
    });

    it('lets a pressed Rebuild go first, with its finale, then goes on', () => {
        const { events, brain, motor, log, asked, next } = looked(
            {
                loosePieces: pieces(100, 200, 300, 400, 500, 600),
                free: true,
                grounded: true,
            },
            { rebuild, finale },
        );

        events.emit('rebuild.requested', undefined);

        expect(brain.snapshot()).toMatchObject({
            body: 'monkey/rebuild',
            suspended: ['monkey/search'],
        });
        expect(motor.pending).toEqual([
            { type: 'carry', piece: 2, pace: 'run' },
        ]);
        next();
        // The page is whole again.
        next({ loosePieces: [] });
        expect(brain.snapshot().body).toBe('monkey/finale');
        next();
        next({ grounded: false });

        expect(log.slice(-2)).toEqual([
            '-monkey/finale:done',
            '+monkey/search',
        ]);
        // On his way where he was.
        expect(asked()).toEqual({ type: 'walk', x: 190 });
    });
});
