import { Controller } from '@hotwired/stimulus';
import { skyAt, type SkyChange } from '../sky/schedule';

// Keeps the sky right while the page stays open. The server rendered the one of the moment, and
// gives the changes to come: the stylesheet reads `data-time-of-day` and does the rest.
export default class extends Controller<HTMLElement> {
    static override values = { changes: Array };
    declare readonly changesValue: SkyChange[];

    #timer: ReturnType<typeof setTimeout> | undefined;

    override connect(): void {
        this.turn();
    }

    override disconnect(): void {
        clearTimeout(this.#timer);
    }

    // On the timer, and when the tab shows again: a computer that slept is late.
    turn(): void {
        clearTimeout(this.#timer);
        const sky = skyAt(this.changesValue, Date.now());
        if (!sky) {
            return;
        }
        const { dataset } = this.element;
        if (dataset.timeOfDay !== sky.time) {
            dataset.timeOfDay = sky.time;
            this.dispatch('changed');
        }
        this.#timer = setTimeout(() => {
            this.turn();
        }, sky.lasts);
    }
}
