import { describe, expect, it } from 'vitest';
import finale from '../../../../../assets/game/activities/monkey/finale';
import flee from '../../../../../assets/game/activities/monkey/flee';
import rebuild from '../../../../../assets/game/activities/monkey/rebuild';
import search from '../../../../../assets/game/activities/monkey/search';
import { pieces, stage, type LiveContext, type Stage } from './stage';

// A 1000 px page, the monkey on the floor at 300 facing right, his head at 630, and a cigarette
// lying 300 px away on the floor.
const world = (over: LiveContext = {}): LiveContext => ({
    cigarette: { x: 600, y: 690 },
    monkeyX: 300,
    monkeyTop: 630,
    onFloor: true,
    pageWidth: 1000,
    facing: 'right',
    ...over,
});

const fall = ({ events }: Stage, cause: 'hit' | 'sneeze' = 'hit'): void => {
    events.emit('cig.lost', { cause, at: { x: 600, y: 690 } });
};

const searching = (
    context: LiveContext = world(),
    others: Record<string, unknown> = {},
): { s: Stage; context: LiveContext } => {
    const s = stage({ search, ...others }, { context });
    return { s, context };
};

// Gets him through the notice and the look, to the walk the wrong way.
const looked = (s: Stage, ms = 700): void => {
    s.motor.finish();
    s.advance(ms);
    for (let i = 0; i < 3; i++) {
        s.motor.finish();
        s.advance(380);
    }
    s.motor.finish();
    s.advance(360);
};

// Past the wrong-way walk, into the search proper.
const wentAway = (s: Stage, context: LiveContext): void => {
    context.monkeyX = 190;
    s.motor.finish();
};

describe('when it starts', () => {
    it('starts on the cigarette falling, with it on the floor', () => {
        const { s } = searching();

        fall(s);

        expect(s.log).toEqual(['+monkey/search']);
        expect(s.motor.requests).toEqual([{ type: 'stand' }]);
        expect(s.motor.layers).toEqual(['body']);
    });

    it('does not start with nothing on the floor, or for anything else', () => {
        const none = searching(world({ cigarette: undefined }));
        fall(none.s);
        expect(none.s.motor.requests).toEqual([]);

        const other = searching();
        other.s.events.emit('monkey.landed', { speed: 3 });
        expect(other.s.motor.requests).toEqual([]);
        expect(search.canStart({ actor: 'monkey', now: 0 })).toBe(false);
    });

    it('starts on nothing but the cigarette falling', () => {
        const context = world();

        expect(
            search.canStart({
                actor: 'monkey',
                now: 0,
                ...context,
                trigger: { name: 'monkey.landed', payload: { speed: 3 } },
            }),
        ).toBe(false);
        expect(
            search.canStart({
                actor: 'monkey',
                now: 0,
                ...context,
                trigger: {
                    name: 'cig.lost',
                    payload: { cause: 'hit', at: { x: 600, y: 690 } },
                },
            }),
        ).toBe(true);
    });

    it('is weaker than the flee and the way back', () => {
        expect(search.priority).toBeLessThan(flee.priority);
        expect(search.priority).toBeLessThan(90);
        expect(search.resumes).toBe(true);
    });
});

describe('a Rebuild pressed while he looks for it', () => {
    it('goes first, at once, with its finale; then he looks for it again', () => {
        const { s, context } = searching(
            world({
                loosePieces: pieces(100, 200, 300, 400, 500, 600),
                free: true,
                grounded: true,
            }),
            { rebuild, finale },
        );
        fall(s);
        looked(s);

        s.events.emit('rebuild.requested', undefined);

        expect(s.brain.snapshot()).toMatchObject({
            body: 'monkey/rebuild',
            suspended: ['monkey/search'],
        });
        expect(s.motor.pending).toEqual([
            { type: 'carry', piece: 2, pace: 'run' },
        ]);
        // The page is whole again.
        s.motor.finish();
        context.loosePieces = [];
        s.motor.finish();
        expect(s.brain.snapshot().body).toBe('monkey/finale');
        s.motor.finish();
        context.grounded = false;
        s.motor.finish();

        expect(s.log.slice(-2)).toEqual([
            '-monkey/finale:done',
            '+monkey/search',
        ]);
        // On his way where he was.
        expect(s.motor.pending).toEqual([{ type: 'walk', x: 190 }]);
    });
});

