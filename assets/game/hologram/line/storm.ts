import type { ClockView } from '../../clock/clock';
import data from './line.json';

export interface StormOptions {
    clock: ClockView;
    // It is too much: they leave the wire, and those who came back too soon.
    onTooMuch: () => void;
    // The wire has been quiet for a while: one of them tries it, and is there in that many ms.
    onQuiet: () => number;
    // That one is still there: the others come back.
    onOver: () => void;
}

const { jolts: most, within, quiet, alone } = data.storm;

// How much current the birds of the wire put up with. Past so many jolts in a few seconds it is a storm, until
// the wire has been quiet for a while and one of them has sat on it alone.
export class Storm {
    readonly #options: StormOptions;
    #isOn = false;
    // When each of the last jolts left.
    #jolts: number[] = [];
    #cancel: (() => void) | undefined;

    constructor(options: StormOptions) {
        this.#options = options;
    }

    get isOn(): boolean {
        return this.#isOn;
    }

    // One more runs along the wire.
    jolt(): void {
        const now = this.#options.clock.now();
        this.#jolts = [...this.#jolts.filter((at) => now - at < within), now];
        this.#isOn ||= this.#jolts.length >= most;
        if (this.#isOn) {
            this.#options.onTooMuch();
            this.#wait(quiet, () => {
                const comes = this.#options.onQuiet();
                this.#wait(comes + alone, () => {
                    this.clear();
                    this.#options.onOver();
                });
            });
        }
    }

    clear(): void {
        this.#cancel?.();
        this.#isOn = false;
        this.#jolts = [];
    }

    #wait(ms: number, then: () => void): void {
        this.#cancel?.();
        this.#cancel = this.#options.clock.after(ms, then);
    }
}
