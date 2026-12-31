// The tiers the game itself runs at; the static tier is the page with no game at all.
export type GameTier = 'full' | 'lite';

// What the probe measured of the page's frames.
export interface Rhythm {
    // The rate of the usual frame.
    readonly fps: number;
    // From 0 to 1, how many frames took as long as the usual one.
    readonly steady: number;
}

// At this frame rate over the probe, the device gets the full tier, regular or not. A 60 Hz screen
// that holds 60 is far above it.
export const LITE_BELOW_FPS = 40;

// Under it, what holds the frames back? A cap (an energy saver, a 30 Hz screen) spaces them evenly: 97 %
// were regular on a computer ten times slower. A struggle takes one turn of the screen, then two: 88 % at
// most, unless a frame costs just the 33 ms of a cap.
export const STEADY = 0.9;

// The slowest cap: a film's rate, which some screens have. The game's time slows down under 20 (MAX_BACKLOG
// in physics/world.ts).
export const SLOWEST_CAP_FPS = 23;

// With the reason, for the console, when the page has to do without something. The rhythm is undefined when
// the probe measured nothing (aborted), which is not proof of a weak device.
export const tierFor = (
    rhythm: Rhythm | undefined,
): { tier: GameTier; reason?: string } => {
    if (!rhythm) {
        return { tier: 'full' };
    }
    const { fps, steady } = rhythm;
    const capped = steady >= STEADY && fps >= SLOWEST_CAP_FPS;
    if (fps >= LITE_BELOW_FPS || capped) {
        return { tier: 'full' };
    }
    return {
        tier: 'lite',
        reason: `Lite tier, without the hologram and the tornado: ${fps.toFixed(0)} frames a second, ${(steady * 100).toFixed(0)} % of them regular.`,
    };
};