describe('noticing and looking', () => {
    it('stands still for 700 ms, then says where is it, forced', () => {
        const { s } = searching();
        fall(s);
        s.motor.finish();

        s.advance(699);
        expect(s.motor.requests).toHaveLength(1);
        expect(s.log).toEqual(['+monkey/search']);

        s.advance(1);
        expect(s.log).toEqual(['+monkey/search', 'search']);
    });

    it('takes 900 ms to notice after a sneeze', () => {
        const { s } = searching();
        fall(s, 'sneeze');
        s.motor.finish();

        s.advance(899);
        expect(s.log).toEqual(['+monkey/search']);
        s.advance(1);
        expect(s.log).toEqual(['+monkey/search', 'search']);
    });

    it('turns the other way every 380 ms for 1.5 s: four turns, the last one short', () => {
        const { s } = searching();
        fall(s);
        s.motor.finish();
        s.advance(700);

        const faces = (): unknown[] =>
            s.motor.requests.filter(({ type }) => type === 'face');
        expect(faces()).toEqual([{ type: 'face', direction: 'left' }]);
        s.motor.finish();
        s.advance(379);
        expect(faces()).toHaveLength(1);
        s.advance(1);
        expect(faces()).toHaveLength(2);
        s.motor.finish();
        s.advance(380);
        s.motor.finish();
        s.advance(380);
        expect(faces()).toEqual([
            { type: 'face', direction: 'left' },
            { type: 'face', direction: 'right' },
            { type: 'face', direction: 'left' },
            { type: 'face', direction: 'right' },
        ]);

        s.motor.finish();
        s.advance(359);
        expect(s.motor.requests.at(-1)).toEqual({
            type: 'face',
            direction: 'right',
        });
        s.advance(1);
        expect(s.motor.requests.at(-1)?.type).toBe('walk');
    });

    it('starts by turning away from the way he faces', () => {
        const { s } = searching(world({ facing: 'left' }));
        fall(s);
        s.motor.finish();
        s.advance(700);

        expect(s.motor.requests.at(-1)).toEqual({
            type: 'face',
            direction: 'right',
        });
    });

    it('turns left first when he does not know the way he faces', () => {
        const without = world();
        delete without.facing;
        const { s } = searching(without);
        fall(s);
        s.motor.finish();
        s.advance(700);

        expect(s.motor.requests.at(-1)).toEqual({
            type: 'face',
            direction: 'left',
        });
    });
});

describe('going the wrong way first', () => {
    it('walks 110 px away from a cigarette on his right', () => {
        const { s } = searching();
        fall(s);
        looked(s);

        expect(s.motor.requests.at(-1)).toEqual({ type: 'walk', x: 190 });
    });

    it('walks 110 px away from a cigarette on his left', () => {
        const { s } = searching(world({ cigarette: { x: 100, y: 690 } }));
        fall(s);
        looked(s);

        expect(s.motor.requests.at(-1)).toEqual({ type: 'walk', x: 410 });
    });

    it('stops 40 px inside the page', () => {
        const left = searching(world({ monkeyX: 60 }));
        fall(left.s);
        looked(left.s);
        expect(left.s.motor.requests.at(-1)).toEqual({ type: 'walk', x: 40 });

        const right = searching(
            world({ monkeyX: 960, cigarette: { x: 100, y: 690 } }),
        );
        fall(right.s);
        looked(right.s);
        expect(right.s.motor.requests.at(-1)).toEqual({ type: 'walk', x: 960 });
    });

    it('goes the wrong way from a cigarette right above him', () => {
        const { s } = searching(world({ cigarette: { x: 300, y: 690 } }));
        fall(s);
        looked(s);

        expect(s.motor.requests.at(-1)).toEqual({ type: 'walk', x: 410 });
    });

    it('says where is it again, not forced, once he has gone', () => {
        const { s, context } = searching();
        fall(s);
        looked(s);
        // The 1.7 s between two of his lines, which the first has long used up.
        s.advance(1700);

        wentAway(s, context);

        expect(s.log.filter((line) => line === 'search')).toHaveLength(2);
    });

    it('holds the second line back when he spoke a moment ago', () => {
        const { s, context } = searching();
        fall(s);
        looked(s);

        wentAway(s, context);

        expect(s.log.filter((line) => line === 'search')).toHaveLength(1);
    });

    it('is over if the cigarette is back in his mouth by then', () => {
        const { s, context } = searching();
        fall(s);
        looked(s);

        delete context.cigarette;

        s.motor.finish();
        expect(s.log.at(-1)).toBe('-monkey/search:done');
    });

    it('is over if the world does not say where the cigarette is', () => {
        const { s, context } = searching();
        fall(s);
        s.motor.finish();
        s.advance(700);
        delete context.monkeyX;
        for (let i = 0; i < 3; i++) {
            s.motor.finish();
            s.advance(380);
        }
        s.motor.finish();
        s.advance(360);

        expect(s.log.at(-1)).toBe('-monkey/search:done');
    });
});

