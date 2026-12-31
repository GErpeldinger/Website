import { describe, expect, it } from 'vitest';
import type { MoveContext } from '../../../../assets/game/motor/move';
import { Outing } from '../../../../assets/game/motor/outing';
import { MonkeyBody } from '../../../../assets/game/physics/monkey_body';
import {
    STEP,
    type Out,
    type PhysicsWorld,
} from '../../../../assets/game/physics/world';
import type { Pace } from '../../../../assets/game/ports/monkey';
import type { Scenery } from '../../../../assets/game/ports/scenery';
import { BY_CART, BY_PIPE, byPipe, FURTHER, ROOFS } from '../physics/roofs';

const [BARN, CART, LAST] = [BY_PIPE, BY_CART, FURTHER];
// How far the way onto each of them goes.
const TOPS: Record<string, number> = { [BARN]: 3, [CART]: 5, [LAST]: 7 };

// He is on the road of the made-up picture, or on one of its roofs.
class Scene {
    body: MonkeyBody;
    readonly bombs: string[] = [];
    readonly stance = { facing: 'right', pace: 'walk' };
    scenery: Scenery | undefined;

    readonly outing = new Outing({
        body: (): MonkeyBody => this.body,
        scenery: (): Scenery | undefined => this.scenery,
    });
    readonly context = {
        world: (): PhysicsWorld =>
            ({
                bombs: (): string[] => this.bombs,
                zeroGravity: false,
            }) as unknown as PhysicsWorld,
        body: () => this.body,
        elapsed: () => STEP,
        stance: this.stance,
        outing: this.outing,
    } as unknown as MoveContext;

    constructor(scale = 1) {
        this.body = new MonkeyBody(200 * scale, 700 * scale, scale);
        this.scenery = {
            names: [],
            roofs: ROOFS,
            scale,
            place: (): undefined => undefined,
            hiddenAt: (): [] => [],
        };
    }

    climb(id: string, part = TOPS[id] ?? 0, pace: Pace = 'run'): Steps {
        return this.outing.climb(this.context, { id, part }, pace);
    }

    // On top of a roof already.
    static on(id: string): Scene {
        const scene = new Scene();
        expect(run(scene.climb(id))).toBe(true);
        return scene;
    }

    // Another world, with him on the floor of it.
    remeasure(): void {
        this.body = new MonkeyBody(this.body.position.x, 700);
        this.outing.follow();
    }

    leap(x: number, y = 300): Steps {
        const at = { x, y };
        return this.outing.leap(this.context, {
            type: 'out',
            to: { id: 1, at, hands: [at, at] },
            soles: { x, y: y - 1 },
            taken: true,
        } satisfies Out);
    }
}

type Steps = Generator<void, boolean | undefined>;

// Runs it for so many frames, or to its end: what it comes to, or 'going'.
const run = (steps: Steps, frames = 2000): boolean | undefined | 'going' => {
    for (let frame = 0; frame < frames; frame++) {
        const { done, value } = steps.next();
        if (done === true) {
            return value;
        }
    }
    return 'going';
};

