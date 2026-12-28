import { describe, expect, it } from 'vitest';
import { STEP } from '../../../../assets/game/physics/world';
import { MONKEY } from '../../../../assets/game/physics/hand';
import { loosen, put, setup, spec, type Harness } from './motor_fixture';

// Piece 1 is up in the page, and he stands on it.
const up = (over: Parameters<typeof setup>[0] = {}): Harness => {
    const harness = setup({ specs: [spec(1, 500, 300)], ...over });
    put(harness.monkey, { x: 500, y: 244 });
    harness.frame(20);
    expect(harness.monkey.grounded).toBe(true);
    expect(harness.monkey.onFloor).toBe(false);
    return harness;
};

const frames = (ms: number): number => Math.round(ms / STEP);

describe('a hang', () => {
    it('goes down in front, hangs by his hands for as long as asked, then drops', () => {
        const harness = up();
        const { world, monkey, ask, frame, until, last } = harness;
        const { outcomes } = ask({ type: 'hang', ms: 500 });
        until(() => world.hang === 'hanging', 60);
        expect(last().pose).toBe('hang');
        expect(last().gait).toBeUndefined();

        frame(frames(500) - 1);
        expect(outcomes).toEqual([]);
        expect(last().pose).toBe('hang');
        frame(3);
        expect(outcomes).toEqual(['done']);
        expect(last().pose).not.toBe('hang');

        until(() => monkey.onFloor && monkey.grounded, 120);
        expect(monkey.onFloor).toBe(true);
    });

    it('fails from the floor, where there is no edge on his way', () => {
        const { carryOut } = setup({ specs: [spec(1, 500, 300)] });
        expect(carryOut({ type: 'hang', ms: 500 }, 5)).toEqual(['failed']);
    });

    it('fails with his hands full', () => {
        const { world, monkey, carryOut } = setup({
            specs: [spec(1, 500, 300), spec(2, 600, 680)],
            loose: [2],
            monkeyAt: 530,
        });
        expect(carryOut({ type: 'carry', piece: 2 })).toEqual(['done']);
        put(monkey, { x: 500, y: 324 });
        expect(carryOut({ type: 'hang', ms: 500 }, 2)).toEqual(['failed']);
        expect(world.hang).toBe('failed');
        expect(monkey.hanging).toBe(false);
    });

    it('fails in the visitor’s hand, and leaves him there', () => {
        const { world, monkey, ask, frame } = up();
        const { outcomes } = ask({ type: 'hang', ms: 5000 });
        frame(2);
        world.grab(MONKEY, monkey.position);
        frame();
        expect(outcomes).toEqual(['failed']);
        expect(ask({ type: 'hang', ms: 500 }).outcomes).toEqual(['failed']);
        expect(world.hang).toBe('failed');
    });

    it('fails while he flies', () => {
        const { world, monkey, ask, frame } = up();
        monkey.fly({ x: 800, y: 200 });
        const { outcomes } = ask({ type: 'hang', ms: 500 });
        frame();
        expect(outcomes).toEqual(['failed']);
        expect(world.hang).toBe('failed');
        expect(monkey.flying).toBe(true);
    });

    it('fails when the page is measured again under his hands', () => {
        const harness = up();
        const { outcomes } = harness.ask({ type: 'hang', ms: 5000 });
        harness.frame(40);
        expect(harness.world.hang).toBe('hanging');
        harness.rebuild();
        harness.frame();
        expect(outcomes).toEqual(['failed']);
    });

    it('goes down with a piece that comes loose, which is not letting go by himself', () => {
        const { world, monkey, ask, frame, until } = up();
        const { outcomes } = ask({ type: 'hang', ms: 5000 });
        frame(40);
        loosen(world, 1);
        until(() => outcomes.length > 0, 120);
        expect(outcomes).toEqual(['failed']);
        until(() => monkey.grounded && monkey.onFloor, 120);
        expect(monkey.onFloor).toBe(true);
    });

    it('opens his hands when it is cut short', () => {
        const { world, monkey, ask, frame } = up();
        const { task } = ask({ type: 'hang', ms: 5000 });
        frame(40);
        task.cancel();
        expect(world.hang).toBe('done');
        expect(monkey.hanging).toBe(false);
    });
});
