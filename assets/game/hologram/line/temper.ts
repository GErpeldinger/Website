import { chance, within, type Dice } from '../../projection/dice';
import {
    PASTIMES,
    posed,
    REACTIONS,
    STEP,
    type Act,
    type Doing,
    type Reaction,
} from './acts';
import data from './line.json';
import type { Look } from './looks';
import type { Pose } from './pose';

const { odds, favourite: twice, late, much } = data.jolted;

const oneOf = <T>(all: readonly [T, ...T[]], random: Dice): T =>
    all[Math.floor(random() * all.length)] ?? all[0];

interface Due extends Doing {
    // Its end, or when it leaves its seat if that comes first.
    until: number;
}

// What one swallow does on the spot, in its own way: a pastime now and then, and what it feels of a jolt.
export class Temper {
    readonly look: Look;
    readonly #random: Dice;
    // What it does as a jolt passes, more often than the rest.
    readonly #favourite: Reaction;
    // What it is doing, or about to do, the last one over the others.
    #doings: Due[] = [];
    // The side it has stepped to, if it has.
    #aside: 1 | -1 | 0 = 0;
    #reacted: Reaction | undefined;

    constructor(look: Look, random: Dice) {
        this.look = look;
        this.#random = random;
        this.#favourite = oneOf(REACTIONS, random);
    }

    // What it felt last.
    get reacted(): Reaction | undefined {
        return this.#reacted;
    }

    isBusy(now: number): boolean {
        return this.#doings.some(({ until }) => until > now);
    }

    // A jolt passes under it at that time. It never feels it as those do, nor as it did the last one, which it
    // lets end first.
    feel(at: number, neighbours: readonly (Temper | undefined)[]): void {
        const feels = this.#doings.some(
            (doing) =>
                REACTIONS.some((act) => act === doing.act) && doing.until > at,
        );
        if (feels) {
            return;
        }
        const taken = [this, ...neighbours].map((one) => one?.reacted);
        this.#reacted = this.#reaction(taken);
        this.#do(this.#reacted, at + this.#random() * late);
    }

    pass(now: number): void {
        const act = oneOf(PASTIMES, this.#random);
        const doing = this.#do(act, now);
        if (act === 'step') {
            // Aside, then back.
            if (this.#aside === 0) {
                this.#aside = doing.side;
            } else {
                doing.side = this.#aside === 1 ? -1 : 1;
                this.#aside = 0;
            }
        }
    }

    // It leaves its seat at that time, and what it does there with it.
    leave(at: number): void {
        for (const doing of this.#doings) {
            doing.until = Math.min(doing.until, at);
        }
    }

    pose(now: number): Pose {
        this.#doings = this.#doings.filter(({ until }) => until > now);
        const doing = this.#doings.findLast(({ since }) => since <= now);
        const rest = { ...this.look.pose, ahead: this.#aside * STEP };
        return doing ? posed(rest, doing, now) : rest;
    }

    // By the dice, among those that are left.
    #reaction(taken: readonly (Reaction | undefined)[]): Reaction {
        const left = REACTIONS.filter((act) => !taken.includes(act));
        const weights = left.map(
            (act) => odds[act] * (act === this.#favourite ? twice : 1),
        );
        let roll =
            this.#random() * weights.reduce((sum, weight) => sum + weight, 0);
        return (
            left.find((_, i) => (roll -= weights[i] ?? 0) < 0) ?? REACTIONS[0]
        );
    }

    #do(act: Act, since: number): Due {
        const lasts = within(data.lasts[act], this.#random);
        const doing: Due = {
            act,
            since,
            lasts,
            until: since + lasts,
            much: within(much, this.#random),
            side: chance(this.#random, 0.5) ? 1 : -1,
        };
        this.#doings.push(doing);
        return doing;
    }
}
