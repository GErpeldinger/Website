import { describe, expect, it, vi } from 'vitest';
import type { Roofs } from '../../../../assets/game/ports/scenery';
import { MONKEY } from '../../../../assets/game/physics/hand';
import { CIGARETTE } from '../../../../assets/game/physics/world';
import { byPipe, ROOFS } from '../physics/roofs';
import {
    cigaretteAt,
    put,
    setup,
    spec,
    type Harness,
    underway,
} from './motor_fixture';

// Two lines over one another: he stands on the upper one only.
const wall = [
    spec(1, 500, 520, { width: 200 }),
    spec(2, 500, 460, { width: 200 }),
];
const up = { type: 'go', to: { rest: 'near' } } as const;
const onTheBarn = { type: 'go', to: { rest: { x: 433, y: 400 } } } as const;

// In a picture that a test can change, with what else is on the page.
const inPicture = (
    specs = [spec(1, 900, 300)],
): { harness: Harness; show: (roofs: Roofs) => void } => {
    let backdrop = { roofs: ROOFS, texts: [] };
    const harness = setup({
        specs,
        monkeyAt: 200,
        backdrop: () => backdrop,
    });
    return {
        harness,
        show: (roofs): void => {
            backdrop = { roofs, texts: [] };
        },
    };
};

describe('a climb on a page that is measured again', () => {
    const type = ({ world }: Harness): string | undefined =>
        world.climb.shown?.pose;

    it.each<[string, (harness: Harness) => boolean]>([
        [
            'a leap',
            (him): boolean => type(him) === 'climb' && !him.world.holdAt,
        ],
        [
            'a reach',
            (him): boolean =>
                him.world.holdAt !== undefined &&
                him.world.climb.state === 'climbing',
        ],
    ])('is over in the middle of %s', (_, when) => {
        const { harness, outcomes } = underway(
            setup({ specs: wall, monkeyAt: 480 }),
            up,
        );
        harness.until(() => when(harness), 600);
        harness.frame(2);
        expect(harness.world.climb.state).toBe('climbing');
        harness.rebuild();
        harness.frame(2);
        expect(outcomes).toEqual(['failed']);
        expect(harness.motor.busy).toBe(false);
    });

    it('is over as he leaps out of the picture', () => {
        const { harness } = inPicture([spec(1, 480, 330, { width: 120 })]);
        const { motor, monkey } = harness;
        expect(harness.carryOut(onTheBarn, 3000)).toEqual(['done']);
        const { outcomes } = harness.ask({
            type: 'go',
            to: { rest: { x: 480, y: 310 } },
        });
        harness.until(() => harness.last().pose === 'climb', 600);
        expect(motor.away).toBe(true);
        expect(monkey.away).toBe(true);
        harness.rebuild();
        harness.frame(2);
        expect(outcomes).toEqual(['failed']);
        expect(motor.busy).toBe(false);
        expect(motor.away).toBe(false);
        expect(harness.monkey.onFloor).toBe(true);
    });

    it('is over as he gets up on a roof for that leap: he stays there', () => {
        const { harness } = inPicture([spec(1, 480, 330, { width: 120 })]);
        const { motor } = harness;
        expect(harness.carryOut(onTheBarn, 3000)).toEqual(['done']);
        const { x, y } = harness.monkey.position;
        const { outcomes } = harness.ask({
            type: 'go',
            to: { rest: { x: 480, y: 310 } },
        });
        harness.frame(5);
        harness.rebuild();
        harness.frame(60);
        expect(outcomes).toEqual(['failed']);
        expect(motor.onRoof).toBe(true);
        expect(harness.monkey.position.x).toBeCloseTo(x, 0);
        expect(harness.monkey.position.y).toBeCloseTo(y, 0);
    });
});

