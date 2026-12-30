import type { Point } from '../events/game_events';
import { onPage, own } from './own_px';
import type { Goal, Perch, Way } from './ways';

// Between the page and the ways he plans, which are in his own px.

export const ownGoal = (goal: Goal, scale: number): Goal => {
    if (typeof goal === 'string') {
        return goal;
    }
    const at = (point: Point): Point => own(point, scale);
    if ('rest' in goal) {
        return { ...goal, rest: at(goal.rest) };
    }
    return 'reach' in goal
        ? { reach: at(goal.reach) }
        : { stand: at(goal.stand) };
};

// He walks on the page. The other steps stay in his own px, for the one who takes them.
export const wayOnPage = (way: Way, scale: number): Way => ({
    ...way,
    steps: way.steps.map((step) =>
        step.type === 'walk' ? { ...step, x: step.x * scale } : step,
    ),
});

export const perchOnPage = (perch: Perch, scale: number): Perch => ({
    ...perch,
    ...onPage(perch, scale),
    from: perch.from * scale,
    to: perch.to * scale,
});