describe('walking to the cigarette', () => {
    const arrive = (context: LiveContext): Stage => {
        const { s } = searching(context);
        fall(s);
        looked(s);
        s.motor.finish();
        return s;
    };

    it('walks to its x', () => {
        const s = arrive(world());

        expect(s.motor.requests.at(-1)).toEqual({ type: 'walk', x: 600 });
    });

    it('reads the cigarette again each time: it rolls', () => {
        const context = world();
        const s = arrive(context);
        context.monkeyX = 600;
        context.cigarette = { x: 700, y: 690 };

        s.motor.finish();

        expect(s.motor.requests.at(-1)).toEqual({ type: 'walk', x: 700 });
    });

    it('goes on walking when the way is blocked, until it gives up', () => {
        const s = arrive(world());

        s.motor.finish('failed');

        expect(s.motor.requests.at(-1)).toMatchObject({ type: 'walk', x: 600 });
        expect(s.log.at(-1)).not.toContain('-monkey/search');
    });

    it('squeezes past the fallen pieces once they have held him up, and not before', () => {
        const context = world();
        const s = arrive(context);
        expect(s.motor.requests.at(-1)).toEqual({ type: 'walk', x: 600 });

        s.motor.finish('failed');
        const past = { type: 'walk', x: 600, through: true };
        expect(s.motor.requests.at(-1)).toEqual(past);
        // Past them, he may meet others: he does not start over.
        s.motor.finish();
        expect(s.motor.requests.at(-1)).toEqual(past);

        context.cigaretteHeld = true;
        s.motor.finish();
        expect(s.motor.requests.at(-1)).toEqual({
            type: 'walk',
            x: 340,
            pace: 'chase',
            through: true,
        });
    });

    it('reaches it within 10 px, standing', () => {
        const context = world();
        const s = arrive(context);
        context.monkeyX = 590;

        s.motor.finish();

        expect(s.motor.requests.at(-1)).toEqual({ type: 'pickup' });
    });

    it('is not there yet 10.1 px away', () => {
        const context = world();
        const s = arrive(context);
        context.monkeyX = 589.9;

        s.motor.finish();

        expect(s.motor.requests.at(-1)).toEqual({ type: 'walk', x: 600 });
    });

    it('reaches it from the other side too', () => {
        const context = world();
        const s = arrive(context);
        context.monkeyX = 610;

        s.motor.finish();

        expect(s.motor.requests.at(-1)).toEqual({ type: 'pickup' });
    });

    it('reaches one against the wall by standing against it', () => {
        const context = world({ cigarette: { x: 5, y: 690 } });
        const { s } = searching(context);
        fall(s);
        looked(s);
        s.motor.finish();
        expect(s.motor.requests.at(-1)).toEqual({ type: 'walk', x: 20 });

        context.monkeyX = 20;
        s.motor.finish();

        expect(s.motor.requests.at(-1)).toEqual({ type: 'pickup' });
    });

    it('reaches one against the right wall too', () => {
        const context = world({ cigarette: { x: 997, y: 690 }, monkeyX: 700 });
        const { s } = searching(context);
        fall(s);
        looked(s);
        s.motor.finish();
        expect(s.motor.requests.at(-1)).toEqual({ type: 'walk', x: 980 });
    });
});

describe('a cigarette over his head', () => {
    // He is under it, or beside it, on the floor; its y is above his head at 630.
    const up = (over: LiveContext): { s: Stage; context: LiveContext } => {
        const context = world({ monkeyX: 600, ...over });
        const { s } = searching(context);
        fall(s);
        looked(s);
        // The wrong way, then the loop.
        s.motor.finish();
        return { s, context };
    };

    it('is walked under, not jumped for, when it is more than 6 px above his head', () => {
        const { s } = up({
            monkeyX: 300,
            cigarette: { x: 500, y: 600 },
        });

        // 200 px away: too far to jump.
        expect(s.motor.requests.at(-1)).toEqual({ type: 'walk', x: 500 });
    });

    it('is jumped for from under 90 px, with the jump the prototype made', () => {
        const { s } = up({ cigarette: { x: 640, y: 530 } });

        // above = 630 - 530 = 100; dx = 40.
        expect(s.motor.requests.at(-1)).toEqual({
            type: 'jump',
            vx: 4,
            vy: -Math.sqrt(0.72 * 130),
        });
    });

    it('says hup as he jumps, once his last line is 1.7 s behind him', () => {
        const context = world({ cigarette: { x: 640, y: 530 } });
        const { s } = searching(context);
        fall(s);
        looked(s);
        s.motor.finish();
        // 340 px away: he walks. A while later he is under it.
        expect(s.motor.requests.at(-1)).toEqual({ type: 'walk', x: 640 });
        s.advance(3000);
        context.monkeyX = 600;

        s.motor.finish();

        expect(s.motor.requests.at(-1)?.type).toBe('jump');
        expect(s.log.at(-1)).toBe('jump');
    });

    it('is jumped for from 89 px but not from 90', () => {
        const near = up({ cigarette: { x: 689, y: 530 } });
        expect(near.s.motor.requests.at(-1)?.type).toBe('jump');

        const far = up({ cigarette: { x: 690, y: 530 } });
        expect(far.s.motor.requests.at(-1)).toEqual({ type: 'walk', x: 690 });
    });

    it('is jumped for to the left too', () => {
        const { s } = up({ cigarette: { x: 560, y: 530 } });

        expect(s.motor.requests.at(-1)).toEqual({
            type: 'jump',
            vx: -4,
            vy: -Math.sqrt(0.72 * 130),
        });
    });

    it('is reached, not jumped for, at 6 px over his head, and jumped for at more', () => {
        const flat = up({ cigarette: { x: 600, y: 624 } });
        expect(flat.s.motor.requests.at(-1)).toEqual({ type: 'pickup' });

        const high = up({ cigarette: { x: 600, y: 623.9 } });
        expect(high.s.motor.requests.at(-1)?.type).toBe('jump');
    });

    it('is not jumped for from a piece above the floor', () => {
        const { s } = up({
            onFloor: false,
            cigarette: { x: 640, y: 530 },
        });

        expect(s.motor.requests.at(-1)).toEqual({ type: 'walk', x: 640 });
    });

    it('is waited under, not walked to, when it is 10 px off and he cannot jump', () => {
        const { s } = up({
            onFloor: false,
            cigarette: { x: 610, y: 530 },
        });

        // Nothing is asked of the body: he is as close as he can get.
        expect(s.motor.pending).toEqual([]);
    });

    it('is waited under, 100 ms at a time, until 700 ms after the last jump', () => {
        const { s } = up({ cigarette: { x: 600, y: 530 } });
        const jumps = (): number =>
            s.motor.requests.filter(({ type }) => type === 'jump').length;
        expect(jumps()).toBe(1);
        const count = s.motor.requests.length;

        // He has landed, right under it.
        s.motor.finish();
        for (let waited = 100; waited < 700; waited += 100) {
            s.advance(100);
            expect(s.motor.requests).toHaveLength(count);
        }
        s.advance(100);

        expect(jumps()).toBe(2);
    });

    it('is jumped for no oftener than every 700 ms, walking in the meantime', () => {
        const { s, context } = up({ cigarette: { x: 640, y: 530 } });
        const count = s.motor.requests.length;

        // He lands 50 px off, too far to be under it: he walks back.
        context.monkeyX = 700;
        s.motor.finish();
        expect(s.motor.requests).toHaveLength(count + 1);
        expect(s.motor.requests.at(-1)).toEqual({ type: 'walk', x: 640 });
    });
});

