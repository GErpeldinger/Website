import { clamp } from '../../projection/vector';
import { changed, type Pose } from './pose';

// What a swallow does on the spot: by itself now and then, or as a jolt passes under it.
export const PASTIMES = ['look', 'preen', 'step', 'shake'] as const;
export const REACTIONS = [
    'hop',
    'flutter',
    'bristle',
    'swing',
    'shrug',
] as const;
export type Reaction = (typeof REACTIONS)[number];
export type Act = (typeof PASTIMES)[number] | Reaction;

export interface Doing {
    act: Act;
    since: number;
    lasts: number;
    // How much of it, about 1, and to which side.
    much: number;
    side: 1 | -1;
}

// How far a step to the side goes, in lengths of its body.
export const STEP = 0.22;

const { PI, sin, abs, min, max } = Math;

// Up and down again.
const bell = (part: number): number => sin(part * PI);
const eased = (part: number): number => part * part * (3 - 2 * part);
// Up within the first part, down from the last, and held in between.
const held = (part: number, up: number, down: number): number =>
    eased(min(1, part / up, (1 - part) / (1 - down)));
const beat = (time: number): number => sin(time / 26);

// What each changes of its pose, at a part of the time it takes and `time` ms after it began.
const CHANGES: Record<
    Act,
    (part: number, doing: Doing, time: number) => Partial<Pose>
> = {
    // To one side, then to the other.
    look: (part, { side }) => ({
        head: side * clamp(sin(part * 2 * PI) * 2, -1, 1),
        nod: 0,
        lean: 0.04 * bell(part),
    }),
    preen: (part) => ({
        head: -1,
        nod: 0.75 + 0.25 * sin(part * 10 * PI),
        droop: 0.35,
        fluff: 0.15 * bell(part),
    }),
    step: (part, { side }) => ({
        // Seen from where it ends.
        ahead: side * (eased(part) - 1) * STEP,
        lift: abs(sin(part * 3 * PI)) * 0.07,
        lean: -side * bell(part) * 0.08,
    }),
    shake: (part) => ({
        roll: sin(part * 12 * PI) * 0.12 * (1 - part),
        fluff: 0.7 * bell(part),
    }),
    hop: (part, { much }) => ({
        lift: 4 * part * (1 - part) * 0.3 * much,
        squash: -0.4 * bell(part),
        wings: 0.7 * bell(part),
    }),
    flutter: (part, { much, side }, time) => ({
        lift: held(part, 0.35, 0.55) * 0.85 * much,
        ahead: side * bell(part) * 0.3,
        lean: 0.25 * bell(part),
        wings: beat(time),
    }),
    bristle: (part, { much }) => ({
        fluff: held(part, 0.1, 0.5) * much,
        squash: -0.5 * held(part, 0.06, 0.3),
        roll: sin(part * 30 * PI) * 0.05 * (1 - part),
        head: 0,
    }),
    // Over backwards, hangs there, then goes on round and up with its wings.
    swing: (part, { side }, time) => {
        const down = eased(min(1, part / 0.24));
        const up = eased(max(0, (part - 0.66) / 0.34));
        const sways =
            sin(max(0, part - 0.24) * 5 * PI) * 0.35 * (1 - part) * (1 - up);
        return {
            roll: side * PI * (down + up + sways),
            fluff: 0.35 * bell(part),
            // Folded as long as it only hangs there.
            wings: down === 1 && up === 0 ? undefined : beat(time),
        };
    },
    shrug: (part) => ({
        squash: 0.7 * bell(part),
        head: 0,
        nod: 0.5 * bell(part),
    }),
};

// How it holds itself at that moment of what it does, from how it sits when it does nothing.
export const posed = (rest: Pose, doing: Doing, now: number): Pose => {
    const time = now - doing.since;
    const part = time / doing.lasts;
    return changed(
        rest,
        CHANGES[doing.act](part, doing, time),
        held(part, 0.16, 0.84),
    );
};
