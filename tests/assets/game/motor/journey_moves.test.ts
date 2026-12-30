import { describe, expect, it } from 'vitest';
import { journey } from '../../../../assets/game/motor/journey';
import type { MoveContext } from '../../../../assets/game/motor/move';
import type {
    Goal,
    RoofSpot,
    Way,
} from '../../../../assets/game/physics/world';
import type { Outcome } from '../../../../assets/game/ports/motor';

type Step = Way['steps'][number];

const GRIP = { id: 1, at: { x: 0, y: 0 }, hands: [] as unknown };
const walk = (x: number, seconds = 1): Step => ({ type: 'walk', x, seconds });
const leap = { type: 'leap', to: GRIP, seconds: 1 } as Step;
const rise = { type: 'rise', soles: { x: 0, y: 0 }, seconds: 1 } as Step;
const drop: Step = { type: 'drop', seconds: 1 };
const roof: Step = { type: 'roof', id: 'barn', part: 3, seconds: 1 };
const out = { ...leap, type: 'out' } as Step;

const way = (steps: Step[], seconds = 5): Way => ({ steps, seconds });
const NOWHERE = way([]);

interface Going {
    // Lets so many frames go by: how it ended, or undefined.
    frames: (count: number) => Outcome | undefined;
    cut: () => void;
}

// A page on which nothing moves but what a test moves, and what he is asked to do there, in order.
class Scene {
    readonly log: string[] = [];
    readonly asked: unknown[][] = [];
    readonly him = {
        position: { x: 100, y: 665 },
        grounded: true,
        hanging: false,
        onFloor: true,
        isUp: false,
        scale: 1,
        arrival: 10,
        blocked: false,
        flying: false,
        goTo: (x: number, speed: number): void => {
            this.log.push(`goes to ${String(x)} at ${String(speed)}`);
        },
        halt: (): void => {
            this.log.push('halts');
        },
    };
    #left = 0;
    readonly climb = {
        // The ways he is told, one after the other, then that he is there.
        ways: [] as (Way | undefined)[],
        // How long each of his moves lasts, and how it ends.
        lasts: 1,
        ends: 'done',
        open: true,
        version: 1,
        canSnatch: false,
        state: 'done',
        way: (...args: unknown[]): Way | undefined => {
            this.asked.push(args);
            const { ways } = this.climb;
            return ways.length > 0 ? ways.shift() : NOWHERE;
        },
        isOpen: (): boolean => this.climb.open,
        mood: (): number => 1.5,
        start: ({ type }: Step): void => {
            this.#left = this.climb.lasts;
            this.log.push(type);
        },
        stop: (): void => {
            this.log.push('stops');
        },
        lose: (why: string): void => {
            this.log.push(`lost: ${why}`);
        },
        passed: ({ part }: { part: number }): void => {
            this.log.push(`passed ${String(part)}`);
        },
    };
    readonly page = {
        climb: this.climb,
        monkeyHeld: false,
        zeroGravity: false,
        quarry: {
            miss: (): void => {
                this.log.push('misses');
            },
        },
    };
    readonly now = { page: this.page, goal: 'rest' as Goal | undefined };
    // Where he is in the picture, and whether he gets through it.
    readonly outing = { roof: undefined as RoofSpot | undefined, gets: true };
    readonly hands: { pieces: number[] } = { pieces: [] };

    readonly trip = (options?: Parameters<typeof journey>[2]): Going => {
        const steps = journey(this.#context, () => this.now.goal, options);
        return {
            frames: (count): Outcome | undefined => {
                for (let frame = 0; frame < count; frame++) {
                    this.#left--;
                    this.climb.state =
                        this.#left > 0 ? 'climbing' : this.climb.ends;
                    const { done, value } = steps.next();
                    if (done === true) {
                        return value;
                    }
                }
                return undefined;
            },
            cut: (): void => {
                steps.return('failed');
            },
        };
    };

    get #context(): MoveContext {
        const through = (...said: string[]): Generator<void, boolean> => {
            this.log.push(said.join(' '));
            return this.#through();
        };
        const roof = (): RoofSpot | undefined => this.outing.roof;
        return {
            world: () => this.now.page,
            body: () => this.him,
            elapsed: () => 10,
            hands: this.hands,
            outing: {
                get roof(): RoofSpot | undefined {
                    return roof();
                },
                climb: (_: unknown, { part }: RoofSpot, pace: string) =>
                    through('through to', String(part), 'at a', pace),
                leap: () => through('leaps out'),
                stay: (): void => {
                    this.log.push('stays');
                },
            },
        } as unknown as MoveContext;
    }

