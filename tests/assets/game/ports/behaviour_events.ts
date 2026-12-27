import type { GameEvents } from '../../../../assets/game/events/game_events';

// One of the monkey's activities starts, unless told otherwise.
export const started = (
    id: string,
    over: Partial<GameEvents['behaviour.started']> = {},
): GameEvents['behaviour.started'] => ({
    actor: 'monkey',
    id,
    kind: 'activity',
    resumed: false,
    ...over,
});

// ... and one of them ends, its work done unless told otherwise.
export const ended = (
    id: string,
    over: Partial<GameEvents['behaviour.ended']> = {},
): GameEvents['behaviour.ended'] => ({
    actor: 'monkey',
    id,
    kind: 'activity',
    by: 'done',
    ...over,
});
