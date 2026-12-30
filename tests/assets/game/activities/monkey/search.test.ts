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
// To one that lies: he stops at what he meets.
const walk = (x: number): unknown => ({ type: 'go', to: { x }, wary: true });
const chase = (x: number): unknown => ({
    type: 'go',
    to: { x },
    pace: 'chase',
    wary: true,
});

// A cigarette lying where he walks to for as long as he is asked to: he looks again when he is there.
const far = { cigarette: { x: 1000, y: 5 } };

// He walks to one that lies, and gives up 12 s from now, not before.
const expectToGiveUpWalkingIn12s = ({
    advance,
    next,
}: ReturnType<typeof searching>): void => {
    advance(11_900);
    expect(next()).toMatchObject({ type: 'go' });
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
        expect(searching().asked()).toEqual(walk(600));
    });

    it('reads the cigarette again each time: it rolls', () => {
        const { next } = searching();

        expect(next({ monkeyX: 600, cigarette: { x: 700, y: 690 } })).toEqual(
            walk(700),
        );
    });

    it('squeezes past what holds him up when it is no piece he could throw, and not before', () => {
        const { asked, next } = searching();
        expect(asked()).toEqual(walk(600));

        const past = {
            type: 'go',
            to: { x: 600 },
            through: true,
            wary: true,
        };
        expect(next({}, 'failed')).toEqual(past);
        // Past them, he may meet others: he does not start over.
        expect(next()).toEqual(past);
        expect(next({ cigaretteHeld: true })).toEqual({
            type: 'go',
            to: { x: 340 },
            pace: 'chase',
            through: true,
            wary: true,
        });
    });

    it('reaches it within 10 px on either side', () => {
        expect(searching({ monkeyX: 590 }).asked()).toEqual(pickup);
        expect(searching({ monkeyX: 610 }).asked()).toEqual(pickup);
        expect(searching({ monkeyX: 589.9 }).asked()).toEqual(walk(600));
    });

    it('reaches one against a wall by standing against it', () => {
        const { asked, next } = searching({ cigarette: { x: 5, y: 690 } });
        expect(asked()).toEqual(walk(20));
        expect(next({ monkeyX: 20 })).toEqual(pickup);

        const right = searching({ cigarette: { x: 997, y: 690 } });
        expect(right.asked()).toEqual(walk(980));
    });

    it('gets down to it from text above it: he must be on the floor', () => {
        const { asked, next } = searching({
            monkeyX: 600,
            onFloor: false,
        });
        expect(asked()).toEqual(walk(600));

        expect(next({ onFloor: true })).toEqual(pickup);
    });
});

describe('a cigarette over his head, at 630', () => {
    it('is followed a step at a time, at a run, until it lies still', () => {
        const { asked, next } = searching({
            cigarette: { x: 900, y: 300 },
            cigaretteStill: false,
        });
        expect(asked()).toEqual(chase(340));

        expect(
            next({ cigaretteStill: true, cigarette: { x: 900, y: 600 } }),
        ).toEqual(walk(900));
    });

    it('is walked under when it is too far to jump', () => {
        const { asked } = searching({ cigarette: { x: 500, y: 600 } });

        expect(asked()).toEqual(walk(500));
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
                reach: 30,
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
        expect(from(599)).toEqual(walk(689));
    });

    it('is taken without a jump up to 30 px over his head', () => {
        const at = (x: number, y: number): unknown =>
            searching({ monkeyX: 600, cigarette: { x, y } }).asked();

        expect(at(600, 600)).toEqual(pickup);
        expect(at(600, 599.9)).toMatchObject({ type: 'jump' });
    });

    it('is not jumped for from a piece above the floor: he gets down under it', () => {
        const from = (monkeyX: number): unknown =>
            searching({
                monkeyX,
                onFloor: false,
                cigarette: { x: 640, y: 530 },
            }).asked();

        expect(from(600)).toEqual(walk(640));
        expect(from(630)).toEqual(walk(640));
    });

    it.each([
        [
            'is floated up to without a walk, which would stop him',
            true,
            undefined,
        ],
        ['is got down to once there is gravity', false, walk(600)],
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

        expect(next({ monkeyX: 700 })).toEqual(walk(640));
    });
});

