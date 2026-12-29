import type { Deep } from '../ports/scenery';
import { MONKEY_HEIGHT } from './bodies';
import { clamp } from './holds';
import { ease, GRAVITY, type Posture } from './strokes';

// He bends his knees for so many steps before and after, by this much, and passes this far over where he lands.
const CROUCH = 10;
const LANDS = 9;
const BENT = 11;
const OVER = 20;
const HALF = MONKEY_HEIGHT / 2;

export interface Bound {
    readonly steps: number;
    // How he is, and how far of it he has flown.
    readonly at: (part: number) => { posture: Posture; gone: number };
}

// From his feet to his feet, higher up.
export const hopTo = (from: Deep, to: Deep): Bound => {
    const top = Math.max(0, from.y - to.y) + OVER;
    const up = Math.sqrt(2 * GRAVITY * top);
    const flies =
        up / GRAVITY + Math.sqrt((2 * (top - from.y + to.y)) / GRAVITY);
    const steps = CROUCH + flies + LANDS;
    return {
        steps,
        at: (part): ReturnType<Bound['at']> => {
            const step = part * steps;
            const flown = clamp(step - CROUCH, 0, flies);
            const gone = flown / flies;
            const x = from.x + (to.x - from.x) * gone;
            const soles = from.y - up * flown + (GRAVITY * flown * flown) / 2;
            const bent =
                BENT *
                (Math.sin(clamp(step / CROUCH, 0, 1) * Math.PI) +
                    Math.sin(
                        clamp((step - CROUCH - flies) / LANDS, 0, 1) * Math.PI,
                    ));
            const at = { x, y: soles - HALF + bent };
            // His arms swing up, and his feet come under him.
            const swung = ease(gone, 0, 0.3) * (1 - ease(gone, 0.6, 1));
            const tucked = 9 * Math.sin(gone * Math.PI);
            const hand = (side: -1 | 1): { x: number; y: number } => ({
                x: x + side * (16 + 12 * swung),
                y: at.y + 21 - 45 * swung,
            });
            const foot = (side: -1 | 1): { x: number; y: number } => ({
                x: x + side * 7,
                y: soles - tucked,
            });
            return {
                gone,
                posture: {
                    at,
                    hands: [hand(-1), hand(1)],
                    feet: [foot(-1), foot(1)],
                    sink: 0,
                },
            };
        },
    };
};
