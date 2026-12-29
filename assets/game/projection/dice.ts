import { lerp } from './vector';

// A roll of 0 to 1. Drawing needs chance, but the same picture each time.
export type Dice = () => number;

const MODULUS = 2 ** 31 - 1;

// One series for each object of a scene, from its name: changing one object leaves the others.
export const diceOf = (name: string): Dice => {
    let seed = Array.from(name, (letter) => letter.charCodeAt(0)).reduce(
        (sum, code) => (sum * 31 + code) % MODULUS,
        7,
    );
    return () => (seed = (seed * 16_807) % MODULUS) / MODULUS;
};

export const chance = (roll: Dice, odds: number): boolean => roll() < odds;

export interface Range {
    least: number;
    most: number;
}

export const within = ({ least, most }: Range, roll: Dice): number =>
    lerp(least, most, roll());
