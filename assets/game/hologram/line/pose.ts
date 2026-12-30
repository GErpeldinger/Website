import { lerp } from '../../projection/vector';

// How a swallow holds itself, whatever it is doing. All of it but `head` is 0 for one that sits at ease.
export interface Pose {
    // Which way its head is turned: 1 ahead, 0 at who looks at it, -1 behind it.
    head: number;
    // Its beak down to its breast, or its back, from 0 to 1.
    nod: number;
    // Low on its feet, or stretched up under 0.
    squash: number;
    // Bent forward, in radians.
    lean: number;
    // The wing on our side hangs, from 0 to 1.
    droop: number;
    // Its feathers stand on end, from 0 to 1.
    fluff: number;
    // Turned round what it sits on, in radians: head down at half a turn.
    roll: number;
    // Over its seat and ahead of it, in lengths of its body.
    lift: number;
    ahead: number;
    // How high its open wings are, from -1 to 1. Folded without.
    wings?: number | undefined;
}

export const AT_EASE: Pose = {
    head: 1,
    nod: 0,
    squash: 0,
    lean: 0,
    droop: 0,
    fluff: 0,
    roll: 0,
    lift: 0,
    ahead: 0,
};

type Change = Partial<Pose>;

// The pose it changes, by what an act adds to it, and with its head and its wing where the act has them, by
// that much.
export const changed = (
    { wings, ...pose }: Pose,
    { head, nod, droop, ...more }: Change,
    much: number,
): Pose => ({
    head: lerp(pose.head, head ?? pose.head, much),
    nod: lerp(pose.nod, nod ?? pose.nod, much),
    droop: lerp(pose.droop, droop ?? pose.droop, much),
    squash: pose.squash + (more.squash ?? 0),
    lean: pose.lean + (more.lean ?? 0),
    fluff: pose.fluff + (more.fluff ?? 0),
    roll: pose.roll + (more.roll ?? 0),
    lift: pose.lift + (more.lift ?? 0),
    ahead: pose.ahead + (more.ahead ?? 0),
    wings: more.wings ?? wings,
});
