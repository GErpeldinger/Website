import type { Point } from '../events/game_events';
import type { Grasp, Posture } from './strokes';
import { ARMS, ease } from './strokes';
import { MONKEY_HEIGHT } from './bodies';
import { clamp } from './holds';

// From one hold of a hand on the pipe to its next one, and the part of it that the hand stays there.
const STRIDE = 46;
const HOLDS = 0.55;
// His hands and his feet on both sides of the pipe, and how far under his middle his feet hold it, his knees
// bent.
const HAND = 3;
const FOOT = 6;
const KNEES = 16;
// Between two holds a hand swings out by this much, and he leans the other way.
const SWING = 19;
const LEAN = 3;
// His hands leave his sides, and his feet the ground, over this much of it.
const STARTS = 22;
const HALF = MONKEY_HEIGHT / 2;

export interface Pipe {
    // How far he goes up it, in px.
    readonly length: number;
    readonly at: (part: number) => Posture;
    // How his hands are at the top.
    readonly top: Grasp;
}

const partOf = (gone: number): number => gone - Math.floor(gone);

// How far along what he climbs a hand is under its highest, `gone` strides on the way.
const behind = (gone: number): number => {
    const part = partOf(gone);
    return Math.min(part, HOLDS) * STRIDE * (1 - ease(part, HOLDS, 1));
};

// From 0 at a hold to 1 halfway to the next.
const between = (gone: number): number =>
    Math.sin((Math.max(0, partOf(gone) - HOLDS) / (1 - HOLDS)) * Math.PI);

const mix = (from: Point, to: Point, part: number): Point => ({
    x: from.x + (to.x - from.x) * part,
    y: from.y + (to.y - from.y) * part,
});

// Up a pipe from his feet on the ground until both hands are at its top, one hand after the other, the feet the
// other way round. What he holds stays where it is.
export const shinUp = (pipe: readonly Point[]): Pipe => {
    const foot = pipe[0] ?? { x: 0, y: 0 };
    let whole = 0;
    const parts = pipe.slice(1).map((to, index) => {
        const from = pipe[index] ?? to;
        const go = { x: to.x - from.x, y: to.y - from.y };
        const part = { go, start: whole, long: Math.hypot(go.x, go.y) };
        whole += part.long;
        return part;
    });
    // Under its foot and over its top, straight on.
    const point = (far: number): Point => {
        const at = { x: foot.x, y: foot.y + clamp(far, 0, whole) - far };
        for (const { go, start, long } of parts) {
            const share = clamp((far - start) / long, 0, 1);
            at.x += go.x * share;
            at.y += go.y * share;
        }
        return at;
    };
    const start = HALF + ARMS;
    const length = Math.max(1, whole - start);
    const top = point(start + length);
    const grasp: Grasp = {
        at: top,
        hands: [
            { x: top.x - HAND, y: top.y },
            { x: top.x + HAND, y: top.y },
        ],
    };
    return {
        length,
        top: grasp,
        at: (part): Posture => {
            const gone = part * length;
            // His middle is right under his hands.
            const high = point(start + gone);
            const begun = ease(gone, 0, STARTS);
            const ends = ease(gone, length - STARTS, length);
            const strides = gone / STRIDE;
            const lean =
                LEAN *
                Math.sin(strides * 2 * Math.PI) *
                Math.min(begun, 1 - ends);
            const at = { x: high.x + lean, y: high.y + ARMS };
            const limb = (
                side: -1 | 1,
                phase: number,
                {
                    rest,
                    last,
                    under,
                    wide,
                    swings,
                }: {
                    rest: Point;
                    last: Point;
                    under: number;
                    wide: number;
                    swings: number;
                },
            ): Point => {
                // Stryker disable next-line ArithmeticOperator: half a stride before or after is the same
                const strides = gone / STRIDE + phase;
                const on = point(start + gone - under - behind(strides));
                const held = {
                    x: on.x + side * (wide + swings * between(strides)),
                    y: on.y,
                };
                return mix(
                    mix({ x: at.x + rest.x, y: at.y + rest.y }, held, begun),
                    last,
                    ends,
                );
            };
            const hand = (side: -1 | 1, phase: number): Point =>
                limb(side, phase, {
                    rest: { x: side * 16, y: 21 },
                    last: { x: top.x + side * HAND, y: top.y },
                    under: 0,
                    wide: HAND,
                    swings: SWING,
                });
            const toes = (side: -1 | 1, phase: number): Point =>
                limb(side, phase, {
                    rest: { x: side * 7, y: HALF },
                    last: { x: at.x + side * 7, y: at.y + HALF - 2 },
                    under: ARMS + KNEES,
                    wide: FOOT,
                    swings: 5,
                });
            return {
                at,
                hands: [hand(-1, 0), hand(1, 0.5)],
                feet: [toes(-1, 0.5), toes(1, 0)],
                sink: 0,
            };
        },
    };
};
