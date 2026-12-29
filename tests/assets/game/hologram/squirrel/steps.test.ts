import { describe, expect, it } from 'vitest';
import {
    poses,
    upright,
} from '../../../../../assets/game/hologram/squirrel/poses';
import {
    bolt,
    momentAt,
    outing,
    type Moment,
    type Outing,
} from '../../../../../assets/game/hologram/squirrel/steps';
import data from '../../../../../assets/game/hologram/squirrel/squirrel.json';
import { HOUSE } from '../../../../../assets/game/projection/house';
import { land } from '../../../../../assets/game/projection/land';
import type { Run, Stop } from '../../../../../assets/game/projection/scene';
import type { Point } from '../../../../../assets/game/projection/vector';
import { viewOf } from '../../../../../assets/game/projection/view';

const { sit, nibble, crouch, stretch, land: landing } = poses;

const runOf = (...path: Run['path']): Run => ({ name: 'test', path });
const half = (): number => 0.5;
const at = (x: number, y = 0, z = 0): Stop => ({ at: [x, y, z] });

const now = (way: Outing, time: number): Moment => {
    const moment = momentAt(way, time);
    if (!moment) {
        throw new Error('It is over.');
    }
    return moment;
};

// The steps as a table: when, for how long, on which leg, from where to where.
const table = ({ steps }: Outing): string[] =>
    steps.map(({ start, ms, leg, from, to, rise, keys, turn }) =>
        [
            `${start.toFixed(0)}+${ms.toFixed(0)}`,
            leg,
            `${from.map((n) => n.toFixed(2)).join()}>${to.map((n) => n.toFixed(2)).join()}`,
            rise,
            keys
                .map(
                    ([part, pose]) =>
                        `${String(part)}:${
                            Object.entries(poses).find(
                                ([, known]) =>
                                    JSON.stringify(known) ===
                                    JSON.stringify(pose),
                            )?.[0] ?? 'up'
                        }`,
                )
                .join(),
            turn.join(),
        ].join(' '),
    );

