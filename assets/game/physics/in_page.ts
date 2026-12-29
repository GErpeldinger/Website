import { Body } from 'matter-js';
import { MONKEY_WIDTH } from './bodies';
import type { MonkeyBody } from './monkey_body';

// Before the engine's step: his own jumps end, and stop, in a page this wide. What throws him may take him out
// of it.
export const stayIn = (him: MonkeyBody, width: number): void => {
    const { position, velocity } = him.body;
    const slides =
        him.grounded && !him.tumbling && him.destination === undefined;
    if (!(him.leaping || slides) || him.flying || him.away) {
        return;
    }
    const half = MONKEY_WIDTH / 2;
    const next = position.x + velocity.x;
    const x = Math.max(half, Math.min(width - half, next));
    if (Math.abs(x - position.x) < Math.abs(velocity.x)) {
        Body.setVelocity(him.body, { x: x - position.x, y: velocity.y });
    }
};