describe('onto a roof', () => {
    it('is by hand up the pipe, then on his feet, to the part he is asked for', () => {
        const scene = new Scene();
        const { outing, stance } = scene;
        stance.facing = 'left';
        const seen = new Set<string>();
        const steps = scene.climb(BARN);
        while (steps.next().done !== true) {
            const part = Math.ceil(outing.roof?.part ?? 0);
            seen.add(
                `${String(part)}: ${outing.walking ? 'walks' : (outing.pose ?? '')} ${stance.facing}`,
            );
        }
        expect([...seen]).toMatchInlineSnapshot(`
          [
            "1: walks right",
            "1: shin right",
            "2: shin right",
            "3: shin right",
            "3: walks right",
          ]
        `);
        expect(outing.roof).toEqual({ roof: BARN, part: 3 });
        expect(scene.body.away).toBe(true);
        expect(scene.body.size).toBeCloseTo(2 / 3);
        expect(outing.seated).toBe(false);
    });

    it('is nowhere without such a roof, and he stays on the road', () => {
        const scene = new Scene();
        expect(run(scene.climb('none', 1))).toBe(false);
        expect(scene.outing.away).toBe(false);
    });

    it('fails when the picture goes, or when he is taken from there', () => {
        const gone = new Scene();
        const steps = gone.climb(BARN);
        run(steps, 60);
        gone.scenery = undefined;
        expect(run(steps)).toBe(false);

        const taken = new Scene();
        const others = taken.climb(BARN);
        run(others, 60);
        taken.body.comeForward();
        taken.outing.follow();
        expect(run(others)).toBe(false);
    });

    it('goes on to the next one from there, and to no other', () => {
        const scene = Scene.on(CART);
        scene.outing.stay();
        const steps = scene.climb(LAST);
        expect(run(steps, 1)).toBe('going');
        expect(scene.outing.seated).toBe(false);
        expect(scene.outing.roof?.roof).toBe(LAST);
        expect(scene.outing.roof?.part).toBeGreaterThan(5);
        expect(run(steps)).toBe(true);
        expect(scene.outing.roof).toEqual({ roof: LAST, part: 7 });

        const barn = Scene.on(BARN);
        expect(run(barn.climb(LAST))).toBe(false);
        expect(barn.outing.roof).toEqual({ roof: BARN, part: 3 });
    });

    it('and back is over on the road', () => {
        const scene = Scene.on(BARN);
        expect(run(scene.climb(BARN, 0))).toBe(true);
        expect(scene.outing.away).toBe(false);
        expect(scene.body.away).toBe(false);
    });

    it('is over when he is put on another way there, but not his way back', () => {
        for (const [from, part, comes] of [
            [3, 4, false],
            [4, 0, true],
        ] as const) {
            const scene = Scene.on(BARN);
            expect(run(scene.climb(BARN, from))).toBe(true);
            const steps = scene.climb(BARN, part);
            expect(run(steps, 2)).toBe('going');
            const all = [{ ...byPipe, by: 'barn 2' }];
            scene.scenery = {
                names: [],
                roofs: { ...ROOFS, all },
                scale: 1,
                place: (): undefined => undefined,
                hiddenAt: (): [] => [],
            };
            scene.outing.follow();
            const there = scene.outing.roof;
            expect(there?.roof).toBe('barn by barn 2');
            expect(run(steps, 5)).toBe(comes ? 'going' : false);
            expect(scene.outing.roof?.part === there?.part).toBe(!comes);
            expect(run(steps)).toBe(comes || undefined);
            expect(scene.outing.away).toBe(!comes);
        }
    });

    it('is left by where he came from, in another picture with his way too', () => {
        const scene = Scene.on(BARN);
        scene.scenery = {
            names: [],
            roofs: { ...ROOFS, all: [...ROOFS.all].reverse() },
            scale: 1,
            place: (): undefined => undefined,
            hiddenAt: (): [] => [],
        };
        scene.outing.follow();
        expect(run(scene.climb(BARN, 0))).toBe(true);
        expect(scene.body.position.x).toBeCloseTo(200);
    });

    it('is no rest any more once he moves on it', () => {
        const scene = Scene.on(BARN);
        scene.outing.stay();
        run(scene.climb(BARN, 2), 2);
        expect(scene.outing.seated).toBe(false);
    });

    it('is not down while a bomb burns, unless he is there already', () => {
        const scene = Scene.on(BARN);
        scene.bombs.push('bomb');
        expect(run(scene.climb(BARN, 3))).toBe(true);
        const steps = scene.climb(BARN, 2);
        expect(run(steps, 100)).toBe('going');
        expect(scene.outing.roof?.part).toBe(3);
        scene.bombs.pop();
        expect(run(steps)).toBe(true);
        expect(scene.outing.roof?.part).toBe(2);
    });
});