describe('a cigarette on a piece of the page', () => {
    const pose = { type: 'pose', pose: 'gaze', ms: 900 };
    const get = { type: 'go', to: 'cigarette', pace: 'run' };
    // Lying on the text, 330 px over his head.
    const upThere = (over: LiveContext = {}): ReturnType<typeof searching> =>
        searching({
            monkeyX: 600,
            cigarette: { x: 600, y: 300 },
            cigaretteOutOfReach: true,
            cigaretteUp: true,
            cigaretteStill: true,
            reducedMotion: false,
            deviceTier: 'full',
            ...over,
        });

    it('is taken from the piece beside him at arm’s length, before that piece', () => {
        const at = (x: number, y: number): unknown =>
            searching({
                monkeyX: 600,
                cigarette: { x, y },
                loosePieces: pieces(630),
                inHisWay: [0],
            }).asked();

        expect(at(660, 660)).toEqual(pickup);
        expect(at(540, 600)).toEqual(pickup);
        expect(at(660.1, 660)).toEqual({ type: 'mood', mood: 'cross' });
        expect(at(660, 599.9)).not.toEqual(pickup);
        // On the floor beyond it, the piece comes first.
        expect(at(660, 690)).toEqual({ type: 'mood', mood: 'cross' });
    });

    it('is not taken so from off the floor', () => {
        const { asked } = searching({
            monkeyX: 600,
            cigarette: { x: 650, y: 660 },
            onFloor: false,
        });

        expect(asked()).toEqual(walk(650));
    });

    it('with no way there, he walks right under it, looks up and grumbles, over and over, without a jump', () => {
        const s = upThere();
        expect(s.log.at(-1)).toBe('upThere');
        expect(s.asked()).toBeUndefined();

        s.context.monkeyX = 589;
        s.advance(100);
        expect(s.asked()).toEqual(walk(600));
        expect(s.next({ monkeyX: 592 })).toBeUndefined();
        s.advance(3300);
        expect(s.asked()).toBeUndefined();
        s.advance(200);
        expect(s.asked()).toEqual(pose);
        expect(s.log).not.toContain('jump');
    });

    it('he goes and gets it, and takes it once he is there', () => {
        const s = upThere({ cigaretteOutOfReach: false });
        expect(s.asked()).toEqual(get);

        expect(s.next({ monkeyTop: 280, onFloor: false })).toEqual(pickup);
    });

    it('he waits for it to lie still, and looks up at it before he goes', () => {
        const s = upThere({ cigaretteOutOfReach: false });
        expect(s.next({ cigaretteStill: false }, 'failed')).toBeUndefined();
        s.advance(300);
        expect(s.asked()).toBeUndefined();

        s.context.cigaretteStill = true;
        s.advance(100);
        expect(s.asked()).toEqual({ ...pose, ms: 350 });
        expect(s.next()).toEqual(get);
    });

    it('he thinks again when he doesn’t get there, a moment later', () => {
        const s = upThere({ cigaretteOutOfReach: false });

        expect(s.next({}, 'failed')).toBeUndefined();
        s.advance(99);
        expect(s.asked()).toBeUndefined();
        s.advance(1);
        expect(s.asked()).toEqual(get);
    });

    it('is never given up on where he can turn super-monkey', () => {
        const s = upThere();
        for (let i = 0; i < 60; i++) {
            s.advance(1000);
            expect(s.motor.requests).not.toContainEqual(discard);
            if (s.asked()) {
                s.next();
            }
        }
    });

    describe('where he cannot', () => {
        // How long before he gives up on it, in tenths of a second.
        const patience = (s: ReturnType<typeof searching>): number => {
            let looks = 0;
            while (!s.motor.requests.some(({ type }) => type === 'discard')) {
                s.advance(100);
                looks++;
                if (s.asked()) {
                    s.next();
                }
            }
            return looks;
        };
        const reducedMotion = true;

        it('is given up on after 4.5 s with no way there, or 12', () => {
            expect(patience(upThere({ reducedMotion }))).toBe(45);
            const falls = upThere({ reducedMotion });
            falls.context.cigaretteStill = false;
            expect(patience(falls)).toBe(120);
        });

        it('is given up on 4.5 s after his way there is gone, not at once', () => {
            const s = upThere({ reducedMotion, cigaretteOutOfReach: false });
            s.next({}, 'failed');
            for (let tenth = 0; tenth < 60; tenth++) {
                s.advance(100);
                if (s.asked()) {
                    s.next({}, 'failed');
                }
            }
            s.context.cigaretteOutOfReach = true;
            expect(patience(s)).toBeGreaterThan(43);
        });

        it('is given up on 12 s after it got there, with a way there', () => {
            const s = upThere({
                reducedMotion,
                cigaretteUp: false,
                cigaretteOutOfReach: false,
            });
            s.advance(11_000);
            Object.assign(s.context, { cigaretteUp: true, monkeyX: 600 });
            expect(patience(s)).toBeGreaterThan(100);
        });

        it('is given up on 4.5 s after it got there', () => {
            const s = upThere({ reducedMotion, cigaretteUp: false });
            s.advance(5000);
            Object.assign(s.context, { cigaretteUp: true, monkeyX: 600 });
            expect(patience(s)).toBeGreaterThan(38);
        });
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

    it('is chased by longer steps, and snatched from further, when he is bigger', () => {
        const at = (x: number, y = 690): unknown =>
            held({ monkeyScale: 1.5, cigarette: { x, y } }).asked();

        expect(at(600)).toEqual(chase(360));
        expect(at(100)).toEqual(chase(240));
        expect(at(345)).toEqual(chase(345));
        expect(at(300, 586)).toEqual(pickup);
        expect(at(300, 584)).toMatchObject({ type: 'jump' });
    });

    it('is chased too as it falls over his head, once let go of, but only from the road', () => {
        const falls = { cigarette: { x: 600, y: 300 }, cigaretteStill: false };
        expect(searching(falls).asked()).toEqual(chase(340));
        expect(
            searching({ ...falls, cigarette: { x: 600, y: 690 } }).asked(),
        ).toEqual(walk(600));
        expect(searching({ ...falls, cigaretteStill: true }).asked()).toEqual(
            walk(600),
        );
    });

    it('is thought about a moment later when he can’t squeeze past what holds him up', () => {
        const { asked, advance, next } = searching();
        next({}, 'failed');
        expect(next({}, 'failed')).toBeUndefined();
        advance(100);
        expect(asked()).toMatchObject({ type: 'go', through: true });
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

        expect(next({ cigaretteHeld: false })).toEqual(walk(600));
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

    // The 12 s are over as he walks to it, and it has rolled away meanwhile: what he does where he gets to.
    const late = (
        at: LiveContext,
        s = searching(),
    ): ReturnType<typeof searching> => {
        s.advance(12_100);
        s.next({ cigarette: { x: 620, y: 690 }, ...at });
        return s;
    };

    it('goes on once the walk he was on has brought him nearer', () => {
        const s = late({ monkeyX: 580 });

        expect(s.asked()).toEqual(walk(620));
        expect(s.next({ monkeyX: 615 })).toEqual(pickup);
    });

    it.each<[string, LiveContext]>([
        ['no nearer', { monkeyX: 580 }],
        ['by less than a pixel', { monkeyX: 580.9 }],
        ['farther', { monkeyX: 400 }],
        ['farther, over it', { monkeyX: 580, monkeyTop: 600 }],
    ])('does so then once a move has brought him %s', (_, at) => {
        expect(late({ monkeyX: 580 }).next(at)).toEqual(discard);
    });

    it('goes on for a pixel nearer', () => {
        // 75 px from the top of his head, then 74.
        const s = late({ monkeyX: 575 });

        expect(s.next({ monkeyX: 596, monkeyTop: 620 })).toEqual(walk(620));
    });

    it('does so when it is only as near as he has been before', () => {
        const s = searching();
        s.next({ monkeyX: 580 });
        s.next({ monkeyX: 400 });

        expect(late({ monkeyX: 560 }, s).asked()).toEqual(discard);
    });

    it('forgets how near he was before it changed hands', () => {
        const s = searching();
        s.next({ monkeyX: 580 });
        s.next({ cigaretteHeld: true });
        s.next({ cigaretteHeld: false, monkeyX: 300 });

        expect(late({ monkeyX: 500 }, s).asked()).toEqual(walk(620));
    });

    it('does so however near he gets to one in the visitor’s hand', () => {
        const s = searching({ cigaretteHeld: true });

        expect(late({ monkeyX: 500 }, s).asked()).toEqual(discard);
    });

    it('does so however near he gets to one he has no way to', () => {
        const s = searching({
            cigaretteOutOfReach: true,
            reducedMotion: true,
        });

        expect(late({ monkeyX: 500 }, s).asked()).toEqual(discard);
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

    it('is searched for 12 s once it lies again within it', () => {
        const s = withheld();
        s.advance(20_000);
        Object.assign(s.context, far, {
            cigaretteHeld: false,
            cigaretteOutOfReach: false,
        });
        s.advance(100);

        expectToGiveUpWalkingIn12s(s);
    });
});

describe('a fallen piece in his way', () => {
    const met = { loosePieces: pieces(320), inHisWay: [0] };
    const cleared = { loosePieces: [], inHisWay: [] };
    const cross = { type: 'mood', mood: 'cross' };
    // Plays a throw from the piece he meets to his next walk, `ms` long.
    const throwIt = (
        { next, advance }: ReturnType<typeof searching>,
        ms = 0,
        after: Parameters<typeof searching>[0] = cleared,
    ): unknown => {
        for (const type of ['carry', 'face', 'send', 'pose', 'mood']) {
            expect(next()).toMatchObject({ type });
        }
        advance(ms);
        return next(after);
    };

    it('is thrown home as soon as he meets it, then he walks on', () => {
        const s = searching();

        expect(s.next(met)).toEqual(cross);
        expect(throwIt(s)).toEqual(walk(600));
    });

    it('is squeezed past once it has come back twice, until the end', () => {
        const s = searching();
        s.next(met);
        expect(throwIt(s, 0, met)).toEqual(cross);

        const past = {
            type: 'go',
            to: { x: 600 },
            through: true,
            wary: true,
        };
        expect(throwIt(s, 0, met)).toEqual(past);
        expect(
            s.next({ loosePieces: pieces(330, 340), inHisWay: [1] }),
        ).toEqual(past);
    });

    it('is left alone while the visitor holds the cigarette, and thrown once it lies again', () => {
        const { next } = held(met);
        const past = {
            type: 'go',
            to: { x: 340 },
            pace: 'chase',
            through: true,
            wary: true,
        };
        expect(next({}, 'failed')).toEqual(past);

        expect(next({ cigaretteHeld: false })).toEqual(cross);
    });

    it('stops the 12 s for as long as he sees to it, and no longer', () => {
        const s = searching(far);
        s.advance(5000);
        s.next(met);
        expect(throwIt(s, 20_000)).toEqual(walk(980));

        s.advance(6900);
        expect(s.next()).toEqual(walk(980));
        s.advance(100);
        expect(s.next()).toEqual(discard);
    });

    it('does not count twice a flee while he sees to it', () => {
        const s = searching(far);
        s.next(met);
        throwIt(s, 8000, { ...cleared, away: { 'monkey/search': 5000 } });

        expectToGiveUpWalkingIn12s(s);
    });
});

describe('what cuts it short', () => {
    it('is suspended by a flee, then asks again for the walk it was in', () => {
        const { events, motor, log, asked, next } = searching({}, { flee });
        expect(asked()).toEqual(walk(600));

        events.emit('bomb.placed', { id: 1, at: { x: 100, y: 690 } });
        expect(log).toContain('-monkey/search:interrupted');
        expect(motor.cancelled).toEqual([walk(600)]);

        expect(next({ monkeyX: 960 })).toEqual(walk(600));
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
        expect(asked()).toEqual({ type: 'go', to: { x: 190 }, wary: true });
    });
});

describe('up on a piece', () => {
    // It lies on the piece he stands on, 70 px under the top of his head.
    const up = {
        onFloor: false,
        grounded: true,
        upOnPage: (): boolean => true,
        cigarette: { x: 360, y: 700 },
    };
    // From a piece, he does not go the wrong way first: he is done looking about.
    const lookedUpThere = (over: LiveContext): ReturnType<typeof looked> =>
        looked({ ...up, ...over });

    it('takes it from there at arm’s length, and goes no wrong way first', () => {
        expect(lookedUpThere({}).asked()).toEqual(pickup);
        expect(
            lookedUpThere({ cigarette: { x: 240, y: 700 } }).asked(),
        ).toEqual(pickup);
        expect(
            lookedUpThere({ cigarette: { x: 360.1, y: 700 } }).asked(),
        ).toEqual(walk(360.1));
    });

    it('takes it from the edge he hangs from', () => {
        const hanging = { grounded: false, hanging: true };
        expect(
            lookedUpThere({
                ...hanging,
                cigarette: { x: 350, y: 618 },
            }).asked(),
        ).toEqual(pickup);
        expect(
            lookedUpThere({
                ...hanging,
                cigarette: { x: 350, y: 601 },
            }).asked(),
        ).toEqual(pickup);
    });

    it('waits to have dropped from it when it lies elsewhere', () => {
        const { asked, next, advance, context } = searching({
            cigarette: { x: 600, y: 599 },
        });
        expect(asked()).toEqual(walk(600));

        expect(
            next({ onFloor: false, hanging: true, grounded: false }),
        ).toBeUndefined();
        advance(100);
        expect(asked()).toBeUndefined();
        Object.assign(context, { onFloor: true, hanging: false });
        advance(100);
        expect(asked()).toEqual(walk(600));
    });

    it('goes the wrong way first for one that lies under it, and gets down to it', () => {
        const { asked, next } = lookedUpThere({
            cigarette: { x: 310, y: 726 },
        });
        expect(asked()).toEqual({ type: 'go', to: { x: 190 }, wary: true });
        expect(next()).toEqual(walk(310));
    });

    it('goes no wrong way first in the air over it, where the hand has just let go of him, but where he floats', () => {
        const falling = { grounded: false, cigarette: { x: 400, y: 700 } };
        expect(lookedUpThere(falling).asked()).toEqual(walk(400));
        expect(
            lookedUpThere({ ...falling, zeroGravity: true }).asked(),
        ).toEqual({ type: 'go', to: { x: 190 }, wary: true });
    });

    // Up there, not to be led down to the road.
    const along = (x: number): unknown => ({
        type: 'go',
        to: { x },
        pace: 'chase',
        wary: true,
        stays: true,
    });

    it('goes after the hand that takes it, no further than the end of that piece', () => {
        const { asked } = held({ ...up, cigarette: { x: 360, y: 700 } });
        expect(asked()).toEqual(along(340));
    });

    it('goes after it as from the road when it is a fallen one he stands on', () => {
        const { asked } = held({
            ...up,
            upOnPage: () => false,
            cigarette: { x: 360, y: 700 },
        });
        expect(asked()).toEqual(chase(340));
    });

    it('doesn’t take from a roof what is held at the front of the page: he comes out first', () => {
        const near = {
            ...up,
            grounded: false,
            upOnPage: (): boolean => false,
            cigarette: { x: 300, y: 620 },
        };
        expect(held(near).asked()).toEqual(pickup);

        const s = fallen({
            ...near,
            cigaretteHeld: true,
            inBackground: true,
            seats: [-1],
        });
        // He notices, then lets the hand a second.
        s.advance(1600);
        expect(s.motor.requests).not.toContainEqual(pickup);
        s.advance(300);
        expect(s.asked()).toEqual({ type: 'go', to: { x: 300 } });
        expect(s.next({ inBackground: false, seats: [] })).toEqual(pickup);
    });

    it('gets down after a hand under his feet', () => {
        const { asked } = held({ ...up, cigarette: { x: 360, y: 726 } });
        expect(asked()).toEqual(chase(340));
    });

    it('gives the hand that takes it once more as long a wait at the end of that piece', () => {
        const end = { ...up, cigarette: { x: 600, y: 500 } };
        const s = held(end);
        s.next();
        s.advance(100);
        s.next({ cigaretteHeld: false, cigaretteStill: false });
        // He sees it fall, for a second.
        s.advance(1000);
        expect(s.asked()).toBeUndefined();
        s.context.cigaretteHeld = true;
        s.advance(100);
        expect(s.asked()).toMatchObject({ stays: true });
        // Not at once down to the road: the second starts over.
        expect(s.next()).toBeUndefined();
    });

    it('waits until it lies still, wherever it falls, before he goes', () => {
        const at = (over: LiveContext): ReturnType<typeof looked> =>
            looked({ ...up, cigaretteStill: false, ...over });
        const over = { cigarette: { x: 600, y: 300 } };
        const under = { cigarette: { x: 600, y: 900 } };
        for (const where of [over, { ...over, grounded: false }]) {
            expect(at(where).asked()).toBeUndefined();
        }
        const s = at(under);
        // The wrong way first, for one under him.
        expect(s.next()).toBeUndefined();
        s.advance(100);
        expect(s.asked()).toBeUndefined();
        s.context.cigaretteStill = true;
        s.advance(100);
        expect(s.asked()).toEqual(walk(600));
    });

    it('has 12 s once he is out of the picture, however long the way down from a roof was', () => {
        const s = searching({
            inBackground: true,
            onFloor: false,
            monkeyTop: 300,
        });
        expect(s.asked()).toEqual(walk(600));
        s.advance(11_500);
        expect(s.next({ inBackground: false, onFloor: true })).toEqual(
            walk(600),
        );
        s.advance(11_999);
        expect(s.next({}, 'failed')).toMatchObject({ type: 'go' });
        s.advance(1);
        expect(s.next()).toEqual({ type: 'discard' });
    });

    it('swims after one that floats', () => {
        const { next } = looked({
            ...up,
            grounded: false,
            zeroGravity: true,
            cigaretteStill: false,
            cigarette: { x: 600, y: 300 },
        });
        expect(next()).toEqual(walk(600));
    });

    it('doesn’t get down from a roof to stand up first', () => {
        const roof = { inBackground: true, seats: [-1], onFloor: false };
        expect(fallen(roof).asked()).toBeUndefined();
        for (const over of [{ seats: [] }, { inBackground: false }]) {
            expect(fallen({ ...roof, ...over }).asked()).toEqual({
                type: 'stand',
            });
        }
    });
});

describe('the cigarette the visitor took right from him', () => {
    const inHand = {
        cigarette: { x: 310, y: 650 },
        cigaretteHeld: true,
        monkeyTop: 630,
    };
    const taken = { cause: 'taken', at: { x: 316, y: 660 } } as const;

    it('is left to the visitor for a moment, though it is within his reach', () => {
        const { events, advance, asked, next } = onStage(inHand);

        events.emit('cig.lost', taken);
        expect(asked()).toEqual({ type: 'stand' });
        expect(next()).toBeUndefined();
        advance(899);
        expect(asked()).toBeUndefined();

        advance(1);
        expect(asked()).toEqual({ type: 'pickup' });
    });

    it('is chased at once then, with no look about', () => {
        const { events, advance, log, asked, next } = onStage(inHand);
        events.emit('cig.lost', taken);
        next({ cigarette: { x: 600, y: 400 } });
        advance(900);

        expect(asked()).toMatchObject({ type: 'go', to: { x: 340 } });
        expect(log).not.toContain('search');
    });

    it('is not looked for the wrong way once it is let go: he saw where it went', () => {
        const { events, advance, asked, next } = onStage(inHand);
        events.emit('cig.lost', taken);
        next({ cigarette: { x: 600, y: 690 }, cigaretteHeld: false });
        advance(900);

        expect(asked()).toMatchObject({ type: 'go', to: { x: 600 } });
    });

    it('is no find once he has it back: he says he got it back', () => {
        const { events, advance, log, asked, next } = onStage(inHand);
        events.emit('cig.lost', taken);
        next({ cigarette: { x: 305, y: 690 }, cigaretteHeld: false });
        advance(900);
        expect(asked()).toEqual({ type: 'pickup' });
        next({ cigarette: undefined });
        expect(log.at(-1)).toBe('snatched');
        expect(log).not.toContain('found');
    });

    it('cuts the lighting of the one he had just found, and stuns him again', () => {
        const { events, context, advance, log, asked, next } = searching({
            monkeyX: 600,
        });
        expect(next({ cigarette: undefined })).toMatchObject({ pose: 'light' });

        Object.assign(context, { ...inHand, monkeyX: 600 });
        events.emit('cig.lost', taken);

        expect(log.slice(-2)).toEqual([
            '-monkey/search:interrupted',
            '+monkey/search',
        ]);
        expect(asked()).toEqual({ type: 'stand' });
        next();
        advance(899);
        expect(asked()).toBeUndefined();
    });
});

describe('losing it again before he is done with it', () => {
    it('has him look for that one as long as for the first', () => {
        const s = searching({ monkeyX: 600 });
        const { advance, next } = s;
        // It takes him long to light it: he was at work meanwhile.
        expect(next({ cigarette: undefined })).toMatchObject({ pose: 'light' });
        advance(20_000);
        next({ ...far, monkeyX: 300 }, 'failed');
        next({}, 'failed');
        advance(100);
        expectToGiveUpWalkingIn12s(s);
    });
});
