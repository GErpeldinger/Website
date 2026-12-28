import { describe, expect, it } from 'vitest';
import {
    deliveredAt,
    deliveryTime,
    type Delivery,
} from '../../../../assets/game/physics/delivery';
import { hopAt, hopTime } from '../../../../assets/game/physics/hop';
import { rollAt, rollTime } from '../../../../assets/game/physics/roll';
import type { DeliveryPath } from '../../../../assets/game/ports/monkey';

const delivery = (
    path: DeliveryPath,
    over: Partial<Delivery> = {},
): Delivery => ({
    from: { x: 100, y: 600, angle: 0 },
    home: { x: 500, y: 200 },
    path,
    radius: 50,
    foot: 650,
    ...over,
});
const TURN = 2 * Math.PI;

describe('a piece sent home', () => {
    it.each<DeliveryPath>(['arc', 'disc', 'straight', 'roll', 'hop'])(
        'leaves from where it lies and ends exactly at home, upright (%s)',
        (path) => {
            const sent = delivery(path, {
                from: { x: 100, y: 600, angle: 2 },
            });
            const time = deliveryTime(sent);

            const start = deliveredAt(sent, 0);
            expect(start.x).toBe(100);
            expect(start.y).toBeCloseTo(600, 6);
            // The same way up as it lay, whole turns apart.
            expect(Math.cos(start.angle)).toBeCloseTo(Math.cos(2), 6);
            expect(Math.sin(start.angle)).toBeCloseTo(Math.sin(2), 6);
            expect(deliveredAt(sent, time)).toEqual({
                x: 500,
                y: 200,
                angle: 0,
            });
            expect(deliveredAt(sent, time + 1000)).toEqual({
                x: 500,
                y: 200,
                angle: 0,
            });
            const last = deliveredAt(sent, time - 0.001);
            expect(last.x).toBeCloseTo(500, 1);
            expect(last.y).toBeCloseTo(200, 1);
            expect(last.angle).toBeCloseTo(0, 2);
        },
    );

    it.each<DeliveryPath>(['arc', 'disc', 'straight', 'roll'])(
        'ends tilted when told so, all of it by then (%s)',
        (path) => {
            const sent = delivery(path);
            const tilted = { ...sent, lean: 0.4 };
            const time = deliveryTime(sent);

            expect(deliveryTime(tilted)).toBe(time);
            expect(deliveredAt(tilted, 0)).toEqual(deliveredAt(sent, 0));
            const { x, angle } = deliveredAt(sent, time / 2);
            const part = (x - 100) / 400;
            expect(deliveredAt(tilted, time / 2).angle).toBeCloseTo(
                angle + 0.4 * part,
                6,
            );
            expect(deliveredAt(tilted, time)).toEqual({
                x: 500,
                y: 200,
                angle: 0.4,
            });
        },
    );

    it('is exactly at home once its time is up', () => {
        const sent = {
            ...delivery('straight'),
            from: { x: 0.7, y: 0.7, angle: 0 },
            home: { x: 0.1, y: 0.1 },
        };

        expect(deliveredAt(sent, deliveryTime(sent))).toEqual({
            x: 0.1,
            y: 0.1,
            angle: 0,
        });
    });

    it('hops home from its feet, upright before it goes anywhere', () => {
        const from = { x: 100, y: 630, angle: -1.2 };
        const sent = delivery('hop', { from });
        const trip = { from, home: sent.home, stood: 600 };

        expect(deliveryTime(sent)).toBe(hopTime(trip));
        for (const ms of [0, 100, 300, 900]) {
            const { part, y, upright } = hopAt(trip, ms);
            const at = deliveredAt(sent, ms);

            expect(at.x).toBeCloseTo(100 + 400 * part, 6);
            expect(at.y).toBe(y);
            expect(at.angle).toBeCloseTo(-1.2 * (1 - upright), 6);
        }
    });

    it('covers the distance across at a constant speed', () => {
        const sent = delivery('arc');

        expect(deliveredAt(sent, deliveryTime(sent) / 4).x).toBeCloseTo(200, 6);
    });
});

describe('an arc', () => {
    it('falls into place from 40 px over the higher end, faster than the page’s gravity', () => {
        const sent = delivery('arc');
        const up = Math.sqrt((2 * 440) / 0.0015);
        const down = Math.sqrt((2 * 40) / 0.0015);

        expect(deliveryTime(sent)).toBeCloseTo(up + down, 6);
        expect(deliveredAt(sent, up).y).toBeCloseTo(160, 6);
        expect(deliveredAt(sent, up - 100).y).toBeCloseTo(167.5, 6);
        expect(deliveredAt(sent, up + 100).y).toBeCloseTo(167.5, 6);
    });

    it('goes over its start when home is lower', () => {
        const sent = delivery('arc', {
            from: { x: 100, y: 200, angle: 0 },
            home: { x: 500, y: 600 },
        });

        expect(deliveredAt(sent, Math.sqrt(80 / 0.0015)).y).toBeCloseTo(160, 6);
    });
});