describe('an outing', () => {
    it('goes by small bounds, off the ground between two', () => {
        const way = outing(runOf(at(0), at(1.24)), false, half);

        expect(way.steps).toHaveLength(2);
        expect(way.ms).toBeCloseTo((1.24 / 2.4) * 1000);
        expect(now(way, 0).at).toEqual([0, 0, 0]);
        const [x, y] = now(way, way.ms / 4).at;
        expect(x).toBeCloseTo(0.31);
        expect(y).toBeCloseTo(0.13);
        expect(now(way, way.ms / 2).at[1]).toBeCloseTo(0);
        // From one pose to the next: half way, then nearly there.
        const back = (part: number): number =>
            now(way, (way.ms / 2) * part).pose.tail5[1] ?? 0;
        const between = (from: typeof sit, to: typeof sit): number =>
            ((from.tail5[1] ?? 0) + (to.tail5[1] ?? 0)) / 2;
        expect(back(0.15)).toBeCloseTo(between(crouch, stretch));
        expect(back(0.725)).toBeCloseTo(between(stretch, landing));
        expect(back(0.925)).toBeCloseTo(between(landing, crouch));
        expect(now(way, way.ms / 4).pose).toEqual(stretch);
        expect(now(way, way.ms * 0.75).at[0]).toBeCloseTo(0.93);
        expect(momentAt(way, way.ms)).toBeUndefined();
        expect(way.seen).toBeUndefined();
    });

    it('makes one bound of a way that is shorter', () => {
        expect(outing(runOf(at(0), at(0.1)), false, half).steps).toHaveLength(
            1,
        );
    });

    it('leaps on and off what is high, in one go', () => {
        const way = outing(runOf(at(0), at(0.5, 0.9), at(1)), false, half);

        expect(way.steps.map(({ ms }) => ms)).toEqual([360, 360]);
        expect(now(way, 180).at[1]).toBeCloseTo(0.45 + 0.22);
        expect(now(way, 360).at).toEqual([0.5, 0.9, 0]);
        // Up there, it goes by bounds.
        expect(
            outing(runOf(at(0, 0.9), at(1.24, 0.9)), false, half).steps,
        ).toHaveLength(2);
        // No higher than a bound, it bounds.
        expect(
            outing(runOf(at(0), at(1.24, 0.25)), false, half).steps,
        ).toHaveLength(2);
    });

    it('climbs a trunk head up, against it, and is lost in the leaves', () => {
        const top: Stop = { ...at(0, 1.8), climbs: true, lost: true };
        const way = outing(runOf(at(0), top), false, half);

        expect(way.steps).toHaveLength(4);
        expect(now(way, 0).pose).toEqual(upright(crouch));
        expect(now(way, way.ms / 8).pose.head).toEqual(upright(stretch).head);
        expect(now(way, way.ms / 8).at[1]).toBeCloseTo(0.225);
        expect(now(way, 0).shown).toBe(1);
        expect(now(way, way.ms / 2).shown).toBeCloseTo(0.5);
        expect(now(way, way.ms - 1).shown).toBeLessThan(0.01);
    });

    it('slides with what it is on, in a narrow frame', () => {
        const run = runOf(at(0), { ...at(2), narrow: 0.8 });
        const end = (narrow: boolean): number =>
            outing(run, narrow, half).path[1]?.at[0] ?? 0;
        expect(end(false)).toBe(2);
        expect(end(true)).toBe(2.8);
    });

    it('pauses, looks around or eats where the scene says', () => {
        const way = outing(
            runOf(
                at(0),
                { ...at(0.6), stay: 'pause' },
                { ...at(1.2), stay: 'look' },
                { ...at(1.8), stay: 'nibble' },
                { ...at(1.8, 0.6), climbs: true, stay: 'pause' },
            ),
            false,
            half,
        );

        expect(table(way)).toMatchSnapshot();
        // Not at the pause: once it sits up.
        expect(way.seen).toBeCloseTo((1.2 / 2.4) * 1000 + 440);
    });

    it('holds still until its next move, and says until when', () => {
        const way = outing(
            runOf(at(0), { ...at(0.6), stay: 'look' }),
            false,
            half,
        );
        const up = 250 + 170;

        expect(now(way, 100)).toMatchObject({ still: false });
        expect(now(way, up - 1)).toMatchObject({ still: false, turn: 1 });
        expect(now(way, up + 1)).toMatchObject({
            still: true,
            until: up + 975,
            pose: sit,
        });
        // Its head turns: one pose, but it moves.
        const turning = now(way, up + 975 + 280 + 75);
        expect(turning.still).toBe(false);
        expect(turning.turn).toBeCloseTo(0);
        expect(turning.pose).toEqual(sit);
    });

    it('is the same with the same dice, and another with others', () => {
        const run = runOf(at(0), { ...at(1), stay: 'nibble' });
        expect(outing(run, false, half)).toEqual(outing(run, false, half));
        expect(outing(run, false, () => 1).ms).toBeGreaterThan(
            outing(run, false, half).ms,
        );
        expect(
            outing(run, false, half).steps.filter(
                ({ keys }) => keys[0][1] === nibble && keys.length === 2,
            ).length,
        ).toBeGreaterThan(10);
    });
});