describe('a roof in a picture that changes', () => {
    const sitting = (): ReturnType<typeof inPicture> => {
        const scene = inPicture();
        expect(scene.harness.carryOut(onTheBarn, 3000)).toEqual(['done']);
        scene.harness.frame(2);
        expect(scene.harness.motor.onRoof).toBe(true);
        return scene;
    };

    it('keeps him where he sits when other ways come before his', () => {
        const { harness, show } = sitting();
        const { x, y } = harness.monkey.position;
        show({ ...ROOFS, all: [...ROOFS.all].reverse() });
        harness.frame(5);
        expect(harness.motor.onRoof).toBe(true);
        expect(harness.monkey.position.x).toBeCloseTo(x, 0);
        expect(harness.monkey.position.y).toBeCloseTo(y, 0);
    });

    it('keeps him where he sits when only his way there is gone', () => {
        const { harness, show } = sitting();
        const { x, y } = harness.monkey.position;
        show({ ...ROOFS, all: [{ ...byPipe, by: 'barn 2' }] });
        harness.frame(5);
        expect(harness.motor.onRoof).toBe(true);
        expect(harness.monkey.position.x).toBeCloseTo(x, 0);
        expect(harness.monkey.position.y).toBeCloseTo(y, 0);
        harness.rebuild();
        harness.frame(5);
        expect(harness.motor.onRoof).toBe(true);
        expect(harness.monkey.position.x).toBeCloseTo(x, 0);
    });

    it('lets go of him when it is gone itself', () => {
        const { harness, show } = sitting();
        show({ ...ROOFS, all: ROOFS.all.slice(1) });
        harness.frame(2);
        expect(harness.motor.away).toBe(false);
    });
});

describe('a climb down from a roof', () => {
    it('is no rest: cut on the way, he comes back to the road', () => {
        const { harness } = inPicture();
        const { motor } = harness;
        expect(harness.carryOut(onTheBarn, 3000)).toEqual(['done']);
        const { task } = harness.ask({
            type: 'go',
            to: { rest: { x: 900, y: 280 } },
        });
        harness.until(() => harness.last().pose === 'shin', 600);
        expect(motor.seated).toBe(false);
        task.cancel();
        harness.until(() => !motor.away, 1200);
        expect(motor.away).toBe(false);
    });
});

describe('a walk on his way', () => {
    it('is over once the visitor has taken him: put down, he stays there', () => {
        const { harness, outcomes } = underway(
            setup({ specs: wall, monkeyAt: 100 }),
            up,
            30,
        );
        const { world, monkey } = harness;
        world.grab(MONKEY, monkey.position);
        harness.frame(2);
        expect(outcomes).toEqual(['failed']);
        world.release({ x: 0, y: 0 });
        harness.frame(60);
        const { x } = monkey.position;
        harness.frame(60);
        expect(monkey.position.x).toBeCloseTo(x, 1);
        expect(monkey.destination).toBeUndefined();
    });
});

describe('a cigarette taken away for the third time', () => {
    it('has him do nothing more once what he did is cut', () => {
        const harness = setup({ specs: wall, monkeyAt: 480 });
        const { world, events, monkey } = harness;
        harness.frame(30);
        world.loseCigarette(1, 'hit');
        harness.frame(60);
        const take = (at: { x: number; y: number }): void => {
            world.grab(CIGARETTE, cigaretteAt(world));
            world.drag(at);
            harness.frame(60);
        };
        take({ x: 500, y: 430 });
        world.release({ x: 0, y: 0 });
        harness.until(() => world.quarry.lies !== undefined, 600);
        expect(world.quarry.isUp).toBe(true);
        world.quarry.miss();
        world.quarry.miss();
        put(monkey, { x: 480, y: 665 });
        harness.frame(5);
        const { task, outcomes } = harness.ask({
            type: 'go',
            to: 'cigarette',
            pace: 'run',
        });
        let heard = 0;
        events.on('cig.withheld', () => {
            heard++;
            task.cancel();
        });
        harness.until(() => world.climb.state === 'climbing', 600);
        // It lies elsewhere by the time this move is over.
        vi.spyOn(world.quarry, 'lies', 'get').mockReturnValue({
            x: 560,
            y: 430,
        });
        harness.until(() => heard > 0, 300);
        expect(heard).toBe(1);
        expect(world.climb.state).not.toBe('climbing');
        harness.frame(3);
        expect(world.climb.state).not.toBe('climbing');
        expect(outcomes).toEqual([]);
    });
});
