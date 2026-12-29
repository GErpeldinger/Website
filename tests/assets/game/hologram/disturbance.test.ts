import { describe, expect, it } from 'vitest';
import {
    Disturbance,
    knockOf,
    type Knock,
} from '../../../../assets/game/hologram/disturbance';
import { HOUSE } from '../../../../assets/game/projection/house';
import { viewOf } from '../../../../assets/game/projection/view';

const view = viewOf({ width: 1440, height: 900, ground: 808 }, HOUSE);
const [x, y] = view.lens;

describe('knockOf', () => {
    it('tears the picture more, the nearer the blast to the middle of the beam', () => {
        const foot = { x: view.center, y: view.base };
        expect(knockOf(view, foot).tear).toBeCloseTo(1);
        expect(knockOf(view, { x, y }).tear).toBeCloseTo(1);
        // Half a page aside, or more.
        expect(knockOf(view, { ...foot, x: view.center + 760 }).tear).toBe(0.4);
        expect(knockOf(view, { x: x - 360, y }).tear).toBeCloseTo(0.7);
        // Over the drone, and under the picture.
        expect(knockOf(view, { x, y: y - 360 }).tear).toBeCloseTo(0.7);
        const under = { x: view.center, y: view.base + 360 };
        expect(knockOf(view, under).tear).toBeCloseTo(0.7);
        const beside = (view.center + x) / 2;
        const middle = { x: beside, y: (view.base + y) / 2 };
        expect(knockOf(view, middle).tear).toBeCloseTo(1);
    });

    it('throws the drone away from the blast, further when it is near', () => {
        const { size } = view.drone;
        const near = knockOf(view, { x: x - 10, y }).push;
        expect(near.x).toBeCloseTo(
            size * (0.06 + 0.2 * (1 - 10 / view.base) ** 2),
        );
        expect(near.y).toBeCloseTo(0);
        const far = knockOf(view, { x, y: y + 2 * view.base }).push;
        expect(far.x).toBeCloseTo(0);
        expect(far.y).toBeCloseTo(-size * 0.06);
        const aslant = knockOf(view, { x: x + 300, y: y + 400 }).push;
        expect(Math.hypot(aslant.x, aslant.y)).toBeCloseTo(
            size * (0.06 + 0.2 * (1 - 500 / view.base) ** 2),
        );
        expect(aslant.x / aslant.y).toBeCloseTo(300 / 400);
        // On the drone itself, no way is away.
        expect(knockOf(view, { x, y }).push).toEqual({ x: 0, y: 0 });
    });
});

it('tears and throws less for what is weaker than a bomb', () => {
    const at = { x: x + 300, y: y + 400 };
    const bomb = knockOf(view, at);
    const jet = knockOf(view, at, 0.5);

    expect(jet.tear).toBeCloseTo(bomb.tear / 2);
    expect(jet.push.x).toBeCloseTo(bomb.push.x / 2);
    expect(jet.push.y).toBeCloseTo(bomb.push.y / 2);
});

const knock = (tear: number, push = { x: 10, y: -20 }): Knock => ({
    tear,
    push,
});

describe('Disturbance', () => {
    it('is nothing before the first blast', () => {
        const calm = new Disturbance();
        expect(calm.isOver(0)).toBe(true);
        expect(calm.tear(0)[0]).toBe(0);
        expect(calm.sway(0)).toEqual({ x: 0, y: 0 });
    });

    it('tears the picture at once, then less and less, for 0.7 s', () => {
        const disturbance = new Disturbance();
        disturbance.hit(5000, knock(0.8));
        const much = [0, 350, 699, 700, 800].map(
            (after) => disturbance.tear(5000 + after)[0],
        );
        expect(much).toEqual([
            0.8,
            expect.closeTo(0.6),
            expect.closeTo(0.002, 2),
            0,
            0,
        ]);
    });

    it('tears it another way every 340 ms', () => {
        const disturbance = new Disturbance();
        disturbance.hit(5020, knock(1));
        const ways = [0, 339, 340, 679, 680].map(
            (after) => disturbance.tear(5020 + after)[1],
        );
        expect(ways).toEqual([20, 20, 21, 21, 22]);
    });

    it('sways the drone back and forth, from its place and back to it', () => {
        const disturbance = new Disturbance();
        disturbance.hit(5000, knock(1));
        expect(disturbance.sway(5000).x).toBe(0);
        const first = disturbance.sway(5075);
        expect(first.x).toBeCloseTo(10 * (11 / 12) ** 2);
        expect(first.y).toBeCloseTo(-20 * (11 / 12) ** 2);
        const back = disturbance.sway(5225);
        expect(back.x).toBeCloseTo(-10 * 0.75 ** 2);
        expect(disturbance.sway(5900).x).toBeCloseTo(0);
        expect(disturbance.sway(9000).x).toBeCloseTo(0);
        expect(disturbance.isOver(5899)).toBe(false);
        expect(disturbance.isOver(5900)).toBe(true);
    });

    it('adds up the throws, and keeps the strongest tear', () => {
        const disturbance = new Disturbance();
        disturbance.hit(5000, knock(0.5));
        disturbance.hit(5000, knock(1, { x: 5, y: 5 }));
        disturbance.hit(5000, knock(0.6, { x: 5, y: 5 }));
        expect(disturbance.tear(5000)[0]).toBe(1);
        expect(disturbance.sway(5075).x).toBeCloseTo(20 * (11 / 12) ** 2);
    });

    it('answers a blast in between at its next change', () => {
        const disturbance = new Disturbance();
        disturbance.hit(5000, knock(0.4));
        disturbance.hit(5010, knock(1));
        expect(disturbance.tear(5339)[0]).toBeLessThan(0.4);
        expect(disturbance.tear(5340)[0]).toBe(1);
        expect(disturbance.isOver(5950)).toBe(false);
        expect(disturbance.isOver(6039)).toBe(false);
        expect(disturbance.isOver(6040)).toBe(true);
        // Long after, a new one starts afresh.
        disturbance.hit(7001, knock(0.7));
        expect(disturbance.tear(7001)).toEqual([0.7, 1]);
    });

    it.each([
        ['together', [0, 0, 0, 0, 0]],
        ['in a row', [0, 90, 210, 400, 777]],
        ['one after the other', [0, 300, 600, 900, 1200]],
        ['as each ends', [0, 900, 1800, 2700, 3600]],
    ])(
        'never flashes more than twice a second: five bombs %s',
        (_how, bombs) => {
            const disturbance = new Disturbance();
            const changes: number[] = [];
            let before = [0, 0];
            for (let now = 0; now < 6000; now += 1) {
                for (const [i, at] of bombs.entries()) {
                    if (at === now) {
                        disturbance.hit(now, knock(0.5 + i / 10));
                    }
                }
                const torn = disturbance.tear(now);
                const [much, way] = torn;
                if (
                    much > 0 &&
                    (much > (before[0] ?? 0) || way !== before[1])
                ) {
                    changes.push(now);
                }
                before = torn;
            }
            expect(changes.length).toBeGreaterThan(1);
            // A flash is a change and the opposite one.
            for (const from of changes) {
                const second = changes.filter(
                    (change) => change >= from && change < from + 1000,
                );
                expect(second.length).toBeLessThanOrEqual(4);
            }
        },
    );
});
