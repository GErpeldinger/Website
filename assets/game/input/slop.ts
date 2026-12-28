import type { Point } from '../events/game_events';

// A finger is less steady than a mouse: a tap may move it this far, in CSS pixels.
export const TOUCH_SLOP = 10;

// Too far from where it went down to be a tap or a click.
export const strayed = (from: Point, to: Point, slop: number): boolean =>
    Math.hypot(to.x - from.x, to.y - from.y) > slop;