    *#through(): Generator<void, boolean> {
        yield;
        return this.outing.gets;
    }
}

const setup = (): Scene => new Scene();

const reach = (x: number, y = 0): Goal => ({ reach: { x, y } });

describe('where he starts from', () => {
    it('is his feet or his hands, and he has 4 s to be on them', () => {
        const { him, trip, log } = setup();
        him.grounded = false;
        const { frames } = trip();
        expect(frames(400)).toBeUndefined();
        expect(frames(1)).toBe('failed');
        expect(log).toEqual(['stops', 'lost: taken']);
        for (const on of ['grounded', 'hanging'] as const) {
            const other = setup();
            other.him.grounded = false;
            const { frames: go } = other.trip();
            expect(go(400)).toBeUndefined();
            other.him[on] = true;
            expect(go(1)).toBe('done');
        }
    });

    it('is no longer once something else has him', () => {
        const { him, page, trip, log } = setup();
        him.grounded = false;
        const { frames } = trip();
        frames(2);
        page.monkeyHeld = true;
        expect(frames(1)).toBe('failed');
        expect(log).toEqual(['stops', 'lost: taken']);
    });

    it('is something to take in the air, at first only', () => {
        const { him, climb, trip, log } = setup();
        him.grounded = false;
        climb.canSnatch = true;
        climb.ways = [way([leap, rise])];
        const { frames } = trip();
        frames(20);
        expect(log).toEqual(['leap']);
        him.hanging = true;
        frames(1);
        expect(log).toEqual(['leap', 'rise']);
    });

    it('is on his feet: seated, he gets up for 160 ms, once', () => {
        const seated = (over: object = {}): string[] => {
            const { him, climb, trip, log } = setup();
            Object.assign(him, { isUp: true }, over);
            climb.ways = [way([leap, rise])];
            const { frames } = trip();
            frames(16);
            log.push('160 ms');
            frames(2);
            return log;
        };
        expect(seated()).toEqual(['160 ms', 'leap', 'rise']);
        for (const not of [
            { isUp: false },
            { hanging: true },
            { grounded: false, hanging: true },
        ]) {
            expect(seated(not).slice(0, 2)).toEqual(['leap', 'rise']);
        }
    });
});