describe('finding it', () => {
    const found = (): { s: Stage; context: LiveContext } => {
        const context = world({ monkeyX: 600 });
        const { s } = searching(context);
        fall(s);
        looked(s);
        s.motor.finish();
        return { s, context };
    };

    it('picks it up, says so forced, lights it with the lighter for 1.9 s, then lights it', () => {
        const { s, context } = found();
        expect(s.motor.requests.at(-1)).toEqual({ type: 'pickup' });
        // The world takes it off the floor.
        delete context.cigarette;

        // The line a moment after another: only a forced one is said.
        s.motor.finish();
        expect(s.log.at(-1)).toBe('found');
        expect(s.motor.requests.at(-1)).toEqual({
            type: 'pose',
            pose: 'light',
            ms: 1900,
        });
        expect(s.motor.layers.at(-1)).toBe('body');

        s.motor.finish();
        expect(s.motor.requests.at(-1)).toEqual({ type: 'relight' });

        s.motor.finish();
        s.advance(100);
        expect(s.log.at(-1)).toBe('-monkey/search:done');
    });

    it('does nothing more when the cigarette is no longer on the floor to be picked up', () => {
        const { s, context } = found();
        delete context.cigarette;

        s.motor.finish('failed');
        s.advance(100);

        expect(s.log.at(-1)).toBe('-monkey/search:done');
        expect(s.motor.requests.at(-1)).toEqual({ type: 'pickup' });
    });

    it('does not pick it up from text above it: he must be on the floor', () => {
        const context = world({ monkeyX: 600, onFloor: false });
        const { s } = searching(context);
        fall(s);
        looked(s);

        s.motor.finish();

        expect(s.motor.pending).toEqual([]);
        expect(s.motor.requests.map(({ type }) => type)).not.toContain(
            'pickup',
        );
        context.onFloor = true;
        s.advance(100);
        expect(s.motor.requests.at(-1)).toEqual({ type: 'pickup' });
    });
});

