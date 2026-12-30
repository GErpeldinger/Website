import type { Point } from '../events/game_events';
import { centre, fire, nextFrame, now, sizeOf } from './hand';

// The most the hand holds it, and how fast it rises and moves away, in px per ms: 20 and 1 px per frame
// at 60 Hz, whatever the screen's rate.
const HOLD_MS = 15_000;
const RISE = 1.2;
const DRIFT = 0.06;

// The hand presses on the dropped cigarette, raises it to a height of the screen and holds it there,
// moving slowly away from him, until it is no longer on the page (he took it back, or gave up on it)
// or the hand tires.
export const holdCigarette = (
    height: (him: Point, size: number) => number,
): void => {
    const cigarette = document.querySelector('svg.lost-cigarette');
    const monkey = document.querySelector('svg[data-pose]');
    if (!cigarette || !monkey) {
        return;
    }
    const at = centre(cigarette);
    const him = centre(monkey);
    const top = height(him, sizeOf(monkey));
    const away = at.x < him.x ? -DRIFT : DRIFT;
    fire(cigarette, 'pointerdown', at);
    const start = now();
    let last = start;
    const step = (): void => {
        const time = now();
        if (!cigarette.isConnected || time - start >= HOLD_MS) {
            fire(window, 'pointerup', at);
            return;
        }
        const rise = top - at.y;
        const lift = Math.min(RISE * (time - last), Math.abs(rise));
        at.y += Math.sign(rise) * lift;
        at.x += at.y === top ? away * (time - last) : 0;
        last = time;
        fire(window, 'pointermove', at);
        nextFrame(step);
    };
    nextFrame(step);
};
