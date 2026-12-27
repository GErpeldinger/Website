import { describe, expect, it } from 'vitest';
import {
    NUMBER_LINES,
    numbers,
} from '../../../../../../assets/game/activities/monkey/rebuild/numbers';
import repertoire from '../../../../../../assets/game/activities/monkey/rebuild/repertoire.json';
import { piece } from '../stage';

const names = Object.keys(numbers).toSorted();

describe('the repertoire', () => {
    it('weighs every number, and none that does not exist', () => {
        expect(Object.keys(repertoire.weights).toSorted()).toEqual(names);
        for (const listed of [
            repertoire.openers,
            Object.keys(repertoire.most),
            ...Object.values(repertoire.styles).map((style) =>
                Object.keys(style),
            ),
        ]) {
            expect(names).toEqual(expect.arrayContaining(listed));
        }
    });

    it('has several openers', () => {
        expect(new Set(repertoire.openers).size).toBeGreaterThan(1);
    });
});

it('lists what he may say as he plays', () => {
    expect(NUMBER_LINES).toEqual([
        'armful',
        'roll',
        'typo',
        'crooked',
        'topple',
        'whistle',
    ]);
});

describe('any piece, wherever it lies', () => {
    it.each([
        ['light', true],
        ['heavy', false],
    ])('has a number that takes it home alone: %s', (_name, light) => {
        for (const homeX of [0, 100, 179, 180, 1000]) {
            for (const zeroGravity of [true, false]) {
                const alone = [piece(1, 0, { homeX, light })];
                const context = {
                    actor: 'monkey',
                    now: 0,
                    monkeyX: 600,
                    zeroGravity,
                };

                expect(
                    Object.values(numbers).filter(
                        (number) => number(alone, context) !== undefined,
                    ),
                ).not.toEqual([]);
            }
        }
    });
});
