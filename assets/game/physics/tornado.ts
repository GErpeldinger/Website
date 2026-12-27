import type { Body } from 'matter-js';
import type { ClockView } from '../clock/clock';
import type { EventBus } from '../events/event_bus';
import type { GameEvents } from '../events/game_events';
import type { Bounds } from './bodies';
import type { Pieces } from './pieces';
import { Vortex } from './vortex';

const DURATION = 5200;

// The tornado's axis and sway, as the effects layer draws it.
export interface TornadoView {
    x: number;
    phase: number;
}

export interface TornadoOptions {
    events: EventBus<GameEvents>;
    clock: ClockView;
    // Off: no tornado.
    reducedMotion: boolean;
    bounds: Bounds;
    pieces: Pick<Pieces, 'exposed' | 'loosen'>;
    // What else its air takes.
    others: { readonly bodies: Body[] }[];
}

// The tornado: one at a time, for a while, and its hold on everything it reaches.
export class Tornado {
    readonly #options: TornadoOptions;
    #running: { vortex: Vortex; cancelEnd: () => void } | undefined;
    #aim: number | undefined;

    constructor(options: TornadoOptions) {
        this.#options = options;
    }

    get running(): boolean {
        return this.#running !== undefined;
    }

    view(): TornadoView | undefined {
        const vortex = this.#running?.vortex;
        return vortex && { x: vortex.x, phase: vortex.phase };
    }

    // False under reduced motion, or while one already runs.
    start(x: number): boolean {
        const { bounds, clock, events, reducedMotion } = this.#options;
        if (reducedMotion || this.#running) {
            return false;
        }
        this.#running = {
            vortex: new Vortex(x, bounds.width),
            cancelEnd: clock.after(DURATION, () => {
                this.end();
            }),
        };
        events.emit('tornado.started', { x });
        return true;
    }

    // It drifts towards the visitor's pointer, once it runs: a pointer seen before would pull away
    // one fired from the keyboard.
    aim(x: number): void {
        if (this.#running) {
            this.#aim = x;
        }
    }

    end(): void {
        if (!this.#running) {
            return;
        }
        this.#running.cancelEnd();
        this.#running = undefined;
        this.#aim = undefined;
        this.#options.events.emit('tornado.ended', undefined);
    }

    // One step of its air on everything in its reach.
    blow(): void {
        if (!this.#running) {
            return;
        }
        const { vortex } = this.#running;
        const { pieces, others } = this.#options;
        vortex.step(this.#aim);
        for (const piece of pieces.exposed()) {
            if (vortex.reaches(piece.body)) {
                pieces.loosen(piece, 'tornado');
                vortex.pull(piece.body);
            }
        }
        for (const body of others.flatMap(({ bodies }) => bodies)) {
            if (vortex.reaches(body)) {
                vortex.pull(body);
            }
        }
    }
}
