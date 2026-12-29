import { describe, expect, it } from 'vitest';
import {
    airlinerFlight,
    jetPass,
    placeOf,
    type Flight,
    type OpenSky,
    type Pass,
} from '../../../../assets/game/sky/flight';

const turns = Array.from({ length: 60 }, (_, turn) => ({ seed: 0.3, turn }));
const flights = (width: number, clear: number): Flight[] =>
    turns.map((turn) => airlinerFlight({ width, clear }, turn));

describe('the flight of an airliner', () => {
    it('is the same each time for a seed and a turn, and another for another', () => {
        const sky = { width: 1280, clear: 77 };
        const flight = airlinerFlight(sky, { seed: 0.3, turn: 4 });

        expect(airlinerFlight(sky, { seed: 0.3, turn: 4 })).toEqual(flight);
        expect(airlinerFlight(sky, { seed: 0.3, turn: 5 })).not.toEqual(flight);
        expect(airlinerFlight(sky, { seed: 0.4, turn: 4 })).not.toEqual(flight);
    });

    it('goes from out of the page to where its trail is out of it, either way', () => {
        const ways = flights(1000, 100).map(({ from, to, size }) => {
            expect(size).toBe(28);
            return [from.x, to.x] as const;
        });

        const rightwards = ways.filter(([x]) => x === -28);
        const leftwards = ways.filter(([x]) => x === 1000);
        expect(rightwards.length).toBeGreaterThan(15);
        expect(leftwards.length).toBeGreaterThan(15);
        expect(rightwards.length + leftwards.length).toBe(ways.length);
        for (const [, to] of rightwards) {
            expect(to).toBeCloseTo(1000 + 28 * 10.4);
        }
        for (const [, to] of leftwards) {
            expect(to).toBeCloseTo(-28 * 11.4);
        }
    });

    it.each([
        { clear: 50, size: 21, high: 5, low: 24 },
        { clear: 100, size: 28, high: 10, low: 62 },
        { clear: 110, size: 28, high: 11, low: 71 },
        { clear: 400, size: 28, high: 11, low: 71 },
    ])(
        'stays over the first text, small when it is high: %o',
        ({ clear, size, high, low }) => {
            const all = flights(1000, clear);
            const heights = all.flatMap(({ from, to }) => [from.y, to.y]);

            expect(all[0]?.size).toBeCloseTo(size);
            expect(Math.min(...heights)).toBeGreaterThanOrEqual(high - 1e-9);
            expect(Math.min(...heights)).toBeLessThan(high + 3);
            expect(Math.max(...heights)).toBeLessThanOrEqual(low + 1e-9);
            expect(Math.max(...heights)).toBeGreaterThan(low - 3);
        },
    );

    it('keeps its least size where there is almost no room, and does not come down for it', () => {
        for (const { from, to, size } of flights(320, 10)) {
            expect(size).toBe(10);
            expect(from.y).toBeCloseTo(-1);
            expect(to.y).toBeCloseTo(-1);
        }
    });

    it('heads where it goes, at the same speed on every page', () => {
        for (const { from, to, course, ms } of [
            ...flights(375, 77),
            ...flights(1280, 77),
        ]) {
            const length = (ms / 1000) * 42;
            const angle = (course * Math.PI) / 180;
            expect(length * Math.cos(angle)).toBeCloseTo(to.x - from.x);
            expect(length * Math.sin(angle)).toBeCloseTo(to.y - from.y);
        }
    });
});

