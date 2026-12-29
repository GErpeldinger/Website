import { describe, expect, it } from 'vitest';
import type { Point } from '../../../../assets/game/events/game_events';
import type { Stage } from '../../../../assets/game/physics/roof_legs';
import { RoofWay, seenFrom } from '../../../../assets/game/physics/roof_way';
import type { Deep, Eye, Roof } from '../../../../assets/game/ports/scenery';
import { pageOf } from './playing';

// A palm is on what it holds this near it, in px of the page.
const ON = 2;
const FRAMES = 120;

const apart = (one: Point, other: Point): number =>
    Math.hypot(one.x - other.x, one.y - other.y);

// How far a point of the page is from a line drawn on it.
const offLine = (at: Point, line: readonly Point[]): number =>
    Math.min(
        ...line.slice(1).map((to, index) => {
            const from = line[index] ?? to;
            const [x, y] = [to.x - from.x, to.y - from.y];
            const part =
                ((at.x - from.x) * x + (at.y - from.y) * y) /
                (x * x + y * y || 1);
            const on = Math.min(1, Math.max(0, part));
            return apart(at, { x: from.x + x * on, y: from.y + y * on });
        }),
    );

const palms = (eye: Eye, { posture, soles }: Stage): Point[] =>
    (posture?.hands ?? []).map((hand) =>
        seenFrom(eye, { ...hand, z: soles.z }),
    );

// The part of a stretch of the way where both palms are the first on the line, and the first where one leaves it.
const heldOn = (
    way: RoofWay,
    eye: Eye,
    line: readonly Deep[],
    [from, to]: [number, number],
): { takes: number; leaves: number; apart: number } => {
    const edge = line.map((at) => seenFrom(eye, at));
    const all = Array.from({ length: (to - from) * FRAMES }, (_, at) => {
        const hands = palms(eye, way.at(from + at / FRAMES));
        return {
            part: from + at / FRAMES,
            isOn:
                hands.length === 2 &&
                hands.every((hand) => offLine(hand, edge) <= ON),
            apart: Math.abs((hands[1]?.x ?? 0) - (hands[0]?.x ?? 0)),
        };
    });
    const last = all.findLastIndex(({ isOn }) => isOn);
    const first = all.findLastIndex(({ isOn }, at) => at < last && !isOn) + 1;
    return {
        takes: all[first]?.part ?? Infinity,
        leaves: all[last]?.part ?? -Infinity,
        apart: all[first]?.apart ?? 0,
    };
};

const isDeep = (line: readonly Deep[]): boolean => {
    const [from, to] = [line[0], line.at(-1)];
    return (
        from !== undefined &&
        to !== undefined &&
        Math.abs(to.z - from.z) > Math.abs(to.x - from.x)
    );
};

const roofsAt = (size: string): { eye: Eye; all: readonly Roof[] } => {
    const { roofs } = pageOf(size).backdrop;
    if (!roofs) {
        throw new Error(`No roof is in sight at ${size}.`);
    }
    return roofs;
};

describe('his hands on the way onto a roof', () => {
    it.each(['375x812', '887x941', '1280x800'])(
        'are on the edge from when he takes it until his feet come (%s)',
        (size) => {
            const { eye, all } = roofsAt(size);
            const checked = new Set<string>();
            for (const roof of all) {
                const way = new RoofWay(roof, eye, 100);
                let leg = 1;
                for (const link of roof.links) {
                    const isByHand = 'line' in link && link.kind !== 'walk';
                    if (isByHand) {
                        const { takes, leaves, apart } = heldOn(
                            way,
                            eye,
                            isDeep(link.line)
                                ? // It goes away from us: held at a point of it.
                                  [
                                      { ...link.to, x: link.to.x - 20 },
                                      { ...link.to, x: link.to.x + 20 },
                                  ]
                                : link.line,
                            [leg, leg + 2],
                        );
                        const name = `${roof.by} ${link.kind}`;
                        checked.add(name);
                        // In a leap, before he comes down to hang; off a pipe, before the pull-up.
                        expect(takes, name).toBeLessThan(
                            leg + (link.kind === 'leap' ? 1 : 1.35),
                        );
                        expect(leaves, name).toBeGreaterThan(leg + 1.8);
                        expect(apart, name).toBeGreaterThan(4);
                    }
                    leg += isByHand ? 2 : 1;
                }
            }
            expect([...checked]).toEqual(
                expect.arrayContaining([
                    'gable 2 pipe',
                    'wing 1 pipe',
                    'car awning leap',
                ]),
            );
        },
    );
});