describe('giving up', () => {
    // The cigarette is out of reach, high up against the ceiling, and 12 s go by.
    const hopeless = (): { s: Stage; context: LiveContext; since: number } => {
        const context = world({ monkeyX: 600, cigarette: { x: 1000, y: 5 } });
        const { s } = searching(context);
        fall(s);
        looked(s);
        // The time the loop counts from is the end of the look.
        const since = 700 + 3 * 380 + 360;
        return { s, context, since };
    };

    it('does so after 12 s of searching, with a puff and a new cigarette lit', () => {
        const { s, context } = hopeless();
        s.motor.finish();
        context.monkeyX = 980;
        s.advance(11_999);
        s.motor.finish();
        expect(s.motor.requests.at(-1)?.type).not.toBe('discard');

        s.advance(1);
        s.motor.finish();
        expect(s.motor.requests.at(-1)).toEqual({ type: 'discard' });
    });

    it('says it has gone out, not forced, and lights the new one the same way', () => {
        const { s, context } = hopeless();
        s.motor.finish();
        context.monkeyX = 980;
        s.advance(12_000);
        s.motor.finish();
        delete context.cigarette;
        s.motor.finish();

        expect(s.log.at(-1)).toBe('giveUp');
        expect(s.motor.requests.at(-1)).toEqual({
            type: 'pose',
            pose: 'light',
            ms: 1900,
        });
        s.motor.finish();
        expect(s.motor.requests.at(-1)).toEqual({ type: 'relight' });
        delete context.cigarette;
        s.motor.finish();
        s.advance(100);
        expect(s.log.at(-1)).toBe('-monkey/search:done');
    });

    // He is under a cigarette he cannot reach from where he stands, waiting.
    const waiting = (
        over: LiveContext = {},
    ): { s: Stage; context: LiveContext } => {
        const context = world({
            monkeyX: 600,
            onFloor: false,
            cigarette: { x: 600, y: 530 },
            ...over,
        });
        const { s } = searching(context);
        fall(s);
        looked(s);
        s.motor.finish();
        return { s, context };
    };

    it('counts only the time he searched: the time the search waited to go on does not count', () => {
        const { s, context } = waiting();
        context.away = { 'monkey/search': 5000 };

        s.advance(12_000);

        expect(s.motor.requests.at(-1)?.type).not.toBe('discard');
    });

    it('counts the waiting that came after the search began, not before', () => {
        const { s, context } = waiting({ away: { 'monkey/search': 3000 } });

        s.advance(12_000);

        expect(s.motor.requests.at(-1)).toEqual({ type: 'discard' });
        expect(context.away).toBeDefined();
    });

    it('holds the line back when he spoke a moment ago, not being forced', () => {
        const { s, context } = hopeless();
        s.motor.finish();
        context.monkeyX = 980;
        s.advance(11_999);
        // He says something at the last moment: `giveUp` is held back.
        s.events.emit('line.said', { actor: 'monkey', key: 'x', text: 'x' });
        s.motor.finish();
        expect(s.motor.requests.at(-1)?.type).not.toBe('discard');
    });

    it('does nothing more when there is nothing to give up', () => {
        const { s, context } = hopeless();
        s.motor.finish();
        context.monkeyX = 980;
        s.advance(12_000);
        s.motor.finish();

        delete context.cigarette;
        s.motor.finish('failed');
        s.advance(100);

        expect(s.log.at(-1)).toBe('-monkey/search:done');
        expect(s.motor.requests.at(-1)).toEqual({ type: 'discard' });
    });
});

describe('never being left without it', () => {
    const flight = {
        pageWidth: 1000,
        monkeyX: 300,
    };

    it('goes on after a flee, asking again for the walk it was in', () => {
        const { s, context } = searching(world(flight), { flee });
        fall(s);
        looked(s);
        s.motor.finish();
        const walk = s.motor.requests.at(-1);
        expect(walk).toEqual({ type: 'walk', x: 600 });

        s.events.emit('bomb.placed', { id: 1, at: { x: 100, y: 690 } });
        expect(s.log).toContain('-monkey/search:interrupted');
        expect(s.motor.cancelled).toContainEqual(walk);
        s.motor.finish();
        context.monkeyX = 960;

        expect(s.log.at(-1)).toBe('+monkey/search');
        expect(s.motor.pending).toEqual([walk]);
    });

    it('goes on after a flee through the notice too', () => {
        const { s } = searching(world(flight), { flee });
        fall(s);
        s.motor.finish();

        s.events.emit('bomb.placed', { id: 1, at: { x: 100, y: 690 } });
        s.motor.finish();

        expect(s.log.at(-1)).toBe('+monkey/search');
        s.advance(700);
        expect(s.log).toContain('search');
    });

    it('goes on lighting after a flee cut it short, and lights', () => {
        const context = world({ ...flight, monkeyX: 600 });
        const { s } = searching(context, { flee });
        fall(s);
        looked(s);
        s.motor.finish();
        s.motor.finish();
        expect(s.motor.requests.at(-1)).toEqual({
            type: 'pose',
            pose: 'light',
            ms: 1900,
        });

        s.events.emit('bomb.placed', { id: 1, at: { x: 100, y: 690 } });
        s.motor.finish();

        // The pose is asked again, and he lights it after.
        expect(s.motor.pending).toEqual([
            { type: 'pose', pose: 'light', ms: 1900 },
        ]);
        s.motor.finish();
        expect(s.motor.requests.at(-1)).toEqual({ type: 'relight' });
    });

    it('looks for it again when it was lost again while the search waited to light up', () => {
        const context = world({ ...flight, monkeyX: 600 });
        const { s } = searching(context, { flee });
        fall(s);
        looked(s);
        s.motor.finish();
        delete context.cigarette;
        s.motor.finish();
        expect(s.motor.requests.at(-1)?.type).toBe('pose');

        // A flee takes over; the page is measured again, and a hit loses the new cigarette.
        s.events.emit('bomb.placed', { id: 1, at: { x: 100, y: 690 } });
        context.cigarette = { x: 600, y: 690 };
        s.events.emit('cig.lost', { cause: 'hit', at: { x: 600, y: 690 } });
        s.motor.finish();
        expect(s.motor.pending).toEqual([
            { type: 'pose', pose: 'light', ms: 1900 },
        ]);
        s.motor.finish();
        expect(s.motor.requests.at(-1)).toEqual({ type: 'relight' });
        s.motor.finish('failed');

        expect(s.log.at(-1)).not.toBe('-monkey/search:done');
        s.advance(100);
        expect(s.motor.requests.at(-1)).toEqual({ type: 'pickup' });
    });

    it('stops searching when the page was measured again and gave him his cigarette', () => {
        const context = world();
        const { s } = searching(context);
        fall(s);
        looked(s);
        s.motor.finish();
        expect(s.motor.requests.at(-1)).toEqual({ type: 'walk', x: 600 });

        delete context.cigarette;
        s.motor.finish();

        expect(s.log.at(-1)).toBe('-monkey/search:done');
    });
});