describe('the pass of a jet', () => {
    const page: OpenSky = { width: 1000, clear: 77, top: 0, height: 800 };
    const passes = (over: Partial<OpenSky> = {}): Pass[] =>
        turns.map((turn) => jetPass({ ...page, ...over }, turn));
    const leaders = (over?: Partial<OpenSky>): Flight[] =>
        passes(over).map(({ jets: [leader] }) => leader);

    it('is the same each time for a seed and a turn, and another for another', () => {
        const pass = jetPass(page, { seed: 0.3, turn: 4 });

        expect(jetPass(page, { seed: 0.3, turn: 4 })).toEqual(pass);
        expect(jetPass(page, { seed: 0.3, turn: 5 })).not.toEqual(pass);
        expect(jetPass(page, { seed: 0.4, turn: 4 })).not.toEqual(pass);
    });

    it('crosses from edge to edge and until its wake is gone, either way', () => {
        const ways = leaders().map(({ from, to, size }) => {
            expect(size).toBe(190);
            return [from.x, to.x] as const;
        });

        const rightwards = ways.filter(([x]) => x === -190);
        const leftwards = ways.filter(([x]) => x === 1000);
        expect(rightwards.length).toBeGreaterThan(15);
        expect(leftwards.length).toBeGreaterThan(15);
        expect(rightwards.length + leftwards.length).toBe(ways.length);
        for (const [, to] of rightwards) {
            expect(to).toBe(1000 + 190 * 3);
        }
        for (const [, to] of leftwards) {
            expect(to).toBe(-190 * 4);
        }
    });

    it('climbs from a third of what the visitor sees to its top, wherever the page is scrolled', () => {
        for (const top of [0, 300]) {
            const enters = leaders({ top }).map(({ from }) => from.y - top);
            const leaves = leaders({ top }).map(({ to }) => to.y - top);

            expect(Math.min(...enters)).toBeGreaterThanOrEqual(192);
            expect(Math.min(...enters)).toBeLessThan(200);
            expect(Math.max(...enters)).toBeLessThanOrEqual(288);
            expect(Math.max(...enters)).toBeGreaterThan(280);
            expect(Math.min(...leaves)).toBeGreaterThanOrEqual(16);
            expect(Math.min(...leaves)).toBeLessThan(20);
            expect(Math.max(...leaves)).toBeLessThanOrEqual(80);
            expect(Math.max(...leaves)).toBeGreaterThan(76);
        }
    });

    it('takes about a second on every page, and is as large as the page allows', () => {
        for (const [width, size] of [
            [320, 110],
            [1000, 190],
            [2560, 250],
        ] as const) {
            for (const { from, to, ms, size: drawn } of leaders({ width })) {
                expect(drawn).toBe(size);
                const speed = Math.abs(to.x - from.x) / ms;
                expect(width / speed).toBeCloseTo(1050);
            }
        }
    });

    it('is of two jets, four times in ten, the second lower and as fast', () => {
        const pairs = passes().filter(({ jets }) => jets.length === 2);
        expect(pairs.length).toBeGreaterThan(15);
        expect(pairs.length).toBeLessThan(33);

        for (const {
            jets: [leader, second],
        } of pairs) {
            expect(second).toEqual({
                ...leader,
                from: { x: leader.from.x, y: leader.from.y + 190 * 0.62 },
                to: { x: leader.to.x, y: leader.to.y + 190 * 0.62 },
            });
        }
    });

    it('says when it is over the middle, and heads where it goes', () => {
        for (const {
            jets: [leader],
            over,
        } of passes()) {
            expect(placeOf(leader, over).x).toBeCloseTo(500);
            const { from, to, course } = leader;
            expect(Math.tan((course * Math.PI) / 180)).toBeCloseTo(
                (to.y - from.y) / (to.x - from.x),
            );
        }
    });
});

it('places the middle of a plane along its way', () => {
    const flight: Flight = {
        size: 20,
        from: { x: 0, y: 50 },
        to: { x: 100, y: 10 },
        course: 0,
        ms: 1000,
    };

    expect(placeOf(flight, 0)).toEqual({ x: 10, y: 60 });
    expect(placeOf(flight, 0.25)).toEqual({ x: 35, y: 50 });
    expect(placeOf(flight, 1)).toEqual({ x: 110, y: 20 });
});