describe('bolt', () => {
    const way = outing(
        runOf(at(0), { ...at(3), stay: 'look' }, at(10)),
        false,
        half,
    );
    const seen = way.seen ?? 0;

    it('starts, then runs along its way to the nearest end, without a stop', () => {
        const back = bolt(way, seen + 200);
        expect(back.path.map(({ at: [x] }) => x)).toEqual([3, 0]);
        expect(back.seen).toBeUndefined();
        expect(back.ms).toBeCloseTo(130 + (3 / 5.2) * 1000);
        expect(now(back, 0).pose).toEqual(now(way, seen + 200).pose);
        expect(now(back, 129).at).toEqual([3, 0, 0]);
        expect(now(back, 129.99).pose.hip[0]).toBeCloseTo(-0.18);
        expect(now(back, 131).at[0]).toBeLessThan(3);

        const ahead = bolt(way, way.ms - 1000);
        const [from, to] = ahead.path;
        expect(ahead.path).toHaveLength(2);
        expect(from?.at[0]).toBeCloseTo(10 - 2.4);
        expect(to?.at[0]).toBe(10);
        expect(now(ahead, 0).leg[1]).toEqual([10, 0, 0]);
    });

    it('goes through the points left on its way', () => {
        const run = runOf(at(0), at(4), at(4, 0, 1), at(4, 0, 2));
        const scared = bolt(outing(run, false, half), (3.5 / 2.4) * 1000);
        expect(scared.path).toHaveLength(4);
        expect(scared.path.slice(1).map(({ at: point }) => point)).toEqual([
            [4, 0, 0],
            [4, 0, 1],
            [4, 0, 2],
        ]);
        // One start for all of it.
        expect(scared.steps.filter(({ from, to }) => from === to)).toHaveLength(
            1,
        );
    });

    it('goes back through the points it has passed', () => {
        const run = runOf(at(0), at(0, 0, 1), at(4, 0, 1), at(20, 0, 1));
        const scared = bolt(outing(run, false, half), (2.5 / 2.4) * 1000);
        expect(scared.path.slice(1).map(({ at: point }) => point)).toEqual([
            [0, 0, 1],
            [0, 0, 0],
        ]);
    });

    it('goes on when both ends are as far, and to the very end', () => {
        const middle: Stop = { ...at(2), stay: 'look' };
        const scared = bolt(
            outing(runOf(at(0), middle, at(4)), false, half),
            1000,
        );
        expect(scared.path.map(({ at: [x] }) => x)).toEqual([2, 4]);
        // Even where the way comes back to where it stands.
        const round = bolt(
            outing(
                runOf(at(-3), { ...at(0), stay: 'look' }, at(1), at(0)),
                false,
                half,
            ),
            1500,
        );
        expect(round.path.map(({ at: [x] }) => x)).toEqual([0, 1, 0]);
    });

    it('looks ahead again if it was looking back', () => {
        const turned = seen + 170 + 975 + 280 + 150 + 100;
        expect(now(way, turned).turn).toBe(-1);
        const scared = bolt(way, turned);
        expect(now(scared, 0).turn).toBe(-1);
        expect(now(scared, 65).turn).toBe(0);
        expect(now(scared, 200).turn).toBe(1);
    });

    it('stays upright on the trunk it was climbing', () => {
        const run = runOf(at(-9), at(0), { ...at(0, 4), climbs: true });
        const climb = outing(run, false, half);
        const scared = bolt(climb, climb.ms - 100);
        expect(now(scared, 0).at[1]).toBeGreaterThan(3);
        expect(now(scared, 129.999).pose.hip[0]).toBeCloseTo(
            now(scared, 130).pose.hip[0] ?? NaN,
        );
    });

    it('is over at once where it has nowhere to run', () => {
        expect(momentAt(bolt(way, 0), 0)).toBeUndefined();
        expect(bolt(way, way.ms)).toBe(way);
    });
});

describe('the runs of the house', () => {
    const { tall, covers = [], runs = [] } = HOUSE.life?.squirrel ?? {};
    const phones = [
        [320, 568],
        [375, 812],
        [430, 932],
        [860, 900],
    ] as const;
    // Where a point is on the page, and how high the squirrel is there.
    const seenOn = ([width, height]: readonly [number, number]): {
        narrow: boolean;
        put: (point: Point) => { x: number; tall: number };
    } => {
        const view = viewOf({ width, height, ground: height - 92 }, HOUSE);
        return {
            narrow: view.narrow,
            put: (point): { x: number; tall: number } => {
                const { x, depth } = land(point, HOUSE.camera, view);
                return {
                    x,
                    tall: Math.max(
                        data.least,
                        ((tall ?? 0) * view.focal) / depth,
                    ),
                };
            },
        };
    };

    it.each(phones)('stops in the frame of a page of %d by %d', (...size) => {
        const { narrow, put } = seenOn(size);
        for (const run of runs) {
            for (const { at: point, stay, climbs } of outing(run, narrow, half)
                .path) {
                const { x, tall: high } = put(point);
                if (stay ?? climbs) {
                    // Its back, or its nose, is that far from its feet.
                    expect(x, run.name).toBeGreaterThan(high * 0.6);
                    expect(x, run.name).toBeLessThan(size[0] - high * 0.6);
                }
            }
        }
    });

    it.each([...phones, [1280, 800], [1440, 900]] as const)(
        'ends whole behind a wall on a page of %d by %d',
        (...size) => {
            const { narrow, put } = seenOn(size);
            for (const run of runs) {
                const { path } = outing(run, narrow, half);
                for (const end of [path[0], path.at(-1)]) {
                    if (!end || end.lost) {
                        continue;
                    }
                    const { x, tall: high } = put(end.at);
                    const hidden = covers.some(({ box }) => {
                        const [left, right] = [box[0], box[3]].map(
                            (edge) => put([edge, 0, box[2]]).x,
                        ) as [number, number];
                        // Its tail is that long when it runs.
                        return (
                            end.at[2] > box[5] &&
                            x - high * 1.35 > left &&
                            x + high * 1.35 < right
                        );
                    });
                    expect(hidden, `${run.name}: ${end.at.join()}`).toBe(true);
                }
            }
        },
    );
});
