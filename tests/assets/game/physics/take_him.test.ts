import { describe, expect, it } from 'vitest';
import { MONKEY } from '../../../../assets/game/physics/hand';
import type { Point } from '../../../../assets/game/events/game_events';
import {
    put,
    setup,
    spec,
    withMonkey,
    type MonkeyHarness,
} from './world_fixture';

// Taken by his middle in the air, over a block or far from it, and let go of at that speed.
const letGo = (velocity: Point, at: Point): MonkeyHarness => {
    const harness = withMonkey({ specs: [spec(1, 500, 300)] });
    const { world, monkey } = harness;
    put(monkey, at);
    expect(world.grab(MONKEY, at)).toBe(true);
    world.release(velocity);
    return harness;
};
const NEAR = { x: 500, y: 340 };
const FAR = { x: 200, y: 400 };

describe('the visitor’s hand on him', () => {
    it('takes him by a point, and says so', () => {
        const { events } = letGo({ x: 0, y: 0 }, FAR);
        expect(events('monkey.grabbed')).toEqual([{ at: FAR }]);
    });

    it('takes nobody where he isn’t, nor him in his flight', () => {
        expect(setup().world.grab(MONKEY, FAR)).toBe(false);
        const { world, monkey, events } = withMonkey();
        monkey.fly({ x: 800, y: 200 });
        expect(world.grab(MONKEY, monkey.position)).toBe(false);
        expect(events('monkey.grabbed')).toEqual([]);
    });

    it('brings him back from the background', () => {
        const { world, monkey } = withMonkey();
        monkey.recede({ x: 500, y: 600 }, 0.5);
        world.grab(MONKEY, monkey.position);
        expect(monkey.away).toBe(false);
    });

    it('puts him down, or throws him, no faster than 26', () => {
        const down = letGo({ x: 1, y: 0 }, FAR);
        expect(down.events('monkey.dropped')).toHaveLength(1);
        expect(down.events('monkey.thrown')).toEqual([]);
        const thrown = letGo({ x: 40, y: 0 }, FAR);
        expect(thrown.events('monkey.dropped')).toEqual([]);
        expect(thrown.events('monkey.thrown')).toEqual([{ speed: 26 }]);
    });

    it('throws him no more slowly than his hands can catch, near something to hold', () => {
        const by = (speed: number, at: Point): number =>
            letGo({ x: speed, y: 0 }, at).events('monkey.thrown').length;
        const slowest = Array.from({ length: 27 }, (_, x) => x).find(
            (speed) => by(speed, FAR) > 0,
        );
        expect(slowest).toBeDefined();
        expect(by(slowest ?? 0, NEAR)).toBe(0);
        expect(by(26, NEAR)).toBe(1);
    });
});
