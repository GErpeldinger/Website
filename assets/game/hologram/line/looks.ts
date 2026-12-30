import { chance, within, type Dice } from '../../projection/dice';
import { AT_EASE, type Pose } from './pose';

// What tells a swallow from the next one, for as long as it is there.
export interface Look {
    // Each is a part of the ordinary one's: how large and how round it is, and how long its tail.
    size: number;
    round: number;
    fork: number;
    // How bright its back and its throat are, from 0 to 1.
    back: number;
    throat: number;
    // How it sits when it does nothing, and the side it looks to.
    pose: Pose;
    facing: 1 | -1;
    // Its name among the ways to sit, and among the rare ones.
    posture: Posture;
    rare?: Rare | undefined;
}

const POSTURES = {
    upright: {},
    crouched: { squash: 1, lean: 0.12 },
    stretched: { squash: -0.6, lean: -0.05 },
    // It looks over its back, or at who looks at it.
    turned: { head: -1 },
    curious: { head: 0.1, squash: 0.35 },
    // A wing hangs.
    tired: { droop: 1, lean: 0.06 },
} satisfies Record<string, Partial<Pose>>;
type Posture = keyof typeof POSTURES;
const NAMES = Object.keys(POSTURES) as Posture[];

type Rare = 'scruffy' | 'plump';
const RARE: Record<Rare, { round?: number; pose?: Partial<Pose> }> = {
    scruffy: { pose: { fluff: 0.5 } },
    plump: { round: 1.4, pose: { squash: 0.3 } },
};
// One of each at most, and this often as long as there is none.
const ODDS = 0.1;

export const PLAIN: Look = {
    size: 1,
    round: 1,
    fork: 1,
    back: 0.55,
    throat: 0.55,
    pose: AT_EASE,
    facing: 1,
    posture: 'upright',
};

// The look of one that comes among those: it sits as few of them do.
export const lookAmong = (others: readonly Look[], random: Dice): Look => {
    const used = NAMES.map(
        (name) => others.filter(({ posture }) => posture === name).length,
    );
    const free = NAMES.filter((_, i) => used[i] === Math.min(...used));
    const posture = free[Math.floor(random() * free.length)] ?? 'upright';
    const rare = (Object.keys(RARE) as Rare[]).find(
        (kind) =>
            !others.some((other) => other.rare === kind) &&
            chance(random, ODDS),
    );
    const { pose, ...shape }: (typeof RARE)[Rare] = rare ? RARE[rare] : {};
    return {
        size: within({ least: 0.88, most: 1.12 }, random),
        round: within({ least: 0.86, most: 1.18 }, random),
        fork: within({ least: 0.85, most: 1.5 }, random),
        back: within({ least: 0.3, most: 0.8 }, random),
        throat: within({ least: 0.35, most: 0.75 }, random),
        facing: chance(random, 0.5) ? -1 : 1,
        ...shape,
        pose: { ...AT_EASE, ...POSTURES[posture], ...pose },
        posture,
        rare,
    };
};
