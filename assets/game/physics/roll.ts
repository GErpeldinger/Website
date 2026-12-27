import type { Point } from '../events/game_events';
import { arcHeight, arcTime } from './arc';
import { FULL_TURN } from './motion';

// In px per ms.
const SPEED = 0.6;
// It leaves the floor early enough to keep its speed across, but rolls half of the way at least.
const HOPPED = 0.5;

interface Plan {
    // How long it rolls, then how long it is in the air, in ms.
    rolling: number;
    hop: number;
    // How much of the way across it is in the air for.
    hopped: number;
}

const plan = (from: Point, home: Point): Plan => {
    const across = Math.abs(home.x - from.x);
    const hop = arcTime(from.y, home.y);
    const hopped = Math.min(HOPPED, (SPEED * hop) / across);
    return { rolling: (across * (1 - hopped)) / SPEED, hop, hopped };
};

// How long a round piece takes to roll along the floor and hop home.
export const rollTime = (from: Point, home: Point): number => {
    const { rolling, hop } = plan(from, home);
    return rolling + hop;
};

// How much of the way across it has gone after `ms`, and its y.
export const rollAt = (
    from: Point,
    home: Point,
    ms: number,
): { part: number; y: number } => {
    const { rolling, hop, hopped } = plan(from, home);
    if (ms <= rolling) {
        return { part: ((1 - hopped) * ms) / rolling, y: from.y };
    }
    const inAir = ms - rolling;
    return {
        part: 1 - hopped + (hopped * inAir) / hop,
        y: arcHeight(from.y, home.y, inAir),
    };
};

// The whole turns that bring it home upright and match the floor best: a wheel that slides, or
// turns less than half as much as it should, does not roll. `lean` is how far it leans that way.
export const rollTurns = (
    across: number,
    radius: number,
    lean: number,
): number => {
    const wanted = across / radius;
    return Math.max(
        Math.round((wanted + lean) / FULL_TURN),
        Math.ceil((wanted / 2 + lean) / FULL_TURN),
    );
};