describe('the leap from a roof to the page', () => {
    it.each([
        ['to his left', -60, 'left'],
        ['straight up', 0, 'right'],
        ['to his right', 60, 'right'],
    ])('is his way there: %s', (_, aside, facing) => {
        const scene = Scene.on(BARN);
        scene.stance.facing = facing === 'left' ? 'right' : 'left';
        scene.outing.stay();
        const { x } = scene.body.position;
        const steps = scene.leap(x + aside);
        expect(run(steps, 5)).toBe('going');
        expect(scene.stance.facing).toBe(facing);
        // In the air, he is on no roof, nor at rest.
        expect(scene.outing.roof).toBeUndefined();
        expect(scene.outing.seated).toBe(false);
        expect(scene.outing.away).toBe(true);

        expect(run(steps)).toBe(true);
        expect(scene.outing.away).toBe(false);
        expect(scene.body.away).toBe(false);
        expect(scene.body.position.x).toBeCloseTo(x + aside, 0);
    });

    it('is none from the road, from the middle of a way or too far', () => {
        const scene = new Scene();
        expect(run(scene.leap(200))).toBe(false);
        run(scene.climb(BARN, 2));
        expect(run(scene.leap(400))).toBe(false);
        expect(scene.outing.roof).toEqual({ roof: BARN, part: 2 });
        expect(run(Scene.on(BARN).leap(400, -2000))).toBe(false);
    });

    it('waits for a bomb to go off, unless he is taken meanwhile', () => {
        const scene = Scene.on(BARN);
        scene.bombs.push('bomb');
        const { x } = scene.body.position;
        const steps = scene.leap(x);
        expect(run(steps, 100)).toBe('going');
        expect(scene.outing.roof).toEqual({ roof: BARN, part: 3 });
        scene.bombs.pop();
        expect(run(steps)).toBe(true);

        const taken = Scene.on(BARN);
        taken.bombs.push('bomb');
        const others = taken.leap(x);
        run(others, 10);
        taken.body.comeForward();
        taken.outing.follow();
        expect(run(others)).toBe(false);
        expect(taken.outing.away).toBe(false);
    });

    it('is over on a page measured again, in the air or before', () => {
        const waits = Scene.on(BARN);
        waits.bombs.push('bomb');
        const { x } = waits.body.position;
        const never = waits.leap(x);
        run(never, 10);
        waits.remeasure();
        waits.bombs.pop();
        expect(run(never)).toBe(false);
        // On the roof still, which is in the new page too.
        expect(waits.outing.roof).toEqual({ roof: BARN, part: 3 });

        const leaps = Scene.on(BARN);
        const steps = leaps.leap(x);
        run(steps, 5);
        leaps.remeasure();
        expect(leaps.outing.away).toBe(false);
        expect(run(steps)).toBe(false);
    });

    it('fails when he is taken in the air', () => {
        const scene = Scene.on(BARN);
        const steps = scene.leap(scene.body.position.x);
        run(steps, 5);
        scene.body.comeForward();
        scene.outing.follow();
        expect(run(steps)).toBe(false);
    });

    it('has no way back: he falls from where he is', () => {
        const scene = Scene.on(BARN);
        run(scene.leap(scene.body.position.x), 5);
        const back = scene.outing.comeBack(scene.context);
        expect(back.next().done).toBe(true);
        expect(scene.outing.away).toBe(false);
        expect(scene.body.away).toBe(false);
    });
});

describe('on a page twice as big, for one twice as big', () => {
    it('is the same way, twice as far, and as big for his size', () => {
        const [his, other] = [new Scene(), new Scene(2)];
        const steps = [his, other].map((scene) => scene.climb(BARN)) as [
            Steps,
            Steps,
        ];
        for (let done = false; !done;) {
            const [one, two] = steps.map((each) => each.next()) as [
                IteratorResult<unknown>,
                IteratorResult<unknown>,
            ];
            expect(two.done).toBe(one.done);
            expect(other.body.position.x).toBeCloseTo(2 * his.body.position.x);
            expect(other.body.position.y).toBeCloseTo(2 * his.body.position.y);
            expect(other.body.size).toBeCloseTo(his.body.size);
            done = one.done === true;
        }
        expect(other.outing.roof).toEqual({ roof: BARN, part: 3 });
        expect(other.body.drawn).toBeCloseTo(4 / 3);
    });

    it('is as big as the picture says until he is measured again', () => {
        const scene = Scene.on(BARN);
        const { x } = scene.body.position;
        scene.scenery = scene.scenery && { ...scene.scenery, scale: 1.5 };
        scene.outing.follow();
        expect(scene.body.position.x).toBeCloseTo(1.5 * x);
        expect(scene.body.drawn).toBeCloseTo(1);
    });

    it('leaps out to where he was going while the page takes its new size', () => {
        const [as, resized] = [Scene.on(BARN), Scene.on(BARN)];
        const { x } = as.body.position;
        const [his, other] = [as, resized].map((scene) => {
            const steps = scene.leap(x + 40);
            run(steps, 5);
            return steps;
        }) as [Steps, Steps];
        resized.scenery = resized.scenery && {
            ...resized.scenery,
            scale: 1.5,
        };
        for (const scene of [as, resized]) {
            scene.outing.follow();
        }
        his.next();
        other.next();
        expect(resized.body.position).toEqual(as.body.position);
        expect(resized.body.size).toBe(as.body.size);
        run(other);
        expect(resized.body.position.x).toBeCloseTo(x + 40, 0);
    });

    it('starts from where he left the road', () => {
        const scene = new Scene(2);
        scene.body = new MonkeyBody(430, 1400, 2);
        run(scene.climb(BARN), 1);
        expect(scene.body.position.x - 430).toBeLessThan(10);
    });
});
