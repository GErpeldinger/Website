// Below this share of what his legs would cover with nothing in the way, he falls behind.
const SHARE = 1 / 2;
// This many steps behind, a second of getting nowhere, he is held up. A hop or two is no more than that.
const HELD_UP = 60;

// Whether he gets anywhere on his way to a point, by his own steps.
export class Headway {
    // The nearest he has been to it: pushed back, what he covers again doesn't count.
    #nearest = Infinity;
    #behind = 0;

    get isHeldUp(): boolean {
        return this.#behind > HELD_UP;
    }

    // Something else moves him, or he has a new way: he starts again from there.
    forget(): void {
        this.#nearest = Infinity;
        this.#behind = 0;
    }

    // A step of his, that far from the point, at a speed that takes him `speed` further.
    step(far: number, speed: number): void {
        const gained = Math.max(0, this.#nearest - far);
        this.#nearest = Math.min(this.#nearest, far);
        this.#behind = Math.max(0, this.#behind + 1 - gained / speed / SHARE);
    }
}
