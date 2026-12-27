import type { ContextSource } from '../brain/behaviour';
import type { EventBus } from '../events/event_bus';
import type { FreedBy, GameEvents } from '../events/game_events';

export type WreckedBy = Extract<FreedBy, 'bomb' | 'tornado' | 'gravity'>;

declare module '../brain/behaviour' {
    interface ContextFields {
        // What last broke the page since it was whole; absent when the visitor's hand did it all.
        readonly wreckedBy: WreckedBy;
        // It had just been whole again.
        readonly wreckedAgain: boolean;
    }
}

export interface MonkeyWreckOptions {
    now: () => number;
    // How many pieces are away from home.
    away: () => number;
}

export interface MonkeyWreck {
    source: ContextSource;
    stop: () => void;
}

// Broken again this soon after it was whole, in ms, the page was wrecked on purpose.
const WINDOW_MS = 10_000;

const isWreck = (by: FreedBy): by is WreckedBy =>
    by === 'bomb' || by === 'tornado' || by === 'gravity';

// What a rebuild needs to know of what it repairs.
export const monkeyWreck = (
    events: EventBus<GameEvents>,
    { now, away }: MonkeyWreckOptions,
): MonkeyWreck => {
    let restoredAt: number | undefined;
    let wreckedBy: WreckedBy | undefined;
    let wreckedAgain = false;
    const off = [
        events.on('item.restored', () => {
            restoredAt = now();
        }),
        events.on('item.freed', ({ by }) => {
            // The first piece to leave a whole page: the last one put back made it whole.
            if (away() === 1) {
                wreckedBy = undefined;
                wreckedAgain =
                    restoredAt !== undefined && now() - restoredAt <= WINDOW_MS;
            }
            if (isWreck(by)) {
                wreckedBy = by;
            }
        }),
    ];
    return {
        source: () => ({
            wreckedAgain,
            ...(wreckedBy === undefined ? {} : { wreckedBy }),
        }),
        stop: (): void => {
            for (const unsubscribe of off) {
                unsubscribe();
            }
        },
    };
};
