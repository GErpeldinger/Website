// The tiers the game itself runs at; the static tier is the page with no game at all.
export type GameTier = 'full' | 'lite';

// Under this average frame rate over the probe, the device gets the lite tier. A 60 Hz screen
// that holds 60 is far above it, and a 30 Hz low-power mode is below.
export const LITE_BELOW_FPS = 40;

// `fps` is what the probe measured; undefined when it measured nothing (aborted), which is not
// proof of a weak device.
export const tierFor = (fps: number | undefined): GameTier =>
    fps !== undefined && fps < LITE_BELOW_FPS ? 'lite' : 'full';