describe('the visitor holding the cigarette', () => {
    // Held from the start: no notice, no look, no wrong way, straight to the chase.
    const held = (
        over: LiveContext = {},
    ): { s: Stage; context: LiveContext } => {
        const context = world({ cigaretteHeld: true, ...over });
        const { s } = searching(context);
        fall(s);
        s.motor.finish();
        return { s, context };
    };

    it('goes straight to chasing, skipping the notice, the look and the wrong way', () => {
        const { s } = held();

        expect(s.motor.requests).toEqual([
            { type: 'stand' },
            { type: 'walk', x: 340, pace: 'chase' },
        ]);
        expect(s.log).not.toContain('search');
    });

    it('skips the rest of the notice when it is taken during it', () => {
        const context = world();
        const { s } = searching(context);
        fall(s);
        s.motor.finish();
        context.cigaretteHeld = true;

        s.advance(700);

        expect(s.motor.requests.at(-1)).toEqual({
            type: 'walk',
            x: 340,
            pace: 'chase',
        });
        expect(s.log).not.toContain('search');
    });

    it('skips the rest of the look when it is taken during it', () => {
        const context = world();
        const { s } = searching(context);
        fall(s);
        s.motor.finish();
        s.advance(700);
        s.motor.finish();
        context.cigaretteHeld = true;

        s.advance(380);

        expect(s.motor.requests.at(-1)).toEqual({
            type: 'walk',
            x: 340,
            pace: 'chase',
        });
    });

    it('skips the wrong way when it is taken after the look', () => {
        const context = world();
        const { s } = searching(context);
        fall(s);
        looked(s, 700);
        context.cigaretteHeld = true;

        // The look's last turn is already over: the wrong way was requested.
        s.motor.finish();

        expect(s.motor.requests.at(-1)).toEqual({
            type: 'walk',
            x: 340,
            pace: 'chase',
        });
    });

    it('chases at 4.2, 40 px at a time so that it reads the cigarette again', () => {
        const left = held({ cigarette: { x: 100, y: 690 } });
        expect(left.s.motor.requests.at(-1)).toEqual({
            type: 'walk',
            x: 260,
            pace: 'chase',
        });

        const near = held({ cigarette: { x: 325, y: 690 } });
        expect(near.s.motor.requests.at(-1)).toEqual({
            type: 'walk',
            x: 325,
            pace: 'chase',
        });
    });

    it('waits when the held cigarette is 10 px away, and walks after it from 10.1', () => {
        const near = held({ monkeyX: 590, cigarette: { x: 600, y: 690 } });
        near.s.advance(500);
        expect(near.s.motor.requests).toEqual([{ type: 'stand' }]);

        const far = held({ monkeyX: 589.9, cigarette: { x: 600, y: 690 } });
        expect(far.s.motor.requests.at(-1)).toEqual({
            type: 'walk',
            x: 600,
            pace: 'chase',
        });
    });

    it('walks at the usual pace once it lies again', () => {
        const { s, context } = held();
        context.cigaretteHeld = false;

        s.motor.finish();

        expect(s.motor.requests.at(-1)).toEqual({ type: 'walk', x: 600 });
    });

    it('jumps for it with the usual jump and a reach of 30, so that he snatches it in the air', () => {
        const { s } = held({ monkeyX: 600, cigarette: { x: 640, y: 510 } });

        expect(s.motor.requests.at(-1)).toEqual({
            type: 'jump',
            vx: 4,
            vy: -Math.sqrt(0.72 * 150),
            reach: 30,
        });
    });

    it('waits under it when it is held below his head and he is under it', () => {
        const { s } = held({ monkeyX: 600, cigarette: { x: 600, y: 690 } });

        s.advance(500);

        expect(s.motor.requests).toEqual([{ type: 'stand' }]);
    });

    it('does not pick it up from the floor while it is held, however near', () => {
        const { s } = held({ monkeyX: 595, cigarette: { x: 600, y: 690 } });

        expect(s.motor.requests.map(({ type }) => type)).not.toContain(
            'pickup',
        );
    });
});

