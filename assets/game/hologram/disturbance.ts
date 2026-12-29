import { clamp, lerp } from '../projection/vector';
import type { View } from '../projection/view';

type Place = Readonly<{ x: number; y: number }>;

// How long a blast tears the picture, and how long the drone sways, in ms.
const TORN = 700;
const SWAY = 900;

// The picture tears another way this often, and a blast in between waits for the next time: at
// most two flashes a second, however many bombs, where three are the limit (WCAG 2.3.1).
const STEP = 340;

// What a blast does to the hologram.
export interface Knock {
    // How much of the picture tears, from 0 to 1.
    tear: number;
    // How far the drone is thrown, in CSS pixels.
    push: Place;
}

// A blast near the middle of the beam tears the picture more, and one near the drone throws it more.
export const knockOf = (
    { width, center, base, drone, lens: [x, y] }: View,
    at: Place,
    force = 1,
): Knock => {
    const [across, down] = [center - x, base - y];
    const along = clamp(
        ((at.x - x) * across + (at.y - y) * down) / (across ** 2 + down ** 2),
        0,
        1,
    );
    const aside = Math.hypot(
        at.x - lerp(x, center, along),
        at.y - lerp(y, base, along),
    );
    const away = Math.hypot(at.x - x, at.y - y);
    const near = 1 - clamp(away / base, 0, 1);
    const push =
        (force * drone.size * (0.06 + 0.2 * near ** 2)) / Math.max(away, 1);
    return {
        tear: force * lerp(1, 0.4, clamp(aside / (width / 2), 0, 1)),
        push: { x: (x - at.x) * push, y: (y - at.y) * push },
    };
};

interface Blast extends Knock {
    at: number;
    // When the picture answers.
    tearsAt: number;
}

const isFinished = ({ at, tearsAt }: Blast, now: number): boolean =>
    now >= at + SWAY && now >= tearsAt + TORN;

// The blasts that the hologram still feels, as a function of the time.
export class Disturbance {
    #blasts: Blast[] = [];
    #began = 0;

    hit(now: number, knock: Knock): void {
        this.#blasts = this.#blasts.filter((blast) => !isFinished(blast, now));
        if (this.#blasts.length === 0) {
            this.#began = now;
        }
        const steps = Math.ceil((now - this.#began) / STEP);
        const tearsAt = this.#began + steps * STEP;
        this.#blasts.push({ ...knock, at: now, tearsAt });
    }

    isOver(now: number): boolean {
        return this.#blasts.every((blast) => isFinished(blast, now));
    }

    // How much of the picture is torn, the strongest blast alone, and a number for the way it is.
    tear(now: number): [much: number, way: number] {
        const felt = this.#blasts.map(({ tear, tearsAt }) => {
            const t = (now - tearsAt) / TORN;
            return t < 0 ? 0 : tear * (1 - t ** 2);
        });
        // Kept small, for the numbers of the shaders.
        const way = this.#began + Math.floor((now - this.#began) / STEP);
        return [Math.max(0, ...felt), way % 1000];
    }

    // How far the drone is from its place: thrown, then back and forth, less and less.
    sway(now: number): Place {
        let [x, y] = [0, 0];
        for (const { at, push } of this.#blasts) {
            const t = Math.min(1, (now - at) / SWAY);
            const swing = (1 - t) ** 2 * Math.sin(t * 6 * Math.PI);
            x += push.x * swing;
            y += push.y * swing;
        }
        return { x, y };
    }
}
