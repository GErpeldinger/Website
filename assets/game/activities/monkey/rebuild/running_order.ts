import type { Context } from '../../../brain/behaviour';
import { choose } from '../../../brain/choose';
import type { RebuildNumber } from '../../../events/game_events';
import type { LoosePiece } from '../../../ports/monkey_pieces';
import { dice } from './dice';
import { numbers } from './numbers';
import type { Programme, Size } from './programme';
import repertoire from './repertoire.json';
import type { Offer } from './show_number';
import { piecesOut } from './state';
import { surprises } from './surprises';

type Weights = Partial<Record<RebuildNumber, number>>;

const names = Object.keys(numbers) as RebuildNumber[];
const weights: Weights = repertoire.weights;
const styles: Readonly<Record<string, Weights>> = repertoire.styles;
const most: Partial<Record<RebuildNumber, Record<Size, number>>> =
    repertoire.most;

// Which number comes next in one rebuild: drawn among those that fit now, as the page changes under
// him. The opener first, and never the one just played while another fits.
export class RunningOrder {
    readonly #programme: Programme;
    readonly #roll: () => number;
    readonly #played: RebuildNumber[] = [];
    #surprised = false;

    constructor(programme: Programme) {
        this.#programme = programme;
        this.#roll = dice(programme.key);
    }

    next(pieces: readonly LoosePiece[], context: Context): Offer | undefined {
        const surprise = this.#surprise(pieces, context);
        if (surprise) {
            return surprise;
        }
        const chosen = choose(
            names.flatMap((name) => {
                const offer = numbers[name](pieces, context);
                return offer && this.#left(name)
                    ? [
                          {
                              name,
                              offer,
                              priority: this.#priority(name),
                              weight: this.#weight(name, offer),
                          },
                      ]
                    : [];
            }),
            this.#roll,
        );
        if (chosen) {
            this.#played.push(chosen.name);
        }
        return chosen?.offer;
    }

    // Once, as soon as it fits; a mishap, when half of the job is done.
    #surprise(
        pieces: readonly LoosePiece[],
        context: Context,
    ): Offer | undefined {
        const { surprise, pieces: all } = this.#programme;
        if (!surprise || this.#surprised) {
            return undefined;
        }
        const { number, isMishap } = surprises[surprise];
        if (isMishap && piecesOut(context) > all / 2) {
            return undefined;
        }
        const offer = number(pieces, context);
        if (offer) {
            this.#surprised = true;
            if (isMishap) {
                // It looks like an armful, so another does not follow it.
                this.#played.push('armful');
            }
        }
        return offer;
    }

    #priority(name: RebuildNumber): number {
        if (this.#played.length === 0) {
            return name === this.#programme.opener ? 1 : 0;
        }
        return name === this.#played.at(-1) ? 0 : 1;
    }

    // It may still be played in this rebuild.
    #left(name: RebuildNumber): boolean {
        const { size } = this.#programme;
        const played = this.#played.filter((each) => each === name).length;
        return played < (most[name]?.[size] ?? Infinity);
    }

    #weight(name: RebuildNumber, { fit }: Offer): number {
        const style = styles[this.#programme.style]?.[name] ?? 1;
        const novelty = this.#played.includes(name) ? repertoire.seen : 1;
        return (weights[name] ?? 1) * style * fit * novelty;
    }
}
