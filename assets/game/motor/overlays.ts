import type { ClockView } from '../clock/clock';
import type { Point } from '../events/game_events';
import { MOOD_RANK, type ChosenPose, type Mood } from '../ports/monkey';
import type { MotorTask } from '../ports/motor';

// What an overlay changes while it lasts, over what the body is doing.
export interface Overlay {
    pose?: ChosenPose;
    mood?: Mood;
    // Where he looks, or his head on its way back.
    watch?: { at?: Point };
    duck?: boolean;
}

// The poses and moods a reflex or a line puts over the body's own, each for its time.
export class Overlays {
    readonly #clock: ClockView;
    // One came or went.
    readonly #changed: () => void;
    readonly #up: Overlay[] = [];

    constructor(clock: ClockView, changed: () => void) {
        this.#clock = clock;
        this.#changed = changed;
    }

    // What shows: the last pose, and the highest mood (`MOOD_RANK`), the last among equals.
    get shown(): Overlay {
        return {
            pose: this.#up.findLast(({ pose }) => pose !== undefined)?.pose,
            mood: this.#up.reduce<Mood | undefined>(
                (shown, { mood }) =>
                    mood !== undefined &&
                    (shown === undefined || MOOD_RANK[mood] >= MOOD_RANK[shown])
                        ? mood
                        : shown,
                undefined,
            ),
            watch: this.#up.findLast(({ watch }) => watch !== undefined)?.watch,
            duck: this.#up.some(({ duck }) => duck),
        };
    }

    add(overlay: Overlay, ms: number, ended: () => void): MotorTask {
        this.#up.push(overlay);
        this.#changed();
        const remove = (): void => {
            this.#up.splice(this.#up.indexOf(overlay), 1);
            this.#changed();
        };
        const cancelTimer = this.#clock.after(ms, () => {
            remove();
            ended();
        });
        return {
            cancel: (): void => {
                // A timer that already fired took the overlay away.
                if (this.#up.includes(overlay)) {
                    cancelTimer();
                    remove();
                }
            },
        };
    }
}