describe('along what he stands on', () => {
    it.each([
        ['to the right', 300, undefined, true, 'goes to 308 at 3'],
        ['to the left', 40, undefined, true, 'goes to 32 at 3'],
        ['at a run on the road', 300, true, true, 'goes to 308 at 6.5'],
        ['at a run up there', 300, true, false, 'goes to 308 at 3'],
        ['at a walk on the road', 300, false, true, 'goes to 308 at 3'],
    ])('he goes %s', (_where, x, hurries, onFloor, goes) => {
        const { him, climb, trip, log } = setup();
        him.onFloor = onFloor;
        climb.ways = [way([walk(x)])];
        const { frames } = trip(hurries === undefined ? {} : { hurries });
        frames(1);
        expect(log).toEqual([goes]);
        // He is there from 2 px, and not from 3.
        const side = Math.sign(x - 100);
        him.position.x = x - 3 * side;
        frames(5);
        expect(log).toEqual([goes]);
        him.position.x = x - 2 * side;
        expect(frames(1)).toBe('done');
        expect(log).toEqual([goes, 'halts', 'stops', 'stays']);
    });

    it('he stops as near for him when he is twice as big', () => {
        const { him, climb, trip, log } = setup();
        him.scale = 2;
        him.arrival = 20;
        climb.ways = [way([walk(300)])];
        const { frames } = trip();
        frames(1);
        expect(log).toEqual(['goes to 316 at 3']);
        him.position.x = 295;
        expect(frames(5)).toBeUndefined();
        him.position.x = 296;
        expect(frames(1)).toBe('done');
    });

    it('he gives up when something is in his way, or has him', () => {
        for (const [why, happens] of [
            [
                'blocked',
                ({ him }: Scene): void => {
                    him.blocked = true;
                },
            ],
            [
                'taken',
                ({ page }: Scene): void => {
                    page.monkeyHeld = true;
                },
            ],
        ] as const) {
            const all = setup();
            all.climb.ways = [way([walk(300)])];
            const { frames } = all.trip();
            frames(3);
            happens(all);
            expect(frames(1)).toBe('failed');
            expect(all.log.slice(1)).toEqual([
                'halts',
                'stops',
                `lost: ${why}`,
            ]);
        }
    });

    it('he looks for another way from where he lands when he falls off it', () => {
        const { him, climb, asked, trip, log } = setup();
        climb.ways = [way([walk(300), rise])];
        const { frames } = trip();
        frames(3);
        him.grounded = false;
        frames(3);
        expect(log).toEqual(['goes to 308 at 3', 'halts']);
        expect(asked).toHaveLength(1);
        him.grounded = true;
        expect(frames(1)).toBe('done');
        expect(asked).toHaveLength(2);
    });
});

describe('a move of his', () => {
    it('lasts as long as it does, and the next one follows', () => {
        const { climb, trip, log, asked } = setup();
        climb.lasts = 5;
        climb.ways = [way([leap, rise])];
        const { frames } = trip();
        frames(5);
        expect(log).toEqual(['leap']);
        frames(1);
        expect(log).toEqual(['leap', 'rise']);
        expect(frames(5)).toBe('done');
        // He looked at the page once: nothing has changed there.
        expect(asked).toHaveLength(1);
    });

    it('is not begun once he is taken as he comes out of the picture', () => {
        const { climb, page, trip, log } = setup();
        climb.ways = [way([out])];
        const { frames } = trip();
        frames(1);
        page.monkeyHeld = true;
        expect(frames(1)).toBe('failed');
        expect(log).toEqual(['leaps out', 'stops', 'lost: taken']);
    });

    it('that fails ends it all', () => {
        const { climb, trip, log } = setup();
        climb.ends = 'failed';
        climb.ways = [way([leap, rise])];
        expect(trip().frames(2)).toBe('failed');
        expect(log).toEqual(['leap', 'stops', 'lost: taken']);
    });

    it('through the picture is the outing’s, and the page hears of each', () => {
        const through = (
            steps: Step[],
            { hurries = false, gets = true } = {},
        ): string[] => {
            const { climb, outing, trip, log } = setup();
            outing.gets = gets;
            climb.ways = [way(steps)];
            trip({ hurries }).frames(10);
            return log;
        };
        expect(through([roof])).toEqual([
            'through to 3 at a walk',
            'passed 3',
            'stops',
            'stays',
        ]);
        expect(through([roof], { hurries: true })[0]).toBe(
            'through to 3 at a run',
        );
        expect(through([roof], { gets: false })).toEqual([
            'through to 3 at a walk',
            'stops',
            'lost: taken',
        ]);
        expect(through([out])).toEqual(['leaps out', 'out', 'stops', 'stays']);
        expect(through([out], { gets: false })).toEqual([
            'leaps out',
            'stops',
            'lost: taken',
        ]);
    });
});

