import type { ContextSource } from '../brain/behaviour';
import type { GameTier } from '../tier/tier';

declare module '../brain/behaviour' {
    interface ContextFields {
        // The tier the game was started at, for a behaviour that costs more than a weak device has.
        readonly deviceTier: GameTier;
    }
}

export const deviceTier =
    (tier: GameTier): ContextSource =>
    () => ({ deviceTier: tier });