describe('snatching it', () => {
    const near = (cigarette: { x: number; y: number }): Stage => {
        const context = world({ cigaretteHeld: true, cigarette });
        const { s } = searching(context);
        fall(s);
        s.motor.finish();
        return s;
    };

    it('takes it when it comes within 30 px of his head', () => {
        // His head is at (300, 630): 10 across and 20 up is 22 px away.
        const s = near({ x: 310, y: 610 });

        expect(s.motor.requests.at(-1)).toEqual({ type: 'pickup' });
    });

    it('is 30 px or more away: not yet', () => {
        const s = near({ x: 330, y: 630 });

        expect(s.motor.requests.at(-1)).toEqual({
            type: 'walk',
            x: 330,
            pace: 'chase',
        });
    });

    it('is 29.9 px away: taken', () => {
        const s = near({ x: 329.9, y: 630 });

        expect(s.motor.requests.at(-1)).toEqual({ type: 'pickup' });
    });

    it('measures from his head, not his centre', () => {
        // 30 px under his head, 10 px from his centre: not snatched.
        const s = near({ x: 300, y: 665 });

        expect(s.motor.requests.at(-1)?.type).not.toBe('pickup');
    });

    it('takes it from his own height too, above or below', () => {
        expect(near({ x: 300, y: 601 }).motor.requests.at(-1)).toEqual({
            type: 'pickup',
        });
        expect(near({ x: 300, y: 659 }).motor.requests.at(-1)).toEqual({
            type: 'pickup',
        });
        expect(near({ x: 300, y: 599 }).motor.requests.at(-1)?.type).not.toBe(
            'pickup',
        );
    });

    it('then lights the cigarette, without the line of finding it', () => {
        const s = near({ x: 310, y: 610 });

        s.motor.finish();

        expect(s.motor.requests.at(-1)).toEqual({
            type: 'pose',
            pose: 'light',
            ms: 1900,
        });
        s.motor.finish();
        expect(s.motor.requests.at(-1)).toEqual({ type: 'relight' });
        expect(s.log).not.toContain('found');
        expect(s.log).not.toContain('giveUp');
    });

    it('ends once the cigarette is back in his mouth', () => {
        const context = world({
            cigaretteHeld: true,
            cigarette: { x: 310, y: 610 },
        });
        const { s } = searching(context);
        fall(s);
        s.motor.finish();
        s.motor.finish();
        s.motor.finish();
        delete context.cigarette;
        context.cigaretteHeld = false;
        s.motor.finish();
        s.advance(100);

        expect(s.log.at(-1)).toBe('-monkey/search:done');
    });
});

describe('giving up on a held cigarette', () => {
    // Held out of his reach, at his feet's height: he waits under it.
    const holding = (): { s: Stage; context: LiveContext } => {
        const context = world({
            monkeyX: 600,
            cigaretteHeld: true,
            cigarette: { x: 600, y: 690 },
        });
        const { s } = searching(context);
        fall(s);
        // 3 s go by before he first reads the world: that is when it is held, for him.
        s.advance(3000);
        s.motor.finish();
        return { s, context };
    };

    it('does so 12 s after he first sees it held', () => {
        const { s } = holding();
        s.advance(11_900);
        expect(s.motor.requests.at(-1)).toEqual({ type: 'stand' });

        s.advance(100);

        expect(s.motor.requests.at(-1)).toEqual({ type: 'discard' });
    });

    // The world read again every 100 ms, a request pending finishing each time.
    const spin = (s: Stage, ms: number): void => {
        for (let t = 0; t < ms; t += 100) {
            if (s.motor.pending.length > 0) {
                s.motor.finish();
            }
            s.advance(100);
        }
    };
    const asked = (s: Stage): string[] =>
        s.motor.requests.map(({ type }) => type);

    it('does not count the 12 s of searching before the grab', () => {
        const context = world({ monkeyX: 980, cigarette: { x: 1000, y: 5 } });
        const { s } = searching(context);
        fall(s);
        looked(s);
        s.motor.finish();
        spin(s, 9000);
        context.cigaretteHeld = true;

        spin(s, 11_800);
        expect(asked(s)).not.toContain('discard');
        spin(s, 300);

        expect(asked(s)).toContain('discard');
    });

    it('counts the 12 s from the first step that saw it held, when it was taken on his way', () => {
        const context = world({ monkeyX: 980, cigarette: { x: 1000, y: 5 } });
        const { s } = searching(context);
        fall(s);
        looked(s);
        s.advance(5000);
        context.cigaretteHeld = true;
        s.motor.finish();

        spin(s, 11_800);
        expect(asked(s)).not.toContain('discard');
        spin(s, 300);

        expect(asked(s)).toContain('discard');
    });

    it('puffs, says so and lights a new one, as when it lay out of reach', () => {
        const { s, context } = holding();
        s.advance(12_000);
        delete context.cigarette;
        context.cigaretteHeld = false;
        s.motor.finish();

        expect(s.log.at(-1)).toBe('giveUp');
        expect(s.motor.requests.at(-1)).toEqual({
            type: 'pose',
            pose: 'light',
            ms: 1900,
        });
    });

    it('starts the 12 s of searching again when it lies again', () => {
        const { s, context } = holding();
        s.advance(5000);
        context.cigaretteHeld = false;
        context.monkeyX = 980;
        context.cigarette = { x: 1000, y: 5 };
        s.advance(100);
        s.advance(11_800);
        s.motor.finish();
        const asked = (): string[] => s.motor.requests.map(({ type }) => type);
        expect(asked()).not.toContain('discard');

        s.advance(200);
        s.motor.finish();

        expect(asked()).toContain('discard');
    });
});