describe('the way he keeps', () => {
    // One move of a way of ten seconds is made, then he looks again: what he does next.
    const then = (
        found: Way | undefined,
        { version = 2, open = true } = {},
    ): string | undefined => {
        const { climb, trip, log } = setup();
        climb.ways = [way([{ ...leap, seconds: 2 }, rise], 10), found];
        const { frames } = trip();
        frames(1);
        climb.version = version;
        climb.open = open;
        frames(1);
        return log[1];
    };

    it('is the same until another is a quarter shorter than what is left of it', () => {
        expect(then(way([drop], 6.01))).toBe('rise');
        expect(then(way([drop], 6))).toBe('drop');
        expect(then(undefined)).toBe('rise');
        expect(then(way([drop], 1), { version: 1 })).toBe('rise');
    });

    it('is another one when it is broken, or none', () => {
        expect(then(way([drop], 60), { open: false })).toBe('drop');
        const { climb, trip, log } = setup();
        climb.ways = [way([leap, rise]), undefined];
        const { frames } = trip();
        frames(1);
        climb.version = 2;
        climb.open = false;
        expect(frames(1)).toBe('failed');
        expect(log).toEqual(['leap', 'stops', 'lost: no way']);
    });

    it('is looked at once for each change of the page', () => {
        const { climb, trip, asked } = setup();
        climb.ways = [way([leap, leap, leap, leap]), way([leap], 60)];
        const { frames } = trip();
        frames(1);
        climb.version = 2;
        frames(3);
        expect(asked).toHaveLength(2);
    });

    it('is looked at again after a drop, from where he is then', () => {
        const { climb, outing, trip, asked } = setup();
        climb.ways = [way([drop, rise])];
        outing.roof = { roof: 'barn', part: 2 };
        const { frames } = trip({ hurries: true });
        frames(1);
        outing.roof = undefined;
        frames(1);
        expect(asked).toEqual([
            [
                'rest',
                expect.objectContaining({ hurries: true, mood: 1.5 }),
                { roof: 'barn', part: 2 },
            ],
            ['rest', expect.objectContaining({ hurries: true }), undefined],
        ]);
    });

    it('is another one when what he goes for is more than 40 px away', () => {
        const asks = (from: Goal, to: Goal): number => {
            const { climb, now, trip, asked } = setup();
            climb.ways = [way([leap, rise])];
            now.goal = from;
            const { frames } = trip();
            frames(1);
            now.goal = to;
            frames(1);
            return asked.length;
        };
        expect(asks(reach(100, 100), reach(140, 100))).toBe(1);
        expect(asks(reach(100, 100), reach(141, 100))).toBe(2);
        expect(asks(reach(100, 100), reach(100, 141))).toBe(2);
        expect(asks(reach(100, 100), reach(59, 100))).toBe(2);
        expect(asks(reach(100, 100), reach(100, 59))).toBe(2);
        expect(asks(reach(100, 100), 'rest')).toBe(1);
        expect(asks('rest', reach(100, 100))).toBe(1);
    });
});

describe('what he goes for', () => {
    // After a first move, up there or on the road.
    const goes = (
        to: Goal | undefined,
        onFloor = false,
    ): Scene & { frames: Going['frames'] } => {
        const all = setup();
        all.climb.ways = [way([leap, rise])];
        all.now.goal = reach(100);
        const { frames } = all.trip();
        frames(1);
        all.him.onFloor = onFloor;
        all.now.goal = to;
        all.log.length = 0;
        return Object.assign(all, { frames });
    };

    it('may be nothing from the start', () => {
        const { now, trip, log } = setup();
        now.goal = undefined;
        expect(trip().frames(1)).toBe('failed');
        expect(log).toEqual(['stops', 'lost: moved']);
    });

    it('is not missed when he starts from up there', () => {
        for (const goal of [reach(200), undefined]) {
            const { him, now, trip, log } = setup();
            him.onFloor = false;
            now.goal = goal;
            trip().frames(1);
            expect(log).not.toContain('misses');
        }
    });

    it('is missed when it goes elsewhere while he is up there', () => {
        const { frames, log } = goes(reach(200));
        frames(1);
        expect(log).toContain('misses');
        const near = goes(reach(130));
        near.frames(1);
        expect(near.log).toEqual(['rise']);
        const road = goes(reach(200), true);
        road.frames(1);
        expect(road.log).not.toContain('misses');
    });

    it('is waited for for 1.2 s when it is nowhere', () => {
        const { frames, log } = goes(undefined);
        expect(frames(120)).toBeUndefined();
        expect(log).toEqual(['misses']);
        expect(frames(1)).toBe('failed');
        expect(log).toEqual(['misses', 'stops', 'lost: moved']);
    });

    it('is gone for as soon as it lies somewhere again', () => {
        const { frames, now, log } = goes(undefined);
        frames(50);
        now.goal = reach(110);
        frames(1);
        expect(log).toEqual(['misses', 'rise']);
    });

    it('is not waited for on the road, nor once something has him', () => {
        const road = goes(undefined, true);
        expect(road.frames(1)).toBe('failed');
        expect(road.log).toEqual(['stops', 'lost: moved']);
        const { frames, page } = goes(undefined);
        frames(5);
        page.monkeyHeld = true;
        expect(frames(1)).toBe('failed');
    });
});

