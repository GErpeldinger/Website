import { describe, expect, it } from 'vitest';
import type { Point } from '../../../../assets/game/events/game_events';
import type { Goal, Way } from '../../../../assets/game/physics/climb';
import type { MonkeyBody } from '../../../../assets/game/physics/monkey_body';
import { Quarry } from '../../../../assets/game/physics/quarry';
import { openPage } from './world_fixture';

const setup = (): {
    quarry: Quarry;
    // The world, for a test to change.
    now: {
        at: Point | undefined;
        held: boolean;
        isUp: boolean;
        isTooHigh: boolean;
        version: number;
        seconds: number | undefined;
        him: { onFloor: boolean; grounded: boolean; hanging: boolean };
    };
    asked: Goal[];
    // Whether each of them is at a run: from the road it always is.
    hurried: (boolean | undefined)[];
    step: (count?: number) => void;
    withheld: () => number;
} => {
    const page = openPage();
    const now: ReturnType<typeof setup>['now'] = {
        at: { x: 500, y: 200 },
        held: false,
        isUp: true,
        isTooHigh: false,
        version: 1,
        seconds: 5,
        him: { onFloor: true, grounded: true, hanging: false },
    };
    const asked: Goal[] = [];
    const hurried: (boolean | undefined)[] = [];
    const way = (
        goal: Goal,
        asking?: { hurries?: boolean | undefined },
    ): Way | undefined => {
        asked.push(goal);
        hurried.push(asking?.hurries);
        return now.seconds === undefined
            ? undefined
            : { steps: [], seconds: now.seconds };
    };
    const quarry = new Quarry({
        events: page.bus,
        cigarette: {
            get held(): boolean {
                return now.held;
            },
            get isOutOfArm(): boolean {
                return now.isUp;
            },
            get isTooHigh(): boolean {
                return now.isTooHigh;
            },
            view: (): (Point & { angle: number }) | undefined =>
                now.at && { ...now.at, angle: 0 },
        },
        climb: {
            get version(): number {
                return now.version;
            },
            way,
            wayFrom: (_, goal): Way | undefined => way(goal),
        },
        monkey: (): MonkeyBody =>
            ({ ...now.him, position: { x: 100, y: 665 } }) as MonkeyBody,
    });
    return {
        quarry,
        now,
        asked,
        hurried,
        step: (count = 1): void => {
            for (let i = 0; i < count; i++) {
                quarry.step();
            }
        },
        withheld: () => page.events('cig.withheld').length,
    };
};

describe('where the cigarette lies', () => {
    it('is known once it has stayed there for half a second', () => {
        const { quarry, step } = setup();
        step(30);
        expect(quarry.lies).toBeUndefined();
        step();
        expect(quarry.lies).toMatchObject({ x: 500, y: 200 });
    });

    it('is not known in a hand, nor for as long again once it has gone further', () => {
        const { quarry, now, step } = setup();
        step(31);
        now.at = { x: 540, y: 200 };
        step();
        expect(quarry.lies).toBeDefined();
        now.at = { x: 541, y: 200 };
        step();
        expect(quarry.lies).toBeUndefined();
        step(30);
        expect(quarry.lies).toBeDefined();
        now.held = true;
        expect(quarry.lies).toBeUndefined();
    });
});

describe('out of his reach', () => {
    it('is up there with no way to it, or one that takes too long', () => {
        for (const [seconds, isOut] of [
            [undefined, true],
            [12, false],
            [12.1, true],
        ] as const) {
            const { quarry, now } = setup();
            now.seconds = seconds;
            expect(quarry.isOutOfReach).toBe(isOut);
            now.isUp = false;
            expect(quarry.isOutOfReach).toBe(false);
        }
    });

    it('is a hand higher than he jumps', () => {
        const { quarry, now } = setup();
        now.held = true;
        now.seconds = undefined;
        expect(quarry.isOutOfReach).toBe(false);
        now.isTooHigh = true;
        expect(quarry.isOutOfReach).toBe(true);
    });

    it('is worked out again only as the page changes, twice a second at most', () => {
        const { quarry, now, asked, step } = setup();
        expect(quarry.isOutOfReach).toBe(false);
        now.seconds = undefined;
        step(60);
        expect(quarry.isOutOfReach).toBe(false);
        expect(asked).toHaveLength(1);

        now.version = 2;
        expect(quarry.isOutOfReach).toBe(true);
        now.version = 3;
        now.seconds = 5;
        step(29);
        expect(quarry.isOutOfReach).toBe(true);
        step();
        expect(quarry.isOutOfReach).toBe(false);
    });

    it('is not what he is on his way to, for a second more', () => {
        const { quarry, now, step } = setup();
        expect(quarry.isOutOfReach).toBe(false);
        now.seconds = 13;
        // Between two holds, nothing has changed.
        now.him = { onFloor: false, grounded: false, hanging: false };
        step(60);
        expect(quarry.isOutOfReach).toBe(false);
        now.him.hanging = true;
        expect(quarry.isOutOfReach).toBe(false);
    });

    it('is not worked out in the air, from the road or from up there', () => {
        for (const [onFloor, ways] of [
            [true, [undefined]],
            // The way from the road, and the one from where he hangs, at a run too.
            [false, [undefined, true]],
        ] as const) {
            const { quarry, now, hurried, step } = setup();
            now.him = { onFloor, grounded: onFloor, hanging: !onFloor };
            expect(quarry.isOutOfReach).toBe(false);
            expect(hurried).toEqual(ways);
            now.him = { onFloor: false, grounded: false, hanging: false };
            step(60);
            expect(quarry.isOutOfReach).toBe(false);
            expect(hurried).toEqual(ways);
        }
    });

    it('is not what is nowhere', () => {
        const { quarry, now } = setup();
        now.at = undefined;
        now.seconds = undefined;
        expect(quarry.isOutOfReach).toBe(false);
    });

    it('is what the visitor has taken away from him three times', () => {
        const { quarry, now, step, withheld } = setup();
        quarry.miss();
        quarry.miss();
        expect(quarry.isOutOfReach).toBe(false);
        expect(withheld()).toBe(0);
        quarry.miss();
        expect(quarry.isOutOfReach).toBe(true);
        // Said after the engine's step, not in the middle of what he does.
        expect(withheld()).toBe(0);
        step();
        expect(withheld()).toBe(1);
        quarry.miss();
        step(5);
        expect(withheld()).toBe(1);

        // He has it: all is forgotten.
        now.at = undefined;
        step();
        now.at = { x: 500, y: 200 };
        expect(quarry.isOutOfReach).toBe(false);
        for (let miss = 0; miss < 3; miss++) {
            quarry.miss();
        }
        step();
        expect(withheld()).toBe(2);
    });
});