// He may turn super-monkey here: motion, and a full device.
const able: LiveContext = { reducedMotion: false, deviceTier: 'full' };

describe('the cigarette held out of his reach', () => {
    const asked = (s: Stage): string[] =>
        s.motor.requests.map(({ type }) => type);
    // He waits under it, too low to matter here: only what the world says counts.
    const waiting = (
        over: LiveContext = {},
    ): { s: Stage; context: LiveContext } => {
        const context = world({
            monkeyX: 600,
            cigaretteHeld: true,
            cigaretteOutOfReach: true,
            cigarette: { x: 600, y: 690 },
            ...able,
            ...over,
        });
        const { s } = searching(context);
        fall(s);
        s.motor.finish();
        return { s, context };
    };

    it('is never given up on where he can turn super-monkey', () => {
        const { s } = waiting();

        s.advance(60_000);

        expect(asked(s)).not.toContain('discard');
    });

    it('is given up on after 12 s, as before, where he cannot', () => {
        for (const over of [
            { reducedMotion: true },
            { deviceTier: 'lite' },
        ] as const) {
            const { s } = waiting(over);
            s.advance(11_900);
            expect(asked(s)).not.toContain('discard');
            s.advance(100);
            expect(asked(s)).toContain('discard');
        }
    });

    it('is given up on 12 s after it came within his reach', () => {
        const { s, context } = waiting();
        s.advance(20_000);
        context.cigaretteOutOfReach = false;
        s.advance(100);

        s.advance(11_900);
        expect(asked(s)).not.toContain('discard');
        s.advance(100);
        expect(asked(s)).toContain('discard');
    });

    it('does not start the 12 s again as it goes in and out of reach where he cannot', () => {
        const { s, context } = waiting({ reducedMotion: true });
        s.advance(6000);
        context.cigaretteOutOfReach = false;
        s.advance(6000);

        expect(asked(s)).toContain('discard');
    });

    it('is searched for 12 s once it lies again, whatever is said of its reach', () => {
        const { s, context } = waiting({ onFloor: false });
        s.advance(20_000);
        context.cigaretteHeld = false;
        s.advance(100);

        s.advance(12_000);

        expect(asked(s)).toContain('discard');
    });
});

describe('the cigarette super-monkey took back', () => {
    const light = { type: 'pose', pose: 'light', ms: 1900 };
    // Taken while the search was on its way to it.
    const back = (
        over: LiveContext = {},
    ): { s: Stage; context: LiveContext } => {
        const context = world({ hasCigarette: false, grounded: true });
        const { s } = searching(context);
        fall(s);
        looked(s);
        wentAway(s, context);
        delete context.cigarette;
        Object.assign(context, over);
        s.motor.finish();
        return { s, context };
    };

    it('is lit at once when he stands', () => {
        const { s, context } = back();

        expect(s.motor.pending).toEqual([light]);
        s.motor.finish();
        expect(s.motor.pending).toEqual([{ type: 'relight' }]);
        context.hasCigarette = true;
        s.motor.finish();
        expect(s.log.at(-1)).toBe('-monkey/search:done');
    });

    it('is lit once he has landed', () => {
        const { s, context } = back({ grounded: false });
        s.advance(500);
        expect(s.motor.pending).toEqual([]);

        context.grounded = true;
        s.advance(100);

        expect(s.motor.pending).toEqual([light]);
    });

    it('is lit after 2 s in the air, as he never lands in zero gravity', () => {
        const { s } = back({ grounded: false });

        for (let waited = 100; waited < 2000; waited += 100) {
            s.advance(100);
            expect(s.motor.pending).toEqual([]);
        }
        s.advance(100);

        expect(s.motor.pending).toEqual([light]);
    });

    it('is not lit when the page gave it back lit', () => {
        const { s } = back({ hasCigarette: true });

        expect(s.motor.pending).toEqual([]);
        expect(s.log.at(-1)).toBe('-monkey/search:done');
    });

    it('is looked for again when it was lost again before he lit it', () => {
        const { s, context } = back();
        context.cigarette = { x: 600, y: 690 };
        s.motor.finish();

        s.motor.finish('failed');

        expect(s.motor.pending).toEqual([{ type: 'walk', x: 600 }]);
    });

    it('is lit without a notice or a look when the search only starts then', () => {
        const context = world({ hasCigarette: false, grounded: true });
        delete context.cigarette;
        const { s } = searching(context);

        fall(s);
        s.motor.finish();

        expect(s.motor.pending).toEqual([light]);
        expect(s.log).toEqual(['+monkey/search']);
    });

    it('is looked for again when it was lost again during that lighting', () => {
        const context = world({ hasCigarette: false, grounded: true });
        delete context.cigarette;
        const { s } = searching(context);
        fall(s);
        s.motor.finish();
        s.motor.finish();
        context.cigarette = { x: 600, y: 690 };

        s.motor.finish('failed');

        expect(s.motor.pending).toEqual([{ type: 'walk', x: 190 }]);
    });
});