describe('how long it may take', () => {
    // A move of so many frames of 10 ms, on a way of so many seconds.
    const after = (lasts: number, seconds: number): string => {
        const { climb, trip, log } = setup();
        climb.lasts = lasts;
        climb.ways = [way([leap], seconds)];
        trip().frames(lasts + 1);
        return log.at(-1) ?? '';
    };

    it('is ten seconds, or three times what he thought', () => {
        expect(after(999, 1)).toBe('stays');
        expect(after(1000, 1)).toBe('lost: too long');
        expect(after(1499, 5)).toBe('stays');
        expect(after(1500, 5)).toBe('lost: too long');
    });

    // He drops, climbs back up, and is told to drop again, from this far.
    const again = (x: number, y = 0, scale = 1): string[] => {
        const { climb, him, trip, log } = setup();
        him.scale = scale;
        climb.ways = [way([drop]), way([rise, drop])];
        const { frames } = trip();
        frames(2);
        him.position = { x: 100 + x, y: 665 + y };
        frames(5);
        return log;
    };

    it('is too long once he drops where he already did, as what caught him would again', () => {
        const caught = ['drop', 'rise', 'stops', 'lost: too long'];
        expect(again(0)).toEqual(caught);
        expect(again(-6, 7)).toEqual(caught);
        const passes = ['drop', 'rise', 'drop', 'stops', 'stays'];
        expect(again(-6, 8)).toEqual(passes);
        expect(again(8, 6)).toEqual(passes);
        expect(again(12, 15, 2)).toEqual(caught);
        expect(again(12, 16, 2)).toEqual(passes);
    });

    it('is no longer for a move he makes twice, but a drop', () => {
        const { climb, trip, log } = setup();
        climb.ways = [way([leap, leap])];
        expect(trip().frames(5)).toBe('done');
        expect(log).toEqual(['leap', 'leap', 'stops', 'stays']);
    });
});

describe('what ends it', () => {
    it.each<[string, (all: Scene) => void]>([
        [
            'another page',
            ({ now, page }): void => {
                now.page = { ...page };
            },
        ],
        [
            'the visitor',
            ({ page }): void => {
                page.monkeyHeld = true;
            },
        ],
        [
            'no gravity',
            ({ page }): void => {
                page.zeroGravity = true;
            },
        ],
        [
            'a blast',
            ({ him }): void => {
                him.flying = true;
            },
        ],
        [
            'a piece in his hands',
            ({ hands }): void => {
                hands.pieces.push(1);
            },
        ],
    ])('is %s, before the next move', (_what, happens) => {
        const all = setup();
        all.climb.ways = [way([leap, rise])];
        const { frames } = all.trip({ holds: true });
        frames(1);
        happens(all);
        expect(frames(1)).toBe('failed');
        expect(all.log).toEqual(['leap', 'stops', 'lost: taken']);
    });

    it('leaves him by his hands only there, and when he is told so', () => {
        const { trip, log } = setup();
        expect(trip({ holds: true }).frames(1)).toBe('done');
        expect(log).toEqual(['stays']);
    });

    it('is what cuts it short: he doesn’t stay on the wall', () => {
        const { climb, trip, log } = setup();
        climb.ways = [way([leap, rise])];
        const { frames, cut } = trip({ holds: true });
        frames(1);
        cut();
        expect(log).toEqual(['leap', 'stops']);
    });
});
