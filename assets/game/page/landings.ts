import type { Point } from '../events/game_events';
import type { PieceSpec } from '../physics/world';
import type { Measured } from './page';

const DURATION = 180;
// The most a side gives, in px: the same few pixels squash a letter and hardly move a long word.
const SQUASH = 12;
const MAX_DEPTH = 0.2;
// How far apart two edges may be, in px, for a landing to be felt.
const REACH = 24;

const gapBetween = (a: PieceSpec, b: PieceSpec): number =>
    Math.hypot(
        Math.max(0, Math.abs(a.x - b.x) - (a.width + b.width) / 2),
        Math.max(0, Math.abs(a.y - b.y) - (a.height + b.height) / 2),
    );

// How far a bumped piece gives, in px for each px per step of what strikes it: 1.4 px for the
// softest it feels, 6 just before it breaks.
const GIVE = 0.35;

// A piece that gets home squashes and nudges its pinned neighbours, and one struck too softly to
// break gives a little. All are animations of `scale` and `translate`, which leave the `transform`
// of a placement alone and end by themselves, so they need no frame of the game's loop.
export class Landings {
    readonly #still: boolean;
    readonly #squashes = new Map<Element, Animation>();
    readonly #nudges = new Map<Element, Animation>();

    constructor(reducedMotion: boolean) {
        this.#still = reducedMotion;
    }

    // Reads the boxes measured when the page was built: nothing is measured here.
    land(measured: Measured, id: number): void {
        const landed = measured.specs[id];
        const element = measured.elements.get(id);
        if (this.#still || !landed || !element) {
            return;
        }
        this.#squash(element, landed);
        for (const other of measured.specs) {
            const neighbour = measured.elements.get(other.id);
            // A scale or a translate would distort a piece that has a placement.
            if (neighbour?.dataset.state === 'pinned') {
                this.#nudge(neighbour, landed, other);
            }
        }
    }

    // A pinned piece gives the way it is pushed, and settles back.
    bump({ elements }: Measured, id: number, { x, y }: Point): void {
        const element = elements.get(id);
        if (!this.#still && element) {
            this.#push(element, { x: x * GIVE, y: y * GIVE });
        }
    }

    // Ends what plays on a piece: it has left home, and a scale would stretch its placement.
    still(element: Element): void {
        this.#squashes.get(element)?.cancel();
        this.#nudges.get(element)?.cancel();
    }

    clear(): void {
        for (const map of [this.#squashes, this.#nudges]) {
            for (const animation of map.values()) {
                animation.cancel();
            }
        }
    }

    #squash(element: Element, { width, height }: PieceSpec): void {
        const depth = Math.min(MAX_DEPTH, SQUASH / Math.max(width, height));
        const scales = ['1 1', `${String(1 + depth / 2)} ${String(1 - depth)}`];
        this.#play(
            this.#squashes,
            element,
            [...scales, '1 1'].map((scale) => ({
                scale,
                transformOrigin: '50% 100%',
            })),
        );
    }

    #nudge(element: Element, from: PieceSpec, to: PieceSpec): void {
        const gap = gapBetween(from, to);
        const distance = Math.hypot(to.x - from.x, to.y - from.y);
        if (gap > REACH || distance === 0) {
            return;
        }
        // 3 px when the edges touch, 1 px at the end of the reach.
        const push = (3 - (2 * gap) / REACH) / distance;
        this.#push(element, {
            x: (to.x - from.x) * push,
            y: (to.y - from.y) * push,
        });
    }

    #push(element: Element, { x, y }: Point): void {
        const away = `${x.toFixed(2)}px ${y.toFixed(2)}px`;
        this.#play(
            this.#nudges,
            element,
            ['0px 0px', away, '0px 0px'].map((translate) => ({ translate })),
        );
    }

    // A piece hit again starts over rather than adding up.
    #play(
        playing: Map<Element, Animation>,
        element: Element,
        keyframes: Keyframe[],
    ): void {
        playing.get(element)?.cancel();
        playing.set(
            element,
            element.animate(keyframes, {
                duration: DURATION,
                easing: 'ease-out',
            }),
        );
    }
}