it('throws a dart straight, turning once, at 1500 px per second, for 200 to 800 ms', () => {
    const dart = (x: number): Delivery => ({
        ...delivery('straight', { home: { x: 100 + x, y: 600 }, lean: 0.5 }),
        path: 'dart',
    });

    expect(deliveryTime(dart(600))).toBeCloseTo(400);
    expect(deliveryTime(dart(150))).toBe(200);
    expect(deliveryTime(dart(3000))).toBe(800);
    const half = deliveredAt(dart(600), 200);
    expect(half.x).toBeCloseTo(400);
    expect(half.y).toBe(600);
    expect(half.angle).toBeCloseTo(-Math.PI + 0.25);
    expect(deliveredAt(dart(600), 400).angle).toBe(0.5);
});

describe('a disc', () => {
    const across = (x: number): Delivery =>
        delivery('disc', {
            from: { x: 0, y: 300, angle: 0 },
            home: { x, y: 300 },
        });

    it('flies at 840 px per second, for 350 to 900 ms', () => {
        expect(deliveryTime(across(420))).toBeCloseTo(500, 6);
        expect(deliveryTime(across(100))).toBe(350);
        expect(deliveryTime(across(2000))).toBe(900);
    });

    it('curves up by 12 % of its way, the most half way', () => {
        expect(deliveredAt(across(420), 250).y).toBeCloseTo(300 - 50.4, 6);
        expect(deliveredAt(across(420), 125).y).toBeCloseTo(
            300 - 50.4 * Math.SQRT1_2,
            6,
        );
    });
});

describe('a push in zero gravity', () => {
    it('goes straight at 600 px per second, for 400 to 1500 ms', () => {
        const across = (x: number): Delivery =>
            delivery('straight', {
                from: { x: 50, y: 0, angle: 0 },
                home: { x: 50 + x, y: x / 2 },
            });

        expect(deliveryTime(across(400))).toBeCloseTo(
            Math.hypot(400, 200) / 0.6,
            6,
        );
        expect(deliveryTime(across(10))).toBe(400);
        expect(deliveryTime(across(5000))).toBe(1500);
        const half = deliveredAt(across(400), deliveryTime(across(400)) / 2);
        expect(half.x).toBeCloseTo(250, 6);
        expect(half.y).toBeCloseTo(100, 6);
    });
});

describe('a roll', () => {
    it('stays on the floor, then goes up in an arc', () => {
        const sent = delivery('roll');
        const time = deliveryTime(sent);

        expect(time).toBeCloseTo(rollTime(sent.from, sent.home), 6);
        for (const part of [0.1, 0.8]) {
            const ms = time * part;
            const at = rollAt(sent.from, sent.home, ms);
            expect(deliveredAt(sent, ms).y).toBeCloseTo(at.y, 6);
            expect(deliveredAt(sent, ms).x).toBeCloseTo(100 + 400 * at.part, 6);
        }
    });

    it('turns as its size says, the way it goes, and ends upright', () => {
        // 400 px on a radius of 32 is 1.99 turns.
        const right = delivery('roll', { radius: 32 });
        const left = delivery('roll', {
            radius: 32,
            home: { x: -300, y: 200 },
        });

        expect(deliveredAt(right, 0).angle).toBeCloseTo(-2 * TURN, 6);
        expect(deliveredAt(left, 0).angle).toBeCloseTo(2 * TURN, 6);
    });

    it('counts how it leans already, the way it goes', () => {
        // 1.6 turns to go: a lean of 0.2 the way it goes makes it two.
        const roll = (homeX: number, turns: number): number =>
            deliveredAt(
                delivery('roll', {
                    radius: 400 / (1.6 * TURN),
                    from: { x: 100, y: 600, angle: turns * TURN },
                    home: { x: homeX, y: 200 },
                }),
                0,
            ).angle / TURN;

        expect(roll(500, 0.2)).toBeCloseTo(-1.8, 6);
        expect(roll(500, -0.2)).toBeCloseTo(-1.2, 6);
        expect(roll(-300, 0.2)).toBeCloseTo(1.2, 6);
        expect(roll(-300, -0.2)).toBeCloseTo(1.8, 6);
    });
});

describe('its spin', () => {
    it.each<[DeliveryPath, number]>([
        ['arc', 1],
        ['disc', 2],
        ['straight', 0],
    ])('is in whole turns, the way it goes (%s: %d)', (path, turns) => {
        const right = delivery(path);
        const left = delivery(path, { home: { x: -300, y: 200 } });

        expect(deliveredAt(right, 0).angle).toBeCloseTo(-turns * TURN, 6);
        expect(deliveredAt(left, 0).angle).toBeCloseTo(turns * TURN, 6);
        expect(deliveredAt(right, deliveryTime(right) / 2).angle).toBeCloseTo(
            (-turns * TURN) / 2,
            6,
        );
    });

    it('turns to the right when home is straight above', () => {
        const sent = delivery('arc', { home: { x: 100, y: 200 } });

        expect(deliveredAt(sent, 0).angle).toBeCloseTo(-TURN, 6);
    });

    it('takes the short way back upright, however often it had turned', () => {
        const sent = delivery('straight', {
            from: { x: 100, y: 600, angle: 3 * TURN - 0.5 },
        });

        expect(deliveredAt(sent, 0).angle).toBeCloseTo(-0.5, 6);
    });
});
