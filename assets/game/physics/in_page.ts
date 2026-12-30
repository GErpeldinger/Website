import { Body } from 'matter-js';
import { MONKEY_WIDTH, scaleOf, type Bounds } from './bodies';
import { MonkeyBody } from './monkey_body';

// On the floor at `x`, or at the nearest spot his body fits between the walls, clear of a notch.
export const standIn = (bounds: Bounds, x: number): MonkeyBody => {
    const { width, floor, inset = 0 } = bounds;
    const scale = scaleOf(bounds);
    const reach = (MONKEY_WIDTH / 2) * scale + inset;
    const at = Math.max(reach, Math.min(width - reach, x));
    return new MonkeyBody(at, floor, scale);
};

// Before the engine's step: his own jumps end, and stop, in a page this wide. What throws him may take him out
// of it.
export const stayIn = (him: MonkeyBody, width: number): void => {
    const { position, velocity } = him.body;
    const slides =
        him.grounded && !him.tumbling && him.destination === undefined;
    if (!(him.leaping || slides) || him.flying || him.away) {
        return;
    }
    const half = (MONKEY_WIDTH / 2) * him.scale;
    const next = position.x + velocity.x;
    const x = Math.max(half, Math.min(width - half, next));
    if (Math.abs(x - position.x) < Math.abs(velocity.x)) {
        Body.setVelocity(him.body, { x: x - position.x, y: velocity.y });
    }
};
